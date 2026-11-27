<script module lang="ts">
  const imageQueue: (() => Promise<void>)[] = [];
  let running = 0;
  function pumpImages() {
    while (running < 4 && imageQueue.length) {
      const next = imageQueue.pop()!;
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
    }, { rootMargin: '1800px 0px' });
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
      if (active) src = `data:image/${mime};base64,${data}`;
    } catch (cause) {
      if (active) failure = String(cause);
    } finally {
      if (active) loading = false;
    }
  }
</script>

<div class="comic-page" bind:this={container} class:page-ready={shown}>
  {#if src}
    <img {src} alt={`Trang ${page}`} decoding="async" onload={() => shown = true}
      onerror={() => { src = ''; failure = 'Không hiển thị được ảnh.'; }} />
    {#if shown && controls}
      <span class="page-badge" aria-hidden="true">{page}</span>
    {/if}
  {/if}
  {#if !shown}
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

<style>
  .comic-page {
    width: 100%; position: relative;
    background: color-mix(in srgb, var(--reader-ink) 4%, var(--reader-page));
  }
  .comic-page img { width: 100%; height: auto; display: block; }
  .comic-page:not(.page-ready) img { position: absolute; inset: 0; visibility: hidden; }
  .page-badge {
    position: absolute; inset-block-end: 8px; inset-inline-end: 8px;
    padding: 2px 7px; border-radius: 999px;
    background: rgb(0 0 0 / 0.56); color: #fff;
    font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums;
    pointer-events: none; opacity: 0.72;
  }
  .page-placeholder {
    aspect-ratio: 2 / 3; min-height: 220px; display: grid; place-items: center; position: relative;
    overflow: clip; color: var(--reader-ink); border-block: 1px solid var(--reader-rule);
  }
  .page-placeholder:not(.page-failed)::before {
    position: absolute; content: ''; inset: 0;
    background: linear-gradient(108deg, transparent 30%, color-mix(in srgb, var(--reader-ink) 6%, transparent) 50%, transparent 70%);
    transform: translateX(-100%); animation: page-loading 1.9s ease-in-out infinite;
  }
  .page-number {
    position: sticky; top: 64px; align-self: start; margin-block-start: min(16vh, 112px);
    display: grid; place-items: center; gap: 4px; z-index: 1; text-align: center; padding: 12px;
  }
  .page-number span { opacity: .68; font-size: .73rem; text-transform: uppercase; letter-spacing: .06em; }
  .page-number strong { font: 650 clamp(24px, 5vw, 42px)/1 var(--reader-font); font-variant-numeric: tabular-nums; }
  .page-number small { max-width: 38ch; overflow-wrap: anywhere; opacity: .82; }
  .page-number button { margin-top: 8px; }
  @keyframes page-loading { to { transform: translateX(100%); } }
  :global([data-motion='none']) .page-placeholder::before { animation: none; }
  @media (prefers-reduced-motion: reduce) { .page-placeholder::before { animation: none; } }
</style>
