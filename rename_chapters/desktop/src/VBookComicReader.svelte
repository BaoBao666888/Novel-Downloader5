<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import StudioIcon from './StudioIcon.svelte';
  import VBookComicPage from './VBookComicPage.svelte';
  import OcrWorkbench from './OcrWorkbench.svelte';
  import QuickTermEditor from './QuickTermEditor.svelte';
  import ReaderTextTools from './ReaderTextTools.svelte';
  import { comicSettings, rememberComicSettings, ocrLanguage, translateComicText, makeComicPatches, type ComicSettings, type ComicOcrResult } from './comic-translation';
  import { recognizeImages, listOcrModels } from './ocr-runtime';
  import { dichNgayNamesChanged, externalReplacementsChanged, isBuiltinTranslation, quickDictionaryChanges, defaultTranslation, type ReaderTranslation } from './reader-translation';
  import type { ComicPatch } from './ocr-layout';
  import type { VBookMediaImage } from './studio';

  let { extensionId, chapterUrl, chapterTitle, bookTitle, bookUrl, bookKey, images, controls, locale, active = true }: {
    extensionId: string; chapterUrl: string; chapterTitle: string; bookTitle?: string; bookUrl?: string;
    bookKey: string; images: VBookMediaImage[]; controls: boolean; locale: string; active?: boolean;
  } = $props();
  let refs: (ReturnType<typeof VBookComicPage> | undefined)[] = [];
  let edits = $state.raw(new Map<number, ComicPatch[]>());
  const patches = $derived.by(() => {
    const pages = new Map<number, ComicPatch[]>();
    for (const changes of edits.values()) {
      for (const patch of changes) {
        const previous = pages.get(patch.page) ?? [];
        pages.set(patch.page, [...previous.filter(entry => !overlaps(entry, patch)), patch]);
      }
    }
    return pages;
  });
  let showTranslation = $state(true);
  let anchor = $state<number | null>(null);
  let settings = $state<ComicSettings>();
  let shelf = $state<HTMLDivElement>();
  let visible = $state<number[]>([]);
  let working = $state<number>();
  let problem = $state('');
  const failedPages = new Set<number>();
  let termEditor: ReturnType<typeof QuickTermEditor>;
  let replacements: ReturnType<typeof ReaderTextTools>;
  let controller: AbortController | undefined;
  const scanned = new Map<number, ComicOcrResult>();
  const completed = new Set<number>();
  const manualOptions = new Map<number, { translation: ReaderTranslation; source: string }>();

  onMount(() => {
    settings = comicSettings(bookKey);
    const panel = shelf;
    if (!panel) return;
    const shown = new Set<number>();
    const watcher = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const page = Number((entry.target as HTMLElement).dataset.comicPage);
        if (entry.isIntersecting) shown.add(page);
        else shown.delete(page);
      }
      visible = [...shown].sort((a, b) => a - b);
    }, { root: panel.closest('.reader-scrollbar'), threshold: 0, rootMargin: '100px 0px' });
    for (const page of panel.querySelectorAll('[data-comic-page]')) watcher.observe(page);
    return () => { watcher.disconnect(); controller?.abort(); };
  });

  $effect(() => {
    const selected = settings;
    const engine = selected?.translation.engine;
    if (engine === 'qt') $quickDictionaryChanges;
    else if (engine === 'dichngay') $dichNgayNamesChanged;
    else $externalReplacementsChanged;
    untrack(() => {
      completed.clear();
      failedPages.clear();
      problem = '';
      controller?.abort();
    });
  });

  $effect(() => {
    if (!active || anchor !== null || !settings?.auto || !showTranslation || settings.translation.enabled === false) {
      controller?.abort();
      return;
    }
    if (working && visible.length && !visible.some(index => Math.abs(index - working!) <= 2)) {
      controller?.abort();
      return;
    }
    if (!working && visible.length) {
      const nearby = [...visible, visible.at(-1)! + 1];
      const page = nearby.find(index => index <= images.length && !completed.has(index) && !failedPages.has(index) && !manualOptions.has(index));
      if (page) untrack(() => void automatic(page));
    }
  });

  async function automatic(page: number) {
    if (!settings || working) return;
    const selected = settings;
    const cancel = new AbortController();
    controller = cancel;
    working = page;
    try {
      let raw = scanned.get(page);
      if (!raw) {
        const available = (await listOcrModels()).find(item => item.id === selected.model.id);
        if (!available?.installed) throw Error('Hãy tải lại model OCR trong cài đặt Dịch ảnh.');
        cancel.signal.throwIfAborted();
        raw = await recognizeImages(await readContext(page, cancel.signal), page, available, true, selected.merge, cancel.signal, () => {});
        cancel.signal.throwIfAborted();
        if (scanned.size >= 60) scanned.delete(scanned.keys().next().value!);
        scanned.set(page, raw);
      }
      const translated = await translateComicText(raw.regions, selected.translation, ocrLanguage(selected.model), bookKey,
        () => !cancel.signal.aborted);
      cancel.signal.throwIfAborted();
      manualOptions.delete(page);
      replacePatches(page, makeComicPatches(raw, translated));
      completed.add(page);
    } catch (cause) {
      if (!cancel.signal.aborted) {
        failedPages.add(page);
        problem = String(cause);
      }
    } finally {
      working = undefined;
      controller = undefined;
    }
  }

  function saveSettings(next: ComicSettings) {
    if (settings?.model.id !== next.model.id || settings.merge !== next.merge) scanned.clear();
    if (settings && (settings.model.id !== next.model.id || settings.merge !== next.merge
      || JSON.stringify(settings.translation) !== JSON.stringify(next.translation))) {
      edits = new Map();
      manualOptions.clear();
    }
    settings = next;
    rememberComicSettings(bookKey, next);
    if (next.auto) showTranslation = true;
    dialog?.close();
  }

  export function openSettings() {
    void open(0);
  }

  function edit(patch: ComicPatch, selection: ReturnType<typeof import('./selection').readerSelection>) {
    const manual = patch.anchor ? manualOptions.get(patch.anchor) : undefined;
    const choice = manual?.translation ?? settings?.translation ?? defaultTranslation;
    const source = manual?.source ?? ocrLanguage(settings?.model);
    const engine = choice.engine;
    async function refresh() {
      if (!patch.anchor) return;
      try {
        const output = await translateComicText([{ ...patch, text: patch.sourceText }], choice, source, bookKey, () => active);
        if (!active || !edits.has(patch.anchor)) return;
        const translated = output.get(patch.sourceText)?.trim();
        const old = edits.get(patch.anchor)!;
        replacePatches(patch.anchor, old.flatMap(entry => {
          if (entry.sourceText !== patch.sourceText) return [entry];
          return translated ? [{ ...entry, text: translated }] : [];
        }));
      } catch (error) { problem = String(error); }
    }
    if (isBuiltinTranslation(engine)) {
      termEditor.open(bookKey, selection, () => void refresh(), patch.sourceText, patch.text, engine === 'dichngay' ? 'dichngay' : 'qt');
    } else {
      void replacements.open({
        book: bookKey, title: chapterTitle, raw: patch.text, tool: 'replace',
        guess: async () => selection?.text ?? '',
        changed: async () => { externalReplacementsChanged.update(value => value + 1); await refresh(); },
      });
    }
  }
  let dialog = $state<HTMLDialogElement>();
  async function open(page: number) {
    anchor = page;
    await tick();
    dialog?.showModal();
  }

  async function readContext(page: number, signal: AbortSignal) {
    const from = Math.max(1, page - 1);
    const to = Math.min(images.length, page + 1);
    const context = [];
    for (let neighbor = from; neighbor <= to; neighbor++) {
      signal.throwIfAborted();
      const component = refs[neighbor - 1];
      if (!component) throw Error('Không mở được ảnh trang ' + neighbor + '.');
      try {
        context.push({ page: neighbor, image: await component.imageForOcr() });
      } catch (err) {
        throw Error('Không đọc được ảnh trang ' + neighbor + '. ' + String(err));
      }
    }
    return context;
  }

  const overlaps = (a: ComicPatch, b: ComicPatch) => {
    const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return width > 0 && height > 0 && width * height >= Math.min(a.width * a.height, b.width * b.height) * .5;
  };

  function replacePatches(page: number, next: ComicPatch[]) {
    const updated = new Map(edits);
    updated.delete(page);
    if (next.length) updated.set(page, next.map(patch => ({ ...patch, anchor: page })));
    edits = updated;
  }

  function overlay(next: ComicPatch[], translation: ReaderTranslation, model: ComicSettings['model']) {
    if (anchor) {
      manualOptions.set(anchor, { translation, source: ocrLanguage(model) });
      replacePatches(anchor, next);
      completed.add(anchor);
    }
    showTranslation = true;
    dialog?.close();
  }
</script>

{#if controls && (patches.size || working || problem)}
  <div class="comic-translation-tools">
    {#if working}<small role="status">Đang dịch trang {working}…</small>{/if}
    {#if problem}<button type="button" class="button subtle" title={problem} onclick={() => { failedPages.clear(); problem = ''; visible = [...visible]; }}>Thử dịch lại</button>{/if}
    {#if patches.size}<button type="button" class="button subtle icon-label" aria-pressed={showTranslation} onclick={() => showTranslation = !showTranslation}>
      <StudioIcon name="translate" size={17} />{showTranslation ? 'Xem ảnh gốc' : 'Hiện bản dịch'}
    </button>{/if}
  </div>
{/if}
<div class="comic-pages" bind:this={shelf} aria-label={images.length + ' trang truyện tranh'}>
  {#each images as image, index}
    <VBookComicPage bind:this={refs[index]} {extensionId} {chapterUrl} {chapterTitle} {bookTitle} {bookUrl} {image} {controls}
      page={index + 1} patches={showTranslation ? patches.get(index + 1) : undefined} onTranslate={() => open(index + 1)} onEdit={edit} />
  {/each}
</div>
{#if anchor !== null}
  <dialog class="comic-ocr-dialog" bind:this={dialog} aria-label="Dịch ảnh truyện tranh" onclose={() => anchor = null}>
    <OcrWorkbench comic={{ anchor, locale, book: bookKey, readContext, overlay, settings, saveSettings }} />
    <footer><button type="button" class="button subtle" onclick={() => dialog?.close()}>Đóng</button></footer>
  </dialog>
{/if}

<QuickTermEditor bind:this={termEditor} />
<ReaderTextTools bind:this={replacements} />

<style>
  .comic-ocr-dialog { width: min(600px, calc(100% - 24px)); max-height: 86dvh; overflow: auto; }
  .comic-ocr-dialog footer { display: flex; justify-content: flex-end; margin-top: 12px; }
  .comic-translation-tools { display: flex; align-items: center; justify-content: center; gap: 8px; margin-block: 8px; min-height: 38px; }
</style>
