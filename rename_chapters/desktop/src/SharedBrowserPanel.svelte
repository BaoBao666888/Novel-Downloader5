<script lang="ts">
  import { observeToast } from './toast-effect.svelte';
  import {
    getSharedBrowserState,
    sharedBrowserAction,
    sharedBrowserAddBookmark,
    sharedBrowserClearBrowsingData,
    sharedBrowserClearHistory,
    sharedBrowserClearSearches,
    sharedBrowserCloseTab,
    sharedBrowserDeleteHistoryEntry,
    sharedBrowserFocusTab,
    sharedBrowserNavigate,
    sharedBrowserOpen,
    sharedBrowserRemoveBookmark,
    sharedBrowserRestoreSession,
    sharedBrowserSetPrefs,
    sharedBrowserSetZoom,
    sharedBrowserTranslateTab,
    type SharedBrowserSnapshot,
  } from './studio';

  let { active = true }: { active?: boolean } = $props();

  let snapshot = $state<SharedBrowserSnapshot | null>(null);
  let address = $state('');
  let searchEngine = $state('google');
  let blockAds = $state(true);
  let historyQuery = $state('');
  let busy = $state(false);
  let error = $state('');
  let notice = $state('');

  const activeTab = $derived(
    snapshot?.tabs.find((tab) => tab.id === snapshot?.active_tab_id) ?? snapshot?.tabs[0] ?? null,
  );
  const filteredHistory = $derived.by(() => {
    const q = historyQuery.trim().toLocaleLowerCase();
    const list = snapshot?.history ?? [];
    if (!q) return list.slice(0, 60);
    return list
      .filter(
        (item) =>
          item.title.toLocaleLowerCase().includes(q) || item.url.toLocaleLowerCase().includes(q),
      )
      .slice(0, 60);
  });

  function applySnapshot(next: SharedBrowserSnapshot) {
    snapshot = next;
    searchEngine = next.search_engine || 'google';
    blockAds = next.block_ads;
    const focused =
      next.tabs.find((tab) => tab.id === next.active_tab_id) ?? next.tabs[0] ?? null;
    if (focused?.url) {
      address = focused.url;
    }
  }

  async function run(action: () => Promise<SharedBrowserSnapshot>, message?: string) {
    if (busy) return;
    busy = true;
    error = '';
    notice = '';
    try {
      const next = await action();
      applySnapshot(next);
      if (message) notice = message;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
    }
  }

  $effect(() => {
    if (active) {
      void getSharedBrowserState()
        .then((next) => applySnapshot(next))
        .catch((cause) => {
          error = String(cause);
        });
    }
  });

  function openAddress(newTab: boolean) {
    const target = address.trim();
    if (!newTab && activeTab) {
      return run(() => sharedBrowserNavigate(activeTab.id, target), target ? `Đã mở ${target}.` : undefined);
    }
    return run(() => sharedBrowserOpen(target, null, newTab), target ? `Đã mở ${target}.` : 'Đã mở trang tìm kiếm.');
  }

  function changeZoom(delta: number | null) {
    if (!activeTab) return;
    const nextZoom = delta === null ? 1.0 : Math.min(2.5, Math.max(0.5, activeTab.zoom + delta));
    return run(() => sharedBrowserSetZoom(activeTab.id, Number(nextZoom.toFixed(2))));
  }

  function addCurrentBookmark() {
    const url = activeTab?.url || address.trim();
    if (!url) return;
    const title = activeTab?.title || url;
    return run(() => sharedBrowserAddBookmark(title, url), 'Đã lưu dấu trang.');
  }

  function formatTime(ms: number): string {
    if (!ms) return '';
    return new Date(ms).toLocaleString('vi-VN', {
      hour12: false,
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  observeToast('error', () => error);
  observeToast('success', () => notice);
</script>

<section class="heading">
  <div>
    <h1>Trình duyệt</h1>
    <p>
      Trình duyệt WebView độc lập dùng một hồ sơ mặc định (không chạy userscript). Các nguồn hoặc
      module như vBook và Wikidich đều dùng chung hồ sơ duyệt này.
    </p>
  </div>
  <div class="sb-top-actions">
    {#if snapshot?.saved_tabs.length && !(snapshot?.tabs.length)}
      <button
        id="shared-browser-restore-btn"
        class="button"
        type="button"
        disabled={busy}
        onclick={() =>
          void run(() => sharedBrowserRestoreSession(), 'Đã khôi phục phiên tab trước đó.')}
      >
        Khôi phục {snapshot.saved_tabs.length} tab trước
      </button>
    {/if}
    <button
      id="shared-browser-clear-data-btn"
      class="button"
      type="button"
      disabled={busy}
      onclick={() =>
        void run(
          () => sharedBrowserClearBrowsingData(),
          'Đã xóa dữ liệu duyệt web (cookie, cache, lịch sử).',
        )}
    >
      Xóa dữ liệu duyệt web
    </button>
  </div>
</section>

<div class="sb-bar">
  <form
    class="sb-address-form"
    onsubmit={(event) => {
      event.preventDefault();
      void openAddress(false);
    }}
  >
    <label class="visually-hidden" for="shared-browser-engine">Máy tìm kiếm</label>
    <select
      id="shared-browser-engine"
      aria-label="Máy tìm kiếm"
      value={searchEngine}
      disabled={busy}
      onchange={(event) => {
        const nextEngine = event.currentTarget.value;
        void run(() => sharedBrowserSetPrefs({ searchEngine: nextEngine }));
      }}
    >
      <option value="google">Google</option>
      <option value="bing">Bing</option>
      <option value="baidu">Baidu</option>
    </select>
    <label class="visually-hidden" for="shared-browser-url">Địa chỉ web hoặc từ khóa</label>
    <input
      id="shared-browser-url"
      type="text"
      bind:value={address}
      placeholder="Nhập URL hoặc từ khóa tìm kiếm…"
      disabled={busy}
      autocomplete="off"
    />
    <button id="shared-browser-open-btn" class="button primary" type="submit" disabled={busy}>
      Mở
    </button>
    <button
      id="shared-browser-newtab-btn"
      class="button"
      type="button"
      disabled={busy}
      onclick={() => void openAddress(true)}
    >
      + Tab mới
    </button>
  </form>

  <div class="sb-toolbar">
    <button
      id="shared-browser-back-btn"
      class="button subtle"
      type="button"
      disabled={busy || !activeTab}
      onclick={() => activeTab && void run(() => sharedBrowserAction(activeTab.id, 'back'))}
    >
      Quay lại
    </button>
    <button
      id="shared-browser-forward-btn"
      class="button subtle"
      type="button"
      disabled={busy || !activeTab}
      onclick={() => activeTab && void run(() => sharedBrowserAction(activeTab.id, 'forward'))}
    >
      Tiến tới
    </button>
    <button
      id="shared-browser-reload-btn"
      class="button subtle"
      type="button"
      disabled={busy || !activeTab}
      onclick={() => activeTab && void run(() => sharedBrowserAction(activeTab.id, 'reload'))}
    >
      Tải lại
    </button>
    <button
      id="shared-browser-zoom-out-btn"
      class="button subtle"
      type="button"
      disabled={busy || !activeTab}
      onclick={() => void changeZoom(-0.15)}
    >
      Thu nhỏ
    </button>
    <button
      id="shared-browser-zoom-reset-btn"
      class="button subtle"
      type="button"
      disabled={busy || !activeTab}
      onclick={() => void changeZoom(null)}
    >
      {activeTab ? `${Math.round(activeTab.zoom * 100)}%` : '100%'}
    </button>
    <button
      id="shared-browser-zoom-in-btn"
      class="button subtle"
      type="button"
      disabled={busy || !activeTab}
      onclick={() => void changeZoom(0.15)}
    >
      Phóng to
    </button>
    <button
      id="shared-browser-translate-btn"
      class="button subtle"
      type="button"
      disabled={busy || !activeTab}
      onclick={() => activeTab && void run(() => sharedBrowserTranslateTab(activeTab.id))}
    >
      Dịch trang
    </button>
    <button
      id="shared-browser-bookmark-btn"
      class="button"
      type="button"
      disabled={busy || !(activeTab?.url || address.trim())}
      onclick={() => void addCurrentBookmark()}
    >
      Lưu dấu trang
    </button>
    <label class="sb-toggle">
      <input
        id="shared-browser-adblock-toggle"
        type="checkbox"
        checked={blockAds}
        disabled={busy}
        onchange={(event) => {
          const checked = event.currentTarget.checked;
          void run(() => sharedBrowserSetPrefs({ blockAds: checked }));
        }}
      />
      Chặn tracker/quảng cáo
    </label>
  </div>
</div>

<div class="sb-grid">
  <section class="proof" aria-label="Tab đang mở">
    <header class="proof-head">
      <h2>Tab đang mở</h2>
      <span class="field-help">{snapshot?.tabs.length ?? 0} / 8 tab</span>
    </header>
    <div id="shared-browser-tabs" class="proof-body sb-list">
      {#if snapshot?.tabs.length}
        {#each snapshot.tabs as tab (tab.id)}
          <div class="sb-item" class:sb-active={tab.id === activeTab?.id}>
            <button
              type="button"
              class="sb-item-main"
              disabled={busy}
              onclick={() => void run(() => sharedBrowserFocusTab(tab.id))}
            >
              <strong>{tab.title || 'Trang web'}</strong>
              <small>{tab.url}</small>
            </button>
            <button
              type="button"
              class="button subtle"
              disabled={busy}
              aria-label={`Đóng tab ${tab.title}`}
              onclick={() => void run(() => sharedBrowserCloseTab(tab.id))}
            >
              Đóng
            </button>
          </div>
        {/each}
      {:else}
        <div class="empty">
          <h3>Chưa có tab nào đang mở</h3>
          <p>Nhập URL hoặc từ khóa tìm kiếm ở thanh phía trên để mở WebView.</p>
        </div>
      {/if}
    </div>
  </section>

  <section class="proof" aria-label="Dấu trang trình duyệt">
    <header class="proof-head">
      <h2>Dấu trang</h2>
      <span class="field-help">{snapshot?.bookmarks.length ?? 0} mục</span>
    </header>
    <div id="shared-browser-bookmarks" class="proof-body sb-list">
      {#if snapshot?.bookmarks.length}
        {#each snapshot.bookmarks as bm (bm.id)}
          <div class="sb-item">
            <button
              type="button"
              class="sb-item-main"
              disabled={busy}
              onclick={() => {
                address = bm.url;
                void run(() => sharedBrowserOpen(bm.url, bm.title, false));
              }}
            >
              <strong>{bm.title}</strong>
              <small>{bm.url}</small>
            </button>
            <button
              type="button"
              class="button subtle"
              disabled={busy}
              onclick={() => void run(() => sharedBrowserRemoveBookmark(bm.id))}
            >
              Xóa
            </button>
          </div>
        {/each}
      {:else}
        <div class="empty"><h3>Chưa có dấu trang</h3></div>
      {/if}
    </div>
  </section>
</div>

{#if snapshot?.recent_searches.length}
  <section class="proof sb-searches-panel" aria-label="Tìm kiếm gần đây">
    <header class="proof-head">
      <h2>Tìm kiếm gần đây</h2>
      <button
        id="shared-browser-clear-searches-btn"
        class="button subtle"
        type="button"
        disabled={busy}
        onclick={() => void run(() => sharedBrowserClearSearches(), 'Đã xóa tìm kiếm gần đây.')}
      >
        Xóa tìm kiếm
      </button>
    </header>
    <div id="shared-browser-searches" class="sb-chips">
      {#each snapshot.recent_searches as term (term)}
        <button
          type="button"
          class="button subtle"
          disabled={busy}
          onclick={() => {
            address = term;
            void run(() => sharedBrowserOpen(term, null, false));
          }}
        >
          {term}
        </button>
      {/each}
    </div>
  </section>
{/if}

<section class="proof sb-history-panel" aria-label="Lịch sử duyệt web">
  <header class="proof-head">
    <h2>Lịch sử duyệt web</h2>
    <div class="sb-history-actions">
      <input
        id="shared-browser-history-search"
        type="search"
        placeholder="Tìm trong lịch sử…"
        bind:value={historyQuery}
      />
      <button
        id="shared-browser-clear-history-btn"
        class="button subtle"
        type="button"
        disabled={busy || !(snapshot?.history.length)}
        onclick={() => void run(() => sharedBrowserClearHistory(), 'Đã xóa lịch sử trình duyệt.')}
      >
        Xóa lịch sử
      </button>
    </div>
  </header>
  <div id="shared-browser-history" class="proof-body sb-list">
    {#if filteredHistory.length}
      {#each filteredHistory as entry (entry.url + entry.visited_at_ms)}
        <div class="sb-item">
          <button
            type="button"
            class="sb-item-main"
            disabled={busy}
            onclick={() => {
              address = entry.url;
              void run(() => sharedBrowserOpen(entry.url, entry.title, false));
            }}
          >
            <strong>{entry.title}</strong>
            <small>{entry.url}</small>
          </button>
          <span class="field-help">{formatTime(entry.visited_at_ms)}</span>
          <button
            type="button"
            class="button subtle"
            disabled={busy}
            aria-label={`Xóa ${entry.url} khỏi lịch sử`}
            onclick={() => void run(() => sharedBrowserDeleteHistoryEntry(entry.url))}
          >
            Xóa
          </button>
        </div>
      {/each}
    {:else}
      <div class="empty"><h3>Chưa có lịch sử phù hợp</h3></div>
    {/if}
  </div>
</section>

<style>
  .sb-top-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .sb-bar {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: var(--space-panel);
    border: 1px solid var(--line);
    border-radius: var(--radius-panel);
    background: var(--surface);
    margin-bottom: 14px;
  }
  .sb-address-form {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .sb-address-form select {
    padding: 6px 10px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--surface);
    color: inherit;
    font: inherit;
  }
  .sb-address-form input {
    flex: 1 1 280px;
  }
  .sb-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .sb-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
    font-size: 0.9rem;
    color: var(--muted);
  }
  .sb-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
    margin-bottom: 14px;
  }
  @media (max-width: 820px) {
    .sb-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .sb-searches-panel {
    margin-bottom: 14px;
  }
  .sb-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: var(--space-panel);
  }
  .sb-list {
    max-height: 260px;
    overflow: auto;
  }
  .sb-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px var(--space-panel);
    border-bottom: 1px solid var(--line);
  }
  .sb-active {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .sb-item-main {
    flex: 1;
    min-width: 0;
    text-align: left;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    padding: 2px 0;
    cursor: pointer;
  }
  .sb-item-main strong,
  .sb-item-main small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sb-item-main small {
    color: var(--muted);
  }
  .sb-history-actions {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .visually-hidden {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
</style>
