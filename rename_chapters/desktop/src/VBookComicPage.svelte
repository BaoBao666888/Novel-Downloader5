<script lang="ts">
  import Skeleton from './Skeleton.svelte';
  import { onMount } from 'svelte';
  import { vbookReadImage, type VBookMediaImage } from './studio';

  let { extensionId, chapterUrl, chapterTitle, bookTitle, bookUrl, image, page }: {
    extensionId: string;
    chapterUrl: string;
    chapterTitle: string;
    bookTitle?: string; bookUrl?: string;
    image: VBookMediaImage;
    page: number;
  } = $props();

  let container = $state<HTMLDivElement>();
  let src = $state('');
  let failure = $state('');
  let active = true;

  onMount(() => {
    if (!container) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        void load();
      }
    }, { rootMargin: '120px' });
    observer.observe(container);
    return () => { active = false; observer.disconnect(); };
  });

  async function load() {
    src = '';
    failure = '';
    try {
      const data = await vbookReadImage(extensionId, chapterUrl, image, chapterTitle, page, bookTitle, bookUrl);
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
    }
  }
</script>

<div class="comic-page" bind:this={container}>
  {#if src}
    <img {src} alt={`Trang ${page}`} onerror={() => { src = ''; failure = 'Không hiển thị được ảnh.'; }} />
  {:else if failure}
    <div role="status">
      <span>Trang {page} · {failure}</span>
      <button class="button" type="button" onclick={load}>Thử lại</button>
    </div>
  {:else}
    <div class="page-placeholder"><Skeleton count={3} /></div>
  {/if}
</div>

<style>
  .comic-page { min-block-size: 18rem; display: grid; place-items: center; color: var(--muted); width: 100%; }
  .page-placeholder { width: min(360px, 90%); }
  .comic-page img { display: block; width: 100%; height: auto; }
</style>
