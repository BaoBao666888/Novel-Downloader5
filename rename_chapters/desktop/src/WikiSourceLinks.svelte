<script lang="ts">
  import BackButton from './BackButton.svelte';
  import Skeleton from './Skeleton.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import WikiTitleComparisonPanel from './WikiTitleComparison.svelte';
  import {
    cancelWikiSync, compareWikiChapterTitles, sharedBrowserOpen, vbookGetSnapshot, vbookToc,
    type InstalledExtension, type VBookTocItem, type WikiTitleComparison, type WikiWork,
  } from './studio';
  import { extensionsForUrl } from './vbook-url';

  let { account, onOpen, onUpload }: {
    account: string;
    onOpen: () => void;
    onUpload?: (book: WikiWork) => void;
  } = $props();

  type Source = { link: string; url: URL | null; extensions: InstalledExtension[] };
  type Result =
    | { status: 'empty' }
    | { status: 'error'; message: string }
    | { status: 'ok'; count: number; from: number; excerpt: VBookTocItem[] };

  const quantity = new Intl.NumberFormat('vi');
  let dialog: HTMLDialogElement;
  let book = $state.raw<WikiWork>();
  let links = $state.raw<Source[]>([]);
  let linkIndex = $state(0);
  let extensionIndex = $state(0);
  let loading = $state(false);
  let working = $state<'toc' | 'compare' | 'browser'>();
  let stopping = $state(false);
  let error = $state('');
  let comparison = $state.raw<WikiTitleComparison>();
  let results = $state.raw(new Map<string, Result>());
  let lastToc: { key: string; titles: string[] } | undefined;
  const chosen = $derived(links[linkIndex]);
  const extension = $derived(chosen?.extensions[extensionIndex]);
  const keyFor = (source: Source, ext: InstalledExtension) => JSON.stringify([source.link, ext.id]);
  const key = $derived(chosen && extension ? keyFor(chosen, extension) : '');
  const result = $derived(results.get(key));

  function parseLink(value: string) {
    try {
      const url = new URL(value);
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url;
    } catch {
      // Keep malformed legacy values visible so the user can fix them.
    }
    return null;
  }

  export async function open(work: WikiWork, draftLinks: string[]) {
    book = work;
    linkIndex = extensionIndex = 0;
    lastToc = comparison = undefined;
    results = new Map();
    error = '';
    links = [...new Set(draftLinks)].map(link => ({ link, url: parseLink(link), extensions: [] }));
    loading = true;
    dialog.showModal();
    try {
      const installed = (await vbookGetSnapshot()).installed.filter(ext => ext.scripts.toc);
      links = links.map(source => ({
        ...source,
        extensions: source.url ? extensionsForUrl(source.url, installed) : [],
      }));
    } catch {
      error = 'Chưa đọc được danh sách tiện ích đã cài.';
    } finally {
      loading = false;
    }
  }

  function status(source: Source): string {
    if (!source.url) return 'Địa chỉ không hợp lệ';
    if (!source.extensions.length) return 'Chưa có tiện ích phù hợp';
    const attempts = source.extensions.map(ext => results.get(keyFor(source, ext)));
    const success = attempts.find(attempt => attempt?.status === 'ok');
    if (success?.status === 'ok') return quantity.format(success.count) + ' chương';
    if (attempts.some(attempt => attempt?.status === 'empty')) return 'Mục lục trống';
    if (attempts.some(attempt => attempt?.status === 'error')) return 'Không đọc được mục lục';
    return 'Chưa kiểm tra';
  }

  async function readToc(source: Source, ext: InstalledExtension, work: WikiWork) {
    const sourceKey = keyFor(source, ext);
    try {
      const items = await vbookToc(ext.id, source.url!.href);
      const chapters = items.filter(item => item.item_type?.toLowerCase() !== 'section' && item.url);
      if (!chapters.length) {
        results = new Map(results).set(sourceKey, { status: 'empty' });
        return undefined;
      }
      const from = work.chapter_count === null ? 0 : Math.max(0, Math.min(chapters.length, work.chapter_count) - 2);
      results = new Map(results).set(sourceKey, {
        status: 'ok', count: chapters.length, from, excerpt: chapters.slice(from, from + 7),
      });
      const titles = chapters.map(chapter => chapter.name);
      lastToc = { key: sourceKey, titles };
      return titles;
    } catch (cause) {
      results = new Map(results).set(sourceKey, { status: 'error', message: String(cause) });
      return undefined;
    }
  }

  async function check(compare: boolean) {
    if (working || !book || !chosen?.url || !extension) return;
    const work = book;
    working = 'toc';
    comparison = undefined;
    error = '';
    try {
      const titles = compare && lastToc?.key === key ? lastToc.titles : await readToc(chosen, extension, work);
      if (compare && work.url && titles) {
        working = 'compare';
        comparison = await compareWikiChapterTitles(account.trim(), work.id, titles);
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      stopping = false;
      working = undefined;
    }
  }

  async function cancelComparison() {
    stopping = true;
    try { await cancelWikiSync(); }
    catch (cause) { error = String(cause); stopping = false; }
  }

  async function openPage() {
    if (!chosen?.url || working) return;
    working = 'browser';
    error = '';
    try {
      await sharedBrowserOpen(chosen.url.href, chosen.url.hostname, false, true);
      dialog.close();
      onOpen();
    } catch (cause) { error = String(cause); }
    finally { working = undefined; }
  }
</script>

<dialog bind:this={dialog} aria-labelledby="wiki-linked-sources"
  oncancel={event => { if (loading || working) event.preventDefault(); }}>
  <header>
    <BackButton label="Về chi tiết" disabled={loading || !!working} onclick={() => dialog.close()} />
    <div><h2 id="wiki-linked-sources">Nguồn liên kết</h2><small>{book?.title}</small></div>
  </header>
  {#if error}<p class="notice error" role="alert">{error}</p>{/if}
  {#if loading}
    <Skeleton variant="lines" count={3} />
  {:else}
    <ul aria-label="Liên kết nguồn" class="reader-scrollbar">
      {#each links as source, index (source.link)}
        <li>
          <button class="button subtle source-row" type="button" aria-pressed={linkIndex === index}
            disabled={!!working} onclick={() => { linkIndex = index; extensionIndex = 0; comparison = undefined; error = ''; }}>
            <StudioIcon name="link" size={17} />
            <span class="identity"><strong>{source.url?.hostname ?? 'Địa chỉ nguồn'}</strong><small title={source.link}>{source.link}</small></span>
            <small class:checked={source.extensions.some(ext => results.get(keyFor(source, ext))?.status === 'ok')}>{status(source)}</small>
          </button>
        </li>
      {:else}<li><small>Chưa có liên kết nguồn.</small></li>{/each}
    </ul>
    {#if chosen?.extensions.length > 1}
      <label class="provider">Tiện ích
        <select bind:value={extensionIndex} disabled={!!working} onchange={() => { comparison = undefined; error = ''; }}>
          {#each chosen.extensions as plugin, index (plugin.id)}<option value={index}>{plugin.name}</option>{/each}
        </select>
      </label>
    {/if}
    {#if working === 'toc'}
      <Skeleton variant="lines" count={3} />
    {:else if result?.status === 'error'}
      <p class="notice error" role="alert">Không đọc được mục lục.</p>
      <details><summary>Chi tiết lỗi</summary><small>{result.message}</small></details>
    {:else if result?.status === 'empty'}
      <p class="field-help">Nguồn chưa trả về chương nào.</p>
    {:else if result?.status === 'ok'}
      <dl class="chapter-counts">
        <div><dt>Wikidich đã lưu</dt><dd>{book?.chapter_count ?? '—'}</dd></div>
        <div><dt>Nguồn</dt><dd>{quantity.format(result.count)}</dd></div>
        {#if book?.chapter_count != null}
          <div><dt>Chênh lệch</dt><dd>{result.count - book.chapter_count}</dd></div>
        {/if}
      </dl>
      {#if working === 'compare'}
        <Skeleton variant="lines" count={4} />
      {:else if comparison}
        {#key comparison}<WikiTitleComparisonPanel result={comparison} />{/key}
      {:else}
        <ol start={result.from + 1}>
          {#each result.excerpt as chapter}<li title={chapter.name}>{chapter.name}{chapter.pay ? ' · Cần quyền truy cập' : ''}</li>{/each}
        </ol>
      {/if}
    {/if}
    <footer class="dialog-actions">
      {#if working === 'compare'}
        <button class="button icon-label" type="button" disabled={stopping} onclick={cancelComparison}>
          <StudioIcon name="pause" size={17} /> {stopping ? 'Đang dừng…' : 'Dừng đối chiếu'}
        </button>
      {:else}
        {#if chosen?.url}
          <button class="button icon-label subtle" type="button" disabled={!!working} onclick={openPage}>
            <StudioIcon name="external" size={16} /> Mở nguồn
          </button>
        {/if}
        {#if extension}
          <button class="button icon-label" class:primary={result?.status !== 'ok'} type="button" disabled={!!working} onclick={() => check(false)}>
            <StudioIcon name="refresh" size={17} /> {result ? 'Kiểm tra lại' : 'Kiểm tra mục lục'}
          </button>
        {/if}
        {#if result?.status === 'ok' && book?.url}
          <button class="button icon-label primary" type="button" disabled={!!working} onclick={() => check(true)}>
            <StudioIcon name="list" size={17} /> So tên chương
          </button>
          {#if onUpload}
            <button class="button icon-label subtle" type="button" disabled={!!working}
              onclick={() => { if (book) { dialog.close(); onUpload?.(book); } }}>
              <StudioIcon name="upload" size={17} /> Đăng tải
            </button>
          {/if}
        {/if}
      {/if}
    </footer>
  {/if}
</dialog>

<style>
  dialog { width: min(94vw, 700px); max-height: min(90dvh, 780px); }
  header { display: flex; gap: 10px; align-items: center; margin-bottom: 12px; }
  header div { min-width: 0; }
  h2, ul, dl, dd, p { margin: 0; }
  h2 { font-size: 1.15rem; }
  small, dt { color: var(--muted); }
  ul { list-style: none; padding: 0; max-height: 28dvh; overflow: auto; }
  .source-row { width: 100%; min-height: 44px; display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(0, auto);
    align-items: center; gap: 8px; padding: 6px 10px; text-align: start; }
  .source-row[aria-pressed="true"] { background: var(--selection); }
  .identity { display: grid; min-width: 0; }
  .identity small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .source-row > small { text-align: end; max-width: min(35vw, 11rem); }
  .checked { color: var(--accent); }
  .provider { display: flex; gap: 8px; align-items: center; margin-block: 8px; }
  .provider select { min-width: 0; }
  .chapter-counts { display: flex; gap: 12px; margin-block: 12px 4px; flex-wrap: wrap; }
  .chapter-counts div { flex: 1; padding: 8px 10px; background: var(--inset); border-radius: var(--radius-sm); }
  dt { font-size: .8rem; }
  dd { font-weight: 700; font-variant-numeric: tabular-nums; }
  ol { padding-inline-start: 2.3em; }
  ol li { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-block: 3px; }
  details { overflow-wrap: anywhere; }
  .dialog-actions { flex-wrap: wrap; }
</style>
