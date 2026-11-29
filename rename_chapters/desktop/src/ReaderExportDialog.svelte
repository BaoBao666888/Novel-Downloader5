<script module lang="ts">
  import type { EpubCover, EpubProgress, EpubSource } from './studio';

  export type ExportBook = {
    title: string;
    author: string;
    description: string;
    language: string;
    cover: EpubCover;
    coverPreview?: string;
    coverReferer?: string;
    extensionId?: string;
    chapters: { index: number; title: string; available?: boolean }[];
    comic?: boolean;
    current?: number;
    source: (indices: number[], reuseReadCache: boolean) => EpubSource;
    legacy?: (format: 'zip' | 'txt', indices: number[], reuseReadCache: boolean, onProgress: (progress: EpubProgress) => void) => Promise<{ path?: string; chapters?: number } | null>;
    chinese?: boolean;
  };
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import StudioIcon from './StudioIcon.svelte';
  import BookCover from './BookCover.svelte';
  import { toast } from './toasts';
  import {
    chooseEpubCover, exportReaderBook, vbookCancelDownload, vbookGetSnapshot, vbookTranslateMeta,
    type BookDocumentFormat, type EpubOptions, type EpubTranslation,
    type InstalledExtension, type VBookTranslateMeta, type PlainExportOptions,
  } from './studio';
  import { languageName, preferVietnamese } from './vbook-locale';
  import { isChineseBook } from './reader-translation';

  let dialog: HTMLDialogElement;
  let book = $state.raw<ExportBook>();
  let options = $state<EpubOptions>({
    title: '', author: '', description: '', language: 'und',
    includeIntro: true, includeTocPage: true, showChapterTitles: true,
  });
  let cover = $state<EpubCover>({ type: 'none' });
  let format = $state<BookDocumentFormat>('epub');
  const plainDefaults: PlainExportOptions = { bom: false, windowsNewlines: false, chapterFileTitles: true };
  function loadPlain(): PlainExportOptions {
    try {
      const saved = JSON.parse(localStorage.getItem('novel-studio-plain-export') || 'null');
      return {
        bom: saved?.bom === true, windowsNewlines: saved?.windowsNewlines === true,
        chapterFileTitles: saved?.chapterFileTitles !== false,
      };
    } catch { return { ...plainDefaults }; }
  }
  let plain = $state<PlainExportOptions>(loadPlain());
  let reuseReadCache = $state(true);
  let scope = $state<'all' | 'downloaded' | 'current' | 'range'>('all');
  let fromChapter = $state<number>();
  let toChapter = $state<number>();
  let engine = $state('original');
  let sourceLanguage = $state('');
  let targetLanguage = $state('vi');
  let model = $state('');
  let style = $state('');
  let engines = $state<InstalledExtension[]>([]);
  let meta = $state<VBookTranslateMeta>();
  let metaBusy = $state(false);
  let selectingCover = $state(false);
  let busy = $state(false);
  let cancelling = $state(false);
  let progress = $state<EpubProgress>();
  let receipt = $state<{ path?: string; bytes?: number; chapters?: number }>();
  let error = $state('');
  let epoch = 0;
  let metaEpoch = 0;

  const currentPosition = $derived((book?.chapters.findIndex(chapter => chapter.index === book?.current) ?? -1) + 1);
  const rangeValid = $derived(fromChapter !== undefined && toChapter !== undefined &&
    Number.isInteger(fromChapter) && Number.isInteger(toChapter) &&
    fromChapter >= 1 && fromChapter <= toChapter && toChapter <= (book?.chapters.length ?? 0));
  const chosen = $derived.by(() => {
    if (!book) return [];
    if (scope === 'range' && !rangeValid) return [];
    const start = scope === 'range' ? fromChapter! - 1 : scope === 'current' ? Math.max(0, currentPosition - 1) : 0;
    const end = scope === 'range' ? toChapter : undefined;
    return book.chapters.slice(start, end).filter(chapter => chapter.available !== false);
  });
  const missing = $derived(book && scope !== 'downloaded' ? (scope === 'range'
    ? rangeValid ? toChapter! - fromChapter! + 1 : 0
    : book.chapters.length - (scope === 'current' ? Math.max(0, currentPosition - 1) : 0)) - chosen.length : 0);
  const coverUrl = $derived(cover.type === 'custom' ? cover.data : cover.type === 'none' ? '' : book?.coverPreview || '');
  const comicZip = $derived(format === 'zip' && book?.comic === true);
  const plainFormat = $derived((format === 'txt' || format === 'zip') && !comicZip);
  const allowBuiltin = $derived(Boolean(book && (book.chinese ?? isChineseBook(book.language))));
  const fromLanguages = $derived(meta?.languages.filter(item => item.direction === 'from' || !item.direction) ?? []);
  const toLanguages = $derived(meta?.languages.filter(item => item.direction === 'to' || !item.direction) ?? []);
  const externalEngine = $derived(engines.find(item => item.id === engine));

  export async function open(value: ExportBook) {
    if (busy || selectingCover) return;
    const request = ++epoch;
    ++metaEpoch;
    book = value;
    cover = value.cover;
    options = {
      title: value.title, author: value.author, description: value.description,
      language: value.language || 'und', includeIntro: Boolean(value.description.trim()),
      includeTocPage: true, showChapterTitles: true,
    };
    format = 'epub';
    reuseReadCache = true;
    scope = value.comic ? 'downloaded' : 'all';
    fromChapter = 1;
    toChapter = value.chapters.length;
    engine = 'original';
    engines = [];
    meta = undefined;
    metaBusy = false;
    error = '';
    receipt = undefined;
    progress = undefined;
    await tick();
    if (!dialog.open) dialog.showModal();
    if (!value.comic) {
      void vbookGetSnapshot().then(snapshot => {
        if (request === epoch && dialog.open) engines = snapshot.installed.filter(ext => ext.scripts.translate);
      }).catch(() => {});
    }
  }

  async function setEngine(event: Event) {
    engine = (event.currentTarget as HTMLSelectElement).value;
    const request = ++metaEpoch;
    const selected = engines.find(item => item.id === engine);
    error = '';
    meta = undefined;
    metaBusy = Boolean(selected);
    options.language = engine === 'original' ? book?.language || 'und' : 'vi';
    if (!selected) return;
    try {
      const loaded = await vbookTranslateMeta(selected.id);
      if (request !== metaEpoch) return;
      meta = loaded;
      const raw = book?.language.toLowerCase().split('-')[0] ?? '';
      sourceLanguage = fromLanguages.find(item => item.id.toLowerCase() === raw)?.id ?? '';
      targetLanguage = preferVietnamese(toLanguages) || toLanguages[0]?.id || '';
      model = loaded.models[0]?.id ?? '';
      style = loaded.styles[0]?.id ?? '';
      syncLanguage();
    } catch (cause) {
      if (request === metaEpoch) error = String(cause);
    } finally {
      if (request === metaEpoch) metaBusy = false;
    }
  }

  function syncLanguage() {
    const code = targetLanguage.replace('_', '-');
    options.language = /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(code) ? code : 'und';
  }

  async function changeCover() {
    selectingCover = true;
    error = '';
    try {
      const data = await chooseEpubCover();
      if (data) cover = { type: 'custom', data };
    } catch (cause) {
      error = String(cause);
    } finally {
      selectingCover = false;
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!book || busy || (!chosen.length || missing)) return;
    if (!comicZip && (metaBusy || (externalEngine && !meta))) return;
    busy = true;
    cancelling = false;
    error = '';
    receipt = undefined;
    progress = undefined;
    try {
      const indices = chosen.map(chapter => chapter.index);
      const report = (value: EpubProgress) => { progress = value; };
      if (!comicZip) {
        const translation: EpubTranslation = externalEngine
          ? { engine: 'extension', id: externalEngine.id, from: sourceLanguage, to: targetLanguage, model, style }
          : { engine: engine as 'original' | 'qt' | 'hanViet' | 'dichNgay' };
        if (plainFormat) {
          try { localStorage.setItem('novel-studio-plain-export', JSON.stringify(plain)); } catch {}
        }
        receipt = (await exportReaderBook(format, options, book.source(indices, reuseReadCache), cover, translation, report, plain)) ?? undefined;
      } else {
        receipt = (await book.legacy?.('zip', indices, reuseReadCache, report)) ?? undefined;
      }
      if (receipt) toast('success', 'Đã xuất tệp truyện.');
    } catch (cause) {
      error = cancelling ? 'Đã hủy xuất sách.' : String(cause);
    } finally {
      busy = false;
      cancelling = false;
    }
  }

  async function stop() {
    if (cancelling) return;
    cancelling = true;
    try { await vbookCancelDownload(); }
    catch (cause) { error = String(cause); cancelling = false; }
  }
</script>

<dialog class="reader-export" bind:this={dialog} aria-label="Xuất sách"
  oncancel={(event) => { if (busy || selectingCover) event.preventDefault(); }}>
  <form onsubmit={submit}>
    <header class="export-header">
      <div><h2>Xuất sách</h2><span>{book?.title}</span></div>
      <button type="button" class="studio-icon-btn" title="Đóng" aria-label="Đóng"
        disabled={busy || selectingCover} onclick={() => dialog.close()}><StudioIcon name="close" /></button>
    </header>
    {#if book}
      <div class="export-scroll">
        <div class="export-layout">
          <aside class="export-preview">
            <div class="preview-cover">
              <BookCover title={options.title} url={coverUrl} referer={book.coverReferer} extensionId={book.extensionId} />
            </div>
            <div class="preview-meta">
              <strong title={options.title}>{options.title}</strong>
              {#if options.author}<span title={options.author}>{options.author}</span>{/if}
              <small>{format === 'zip' && book.comic ? 'CBZ' : format === 'markdown' ? 'MD' : format.toUpperCase()} · {chosen.length} chương</small>
            </div>
            {#if format === 'epub'}
              <div class="cover-tools">
                <button type="button" class="button subtle" disabled={busy || selectingCover} onclick={changeCover}>Đổi bìa</button>
                {#if cover.type !== 'none'}
                  <button type="button" class="studio-icon-btn" aria-label="Bỏ ảnh bìa" title="Bỏ ảnh bìa" disabled={busy || selectingCover} onclick={() => cover = { type: 'none' }}>
                    <StudioIcon name="trash" size={16} />
                  </button>
                {/if}
                {#if book.cover.type !== 'none' && cover !== book.cover && cover.type !== book.cover.type}
                  <button type="button" class="studio-icon-btn" title="Dùng ảnh bìa cũ" aria-label="Dùng ảnh bìa cũ"
                    disabled={busy || selectingCover} onclick={() => { if (book) cover = book.cover; }}><StudioIcon name="refresh" size={16} /></button>
                {/if}
              </div>
            {/if}
          </aside>
          <fieldset class="export-fields" disabled={busy || selectingCover}>
            <div class="export-group">
              <label>Định dạng
                <select bind:value={format}>
                  <option value="epub">EPUB · Sách điện tử</option>
                  {#if !book.comic}
                    <option value="docx">DOCX · Word</option>
                    <option value="html">HTML · Trang web</option>
                    <option value="markdown">MD · Markdown</option>
                  {/if}
                  {#if !book.comic || book.legacy}<option value="zip">{book.comic ? 'CBZ · Truyện tranh' : 'ZIP · Từng chương'}</option>{/if}
                  {#if !book.comic}<option value="txt">TXT · Một tệp văn bản</option>{/if}
                </select>
              </label>
              <label>Phạm vi
                <select bind:value={scope}>
                  <option value="all">Tất cả chương</option>
                  {#if book.comic}<option value="downloaded">Các chương đã tải</option>{/if}
                  {#if currentPosition > 0}<option value="current">Từ chương đang đọc</option>{/if}
                  <option value="range">Chọn khoảng chương</option>
                </select>
              </label>
              {#if scope === 'range'}
                <label>Từ chương<input type="number" min="1" max={book.chapters.length} bind:value={fromChapter} required /></label>
                <label>Đến chương<input type="number" min="1" max={book.chapters.length} bind:value={toChapter} required /></label>
              {/if}
              {#if book.extensionId && !book.comic}
                <label class="switch-line full"><span>Dùng lại chương đã xem</span>
                  <input type="checkbox" class="preference-switch" role="switch" bind:checked={reuseReadCache} />
                </label>
              {/if}
              {#if missing}
                <p class="export-warning">{missing} chương {book.comic ? 'chưa tải hoặc chưa mở được.' : 'chưa thể đọc từ nguồn.'}
                  {book.comic ? ' Tải đủ chương hoặc chọn khoảng khác.' : ' Hãy chọn khoảng chương có thể đọc.'}</p>
              {/if}
            </div>
            {#if !comicZip}
              <div class="export-group">
                <label class="full">Tên sách<input required maxlength="500" bind:value={options.title} /></label>
                <label>Tác giả<input maxlength="500" bind:value={options.author} /></label>
                <label>Ngôn ngữ sách<input required maxlength="63" bind:value={options.language} placeholder="vi, en, zh-Hant" /></label>
                <label class="full">Giới thiệu<textarea rows="3" maxlength="40000" bind:value={options.description}></textarea></label>
              </div>
              <div class="export-group">
                {#if !book.comic}
                  <label class="full">Nội dung
                    <select value={engine} onchange={setEngine}>
                      <option value="original">Nguyên văn</option>
                      {#if allowBuiltin}
                        <option value="qt">Quick Translator</option>
                        <option value="hanViet">Hán Việt</option>
                        <option value="dichNgay">Dịch ngay</option>
                      {/if}
                      {#each engines as item (item.id)}<option value={item.id}>{item.name}</option>{/each}
                    </select>
                  </label>
                  {#if metaBusy}<p class="muted full" role="status">Đang mở công cụ dịch…</p>{/if}
                  {#if externalEngine && meta}
                    <label>Từ ngôn ngữ<select bind:value={sourceLanguage}><option value="">Tự nhận diện</option>
                      {#each fromLanguages as item (item.id)}<option value={item.id}>{languageName(item.id, item.name)}</option>{/each}
                    </select></label>
                    <label>Sang ngôn ngữ<select bind:value={targetLanguage} onchange={syncLanguage}>
                      {#each toLanguages as item (item.id)}<option value={item.id}>{languageName(item.id, item.name)}</option>{/each}
                    </select></label>
                    {#if meta.models.length}<label>Mô hình<select bind:value={model}>
                      {#each meta.models as item (item.id)}<option value={item.id}>{item.name}</option>{/each}
                    </select></label>{/if}
                    {#if meta.styles.length}<label>Kiểu dịch<select bind:value={style}>
                      {#each meta.styles as item (item.id)}<option value={item.id}>{item.name}</option>{/each}
                    </select></label>{/if}
                  {/if}
                {/if}
                <label class="switch-line full"><span>{format === 'zip' ? 'Giới thiệu trong thông tin sách' : 'Phần giới thiệu'}</span><input type="checkbox" class="preference-switch" role="switch" bind:checked={options.includeIntro} /></label>
                <label class="switch-line full"><span>{format === 'zip' ? 'Kèm tệp mục lục' : 'Kèm mục lục'}</span><input type="checkbox" class="preference-switch" role="switch" bind:checked={options.includeTocPage} /></label>
                <label class="switch-line full"><span>Tiêu đề ở đầu chương</span><input type="checkbox" class="preference-switch" role="switch" bind:checked={options.showChapterTitles} /></label>
                {#if plainFormat}
                  <label class="switch-line full"><span>UTF-8 có BOM</span><input type="checkbox" class="preference-switch" role="switch" bind:checked={plain.bom} /></label>
                  <label class="switch-line full"><span>Xuống dòng kiểu Windows (CRLF)</span><input type="checkbox" class="preference-switch" role="switch" bind:checked={plain.windowsNewlines} /></label>
                  {#if format === 'zip'}
                    <label class="switch-line full"><span>Dùng tiêu đề làm tên tệp chương</span><input type="checkbox" class="preference-switch" role="switch" bind:checked={plain.chapterFileTitles} /></label>
                  {/if}
                {/if}
              </div>
            {/if}
          </fieldset>
        </div>
      </div>
      <footer class="export-footer">
        {#if error}<p role="alert" class="export-warning">{error}</p>{/if}
        {#if busy}
          <div role="status" class="export-status">
            <span>{cancelling ? 'Đang hủy…' : progress?.phase === 'saving' ? 'Đang lưu tệp…'
              : progress?.phase === 'chapters' ? `${progress.completed}/${progress.total} chương${progress.title ? ' · ' + progress.title : ''}`
              : progress ? 'Đang chuẩn bị sách…' : 'Đang chờ nơi lưu…'}</span>
            {#if progress?.phase === 'chapters' && book.extensionId}
              <small class="muted">{progress.reused} chương dùng lại{#if progress.completed < progress.total} · Chương thiếu sẽ lấy từ nguồn{/if}</small>
            {/if}
            <progress max={progress?.total || 1} value={progress?.phase === 'chapters' ? progress.completed : undefined} aria-label="Tiến độ xuất sách"></progress>
          </div>
        {:else if receipt}
          <div class="export-result" role="status"><StudioIcon name="check" size={18} />
            <span>{receipt.path || 'Đã lưu tệp.'}{#if receipt.bytes} · {(receipt.bytes / 1024 / 1024).toLocaleString('vi', { maximumFractionDigits: 2, minimumFractionDigits: 2 })} MB{/if}</span>
          </div>
        {/if}
        <div class="export-actions">
          {#if busy}
            <button type="button" class="button subtle" disabled={cancelling || !progress || progress.phase === 'saving'} onclick={stop}>Dừng xuất</button>
          {:else}
            <button type="button" class="button subtle" onclick={() => dialog.close()}>{receipt ? 'Xong' : 'Đóng'}</button>
            <button type="submit" class="button primary icon-label" disabled={selectingCover || (!chosen.length || missing > 0) || (!comicZip && (!options.title.trim() || metaBusy || (!!externalEngine && !meta)))}>
              <StudioIcon name="download" size={17} /> {receipt ? 'Xuất lại…' : format === 'epub' ? 'Lưu EPUB…' : 'Lưu tệp…'}
            </button>
          {/if}
        </div>
      </footer>
    {/if}
  </form>
</dialog>

<style>
  .reader-export { width: min(55rem, calc(100vw - 2rem)); max-width: none; padding: 0; max-height: calc(100dvh - 2rem); overflow: hidden; }
  form { display: flex; flex-direction: column; max-height: inherit; }
  .export-header, .export-footer { padding: .9rem 1.25rem; background: var(--surface); }
  .export-header { display: flex; align-items: center; justify-content: space-between; gap: .75rem; border-bottom: 1px solid var(--line); }
  .export-header div { min-width: 0; }
  h2 { margin: 0; }
  .export-header span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  .export-scroll { min-height: 0; overflow: auto; overscroll-behavior: contain; }
  .export-layout { display: grid; grid-template-columns: minmax(10rem, 14rem) minmax(0, 1fr); gap: 1.35rem; padding: 1.25rem; }
  .export-preview { align-self: start; position: sticky; top: 0; min-width: 0; display: grid; justify-items: center; gap: .65rem; padding: 1rem .8rem; border: 1px solid var(--line); border-radius: 14px; background: color-mix(in srgb, var(--surface) 92%, #aa8253); }
  .preview-cover { width: min(100%, 9.4rem); aspect-ratio: 2/3; overflow: hidden; border-radius: 4px 8px 8px 4px; box-shadow: 3px 5px 14px #0004; }
  .preview-cover :global(.book-cover) { width: 100%; height: 100%; aspect-ratio: auto; border-radius: inherit; }
  .preview-meta { display: grid; gap: .2rem; max-width: 100%; text-align: center; }
  .preview-meta strong, .preview-meta span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .preview-meta strong { font-family: Georgia, serif; font-size: 1.2rem; }
  .preview-meta small, .muted { color: var(--muted); }
  .cover-tools, .export-actions { display: flex; gap: .45rem; align-items: center; }
  .export-fields { min-width: 0; border: 0; margin: 0; padding: 0; display: grid; align-content: start; gap: .9rem; }
  .export-group { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: .7rem .85rem; }
  .export-group + .export-group { border-top: 1px solid var(--line); padding-top: .85rem; }
  .export-group label { min-width: 0; display: grid; gap: .25rem; font-size: .93rem; }
  .export-group input:not([type=checkbox]), .export-group select, textarea { width: 100%; min-width: 0; min-height: 2.45rem; }
  textarea { resize: vertical; }
  .full, .export-warning { grid-column: 1/-1; }
  label.switch-line { display: flex; align-items: center; justify-content: space-between; min-height: 2rem; }
  .export-footer { border-top: 1px solid var(--line); display: grid; gap: .55rem; }
  .export-actions { justify-content: flex-end; }
  .export-status { display: grid; gap: .35rem; font-size: .92rem; }
  .export-status span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  progress { width: 100%; accent-color: var(--accent); }
  .export-result { display: flex; align-items: start; gap: .45rem; overflow-wrap: anywhere; }
  .export-result :global(svg) { flex: none; }
  .export-warning { margin: 0; color: var(--danger, #b7542e); }
  @media (max-width: 590px) {
    .reader-export { width: calc(100vw - .75rem); max-height: calc(100dvh - .75rem); }
    .export-layout { grid-template-columns: minmax(0, 1fr); gap: .85rem; padding: .85rem; }
    .export-preview { position: static; grid-template-columns: 2.8rem minmax(0, 1fr); justify-items: start; padding: .65rem; }
    .preview-meta { text-align: left; }
    .preview-meta strong { font-size: 1.05rem; }
    .cover-tools { grid-column: 2; margin-top: -.4rem; }
    .export-header, .export-footer { padding: .7rem .85rem; }
  }
</style>
