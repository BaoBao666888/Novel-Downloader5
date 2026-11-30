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

  let { title, url = '', referer, extensionId, id, revision = 0, variant = 'cover' }: {
    title: string; url?: string; referer?: string; extensionId?: string; id?: number; revision?: number;
    variant?: 'cover' | 'avatar' | 'banner' | 'album';
  } = $props();
  let node = $state<HTMLElement>();
  let asset = $state('');
  let awaitingAsset = $state(false);
  let failed = $state('');
  let loaded = $state('');
  let native = $state<{ key: string; data: string }>();
  const address = $derived(url.trim().startsWith('//') ? 'https:' + url.trim() : url.trim());
  const remote = $derived.by(() => {
    if (!/^https?:\/\//i.test(address)) return undefined;
    try {
      const parsed = new URL(address);
      return parsed.username || parsed.password ? undefined : parsed;
    } catch { return undefined; }
  });
  const direct = $derived(remote?.protocol === 'https:' || /^data:image\/(?:png|jpeg|webp|gif|avif);base64,/i.test(address) ? address : '');
  const key = $derived(JSON.stringify([address, referer, extensionId]));
  const fragmentOptions = $derived(new URLSearchParams(remote?.hash.slice(1)));
  const fetchNative = $derived(!!remote && (fragmentOptions.has('script') || fragmentOptions.has('referrerpolicy') || !direct || failed === direct));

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
  const palettes = [
    ['#37252e', '#b47c74', '#fde6d0'], ['#18332f', '#579584', '#e0edd4'],
    ['#29384c', '#6e92bb', '#e8f2ff'], ['#49372b', '#c78d50', '#ffefd0'],
    ['#312a48', '#9a81b9', '#f4e8ff'], ['#36402a', '#8b9e63', '#f5eccd'],
  ];
  const seed = $derived([...JSON.stringify([id, extensionId, referer, url || title])]
    .reduce((hash, letter) => Math.imul(hash ^ (letter.codePointAt(0) ?? 0), 16777619) >>> 0, 2166136261));
  const palette = $derived(palettes[seed % palettes.length]);
</script>

<span class="reader-artwork" class:reader-cover={variant === 'cover'} class:avatar={variant === 'avatar'}
  class:banner={variant === 'banner'} class:album={variant === 'album'} bind:this={node}
  style:--cover-base={palette[0]} style:--cover-accent={palette[1]} style:--cover-ink={palette[2]} aria-busy={pending ? true : undefined}>
  {#if !ready && pending}
    <span class="cover-loading skeleton-block" aria-hidden="true"></span>
  {:else if !ready}
    {#if variant === 'avatar'}
      <span aria-hidden="true">{[...(title.trim() || '?')][0].toLocaleUpperCase()}</span>
    {:else}
      <span class="fallback-art" class:orbital={seed % 2 === 0} aria-hidden="true"><i></i><span>{title.trim() || 'Truyện'}</span></span>
    {/if}
  {/if}
  {#if image && failed !== image}
    {#key image}
      <img src={image} class:ready alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"
        onload={() => loaded = image} onerror={() => failed = image} />
    {/key}
  {/if}
</span>

<style>
  .reader-artwork {
    position: relative; isolation: isolate; display: grid; place-items: center; width: 100%; aspect-ratio: var(--book-ratio, 2 / 3);
    border-radius: var(--radius-sm); overflow: hidden; container-type: inline-size;
    background: var(--cover-base);
    border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent);
    box-shadow: inset 4px 0 color-mix(in srgb, var(--ink) 11%, transparent);
  }
  .fallback-art { position: absolute; inset: 0; display: grid; place-items: end start; padding: 14cqi 10cqi 17cqi 15cqi; overflow: hidden;
    background: radial-gradient(ellipse at 85% 6%, var(--cover-accent), transparent 70%), var(--cover-base); color: var(--cover-ink); }
  .fallback-art::before { content: ''; position: absolute; inset: 7% 8% 7% 11%; border: 1px solid color-mix(in srgb, var(--cover-ink) 42%, transparent); }
  .fallback-art i { position: absolute; inset: 7% -15% auto auto; inline-size: 90%; aspect-ratio: 1; border: 1px solid color-mix(in srgb, var(--cover-ink) 38%, transparent);
    border-radius: 43% 57% 45% 55%; box-shadow: 0 0 0 6cqi #ffffff12, 0 0 0 12cqi #ffffff0e; transform: rotate(30deg); }
  .fallback-art.orbital i { border-radius: 50%; inset: 16% 12% auto auto; inline-size: 46%; }
  .fallback-art span { position: relative; display: -webkit-box; overflow: hidden; line-clamp: 4; -webkit-line-clamp: 4; -webkit-box-orient: vertical;
    overflow-wrap: anywhere; font: 650 clamp(8px, 11cqi, 35px)/1.17 var(--studio-cover-font, Georgia, serif); text-shadow: 0 1px 10px #0006; }
  @container (max-width: 48px) { .fallback-art span { display: none; } }
  .cover-loading { position: absolute; inset: 0; border-radius: 0; }
  .avatar { aspect-ratio: 1; border-radius: 50%; border: 0; box-shadow: none; background: var(--sheet-elevated); color: var(--muted); font-weight: 650; }
  .album { aspect-ratio: 1; border: 0; box-shadow: none; }
  .banner { aspect-ratio: 16 / 9; max-height: 55vh; box-shadow: none; }
  .banner img { object-fit: contain; }
  img { opacity: 0; position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  img.ready { opacity: 1; }
</style>
