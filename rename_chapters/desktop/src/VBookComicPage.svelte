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
  import OcrWorkbench from './OcrWorkbench.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { readerBehavior } from './reader-behavior';
  import { onMount, tick } from 'svelte';
  import { vbookReadImage, type VBookMediaImage } from './studio';

  let { extensionId, chapterUrl, chapterTitle, bookTitle, bookUrl, image, page, controls = true }: {
    extensionId: string;
    chapterUrl: string;
    chapterTitle: string;
    bookTitle?: string; bookUrl?: string;
    image: VBookMediaImage;
    page: number;
    controls?: boolean;
  } = $props();

  let container = $state<HTMLDivElement>();
  let src = $state('');
  let failure = $state('');
  let shown = $state(false);
  let measuredRatio = $state('');
  const ratio = $derived(image.width && image.height ? `${image.width} / ${image.height}` : measuredRatio || '2 / 3');
  let picture = $state<HTMLImageElement>();
  let showPlaceholder = $state(false);
  let placeholderTimer: ReturnType<typeof setTimeout>;
  let loading = $state(false);
  let ocrDialog = $state<HTMLDialogElement>();
  let ocrOpen = $state(false);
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

  async function load() {
    queued = false;
    if (!active || loading) return;
    src = '';
    shown = false;
    loading = true;
    failure = '';
    try {
      const data = await vbookReadImage(extensionId, chapterUrl, image, chapterTitle, page, bookTitle, bookUrl, $readerBehavior.cacheComicImages);
      const sig = atob(data.slice(0, 16));
      const mime = sig.startsWith('\x89PNG') ? 'png'
        : sig.startsWith('\xff\xd8\xff') ? 'jpeg'
        : sig.startsWith('GIF8') ? 'gif'
        : sig.startsWith('RIFF') && sig.slice(8) === 'WEBP' ? 'webp'
        : sig.slice(4) === 'ftypavif' ? 'avif' : '';
      if (!mime) throw new Error('Định dạng ảnh chưa hỗ trợ.');
      const address = `data:image/${mime};base64,${data}`;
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
      }
    } catch (cause) {
      if (active) { failure = String(cause); showPlaceholder = true; }
    } finally {
      if (active) loading = false;
    }
  }
</script>

<div class="comic-page" bind:this={container} class:page-ready={shown} style:--page-ratio={ratio}>
  {#if src}
    <img {src} bind:this={picture} alt={`Trang ${page}`} decoding="async" />
    {#if shown && controls}
      <button type="button" class="page-ocr" title="Nhận chữ từ trang này" aria-label={'Nhận chữ từ trang ' + page}
        onclick={async event => { event.stopPropagation(); ocrOpen = true; await tick(); ocrDialog?.showModal(); }}><StudioIcon name="ocr" size={18} /></button>
      <span class="page-badge" aria-hidden="true">{page}</span>
    {/if}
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
{#if ocrOpen}
  <dialog class="ocr-dialog" bind:this={ocrDialog} onclose={() => ocrOpen = false} aria-label={'Nhận chữ từ trang ' + page}>
    <OcrWorkbench pageImage={picture} {page} />
    <footer><button class="button subtle" onclick={() => ocrDialog?.close()}>Đóng</button></footer>
  </dialog>
{/if}

<style>
  .page-ocr { position: absolute; bottom: 6px; left: 6px; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%; background: #17212ccc; color: white; }
  .ocr-dialog { width: min(32rem, 94vw); max-height: 88dvh; overflow: auto; }
  .ocr-dialog footer { margin-top: 12px; text-align: end; }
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
