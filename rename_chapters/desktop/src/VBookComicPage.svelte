<script module lang="ts">
  type QueuedImage = { load: () => Promise<void>; position: () => number };
  const imageQueue: QueuedImage[] = [];
  let running = 0;
  function pumpImages() {
    while (running < 6 && imageQueue.length) {
      let closest = 0;
      let distance = Infinity;
      for (const [index, request] of imageQueue.entries()) {
        const nextDistance = request.position();
        if (nextDistance < distance) { distance = nextDistance; closest = index; }
      }
      const [next] = imageQueue.splice(closest, 1);
      running += 1;
      void next.load().finally(() => { running -= 1; pumpImages(); });
    }
  }
</script>

<script lang="ts">
  import { longPress } from './long-press';
  import ComicTranslationPatch from './ComicTranslationPatch.svelte';
  import type { ReaderSelection } from "./selection";
  import { fitComicPatches, type ComicPatch } from './ocr-layout';
  import StudioIcon from './StudioIcon.svelte';
  import { readerBehavior } from './reader-behavior';
  import { onMount, tick } from 'svelte';
  import { vbookReadImage, type VBookMediaImage } from './studio';

  let { canRemove, onRemove, onReady, extensionId, chapterUrl, chapterTitle, bookTitle, bookUrl, image, page, controls = true, patches = [], onTranslate, onEdit, translationStatus = '', translationError, onRetryTranslation }: {
    canRemove:boolean; onRemove:()=>void;
    onReady?: () => void;
    extensionId: string;
    chapterUrl: string;
    chapterTitle: string;
    bookTitle?: string; bookUrl?: string;
    image: VBookMediaImage;
    page: number;
    controls?: boolean;
    patches?: ComicPatch[];
    onTranslate: () => void;
    translationStatus?: string;
    translationError?: string;
    onRetryTranslation: () => void;
    onEdit: (patch: ComicPatch, selection: ReaderSelection | null) => void;
  } = $props();

  let container = $state<HTMLDivElement>();
  let src = $state('');
  let failure = $state('');
  let shown = $state(false);
  let measuredRatio = $state('');
  const ratio = $derived(measuredRatio || (image.width && image.height ? `${image.width} / ${image.height}` : '2 / 3'));
  let picture = $state<HTMLImageElement>();
  let showPlaceholder = $state(false);
  let placeholderTimer: ReturnType<typeof setTimeout>;
  let loading = $state(false);
  let imageRequest: Promise<string> | undefined;
  let queued = false;
  let active = true;

  onMount(() => {
    if (!container) return;
    if (page <= 10 || typeof IntersectionObserver !== 'function') {
      schedule();
      return () => { active = false; clearTimeout(placeholderTimer); };
    }
    const scrollRoot = container.closest('.reader-scrollbar');
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        schedule();
      }
    }, { root: scrollRoot, rootMargin: '3600px 0px 14000px' });
    observer.observe(container);
    return () => { active = false; clearTimeout(placeholderTimer); observer.disconnect(); };
  });

  let menu: HTMLDivElement;
  function actions(e:MouseEvent) {
    if (!shown) return;
    e.preventDefault(); e.stopPropagation();
    menu.showPopover();
    menu.style.left=Math.max(4,Math.min(innerWidth-menu.offsetWidth-4,e.clientX))+'px';
    menu.style.top=Math.max(4,Math.min(innerHeight-menu.offsetHeight-4,e.clientY))+'px';
  }
  function savePage(){
    menu.hidePopover();
    const a=document.createElement('a'); a.href=src;
    a.download='Trang '+page+'.'+src.slice(11).split(';')[0]; a.click();
  }
  function schedule() {
    if (queued || loading) return;
    queued = true;
    showPlaceholder = false;
    clearTimeout(placeholderTimer);
    placeholderTimer = setTimeout(() => { showPlaceholder = true; }, 550);
    imageQueue.push({
      load,
      position: () => {
        if (!active || !container) return -1;
        const bounds = container.getBoundingClientRect();
        return bounds.bottom < 0 ? 20_000 - bounds.bottom : Math.max(0, bounds.top);
      },
    });
    pumpImages();
  }

  function readAddress() {
    if (imageRequest) return imageRequest;
    imageRequest = (async () => {
      const data = await vbookReadImage(extensionId, chapterUrl, image, chapterTitle, page, bookTitle, bookUrl, $readerBehavior.cacheComicImages);
      const sig = atob(data.slice(0, 16));
      const mime = sig.startsWith('\x89PNG') ? 'png'
        : sig.startsWith('\xff\xd8\xff') ? 'jpeg'
        : sig.startsWith('GIF8') ? 'gif'
        : sig.startsWith('RIFF') && sig.slice(8) === 'WEBP' ? 'webp'
        : sig.slice(4) === 'ftypavif' ? 'avif' : '';
      if (!mime) throw new Error('Định dạng ảnh chưa hỗ trợ.');
      return `data:image/${mime};base64,${data}`;
    })().finally(() => { imageRequest = undefined; });
    return imageRequest;
  }

  export async function imageForOcr() {
    if (shown && picture) return picture;
    const loaded = new Image();
    loaded.src = src || await readAddress();
    await loaded.decode();
    return loaded;
  }

  async function load() {
    queued = false;
    if (!active || loading) return;
    src = '';
    shown = false;
    loading = true;
    failure = '';
    try {
      const address = await readAddress();
      if (!active) return;
      src = address;
      await tick();
      const decoded = picture;
      if (!decoded) return;
      await decoded.decode();
      if (active && decoded.naturalWidth && decoded.naturalHeight) {
        measuredRatio = `${decoded.naturalWidth} / ${decoded.naturalHeight}`;
        clearTimeout(placeholderTimer);
        shown = true;
        onReady?.();
      }
    } catch (cause) {
      if (active) { failure = String(cause); showPlaceholder = true; }
    } finally {
      if (active) loading = false;
    }
  }
</script>

<div use:longPress={actions} class="comic-page" data-comic-page={page} bind:this={container} class:page-ready={shown} style:--page-ratio={ratio}>
  {#if src}
    <div class="comic-art" style:--image-aspect={ratio}>
      <div class="comic-surface">
        <img {src} bind:this={picture} alt={`Trang ${page}`} decoding="async" />
        {#each fitComicPatches(patches, picture && picture.naturalHeight ? picture.naturalWidth / picture.naturalHeight : 1) as patch}
          <ComicTranslationPatch {patch} onEdit={selection => onEdit(patch, selection)} />
        {/each}
      </div>
    </div>
    {#if shown && controls}
      <button type="button" class="page-ocr" title="Dịch ảnh truyện tranh" aria-label={'Dịch ảnh trang ' + page}
        onclick={event => { event.stopPropagation(); onTranslate(); }}><StudioIcon name="translate" size={18} /></button>
      <span class="page-badge" aria-hidden="true">{page}</span>
    {/if}
  {/if}
  {#if translationError}
    <div class="page-translation-status">
      <span>Trang {page} · {translationError}</span>
      <button type="button" class="button subtle" onclick={event => { event.stopPropagation(); onRetryTranslation(); }}>Thử lại</button>
    </div>
  {:else if translationStatus}
    <span class="page-translation-status" role="status">{translationStatus}</span>
  {/if}
  {#if !shown && showPlaceholder}
    <div class="page-placeholder" class:page-failed={failure} aria-label={`Trang ${page}`} aria-busy={!failure}>
      <div class="page-number">
        <span>Trang</span>
        <strong>{page}</strong>
        {#if failure}
          <small>{failure}</small>
          {#if controls}
            <button class="button" type="button" onclick={schedule} disabled={loading}>Thử lại</button>
          {/if}
        {/if}
      </div>
    </div>
  {/if}
</div>
<div bind:this={menu} popover="auto" class="image-menu"><button class="button subtle" onclick={savePage}>Lưu ảnh</button>
<button class="button subtle" disabled={!canRemove} onclick={()=>{menu.hidePopover();onRemove();}}>Xóa ảnh</button></div>
<style>
  .image-menu {position:fixed; margin:0; padding:4px; border:1px solid var(--line); background:var(--sheet); border-radius:var(--radius-sm);}
  .page-translation-status {
    position: sticky; z-index: 2; top: 10px; margin: 8px 8px 0 auto; max-width: min(26rem, 90%);
    width: fit-content; padding: 6px 10px; display: flex; gap: 8px; align-items: center;
    border-radius: var(--radius-sm); color: white; background: #17212ce6; overflow-wrap: anywhere;
  }
  .page-ocr { position: absolute; bottom: 6px; left: 6px; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%; background: #17212ccc; color: white; }
  .comic-art { position: absolute; inset: 0; container-type: size; }
  .comic-surface {
    position: absolute; inset: 50% auto auto 50%; transform: translate(-50%, -50%);
    width: min(100cqw, calc(100cqh * (var(--image-aspect)))); aspect-ratio: var(--image-aspect);
  }
  .comic-page {
    width: 100%; position: relative; aspect-ratio: var(--page-ratio);
    background: color-mix(in srgb, var(--reader-ink) 4%, var(--reader-page));
  }
  .comic-page img {
    width: 100%; height: 100%; inset: 0; position: absolute; object-fit: contain;
    opacity: 0; transition: opacity 180ms ease-out; display: block;
  }
  .comic-page.page-ready img { opacity: 1; }
  .page-badge {
    position: absolute; inset-block-end: 8px; inset-inline-end: 8px;
    padding: 2px 7px; border-radius: 999px;
    background: rgb(0 0 0 / 0.56); color: #fff;
    font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums;
    pointer-events: none; opacity: 0.72;
  }
  .page-placeholder {
    display: grid; place-items: center; position: absolute; inset: 0; overflow: clip;
    color: var(--reader-ink); transition: opacity 180ms ease-out;
  }
  .page-number {
    position: sticky; top: 64px; align-self: start; margin-block-start: min(16vh, 112px);
    display: grid; place-items: center; gap: 4px; z-index: 1; text-align: center; padding: 12px;
  }
  .page-number span { opacity: .68; font-size: .73rem; text-transform: uppercase; letter-spacing: .06em; }
  .page-number strong { font: 650 clamp(24px, 5vw, 42px)/1 var(--reader-font); font-variant-numeric: tabular-nums; }
  .page-number small { max-width: 38ch; overflow-wrap: anywhere; opacity: .82; }
  .page-number button { margin-top: 8px; }
  :global([data-motion='none']) .comic-page img, :global([data-motion='none']) .page-placeholder { transition: none; }
  @media (prefers-reduced-motion: reduce) { .comic-page img, .page-placeholder { transition: none; } }
</style>
