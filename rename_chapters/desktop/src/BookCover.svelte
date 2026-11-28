<script module lang="ts">
  import { vbookFetchCover } from "./studio";
  const covers = new Map<string, string>();
  const pending = new Map<string, Promise<string>>();
  let pendingCount = 0;
  const waiters: (() => void)[] = [];
  let cacheBytes = 0;
  async function resolveCover(url: string, referer?: string) {
    const key = JSON.stringify([url, referer]);
    const cached = covers.get(key);
    if (cached) return cached;
    const existing = pending.get(key);
    if (existing) return existing;
    const result = (async () => {
      if (pendingCount >= 6) await new Promise<void>(resolve => waiters.push(resolve));
      else pendingCount++;
      try {
        const data = await vbookFetchCover(url, referer);
        if (data.length <= 1_200_000) {
          covers.set(key, data);
          cacheBytes += data.length;
          while (cacheBytes > 12_000_000 || covers.size > 140) {
            const first = covers.keys().next().value!;
            cacheBytes -= covers.get(first)!.length;
            covers.delete(first);
          }
        }
        return data;
      } finally {
        const next = waiters.shift();
        if (next) next(); else pendingCount--;
      }
    })();
    pending.set(key, result);
    void result.finally(() => pending.delete(key)).catch(() => {});
    return result;
  }
</script>
<script lang="ts">
  import { libraryCover } from './studio';

  let { title, url = '', referer, id, revision = 0 }: { title: string; url?: string; referer?: string; id?: number; revision?: number } = $props();
  let node = $state<HTMLDivElement>();
  let asset = $state('');
  let failed = $state('');
  let native = $state<{ url: string; data: string }>();
  const remote = $derived(/^https?:\/\//i.test(url));
  $effect(() => {
    const target = node;
    const current = url;
    const base = referer;
    if (!target || !remote || asset || !(/^http:/i.test(current) || failed === current)) return;
    let live = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void resolveCover(current, base).then(data => { if (live) native = { url: current, data }; }).catch(() => {});
    }, { rootMargin: '350px' });
    observer.observe(target);
    return () => { live = false; observer.disconnect(); };
  });

  $effect(() => {
    const target = node;
    const bookId = id;
    const request = revision;
    if (!target || bookId === undefined) return;
    let live = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void libraryCover(bookId).then(image => {
        if (live) {
          asset = image ?? '';
          if (request) failed = '';
        }
      }).catch(() => {});
    }, { rootMargin: '100px' });
    observer.observe(target);
    return () => { live = false; observer.disconnect(); };
  });

  const image = $derived(asset || (native?.url === url ? native.data
    : /^(?:https:\/\/|data:image\/(?:png|jpeg|webp|gif|avif);base64,)/i.test(url) ? url : ''));
  const mark = $derived([...title.trim()].slice(0, 1).join('').toLocaleUpperCase() || '·');
  const hue = $derived((title.codePointAt(0) ?? 0) * 27 % 360);

</script>

<div class="reader-cover" bind:this={node} style:--cover-hue={hue}>
  <span aria-hidden="true">{mark}</span>
  {#if image && failed !== image}
    {#key image}
      <img src={image} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror={() => failed = image} />
    {/key}
  {/if}
</div>

<style>
  .reader-cover {
    position: relative; isolation: isolate; display: grid; place-items: center; width: 100%; aspect-ratio: var(--book-ratio, 2 / 3);
    border-radius: var(--radius-sm); overflow: hidden; container-type: inline-size;
    background: color-mix(in srgb, hsl(var(--cover-hue) 46% 55%) 22%, var(--sheet));
    border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent);
    box-shadow: inset 4px 0 color-mix(in srgb, var(--ink) 11%, transparent);
  }
  span {
    font-family: Georgia, serif; font-size: 49cqi; line-height: 1;
    color: color-mix(in srgb, hsl(var(--cover-hue) 44% 48%) 44%, var(--ink));
  }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
</style>
