<script lang="ts">
  import BackButton from './BackButton.svelte';
  import ReadingTimeChart from './ReadingTimeChart.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { observeToast } from './toast-effect.svelte';
  import { onMount } from 'svelte';
  import {
    getLibraryStats,
    readerStorageInventory,
    deleteReaderStorage,
    vbookQueueClearHistory,
    sharedBrowserClearCache,
    sharedBrowserClearSearches,
    sharedBrowserClearSaved,
    getSharedBrowserState,
    sharedBrowserClearHistory,
    sharedBrowserClearBrowsingData,
    type SharedBrowserSnapshot,
    type LibraryStats,
    type StorageInventory,
    type StorageItem,
    type StorageNode,
  } from './studio';

  let { onBack }: { onBack: () => void } = $props();

  const categories = [
    { id: 'all', label: 'Tất cả', icon: 'layers' },
    { id: 'books', label: 'Truyện', icon: 'library' },
    { id: 'images', label: 'Ảnh', icon: 'image' },
    { id: 'cache', label: 'Bộ nhớ tạm', icon: 'files' },
    { id: 'history', label: 'Lịch sử tải', icon: 'download' },
    { id: 'extensions', label: 'Nguồn vBook', icon: 'puzzle' },
    { id: 'other', label: 'Hệ thống', icon: 'settings' },
  ] as const;

  let inventory = $state<StorageInventory | null>(null);
  let totals = $state<LibraryStats | null>(null);
  let filter = $state<string>('all');
  let search = $state('');
  let expanded = $state(new Set<string>());
  let selected = $state(new Map<string, StorageItem>());
  let busy = $state(false);
  let error = $state('');
  let notice = $state('');
  let confirmation = $state<HTMLDialogElement>();
  let clearHistoryDialog = $state<HTMLDialogElement>();
  let browserDialog = $state<HTMLDialogElement>();
  let browserSnapshot = $state<SharedBrowserSnapshot | null>(null);
  const browserCleanup = {
    cache: { label: 'Bộ nhớ tạm', action: sharedBrowserClearCache, warning: '' },
    history: { label: 'Lịch sử duyệt web', action: sharedBrowserClearHistory, warning: 'Các lần truy cập trang web sẽ bị xóa vĩnh viễn.' },
    searches: { label: 'Lịch sử tìm kiếm', action: sharedBrowserClearSearches, warning: 'Các từ khóa đã lưu từ trình duyệt và mọi extension sẽ bị xóa vĩnh viễn.' },
    bookmarks: { label: 'Dấu trang', action: () => sharedBrowserClearSaved('bookmarks'), warning: 'Tất cả dấu trang trình duyệt sẽ bị xóa.' },
    tabs: { label: 'Tab trình duyệt', action: () => sharedBrowserClearSaved('tabs'), warning: 'Các tab hiện tại sẽ đóng và phiên đã lưu sẽ bị xóa.' },
    data: { label: 'Cookie & dữ liệu duyệt web', action: sharedBrowserClearBrowsingData, warning: 'Cookie và dữ liệu trang web sẽ bị xóa. Bạn có thể cần đăng nhập lại.' },
  };
  type BrowserCleanup = keyof typeof browserCleanup;
  let confirmedCleanup = $state<BrowserCleanup>('history');
  const browserRows = $derived([
    { kind: 'cache', icon: 'files', detail: 'Ảnh và tài nguyên web tạm', count: null },
    { kind: 'history', icon: 'history', detail: 'Các lần mở trang', count: browserSnapshot?.history.length },
    { kind: 'searches', icon: 'search', detail: 'Dùng chung với nguồn vBook', count: browserSnapshot?.recent_searches.length },
    { kind: 'bookmarks', icon: 'bookmark', detail: 'Các trang bạn đã lưu', count: browserSnapshot?.bookmarks.length },
    { kind: 'tabs', icon: 'layers', detail: 'Tab đang mở và phiên trước', count: Math.max(browserSnapshot?.tabs.length ?? 0, browserSnapshot?.saved_tabs.length ?? 0) },
    { kind: 'data', icon: 'shield', detail: 'Phiên đăng nhập và dữ liệu trang web', count: null },
  ] as const);

  const largestFirst = (a: StorageNode, b: StorageNode) => b.bytes - a.bytes || a.name.localeCompare(b.name, 'vi');
  function sortBySize(nodes: StorageNode[]): StorageNode[] {
    return nodes.slice().sort(largestFirst).map(node => node.children.length ? { ...node, children: sortBySize(node.children) } : node);
  }
  const foldersBySize = $derived(inventory?.folders.slice().sort((a, b) => b.bytes - a.bytes) ?? []);

  async function cleanBrowser(kind: keyof typeof browserCleanup) {
    if (busy) return;
    browserDialog?.close();
    busy = true;
    error = notice = '';
    try {
      const cleanup = browserCleanup[kind];
      browserSnapshot = await cleanup.action();
      await load();
      notice = `Đã xóa ${cleanup.label.toLocaleLowerCase('vi')}.`;
    } catch (cause) { error = String(cause); }
    finally { busy = false; }
  }

  function confirmBrowserCleanup(kind: BrowserCleanup) {
    confirmedCleanup = kind;
    browserDialog?.showModal();
  }

  function key(item: StorageItem) { return JSON.stringify(item); }

  function bytes(count: number) {
    for (const [unit, factor] of [['GB', 1024 ** 3], ['MB', 1024 ** 2], ['KB', 1024]] as const) {
      if (count >= factor) return `${(count / factor).toLocaleString('vi', { maximumFractionDigits: 1 })} ${unit}`;
    }
    return `${count.toLocaleString('vi')} B`;
  }

  function filterNode(node: StorageNode, needle: string): StorageNode | null {
    const hay = `${node.name} ${node.detail}`.toLocaleLowerCase();
    if (!needle || hay.includes(needle)) return node;
    if (!node.children.length) return null;
    const kids = node.children
      .map(child => filterNode(child, needle))
      .filter((child): child is StorageNode => child !== null);
    if (!kids.length) return null;
    return {
      ...node,
      children: kids,
      bytes: kids.reduce((sum, k) => sum + k.bytes, 0),
    };
  }

  function collectLeafItems(node: StorageNode, out: StorageItem[] = []): StorageItem[] {
    if (node.children.length === 0) {
      if (node.selection) out.push(node.selection);
      return out;
    }
    for (const child of node.children) collectLeafItems(child, out);
    if (out.length === 0 && node.selection) out.push(node.selection);
    return out;
  }

  function collectAllSelectable(nodes: StorageNode[], out: StorageItem[] = []): StorageItem[] {
    for (const node of nodes) {
      if (node.selection) out.push(node.selection);
      if (node.children.length) collectAllSelectable(node.children, out);
    }
    return out;
  }

  function collectBranchIds(nodes: StorageNode[], out: string[] = []): string[] {
    for (const node of nodes) {
      if (node.children.length) {
        out.push(node.id);
        collectBranchIds(node.children, out);
      }
    }
    return out;
  }

  const categoryCounts = $derived.by(() => {
    const map = new Map<string, { count: number; bytes: number }>();
    const groups = inventory?.groups ?? [];
    let allCount = 0;
    let allBytes = 0;
    for (const node of groups) {
      allCount += node.count || 1;
      allBytes += node.bytes;
      const cur = map.get(node.category) ?? { count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += node.bytes;
      map.set(node.category, cur);
    }
    map.set('all', { count: groups.length, bytes: allBytes });
    return { map, allCount, totalGroupsBytes: allBytes };
  });

  const segmentBars = $derived.by(() => {
    const total = Math.max(1, inventory?.groups.reduce((s, g) => s + g.bytes, 0) ?? 0);
    const palette: Record<string, string> = {
      books: '#2563eb',
      images: '#0d9488',
      cache: '#d97706',
      history: '#8b5cf6',
      extensions: '#059669',
      other: '#64748b',
    };
    let cursor = 0;
    const segments: { id: string; label: string; x: number; w: number; color: string }[] = [];
    for (const cat of categories) {
      if (cat.id === 'all') continue;
      const stat = categoryCounts.map.get(cat.id);
      if (!stat || stat.bytes <= 0) continue;
      const w = (stat.bytes / total) * 100;
      segments.push({ id: cat.id, label: cat.label, x: cursor, w, color: palette[cat.id] ?? '#64748b' });
      cursor += w;
    }
    return segments;
  });

  const visibleNodes = $derived.by(() => {
    const q = search.trim().toLocaleLowerCase();
    return sortBySize((inventory?.groups ?? [])
      .filter(node => filter === 'all' || filter === node.category)
      .map(node => filterNode(node, q))
      .filter((node): node is StorageNode => node !== null));
  });

  const branchIds = $derived(collectBranchIds(visibleNodes));
  const allExpanded = $derived(branchIds.length > 0 && branchIds.every(id => expanded.has(id)));
  const visibleLeafItems = $derived(visibleNodes.flatMap(node => collectLeafItems(node)));
  const allVisibleSelected = $derived(
    visibleLeafItems.length > 0 && visibleLeafItems.every(item => selected.has(key(item))),
  );
  const historyTotal = $derived(categoryCounts.map.get('history')?.count ?? 0);

  onMount(() => { void load(); });

  function isExpanded(id: string) {
    return Boolean(search.trim()) || expanded.has(id);
  }

  function toggleExpand(id: string) {
    const draft = new Set(expanded);
    if (draft.has(id)) draft.delete(id);
    else draft.add(id);
    expanded = draft;
  }

  function toggleExpandAll() {
    if (allExpanded) {
      expanded = new Set();
    } else {
      expanded = new Set(branchIds);
    }
  }

  function nodeCheckState(node: StorageNode): 'checked' | 'indeterminate' | 'unchecked' {
    if (node.children.length === 0) {
      return node.selection && selected.has(key(node.selection)) ? 'checked' : 'unchecked';
    }
    if (node.selection && selected.has(key(node.selection))) return 'checked';
    const leaves = collectLeafItems(node);
    if (!leaves.length) return 'unchecked';
    const picked = leaves.filter(item => selected.has(key(item))).length;
    if (picked === 0) return 'unchecked';
    if (picked === leaves.length) return 'checked';
    return 'indeterminate';
  }

  function toggleNode(node: StorageNode, checked: boolean) {
    const draft = new Map(selected);
    if (node.children.length > 0 && node.selection) {
      if (checked) {
        draft.set(key(node.selection), node.selection);
        for (const leaf of collectLeafItems(node)) draft.delete(key(leaf));
      } else {
        draft.delete(key(node.selection));
        for (const leaf of collectLeafItems(node)) draft.delete(key(leaf));
        for (const item of collectAllSelectable(node.children)) draft.delete(key(item));
      }
    } else {
      const targets = collectLeafItems(node);
      for (const item of targets) {
        if (checked) draft.set(key(item), item);
        else draft.delete(key(item));
      }
    }
    selected = draft;
  }

  function toggleAllVisible() {
    const draft = new Map(selected);
    const shouldSelect = !allVisibleSelected;
    for (const node of visibleNodes) {
      if (node.selection && node.children.length > 0 && shouldSelect) {
        draft.set(key(node.selection), node.selection);
        for (const leaf of collectLeafItems(node)) draft.delete(key(leaf));
      } else {
        if (node.selection) draft.delete(key(node.selection));
        for (const item of collectAllSelectable([node])) {
          if (shouldSelect) draft.set(key(item), item);
          else draft.delete(key(item));
        }
      }
    }
    selected = draft;
  }

  function indeterminateRef(el: HTMLInputElement, active: boolean) {
    el.indeterminate = active;
    return {
      update(next: boolean) { el.indeterminate = next; },
    };
  }

  async function load(measure = false) {
    busy = true;
    error = '';
    try {
      void getSharedBrowserState().then(state => { browserSnapshot = state; }).catch(() => {});
      totals = await getLibraryStats(measure);
      inventory = await readerStorageInventory();
      const present = new Set(collectAllSelectable(inventory.groups).map(key));
      selected = new Map([...selected].filter(([id]) => present.has(id)));
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
    }
  }

  async function remove() {
    if (!selected.size || busy) return;
    confirmation?.close();
    busy = true;
    error = '';
    notice = '';
    try {
      const result = await deleteReaderStorage([...selected.values()]);
      inventory = result.inventory;
      selected = new Map();
      if (result.deleted) {
        window.dispatchEvent(new CustomEvent('novel-studio-library-changed'));
        window.dispatchEvent(new CustomEvent('novel-studio-vbook-changed'));
      }
      notice = `Đã xóa ${result.deleted} mục đã chọn.`;
      error = result.errors.join('\n');
      totals = await getLibraryStats(false);
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
    }
  }

  async function clearAllDownloadHistory() {
    clearHistoryDialog?.close();
    busy = true;
    error = '';
    notice = '';
    try {
      await vbookQueueClearHistory();
      await load(false);
      notice = 'Đã xóa toàn bộ lịch sử tải (giữ nguyên các truyện trong thư viện).';
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
    }
  }

  function nodeIcon(kind: StorageNode['kind']) {
    if (kind === 'book') return 'library';
    if (kind === 'chapter') return 'files';
    if (kind === 'image') return 'image';
    if (kind === 'cache') return 'layers';
    if (kind === 'history') return 'download';
    if (kind === 'extension') return 'puzzle';
    return 'settings';
  }

  observeToast('success', () => notice);
  observeToast('error', () => error);
</script>

{#snippet renderTree(nodes: StorageNode[], depth: number)}
  <ul class="tree-list" class:root-tree={depth === 0} data-depth={depth}>
    {#each nodes as node (node.id)}
      {@const hasChildren = node.children.length > 0}
      {@const open = hasChildren && isExpanded(node.id)}
      {@const state = nodeCheckState(node)}
      {@const selectable = Boolean(node.selection || hasChildren)}
      <li class="tree-item" data-depth={depth}>
        <div class="tree-row">
          {#if hasChildren}
            <button type="button" class="studio-icon-btn tree-toggle" class:open
              aria-expanded={open} aria-label={open ? `Thu gọn ${node.name}` : `Mở rộng ${node.name}`}
              onclick={() => toggleExpand(node.id)}>
              <StudioIcon name="chevron" size={16} />
            </button>
          {:else}
            <span class="tree-spacer" aria-hidden="true"></span>
          {/if}

          <input
            type="checkbox"
            class="tree-check"
            aria-label={`Chọn ${node.name}`}
            checked={state === 'checked'}
            use:indeterminateRef={state === 'indeterminate'}
            disabled={busy || !selectable}
            onchange={event => toggleNode(node, event.currentTarget.checked)}
          />

          {#if hasChildren}
            <button type="button" class="tree-label-btn" onclick={() => toggleExpand(node.id)}>
              <span class="tree-icon" aria-hidden="true"><StudioIcon name={nodeIcon(node.kind)} size={16} /></span>
              <span class="tree-text">
                <strong>{node.name}</strong>
                {#if node.detail}<small>{node.detail}</small>{/if}
              </span>
            </button>
          {:else}
            <div class="tree-label-static">
              <span class="tree-icon" aria-hidden="true"><StudioIcon name={nodeIcon(node.kind)} size={16} /></span>
              <span class="tree-text">
                <strong>{node.name}</strong>
                {#if node.detail}<small>{node.detail}</small>{/if}
              </span>
            </div>
          {/if}

          <span class="tree-meta">
            {#if node.count > 1}
              <span class="tree-count">{node.count.toLocaleString('vi')} mục</span>
            {/if}
            <strong class="tree-bytes">{bytes(node.bytes)}</strong>
          </span>
        </div>

        {#if open}
          {@render renderTree(node.children, depth + 1)}
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

<section class="storage-workbench" aria-labelledby="reader-storage-title">
  <header class="storage-header">
    <div class="storage-head-left">
      <BackButton onclick={onBack} />
      <div class="storage-title-wrap">
        <h1 id="reader-storage-title">Bộ nhớ &amp; Thống kê</h1>
      </div>
    </div>
    <div class="storage-head-right">
      {#if inventory}
        <div class="total-pill">
          <small>Tổng trên đĩa</small>
          <strong>{bytes(inventory.total_bytes)}</strong>
        </div>
      {/if}
      <button class="studio-icon-btn" type="button" title="Làm mới thống kê" aria-label="Làm mới thống kê" onclick={() => load(false)} disabled={busy}>
        <StudioIcon name="refresh" size={18} />
      </button>
      <button class="button subtle icon-label" type="button" onclick={() => load(true)} disabled={busy} title="Đo lại toàn bộ số từ và dung lượng thư viện">
        <StudioIcon name="layers" size={16} /><span>Đo lại</span>
      </button>
    </div>
  </header>

  <ReadingTimeChart />

  {#if inventory}
    <div class="storage-summary-card">
      <svg class="breakdown-bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
        <rect x="0" y="0" width="100" height="4" class="bar-track" />
        {#each segmentBars as seg (seg.id)}
          <rect x={seg.x} y="0" width={Math.max(0.6, seg.w)} height="4" fill={seg.color} />
        {/each}
      </svg>
      <div class="breakdown-legend">
        {#each segmentBars as seg (seg.id)}
          <button type="button" class="legend-chip" class:active={filter === seg.id} onclick={() => { filter = seg.id; }}>
            <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><circle cx="4" cy="4" r="4" fill={seg.color} /></svg>
            <span>{seg.label}</span>
            <strong>{bytes(categoryCounts.map.get(seg.id)?.bytes ?? 0)}</strong>
          </button>
        {/each}
      </div>
      {#if totals || inventory.folders.length}
        <details class="library-metrics">
          <summary>Chi tiết thư mục &amp; chỉ số nén thư viện</summary>
          <div class="metrics-grid">
            {#each foldersBySize as folder (folder.name)}
              <div class="metric-item"><small>{folder.name}</small><strong>{bytes(folder.bytes)}</strong></div>
            {/each}
            {#if totals}
              <div class="metric-item"><small>Định dạng</small><strong>{totals.txt_count} TXT · {totals.zip_count} ZIP · {totals.epub_count} EPUB{#if totals.document_count} · {totals.document_count} tài liệu{/if}</strong></div>
              <div class="metric-item"><small>Dung lượng nguồn đã đo</small><strong>{bytes(totals.total_source_bytes)}</strong></div>
              <div class="metric-item"><small>Ước tính khi nén</small><strong>{bytes(totals.total_compressed_bytes)} (-{totals.compression_ratio_percent}%)</strong></div>
            {/if}
          </div>
        </details>
      {/if}
    </div>
  {:else if busy}
    <div class="storage-summary-card" aria-hidden="true">
      <div class="breakdown-bar skeleton-block"></div>
      <div class="breakdown-legend">
        {#each Array.from({ length: 5 }) as _, index}
          <span class="legend-chip skeleton-block" style:inline-size={(80 + index % 3 * 22) + 'px'}></span>
        {/each}
      </div>
    </div>
  {/if}

  <details class="storage-summary-card browser-cleanup">
    <summary><span class="browser-title"><StudioIcon name="globe" size={17} /><span>Trình duyệt</span></span></summary>
    <ul class="browser-data-rows">
      {#each browserRows as row (row.kind)}
        <li>
          <StudioIcon name={row.icon} size={17} />
          <span><strong>{browserCleanup[row.kind].label}{#if row.count}{' · ' + row.count}{/if}</strong><small>{row.detail}</small></span>
          <button class="button subtle" type="button" aria-label={`Xóa ${browserCleanup[row.kind].label}`}
            disabled={busy || row.count === 0} onclick={() => { if (row.kind === 'cache') void cleanBrowser('cache'); else confirmBrowserCleanup(row.kind); }}>Xóa</button>
        </li>
      {/each}
    </ul>
  </details>

  <div class="storage-controls">
    <nav class="cat-pills" aria-label="Nhóm dữ liệu">
      {#each categories as category (category.id)}
        {@const stat = categoryCounts.map.get(category.id)}
        <button class="cat-pill" type="button" aria-pressed={filter === category.id} onclick={() => { filter = category.id; }}>
          <StudioIcon name={category.icon} size={15} />
          <span>{category.label}</span>
          {#if stat}<small class="pill-count">{stat.count}</small>{/if}
        </button>
      {/each}
    </nav>

    <div class="storage-actions">
      <div class="search-field">
        <StudioIcon name="search" size={16} />
        <input type="search" aria-label="Tìm trong cây dung lượng" placeholder="Tìm truyện, chương, nguồn…" bind:value={search} />
      </div>
      {#if branchIds.length > 0}
        <button class="button subtle icon-label" type="button" onclick={toggleExpandAll} title={allExpanded ? 'Thu gọn tất cả nhánh' : 'Mở rộng tất cả nhánh'}>
          <StudioIcon name={allExpanded ? 'shrink' : 'layers'} size={16} />
          <span>{allExpanded ? 'Thu gọn' : 'Mở rộng'}</span>
        </button>
      {/if}
      {#if (filter === 'history' || filter === 'all') && historyTotal > 0}
        <button class="button subtle icon-label" type="button" disabled={busy} onclick={() => clearHistoryDialog?.showModal()}
          title="Xóa hết lịch sử tải">
          <StudioIcon name="trash" size={16} /><span>Xóa hết lịch sử tải</span>
        </button>
      {/if}
      <button class="button primary icon-label" type="button" onclick={() => confirmation?.showModal()} disabled={busy || !selected.size}>
        <StudioIcon name="trash" size={16} /><span>Xóa đã chọn ({selected.size})</span>
      </button>
    </div>
  </div>


  <div class="storage-tree-card" aria-busy={busy}>
    <div class="tree-head">
      <label class="tree-select-all">
        <input type="checkbox" checked={allVisibleSelected} disabled={busy || !visibleLeafItems.length} onchange={toggleAllVisible} />
        <span>Chọn tất cả đang hiển thị ({visibleNodes.length} nhóm)</span>
      </label>
      <span class="tree-hint">Dung lượng từ lớn đến nhỏ</span>
    </div>

    {#if visibleNodes.length}
      {@render renderTree(visibleNodes, 0)}
    {:else if busy}
      <ul class="tree-list root-tree" aria-label="Đang tải thống kê">
        {#each Array.from({ length: 7 }) as _, index}
          <li class="tree-item" aria-hidden="true">
            <div class="tree-row tree-placeholder">
              <span class="skeleton-block placeholder-icon"></span>
              <span class="skeleton-block placeholder-check"></span>
              <span class="skeleton-block placeholder-label" style:inline-size={46 + index % 4 * 9 + '%'}></span>
              <span class="skeleton-block placeholder-bytes"></span>
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="tree-empty">Không có dữ liệu phù hợp trong nhóm này.</p>
    {/if}
  </div>
</section>

<dialog bind:this={confirmation} aria-labelledby="storage-delete-title">
  <h2 id="storage-delete-title">Xóa {selected.size} mục đã chọn?</h2>
  <p>Tệp tải về, ảnh chương, bộ nhớ tạm và mục dữ liệu đã chọn sẽ bị xóa khỏi ổ đĩa. Xóa lịch sử tải chỉ xóa nhật ký tải, không xóa truyện đã lưu trong thư viện.</p>
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => confirmation?.close()}>Giữ lại</button>
    <button class="button primary" type="button" onclick={remove}>Xóa {selected.size} mục</button>
  </div>
</dialog>

<dialog bind:this={clearHistoryDialog} aria-labelledby="clear-history-title">
  <h2 id="clear-history-title">Xóa hết lịch sử tải vBook?</h2>
  <p>Chỉ nhật ký các lượt tải đã xong, đã hủy hoặc lỗi sẽ bị xóa. Truyện offline và truyện trong thư viện của bạn hoàn toàn được giữ nguyên.</p>
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => clearHistoryDialog?.close()}>Hủy</button>
    <button class="button primary" type="button" onclick={clearAllDownloadHistory}>Xóa sạch lịch sử</button>
  </div>
</dialog>

<dialog bind:this={browserDialog} aria-labelledby="browser-delete-title">
  <h2 id="browser-delete-title">Xóa {browserCleanup[confirmedCleanup].label.toLocaleLowerCase('vi')}?</h2>
  <p>{browserCleanup[confirmedCleanup].warning}</p>
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => browserDialog?.close()}>Hủy</button>
    <button class="button primary" type="button" disabled={busy} onclick={() => cleanBrowser(confirmedCleanup)}>Xóa {browserCleanup[confirmedCleanup].label.toLocaleLowerCase('vi')}</button>
  </div>
</dialog>

<style>
  .storage-workbench { display: grid; gap: 14px; }
  .storage-header {
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;
  }
  .storage-head-left, .storage-head-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .storage-title-wrap { min-width: 0; display: grid; gap: 2px; }
  .storage-title-wrap h1 { margin: 0; font-size: clamp(1.2rem, 2.5vw, 1.6rem); }
  .browser-cleanup summary { cursor: pointer; font-size: .88rem; font-weight: 650; }
  .browser-title { display: inline-flex; align-items: center; vertical-align: middle; gap: 8px; }
  .browser-title :global(svg) { flex: 0 0 auto; }
  .browser-data-rows { list-style: none; padding: 0; margin: 9px 0 0; }
  .browser-data-rows li { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--line); }
  .browser-data-rows li > span { display: grid; gap: 2px; }
  .browser-data-rows small { color: var(--muted); }
  .total-pill {
    display: grid; text-align: end; padding: 6px 12px;
    border-radius: var(--radius-md); background: var(--sheet); border: 1px solid var(--line);
  }
  .total-pill small { color: var(--muted); font-size: .72rem; }
  .total-pill strong { font-size: 1rem; font-variant-numeric: tabular-nums; }

  .storage-summary-card {
    display: grid; gap: 10px; padding: 12px 14px;
    border-radius: var(--radius-md); background: var(--sheet); border: 1px solid var(--line);
  }
  .breakdown-bar { width: 100%; height: 8px; border-radius: 999px; overflow: hidden; display: block; }
  .bar-track { fill: var(--inset); }
  .breakdown-legend { display: flex; flex-wrap: wrap; gap: 6px 10px; }
  .legend-chip {
    display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px;
    border: 1px solid var(--line); border-radius: 999px; background: var(--inset);
    color: var(--ink); font-size: .78rem; cursor: pointer;
  }
  .legend-chip.active { border-color: var(--accent); background: var(--selection); }
  .legend-chip strong { font-variant-numeric: tabular-nums; }
  .library-metrics summary { cursor: pointer; color: var(--muted); font-size: .83rem; }
  .metrics-grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; margin-top: 8px;
  }
  .metric-item {
    display: grid; gap: 2px; padding: 7px 10px; border-radius: var(--radius-sm);
    background: var(--inset); border: 1px solid var(--line);
  }
  .metric-item small { color: var(--muted); font-size: .74rem; }
  .metric-item strong { font-size: .86rem; font-variant-numeric: tabular-nums; }

  .storage-controls { display: grid; gap: 10px; }
  .cat-pills { display: flex; flex-wrap: wrap; gap: 6px; }
  .cat-pill {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px; min-height: 36px;
    border-radius: 999px; border: 1px solid var(--line); background: var(--sheet); color: var(--ink);
    font-size: .84rem; font-weight: 600; cursor: pointer;
  }
  .cat-pill[aria-pressed='true'] {
    border-color: var(--accent); background: var(--selection); color: var(--accent);
  }
  .pill-count {
    font-size: .74rem; opacity: .78; font-variant-numeric: tabular-nums;
  }
  .storage-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .search-field {
    flex: 1 1 210px; display: flex; align-items: center; gap: 8px; padding-inline: 10px;
    border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--sheet); min-height: 38px;
  }
  .search-field input {
    border: 0; background: transparent; width: 100%; min-width: 0; padding: 4px 0; min-height: 34px; box-shadow: none;
  }
  .search-field input:focus { outline: none; }

  .storage-tree-card {
    border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--sheet); overflow: hidden;
  }
  .tree-head {
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;
    padding: 10px 14px; border-bottom: 1px solid var(--line); background: var(--inset);
  }
  .tree-select-all { display: inline-flex; align-items: center; gap: 8px; font-size: .86rem; font-weight: 600; cursor: pointer; }
  .tree-hint { color: var(--muted); font-size: .78rem; }

  .tree-list { list-style: none; margin: 0; padding: 0; }
  .tree-list:not(.root-tree) {
    margin-inline-start: 22px;
    border-inline-start: 1px dashed var(--line-strong);
  }
  .tree-item { border-bottom: 1px solid var(--line); }
  .tree-list:not(.root-tree) .tree-item:last-child { border-bottom: 0; }
  .tree-row {
    display: grid;
    grid-template-columns: 30px 22px minmax(0, 1fr) auto;
    align-items: center;
    gap: 6px;
    min-height: 46px;
    padding: 6px 12px 6px 8px;
    transition: background-color var(--motion-fast) var(--ease-out);
  }
  .tree-placeholder .skeleton-block { min-height: 0; height: 11px; }
  .tree-placeholder .placeholder-icon { width: 18px; height: 18px; justify-self: center; }
  .tree-placeholder .placeholder-check { width: 14px; height: 14px; justify-self: center; }
  .tree-placeholder .placeholder-bytes { width: 44px; }
  .storage-summary-card .breakdown-bar.skeleton-block { min-height: 0; }
  .storage-summary-card .legend-chip.skeleton-block { min-height: 25px; }
  .tree-row:hover { background: color-mix(in srgb, var(--inset) 70%, transparent); }
  .tree-toggle {
    width: 28px; height: 28px; min-height: 28px; border-radius: var(--radius-sm);
    color: var(--muted); transition: transform var(--motion-fast) var(--ease-out);
  }
  .tree-toggle.open :global(svg) { transform: rotate(90deg); }
  .tree-spacer { width: 28px; height: 28px; }
  .tree-check { width: 17px; height: 17px; margin: 0; justify-self: center; cursor: pointer; }
  .tree-label-btn, .tree-label-static {
    min-width: 0; display: flex; align-items: center; gap: 8px; text-align: start;
    border: 0; background: transparent; color: var(--ink); padding: 4px 2px;
  }
  .tree-label-btn { cursor: pointer; }
  .tree-icon {
    width: 28px; height: 28px; border-radius: var(--radius-sm); background: var(--inset);
    color: var(--muted); display: grid; place-items: center; flex: none;
  }
  .tree-text { min-width: 0; display: grid; gap: 2px; }
  .tree-text strong {
    font-size: .9rem; font-weight: 600;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .tree-text small {
    color: var(--muted); font-size: .76rem;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .tree-meta { display: inline-flex; align-items: center; gap: 10px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .tree-count {
    font-size: .76rem; color: var(--muted); padding: 2px 7px;
    border-radius: 999px; background: var(--inset); border: 1px solid var(--line);
  }
  .tree-bytes { font-size: .86rem; min-width: 66px; text-align: end; }
  .tree-empty { padding: 24px 16px; text-align: center; color: var(--muted); margin: 0; }
  .dialog-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
  dialog { max-width: min(92vw, 32rem); }

  @media (max-width: 560px) {
    .tree-list:not(.root-tree) { margin-inline-start: 12px; }
    .tree-row { grid-template-columns: 26px 20px minmax(0, 1fr) auto; padding-inline: 6px 8px; }
    .tree-count { display: none; }
    .tree-icon { display: none; }
  }
</style>
