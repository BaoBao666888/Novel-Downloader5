<script module lang="ts">
  const imageQueue: (() => Promise<void>)[] = [];
  let running = 0;
  function pumpImages() {
    while (running < 4 && imageQueue.length) {
      const next = imageQueue.shift()!;
      running += 1;
      void next().finally(() => { running -= 1; pumpImages(); });
    }
  }
</script>

<script lang="ts">
  import { readerBehavior } from './reader-behavior';
  import { onMount } from 'svelte';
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
  let ratio = $state('2 / 3');
  let loading = $state(false);
  let active = true;

  onMount(() => {
    if (!container) return;
    if (page <= 3 || typeof IntersectionObserver !== 'function') {
      schedule();
      return () => { active = false; };
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        schedule();
      }
    }, { rootMargin: '2600px 0px' });
    observer.observe(container);
    return () => { active = false; observer.disconnect(); };
  });

  function schedule() {
    imageQueue.push(load);
    pumpImages();
  }

  async function load() {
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
      const decoded = new Image();
      decoded.src = address;
      await decoded.decode();
      if (active && decoded.naturalWidth && decoded.naturalHeight) {
        ratio = `${decoded.naturalWidth} / ${decoded.naturalHeight}`;
        src = address;
      }
    } catch (cause) {
      if (active) failure = String(cause);
    } finally {
      if (active) loading = false;
    }
  }
</script>

<div class="comic-page" bind:this={container} class:page-ready={shown} style:--page-ratio={ratio}>
  {#if src}
    <img {src} alt={`Trang ${page}`} decoding="sync" onload={() => requestAnimationFrame(() => { if (active) shown = true; })}
      onerror={() => { src = ''; shown = false; failure = 'Không hiển thị được ảnh.'; }} />
    {#if shown && controls}
      <span class="page-badge" aria-hidden="true">{page}</span>
    {/if}
  {/if}
  {#if !shown || src}
    <div class="page-placeholder" aria-hidden={shown} class:page-failed={failure} aria-label={`Trang ${page}`} aria-busy={!failure}>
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

<style>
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
  .page-ready .page-placeholder { opacity: 0; pointer-events: none; }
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
