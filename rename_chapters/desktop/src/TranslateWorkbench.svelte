<script lang="ts">
  import {
    exportTranslatedTextFile,
    getReaderNameSets,
    pickAndReadTranslateTextFile,
    translateFreeText,
    type FreeTextTranslateResult,
    type NameSetState,
    type TranslationMode,
  } from './studio';

  type Props = {
    active?: boolean;
    parentBusy?: boolean;
    onTranslationSettings?: () => void;
  };

  let { active = true, parentBusy = false, onTranslationSettings }: Props = $props();

  let sourceText = $state('');
  let resultText = $state('');
  let translationMode = $state<TranslationMode>('server');
  let nameSetState = $state<NameSetState | null>(null);
  let selectedSetName = $state('');
  let loadedFilePath = $state('');
  let loadedEncoding = $state('');
  let lastResult = $state<FreeTextTranslateResult | null>(null);
  let busy = $state<'file' | 'vi' | 'hv' | 'export' | null>(null);
  let notice = $state('');
  let error = $state('');

  const isBusy = $derived(parentBusy || busy !== null);
  const availableSetNames = $derived(
    nameSetState ? Object.keys(nameSetState.sets) : ['Mặc định'],
  );

  async function refreshNameSets() {
    try {
      const state = await getReaderNameSets(null);
      nameSetState = state;
      if (!selectedSetName || !Object.prototype.hasOwnProperty.call(state.sets, selectedSetName)) {
        selectedSetName = state.active_set || availableSetNames[0] || 'Mặc định';
      }
    } catch {
      // Giữ danh sách hiện tại nếu store chưa sẵn sàng.
    }
  }

  $effect(() => {
    if (active) {
      void refreshNameSets();
    }
  });

  async function handlePickFile() {
    if (isBusy) return;
    busy = 'file';
    error = '';
    notice = '';
    try {
      const loaded = await pickAndReadTranslateTextFile();
      if (!loaded) return;
      sourceText = loaded.text;
      loadedFilePath = loaded.path;
      loadedEncoding = loaded.encoding;
      notice = `Đã nạp tệp (${loaded.encoding.toUpperCase()}) · ${loaded.text.length.toLocaleString('vi-VN')} ký tự.`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function runTranslate(lang: 'vi' | 'hv') {
    if (isBusy) return;
    if (!sourceText.trim()) {
      error = 'Vui lòng nhập hoặc mở tệp văn bản gốc cần dịch.';
      return;
    }
    busy = lang;
    error = '';
    notice = '';
    try {
      const res = await translateFreeText({
        text: sourceText,
        translation_mode: translationMode,
        target_lang: lang,
        set_name: selectedSetName || null,
      });
      resultText = res.translated_text;
      lastResult = res;
      notice =
        lang === 'hv'
          ? `Đã dịch Hán-Việt (${res.missing_count} dòng).`
          : `Đã dịch tiếng Việt (${res.translation_mode}) · ${res.name_hit_count} Name áp dụng · ${res.cache_hit_count} cụm từ cache.`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function handleCopyResult() {
    if (!resultText.trim()) return;
    error = '';
    try {
      await navigator.clipboard.writeText(resultText);
      notice = 'Đã sao chép kết quả dịch vào bộ nhớ tạm.';
    } catch (cause) {
      error = `Không thể sao chép: ${String(cause)}`;
    }
  }

  async function handleExportResult() {
    if (isBusy || !resultText.trim()) return;
    busy = 'export';
    error = '';
    notice = '';
    try {
      const savedPath = await exportTranslatedTextFile(resultText, 'ket-qua-dich.txt');
      if (savedPath) {
        notice = `Đã xuất kết quả ra: ${savedPath}`;
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  function handleClear() {
    if (isBusy) return;
    sourceText = '';
    resultText = '';
    loadedFilePath = '';
    loadedEncoding = '';
    lastResult = null;
    error = '';
    notice = '';
  }
</script>

<section class="translate-workbench" aria-labelledby="free-translate-title">
  <header class="heading translate-header">
    <div>
      <h1 id="free-translate-title">Dịch văn bản</h1>
      <p>
        Dịch nhanh đoạn văn bản hoặc tệp TXT tiếng Trung sang tiếng Việt (dùng chung Name/VP &amp;
        Translation Memory) hoặc phiên âm Hán-Việt.
      </p>
    </div>
    <div class="translate-toolbar-actions">
      <button
        id="translate-load-file-btn"
        type="button"
        class="button"
        disabled={isBusy}
        onclick={handlePickFile}
      >
        {busy === 'file' ? 'Đang đọc tệp…' : 'Mở tệp TXT…'}
      </button>
      <button
        id="translate-clear-btn"
        type="button"
        class="button"
        disabled={isBusy || (!sourceText && !resultText)}
        onclick={handleClear}
      >
        Xóa hết
      </button>
      {#if onTranslationSettings}
        <button
          id="translate-settings-btn"
          type="button"
          class="button"
          disabled={isBusy}
          onclick={onTranslationSettings}
        >
          Cài đặt dịch
        </button>
      {/if}
    </div>
  </header>

  <div class="translate-controls-bar" role="region" aria-label="Tùy chọn dịch văn bản">
    <label class="translate-field">
      <span>Chế độ dịch Việt</span>
      <select id="translate-mode-select" bind:value={translationMode} disabled={isBusy}>
        <option value="server">Server (DichNgay + Name/VP)</option>
        <option value="tm_translate_beta">TM Translate Beta (giữ cấu trúc)</option>
      </select>
    </label>

    <label class="translate-field">
      <span>Bộ Name áp dụng</span>
      <select id="translate-nameset-select" bind:value={selectedSetName} disabled={isBusy}>
        {#each availableSetNames as name (name)}
          <option value={name}>{name}</option>
        {/each}
      </select>
    </label>

    <div class="translate-run-group">
      <button
        id="translate-run-vi-btn"
        type="button"
        class="button primary"
        disabled={isBusy || !sourceText.trim()}
        onclick={() => runTranslate('vi')}
      >
        {busy === 'vi' ? 'Đang dịch Việt…' : 'Dịch Việt'}
      </button>
      <button
        id="translate-run-hv-btn"
        type="button"
        class="button"
        disabled={isBusy || !sourceText.trim()}
        onclick={() => runTranslate('hv')}
      >
        {busy === 'hv' ? 'Đang dịch Hán-Việt…' : 'Dịch Hán-Việt'}
      </button>
    </div>
  </div>

  {#if error}
    <p class="translate-banner translate-error" role="alert">{error}</p>
  {/if}
  {#if notice}
    <p class="translate-banner translate-notice" aria-live="polite">{notice}</p>
  {/if}

  <div class="translate-panes">
    <section class="translate-pane" aria-labelledby="translate-source-label">
      <div class="translate-pane-head">
        <label id="translate-source-label" for="translate-source-input">Văn bản gốc</label>
        <span class="translate-meta">
          {sourceText.length.toLocaleString('vi-VN')} ký tự
          {#if loadedEncoding}· {loadedEncoding.toUpperCase()}{/if}
        </span>
      </div>
      {#if loadedFilePath}
        <p class="translate-file-path" title={loadedFilePath}>{loadedFilePath}</p>
      {/if}
      <textarea
        id="translate-source-input"
        class="translate-textarea"
        bind:value={sourceText}
        disabled={isBusy}
        placeholder="Dán văn bản tiếng Trung cần dịch vào đây hoặc bấm Mở tệp TXT…"
      ></textarea>
    </section>

    <section class="translate-pane" aria-labelledby="translate-result-label">
      <div class="translate-pane-head">
        <label id="translate-result-label" for="translate-result-output">Kết quả dịch</label>
        <div class="translate-result-actions">
          <span class="translate-meta">
            {resultText.length.toLocaleString('vi-VN')} ký tự
            {#if lastResult?.target_lang === 'vi' && lastResult.active_set}
              · Name: {lastResult.active_set}
            {/if}
          </span>
          <button
            id="translate-copy-btn"
            type="button"
            class="button"
            disabled={isBusy || !resultText.trim()}
            onclick={handleCopyResult}
          >
            Sao chép
          </button>
          <button
            id="translate-export-btn"
            type="button"
            class="button"
            disabled={isBusy || !resultText.trim()}
            onclick={handleExportResult}
          >
            {busy === 'export' ? 'Đang lưu…' : 'Xuất kết quả…'}
          </button>
        </div>
      </div>
      <textarea
        id="translate-result-output"
        class="translate-textarea"
        bind:value={resultText}
        placeholder="Kết quả dịch sẽ hiển thị tại đây. Bạn có thể chỉnh sửa trực tiếp trước khi sao chép hoặc xuất tệp TXT."
      ></textarea>
    </section>
  </div>
</section>

<style>
  .translate-workbench {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .translate-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
  }

  .translate-toolbar-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .translate-controls-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 0.9rem;
    padding: 0.85rem 1rem;
    border: 1px solid var(--line);
    border-radius: 0.75rem;
    background: var(--surface);
  }

  .translate-field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 14rem;
    flex: 1 1 15rem;
  }

  .translate-field span {
    font-size: 0.85rem;
    color: var(--muted);
    font-weight: 500;
  }

  .translate-field select {
    padding: 0.5rem 0.65rem;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    background: var(--surface-strong, var(--surface));
    color: inherit;
    font: inherit;
  }

  .translate-run-group {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-left: auto;
  }

  .translate-banner {
    margin: 0;
    padding: 0.65rem 0.9rem;
    border-radius: 0.6rem;
    font-size: 0.9rem;
  }

  .translate-error {
    border: 1px solid color-mix(in srgb, #e5484d 55%, var(--line));
    background: color-mix(in srgb, #e5484d 12%, var(--surface));
  }

  .translate-notice {
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--muted);
  }

  .translate-panes {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  @media (max-width: 860px) {
    .translate-panes {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .translate-pane {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    padding: 0.9rem;
    border: 1px solid var(--line);
    border-radius: 0.75rem;
    background: var(--surface);
  }

  .translate-pane-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .translate-pane-head label {
    font-weight: 600;
  }

  .translate-result-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .translate-meta {
    font-size: 0.82rem;
    color: var(--muted);
  }

  .translate-file-path {
    margin: 0;
    font-size: 0.8rem;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .translate-textarea {
    width: 100%;
    min-height: 24rem;
    resize: vertical;
    padding: 0.75rem;
    border: 1px solid var(--line);
    border-radius: 0.6rem;
    background: var(--bg, transparent);
    color: inherit;
    font: inherit;
    line-height: 1.6;
    box-sizing: border-box;
  }
</style>
