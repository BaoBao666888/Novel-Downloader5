<script module lang="ts">
  import { vbookFetchCover } from "./studio";
  const covers = new Map<string, string>();
  const pending = new Map<string, Promise<string>>();
  let pendingCount = 0;
  const waiters: (() => void)[] = [];
  let cacheBytes = 0;
  async function resolveCover(url: string, referer?: string, extensionId?: string) {
    const key = JSON.stringify([url, referer, extensionId]);
    const cached = covers.get(key);
    if (cached) return cached;
    const existing = pending.get(key);
    if (existing) return existing;
    const result = (async () => {
      if (pendingCount >= 6) await new Promise<void>(resolve => waiters.push(resolve));
      else pendingCount++;
      try {
        const data = await vbookFetchCover(url, referer, extensionId);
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

  let { title, url = '', referer, extensionId, id, revision = 0 }: { title: string; url?: string; referer?: string; extensionId?: string; id?: number; revision?: number } = $props();
  let node = $state<HTMLDivElement>();
  let asset = $state('');
  let awaitingAsset = $state(false);
  let failed = $state('');
  let loaded = $state('');
  let native = $state<{ key: string; data: string }>();
  const address = $derived(url.startsWith('//') ? 'https:' + url : url.trim());
  const remote = $derived(/^https?:\/\//i.test(address));
  const direct = $derived(/^(?:https:\/\/|data:image\/(?:png|jpeg|webp|gif|avif);base64,)/i.test(address) ? address : '');
  const key = $derived(JSON.stringify([address, referer, extensionId]));
  const fragmentOptions = $derived(/[#&](?:script|referrerpolicy)=/i.test(address));
  const fetchNative = $derived(remote && (fragmentOptions || !direct || failed === direct));

  $effect(() => {
    const target = node;
    const current = address;
    const base = referer;
    const source = extensionId;
    const requestKey = key;
    if (!target || !fetchNative || asset) return;
    let live = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void resolveCover(current, base, source)
        .then(data => { if (live) native = { key: requestKey, data }; })
        .catch(() => { if (live) native = { key: requestKey, data: '' }; });
    }, { rootMargin: '350px' });
    observer.observe(target);
    return () => { live = false; observer.disconnect(); };
  });

  $effect(() => {
    const target = node;
    const bookId = id;
    revision;
    if (!target || bookId === undefined) return;
    let live = true;
    asset = '';
    awaitingAsset = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void libraryCover(bookId).then(image => { if (live) asset = image ?? ''; })
        .catch(() => {}).finally(() => { if (live) awaitingAsset = false; });
    }, { rootMargin: '100px' });
    observer.observe(target);
    return () => { live = false; observer.disconnect(); };
  });

  const image = $derived(asset || (fetchNative ? (native?.key === key ? native.data : '') : direct));
  const ready = $derived(Boolean(image && image === loaded && image !== failed));
  const pending = $derived(!ready && (awaitingAsset || (fetchNative && native?.key !== key) || Boolean(image && failed !== image)));
  const mark = $derived([...title.trim()].slice(0, 1).join('').toLocaleUpperCase() || '·');
  const hue = $derived((title.codePointAt(0) ?? 0) * 27 % 360);

</script>

<div class="reader-cover" bind:this={node} style:--cover-hue={hue} aria-busy={pending ? true : undefined}>
  {#if !ready && pending}
    <div class="cover-loading skeleton-block" aria-hidden="true"></div>
  {:else if !ready}
    <span aria-hidden="true">{mark}</span>
  {/if}
  {#if image && failed !== image}
    {#key image}
      <img src={image} class:ready alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"
        onload={() => loaded = image} onerror={() => failed = image} />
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
  .cover-loading { position: absolute; inset: 0; border-radius: 0; }
  img { opacity: 0; position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  img.ready { opacity: 1; }
</style>
