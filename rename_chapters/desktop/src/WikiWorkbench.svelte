<script lang="ts">
  import Skeleton from './Skeleton.svelte';
  import { observeToast } from './toast-effect.svelte';
  import {
    cancelWikiSync,
    getUploadRuntimeStatus,
    importWikiWorks,
    loadWikiWorks,
    refreshWikiBookDetail,
    removeLocalWikiWorks,
    sharedBrowserOpen,
    syncWikiWorks,
    updateWikiBookMeta,
    type WikiWork,
    type WikiWorks,
  } from './studio';

  type SortMode = 'recent' | 'oldest' | 'title' | 'chapters' | 'views' | 'rating';
  type ScopeFilter = 'all' | 'local' | 'notes' | 'links';

  let {
    active: tabActive = true,
    onAccountSettings,
    onUploadBook,
  }: {
    active?: boolean;
    onAccountSettings: () => void;
    onUploadBook?: (book: { account: string; title: string; url: string }) => void;
  } = $props();

  let address = $state('');
  let account = $state('');
  let view = $state<WikiWorks | null>(null);
  let busy = $state<'load' | 'import' | 'sync' | 'remove' | 'open' | 'detail' | 'save' | null>(null);
  let stopping = $state(false);
  let error = $state('');
  let notice = $state('');
  let scope = $state<ScopeFilter>('all');
  let statusFilter = $state('all');
  let sortBy = $state<SortMode>('recent');
  let query = $state('');
  let page = $state(0);
  let selected = $state(new Set<string>());
  let confirm: HTMLDialogElement;
  let detailDialog: HTMLDialogElement;
  let detailRowId = $state<string | null>(null);
  let draftNotes = $state('');
  let draftLinks = $state('');

  const active = $derived(view?.account === account.trim() ? view : null);
  const local = $derived(active?.rows.filter((row) => row.local_only) ?? []);
  const statusOptions = $derived.by(() => {
    const set = new Set<string>();
    for (const row of active?.rows ?? []) {
      if (row.status) set.add(row.status);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  });
  const detailRow = $derived(
    detailRowId ? (active?.rows.find((row) => row.id === detailRowId) ?? null) : null,
  );

  const matches = $derived.by(() => {
    const search = query.trim().toLocaleLowerCase();
    const list = (active?.rows ?? []).filter((row) => {
      if (scope === 'local' && !row.local_only) return false;
      if (scope === 'notes' && !row.notes.trim()) return false;
      if (scope === 'links' && !row.extra_links.length) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!search) return true;
      return (
        row.title.toLocaleLowerCase().includes(search) ||
        row.id.toLocaleLowerCase().includes(search) ||
        row.author.toLocaleLowerCase().includes(search) ||
        row.notes.toLocaleLowerCase().includes(search) ||
        row.tags.some((tag) => tag.toLocaleLowerCase().includes(search))
      );
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return (a.updated_ts || 0) - (b.updated_ts || 0);
        case 'title':
          return a.title.localeCompare(b.title, 'vi');
        case 'chapters':
          return (b.chapter_count ?? -1) - (a.chapter_count ?? -1);
        case 'views':
          return (b.views ?? -1) - (a.views ?? -1);
        case 'rating':
          return (b.rating ?? -1) - (a.rating ?? -1);
        case 'recent':
        default:
          return (b.updated_ts || 0) - (a.updated_ts || 0);
      }
    });
    return sorted;
  });

  const pageSize = 40;
  const pages = $derived(Math.max(1, Math.ceil(matches.length / pageSize)));
  const displayed = $derived(matches.slice(page * pageSize, (page + 1) * pageSize));
  const removal = $derived(local.filter((row) => selected.has(row.id)));

  $effect(() => {
    if (tabActive && !account.trim() && !busy) {
      void getUploadRuntimeStatus()
        .then(async (status) => {
          if (!account.trim() && !busy && status.verifiedAccount) {
            account = status.verifiedAccount;
            await refresh();
          }
        })
        .catch(() => {});
    }
  });

  function resetFilter() {
    selected = new Set();
    page = 0;
    query = '';
    scope = 'all';
    statusFilter = 'all';
  }

  async function run(operation: NonNullable<typeof busy>, action: () => Promise<void>) {
    if (busy) return;
    busy = operation;
    error = '';
    notice = '';
    try {
      await action();
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
      stopping = false;
    }
  }

  function refresh() {
    return run('load', async () => {
      view = await loadWikiWorks(account.trim());
      resetFilter();
    });
  }

  function importCache() {
    return run('import', async () => {
      const next = await importWikiWorks();
      if (!next) return;
      view = next;
      account = next.account;
      resetFilter();
      notice = 'Đã nhập bản sao danh sách. Đồng bộ tác phẩm để đối chiếu truyện local.';
    });
  }

  function fullSync() {
    return run('sync', async () => {
      const next = await syncWikiWorks(account.trim());
      view = next;
      resetFilter();
      const extra = next.rows.filter((row) => row.local_only).length;
      scope = extra ? 'local' : 'all';
      notice = extra
        ? `Đã tải đủ ${next.server_count} truyện từ Works. Có ${extra} truyện chỉ còn trên máy.`
        : `Đã tải đủ ${next.server_count} truyện từ Works.`;
    });
  }

  async function cancel() {
    stopping = true;
    try {
      await cancelWikiSync();
    } catch (cause) {
      stopping = false;
      error = String(cause);
    }
  }

  function toggle(id: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    selected = next;
  }

  function remove() {
    confirm.close();
    const ids = removal.map((row) => row.id);
    return run('remove', async () => {
      view = await removeLocalWikiWorks(account.trim(), ids);
      resetFilter();
      notice = `Đã xóa ${ids.length} truyện khỏi danh sách trên máy.`;
    });
  }

  function openInBrowser(link = address, title?: string) {
    const target = link.trim() || 'https://wikicv.org/';
    return run('open', async () => {
      detailDialog?.close();
      await sharedBrowserOpen(target, title ?? 'Wikidich', false, true);
      notice = `Đã mở ${target} trong trình duyệt chung.`;
    });
  }

  function openDetail(row: WikiWork) {
    detailRowId = row.id;
    draftNotes = row.notes;
    draftLinks = row.extra_links.join('\n');
    detailDialog?.showModal();
  }

  function saveDetailMeta() {
    if (!detailRow) return;
    const links = draftLinks
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
    const id = detailRow.id;
    return run('save', async () => {
      view = await updateWikiBookMeta(account.trim(), id, draftNotes, links);
      notice = 'Đã lưu ghi chú và link nguồn.';
    });
  }

  function refreshDetail() {
    if (!detailRow) return;
    const id = detailRow.id;
    return run('detail', async () => {
      view = await refreshWikiBookDetail(account.trim(), id);
      notice = 'Đã cập nhật thông tin chi tiết mới từ Wikidich.';
    });
  }

  function triggerUpload(row: WikiWork) {
    if (!row.url || !onUploadBook) return;
    detailDialog?.close();
    onUploadBook({ account: account.trim(), title: row.title, url: row.url });
  }

  observeToast('error', () => error);
  observeToast(
    () => (busy === 'sync' ? 'progress' : 'success'),
    () => (busy === 'sync' ? 'Đang tải tác phẩm…' : notice),
  );
</script>

<header class="wiki-heading">
  <h1>Tác phẩm Wikidich</h1>
  {#if !account.trim() && !active}
    <button class="button wiki-account-shortcut" type="button" disabled={busy !== null} onclick={onAccountSettings}>Tài khoản</button>
  {/if}
</header>

<div class="workspace wiki-workspace">
  <aside class="wiki-source" aria-label="Nguồn tác phẩm Wikidich">
    <h2>Danh sách đã lưu</h2>
    <form onsubmit={(event) => { event.preventDefault(); void refresh(); }}>
      <label for="wiki-account">ID tài khoản</label>
      <input
        id="wiki-account"
        bind:value={account}
        oninput={resetFilter}
        disabled={busy !== null}
        maxlength="120"
        autocomplete="off"
      />
      <div class="wiki-controls">
        <button class="button" type="submit" disabled={busy !== null || !account.trim()}>
          Mở danh sách
        </button>
        {#if busy === 'sync'}
          <button class="button" type="button" disabled={stopping} onclick={cancel}>
            {stopping ? 'Đang dừng…' : 'Dừng tải'}
          </button>
        {:else}
          <button
            class="button primary"
            type="button"
            disabled={busy !== null || !account.trim()}
            onclick={fullSync}
          >
            Đồng bộ tác phẩm
          </button>
        {/if}
      </div>
    </form>
    <button
      class="button subtle wiki-import"
      type="button"
      disabled={busy !== null}
      onclick={importCache}
    >
      Nhập danh sách cũ…
    </button>
    <details>
      <summary>Mở địa chỉ Wikidich</summary>
      <form onsubmit={(event) => { event.preventDefault(); void openInBrowser(); }}>
        <label for="wiki-address">Địa chỉ Wikidich</label>
        <input
          id="wiki-address"
          type="url"
          bind:value={address}
          placeholder="https://wikicv.org/"
          disabled={busy !== null}
        />
        <button class="button wiki-import" type="submit" disabled={busy !== null}>
          Mở Wikidich
        </button>
      </form>
    </details>
  </aside>

  <section class="proof" aria-label="Danh sách tác phẩm" aria-busy={busy !== null}>
    <header class="proof-head">
      <h2>Danh sách tác phẩm</h2>
      {#if active}
        <span class="field-help">
          {active.rows.length} trên máy{active.server_count === null ? '' : ` · ${active.server_count} trên Wikidich`}
        </span>
      {/if}
    </header>
    {#if active}
      <div class="wiki-filters">
        <label>
          <span class="visually-hidden">Tìm truyện</span>
          <input
            id="wiki-search-input"
            type="search"
            placeholder="Tìm tên, ID, tác giả, ghi chú…"
            bind:value={query}
            oninput={() => { page = 0; }}
          />
        </label>
        <details class="wiki-filter-options">
          <summary>Lọc và sắp xếp</summary>
          <div class="wiki-selects">
        <select
          id="wiki-status-filter"
          aria-label="Lọc trạng thái"
          bind:value={statusFilter}
          onchange={() => { page = 0; }}
        >
          <option value="all">Tất cả trạng thái</option>
          {#each statusOptions as st (st)}
            <option value={st}>{st}</option>
          {/each}
        </select>
        <select
          id="wiki-scope-select"
          aria-label="Phạm vi hiển thị"
          bind:value={scope}
          onchange={() => { page = 0; }}
        >
          <option value="all">Tất cả ({active.rows.length})</option>
          {#if active.server_count !== null}
            <option value="local">Chỉ trên máy ({local.length})</option>
          {/if}
          <option value="notes">Có ghi chú</option>
          <option value="links">Có link nguồn</option>
        </select>
        <select
          id="wiki-sort-select"
          aria-label="Sắp xếp"
          bind:value={sortBy}
          onchange={() => { page = 0; }}
        >
          <option value="recent">Mới nhất</option>
          <option value="oldest">Cũ nhất</option>
          <option value="title">Tên A–Z</option>
          <option value="chapters">Nhiều chương nhất</option>
          <option value="views">Lượt xem cao</option>
          <option value="rating">Đánh giá cao</option>
        </select>
          </div>
        </details>
      </div>
      <div class="proof-body wiki-list">
        {#each displayed as row (row.id)}
          <div class="wiki-row">
            {#if row.local_only}
              <input
                type="checkbox"
                aria-label={`Chọn ${row.title} (${row.id})`}
                checked={selected.has(row.id)}
                disabled={busy !== null}
                onchange={(event) => toggle(row.id, event.currentTarget.checked)}
              />
            {/if}
            <div class="wiki-book">
              <strong>{row.title}</strong>
              <small>
                ID {row.id}
                {row.author ? ` · ${row.author}` : ''}
                {row.status ? ` · ${row.status}` : ''}
                {row.chapter_count === null ? '' : ` · ${row.chapter_count} chương`}
                {row.new_chapters ? ` (+${row.new_chapters} mới)` : ''}
                {row.views === null ? '' : ` · ${row.views.toLocaleString('vi-VN')} xem`}
                {row.updated_text ? ` · ${row.updated_text}` : ''}
                {row.local_only ? ' · Chỉ trên máy' : ''}
              </small>
              {#if row.notes || row.extra_links.length}
                <small class="wiki-meta-note">
                  {row.notes ? `Ghi chú: ${row.notes}` : ''}
                  {row.notes && row.extra_links.length ? ' · ' : ''}
                  {row.extra_links.length ? `${row.extra_links.length} link nguồn` : ''}
                </small>
              {/if}
            </div>
            <div class="wiki-row-actions">
              <button
                id={`wiki-detail-btn-${row.id}`}
                class="button subtle"
                type="button"
                disabled={busy !== null}
                onclick={() => openDetail(row)}
              >
                Chi tiết
              </button>
              {#if row.url && onUploadBook}
                <button
                  id={`wiki-upload-btn-${row.id}`}
                  class="button subtle"
                  type="button"
                  disabled={busy !== null}
                  onclick={() => triggerUpload(row)}
                >
                  Đăng chương
                </button>
              {/if}
              {#if row.url}
                <button
                  class="button subtle"
                  type="button"
                  disabled={busy !== null}
                  onclick={() => void openInBrowser(row.url ?? '', row.title)}
                >
                  Mở
                </button>
              {/if}
            </div>
          </div>
        {:else}
          <div class="empty">
            <h3>{scope === 'local' ? 'Không có truyện dư trên máy' : 'Không có truyện phù hợp'}</h3>
          </div>
        {/each}
      </div>
      <footer class="proof-footer">
        {#if pages > 1}
          <div class="proof-actions">
            <button class="button" type="button" disabled={page === 0} onclick={() => (page -= 1)}>
              Trước
            </button>
            <span>{page + 1} / {pages}</span>
            <button
              class="button"
              type="button"
              disabled={page + 1 >= pages}
              onclick={() => (page += 1)}
            >
              Sau
            </button>
          </div>
        {:else}
          <span>{matches.length} truyện</span>
        {/if}
        {#if local.length}
          <button
            class="button"
            type="button"
            disabled={busy !== null || !removal.length}
            onclick={() => confirm.showModal()}
          >
            Xóa khỏi máy{removal.length ? ` (${removal.length})` : ''}
          </button>
        {/if}
      </footer>
    {:else if busy === 'load' || busy === 'sync'}
      <div class="proof-body empty"><Skeleton count={7} /></div>
    {:else}
      <div class="proof-body empty"><h3>Mở danh sách đã lưu hoặc đồng bộ tác phẩm</h3></div>
    {/if}
  </section>
</div>

<dialog bind:this={confirm} aria-labelledby="wiki-remove-title">
  <h2 id="wiki-remove-title">Xóa {removal.length} truyện khỏi danh sách trên máy?</h2>
  <p>Thao tác áp dụng cho cache Wikidich của Novel Studio.</p>
  <ul class="wiki-remove-list">
    {#each removal as row (row.id)}
      <li>{row.title} <small>({row.id})</small></li>
    {/each}
  </ul>
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => confirm.close()}>Hủy</button>
    <button class="button primary" type="button" onclick={remove}>Xác nhận xóa</button>
  </div>
</dialog>

<dialog bind:this={detailDialog} class="wiki-detail" aria-labelledby="wiki-detail-title">
  {#if detailRow}
    <header class="wiki-detail-heading">
      <h2 id="wiki-detail-title">{detailRow.title}</h2>
      <button class="button" type="button" disabled={busy !== null} onclick={() => detailDialog.close()}>Đóng</button>
    </header>
    <p class="field-help">
      ID {detailRow.id}
      {detailRow.author ? ` · Tác giả: ${detailRow.author}` : ''}
      {detailRow.status ? ` · ${detailRow.status}` : ''}
      {detailRow.chapter_count === null ? '' : ` · ${detailRow.chapter_count} chương`}
      {detailRow.new_chapters ? ` (+${detailRow.new_chapters} mới)` : ''}
    </p>
    {#if detailRow.tags.length}
      <p class="field-help">Thể loại/Nhãn: {detailRow.tags.join(', ')}</p>
    {/if}
    <div class="wiki-detail-form">
      <label for="wiki-detail-notes">Ghi chú truyện</label>
      <textarea
        id="wiki-detail-notes"
        rows="3"
        bind:value={draftNotes}
        disabled={busy !== null}
        placeholder="Ghi chú tiến độ dịch, tình trạng nguồn…"
      ></textarea>
      <label for="wiki-detail-links">Link nguồn bổ sung (mỗi dòng 1 link)</label>
      <textarea
        id="wiki-detail-links"
        rows="3"
        bind:value={draftLinks}
        disabled={busy !== null}
        placeholder="https://…"
      ></textarea>
    </div>
    <div class="dialog-actions">
      {#if detailRow.url}
        <button
          id="wiki-detail-refresh-btn"
          class="button"
          type="button"
          disabled={busy !== null}
          onclick={() => void refreshDetail()}
        >
          {busy === 'detail' ? 'Đang tải…' : 'Tải chi tiết mới'}
        </button>
        <button
          class="button"
          type="button"
          disabled={busy !== null}
          onclick={() => void openInBrowser(detailRow.url ?? '', detailRow.title)}
        >
          Mở trình duyệt
        </button>
      {/if}
      {#if detailRow.url && onUploadBook}
        <button
          id="wiki-detail-upload-btn"
          class="button"
          type="button"
          disabled={busy !== null}
          onclick={() => triggerUpload(detailRow)}
        >
          Đăng chương
        </button>
      {/if}
      <button
        id="wiki-detail-save-btn"
        class="button primary"
        type="button"
        disabled={busy !== null}
        onclick={() => void saveDetailMeta()}
      >
        {busy === 'save' ? 'Đang lưu…' : 'Lưu ghi chú và liên kết'}
      </button>
    </div>
  {/if}
</dialog>

<style>
  .wiki-heading { display: flex; justify-content: space-between; gap: 10px; align-items: center; margin-block-end: 14px; }
  .wiki-heading h1 { margin: 0; }
  .wiki-heading .button { flex: none; min-height: 42px; }
  .wiki-workspace { grid-template-columns: minmax(190px, 250px) minmax(0, 1fr); align-items: start; }
  .wiki-detail-heading { display: flex; align-items: start; justify-content: space-between; gap: 14px; }
  .wiki-detail-heading h2 { margin-block: 2px 5px; overflow-wrap: anywhere; }
  .wiki-detail-heading button { flex: none; }
  .wiki-detail { max-height: calc(100dvh - 24px); width: min(640px, calc(100vw - 24px)); }
  .wiki-filter-options { width: 100%; margin: 0; padding: 0; border: 0; }
  .wiki-selects { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; padding-block-start: 5px; }
  .wiki-selects select { width: 100%; }
  @media (max-width: 800px) {
    .wiki-workspace { grid-template-columns: minmax(0, 1fr); }
    .wiki-controls { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .wiki-source .button, .wiki-row .button { min-height: 42px; }
  }
  @media (max-width: 520px) {
    .wiki-account-shortcut { display: none; }
    .wiki-selects { grid-template-columns: minmax(0, 1fr); }
    .wiki-row { flex-wrap: wrap; align-items: start; }
    .wiki-row-actions { flex-basis: 100%; }
    .wiki-detail { width: 100%; max-width: 100%; height: 100dvh; max-height: 100dvh; margin: 0; border: 0; border-radius: 0; }
    .wiki-detail-heading { position: sticky; top: 0; background: var(--sheet-elevated); }
  }

  .wiki-controls { display: grid; gap: 8px; margin-top: 12px; }
  .wiki-import { margin-top: 10px; width: 100%; }
  details { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--line); }
  summary { cursor: pointer; color: var(--accent); padding-block: 6px; }
  .wiki-filters, .wiki-row { display: flex; gap: 10px; align-items: center; padding: 10px var(--space-panel); border-bottom: 1px solid var(--line); }
  .wiki-filters { flex-wrap: wrap; }
  .wiki-filters label { margin: 0; flex: 1 1 180px; }
  .wiki-filters select { padding: 6px 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--surface); color: inherit; font: inherit; }
  .wiki-book { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .wiki-book small { display: block; margin-top: 3px; color: var(--muted); }
  .wiki-meta-note { color: var(--accent); }
  .wiki-row-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  .wiki-list { min-height: 180px; }
  .wiki-remove-list { max-height: 30vh; overflow: auto; overflow-wrap: anywhere; }
  .wiki-detail-form { display: grid; gap: 8px; margin-top: 10px; }
  .wiki-detail-form textarea { width: 100%; padding: 8px; border: 1px solid var(--line); border-radius: 6px; background: transparent; color: inherit; font: inherit; box-sizing: border-box; }
  .visually-hidden { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
</style>
