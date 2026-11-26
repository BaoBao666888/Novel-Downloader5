<script lang="ts">
  import { untrack } from 'svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { readerBehavior } from './reader-behavior';
  import { toast } from './toasts';
  import { quickTranslateAuthors, vbookGetSnapshot, vbookTranslateMeta, type InstalledExtension, type VBookTranslateMeta } from './studio';
  import {
    defaultTranslation, dichNgayNamesChanged, quickDictionaryChanges, readerTranslations, rememberTranslation, storedTranslation, translateReaderValues,
    type ReaderTextKind, type ReaderTranslation, type TranslationScope,
  } from './reader-translation';

  const noText: string[] = [];

  let {
    active = true, scopeBook = '', extension = '', sourceLanguage = '', stickyOnce = false, controlLabel = 'Dịch truyện',
    text, tocText = noText, authors = noText, kind, onResult, onAuthors, onOriginal,
  }: {
    active?: boolean;
    stickyOnce?: boolean;
    controlLabel?: string;
    scopeBook?: string;
    extension?: string;
    sourceLanguage?: string;
    text: string[];
    tocText?: string[];
    authors?: string[];
    onAuthors?: (values: Map<string, string>) => void;
    onOriginal?: () => void;
    kind: ReaderTextKind;
    onResult: (values: Map<string, string>, engine?: string) => void;
  } = $props();

  let dialog: HTMLDialogElement;
  const id = $props.id();
  let engines = $state<InstalledExtension[]>([]);
  let meta = $state<VBookTranslateMeta>();
  let options = $state<ReaderTranslation>({ ...defaultTranslation });
  let showOptions = $state(false);
  let resultContext = '';
  let lastToc = new Map<string, string>();
  let scope = $state<TranslationScope>('once');
  let busy = $state(false);
  let loadingMeta = $state(false);
  let once = $state.raw<{ inputs: string[]; book: string; options: ReaderTranslation }>();
  let originalInputs = $state.raw<string[]>();
  let runId = 0;
  let metadataId = 0;
  let subtitleCache = new Map<string, string>();
  let subtitleCacheKey = '';
  let seenQuickRevision = -1;
  const fromLanguages = $derived(meta?.languages.filter(row => row.direction === 'from' || !row.direction) ?? []);
  const toLanguages = $derived(meta?.languages.filter(row => row.direction === 'to' || !row.direction) ?? []);
  const builtin = $derived(options.engine === 'qt' || options.engine === 'dichngay');

  $effect(() => {
    const saved = storedTranslation($readerTranslations, scopeBook, extension);
    const inputs = text;
    const chapters = tocText;
    const names = authors;
    const enabled = active;
    const original = originalInputs === inputs;
    const selection = once && (stickyOnce || once.inputs === inputs || kind === 'detail' && scopeBook && scopeBook === once.book) ? once.options : saved?.options;
    const trusted = $readerBehavior.trustSourceLanguage;
    const source = sourceLanguage;
    const context = kind;
    if (selection?.engine === 'qt') {
      if (seenQuickRevision !== $quickDictionaryChanges) {
        seenQuickRevision = $quickDictionaryChanges;
        subtitleCache.clear();
      }
    }
    const request = ++runId;
    if (selection?.engine === 'dichngay') void $dichNgayNamesChanged;
    const contextKey = JSON.stringify([scopeBook, extension, context, selection, source, trusted]);
    if (!enabled) return;
    const raw = original || !selection || selection.engine === 'raw';
    untrack(() => {
      busy = false;
      if (raw || contextKey !== resultContext) {
        lastToc.clear();
        onResult(new Map());
        onAuthors?.(new Map());
      }
      resultContext = contextKey;
      if (original || selection?.engine === 'raw') onOriginal?.();
    });
    if (raw || (!inputs.length && !chapters.length && !names.length)) return;
    const apply = setTimeout(() => {
      if (request === runId) void run(inputs, chapters, names, selection, context, source, trusted, request);
    }, 120);
    return () => { clearTimeout(apply); if (request === runId) runId += 1; };
  });

  async function run(inputs: string[], chapters: string[], authors: string[], selection: ReaderTranslation, context: ReaderTextKind, source: string, trust: boolean, request: number) {
    busy = true;
    try {
      const current = () => request === runId;
      if (current() && authors.some(name => name.trim())) {
        const names = [...new Set(authors.filter(name => name.trim()))];
        const mapped = selection.engine === 'qt' || selection.engine === 'dichngay'
          ? new Map((await quickTranslateAuthors(names)).map((name, index) => [names[index], name]))
          : await translateReaderValues(names, selection, 'detail', source, trust, current);
        if (current()) onAuthors?.(mapped);
      }
      const key = JSON.stringify([selection, context, source, trust, scopeBook]);
      if (stickyOnce && key !== subtitleCacheKey) {
        subtitleCacheKey = key;
        subtitleCache = new Map();
      }
      const sourceText = stickyOnce ? inputs.filter(text => !subtitleCache.has(text)) : inputs;
      const result = await translateReaderValues(sourceText, selection, context, source, trust, current, scopeBook);
      if (stickyOnce && current()) {
        for (const text of sourceText) subtitleCache.set(text, result.get(text) ?? text);
        onResult(new Map(inputs.map(text => [text, subtitleCache.get(text) ?? text])), selection.engine);
      }
      if (current() && !stickyOnce && chapters.length) onResult(new Map([...lastToc, ...result]), selection.engine);
      if (current() && chapters.length) {
        const names = await translateReaderValues(chapters, selection, 'tableOfContent', source, trust, current, scopeBook);
        if (!current()) return;
        lastToc = names;
        for (const [original, local] of names) result.set(original, local);
      }
      if (current() && !stickyOnce) onResult(result, selection.engine);
    } catch (error) {
      if (request === runId) toast('error', String(error));
    } finally {
      if (request === runId) busy = false;
    }
  }

  async function loadEngine(selected: string) {
    const request = ++metadataId;
    meta = undefined;
    if (selected === 'qt' || selected === 'dichngay') {
      options = { ...options, engine: selected,
        from: options.from === '' ? '' : 'zh',
        to: selected === 'dichngay' && options.to === 'hv' ? 'hv' : 'vi', model: '', style: '' };
      loadingMeta = false;
      return;
    }
    loadingMeta = true;
    try {
      const loaded = await vbookTranslateMeta(selected);
      if (request !== metadataId) return;
      meta = loaded;
      options = {
        engine: selected,
        from: fromLanguages.some(row => row.id === options.from) ? options.from : '',
        to: toLanguages.find(row => row.id === options.to)?.id || toLanguages.find(row => row.id === 'vi')?.id || toLanguages[0]?.id || '',
        model: loaded.models.some(row => row.id === options.model) ? options.model : loaded.models[0]?.id ?? '',
        style: loaded.styles.some(row => row.id === options.style) ? options.style : loaded.styles[0]?.id ?? '',
      };
    } catch (error) {
      if (request === metadataId) toast('error', String(error));
    } finally {
      if (request === metadataId) loadingMeta = false;
    }
  }

  async function open() {
    const saved = storedTranslation($readerTranslations, scopeBook, extension);
    options = { ...(saved && saved.options.engine !== 'raw' ? saved.options : options) };
    scope = saved?.scope ?? 'once';
    showOptions = false;
    dialog.showModal();
    void loadEngine(options.engine);
    try {
      engines = (await vbookGetSnapshot()).installed.filter(item => item.ext_type === 'translate');
    } catch (error) {
      toast('error', String(error));
    }
  }

  function apply() {
    dialog.close();
    subtitleCache.clear();
    originalInputs = undefined;
    const selection = { ...options };
    if (scope !== 'once') {
      once = undefined;
      rememberTranslation(scope, scopeBook, extension, selection);
    } else {
      once = { inputs: text, book: scopeBook, options: selection };
    }
  }

  function original() {
    runId += 1;
    busy = false;
    once = undefined;
    originalInputs = text;
    if (scope !== 'once') rememberTranslation(scope, scopeBook, extension, { ...defaultTranslation, engine: 'raw' });
    onResult(new Map());
    onOriginal?.();
    dialog.close();
  }
</script>

{#if active}
  <button type="button" class="studio-icon-btn reader-translate-button" aria-label={controlLabel}
    title={busy ? 'Đang dịch…' : controlLabel} aria-busy={busy} onclick={open}>
    <StudioIcon name="translate" size={22} />
  </button>
{/if}

<dialog class="translate-dialog" bind:this={dialog} aria-labelledby={id}>
  <header>
    <h2 {id}>{controlLabel}</h2>
    <button type="button" class="studio-icon-btn" aria-label="Đóng" title="Đóng" onclick={() => dialog.close()}><StudioIcon name="close" /></button>
  </header>
  <div class="fields">
    <div class="engine-list" role="group" aria-label="Công cụ dịch">
      {#each [{ id: 'qt', name: 'QT', icon_data_url: '' }, { id: 'dichngay', name: 'Dịch Ngay', icon_data_url: '' }, ...engines] as engine (engine.id)}
        <button type="button" class="engine" aria-pressed={options.engine === engine.id}
          aria-expanded={showOptions && options.engine === engine.id}
          onclick={() => {
            if (options.engine === engine.id) showOptions = !showOptions;
            else { options.engine = engine.id; showOptions = true; void loadEngine(engine.id); }
          }}>
          {#if engine.icon_data_url}<img src={engine.icon_data_url} alt="" />
          {:else}<StudioIcon name={engine.id === 'qt' ? 'reader' : engine.id === 'dichngay' ? 'translate' : 'puzzle'} size={18} />{/if}
          {engine.name}
        </button>
      {/each}
    </div>
    {#if showOptions}
    <div class="pair">
      <label>Từ
        <select bind:value={options.from} disabled={loadingMeta}>
          <option value="">Tự nhận diện</option>
          {#if builtin}<option value="zh">Tiếng Trung</option>
          {:else}{#each fromLanguages as row (row.id)}<option value={row.id}>{row.name || row.id}</option>{/each}
          {/if}
        </select>
      </label>
      <label>Sang
        <select bind:value={options.to} disabled={loadingMeta}>
          {#if builtin}
            <option value="vi">Tiếng Việt</option>
            {#if options.engine === 'dichngay'}<option value="hv">Hán Việt</option>{/if}
          {:else}
            {#each toLanguages as row (row.id)}<option value={row.id}>{row.name || row.id}</option>{/each}
          {/if}
        </select>
      </label>
    </div>
    {#if meta?.models.length}
      <label>Mô hình <select bind:value={options.model}>
        {#each meta.models as row (row.id)}<option value={row.id}>{row.name || row.id}</option>{/each}
      </select></label>
    {/if}
    {#if meta?.styles.length}
      <label>Văn phong <select bind:value={options.style}>
        {#each meta.styles as row (row.id)}<option value={row.id}>{row.name || row.id}</option>{/each}
      </select></label>
    {/if}
    {/if}
    <label>Áp dụng cho
      <select bind:value={scope}>
        <option value="once">Lần này</option>
        {#if scopeBook}<option value="book">Truyện này</option>{/if}
        {#if extension}<option value="extension">Nguồn này</option>{/if}
        <option value="all">Tất cả truyện</option>
      </select>
    </label>
    {#if sourceLanguage && $readerBehavior.trustSourceLanguage}
      <small>Ưu tiên ngôn ngữ nguồn công bố.</small>
    {/if}
  </div>
  <footer class="dialog-actions">
    <button type="button" class="button" onclick={original}>Nguyên văn</button>
    <button type="button" class="button primary icon-label" disabled={loadingMeta || !options.to || (!text.length && !tocText.length && !authors.length && scope === 'once')} onclick={apply}>
      <StudioIcon name="translate" size={17} /> Dịch ngay
    </button>
  </footer>
</dialog>

<style>
  .reader-translate-button { color: var(--accent); }
  .engine-list { display: flex; flex-wrap: wrap; gap: 6px; }
  .engine { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; min-height: 38px; border: 1px solid var(--line); border-radius: var(--radius-md); color: var(--ink); background: var(--sheet); }
  .engine[aria-pressed="true"] { color: var(--accent); background: var(--selection); border-color: var(--accent); }
  .engine img { width: 18px; height: 18px; object-fit: contain; }
  .translate-dialog { width: min(365px, calc(100% - 20px)); }
  header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  h2 { margin: 0; }
  .fields { display: grid; gap: 10px; padding-block: 10px; }
  label { display: grid; gap: 4px; min-width: 0; }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  small { color: var(--muted); }
</style>
