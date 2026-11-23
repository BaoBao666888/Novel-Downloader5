<script lang="ts">
  import { onMount } from 'svelte';
  import {
    vbookSearch, vbookSourceScreen,
    type InstalledExtension, type VBookExploreSection, type VBookItemAction,
    type VBookListSource, type VBookSearchItem,
  } from './studio';

  type Props = {
    extension: InstalledExtension;
    blocked: boolean;
    initialList?: VBookListSource | null;
    onOpen: (url: string, itemType?: string) => void;
  };

  let { extension, blocked, initialList = null, onOpen }: Props = $props();
  type View = 'home' | 'explore' | 'genre' | 'search';
  const tabs = $derived([
    ...(extension.scripts.explore ? [{ view: 'explore' as const, name: 'Khám phá' }] : []),
    ...(extension.scripts.home ? [{ view: 'home' as const, name: 'Trang nguồn' }] : []),
    ...(extension.scripts.genre ? [{ view: 'genre' as const, name: 'Thể loại' }] : []),
    ...(extension.scripts.search ? [{ view: 'search' as const, name: 'Tìm kiếm' }] : []),
  ]);
  let view = $state<View | null>(null);
  let groups = $state<VBookListSource[]>([]);
  let sections = $state<VBookExploreSection[]>([]);
  let failed = $state<number[]>([]);
  let loading = $state(false);
  let error = $state('');
  let query = $state('');
  let list = $state<VBookListSource | null>(null);
  let items = $state<VBookSearchItem[]>([]);
  let next = $state<string | null>(null);
  let searched = $state(false);
  let epoch = 0;

  onMount(() => {
    const initial = tabs[0]?.view;
    if (initialList) openList(initialList);
    else if (initial) void select(initial);
    return () => { epoch += 1; };
  });

  async function select(target: View) {
    const request = ++epoch;
    view = target;
    list = null;
    items = [];
    groups = [];
    sections = [];
    failed = [];
    next = null;
    error = '';
    searched = false;
    loading = target !== 'search';
    if (target === 'search') return;
    try {
      const result = await vbookSourceScreen(extension.id, { kind: target });
      if (request !== epoch) return;
      if (result.kind === 'groups') groups = result.groups;
      if (result.kind === 'explore') {
        sections = result.sections;
        // Bound requests to two sections at a time and keep the source order.
        for (let index = 0; index < sections.length && request === epoch; index += 2) {
          await Promise.all([loadSection(index, request), loadSection(index + 1, request)]);
        }
      }
    } catch (cause) {
      if (request === epoch) error = String(cause);
    } finally {
      if (request === epoch) loading = false;
    }
  }

  async function loadSection(index: number, request = epoch) {
    const source = sections[index]?.lazy;
    if (!source) return;
    failed = failed.filter((value) => value !== index);
    try {
      const result = await vbookSourceScreen(extension.id, { kind: 'list', source, page: '' });
      if (request === epoch && result.kind === 'list') {
        sections[index].items = result.items;
        sections[index].lazy = null;
      }
    } catch {
      if (request === epoch) failed = [...failed, index];
    }
  }

  export function openList(source: VBookListSource) {
    list = source;
    void loadPage('', source);
  }

  async function loadPage(token: string, source = list) {
    const request = ++epoch;
    if (!token) {
      items = [];
      next = null;
    }
    loading = true;
    error = '';
    searched = true;
    try {
      const result = source
        ? await vbookSourceScreen(extension.id, { kind: 'list', source, page: token })
        : await vbookSearch(extension.id, query, token || null);
      if (request !== epoch || !('items' in result)) return;
      const seen = new Set(items.filter((item) => item.link).map((item) => item.link));
      items = [...items, ...result.items.filter((item) => !item.link || !seen.has(item.link))];
      next = result.next === token ? null : result.next;
    } catch (cause) {
      if (request === epoch) error = String(cause);
    } finally {
      if (request === epoch) loading = false;
    }
  }

  function openAction(action: VBookItemAction | null, fallback = '', itemType?: string) {
    if (action?.type === 'list') openList(action.source);
    else if (action?.type === 'detail') onOpen(action.url, itemType);
    else if (fallback) onOpen(fallback, itemType);
  }

  function sourceImage(url: string) {
    return /^https:\/\//i.test(url) ? url : undefined;
  }
</script>

{#snippet card(item: VBookSearchItem, shape = "book", rank = 0, chip = false)}
  <button type="button" class="source-card" class:movie={shape === 'movie'} class:short={shape === 'short'} class:square={shape === 'square'} class:circle={shape === 'circle'} onclick={() => openAction(item.action, item.link, item.item_type)} disabled={blocked}>
    {#if rank}<small class="rank">{rank}</small>{/if}
    {#if !chip && sourceImage(item.cover)}
      <img src={sourceImage(item.cover)} alt="" loading="lazy" referrerpolicy="no-referrer" />
    {/if}
    <span>
      <strong>{item.name}</strong>
      {#if item.tag}<small>{item.tag}</small>{/if}
      {#if item.description}<span class="source-description">{item.description}</span>{/if}
    </span>
  </button>
{/snippet}

<div class="source-browser">
  {#if tabs.length > 0}
    <nav class="source-tabs" aria-label="Duyệt nguồn">
      {#each tabs as tab}
        <button type="button" class="mini-btn" aria-pressed={view === tab.view && !list} onclick={() => select(tab.view)} disabled={blocked}>{tab.name}</button>
      {/each}
    </nav>
  {/if}

  {#if list}
    <div class="source-heading">
      {#if view}<button type="button" class="mini-btn" onclick={() => view && select(view)} disabled={blocked}>Quay lại</button>{/if}
      <h4>{list.title || 'Danh sách truyện'}</h4>
    </div>
  {:else if view === 'search'}
    <form class="source-search" onsubmit={(event) => { event.preventDefault(); void loadPage(''); }}>
      <input id="vbook-explore-query" type="search" bind:value={query} aria-label="Từ khóa tìm kiếm" placeholder="Tên truyện…" />
      <button class="mini-btn" type="submit" disabled={loading || blocked}>Tìm kiếm</button>
    </form>
  {/if}

  {#if loading}<p class="source-note" role="status">Đang tải…</p>{/if}
  {#if error}<p class="source-note" role="alert">{error}</p>{/if}

  {#if list || view === 'search'}
    <div class="source-list">
      {#each items as item}{@render card(item)}{/each}
    </div>
    {#if !items.length && !loading && !error && searched}<p class="source-note">Chưa có kết quả.</p>{/if}
    {#if next}<button type="button" class="mini-btn" onclick={() => next && loadPage(next)} disabled={loading || blocked}>Tải thêm</button>{/if}
  {:else if view === 'genre' || view === 'home'}
    <div class="source-tabs">
      {#each groups as group}
        <button type="button" class="mini-btn" onclick={() => openList(group)} disabled={blocked}>{group.title || 'Mở danh sách'}</button>
      {/each}
    </div>
  {:else if view === 'explore'}
    {#each sections as section, index}
      {#if section.items.length || section.lazy}
        <section class="source-section">
          {#if section.title || section.more}
            <div class="source-heading">
              {#if section.title}<h4>{section.title}</h4>{/if}
              {#if section.more}<button type="button" class="mini-btn" onclick={() => openAction(section.more)} disabled={blocked}>Xem tất cả</button>{/if}
            </div>
          {/if}
          {#if section.subtitle}<p class="source-note">{section.subtitle}</p>{/if}
          <div class="source-list" class:horizontal={['banner', 'horizontal_list'].includes(section.layout)} class:banner={section.layout === 'banner'} class:chips={section.layout === 'chip'} class:grid={section.layout === 'grid'}>
            {#each section.items as item, index}
              {@render card(item, section.shape || (section.layout === 'banner' ? 'movie' : 'book'),
                section.layout === 'ranking' ? index + 1 : 0, section.layout === 'chip')}
            {/each}
          </div>
          {#if failed.includes(index)}
            <button type="button" class="mini-btn" onclick={() => loadSection(index)} disabled={blocked}>Thử tải lại</button>
          {/if}
        </section>
      {/if}
    {/each}
  {/if}
</div>

<style>
  .source-browser, .source-list { display: grid; gap: 8px; min-width: 0; }
  .source-tabs, .source-search, .source-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .source-search input { min-width: 10rem; flex: 1; }
  .source-heading { justify-content: space-between; }
  .source-heading h4, .source-note { margin: 0; }
  .source-note, .source-description { color: var(--muted); font-size: .875rem; }
  .source-card { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; padding: 8px; }
  .source-card img { width: 40px; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 4px; }
  .source-card.square img, .source-card.circle img { aspect-ratio: 1; }
  .source-card.circle img { border-radius: 50%; }
  .source-card.short img { aspect-ratio: 9 / 16; }
  .source-card.movie img { aspect-ratio: 16 / 9; width: 72px; }
  .source-card .rank { min-width: 1.2rem; font-variant-numeric: tabular-nums; text-align: center; }
  .source-card span { display: block; min-width: 0; overflow-wrap: anywhere; }
  .source-card small { margin-inline-start: 8px; color: var(--muted); }
  .source-section { display: grid; gap: 8px; padding-block: 8px; }
  .horizontal { grid-auto-flow: column; grid-auto-columns: minmax(10rem, 42%); overflow-x: auto; }
  .banner { grid-auto-columns: 95%; scroll-snap-type: x mandatory; }
  .banner button { scroll-snap-align: start; }
  .chips { display: flex; flex-wrap: wrap; }
  .chips .source-card { width: auto; }
  .mini-btn { min-height: 32px; padding-inline: 8px; }
  .grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); }
</style>
