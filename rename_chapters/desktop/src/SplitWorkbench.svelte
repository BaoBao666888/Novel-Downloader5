<script lang="ts">
  import { invoke } from '@tauri-apps/api/core';
  import BookLanguageField from './BookLanguageField.svelte';
  import BackButton from './BackButton.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import Skeleton from './Skeleton.svelte';
  import { observeToast } from './toast-effect.svelte';
  import { tick } from 'svelte';
  import { chapterRules, chapterRulesDefaults, readChapterRules, saveChapterRules, type ImportSplitDraft } from './split-preferences';
  import RegexHistory from './RegexHistory.svelte';
  import { listSavedRegexes, recordRegexUsage, type SavedRegex } from './regex-presets';
  import {
    addSplitBoundary,
    addSplitToLibrary,
    selectSplitBook, selectSplitSource, inspectLibraryImport,
    EMPTY_BOOK_PROFILE,
    type LibraryItem,
    applySplit,
    chooseSplitFile,
    chooseSplitOutputDir,
    mergeSplitBoundary,
    nudgeSplitBoundary,
    previewSplit,
    redoSplit,
    refreshSplitView,
    renameSplitBoundary,
    searchSplitText,
    undoSplit,
    type PrefaceMode,
    type SplitOutcome,
    type SplitPart,
    type SplitPreview,
    type SplitSearchHit,
  } from './studio';

  type Props = {
    parentBusy: boolean;
    onReadBook: (id: number) => void;
  };

  let { parentBusy, onReadBook }: Props = $props();

  const PAGE_SIZE = 30;

  let sourceFile = $state('');
  let outputDir = $state('');
  let sourceBook = $state<LibraryItem>();
  let draft = $state<ImportSplitDraft>();
  let onDraftSaved: ((replaced: boolean) => boolean) | undefined;
  let onCancelDraft: (() => void) | undefined;
  let bookInfo = $state<ImportSplitDraft>();
  let rules = $state(readChapterRules());
  let config: HTMLDialogElement;
  let saveDestination = $state<'new' | 'replace'>('new');

  let ruleError = $state('');
  async function useRules() {
    try {
      await invoke('validate_split_patterns', { patterns: rules.custom });
      rules.size = Math.max(800, Math.min(40000, rules.size || 4500));
      saveChapterRules(rules);
    } catch (cause) { ruleError = String(cause); return; }
    config.close();
    if (sourceFile) void runPreview();
  }

  function leaveDraft() {
    const cancel = onCancelDraft;
    draft = undefined;
    onDraftSaved = onCancelDraft = undefined;
    cancel?.();
  }

  let bookDialog: HTMLDialogElement;
  let bookTitle = $state('');
  let author = $state('');
  let language = $state('');
  let description = $state('');
  let categories = $state('');
  let pattern = $state('');
  let position = $state<'before' | 'after'>('before');
  let prefaceMode = $state<PrefaceMode>('separate');
  let nameFormat = $state('part_{num}.txt');
  let overwrite = $state(false);

  let preview = $state<SplitPreview | null>(null);
  let outcome = $state<SplitOutcome | null>(null);
  let savedRegexes = $state<SavedRegex[]>(listSavedRegexes('split'));
  let query = $state('');
  let page = $state(0);
  let expandedContext = $state(new Set<number>());
  let busy = $state<'file' | 'outdir' | 'preview' | 'edit' | 'search' | 'apply' | null>(null);
  let error = $state('');
  let needsPreview = $state(false);

  // Add-boundary dialog state
  let addDialog: HTMLDialogElement;
  let searchQuery = $state('');
  let searchHits = $state<SplitSearchHit[]>([]);
  let hasSearched = $state(false);

  // Rename-boundary dialog state
  let renameDialog: HTMLDialogElement;
  let editingPart = $state<SplitPart | null>(null);
  let editingTitle = $state('');

  // Confirm-apply dialog
  let confirmDialog: HTMLDialogElement;
  let nameFormatInput: HTMLInputElement;

  const isBusy = $derived(busy !== null || parentBusy);
  const filteredParts = $derived.by(() => {
    const parts = preview?.parts ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return parts;
    return parts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.filename?.toLowerCase().includes(q) ?? false) ||
        p.preview.toLowerCase().includes(q),
    );
  });
  const totalPages = $derived(Math.max(1, Math.ceil(filteredParts.length / PAGE_SIZE)));
  const clampedPage = $derived(Math.min(page, totalPages - 1));
  const pagedParts = $derived(
    filteredParts.slice(clampedPage * PAGE_SIZE, (clampedPage + 1) * PAGE_SIZE),
  );
  const warningCount = $derived(
    (preview?.parts ?? []).filter((p) => p.warnings.length > 0).length,
  );
  const writableParts = $derived((preview?.parts ?? []).filter((p) => !p.is_empty));

  function markStale() {
    if (preview) needsPreview = true;
    preview = null;
    outcome = null;
    expandedContext = new Set();
    error = '';
  }

  function applyPreset(presetPattern: string) {
    pattern = presetPattern;
    markStale();
  }

  function insertToken(token: string) {
    const start = nameFormatInput.selectionStart ?? nameFormat.length;
    const end = nameFormatInput.selectionEnd ?? start;
    nameFormat = nameFormat.slice(0, start) + token + nameFormat.slice(end);
    syncViewOptions();
    requestAnimationFrame(() => {
      nameFormatInput.focus();
      nameFormatInput.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function setSource(result: { file: string; output_dir: string }, book: LibraryItem | undefined) {
    sourceFile = result.file;
    outputDir = result.output_dir;
    sourceBook = book;
    bookInfo = undefined;
    pattern = '';
    preview = null;
    outcome = null;
    expandedContext = new Set();
    needsPreview = false;
    page = 0;
  }

  export async function openBook(book: LibraryItem) {
    if (isBusy) return;
    draft = undefined;
    onDraftSaved = onCancelDraft = undefined;
    busy = 'file';
    error = '';
    try {
      setSource(await selectSplitBook(book.id), book);
      prefaceMode = 'merge';
      pattern = '';
    } catch (cause) {
      error = String(cause);
      return;
    } finally {
      busy = null;
    }
    await runPreview();
  }

  export async function openDraft(item: ImportSplitDraft, finish: (replaced: boolean) => boolean, cancel: () => void) {
    if (isBusy) { cancel(); return; }
    draft = item;
    onDraftSaved = finish;
    onCancelDraft = cancel;
    error = '';
    busy = 'file';
    try {
      setSource(await selectSplitSource(item.path), undefined);
      prefaceMode = 'separate';
    } catch (cause) {
      error = String(cause);
      return;
    } finally { busy = null; }
    await runPreview();
  }

  function reviewBook() {
    const profile = draft?.profile ?? sourceBook?.profile ?? bookInfo?.profile ?? EMPTY_BOOK_PROFILE;
    bookTitle = draft?.title ?? sourceBook?.title ?? bookInfo?.title ?? (sourceFile.split(/[\\/]/u).at(-1) ?? '').replace(/\.[^.]+$/u, '');
    author = profile.author;
    language = profile.language ?? '';
    description = profile.description;
    categories = profile.categories.join(', ');
    saveDestination = draft ? 'replace' : 'new';
    bookDialog.showModal();
  }

  async function saveAndRead(event: SubmitEvent) {
    event.preventDefault();
    if (!preview || !bookTitle.trim() || isBusy) return;
    busy = 'apply';
    error = '';
    try {
      const id = await addSplitToLibrary(preview.revision, prefaceMode, bookTitle, {
        author, language, description, categories: categories.split(/[,\n]+/u),
        shortcut: draft?.profile.shortcut ?? sourceBook?.profile?.shortcut ?? false,
      }, saveDestination === 'replace' ? sourceBook?.id : undefined);
      bookDialog.close();
      const wasDraft = draft !== undefined;
      const replaced = saveDestination === 'replace';
      const hasMore = wasDraft && onDraftSaved?.(replaced);
      if (hasMore) leaveDraft();
      else {
        if (wasDraft && replaced) {
          draft = undefined;
          onDraftSaved = onCancelDraft = undefined;
        }
        onReadBook(id);
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function pickSourceFile() {
    if (isBusy) return;
    busy = 'file';
    error = '';
    let opened = false;
    try {
      const result = await chooseSplitFile();
      if (result) {
        draft = undefined;
        onDraftSaved = onCancelDraft = undefined;
        setSource(result, undefined);
        const data = (await inspectLibraryImport([result.file], rules))[0]?.metadata;
        if (data?.title) bookInfo = { path: result.file, title: data.title, profile: { ...EMPTY_BOOK_PROFILE, ...data } };
        opened = true;
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
    if (opened) await runPreview();
  }

  async function pickOutputDir() {
    if (isBusy) return;
    busy = 'outdir';
    error = '';
    try {
      const dir = await chooseSplitOutputDir();
      if (dir) {
        outputDir = dir;
        if (preview) {
          preview = await refreshSplitView(preview.revision, prefaceMode, nameFormat);
        }
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function runPreview() {
    if (!sourceFile || isBusy) return;
    busy = 'preview';
    error = '';
    outcome = null;
    expandedContext = new Set();
    page = 0;
    try {
      preview = await previewSplit({
        pattern,
        rules,
        position,
        preface_mode: prefaceMode,
        name_format: nameFormat,
      });
      if (pattern.trim()) savedRegexes = recordRegexUsage('split', pattern);
      outputDir = preview.output_dir;
      needsPreview = false;
    } catch (cause) {
      preview = null;
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function syncViewOptions() {
    if (!preview || isBusy) return;
    error = '';
    try {
      preview = await refreshSplitView(preview.revision, prefaceMode, nameFormat);
    } catch (cause) {
      error = String(cause);
    }
  }

  async function runBoundaryMutation(action: () => Promise<SplitPreview>) {
    if (!preview || isBusy) return;
    busy = 'edit';
    error = '';
    outcome = null;
    try {
      preview = await action();
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  function toggleContext(boundaryIndex: number) {
    const next = new Set(expandedContext);
    if (next.has(boundaryIndex)) next.delete(boundaryIndex);
    else next.add(boundaryIndex);
    expandedContext = next;
  }

  async function openRenameDialog(part: SplitPart) {
    editingPart = part;
    editingTitle = part.title;
    await tick();
    renameDialog.showModal();
  }

  async function saveBoundaryTitle() {
    if (!preview || !editingPart) return;
    const part = editingPart;
    const title = editingTitle.trim();
    if (!title) return;
    renameDialog.close();
    await runBoundaryMutation(() =>
      renameSplitBoundary(preview!.revision, part.boundary_index, title, prefaceMode, nameFormat),
    );
  }

  async function openAddDialog() {
    if (!preview || isBusy) return;
    searchQuery = '';
    searchHits = [];
    hasSearched = false;
    await tick();
    addDialog.showModal();
  }

  async function runSearch() {
    if (!preview || !searchQuery.trim() || busy === 'search') return;
    busy = 'search';
    error = '';
    try {
      searchHits = await searchSplitText(preview.revision, searchQuery);
      hasSearched = true;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function pickSearchHit(hit: SplitSearchHit) {
    if (!preview) return;
    addDialog.close();
    await runBoundaryMutation(() =>
      addSplitBoundary(preview!.revision, hit.line_start_byte, null, prefaceMode, nameFormat),
    );
  }

  async function confirmSplit() {
    confirmDialog.close();
    if (!preview || !preview.writable_count || isBusy) return;
    busy = 'apply';
    error = '';
    outcome = null;
    try {
      outcome = await applySplit(preview.revision, prefaceMode, nameFormat, overwrite);
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }
  observeToast("error", () => error);
  observeToast(() => outcome?.failure ? 'error' : 'success', () => outcome ? `Đã xuất ${outcome.written.length} tệp vào ${outcome.output_dir}.${outcome.skipped_empty ? '\nBỏ qua ' + outcome.skipped_empty + ' phần rỗng.' : ''}${outcome.failure ? '\nDừng tại ' + outcome.failure.filename + ': ' + outcome.failure.error : ''}` : null);
</script>

<section class="heading">
  <div>
    {#if draft}<BackButton label="Quay lại nhập sách" onclick={leaveDraft} disabled={isBusy} />{/if}
    <h1>Chia chương</h1>
    <p title={sourceFile}>{draft?.title || sourceBook?.title || bookInfo?.title || sourceFile.split(/[\\/]/u).at(-1) || 'Chọn một tệp sách để xem các mốc chương.'}</p>
  </div>
  <div class="split-top-actions">
    <button class="studio-icon-btn" type="button" title="Cài đặt chia chương" aria-label="Cài đặt chia chương"
      onclick={() => { rules = readChapterRules(); ruleError = ''; config.showModal(); }} disabled={isBusy}><StudioIcon name="settings" /></button>
    {#if !draft}<button class="button icon-label" type="button" onclick={pickSourceFile} disabled={isBusy}>
      <StudioIcon name="files" size={17} />{sourceFile ? 'Đổi tệp' : 'Chọn tệp'}
    </button>{/if}
  </div>
</section>
{#if sourceFile}
  <form class="split-add-rule" onsubmit={event => { event.preventDefault(); void runPreview(); }}>
    <input id="split-regex" bind:value={pattern} oninput={markStale} aria-label="Mẫu tiêu đề bổ sung"
      placeholder="Mẫu tiêu đề bổ sung (tùy chọn)" />
    <button class="button subtle icon-label" type="submit" disabled={isBusy}>
      <StudioIcon name="refresh" size={16} />{busy === 'preview' ? 'Đang tìm mốc…' : 'Tìm lại mốc'}
    </button>
  </form>
{/if}

<div class="workspace">
  <section class="proof" aria-label="Danh sách mốc chia" aria-busy={isBusy}>
    <div class="proof-head">
      <div>
        <h2>Mốc chia chương</h2>
        {#if preview}
          <p class="summary">
            {preview.parts.length} phần · {preview.writable_count} tệp sẽ xuất{warningCount ? ` · ${warningCount} lưu ý` : ''}
          </p>
        {/if}
      </div>

      {#if preview}
        <div class="split-toolbar">
          <button
            type="button"
            class="button subtle"
            disabled={isBusy}
            onclick={openAddDialog}
          >
            + Thêm mốc
          </button>
          <button
            type="button"
            class="button subtle icon-btn"
            aria-label="Hoàn tác chỉnh mốc"
            title="Hoàn tác chỉnh mốc"
            disabled={!preview.can_undo || isBusy}
            onclick={() =>
              runBoundaryMutation(() => undoSplit(preview!.revision, prefaceMode, nameFormat))}
          >
            ↶
          </button>
          <button
            type="button"
            class="button subtle icon-btn"
            aria-label="Làm lại chỉnh mốc"
            title="Làm lại chỉnh mốc"
            disabled={!preview.can_redo || isBusy}
            onclick={() =>
              runBoundaryMutation(() => redoSplit(preview!.revision, prefaceMode, nameFormat))}
          >
            ↷
          </button>
          <input
            class="search"
            type="search"
            aria-label="Lọc mốc chia"
            placeholder="Lọc tiêu đề…"
            bind:value={query}
            oninput={() => (page = 0)}
          />
        </div>
      {/if}
    </div>



    <div class="proof-body">
      {#if preview && pagedParts.length}
        {#if totalPages > 1}
          <div class="pager">
            <BackButton label="Trang trước" disabled={clampedPage === 0 || isBusy} onclick={() => (page = Math.max(0, clampedPage - 1))} />
            <span>Trang {clampedPage + 1} / {totalPages} ({filteredParts.length} mục)</span>
            <button
              type="button"
              class="button subtle"
              disabled={clampedPage >= totalPages - 1 || isBusy}
              onclick={() => (page = Math.min(totalPages - 1, clampedPage + 1))}
            >
              Trang sau →
            </button>
          </div>
        {/if}

        <ul class="boundary-list">
          {#each pagedParts as part (part.boundary_index)}
            <li class="boundary-card" class:has-warning={part.warnings.length > 0}>
              <div class="boundary-main">
                <div class="boundary-meta">
                  <span class="badge index">#{part.part_index + 1}</span>
                  {#if part.filename}
                    <code class="badge file">{part.filename}</code>
                  {:else}
                    <span class="badge warn">Bỏ qua</span>
                  {/if}
                  {#if part.is_preface}
                    <span class="badge accent">Mở đầu</span>
                  {/if}
                  {#if part.manual}
                    <span class="badge muted">Đã chỉnh</span>
                  {/if}
                  <span class="char-stat">{part.char_count.toLocaleString('vi-VN')} ký tự</span>
                </div>

                <div class="boundary-title">{part.title}</div>
                {#if part.preview}
                  <p class="boundary-snippet">{part.preview}</p>
                {/if}
                {#if part.warnings.length}
                  <p class="boundary-warn">{part.warnings.join(' · ')}</p>
                {/if}
              </div>

              <div class="boundary-actions">
                <button
                  type="button"
                  class="mini-btn"
                  title="Xem ngữ cảnh trước và sau mốc chia"
                  onclick={() => toggleContext(part.boundary_index)}
                >
                  {expandedContext.has(part.boundary_index) ? 'Ẩn ngữ cảnh' : 'Ngữ cảnh'}
                </button>
                <button
                  type="button"
                  class="mini-btn"
                  title="Đổi tiêu đề hiển thị"
                  disabled={isBusy}
                  onclick={() => openRenameDialog(part)}
                >
                  Sửa tên
                </button>
                {#if part.boundary_index > 0}
                  <button
                    type="button"
                    class="mini-btn"
                    aria-label={`Dời mốc ${part.part_index + 1} lên một dòng`}
                    title="Dời mốc lên 1 dòng"
                    disabled={isBusy}
                    onclick={() =>
                      runBoundaryMutation(() =>
                        nudgeSplitBoundary(
                          preview!.revision,
                          part.boundary_index,
                          -1,
                          prefaceMode,
                          nameFormat,
                        ),
                      )}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="mini-btn"
                    aria-label={`Dời mốc ${part.part_index + 1} xuống một dòng`}
                    title="Dời mốc xuống 1 dòng"
                    disabled={isBusy}
                    onclick={() =>
                      runBoundaryMutation(() =>
                        nudgeSplitBoundary(
                          preview!.revision,
                          part.boundary_index,
                          1,
                          prefaceMode,
                          nameFormat,
                        ),
                      )}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    class="mini-btn danger"
                    title="Gộp phần này vào chương trước"
                    disabled={isBusy}
                    onclick={() =>
                      runBoundaryMutation(() =>
                        mergeSplitBoundary(
                          preview!.revision,
                          part.boundary_index,
                          prefaceMode,
                          nameFormat,
                        ),
                      )}
                  >
                    Gộp
                  </button>
                {/if}
              </div>

              {#if expandedContext.has(part.boundary_index)}
                <div class="context-grid">
                  <div>
                    <small>Cuối phần trước</small>
                    <pre>{part.context_before || '(Đầu tệp nguồn)'}</pre>
                  </div>
                  <div>
                    <small>Đầu phần này</small>
                    <pre>{part.context_after || '(Trống)'}</pre>
                  </div>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <div class="empty">
          <div class="paper" aria-hidden="true"><span></span><span></span><span></span></div>
          {#if busy === 'preview'}
            <Skeleton />
          {:else if busy === 'apply'}
            <Skeleton />
          {:else if !sourceFile}
            <h3>Chọn tệp sách cần chia</h3>
            <p>Hỗ trợ xem trước mốc chia, chỉnh sửa ranh giới và xuất an toàn không ghi đè.</p>
          {:else if preview && !filteredParts.length}
            <h3>Không có mốc nào khớp bộ lọc</h3>
          {:else}
            <h3>{needsPreview ? 'Xem trước lại để cập nhật mốc chia' : 'Sẵn sàng phân tích'}</h3>
            <p>Bấm Xem trước để tự nhận diện, hoặc chọn quy tắc chia ở bên trái.</p>
          {/if}
        </div>
      {/if}
    </div>

    <footer class="proof-footer">
      <button type="button" class="button primary" disabled={isBusy || !preview?.writable_count} onclick={reviewBook}>
        <StudioIcon name="library" size={17} /> Lưu truyện…
      </button>
      <button
        class="button subtle"
        type="button"
        disabled={isBusy || !preview || preview.writable_count === 0}
        onclick={() => confirmDialog.showModal()}
      >
        Xuất tệp…
      </button>
    </footer>
  </section>
</div>

<dialog bind:this={bookDialog} aria-labelledby="split-book-title"
  oncancel={(event) => { if (isBusy) event.preventDefault(); }}>
  <h2 id="split-book-title">Lưu sách đã chia</h2>
  <form class="split-book-form" onsubmit={saveAndRead}>
    {#if sourceBook || draft}
      <label>Lưu kết quả
        <select bind:value={saveDestination}>
          <option value="new">Lưu truyện mới</option>
          <option value="replace">{draft ? 'Lưu vào truyện đang nhập' : 'Ghi đè truyện hiện tại'}</option>
        </select>
      </label>
      {#if sourceBook && saveDestination === 'replace'}<small>Việc chia lại sẽ đặt lại vị trí đọc và dấu trang theo chương.</small>{/if}
    {/if}
    <label>Tên truyện <input bind:value={bookTitle} maxlength="500" required /></label>
    <label>Tác giả <input bind:value={author} maxlength="300" /></label>
    <BookLanguageField bind:value={language} />
    <label>Danh mục <input bind:value={categories} /></label>
    <label>Mô tả <textarea bind:value={description} rows="3" maxlength="40000"></textarea></label>
    {#if error}<p role="alert">{error}</p>{/if}
    <div class="split-book-actions">
      <button type="button" class="button" disabled={isBusy} onclick={() => bookDialog.close()}>Hủy</button>
      <button type="submit" class="button primary" disabled={isBusy || !bookTitle.trim()}>{isBusy ? 'Đang lưu…' : saveDestination === 'replace' && sourceBook ? 'Ghi đè và đọc' : 'Lưu và đọc'}</button>
    </div>
  </form>
</dialog>

<dialog bind:this={config} class="split-config" aria-labelledby="split-config-title">
  <header class="split-top-actions">
    <h2 id="split-config-title">Cài đặt chia chương</h2>
    <button class="studio-icon-btn" type="button" aria-label="Đóng cài đặt" onclick={() => { rules = readChapterRules(); config.close(); }}><StudioIcon name="close" /></button>
  </header>
  <fieldset>
    <legend>Nhận diện tiêu đề TXT</legend>
    {#each chapterRules as [id, label, sample] (id)}
      <label class="chapter-rule"><span>{label}<small>{sample}</small></span>
        <input type="checkbox" role="switch" class="preference-switch" checked={!rules.disabled.includes(id)}
          onchange={event => { rules.disabled = event.currentTarget.checked ? rules.disabled.filter(value => value !== id) : [...rules.disabled, id]; }} />
      </label>
    {/each}
    <label class="chapter-rule"><span>Chia theo độ dài khi thiếu tiêu đề</span>
      <input type="checkbox" role="switch" class="preference-switch" bind:checked={rules.fallback} />
    </label>
    {#if rules.fallback}<label>Ký tự mỗi chương <input type="number" min="800" max="40000" step="100" bind:value={rules.size} /></label>{/if}
    <label class="saved-regex">Regex tiêu đề bổ sung
      <textarea bind:value={rules.custom} rows="3" maxlength="8192" spellcheck="false" placeholder={'^Tập \\d+'}></textarea>
      <small>Mỗi dòng một mẫu. Dùng cho cả nhập TXT và chia chương.</small>
    </label>
    {#if ruleError}<p role="alert" class="row-error">{ruleError}</p>{/if}
  </fieldset>
  <details><summary>Tùy chỉnh mốc và tệp xuất</summary>
    <label>Vị trí cắt
      <select bind:value={position}><option value="before">Trước dòng khớp</option><option value="after">Sau chuỗi khớp</option></select>
    </label>
    <label>Phần mở đầu
      <select bind:value={prefaceMode} onchange={syncViewOptions}><option value="separate">Tách riêng</option><option value="merge">Gộp vào chương đầu</option><option value="remove">Bỏ qua</option></select>
    </label>
    <label>Mẫu tên tệp <input bind:this={nameFormatInput} bind:value={nameFormat} oninput={syncViewOptions} /></label>
    <div class="tokens"><button type="button" onclick={() => insertToken('{num}')}>{'{num}'}</button><button type="button" onclick={() => insertToken('{num+1}')}>{'{num+1}'}</button></div>
    <button class="button subtle" type="button" onclick={pickOutputDir} disabled={!sourceFile || isBusy}>Thư mục xuất…</button>
    <label class="chapter-rule"><span>Ghi đè tệp đã có</span><input type="checkbox" role="switch" class="preference-switch" bind:checked={overwrite} /></label>
    <RegexHistory scope="split" items={savedRegexes} disabled={isBusy} onApply={item => applyPreset(item.pattern)} onChange={next => { savedRegexes = next; }} />
  </details>
  <footer class="dialog-actions">
    <button class="button subtle" type="button" onclick={() => { rules = chapterRulesDefaults(); }}>Khôi phục mặc định</button>
    <button class="button primary" type="button" onclick={useRules}>Áp dụng</button>
  </footer>
</dialog>

<dialog bind:this={confirmDialog} aria-labelledby="split-confirm-title">
  <h2 id="split-confirm-title">Xuất {preview?.writable_count ?? 0} tệp chương?</h2>
  <p title={outputDir}>Thư mục đích: <strong>{outputDir}</strong></p>
  {#if overwrite}
    <p class="row-error">Cảnh báo: Tệp trùng tên trong thư mục đích sẽ bị ghi đè.</p>
  {/if}
  <ul>
    {#each writableParts.slice(0, 5) as part (part.boundary_index)}
      <li>
        <span>{part.title}</span>
        <strong>{part.filename}</strong>
      </li>
    {/each}
  </ul>
  {#if writableParts.length > 5}
    <p>Và {writableParts.length - 5} tệp khác trong danh sách đã xem trước.</p>
  {/if}
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => confirmDialog.close()}>Hủy</button>
    <button type="button" class="button primary" onclick={confirmSplit}>Xác nhận chia chương</button>
  </div>
</dialog>

<dialog bind:this={renameDialog} aria-labelledby="rename-boundary-title">
  <h2 id="rename-boundary-title">Đổi tiêu đề mốc chia</h2>
  <p>Chỉ đổi nhãn hiển thị để dễ đối chiếu, không sửa nội dung văn bản gốc.</p>
  <label for="boundary-title-input">Tiêu đề</label>
  <input
    id="boundary-title-input"
    type="text"
    bind:value={editingTitle}
    onkeydown={(e) => e.key === 'Enter' && saveBoundaryTitle()}
  />
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => renameDialog.close()}>Hủy</button>
    <button
      type="button"
      class="button primary"
      disabled={!editingTitle.trim()}
      onclick={saveBoundaryTitle}
    >
      Lưu tiêu đề
    </button>
  </div>
</dialog>

<dialog class="line-confirmation" bind:this={addDialog} aria-labelledby="add-boundary-title">
  <h2 id="add-boundary-title">Thêm mốc chia thủ công</h2>
  <p>Tìm một dòng trong văn bản gốc rồi chọn dòng bắt đầu của chương mới.</p>
  <div class="search-row">
    <input
      type="search"
      placeholder="Nhập từ khóa dòng tiêu đề cần tìm…"
      bind:value={searchQuery}
      onkeydown={(e) => e.key === 'Enter' && runSearch()}
    />
    <button
      type="button"
      class="button primary"
      disabled={!searchQuery.trim() || busy === 'search'}
      onclick={runSearch}
    >
      {busy === 'search' ? 'Đang tìm…' : 'Tìm'}
    </button>
  </div>
  {#if searchHits.length}
    <ul class="hit-list">
      {#each searchHits as hit (hit.line_start_byte)}
        <li class="hit-item">
          <div>
            <span>Dòng {hit.line_number} · vị trí {hit.line_start_char}</span>
            <strong>{hit.snippet || '(dòng trống)'}</strong>
          </div>
          <button
            type="button"
            class="button subtle"
            disabled={hit.line_start_byte === 0}
            onclick={() => pickSearchHit(hit)}
          >
            Đặt mốc tại đây
          </button>
        </li>
      {/each}
    </ul>
  {:else if hasSearched}
    <p>Không tìm thấy dòng nào khớp từ khóa.</p>
  {/if}
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => addDialog.close()}>Đóng</button>
  </div>
</dialog>

<style>
  .split-top-actions, .split-add-rule { display: flex; align-items: center; gap: 8px; }
  .split-add-rule { margin-bottom: 12px; }
  .split-add-rule input { flex: 1; min-width: 0; }
  .split-config { width: min(520px, calc(100% - 24px)); }
  .split-config header { justify-content: space-between; }
  .split-config fieldset { border: 0; padding: 0; }
  .chapter-rule { display: flex; gap: 8px; align-items: center; justify-content: space-between; padding: 7px 0; }
  .chapter-rule small { display: block; color: var(--muted); }
  .split-config details { padding: 8px 0; }
  .saved-regex { display: grid; gap: 5px; margin-top: 12px; }
  .saved-regex small { color: var(--muted); }
  .split-config details label:not(.chapter-rule) { display: grid; gap: 5px; margin-block-start: 8px; }

  .split-book-form, .split-book-form label { display: grid; gap: .5rem; }
  .split-book-form { gap: .85rem; }
  .split-book-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; }
</style>
