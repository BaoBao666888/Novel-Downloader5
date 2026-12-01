<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { comicPrefs, comicInsetMin, comicInsetMax } from './reader-preferences';
  import { invoke } from '@tauri-apps/api/core';
  import StudioIcon from './StudioIcon.svelte';
  import VBookComicPage from './VBookComicPage.svelte';
  import OcrWorkbench from './OcrWorkbench.svelte';
  import QuickTermEditor from './QuickTermEditor.svelte';
  import ReaderTextTools from './ReaderTextTools.svelte';
  import { comicSettings, rememberComicSettings, ocrLanguage, translateComicText, makeComicPatches, type ComicSettings, type ComicOcrResult } from './comic-translation';
  import { recognizeImages } from './ocr-runtime';
  import { dichNgayNamesChanged, externalReplacementsChanged, isBuiltinTranslation, quickDictionaryChanges, defaultTranslation, type ReaderTranslation } from './reader-translation';
  import type { ComicPatch } from './ocr-layout';
  import type { VBookMediaImage } from './studio';

  let { onReady, extensionId, chapterUrl, chapterTitle, bookTitle, bookUrl, bookKey, images, controls, locale, active = true }: {
    onReady?: () => void;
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
  let stage = $state<'image' | 'ocr' | 'translate'>('image');
  let percent = $state(0);
  let pageErrors = $state.raw(new Map<number, string>());
  const prefetchCount = 2;
  const failedPages = new Set<number>();
  let termEditor: ReturnType<typeof QuickTermEditor>;
  let replacements: ReturnType<typeof ReaderTextTools>;
  let controller: AbortController | undefined;
  const scanned = new Map<number, ComicOcrResult>();
  const completed = new Set<number>();
  const manualOptions = new Map<number, { translation: ReaderTranslation; source: string }>();

  const book = $derived({ extension:extensionId, book_url:bookUrl || chapterUrl, chapter_url:chapterUrl,
    title:chapterTitle, book_title:bookTitle || chapterTitle });
  let removed = $state<number[]>([]);
  let trashVersion = 0;
  let trashReady = $state(false);
  let trashBusy = $state(false);
  onMount(() => {
    let mounted = true;
    void invoke<[number[] | null, number]>('comic_page_cache',{book,page:0,settings:'removed'}).then(([pages, token])=>{
      if (mounted) {removed = pages ?? []; trashVersion=token; trashReady=true;}
    }).catch(e=>problem=String(e));
    return ()=>{mounted=false;};
  });
  async function removePage(page:number, restore=false) {
    if (!trashReady || trashBusy) return;
    trashBusy=true;
    const next=restore ? removed.filter(p=>p!==page) : [...new Set([...removed,page])];
    try {
      await invoke('comic_page_cache',{book,page:0,settings:'removed',value:next,generation:trashVersion});
      removed=next;
    } catch(e){problem=String(e);} finally {trashBusy=false;}
  }
  function zoomPage(panel: HTMLElement) {
    const reader = panel.closest<HTMLElement>('.reader-scrollbar');
    if (!reader) return;
    let pinch = 0;
    function scale(factor: number, x: number, y: number) {
      if (!reader) return;
      const page = document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-comic-page]');
      const before = page?.getBoundingClientRect();
      const oldWidth = panel.getBoundingClientRect().width;
      const inset = Math.round((reader.clientWidth - oldWidth * factor) / 2);
      comicPrefs.update(prefs => ({ ...prefs, comicInset: Math.max(comicInsetMin, Math.min(comicInsetMax, inset)) }));
      if (before && before.width && before.height && page) {
        void tick().then(()=>{
          const after = page.getBoundingClientRect();
          reader.scrollLeft += after.left + (x-before.left) * after.width/before.width - x;
          reader.scrollTop += after.top + (y-before.top) * after.height/before.height - y;
        });
      }
    }
    function wheel(e: WheelEvent) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? reader!.clientHeight : 1);
      scale(Math.exp(-Math.max(-320, Math.min(320,pixels)) * .002), e.clientX, e.clientY);
    }
    function touch(e: TouchEvent) {
      if (e.touches.length !== 2) { pinch = 0; return; }
      const [a,b] = e.touches;
      const distance = Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY);
      if (pinch && distance) scale(distance/pinch,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
      pinch = distance;
      e.preventDefault();
      e.stopPropagation();
    }
    const events = ['touchstart','touchmove','touchend','touchcancel'] as const;
    reader.addEventListener('wheel',wheel,{passive:false,capture:true});
    for (const name of events) reader.addEventListener(name,touch,{passive:false,capture:true});
    return {destroy(){
      reader.removeEventListener('wheel',wheel,true);
      for (const name of events) reader.removeEventListener(name,touch,true);
    }};
  }

  onMount(() => {
    settings = comicSettings(bookKey);
    const panel = shelf;
    if (!panel) return;
    const scroll = panel.closest('.reader-scrollbar');

    let frame = 0;
    function measure() {
      frame = 0;
      const pages = panel!.querySelectorAll<HTMLElement>('[data-comic-page]');
      const viewport = scroll?.getBoundingClientRect();
      const top = Math.max(0, viewport?.top ?? 0);
      const bottom = Math.min(window.innerHeight, viewport?.bottom ?? window.innerHeight);
      const shown: number[] = [];
      if (bottom > top) {
        // Pages have a stable vertical order even while their images are loading.
        let first = 0, end = pages.length;
        while (first < end) {
          const middle = (first + end) >>> 1;
          if (pages[middle].getBoundingClientRect().bottom <= top) first = middle + 1;
          else end = middle;
        }
        for (let index = first; index < pages.length; index++) {
          const bounds = pages[index].getBoundingClientRect();
          if (bounds.top >= bottom) break;
          if (bounds.height > 0) shown.push(index + 1);
        }
      }
      if (visible.length !== shown.length || visible.some((page, index) => page !== shown[index])) visible = shown;
    }
    function requestMeasure() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    const observer = new ResizeObserver(requestMeasure);
    observer.observe(panel);
    if (scroll) observer.observe(scroll);
    scroll?.addEventListener('scroll', requestMeasure, { passive: true });
    window.addEventListener('scroll', requestMeasure, { passive: true });
    window.addEventListener('resize', requestMeasure, { passive: true });
    requestMeasure();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scroll?.removeEventListener('scroll', requestMeasure);
      window.removeEventListener('scroll', requestMeasure);
      window.removeEventListener('resize', requestMeasure);
      controller?.abort();
    };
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
      pageErrors = new Map();
      problem = '';
      controller?.abort();
    });
  });

  $effect(() => {
    if (!active || !trashReady || anchor !== null || !settings?.auto || !showTranslation || settings.translation.enabled === false) {
      controller?.abort();
      return;
    }
    if (working && visible.length && !visible.some(index => Math.abs(index - working!) <= prefetchCount)) {
      controller?.abort();
      return;
    }
    if (!working && visible.length) {
      const nearby = [...visible, ...Array.from({ length: prefetchCount }, (_, offset) => visible.at(-1)! + offset + 1)];
      const page = nearby.find(index => index <= images.length && !removed.includes(index) && !completed.has(index) && !failedPages.has(index) && !manualOptions.has(index));
      if (page) untrack(() => void automatic(page));
    }
  });

  async function recognizePage(page:number, model:ComicSettings['model'], merge:boolean, signal:AbortSignal, progress:(fraction:number)=>void) {
    const slot = {book,page,settings:JSON.stringify(['ocr-2',model.id,merge,images.length])};
    const [cached,generation] = await invoke<[ComicOcrResult | null, number]>('comic_page_cache',slot);
    signal.throwIfAborted();
    if (cached) return cached;
    const inputs = await readContext(page, signal);
    const result = await recognizeImages(inputs,page,model,true,merge,signal,progress);
    signal.throwIfAborted();
    await invoke('comic_page_cache',{...slot,value:result,generation});
    return result;
  }
  async function automatic(page: number) {
    if (!settings || working) return;
    const selected = settings;
    const cancel = new AbortController();
    controller = cancel;
    working = page;
    percent = 0;
    stage = 'image';
    try {
      let raw = scanned.get(page);
      if (!raw) {
        raw = await recognizePage(page, selected.model, selected.merge, cancel.signal,
          fraction => { stage = 'ocr'; percent = Math.floor(fraction * 100); });
        if (scanned.size >= 60) scanned.delete(scanned.keys().next().value!);
        scanned.set(page, raw);
      }
      stage = 'translate';
      const translated = await translateComicText(raw.regions, selected.translation, ocrLanguage(selected.model), bookKey,
        () => !cancel.signal.aborted);
      cancel.signal.throwIfAborted();
      manualOptions.delete(page);
      replacePatches(page, makeComicPatches(raw, translated));
      completed.add(page);
    } catch (cause) {
      if (!cancel.signal.aborted) {
        failedPages.add(page);
        const message = String(cause);
        pageErrors = new Map(pageErrors).set(page, message);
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
    const current = refs[page - 1];
    if (!current) throw Error('Không mở được trang ' + page + '.');
    const context = [{ page, image: await current.imageForOcr() }];
    for (const neighbor of [page - 1, page + 1]) {
      signal.throwIfAborted();
      const component = refs[neighbor - 1];
      if (!component || removed.includes(neighbor)) continue;
      try { context.push({ page: neighbor, image: await component.imageForOcr() }); }
      catch { /* Keep translating the chosen page when an adjacent image is unavailable. */ }
    }
    return context.sort((left, right) => left.page - right.page);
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
{#if controls && removed.length}<details><summary>Ảnh đã xóa ({removed.length})</summary>{#each removed as p}<button class="button subtle" disabled={trashBusy} onclick={()=>removePage(p,true)}>Khôi phục trang {p}</button>{/each}</details>{/if}
<div use:zoomPage style:--comic-inset={$comicPrefs.comicInset + 'px'} class="comic-pages" bind:this={shelf} aria-label={images.length + ' trang truyện tranh'}>
  {#each images as image, index}
    {#if removed.includes(index+1)}<div data-comic-page={index+1} class="removed">Trang {index+1} đã xóa <button class="button subtle" onclick={()=>removePage(index+1,true)}>Khôi phục</button></div>{:else}
    <VBookComicPage onRemove={()=>removePage(index+1)} canRemove={trashReady && !trashBusy} {onReady} bind:this={refs[index]} {extensionId} {chapterUrl} {chapterTitle} {bookTitle} {bookUrl} {image} {controls}
      page={index + 1} patches={showTranslation ? patches.get(index + 1) : undefined} onTranslate={() => open(index + 1)} onEdit={edit}
      translationStatus={working === index + 1 ? (stage === 'image' ? 'Đang mở ảnh…' : stage === 'translate'
        ? 'Đang dịch…' : 'Đang nhận chữ · ' + percent + '%') : ''}
      translationError={showTranslation ? pageErrors.get(index + 1) : undefined}
      onRetryTranslation={() => {
        failedPages.delete(index + 1);
        const updated = new Map(pageErrors);
        updated.delete(index + 1);
        pageErrors = updated;
        visible = [...visible];
      }} />{/if}
  {/each}
</div>
{#if anchor !== null}
  <dialog class="comic-ocr-dialog" bind:this={dialog} aria-label="Dịch ảnh truyện tranh" onclose={() => anchor = null}>
    <OcrWorkbench comic={{ anchor, locale, book: bookKey, recognizePage, overlay, settings, saveSettings }} />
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
