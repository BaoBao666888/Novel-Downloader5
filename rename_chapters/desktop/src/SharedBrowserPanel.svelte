<script lang="ts">
  import { listeningWindow } from "./reader-listening";
  import { audioDock, audioDockExpanded } from "./media-dock";
  import BackButton from './BackButton.svelte';
  import { listen } from '@tauri-apps/api/event';
  import { onMount, tick } from 'svelte';
  import StudioIcon from './StudioIcon.svelte';
  import SearchHistoryRows from './SearchHistoryRows.svelte';
  import { holdForMenu } from './long-press';
  import { toast } from './toasts';
  import { extensionsForUrl } from './vbook-url';
  import {
    checkpointSharedBrowser, getSharedBrowserState, sharedBrowserAction, sharedBrowserAddBookmark,
    sharedBrowserClearBrowsingData, sharedBrowserClearCache, sharedBrowserClearHistory, sharedBrowserClearSearches,
    sharedBrowserCloseTab, sharedBrowserDeleteHistoryEntry, sharedBrowserFind, sharedBrowserFocusTab,
    sharedBrowserNavigate, sharedBrowserOpen, sharedBrowserRemoveBookmark, sharedBrowserRestoreSession,
    sharedBrowserSetMobile, sharedBrowserSetPrefs, sharedBrowserSetViewport, sharedBrowserSetZoom, sharedBrowserSuggest, sharedBrowserTranslatePage, sharedBrowserTranslateTab, sharedSearchHistory,
    studioBrowserTabLimit, vbookGetSnapshot, type InstalledExtension, type BrowserBounds, type BrowserHistoryEntry, type SharedBrowserSnapshot,
  } from './studio';

  let { active = true, onOpenSource }: {
    active?: boolean; onOpenSource?: (url: string, extension: InstalledExtension) => void | Promise<void>;
  } = $props();
  let installed = $state.raw<InstalledExtension[]>([]);
  let sourcesDialog: HTMLDialogElement;
  type Panel = 'tabs' | 'tools' | 'translate' | 'bookmarks' | 'history' | 'address' | 'entry' | 'clear-data' | 'clear-history' | 'clear-searches';
  let snapshot = $state<SharedBrowserSnapshot | null>(null);
  let address = $state('');
  let historyQuery = $state('');
  let historyPage = $state(0);
  let entryAction = $state<BrowserHistoryEntry>();
  let entryReturn: Panel = 'history';
  let terms = $state<string[]>([]);
  let addressQuery = $state('');
  let addressSearchField = $state<HTMLInputElement>();
  let remoteTerms = $state<string[]>([]);
  let findOpen = $state(false);
  let findQuery = $state('');
  let foundInPage = $state<boolean>();
  let findField = $state<HTMLInputElement>();
  let findRevision = 0;
  let lastFindQuery = '';
  let previousFindTab: number | undefined;
  let findTimer: ReturnType<typeof setTimeout>;
  let searchRevision = 0;
  let busy = $state(false);
  let fresh = $state(false);
  let panel = $state<Panel>('tools');
  let panelActive = $state(false);
  let panelRequest = 0;
  let dialog: HTMLDialogElement;
  let addressField: HTMLInputElement;
  let surface = $state<HTMLElement>();
  let refreshTimer: ReturnType<typeof setTimeout>;
  let requestedSnapshot = 0;

  const tabs = $derived(snapshot?.tabs ?? []);
  const activeTab = $derived(tabs.find(tab => tab.id === snapshot?.active_tab_id) ?? null);
  const showingPage = $derived(Boolean(activeTab && !fresh));
  const tabsFull = $derived(tabs.length >= studioBrowserTabLimit);
  const sourceMatches = $derived.by(() => {
    if (!showingPage || !onOpenSource || !activeTab) return [];
    try {
      const url = new URL(activeTab.url);
      return /^https?:$/.test(url.protocol) && !url.username && !url.password
        ? extensionsForUrl(url, installed, true) : [];
    } catch { return []; }
  });
  $effect(() => {
    if (!active || !onOpenSource) return;
    let live = true;
    const refresh = () => void vbookGetSnapshot().then(data => { if (live) installed = data.installed; }).catch(() => {});
    refresh();
    window.addEventListener('novel-studio-vbook-changed', refresh);
    return () => { live = false; window.removeEventListener('novel-studio-vbook-changed', refresh); };
  });

  function openInSource(source?: InstalledExtension) {
    if (!source && sourceMatches.length > 1) {
      panelActive = true;
      sourcesDialog.showModal();
      return;
    }
    const found = source ?? sourceMatches[0];
    const address = activeTab?.url;
    if (!found || !address || !sourceMatches.some(item => item.id === found.id)) return;
    if (sourcesDialog.open) sourcesDialog.close();
    void onOpenSource?.(address, found);
  }

  const bookmarks = $derived(snapshot?.bookmarks ?? []);
  const history = $derived(snapshot?.history ?? []);
  function matchesAddress(item: BrowserHistoryEntry, raw: string) {
    const query = raw.trim().toLocaleLowerCase();
    return !query || [item.title, item.url].some(text => text.toLocaleLowerCase().includes(query));
  }
  const filteredHistory = $derived(history.filter(item => matchesAddress(item, historyQuery)));
  const historyPageCount = $derived(Math.max(1, Math.ceil(filteredHistory.length / 30)));
  const historyDays = $derived.by(() => {
    const days = new Map<string, BrowserHistoryEntry[]>();
    const start = Math.min(historyPage, historyPageCount - 1) * 30;
    for (const item of filteredHistory.slice(start, start + 30)) {
      const day = new Date(item.visited_at_ms).toLocaleDateString('vi', { dateStyle: 'full' });
      const list = days.get(day) ?? [];
      list.push(item);
      days.set(day, list);
    }
    return [...days];
  });
  const recentTerms = $derived(terms.filter(term => term.toLocaleLowerCase().includes(addressQuery.trim().toLocaleLowerCase())).slice(0, 12));
  const onlineTerms = $derived(remoteTerms.filter(term => !recentTerms.some(saved => saved.toLocaleLowerCase() === term.toLocaleLowerCase()) &&
    term.toLocaleLowerCase() !== addressQuery.trim().toLocaleLowerCase()));
  const addressPages = $derived(history.filter(item => matchesAddress(item, addressQuery)).filter((item, index, all) =>
    all.findIndex(other => other.url === item.url) === index).slice(0, 8));
  const panelTitle: Record<Panel, string> = {
    tabs: 'Tab đang mở', tools: 'Tùy chọn trình duyệt', translate: 'Dịch trang', bookmarks: 'Dấu trang',
    history: 'Lịch sử duyệt web', address: 'Tìm kiếm hoặc nhập địa chỉ', entry: 'Trang đã truy cập',
    'clear-data': 'Xóa cookie & dữ liệu duyệt web?', 'clear-history': 'Xóa lịch sử duyệt web?',
    'clear-searches': 'Xóa lịch sử tìm kiếm?',
  };

  function applySnapshot(next: SharedBrowserSnapshot, updateAddress = false) {
    const previous = snapshot?.active_tab_id;
    snapshot = next;
    terms = next.recent_searches;
    if (updateAddress || previous !== next.active_tab_id || (!fresh && document.activeElement !== addressField)) {
      address = next.tabs.find(tab => tab.id === next.active_tab_id)?.url ?? '';
    }
  }

  let openedBrowser = false;

  function refresh() {
    const request = ++requestedSnapshot;
    const revision = searchRevision;
    return getSharedBrowserState().then(next => {
      if (request !== requestedSnapshot || !active || busy) return;
      applySnapshot(revision === searchRevision ? next : { ...next, recent_searches: terms });
      if (!openedBrowser) {
        openedBrowser = true;
        if (!next.tabs.length && next.saved_tabs.length) void restore();
      }
    }).catch(cause => {
      if (request === requestedSnapshot && active && !snapshot) toast('error', String(cause));
    });
  }

  onMount(() => {
    const checkpoint = setInterval(() => {
      if (active && showingPage) void checkpointSharedBrowser().catch(() => {});
    }, 4000);
    const listeners = [
      listen('shared-browser-tabs-changed', () => {
        if (!active) return;
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => void refresh(), 100);
      }),
      listen<string[]>('shared-search-history-changed', ({ payload }) => {
        searchRevision++;
        terms = payload;
      }),
      listen<string>('shared-browser-share-link', ({ payload }) => { if (active) void shareAddress(payload); }),
      listen<string>('shared-browser-context-error', ({ payload }) => { if (active) toast('error', payload); }),
      listen('shared-browser-show', () => {
        fresh = false;
        closePanel();
        if (active) void refresh();
      }),
    ];
    return () => {
      clearInterval(checkpoint);
      clearTimeout(refreshTimer);
      clearTimeout(findTimer);
      for (const listener of listeners) void listener.then(stop => stop());
      void queueViewport(null);
    };
  });

  $effect(() => {
    if (active) void refresh();
    else closePanel();
  });

  async function run(action: () => Promise<SharedBrowserSnapshot>, message?: string) {
    if (busy) return false;
    requestedSnapshot += 1;
    busy = true;
    try {
      const revision = searchRevision;
      const next = await action();
      applySnapshot(revision === searchRevision ? next : { ...next, recent_searches: terms }, true);
      if (message) toast('success', message);
      return true;
    } catch (cause) {
      toast('error', String(cause));
      return false;
    } finally {
      busy = false;
    }
  }

  // Serialize geometry updates so old resize requests never show a page after leaving the screen.
  let sentBounds = '';
  let queuedViewport: { bounds: BrowserBounds | null; occlusions: BrowserBounds[] } = { bounds: null, occlusions: [] };
  let sending: Promise<void> | undefined;
  function queueViewport(bounds: BrowserBounds | null, occlusions: BrowserBounds[] = []) {
    queuedViewport = { bounds, occlusions };
    sending ??= flushViewport().finally(() => { sending = undefined; });
    return sending;
  }
  async function flushViewport() {
    try {
      while (sentBounds !== JSON.stringify(queuedViewport)) {
        const next = queuedViewport;
        await sharedBrowserSetViewport(next.bounds, next.occlusions);
        sentBounds = JSON.stringify(next);
      }
    } catch (cause) {
      if (active) toast('error', String(cause));
    }
  }

  $effect(() => {
    const element = surface;
    const listener = $listeningWindow;
    const audioOpen = $audioDockExpanded;
    const dockedAudio = $audioDock !== null;
    if (!active || !showingPage || panelActive || listener.expanded || audioOpen || !element) {
      void queueViewport(null);
      return;
    }
    const header = document.querySelector('.masthead');
    const compact = matchMedia('(max-width: 760px)');
    let frame = 0;
    let transitionUntil = 0;
    function followNavigation() {
      transitionUntil = performance.now() + 260;
      position();
    }
    function position() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = element!.getBoundingClientRect();
        const navigation = header?.getBoundingClientRect();
        const bottom = navigation && compact.matches ? navigation.top : innerHeight;
        const occlusions: BrowserBounds[] = [];
        function exclude(overlay?: DOMRect, rightRadius?: number) {
          if (overlay && overlay.right > rect.left && overlay.left < rect.right && overlay.bottom > rect.top && overlay.top < rect.bottom) {
            occlusions.push({ x: overlay.left, y: overlay.top, width: overlay.width, height: overlay.height, rightRadius });
          }
        }
        if (header && !compact.matches) {
          exclude(navigation);
          for (const label of header.querySelectorAll('.area-nav button:is(:hover, :focus-visible) .rail-label')) {
            const style = getComputedStyle(label);
            if (style.visibility === 'visible') exclude(label.getBoundingClientRect(), parseFloat(style.borderTopRightRadius) || 0);
          }
        }
        const x = Math.max(0, Math.ceil(rect.left));
        const y = Math.max(0, Math.ceil(rect.top));
        const width = Math.floor(Math.min(innerWidth, rect.right)) - x;
        const height = Math.floor(Math.min(bottom - (listener.active || dockedAudio ? 64 : 0), rect.bottom)) - y;
        void queueViewport(width >= 1 && height >= 1 ? { x, y, width, height } : null, occlusions);
        if (performance.now() < transitionUntil) position();
      });
    }
    const observer = new ResizeObserver(position);
    observer.observe(element);
    const navigationEvents = ['pointerover', 'pointerout', 'focusin', 'focusout', 'transitionrun'];
    if (header) {
      observer.observe(header);
      for (const event of navigationEvents) header.addEventListener(event, followNavigation);
    }
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, { passive: true });
    window.visualViewport?.addEventListener('resize', position);
    position();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const event of navigationEvents) header?.removeEventListener(event, followNavigation);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position);
      window.visualViewport?.removeEventListener('resize', position);
    };
  });

  function closePanel() {
    panelRequest += 1;
    panelActive = false;
    if (dialog?.open) dialog.close();
  }

  async function openPanel(next: Panel) {
    panel = next;
    panelActive = true;
    if (dialog.open) return;
    const request = ++panelRequest;
    if (showingPage) await queueViewport(null);
    await tick();
    if (request !== panelRequest || !active || dialog.open) return;
    if (showingPage && sentBounds !== JSON.stringify({ bounds: null, occlusions: [] })) {
      closePanel();
      return;
    }
    dialog.showModal();
  }

  async function editAddress(value = address) {
    addressQuery = value;
    await openPanel('address');
    addressSearchField?.focus();
    addressSearchField?.select();
  }

  async function newPage() {
    fresh = true;
    address = '';
    await editAddress('');
  }

  $effect(() => {
    const query = addressQuery.trim();
    remoteTerms = [];
    if (!active || !panelActive || panel !== 'address' || !snapshot?.online_suggestions ||
        !query || query.length > 120 || /[/:@?=&]/.test(query)) return;
    let current = true;
    const timer = setTimeout(() => {
      void sharedBrowserSuggest(query).then(values => {
        if (current) remoteTerms = values;
      }).catch(() => {});
    }, 280);
    return () => { current = false; clearTimeout(timer); };
  });

  function searchAddress(provider: string, term: string) {
    const urls: Record<string, [string, string]> = {
      google: ['https://www.google.com/search', 'q'],
      bing: ['https://www.bing.com/search', 'q'],
      baidu: ['https://www.baidu.com/s', 'wd'],
    };
    const [href, key] = urls[provider] ?? urls.google;
    const url = new URL(href);
    url.searchParams.set(key, term);
    return url.href;
  }

  function useTerm(term: string) {
    const query = term.trim();
    if (!query || busy) return;
    void sharedSearchHistory({ kind: 'record', query }).catch(cause => toast('error', String(cause)));
    void openAddress(searchAddress(snapshot?.search_engine ?? 'google', query));
  }

  function fillAddress(value: string) {
    addressQuery = value;
    addressSearchField?.focus();
  }

  function openEntryMenu(event: MouseEvent, item: BrowserHistoryEntry, back: Panel) {
    event.preventDefault();
    entryAction = item;
    entryReturn = back;
    void openPanel('entry');
  }

  async function openEntryTab(item: BrowserHistoryEntry, background: boolean) {
    if (tabsFull) return;
    if (await run(() => sharedBrowserOpen(item.url, item.title, true, false, background), background ? 'Đã mở tab nền.' : undefined)) {
      if (!background) fresh = false;
      closePanel();
    }
  }

  async function copyAddress(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast('success', 'Đã sao chép liên kết.');
    } catch (cause) { toast('error', String(cause)); }
  }

  async function shareAddress(url: string, title = '') {
    if (!navigator.share) {
      await copyAddress(url);
      return;
    }
    try { await navigator.share({ url, title }); }
    catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) await copyAddress(url);
    }
  }

  async function findOnPage(backwards = false) {
    if (!activeTab || !showingPage) return;
    const query = findQuery.trim();
    const revision = ++findRevision;
    const reset = lastFindQuery !== query;
    lastFindQuery = query;
    try {
      const matched = await sharedBrowserFind(activeTab.id, query, backwards, reset);
      if (revision === findRevision) foundInPage = query ? matched : undefined;
    } catch (cause) {
      if (revision === findRevision) toast('error', String(cause));
    }
  }

  async function openFind() {
    closePanel();
    findOpen = true;
    await tick();
    findField?.focus();
    findField?.select();
  }

  function closeFind() {
    clearTimeout(findTimer);
    findOpen = false;
    findRevision += 1;
    foundInPage = undefined;
    lastFindQuery = '';
    const tabId = previousFindTab;
    if (tabId !== undefined) void sharedBrowserFind(tabId, '', false, true).catch(() => {});
  }

  $effect(() => {
    const tabId = showingPage && active ? activeTab?.id : undefined;
    if (previousFindTab !== tabId && findOpen) closeFind();
    previousFindTab = tabId;
  });

  async function openAddress(target = address) {
    const text = target.trim();
    if (!text || (fresh && tabsFull)) return;
    const tab = activeTab;
    const opened = await run(() => tab && !fresh
      ? sharedBrowserNavigate(tab.id, text)
      : sharedBrowserOpen(text, null, fresh));
    if (opened) {
      fresh = false;
      closePanel();
      addressField?.blur();
    }
  }

  async function openTab(id: number) {
    if (await run(() => sharedBrowserFocusTab(id))) {
      fresh = false;
      closePanel();
    }
  }

  async function restore() {
    if (await run(sharedBrowserRestoreSession)) {
      fresh = false;
      closePanel();
    }
  }

  function control(action: 'back' | 'forward' | 'reload') {
    if (activeTab) void run(() => sharedBrowserAction(activeTab!.id, action));
  }

  function zoom(amount: number) {
    if (!activeTab) return;
    const target = amount ? activeTab.zoom + amount : 1;
    void run(() => sharedBrowserSetZoom(activeTab!.id, Math.round(target * 100) / 100));
  }

  async function saveBookmark() {
    if (!activeTab) return;
    if (await run(() => sharedBrowserAddBookmark(activeTab!.title, activeTab!.url), 'Đã lưu dấu trang.')) closePanel();
  }

  async function translatePage() {
    if (!activeTab) return;
    if (await run(() => sharedBrowserTranslateTab(activeTab!.id))) closePanel();
  }

  async function translateInPage(action: 'qt' | 'dichNgay' | 'restore') {
    if (busy || !activeTab) return;
    busy = true;
    try {
      const count = await sharedBrowserTranslatePage(activeTab.id, action);
      if (action === 'restore') toast('success', 'Đã hiện nguyên văn.');
      else if (count === 0) toast('info', 'Không có đoạn tiếng Trung mới.');
      else toast('success', 'Đã dịch trang.');
      closePanel();
    } catch (cause) { toast('error', String(cause)); }
    finally { busy = false; }
  }

  async function clearData() {
    if (await run(sharedBrowserClearBrowsingData, 'Đã xóa dữ liệu duyệt web.')) closePanel();
  }
</script>

<section class="browser" aria-label="Trình duyệt">
  <header class="browser-controls">
    <nav class="tab-strip" aria-label="Tab trình duyệt">
      {#each tabs as tab (tab.id)}
        <div class="page-tab" class:current={!fresh && activeTab?.id === tab.id}>
          <button class="tab-label" type="button" title={tab.title || tab.url}
            aria-current={!fresh && activeTab?.id === tab.id ? 'page' : undefined}
            disabled={busy} onclick={() => openTab(tab.id)}>{tab.title || 'Trang web'}</button>
          <button class="tab-close" type="button" aria-label={`Đóng tab ${tab.title}`}
            title="Đóng tab" disabled={busy} onclick={() => run(() => sharedBrowserCloseTab(tab.id))}>
            <StudioIcon name="close" size={14} />
          </button>
        </div>
      {/each}
      {#if !tabs.length || fresh}<span class="page-tab current draft-tab">Trang mới</span>{/if}
      <button class="icon-button add-tab" type="button" aria-label="Tab mới" title="Tab mới" disabled={busy || tabsFull}
        onclick={newPage}><StudioIcon name="plus" size={17} /></button>
    </nav>

    <div class="browser-bar">
      <div class="browser-travel" role="group" aria-label="Điều hướng trang">
        <button class="icon-button" type="button" aria-label="Quay lại" title="Quay lại" disabled={busy || !showingPage} onclick={() => control('back')}><StudioIcon name="back" size={18} /></button>
        <button class="icon-button forward" type="button" aria-label="Tiến tới" title="Tiến tới" disabled={busy || !showingPage} onclick={() => control('forward')}><StudioIcon name="forward_nav" size={18} /></button>
        <button class="icon-button reload" type="button" aria-label="Tải lại" title="Tải lại" disabled={busy || !showingPage} onclick={() => control('reload')}><StudioIcon name="refresh" size={18} /></button>
      </div>
      <form class="address" onsubmit={event => { event.preventDefault(); void openAddress(); }}>
        <input id="shared-browser-url" type="text" aria-label="Tìm kiếm hoặc nhập địa chỉ" placeholder="Địa chỉ hoặc từ khóa"
          bind:this={addressField} bind:value={address} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"
          onclick={() => editAddress()} onkeydown={event => {
            if (event.key === 'ArrowDown') { event.preventDefault(); void editAddress(); }
          }} />
        <button id="shared-browser-open-btn" type="submit" class="address-go" aria-label="Mở địa chỉ" title="Mở địa chỉ" disabled={busy || !address.trim()}>
          <StudioIcon name="search" size={17} />
        </button>
      </form>
      {#if sourceMatches.length}
        <button class="icon-button source-link" type="button" title="Mở trong Thư viện" aria-label="Mở trong Thư viện"
          onclick={() => openInSource()}><StudioIcon name="reader" size={19} /></button>
      {/if}
      {#if showingPage}
        <button class="icon-button" type="button" aria-label="Lưu dấu trang" title="Lưu dấu trang" disabled={busy || !activeTab} onclick={saveBookmark}>
          <StudioIcon name="bookmark" size={18} />
        </button>
      {/if}
      <button class="icon-button tab-count" type="button" aria-label={`Tab đang mở (${tabs.length})`}
        title="Tab đang mở" onclick={() => openPanel('tabs')}><span>{tabs.length}</span></button>
      <button class="icon-button tools-button" type="button" aria-label="Tùy chọn trình duyệt" title="Tùy chọn trình duyệt"
        onclick={() => openPanel('tools')}><StudioIcon name="more" size={18} /></button>
    </div>
    {#if showingPage && findOpen}
      <form class="find-bar" onsubmit={event => { event.preventDefault(); clearTimeout(findTimer); void findOnPage(); }}>
        <input type="search" bind:this={findField} bind:value={findQuery} placeholder="Tìm trong trang…" aria-label="Tìm trong trang"
          oninput={() => { clearTimeout(findTimer); findTimer = setTimeout(() => void findOnPage(), 160); }}
          onkeydown={event => {
            if (event.key === 'Escape') closeFind();
            if (event.key === 'Enter' && event.shiftKey) { event.preventDefault(); clearTimeout(findTimer); void findOnPage(true); }
          }} />
        {#if foundInPage === false}<small role="status">Không tìm thấy</small>{/if}
        <button type="button" class="icon-button" title="Kết quả trước" aria-label="Kết quả trước" onclick={() => { clearTimeout(findTimer); void findOnPage(true); }}><StudioIcon name="back" size={16} /></button>
        <button type="submit" class="icon-button" title="Kết quả sau" aria-label="Kết quả sau"><StudioIcon name="forward_nav" size={16} /></button>
        <button type="button" class="icon-button" title="Đóng tìm trong trang" aria-label="Đóng tìm trong trang" onclick={closeFind}><StudioIcon name="close" size={16} /></button>
      </form>
    {/if}
  </header>

  {#if showingPage}
    <div class="browser-page" aria-label="Trang web" bind:this={surface}></div>
  {:else}
    <div class="browser-start">
      <div class="start-inner">
        <div class="start-tools">
          <h1>Trình duyệt</h1>
          {#if !tabs.length && snapshot?.saved_tabs.length}
            <button class="button" type="button" disabled={busy} onclick={restore}>Khôi phục {snapshot.saved_tabs.length} tab</button>
          {/if}
        </div>

        <div class="browser-shortcuts" aria-label="Điểm đến">
          {#each [['G', 'Google', 'https://www.google.com/'], ['百', 'Baidu', 'https://www.baidu.com/'], ['b', 'Bing', 'https://www.bing.com/']] as [mark, label, url]}
            <button type="button" class="shortcut" onclick={() => openAddress(url)} disabled={busy}>
              <span class="shortcut-mark" aria-hidden="true">{mark}</span>{label}
            </button>
          {/each}
          <button type="button" class="shortcut" onclick={() => openPanel('bookmarks')}>
            <span class="shortcut-mark" aria-hidden="true"><StudioIcon name="bookmark" size={17} /></span>Dấu trang
          </button>
          <button type="button" class="shortcut" onclick={() => openPanel('history')}>
            <span class="shortcut-mark" aria-hidden="true"><StudioIcon name="history" size={17} /></span>Lịch sử
          </button>
          <button type="button" class="shortcut" onclick={() => editAddress('')}>
            <span class="shortcut-mark" aria-hidden="true"><StudioIcon name="search" size={17} /></span>Tìm kiếm
          </button>
        </div>

        {#if terms.length}
          <section class="recent">
            <h2>Tìm kiếm gần đây</h2>
            <SearchHistoryRows entries={terms.slice(0, 5)} select={useTerm} disabled={busy} />
          </section>
        {/if}
        {#if bookmarks.length || history.length}
          <section class="recent">
            <h2>{bookmarks.length ? 'Dấu trang' : 'Vừa truy cập'}</h2>
            <ul class="browser-entries">
              {#each (bookmarks.length ? bookmarks : history).slice(0, 4) as item}
                <li><button class="entry" type="button" disabled={busy}
                  use:holdForMenu={event => { if ('visited_at_ms' in item) openEntryMenu(event, item, 'history'); }}
                  onclick={() => openAddress(item.url)}>
                  <strong>{item.title || item.url}</strong><small>{item.url}</small>
                </button></li>
              {/each}
            </ul>
          </section>
        {/if}
      </div>
    </div>
  {/if}
</section>

<dialog bind:this={dialog} class="browser-dialog" aria-labelledby="browser-panel-title" oncancel={event => { event.preventDefault(); closePanel(); }}>
    <header class="dialog-head">
      <h2 id="browser-panel-title">{panelTitle[panel]}</h2>
      <button class="icon-button" type="button" aria-label="Đóng bảng trình duyệt" title="Đóng" onclick={closePanel}>
        <StudioIcon name="close" size={18} />
      </button>
    </header>
    {#if panel === 'tabs'}
      <ul class="browser-entries">
        {#each tabs as tab (tab.id)}
          <li class:entry-selected={activeTab?.id === tab.id && !fresh}>
            <button class="entry" type="button" disabled={busy} onclick={() => openTab(tab.id)}><strong>{tab.title}</strong><small>{tab.url}</small></button>
            <button class="icon-button" type="button" aria-label={`Đóng tab ${tab.title}`} disabled={busy}
              onclick={() => run(() => sharedBrowserCloseTab(tab.id))}><StudioIcon name="close" size={16} /></button>
          </li>
        {:else}<li class="panel-empty">Chưa có tab nào.</li>{/each}
      </ul>
      <footer class="dialog-actions">
        {#if !tabs.length && snapshot?.saved_tabs.length}<button class="button" type="button" disabled={busy} onclick={restore}>Khôi phục phiên trước</button>{/if}
        <button class="button primary" type="button" disabled={busy || tabsFull} onclick={newPage}>Tab mới</button>
      </footer>
    {:else if panel === 'address'}
      <form class="address address-dialog-input" onsubmit={event => { event.preventDefault(); void openAddress(addressQuery); }}>
        <input type="search" aria-label="Địa chỉ hoặc từ khóa" placeholder="Địa chỉ hoặc từ khóa…" bind:value={addressQuery}
          bind:this={addressSearchField} autocomplete="off" spellcheck="false" enterkeyhint="go" />
        <button class="address-go" type="submit" title="Mở địa chỉ" aria-label="Mở địa chỉ" disabled={busy || !addressQuery.trim()}><StudioIcon name="search" size={18} /></button>
      </form>
      {#if recentTerms.length}
        <h3 class="suggestion-heading">Tìm kiếm gần đây</h3>
        <SearchHistoryRows entries={recentTerms} select={useTerm} fill={fillAddress} disabled={busy} />
      {/if}
      {#if onlineTerms.length}
        <h3 class="suggestion-heading">Gợi ý trực tuyến</h3>
        <ul class="browser-entries">
          {#each onlineTerms as term}
            <li><button type="button" class="entry" onclick={() => useTerm(term)}>{term}</button>
              <button type="button" class="icon-button" title="Điền vào ô tìm kiếm" aria-label={`Điền ${term}`} onclick={() => fillAddress(term)}><StudioIcon name="edit" size={16} /></button></li>
          {/each}
        </ul>
      {/if}
      {#if addressPages.length}
        <h3 class="suggestion-heading">Trang đã truy cập</h3>
        <ul class="browser-entries">
          {#each addressPages as item (item.url)}
            <li>
              <button class="entry" type="button" disabled={busy} use:holdForMenu={event => openEntryMenu(event, item, 'address')}
                onclick={() => openAddress(item.url)}><strong>{item.title}</strong><small>{item.url}</small></button>
              <button class="icon-button" type="button" title="Điền vào ô tìm kiếm" aria-label={`Điền địa chỉ ${item.title}`} onclick={() => fillAddress(item.url)}><StudioIcon name="edit" size={16} /></button>
            </li>
          {/each}
        </ul>
      {/if}
    {:else if panel === 'entry' && entryAction}
      {@const item = entryAction}
      <div class="entry-preview"><strong>{item.title || item.url}</strong><small>{item.url}</small></div>
      <div class="panel-tools">
        <button class="button icon-label" type="button" disabled={busy || tabsFull} onclick={() => openEntryTab(item, false)}><StudioIcon name="external" size={16} />Mở tab mới</button>
        <button class="button icon-label" type="button" disabled={busy || tabsFull} onclick={() => openEntryTab(item, true)}><StudioIcon name="layers" size={16} />Mở tab nền</button>
        <button class="button icon-label" type="button" onclick={() => copyAddress(item.url)}><StudioIcon name="copy" size={16} />Sao chép</button>
        <button class="button icon-label" type="button" onclick={() => shareAddress(item.url, item.title)}><StudioIcon name="link" size={16} />Chia sẻ</button>
        <button class="button icon-label" type="button" disabled={busy} onclick={async () => {
          if (await run(() => sharedBrowserDeleteHistoryEntry(item.url, item.visited_at_ms), 'Đã xóa lần truy cập.')) void openPanel(entryReturn);
        }}><StudioIcon name="trash" size={16} />Xóa lần truy cập</button>
      </div>
      <footer class="dialog-actions"><BackButton onclick={() => openPanel(entryReturn)} /></footer>
    {:else if panel === 'translate'}
      <div class="panel-tools">
        <button class="button" type="button" disabled={busy || tabsFull} onclick={translatePage}>Google Dịch</button>
        <button class="button" type="button" disabled={busy} onclick={() => translateInPage('qt')}>QT</button>
        <button class="button" type="button" disabled={busy} onclick={() => translateInPage('dichNgay')}>Dịch Ngay</button>
        <button class="button" type="button" disabled={busy} onclick={() => translateInPage('restore')}>Nguyên văn</button>
      </div>
      <footer class="dialog-actions"><BackButton onclick={() => openPanel('tools')} /></footer>
    {:else if panel === 'tools'}
      <div class="panel-tools">
        <button class="button icon-label" type="button" onclick={() => editAddress()}><StudioIcon name="search" size={16} />Tìm kiếm / địa chỉ</button>
        <button class="button icon-label" type="button" disabled={!showingPage} onclick={openFind}><StudioIcon name="search" size={16} />Tìm trong trang</button>
        <button class="button icon-label" type="button" disabled={!showingPage} onclick={() => { if (activeTab) void shareAddress(activeTab.url, activeTab.title); }}><StudioIcon name="link" size={16} />Chia sẻ trang</button>
        <button class="button icon-label" type="button" disabled={busy || !showingPage} onclick={async () => {
          if (activeTab && await run(() => sharedBrowserSetMobile(activeTab!.id, !activeTab!.mobile))) closePanel();
        }}><StudioIcon name="globe" size={16} />{activeTab?.mobile ? 'Trang máy tính' : 'Trang di động'}</button>
        <button class="button icon-label" type="button" disabled={busy || !activeTab} onclick={saveBookmark}><StudioIcon name="bookmark" size={16} />Lưu dấu trang</button>
        <button class="button icon-label" type="button" onclick={() => openPanel('bookmarks')}><StudioIcon name="bookmark" size={16} />Dấu trang</button>
        <button class="button icon-label" type="button" onclick={() => openPanel('history')}><StudioIcon name="history" size={16} />Lịch sử</button>
        <button class="button icon-label" type="button" disabled={busy || !showingPage} onclick={() => openPanel('translate')}><StudioIcon name="translate" size={16} />Dịch trang</button>
        <button class="button compact-travel" type="button" disabled={busy || !showingPage} onclick={() => { control('forward'); closePanel(); }}>Tiến tới</button>
        <button class="button compact-travel" type="button" disabled={busy || !showingPage} onclick={() => { control('reload'); closePanel(); }}>Tải lại</button>
        <div class="zoom-controls" aria-label="Thu phóng">
          <button class="button icon-btn" type="button" aria-label="Thu nhỏ" disabled={busy || !activeTab} onclick={() => zoom(-0.15)}><StudioIcon name="minus" size={16} /></button>
          <button class="button" type="button" aria-label="Đặt lại thu phóng" disabled={busy || !activeTab} onclick={() => zoom(0)}>{Math.round((activeTab?.zoom ?? 1) * 100)}%</button>
          <button class="button icon-btn" type="button" aria-label="Phóng to" disabled={busy || !activeTab} onclick={() => zoom(0.15)}><StudioIcon name="plus" size={16} /></button>
        </div>
        <label for="shared-browser-engine">Máy tìm kiếm</label>
        <select id="shared-browser-engine" value={snapshot?.search_engine ?? 'google'} disabled={busy} onchange={event => {
          const searchEngine = event.currentTarget.value;
          void run(() => sharedBrowserSetPrefs({ searchEngine }));
        }}>
          <option value="google">Google</option><option value="bing">Bing</option><option value="baidu">Baidu</option>
        </select>
        <label class="ad-toggle"><input id="shared-browser-adblock-toggle" type="checkbox" checked={snapshot?.block_ads ?? true}
          disabled={busy} onchange={event => { const blockAds = event.currentTarget.checked; void run(() => sharedBrowserSetPrefs({ blockAds })); }} /> Chặn quảng cáo và theo dõi</label>
        <label class="ad-toggle"><input type="checkbox" checked={snapshot?.online_suggestions ?? false}
          disabled={busy} onchange={event => { void run(() => sharedBrowserSetPrefs({ onlineSuggestions: event.currentTarget.checked })); }} /> Gợi ý trực tuyến từ Google</label>
        <button class="button subtle clear-browser" type="button" disabled={busy} onclick={() => run(sharedBrowserClearCache, 'Đã xóa bộ nhớ tạm trình duyệt.')}>Xóa bộ nhớ tạm</button>
        <button class="button subtle clear-browser" type="button" disabled={busy} onclick={() => openPanel('clear-data')}>Xóa cookie & dữ liệu duyệt web</button>
      </div>
    {:else if panel === 'clear-history'}
      <p>Các lần truy cập trang web sẽ bị xóa vĩnh viễn.</p>
      <footer class="dialog-actions">
        <BackButton onclick={() => openPanel('history')} />
        <button class="button primary" type="button" disabled={busy} onclick={async () => {
          if (await run(sharedBrowserClearHistory, 'Đã xóa lịch sử duyệt web.')) openPanel('history');
        }}>Xóa lịch sử</button>
      </footer>
    {:else if panel === 'clear-searches'}
      <p>Các từ khóa đã lưu từ trình duyệt và mọi extension sẽ bị xóa vĩnh viễn.</p>
      <footer class="dialog-actions">
        <BackButton onclick={() => openPanel('history')} />
        <button class="button primary" type="button" disabled={busy} onclick={async () => {
          if (await run(sharedBrowserClearSearches, 'Đã xóa lịch sử tìm kiếm.')) void openPanel('history');
        }}>Xóa tìm kiếm</button>
      </footer>
    {:else if panel === 'clear-data'}
      <p>Cookie và dữ liệu trang web sẽ bị xóa. Bạn có thể cần đăng nhập lại.</p>
      <footer class="dialog-actions">
        <BackButton onclick={() => openPanel('tools')} />
        <button class="button primary" type="button" disabled={busy} onclick={clearData}>Xóa cookie & dữ liệu duyệt web</button>
      </footer>
    {:else if panel === 'history'}
      <input class="filter-history" type="search" aria-label="Tìm trong lịch sử" placeholder="Tìm trong lịch sử…" bind:value={historyQuery}
        oninput={() => { historyPage = 0; }} />
      {#each historyDays as [day, items] (day)}
        <h3 class="suggestion-heading">{day}</h3>
        <ul class="browser-entries">
          {#each items as item}
            <li>
              <button class="entry" type="button" disabled={busy} use:holdForMenu={event => openEntryMenu(event, item, 'history')}
                onclick={() => openAddress(item.url)}>
                <strong>{item.title || item.url}</strong><small>{new Date(item.visited_at_ms).toLocaleTimeString('vi', { timeStyle: 'short' })} · {item.url}</small>
              </button>
              <button class="icon-button" type="button" aria-label={`Tùy chọn ${item.title || item.url}`} title="Tùy chọn lần truy cập"
                disabled={busy} onclick={event => openEntryMenu(event, item, 'history')}><StudioIcon name="more" size={16} /></button>
            </li>
          {/each}
        </ul>
      {:else}<p class="panel-empty">Không có kết quả.</p>{/each}
      <footer class="dialog-actions">
        {#if historyPageCount > 1}
          <button type="button" class="icon-button" aria-label="Trang lịch sử trước" disabled={historyPage <= 0} onclick={() => { historyPage--; }}><StudioIcon name="back" size={16} /></button>
          <span>{Math.min(historyPage + 1, historyPageCount)} / {historyPageCount}</span>
          <button type="button" class="icon-button" aria-label="Trang lịch sử sau" disabled={historyPage + 1 >= historyPageCount} onclick={() => { historyPage++; }}><StudioIcon name="forward_nav" size={16} /></button>
        {/if}
        {#if terms.length}<button class="button" type="button" disabled={busy} onclick={() => openPanel('clear-searches')}>Xóa tìm kiếm…</button>{/if}
        {#if history.length}<button class="button" type="button" disabled={busy} onclick={() => openPanel('clear-history')}>Xóa lịch sử…</button>{/if}
      </footer>
    {:else if panel === 'bookmarks'}
      <ul class="browser-entries">
        {#each bookmarks as item (item.id)}
          <li>
            <button class="entry" type="button" disabled={busy} onclick={() => openAddress(item.url)}>
              <strong>{item.title || item.url}</strong><small>{item.url}</small>
            </button>
            <button class="icon-button" type="button" aria-label={`Xóa ${item.title || item.url}`} title="Xóa dấu trang"
              disabled={busy} onclick={() => run(() => sharedBrowserRemoveBookmark(item.id))}>
              <StudioIcon name="close" size={16} />
            </button>
          </li>
        {:else}<li class="panel-empty">Chưa có dấu trang.</li>{/each}
      </ul>
    {/if}
</dialog>

<dialog bind:this={sourcesDialog} onclose={() => { panelActive = false; }} class="source-choice" aria-label="Mở trong Thư viện">
  <header><strong>Chọn nguồn</strong><button type="button" class="studio-icon-btn" aria-label="Đóng" onclick={() => sourcesDialog.close()}><StudioIcon name="close" /></button></header>
  {#each sourceMatches as item (item.id)}
    <button type="button" class="button subtle icon-label" onclick={() => openInSource(item)}>
      <StudioIcon name="reader" size={16} /> {item.name}
    </button>
  {/each}
</dialog>

<style>
  .source-link { color: var(--accent); }
  .source-choice[open] { display: grid; gap: 8px; width: min(88vw, 350px); }
  .source-choice header { display: flex; align-items: center; justify-content: space-between; }

  .browser {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 232px;
    height: calc(100dvh - var(--studio-dock, 0px) - 28px);
    min-width: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--sheet);
    overflow: hidden;
  }
  .browser-controls { background: var(--sheet); border-bottom: 1px solid var(--line); min-width: 0; }
  .tab-strip { display: flex; align-items: center; gap: 4px; padding: 7px 10px 0; background: var(--inset); overflow: auto; min-width: 0; }
  .page-tab { display: flex; align-items: center; min-width: 0; max-width: 220px; flex: 1 0 min(140px, 28%); min-height: 39px; border: 1px solid transparent; border-radius: 9px 9px 0 0; }
  .page-tab.current { border-color: var(--line); border-bottom-color: var(--sheet); background: var(--sheet); box-shadow: inset 0 2px var(--accent); }
  .tab-label { flex: 1; text-align: left; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 575; min-width: 0; }
  .tab-label, .tab-close { border: 0; background: transparent; min-height: 37px; }
  .tab-close { display: inline-grid; place-items: center; line-height: 1; flex: none; width: 32px; padding: 0; color: var(--muted); }
  .tab-close:hover, .icon-button:hover { color: var(--accent); background: var(--accent-soft); }
  .draft-tab { padding-inline: 12px; font-weight: 600; white-space: nowrap; }
  .browser-bar { min-width: 0; display: flex; align-items: center; gap: 6px; padding: 7px 10px; }
  .browser-travel { display: flex; align-items: center; gap: 2px; }
  .icon-button {
    display: inline-grid; place-items: center; width: 38px; min-height: 38px; padding: 0;
    border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--ink);
    line-height: 1; flex: none;
  }
  .add-tab { margin-inline-end: auto; }
  .address { min-width: 0; flex: 1; display: flex; align-items: center; padding: 0 3px 0 0; background: var(--inset); border: 1px solid var(--line); border-radius: 10px; }
  .address:focus-within { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
  .address input { min-width: 0; width: 100%; border: 0; border-radius: inherit; min-height: 39px; padding-inline: 12px; background: transparent; outline: none; color: var(--ink); font-size: max(15px, 0.96rem); }
  .address-go {
    display: inline-grid; place-items: center; border: 0; padding: 0; width: 38px; min-height: 38px;
    flex: none; background: transparent; color: var(--accent); line-height: 1; border-radius: var(--radius-sm);
  }
  .tab-count > span { display: inline-grid; place-items: center; min-width: 21px; height: 21px; border: 1.5px solid currentColor; border-radius: 5px; font-size: 12px; font-variant-numeric: tabular-nums; font-weight: 700; }
  .tools-button { font-size: 18px; }
  .browser-page { min-height: 0; background: var(--paper); }
  .browser-start { overflow: auto; background: var(--sheet); }
  .start-inner { width: min(640px, 100%); margin-inline: auto; padding: clamp(24px, 5vw, 56px) clamp(16px, 4vw, 32px); }
  .start-tools { display: flex; align-items: center; flex-wrap: wrap; column-gap: 14px; row-gap: 10px; margin-block-end: 19px; }
  .start-tools h1 { margin: 0; font-size: clamp(1.8rem, 4vw, 2.6rem); line-height: 1.12; }
  .browser-shortcuts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .shortcut { color: var(--ink); text-align: start; display: grid; gap: 8px; align-content: start; min-height: 82px; padding: 12px; background: var(--inset); border: 1px solid var(--line); border-radius: var(--radius-md); font-weight: 600; }
  .shortcut:hover { border-color: var(--accent); }
  .shortcut-mark { display: grid; place-items: center; width: 29px; height: 29px; border-radius: 8px; background: var(--accent-soft); color: var(--accent); font-size: 18px; }
  .recent { margin-block-start: 23px; }
  .recent h2 { font-size: 1rem; margin: 0 0 8px; }
  .browser-dialog { width: min(475px, calc(100vw - 24px)); max-height: min(80dvh, 660px); padding: 16px; }
  .dialog-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-block-end: 8px; }
  .dialog-head h2 { margin: 0; font-size: 1.2rem; }
  .browser-entries { list-style: none; margin: 0; padding: 0; }
  .browser-entries li { display: flex; align-items: center; gap: 4px; border-bottom: 1px solid var(--line); }
  .entry-selected { background: var(--accent-soft); }
  .entry { color: var(--ink); min-width: 0; flex: 1; display: grid; gap: 2px; padding: 9px; min-height: 48px; border: 0; background: transparent; text-align: start; }
  .entry strong, .entry small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .entry small, .panel-empty { color: var(--muted); }
  .panel-empty { padding: 12px 5px; }
  .panel-tools { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .panel-tools button { min-height: 42px; }
  .panel-tools label:not(.ad-toggle) { align-self: center; }
  .panel-tools select { max-width: 100%; }
  .ad-toggle, .zoom-controls, .clear-browser { grid-column: 1 / -1; }
  .ad-toggle { display: flex; align-items: center; gap: 9px; padding: 6px; }
  .zoom-controls { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
  .compact-travel { display: none; }
  .find-bar { display: flex; align-items: center; gap: 4px; padding: 0 10px 7px; }
  .find-bar input { flex: 1; min-width: 0; }
  .find-bar small { color: var(--muted); }
  .address-dialog-input { margin-block: 6px 12px; }
  .suggestion-heading { font-size: .92rem; margin: 14px 4px 6px; color: var(--muted); }
  .entry-preview { min-width: 0; display: grid; gap: 3px; margin: 8px 0 14px; overflow-wrap: anywhere; }
  .entry-preview small { color: var(--muted); }
  .filter-history { width: 100%; margin-block-end: 8px; }
  @media (max-width: 650px) {
    .browser { border-radius: var(--radius-md); }
    .tab-strip, .browser-travel .forward, .browser-travel .reload { display: none; }
    .compact-travel { display: block; }
    .browser-bar { gap: 4px; padding: 5px; }
    .shortcut { padding: 9px; }
    .browser-dialog { margin-block: auto 8px; max-height: min(75dvh, 660px); }
  }

</style>
