<script lang="ts">
  import { observeToast } from './toast-effect.svelte';
  import {
    getSharedBrowserState,
    sharedBrowserAction,
    sharedBrowserAddBookmark,
    sharedBrowserClearHistory,
    sharedBrowserCloseTab,
    sharedBrowserFocusTab,
    sharedBrowserNavigate,
    sharedBrowserOpen,
    sharedBrowserRemoveBookmark,
    sharedBrowserSetZoom,
    type SharedBrowserSnapshot,
  } from './studio';

  let { active = true, onAccountSettings }: { active?: boolean; onAccountSettings?: () => void } =
    $props();

  let snapshot = $state<SharedBrowserSnapshot | null>(null);
  let address = $state('https://wikicv.org/');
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

  async function run(action: () => Promise<SharedBrowserSnapshot>, message?: string) {
    if (busy) return;
    busy = true;
    error = '';
    notice = '';
    try {
      const next = await action();
      snapshot = next;
      const focused =
        next.tabs.find((tab) => tab.id === next.active_tab_id) ?? next.tabs[0] ?? null;
      if (focused?.url) {
        address = focused.url;
      }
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
        .then((next) => {
          snapshot = next;
        })
        .catch((cause) => {
          error = String(cause);
        });
    }
  });

  function openAddress(newTab: boolean) {
    const target = address.trim() || 'https://wikicv.org/';
    if (!newTab && activeTab) {
      return run(() => sharedBrowserNavigate(activeTab.id, target), `Đã mở ${target}.`);
    }
    return run(() => sharedBrowserOpen(target, null, newTab), `Đã mở ${target}.`);
  }

  function changeZoom(delta: number | null) {
    if (!activeTab) return;
    const nextZoom = delta === null ? 1.0 : Math.min(2.5, Math.max(0.5, activeTab.zoom + delta));
    return run(() => sharedBrowserSetZoom(activeTab.id, Number(nextZoom.toFixed(2))));
  }

  function addCurrentBookmark() {
    const url = activeTab?.url || address.trim();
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
    <h1>Trình duyệt chung</h1>
    <p>
      Dùng một hồ sơ WebView mặc định cho cả vBook và Wikidich (không chạy userscript). Để đổi tài
      khoản Wikidich khác, hãy nhập cookie phiên ở tab Tài khoản.
    </p>
  </div>
  {#if onAccountSettings}
    <button
      id="shared-browser-account-btn"
      class="button"
      type="button"
      disabled={busy}
      onclick={onAccountSettings}
    >
      Đổi phiên Wikidich
    </button>
  {/if}
</section>

<div class="sb-bar">
  <form
    class="sb-address-form"
    onsubmit={(event) => {
      event.preventDefault();
      void openAddress(false);
    }}
  >
    <label class="visually-hidden" for="shared-browser-url">Địa chỉ web</label>
    <input
      id="shared-browser-url"
      type="text"
      bind:value={address}
      placeholder="https://wikicv.org/"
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
      id="shared-browser-bookmark-btn"
      class="button"
      type="button"
      disabled={busy || !(activeTab?.url || address.trim())}
      onclick={() => void addCurrentBookmark()}
    >
      Lưu dấu trang
    </button>
  </div>
</div>

<div class="sb-grid">
  <section class="proof" aria-label="Tab đang mở">
    <header class="proof-head">
      <h2>Tab đang mở</h2>
      <span class="field-help">{snapshot?.tabs.length ?? 0} tab</span>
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
          <p>Nhập URL ở thanh địa chỉ hoặc mở trang từ Nguồn vBook / Wikidich.</p>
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
        </div>
      {/each}
    {:else}
      <div class="empty"><h3>Chưa có lịch sử phù hợp</h3></div>
    {/if}
  </div>
</section>

<style>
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
  .sb-address-form input {
    flex: 1 1 280px;
  }
  .sb-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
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
