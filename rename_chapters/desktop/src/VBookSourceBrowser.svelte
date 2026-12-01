<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import SearchHistoryRows from './SearchHistoryRows.svelte';
  import { toast } from './toasts';
  import { shortItems, shortUrl, type ShortList } from './vbook-shorts';
  import { pressLink, pressTime, pressTitle } from './vbook-press';
  import BookCover from './BookCover.svelte';
  import ReaderTranslateButton from './ReaderTranslateButton.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { observeToast } from './toast-effect.svelte';
  import {
    sharedSearchHistory, vbookSearch, vbookSourceScreen,
    type InstalledExtension, type VBookExploreSection, type VBookItemAction,
    type VBookListSource, type VBookSearchItem,
  } from './studio';

  type Props = {
    extension: InstalledExtension;
    blocked: boolean;
    initialList?: VBookListSource | null;
    active?: boolean;
    onOpen: (url: string, itemType?: string, item?: VBookSearchItem) => void;
    onOpenWebsite: () => void;
    relatedTranslations?: Map<string, string>;
    relatedPending?: boolean;
    onRelatedText?: (text: string[]) => void;
    onShort: (list: ShortList) => void;
  };

  let { extension, blocked, initialList = null, active = true, onOpen, onOpenWebsite, onShort, relatedTranslations, relatedPending, onRelatedText }: Props = $props();
  type View = 'home' | 'explore' | 'genre' | 'search';
  let view = $state<View | null>(null);
  const homeView = $derived<View | null>(extension.scripts.home ? 'home' : extension.scripts.explore ? 'explore' : null);
  const tabs = $derived([
    ...(homeView ? [{ view: homeView, name: 'Trang chủ' }] : []),
    ...(extension.scripts.genre ? [{ view: 'genre' as const, name: 'Thể loại' }] : []),
    ...(extension.scripts.search ? [{ view: 'search' as const, name: 'Tìm kiếm' }] : []),
  ]);
  const atHome = $derived(view === 'home' || view === 'explore');
  let groups = $state<VBookListSource[]>([]);
  let sections = $state<VBookExploreSection[]>([]);
  let failed = $state<number[]>([]);
  let loading = $state(false);
  let error = $state('');
  let query = $state('');
  let historyOpen = $state(false);
  let searchHistory = $state<string[]>([]);
  let searchHistoryRevision = 0;
  let searchField = $state<HTMLInputElement>();
  const matchingTerms = $derived(searchHistory.filter(term =>
    term.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).slice(0, 12));

  $effect(() => {
    if (!active || view !== 'search') return;
    const revision = searchHistoryRevision;
    void sharedSearchHistory().then(terms => {
      if (revision === searchHistoryRevision) searchHistory = terms;
    }).catch(() => {});
  });

  onMount(() => {
    const changes = listen<string[]>('shared-search-history-changed', ({ payload }) => {
      searchHistoryRevision++;
      searchHistory = payload;
    });
    return () => { void changes.then(stop => stop()); };
  });

  function submitSearch(term = query) {
    const value = term.trim();
    if (!value || blocked || loading) return;
    query = value;
    historyOpen = false;
    void sharedSearchHistory({ kind: 'record', query: value }).catch(cause => toast('error', String(cause)));
    void loadPage('');
  }

  function fillSearch(term: string) {
    query = term;
    searchField?.focus();
  }
  let list = $state<VBookListSource | null>(null);
  let items = $state<VBookSearchItem[]>([]);
  let next = $state<string | null>(null);
  let searched = $state(false);
  let sentinel = $state<HTMLDivElement>();
  let submittedQuery = '';
  let cursors = new Set<string>();
  let stopped = $state<string | null>(null);

  type ListFrame = {
    list: VBookListSource | null; items: VBookSearchItem[]; next: string | null;
    stopped: string | null; error: string; searched: boolean; cursors: Set<string>;
    submittedQuery: string; scroll: number;
  };
  let listHistory: ListFrame[] = [];
  type ViewFrame = ListFrame & {
    groups: VBookListSource[]; sections: VBookExploreSection[]; failed: number[];
    history: ListFrame[];
  };
  const views = new Map<View, ViewFrame>();
  const pages = new Map<string, Promise<unknown>>();

  function rememberPage<T>(key: string, load: () => Promise<T>): Promise<T> {
    const prior = pages.get(key);
    if (prior) {
      pages.delete(key);
      pages.set(key, prior);
      return prior as Promise<T>;
    }
    const result = load();
    pages.set(key, result);
    if (pages.size > 96) pages.delete(pages.keys().next().value!);
    void result.catch(() => { if (pages.get(key) === result) pages.delete(key); });
    return result;
  }

  function sourceList(source: VBookListSource, page: string) {
    return rememberPage(JSON.stringify(['list', source.script, source.input, page]),
      () => vbookSourceScreen(extension.id, { kind: 'list', source, page }));
  }

  function position(): ListFrame {
    return { list, items, next, stopped, error, searched, cursors, submittedQuery, scroll: window.scrollY };
  }

  function restore(prior: ListFrame) {
    list = prior.list; items = prior.items; next = prior.next; stopped = prior.stopped;
    error = prior.error; searched = prior.searched; cursors = prior.cursors;
    submittedQuery = prior.submittedQuery; loading = false;
    void tick().then(() => {
      if (active) window.scrollTo({ top: prior.scroll, behavior: 'instant' });
    });
  }

  export function goBack(): boolean {
    const prior = listHistory.pop();
    if (!prior) return false;
    epoch += 1;
    restore(prior);
    return true;
  }

  $effect(() => {
    const target = sentinel;
    const token = next;
    if (!target || !token || !active || blocked || loading || error) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      if (!loading && token === next) void loadPage(token);
    }, { rootMargin: '340px' });
    observer.observe(target);
    return () => observer.disconnect();
  });
  let epoch = 0;

  onMount(() => {
    const initial = tabs[0]?.view;
    if (initialList) openList(initialList);
    else if (initial) void select(initial);
    return () => { epoch += 1; };
  });

  async function select(target: View, refresh = false) {
    if (!refresh && view === target) return;
    if (refresh) {
      views.delete(target);
      pages.clear();
    } else if (view) {
      // Keep meaningful in-progress states, including the cursor for an interrupted next page.
      if (!loading || items.length || view === 'search' || list && view !== 'home') {
        views.set(view, { ...position(), groups, sections, failed, history: listHistory });
      }
    }
    const request = ++epoch;
    view = target;
    const saved = views.get(target);
    if (saved) {
      groups = saved.groups; sections = saved.sections; failed = saved.failed; listHistory = saved.history;
      restore(saved);
      if (!items.length && !error && (list || target === 'search' && searched && saved.next === null)) {
        void loadPage('', list);
      }
      return;
    }
    listHistory = [];
    list = null;
    items = [];
    groups = [];
    sections = [];
    failed = [];
    next = null;
    error = '';
    searched = false;
    stopped = null;
    loading = target !== 'search';
    if (target === 'search') {
      if (refresh && query.trim()) void loadPage('');
      return;
    }
    try {
      const result = await rememberPage(target, () => vbookSourceScreen(extension.id, { kind: target }));
      if (request !== epoch) return;
      if (result.kind === 'groups') {
        groups = result.groups;
        if (target === 'home' && groups.length) openList(groups[0]);
      }
      if (result.kind === 'explore') {
        sections = result.sections.map(section => ({ ...section }));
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
      const result = await sourceList(source, '');
      if (request === epoch && result.kind === 'list') {
        sections[index].items = result.items;
        sections[index].lazy = null;
      }
    } catch {
      if (request === epoch) failed = [...failed, index];
    }
  }

  function openList(source: VBookListSource, remember = false) {
    if (!remember && list?.script === source.script && list.input === source.input) return;
    if (remember) listHistory.push(position());
    list = source;
    void loadPage('', source);
  }

  async function loadPage(token: string, source = list) {
    const request = ++epoch;
    if (!token) {
      items = [];
      next = null;
      cursors = new Set();
      submittedQuery = query.trim();
    }
    stopped = null;
    loading = true;
    error = '';
    searched = true;
    try {
      const result = source
        ? await sourceList(source, token)
        : await rememberPage(JSON.stringify(['search', submittedQuery, token]),
          () => vbookSearch(extension.id, submittedQuery, token || null));
      if (request !== epoch || !('items' in result)) return;
      const seen = new Set(items.filter((item) => item.link).map((item) => item.link));
      const added = result.items.filter(item => {
        if (!item.link) return true;
        if (seen.has(item.link)) return false;
        seen.add(item.link);
        return true;
      });
      items = [...items, ...added];
      cursors.add(token);
      next = added.length && result.next && !cursors.has(result.next) ? result.next : null;
    } catch (cause) {
      if (request === epoch) {
        error = String(cause);
        stopped = token;
      }
    } finally {
      if (request === epoch) loading = false;
    }
  }

  function openAction(action: VBookItemAction | null, fallback = '', itemType?: string, item?: VBookSearchItem) {
    if (action?.type === 'list') openList(action.source, true);
    else if (action?.type === 'detail') onOpen(action.url, itemType, item);
    else if (fallback) onOpen(fallback, itemType, item);
  }

  function openCard(item: VBookSearchItem, section?: VBookExploreSection) {
    const selected = shortUrl(item);
    if (item.item_type !== 'short' || !selected || item.action?.type === 'list') {
      openAction(item.action, item.link, item.item_type, item);
      return;
    }
    const initial = shortItems(section?.items ?? items);
    const follow = section?.more?.type === 'list' ? section.more.source : null;
    const fetched = new Set<string>();
    let cursor: string | null = follow ? '' : null;
    onShort({
      items: initial,
      selected,
      more: async () => {
        if (follow) {
          for (let page = 0; page < 4 && cursor !== null && !fetched.has(cursor); page += 1) {
            const key = cursor;
            const result = await sourceList(follow, key);
            fetched.add(key);
            if (result.kind !== 'list') break;
            cursor = result.next;
            const clips = shortItems(result.items);
            if (clips.length) return clips;
          }
          return [];
        }
        if (section) return [];
        for (let page = 0; page < 4 && next && !loading; page += 1) {
          const before = items.length;
          await loadPage(next);
          const clips = shortItems(items.slice(before));
          if (clips.length || error) return clips;
        }
        return [];
      },
    });
  }

  const noResults = $derived(!loading && (
    list || view === 'search' ? searched && items.length === 0 :
    view === 'explore' ? sections.every(section => !section.items.length && !section.lazy) :
    view === 'home' || view === 'genre' ? groups.length === 0 : false
  ));

  observeToast("error", () => error);
  let translations = $state.raw(new Map<string, string>());
  let translatingSource = $state(false);
  const displayed = (text: string) => (initialList ? relatedTranslations : translations)?.get(text) ??
    ((initialList ? relatedPending : translatingSource) && /\p{Script=Han}/u.test(text) ? '…' : text);
  const visibleText = $derived([
    ...items.flatMap(item => [item.press ? pressTitle(item.name) : item.name, item.description, item.tag]),
    ...sections.flatMap(section => [section.title, section.subtitle,
      ...section.items.flatMap(item => [item.press ? pressTitle(item.name) : item.name, item.description, item.tag])]),
    ...groups.map(group => group.title), list?.title ?? '',
  ]);
  $effect(() => { if (active && initialList) onRelatedText?.(visibleText); });
</script>

{#snippet card(item: VBookSearchItem, shape = ['video', 'news'].includes(extension.ext_type) ? 'movie' : 'book', rank = 0, chip = false, section?: VBookExploreSection)}
  {@const title = displayed(item.press ? pressTitle(item.name) : item.name)}
  <button type="button" class="source-card" title={title} class:movie={shape === 'movie'} class:short={shape === 'short'} class:square={shape === 'square'} class:circle={shape === 'circle'} class:chip onclick={() => openCard(item, section)} disabled={blocked}>
    {#if !chip && extension.ext_type !== 'forum'}
      <div class="source-cover">
        <BookCover title={displayed(item.name)} url={item.cover} referer={item.link || extension.source} extensionId={extension.id} />
        {#if rank || item.tag}
          <div class="cover-labels">
            {#if rank}<small class="rank">{rank}</small>{/if}
            {#if item.tag}<small class="cover-tag" title={displayed(item.tag)}>{displayed(item.tag)}</small>{/if}
          </div>
        {/if}
      </div>
    {/if}
    <span class="source-card-meta">
      <strong class="reader-card-title" title={title}>
        {#if item.press?.pinned}<span title="Đã ghim"><StudioIcon name="pin" size={14} /></span>{/if}
        {#if item.press?.locked}<span title="Đã khóa"><StudioIcon name="shield" size={14} /></span>{/if}
        {title}
      </strong>
      <span class="source-description" title={displayed(item.description)}>{displayed(item.description) || '\u00a0'}</span>
      {#if item.press}
        {@const meta = item.press}
        {@const byline = [meta.author, pressTime(meta.time), meta.board].filter(Boolean).join(' · ')}
        {@const latest = [meta.latest_author, pressTime(meta.latest_time)].filter(Boolean).join(' · ')}
        {@const avatar = pressLink(meta.avatar, item.link || extension.source)}
        {#if byline}
          <small class="press-summary reader-card-title" title={byline}>
            {#if avatar}
              <span class="source-avatar" aria-hidden="true">
                <BookCover title={meta.author} url={avatar} referer={item.link || extension.source} extensionId={extension.id} variant="avatar" />
              </span>
            {/if}
            {byline}
          </small>
        {/if}
        {#if meta.replies || meta.views || meta.threads || meta.posts}
          <small class="press-summary reader-card-title" class:hot={meta.hot}>
            {[meta.replies && meta.replies + ' trả lời', meta.views && meta.views + ' lượt xem',
              meta.threads && meta.threads + ' chủ đề', meta.posts && meta.posts + ' bài đăng'].filter(Boolean).join(' · ')}
          </small>
        {/if}
        {#if latest}<small class="press-summary reader-card-title" title={latest}>Mới nhất · {latest}</small>{/if}
      {/if}
      {#if item.tag}<small class="text-tag">{displayed(item.tag)}</small>{/if}
    </span>
  </button>
{/snippet}

{#snippet loadingCards(count: number, shape = ['video', 'news'].includes(extension.ext_type) ? 'movie' : 'book')}

    {#each Array.from({ length: count }) as _, index}
      <div class="source-card" class:movie={shape === 'movie'} class:short={shape === 'short'} class:square={shape === 'square'} class:circle={shape === 'circle'} aria-hidden="true">
        {#if extension.ext_type !== 'forum'}<div class="source-cover source-cover-placeholder skeleton-block"></div>{/if}
        <div class="source-card-meta">
          <div class="source-line skeleton-block" style:--placeholder-width={(58 + index % 3 * 11) + '%'}></div>
          <div class="source-line short-line skeleton-block"></div>
        </div>
      </div>
    {/each}
{/snippet}

{#snippet sourceTranslate()}
  <ReaderTranslateButton {active} extension={extension.id} sourceLanguage={extension.locale}
    text={visibleText} kind="discovery" onPending={pending => { translatingSource = pending; }} onResult={values => { translations = values; }} />
{/snippet}

<div class="source-browser" class:film-source={extension.ext_type === 'video'}>
  {#if tabs.length > 0 && !initialList}
    <nav class="source-tabs" aria-label="Duyệt nguồn">
      {#each tabs as tab}
        <button type="button" aria-current={(tab.view === 'home' || tab.view === 'explore' ? atHome : view === tab.view) ? 'page' : undefined}
          onclick={() => select(tab.view)} disabled={blocked}>{tab.name}</button>
      {/each}
      {#if view}
        <button class="source-reload" type="button" disabled={blocked || loading} aria-label="Làm mới danh sách" title="Làm mới danh sách"
          onclick={() => view && select(view, true)}><StudioIcon name="refresh" size={18} /></button>
      {/if}
      {@render sourceTranslate()}
    </nav>
  {:else if !initialList}
    <div class="source-translate-only">{@render sourceTranslate()}</div>
  {/if}

  {#if atHome && extension.scripts.home && extension.scripts.explore}
    <nav class="home-tabs" aria-label="Nội dung Trang chủ">
      <button type="button" class="button subtle" aria-pressed={view === 'home'} onclick={() => select('home')} disabled={blocked}>Danh mục</button>
      <button type="button" class="button subtle" aria-pressed={view === 'explore'} onclick={() => select('explore')} disabled={blocked}>Khám phá</button>
    </nav>
  {/if}

  {#if view === 'home' && groups.length}
    <nav class="home-groups" aria-label="Danh sách Trang chủ">
      {#each groups as group}
        <button type="button" class="button subtle" aria-pressed={list?.script === group.script && list?.input === group.input}
          onclick={() => openList(group)} disabled={blocked}>{displayed(group.title) || 'Danh sách truyện'}</button>
      {/each}
    </nav>
  {/if}

  {#if list && view !== 'home'}
    <div class="source-heading">
      {#if !initialList}<h2>{displayed(list.title) || 'Danh sách truyện'}</h2>{/if}
    </div>
  {:else if view === 'search'}
    <div class="source-search-region" onfocusout={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null) && event.relatedTarget) historyOpen = false;
    }}>
      <form class="source-search" onsubmit={(event) => { event.preventDefault(); submitSearch(); }}>
        <input id={active ? 'vbook-explore-query' : undefined} type="search" bind:this={searchField} bind:value={query}
          aria-label="Từ khóa tìm kiếm" placeholder="Tên truyện…" onfocus={() => { historyOpen = true; }}
          oninput={() => { historyOpen = true; }} onkeydown={event => { if (event.key === 'Escape') historyOpen = false; }} />
        <button class="studio-icon-btn" type="button" aria-label="Lịch sử tìm kiếm" title="Lịch sử tìm kiếm" aria-expanded={historyOpen}
          onclick={() => { historyOpen = !historyOpen; }}><StudioIcon name="history" size={18} /></button>
        <button class="button primary icon-label" type="submit" disabled={loading || blocked || !query.trim()}><StudioIcon name="search" size={17} />Tìm kiếm</button>
      </form>
      {#if historyOpen}
        <section class="source-search-history">
          <h2>Tìm kiếm gần đây</h2>
          {#if matchingTerms.length}
            <SearchHistoryRows entries={matchingTerms} select={submitSearch} fill={fillSearch} disabled={loading || blocked} />
          {:else}<p>Không có từ khóa phù hợp.</p>{/if}
        </section>
      {/if}
    </div>
  {/if}



  {#if list || view === 'search'}
    <div class="source-list">
      {#each items as item}{@render card(item)}{/each}
      {#if loading}{@render loadingCards(items.length ? 7 : 30)}{/if}
    </div>
    {#if next && !loading && !error}<div class="page-sentinel" bind:this={sentinel} aria-hidden="true"></div>{/if}
  {:else if view === 'genre'}
    <div class="genre-grid" aria-busy={loading}>
      {#if loading}
        {#each Array.from({ length: 42 }) as _, index}
          <div class="genre source-loading" aria-hidden="true">
            <div class="source-line skeleton-block" style:--placeholder-width={(44 + index % 5 * 8) + '%'}></div>
            <span class="genre-placeholder skeleton-block"></span>
          </div>
        {/each}
      {:else}
        {#each groups as group}
          <button type="button" class="genre" onclick={() => openList(group, true)} disabled={blocked}>
            <span>{displayed(group.title) || 'Mở danh sách'}</span><span aria-hidden="true">↗</span>
          </button>
        {/each}
      {/if}
    </div>
  {:else if view === 'home' && loading}
    <div class="source-list" aria-busy="true">{@render loadingCards(30)}</div>
  {:else if view === 'explore'}
    {#if loading && !sections.length}<div class="source-list" aria-busy="true">{@render loadingCards(30)}</div>{/if}
    {#each sections as section, index}
      {#if section.items.length || section.lazy}
        {@const shape = section.shape || (extension.ext_type === 'video' || ['banner', 'news_hero', 'news_list'].includes(section.layout) ? 'movie' : 'book')}
        <section class="source-section">
          {#if section.title || section.more}
            <div class="source-heading">
              {#if section.title}<h4>{displayed(section.title)}</h4>{/if}
              {#if section.more}<button type="button" class="mini-btn" onclick={() => openAction(section.more)} disabled={blocked}>Xem tất cả</button>{/if}
            </div>
          {/if}
          {#if section.subtitle}<p class="source-note">{displayed(section.subtitle)}</p>{/if}
          <div class="source-list" class:horizontal={['banner', 'horizontal_list', 'news_hero'].includes(section.layout)} class:banner={['banner', 'news_hero'].includes(section.layout)} class:chips={section.layout === 'chip'}>
            {#each section.items as item, index}
              {@render card(item, shape,
                section.layout === 'ranking' ? index + 1 : 0, section.layout === 'chip', section)}
            {/each}
            {#if section.lazy && !failed.includes(index)}{@render loadingCards(8, shape)}{/if}
          </div>
          {#if failed.includes(index)}
            <div class="reader-source-empty">
              <p class="source-note">Không tải được danh sách.</p>
              <button type="button" class="mini-btn" onclick={() => loadSection(index)} disabled={blocked}>Thử tải lại</button>
              {#if extension.source}<button type="button" class="mini-btn" onclick={onOpenWebsite}>Trang nguồn</button>{/if}
            </div>
          {/if}
        </section>
      {/if}
    {/each}
  {/if}
  {#if !loading && (error || noResults)}
    <div class="reader-source-empty" role="status">
      <p class="source-note">{error ? 'Không tải được dữ liệu.' : 'Chưa có kết quả.'}</p>
      {#if stopped !== null}<button type="button" class="button" onclick={() => stopped !== null && loadPage(stopped)} disabled={blocked}>Thử lại</button>{/if}
      {#if extension.source}<button type="button" class="button" onclick={onOpenWebsite}>Trang nguồn</button>{/if}
    </div>
  {/if}

</div>

<style>
  .source-translate-only { display: flex; justify-content: flex-end; }
  .source-browser { display: grid; gap: 18px; min-width: 0; }
  .source-tabs, .home-tabs, .home-groups, .source-search, .source-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .source-tabs { border-block-end: 1px solid var(--line); gap: clamp(8px, 2vw, 26px); }
  .source-tabs button { border: 0; border-radius: 0; background: transparent; color: var(--muted); min-height: 45px; padding: 0 9px; font-size: 1rem; }
  .source-tabs .source-reload { margin-inline-start: auto; flex: none; }
  .source-loading { pointer-events: none; }
  .source-cover-placeholder { aspect-ratio: var(--book-ratio, 2 / 3); height: auto; width: 100%; }
  .source-card.circle .source-cover-placeholder { border-radius: 50%; }
  .source-line { height: .7rem; width: var(--placeholder-width, 60%); border-radius: 999px; }
  .source-line.short-line { width: 42%; height: .5rem; margin-block-start: .42rem; }
  .genre-placeholder { flex: none; width: 13px; height: 13px; }
  .source-tabs button[aria-current="page"] { box-shadow: inset 0 -3px var(--accent); color: var(--ink); font-weight: 700; }
  .home-tabs button[aria-pressed="true"], .home-groups button[aria-pressed="true"] { color: var(--accent); background: var(--selection); border-color: var(--accent); }
  .home-groups { gap: 6px; }
  .home-groups button { min-height: 40px; }
  .genre-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 175px), 1fr)); gap: 10px; }
  .genre {
    display: flex; justify-content: space-between; gap: 10px; align-items: center;
    text-align: start; min-height: 48px; padding: 8px 12px;
  }
  .genre span + span { color: var(--accent); }
  .source-search-region { max-width: 600px; }
  .source-search-history { margin-top: 8px; padding: 8px; border: 1px solid var(--line); background: var(--panel); border-radius: 10px; max-height: min(52vh, 410px); overflow: auto; }
  .source-search-history h2, .source-search-history p { margin: 4px 8px 6px; font-size: .9rem; }
  .source-search-history p { color: var(--muted); }
  .source-search { flex-wrap: nowrap; }
  .source-search input { min-width: 0; flex: 1; }
  .source-heading { justify-content: space-between; }
  .source-heading h2, .source-heading h4, .source-note { margin: 0; }
  .source-heading h2, .source-heading h4 { font-size: 1.15rem; }
  .source-note, .source-description { color: var(--muted); font-size: .875rem; }
  .source-browser { --source-card-width: var(--reader-card-width); }
  .film-source { --source-card-width: clamp(144px, calc(330px * var(--poster-scale, 1)), 495px); }
  :global([data-reader-layout='compact']) .film-source { --source-card-width: clamp(112px, calc(195px * var(--poster-scale, 1)), 293px); }
  :global([data-reader-layout='text']) .film-source { --source-card-width: var(--reader-card-width); }
  .source-section { min-width: 0; }
  .source-list {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--source-card-width)), 1fr));
    gap: clamp(10px, 1.5vw, 20px); min-width: 0;
  }
  .source-card { position: relative; display: grid; align-content: start; gap: 8px; width: 100%; text-align: left; padding: 8px; }
  .genre, .source-card {
    border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--sheet); color: var(--ink);
    transition: border-color var(--motion-fast) var(--ease-out);
  }
  .genre:hover:not(:disabled), .source-card:hover:not(:disabled) { border-color: var(--accent); }
  .source-card.square, .source-card.circle { --book-ratio: 1; }
  .source-card.short { --book-ratio: 9 / 16; }
  .source-card.movie { --book-ratio: 16 / 9; }
  .source-card.circle :global(.reader-cover) { border-radius: 50%; }
  .source-cover { position: relative; min-width: 0; }
  :global([data-reader-layout='text']) .source-cover { display: none; }
  .cover-labels { position: absolute; inset: 7px 7px auto; display: flex; align-items: flex-start; gap: 4px; pointer-events: none; }
  .cover-labels small { min-width: 0; border-radius: 5px; padding: 3px 6px; background: #142033ed; color: #fff; font-size: .75rem; }
  .cover-labels .rank { flex: none; font-variant-numeric: tabular-nums; }
  .cover-tag { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .source-card-meta { display: block; min-width: 0; padding: 3px; overflow: hidden; }
  .source-avatar { display: inline-block; vertical-align: middle; inline-size: 1.15em; margin-inline-end: .25em; }
  .text-tag { display: none; max-width: 100%; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chip .text-tag, :global([data-reader-layout='text']) .text-tag { display: inline-block; }
  .source-description { display: block; height: 1.4em; line-height: 1.4; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .source-section { display: grid; gap: 12px; padding-block: 8px; }
  .horizontal { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: min(75vw, var(--source-card-width)); overflow-x: auto; padding-bottom: 6px; }
  .banner { grid-auto-columns: min(94%, calc(var(--source-card-width) * 1.9)); scroll-snap-type: x mandatory; }
  .film-source .horizontal { grid-auto-columns: min(88%, var(--source-card-width)); }
  .film-source .banner { grid-auto-columns: min(94%, calc(var(--source-card-width) * 1.45)); }
  .banner button { scroll-snap-align: start; }
  .chips { display: flex; flex-wrap: wrap; }
  .chips .source-card { width: auto; }
  .source-list:empty { display: none; }
  .page-sentinel { height: 1px; }
</style>
