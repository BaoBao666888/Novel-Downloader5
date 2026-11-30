<script module lang="ts">
  const completed = new Map<string, string>();
  let cacheUnits = 0;
  function remember(key: string, value: string) {
    if (completed.has(key)) return;
    const size = key.length + value.length;
    if (size > 48000) return;
    completed.set(key, value);
    cacheUnits += size;
    while (cacheUnits > 1_500_000 || completed.size > 8000) {
      const first = completed.keys().next().value!;
      cacheUnits -= first.length + completed.get(first)!.length;
      completed.delete(first);
    }
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { languageName, preferVietnamese } from './vbook-locale';
  import StudioIcon from './StudioIcon.svelte';
  import { readerBehavior } from './reader-behavior';
  import { toast } from './toasts';
  import { offlineAsrStart, offlineAsrStop, cleanReaderText, vbookGetSnapshot, vbookTranslateMeta, type InstalledExtension, type VBookTranslateMeta } from './studio';
  import {
    isChineseBook, isBuiltinTranslation, defaultTranslation, externalReplacementsChanged, dichNgayNamesChanged, quickDictionaryChanges, readerTranslations, rememberTranslation, storedTranslation, translateReaderAuthors, translateReaderValues,
    type ReaderLabelEntry, type ReaderLabels, type ReaderTextKind, type ReaderTranslation, type TranslationScope,
  } from './reader-translation';

  const noText: string[] = [];
  const subtitleDefault = { ...defaultTranslation, engine: "", from: "" };

  let {
    active = true, showControl = true, scopeBook = '', extension = '', sourceLanguage = '', allowSubtitleBuiltins = false, chapterIdentity = '', stickyOnce = false, controlLabel = 'Dịch truyện',
    text = noText, tocText = noText, titles = noText, authors = noText, fallbackQT = false, labelEntries, onLabels,
    kind, onResult, onAuthors, onOriginal, onPending, onProgress, mediaSelection, onApply, configureOnly = false,
  }: {
    active?: boolean;
    showControl?: boolean;
    stickyOnce?: boolean;
    controlLabel?: string;
    scopeBook?: string;
    extension?: string;
    sourceLanguage?: string;
    allowSubtitleBuiltins?: boolean;
    chapterIdentity?: string;
    text?: string[];
    labelEntries?: ReaderLabelEntry[];
    onLabels?: (values: Map<string, ReaderLabels>) => void;
    tocText?: string[];
    titles?: string[];
    fallbackQT?: boolean;
    authors?: string[];
    onAuthors?: (values: Map<string, string>) => void;
    onOriginal?: () => void;
    onPending?: (pending: boolean) => void;
    onProgress?: (count: number, total: number) => void;
    mediaSelection?: ReaderTranslation | null;
    configureOnly?: boolean;
    onApply?: (settings: ReaderTranslation) => void;
    kind: ReaderTextKind;
    onResult?: (values: Map<string, string>, engine?: string, settings?: ReaderTranslation) => void;
  } = $props();

  let dialog: HTMLDialogElement;
  const id = $props.id();
  let engines = $state<InstalledExtension[]>([]);
  let meta = $state<VBookTranslateMeta>();
  let options = $state<ReaderTranslation>({ ...defaultTranslation });
  let pickerOpen = $state(false);
  let engineSearch = $state('');
  let translationEnabled = $state(false);
  const builtinEngines = [
    { id: 'qt', name: 'QT', icon_data_url: '' },
    { id: 'dichngay', name: 'Dịch Ngay', icon_data_url: '' },
  ];
  const mediaOnly = $derived(kind === 'subtitles');
  const engineList = $derived((mediaOnly && !allowSubtitleBuiltins) ? engines : [...builtinEngines, ...engines]);
  const selectedEngine = $derived(engineList.find(entry => entry.id === options.engine));
  const visibleEngines = $derived(engineList.filter(entry => entry.name.toLocaleLowerCase().includes(engineSearch.trim().toLocaleLowerCase())));
  let scope = $state<TranslationScope>('once');
  let busy = $state(false);
  let loadingMeta = $state(false);
  let once = $state.raw<{ inputs: string[]; book: string; chapter: string; options: ReaderTranslation }>();
  let runId = 0;
  let metadataId = 0;
  const fromLanguages = $derived(meta?.languages.filter(row => row.direction === 'from' || !row.direction) ?? []);
  const toLanguages = $derived(meta?.languages.filter(row => row.direction === 'to' || !row.direction) ?? []);
  const builtin = $derived(options.engine === 'qt' || options.engine === 'dichngay');

  $effect(() => {
    const saved = mediaOnly || configureOnly ? undefined : storedTranslation($readerTranslations, scopeBook, extension);
    const inputs = text;
    const chapters = tocText;
    const names = authors;
    const bookTitles = titles;
    const enabled = active && !configureOnly;
    const selection = once && (stickyOnce || once.inputs === inputs || chapterIdentity && chapterIdentity === once.chapter || kind === 'detail' && scopeBook && scopeBook === once.book) ? once.options : saved?.options ?? mediaSelection ?? (fallbackQT ? defaultTranslation : undefined);
    const trusted = $readerBehavior.trustSourceLanguage;
    const source = sourceLanguage;
    const context = kind;
    const revision = selection?.engine === 'qt' ? $quickDictionaryChanges
      : selection?.engine === 'dichngay' ? $dichNgayNamesChanged : $externalReplacementsChanged;
    const request = ++runId;
    if (!enabled) { untrack(() => { onPending?.(false); onProgress?.(0, 0); }); return; }
    if (labelEntries) {
      const entries = labelEntries;
      const preferences = $readerTranslations;
      const automatic = $readerBehavior.quickTranslation;
      const quick = $quickDictionaryChanges, dichNgay = $dichNgayNamesChanged, external = $externalReplacementsChanged;
      const result = new Map<string, ReaderLabels>();
      const jobs = entries.flatMap(entry => {
        const choice = once?.options ?? storedTranslation(preferences, entry.book, entry.extension)?.options
          ?? (automatic && isChineseBook(entry.language, entry.title + '\n' + (entry.chapter ?? '')) ? defaultTranslation : undefined);
        if (!choice || choice.enabled === false || choice.engine === 'raw') return [];
        const revision = choice.engine === 'qt' ? quick : choice.engine === 'dichngay' ? dichNgay : external;
        const keys = [entry.title, entry.author, entry.chapter].map((value, field) =>
          value?.trim() ? JSON.stringify(['reader-label', entry.book, entry.language, value, field, trusted, choice, revision]) : '');
        const originals = [entry.title, entry.author, entry.chapter];
        const cached = keys.map((key, i) => key ? completed.get(key) : originals[i]);
        if (keys.every((key, i) => !key || cached[i] !== undefined)) {
          result.set(entry.id, { title: cached[0] ?? entry.title, author: cached[1], chapter: cached[2] });
          return [];
        }
        if (isBuiltinTranslation(choice.engine) && !originals.some(value => value && /\p{Script=Han}/u.test(value))) return [];
        return [{ entry, choice, keys }];
      });
      untrack(() => {
        busy = jobs.length > 0;
        onPending?.(busy);
        if (result.size || !busy) onLabels?.(new Map(result));
      });
      if (!jobs.length) return;
      let offset = 0;
      const current = () => request === runId;
      const worker = async () => {
        while (current()) {
          const job = jobs[offset++];
          if (!job) return;
          const { entry, choice, keys } = job;
          try {
            const titles = await translateReaderValues([entry.title, entry.chapter ?? ''], choice,
              'detail', entry.language, trusted, current, entry.book);
            if (!current()) return;
            const authors = entry.author ? await translateReaderAuthors([entry.author], choice,
              entry.language, trusted, current, entry.book) : new Map<string, string>();
            if (!current()) return;
            const label = {
              title: titles.get(entry.title) ?? entry.title,
              author: entry.author ? authors.get(entry.author) ?? entry.author : undefined,
              chapter: entry.chapter ? titles.get(entry.chapter) ?? entry.chapter : undefined,
            };
            [label.title, label.author, label.chapter].forEach((value, i) => {
              if (keys[i] && value !== undefined) remember(keys[i], value);
            });
            result.set(entry.id, label);
          } catch {
            // Keep the original title if this source's translator fails.
          }
        }
      };
      const start = setTimeout(() => {
        void Promise.all(Array.from({ length: Math.min(3, jobs.length) }, worker)).then(() => {
          if (!current()) return;
          busy = false;
          onPending?.(false);
          onLabels?.(new Map(result));
        });
      }, 70);
      return () => { clearTimeout(start); if (current()) runId++; };
    }
    const raw = !selection || selection.enabled === false || selection.engine === 'raw' || mediaOnly && !allowSubtitleBuiltins && isBuiltinTranslation(selection.engine);
    if (raw) {
      untrack(() => {
        busy = false;
        onPending?.(false);
        onProgress?.(0, 0);
        onResult?.(new Map());
        onAuthors?.(new Map());
        if (selection?.enabled === false || selection?.engine === 'raw') onOriginal?.();
      });
      return;
    }

    const book = scopeBook;
    const prefix = JSON.stringify([book, extension, selection, source, trusted]);
    const result = new Map<string, string>();
    const authorResult = new Map<string, string>();
    const jobs = [
      { texts: inputs, kind: context, output: result },
      { texts: bookTitles, kind: 'detail' as const, output: result },
      { texts: chapters, kind: 'tableOfContent' as const, output: result },
      { texts: names, kind: 'author' as const, output: authorResult },
    ].map(job => {
      const key = (text: string) => JSON.stringify([prefix, revision, job.kind, text]);
      const missing = [...new Set(job.texts.filter(text => text.trim()))].filter(text => {
        const value = completed.get(key(text));
        if (value === undefined) return true;
        if (text !== value || mediaOnly) job.output.set(text, value);
        return false;
      });
      return { ...job, key, missing };
    });
    const publish = () => {
      onResult?.(result, selection.engine, selection);
      onAuthors?.(authorResult);
    };
    const total = jobs.reduce((count, job) => count + job.missing.length, 0);
    const waiting = total > 0;
    untrack(() => {
      busy = waiting;
      onPending?.(waiting);
      onProgress?.(0, total);
      if (!waiting) publish();
    });
    if (!waiting) return;

    let session: string | undefined;
    const stop = () => {
      if (session) { void offlineAsrStop(session).catch(() => {}); session = undefined; }
    };
    const apply = setTimeout(async () => {
      const current = () => request === runId;
      if (!current()) return;
      try {
        if (context === 'subtitles' && selection.engine !== 'qt') {
          session = await offlineAsrStart();
          if (!current()) { stop(); return; }
        }
        let count = 0;
        for (const { missing, kind, output, key } of jobs) {
          if (!missing.length) continue;
          let values: Map<string, string>;
          if (kind === 'author') {
            values = await translateReaderAuthors(missing, selection, source, trusted, current, book);
          } else {
            const cleanChapter = book && kind === 'chapterContent' && selection.engine !== 'qt' && selection.engine !== 'dichngay';
            const rawKey = (text: string) => JSON.stringify([prefix, 'before-cleanup', text]);
            const pending = cleanChapter ? missing.filter(text => !completed.has(rawKey(text))) : missing;
            values = await translateReaderValues(pending, selection, kind, source, trusted, current, book, session,
              processed => { if (current()) onProgress?.(count + processed, total); });
            if (!current()) return;
            if (cleanChapter) {
              for (const text of missing) {
                const raw = completed.get(rawKey(text)) ?? values.get(text) ?? text;
                remember(rawKey(text), raw);
                values.set(text, await cleanReaderText(book, raw));
                if (!current()) return;
              }
            }
          }
          if (!current()) return;
          count += missing.length;
          onProgress?.(count, total);
          for (const text of missing) {
            const value = values.get(text) ?? text;
            remember(key(text), value);
            if (text !== value || mediaOnly) output.set(text, value);
          }
        }
        if (current()) publish();
      } catch (error) {
        if (current()) {
          publish();
          toast('error', String(error));
        }
      } finally {
        stop();
        if (current()) {
          busy = false;
          onPending?.(false);
        }
      }
    }, 70);
    return () => { clearTimeout(apply); if (request === runId) runId += 1; stop(); };
  });

  async function loadEngine(selected: string, changed = false) {
    const request = ++metadataId;
    meta = undefined;
    if (selected === 'qt' || selected === 'dichngay') {
      options = { ...options, engine: selected,
        from: options.from === '' ? '' : 'zh',
        to: options.to === 'hv' ? 'hv' : 'vi', model: '', style: '' };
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
        to: (!changed && toLanguages.find(row => row.id === options.to)?.id) || preferVietnamese(toLanguages) || toLanguages[0]?.id || '',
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
    const saved = mediaOnly || configureOnly ? undefined : storedTranslation($readerTranslations, scopeBook, extension);
    const choice = once && (stickyOnce || once.inputs === text || chapterIdentity && chapterIdentity === once.chapter || kind === 'detail' && scopeBook && scopeBook === once.book)
      ? once.options : saved?.options ?? mediaSelection ?? (fallbackQT ? defaultTranslation : undefined);
    options = { ...(choice && choice.engine !== 'raw' ? choice : mediaOnly ? (allowSubtitleBuiltins ? defaultTranslation : subtitleDefault) : options) };
    translationEnabled = choice ? choice.engine !== 'raw' && choice.enabled !== false : true;
    scope = choice === once?.options && choice ? 'once' : saved?.scope ?? 'once';
    pickerOpen = false;
    engineSearch = '';
    dialog.showModal();
    if (options.engine && !mediaOnly) void loadEngine(options.engine);
    try {
      engines = (await vbookGetSnapshot()).installed.filter(item => item.ext_type === 'translate');
      if (mediaOnly) {
        if (!engineList.some(item => item.id === options.engine)) options.engine = engineList[0]?.id ?? '';
        if (options.engine) await loadEngine(options.engine);
        else meta = undefined;
      }
    } catch (error) {
      toast('error', String(error));
    }
  }

  function apply() {
    dialog.close();
    const selection = { ...options, enabled: translationEnabled };
    if (mediaOnly || configureOnly) {
      if (onApply) onApply(selection);
      else once = { inputs: text, book: scopeBook, chapter: chapterIdentity, options: selection };
    } else if (scope !== 'once') {
      once = undefined;
      rememberTranslation(scope, scopeBook, extension, selection);
    } else {
      once = { inputs: text, book: scopeBook, chapter: chapterIdentity, options: selection };
    }
  }

</script>

{#if active && showControl}
  <button type="button" class="studio-icon-btn reader-translate-button" aria-label={controlLabel}
    title={busy ? 'Đang dịch…' : controlLabel} aria-busy={busy} onclick={open}>
    <span class="translation-glyph"><StudioIcon name="translate" size={22} /></span>
  </button>
{/if}

<dialog class="translate-dialog" bind:this={dialog} aria-labelledby={id}>
  <header>
    <h2 {id}>{controlLabel}</h2>
    <button type="button" class="studio-icon-btn" aria-label="Đóng" title="Đóng" onclick={() => dialog.close()}><StudioIcon name="close" /></button>
  </header>
  <div class="fields">
    <div class="engine-toolbar">
      <button type="button" class="engine icon-label" aria-expanded={pickerOpen} aria-label={'Công cụ dịch · ' + (selectedEngine?.name ?? options.engine)}
        onclick={() => { pickerOpen = !pickerOpen; engineSearch = ''; }}>
        {@render engineBadge(selectedEngine ?? { id: options.engine, icon_data_url: '' })}
        <span>{selectedEngine?.name ?? (options.engine || 'Chọn tiện ích dịch')}</span><StudioIcon name="chevron" size={15} />
      </button>
      <label class="translation-enabled">
        <span>Dịch</span><input type="checkbox" role="switch" class="preference-switch" bind:checked={translationEnabled} aria-label="Bật dịch" />
      </label>
    </div>
    {#if pickerOpen}
      <div class="engine-picker">
        {#if engineList.length > 6}<input type="search" bind:value={engineSearch} placeholder="Tìm công cụ dịch…" aria-label="Tìm công cụ dịch" />{/if}
        <div class="engine-list" role="group" aria-label="Công cụ dịch">
          {#each visibleEngines as engine (engine.id)}
            <button type="button" class="engine-option" aria-pressed={engine.id === options.engine} onclick={() => {
              pickerOpen = false;
              if (engine.id !== options.engine) { options.engine = engine.id; void loadEngine(engine.id, true); }
            }}>
              {@render engineBadge(engine)}<span>{engine.name}</span>
              {#if engine.id === options.engine}<StudioIcon name="check" size={17} />{/if}
            </button>
          {:else}<small>Không tìm thấy công cụ dịch.</small>{/each}
        </div>
      </div>
    {/if}
    <div class="pair">
      <select aria-label="Ngôn ngữ gốc" bind:value={options.from} disabled={loadingMeta}>
        <option value="">Tự nhận diện</option>
        {#if builtin}<option value="zh">Tiếng Trung</option>
        {:else}{#each fromLanguages as row (row.id)}<option value={row.id}>{languageName(row.id, row.name)}</option>{/each}{/if}
      </select>
      <StudioIcon name="forward_nav" size={18} />
      <select aria-label="Ngôn ngữ đích" bind:value={options.to} disabled={loadingMeta}>
        {#if builtin}
          <option value="vi">Tiếng Việt</option>
          <option value="hv">Hán Việt</option>
        {:else}
          {#each toLanguages as row (row.id)}<option value={row.id}>{languageName(row.id, row.name)}</option>{/each}
        {/if}
      </select>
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
    {#if !mediaOnly && !configureOnly}<label>Áp dụng cho
      <select bind:value={scope}>
        <option value="once">Lần này</option>
        {#if scopeBook}<option value="book">Truyện này</option>{/if}
        {#if extension}<option value="extension">Nguồn này</option>{/if}
        <option value="all">Tất cả truyện</option>
      </select>
    </label>{/if}
  </div>
  <footer class="dialog-actions">
    <button type="button" class="button primary icon-label" disabled={translationEnabled && (loadingMeta || !options.engine || !options.to || mediaOnly && !builtin && !meta)} onclick={apply}>
      <StudioIcon name="save" size={17} /> Lưu
    </button>
  </footer>
</dialog>

{#snippet engineBadge(engine: { id: string; icon_data_url: string })}
  {#if engine.icon_data_url}<img class="engine-mark" src={engine.icon_data_url} alt="" />
  {:else}<span class="engine-mark"><StudioIcon name={engine.id === 'qt' ? 'reader' : engine.id === 'dichngay' ? 'translate' : 'puzzle'} size={19} /></span>{/if}
{/snippet}

<style>
   .reader-translate-button { color: var(--accent); position: relative; isolation: isolate; }
  .translation-glyph { display: grid; place-items: center; z-index: 1; }
  .reader-translate-button[aria-busy='true']::before {
    content: ''; position: absolute; inset: 3px; border-radius: 50%; padding: 2px;
    background: conic-gradient(from 0deg, transparent 52%, var(--accent), #8cf3eb 98%, transparent);
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    animation: translation-orbit 1s linear infinite; pointer-events: none;
  }
  :global([data-motion='none']) .reader-translate-button[aria-busy='true']::before { animation: none; }
  @keyframes translation-orbit { to { transform: rotate(1turn); } }
  @media (prefers-reduced-motion: reduce) {
    .reader-translate-button[aria-busy='true']::before { animation: none; }
  }
  .engine-toolbar, .translation-enabled { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .engine, .engine-option { display: flex; align-items: center; gap: 8px; padding: 5px 8px; min-height: 42px; border: 1px solid var(--line); border-radius: var(--radius-md); color: var(--ink); background: var(--sheet); min-width: 0; }
  .engine span:not(.engine-mark), .engine-option span:not(.engine-mark) { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .engine-picker { min-height: 0; display: grid; gap: 7px; padding: 7px; background: var(--inset); border-radius: var(--radius-md); }
  .engine-list { display: grid; gap: 4px; overflow-y: auto; max-height: min(245px, 30dvh); padding: 2px; }
  .engine-option[aria-pressed="true"] { color: var(--accent); background: var(--selection); }
  .engine-option span:not(.engine-mark) { flex: 1; text-align: start; }
  .engine-mark { display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; object-fit: contain; color: var(--accent); background: var(--accent-soft); flex-shrink: 0; }
  .translate-dialog { width: min(395px, calc(100% - 20px)); }
  header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  h2 { margin: 0; }
  .fields { display: grid; gap: 11px; padding-block: 10px; }
  label:not(.translation-enabled) { display: grid; gap: 4px; min-width: 0; }
  .pair { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 8px; color: var(--accent); }
  .pair select { min-width: 0; width: 100%; }
  small { color: var(--muted); }
</style>
