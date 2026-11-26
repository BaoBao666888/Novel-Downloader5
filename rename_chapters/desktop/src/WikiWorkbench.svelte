<script lang="ts">
  import { onMount } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import StudioIcon from './StudioIcon.svelte';
  import Skeleton from './Skeleton.svelte';
  import { observeToast } from './toast-effect.svelte';
  import {
    cancelWikiSync,
    discardWikiDetailBatch,
    getUploadRuntimeStatus,
    importWikiWorks,
    loadWikiWorks,
    refreshWikiBookDetail,
    removeLocalWikiWorks,
    runWikiDetailBatch,
    sharedBrowserOpen,
    syncWikiWorks,
    updateWikiBookMeta,
    type WikiDetailProgress,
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
  let busy = $state<'load' | 'import' | 'sync' | 'remove' | 'open' | 'detail' | 'detail-batch' | 'discard-batch' | 'save' | null>(null);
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
  let batchDialog: HTMLDialogElement;
  let discardDialog: HTMLDialogElement;
  let detailScope = $state<'filtered' | 'all'>('all');
  let missingSummaryOnly = $state(true);
  let runningProgress = $state<WikiDetailProgress | null>(null);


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
        row.summary.toLocaleLowerCase().includes(search) ||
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

  const batchTargets = $derived((detailScope === 'filtered' ? matches : active?.rows ?? [])
    .filter(row => row.url && (!missingSummaryOnly || !row.summary)));
  const progress = $derived(busy === 'detail-batch'
    ? runningProgress ?? active?.detail_batch
    : active?.detail_batch);

  onMount(() => {
    const subscription = listen<WikiDetailProgress>('wiki-detail-batch', ({ payload }) => {
      if (busy === 'detail-batch' && payload.account === account.trim()) runningProgress = payload;
    }).catch(() => undefined);
    return () => { void subscription.then(unlisten => unlisten?.()); };
  });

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

  function openBatch() {
    detailScope = matches.length < (active?.rows.length ?? 0) ? 'filtered' : 'all';
    missingSummaryOnly = true;
    batchDialog.showModal();
  }

  function refreshBatch(ids?: string[]) {
    if (ids && !ids.length) return;
    const who = account.trim();
    batchDialog?.close();
    runningProgress = ids
      ? { account: who, total: ids.length, remaining: ids.length, failed: 0, current_title: null }
      : null;
    return run('detail-batch', async () => {
      try {
        view = await runWikiDetailBatch(who, ids);
      } catch (cause) {
        // A checkpoint can exist even if a session or network error stopped the command.
        view = await loadWikiWorks(who).catch(() => view);
        throw cause;
      } finally {
        runningProgress = null;
      }
      const pending = view?.detail_batch;
      if (!pending) notice = 'Đã tải xong chi tiết tác phẩm.';
    });
  }

  function discardBatch() {
    discardDialog.close();
    return run('discard-batch', async () => {
      view = await discardWikiDetailBatch(account.trim());
      notice = 'Đã bỏ các tác phẩm đang chờ tải chi tiết.';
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

  <section class="proof" aria-label="Danh sách tác phẩm" aria-busy={busy !== null && busy !== 'detail-batch'}>
    <header class="proof-head">
      <h2>Danh sách tác phẩm</h2>
      {#if active}
        <div class="wiki-head-actions">
          <span class="field-help">
            {active.rows.length} trên máy{active.server_count === null ? '' : ` · ${active.server_count} trên Wikidich`}
          </span>
          {#if !progress && active.rows.some(row => row.url)}
            <button class="button icon-label" type="button" disabled={busy !== null} onclick={openBatch}>
              <StudioIcon name="download" size={17} /> Tải chi tiết
            </button>
          {/if}
        </div>
      {/if}
    </header>
    {#if active}
      {#if progress}
        <section class="wiki-progress" aria-label="Lượt tải chi tiết">
          <div class="wiki-progress-copy">
            <strong>{busy === 'detail-batch' ? 'Đang tải chi tiết' : 'Còn lượt tải chi tiết'}</strong>
            <span class="num">{progress.total - progress.remaining} / {progress.total} tác phẩm</span>
            <progress aria-label="Chi tiết đã tải" value={progress.total - progress.remaining} max={progress.total}></progress>
            {#if progress.current_title}
              <small title={progress.current_title}>{progress.current_title}</small>
            {:else if progress.failed}
              <small>{progress.failed} tác phẩm cần thử lại</small>
            {/if}
          </div>
          <div class="wiki-progress-actions">
            {#if busy === 'detail-batch'}
              <button class="button icon-label" type="button" disabled={stopping} onclick={cancel}>
                <StudioIcon name="pause" size={17} /> {stopping ? 'Đang tạm dừng…' : 'Tạm dừng'}
              </button>
            {:else}
              <button class="button primary icon-label" type="button" disabled={busy !== null} onclick={() => refreshBatch()}>
                <StudioIcon name="play" size={17} /> Tiếp tục
              </button>
              <button class="studio-icon-btn" type="button" title="Bỏ lượt tải chi tiết" aria-label="Bỏ lượt tải chi tiết"
                disabled={busy !== null} onclick={() => discardDialog.showModal()}>
                <StudioIcon name="close" size={18} />
              </button>
            {/if}
          </div>
        </section>
      {/if}
      <div class="wiki-filters">
        <label>
          <span class="visually-hidden">Tìm truyện</span>
          <input
            id="wiki-search-input"
            type="search"
            placeholder="Tìm tên, tác giả, văn án…"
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

<dialog bind:this={batchDialog} class="wiki-batch-dialog" aria-labelledby="wiki-batch-title">
  <h2 id="wiki-batch-title">Tải chi tiết tác phẩm</h2>
  <form onsubmit={(event) => {
    event.preventDefault();
    void refreshBatch(batchTargets.map(row => row.id));
  }}>
    <label for="wiki-batch-scope">Phạm vi</label>
    <select id="wiki-batch-scope" bind:value={detailScope}>
      <option value="all">Toàn bộ danh sách</option>
      <option value="filtered">Kết quả đang lọc</option>
    </select>
    <label class="wiki-batch-missing">
      <input type="checkbox" class="preference-switch" role="switch" bind:checked={missingSummaryOnly} />
      Chỉ tác phẩm chưa có văn án
    </label>
    <p aria-live="polite">{batchTargets.length} tác phẩm sẽ được tải.</p>
    <footer class="dialog-actions">
      <button class="button" type="button" onclick={() => batchDialog.close()}>Hủy</button>
      <button class="button primary icon-label" type="submit" disabled={!batchTargets.length || busy !== null}>
        <StudioIcon name="download" size={17} /> Bắt đầu tải
      </button>
    </footer>
  </form>
</dialog>

<dialog bind:this={discardDialog} aria-labelledby="wiki-discard-title">
  <h2 id="wiki-discard-title">Bỏ lượt tải chi tiết?</h2>
  <p>Các tác phẩm đã tải vẫn có trong danh sách.</p>
  <footer class="dialog-actions">
    <button class="button" type="button" onclick={() => discardDialog.close()}>Quay lại</button>
    <button class="button primary" type="button" onclick={discardBatch}>Bỏ lượt tải</button>
  </footer>
</dialog>

<dialog bind:this={detailDialog} class="wiki-detail" aria-labelledby="wiki-detail-title">
  {#if detailRow}
    <header class="wiki-detail-heading">
      <h2 id="wiki-detail-title">{detailRow.title}</h2>
      <button class="studio-icon-btn" type="button" aria-label="Đóng chi tiết" title="Đóng chi tiết" disabled={busy !== null}
        onclick={() => detailDialog.close()}><StudioIcon name="close" size={18} /></button>
    </header>
    <div class="wiki-book-profile">
      {#if detailRow.cover_url}
        <img class="wiki-detail-cover" src={detailRow.cover_url} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
      {/if}
      <div>
        <dl class="wiki-book-facts">
          {#if detailRow.author}<div><dt>Tác giả</dt><dd>{detailRow.author}</dd></div>{/if}
          {#if detailRow.status}<div><dt>Trạng thái</dt><dd>{detailRow.status}</dd></div>{/if}
          {#if detailRow.chapter_count !== null}
            <div><dt>Số chương</dt><dd>{detailRow.chapter_count}{detailRow.new_chapters ? ` (+${detailRow.new_chapters} mới)` : ''}</dd></div>
          {/if}
          {#if detailRow.updated_text}<div><dt>Cập nhật</dt><dd>{detailRow.updated_text}</dd></div>{/if}
          {#if detailRow.views !== null}<div><dt>Lượt xem</dt><dd>{detailRow.views.toLocaleString('vi-VN')}</dd></div>{/if}
          {#if detailRow.rating !== null}<div><dt>Đánh giá</dt><dd>{detailRow.rating.toLocaleString('vi-VN')}</dd></div>{/if}
        </dl>
        {#if detailRow.tags.length}
          <div class="wiki-book-tags" aria-label="Thể loại">
            {#each detailRow.tags as tag}<span>{tag}</span>{/each}
          </div>
        {/if}
      </div>
    </div>
    <section class="wiki-summary" aria-labelledby="wiki-summary-title">
      <h3 id="wiki-summary-title">Văn án</h3>
      {#if detailRow.summary}<p>{detailRow.summary}</p>
      {:else}<p class="field-help">Chưa có văn án trên máy.</p>{/if}
    </section>
    {#if detailRow.volumes.length}
      <details class="wiki-volumes">
        <summary>Danh sách quyển · {detailRow.volumes.length}</summary>
        <ol>{#each detailRow.volumes as volume}<li>{volume}</li>{/each}</ol>
      </details>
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
    <footer class="dialog-actions wiki-detail-actions">
      {#if detailRow.url}
        <button id="wiki-detail-refresh-btn" class="button icon-label" type="button"
          disabled={busy !== null} onclick={refreshDetail}>
          <StudioIcon name="refresh" size={17} /> {busy === 'detail' ? 'Đang tải…' : 'Làm mới'}
        </button>
        <button class="button icon-label" type="button" disabled={busy !== null}
          onclick={() => void openInBrowser(detailRow.url ?? '', detailRow.title)}>
          <StudioIcon name="external" size={16} /> Mở trang
        </button>
      {/if}
      {#if detailRow.url && onUploadBook}
        <button id="wiki-detail-upload-btn" class="button icon-label" type="button" disabled={busy !== null}
          onclick={() => triggerUpload(detailRow)}>
          <StudioIcon name="plus" size={16} /> Đăng chương
        </button>
      {/if}
      <button id="wiki-detail-save-btn" class="button primary icon-label" type="button"
        disabled={busy !== null} onclick={saveDetailMeta}>
        <StudioIcon name="save" size={16} /> {busy === 'save' ? 'Đang lưu…' : 'Lưu ghi chú và liên kết'}
      </button>
    </footer>
  {/if}
</dialog>

<style>
  .wiki-heading { display: flex; justify-content: space-between; gap: 10px; align-items: center; margin-block-end: 14px; }
  .wiki-heading h1 { margin: 0; }
  .wiki-heading .button { flex: none; min-height: 42px; }
  .wiki-workspace { grid-template-columns: minmax(190px, 250px) minmax(0, 1fr); align-items: start; }
  .wiki-head-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: flex-end; }
  .wiki-head-actions .field-help { margin: 0; }
  .wiki-head-actions button, .wiki-progress-actions button, .wiki-batch-dialog footer button { min-height: 42px; }
  .wiki-progress { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin: 0 var(--space-panel) 10px; padding: 12px; background: var(--inset); border: 1px solid var(--line); border-radius: var(--radius-sm); }
  .wiki-progress-copy { flex: 1 1 160px; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 10px; align-items: baseline; }
  .wiki-progress-copy span, .wiki-progress-copy small { color: var(--muted); font-size: .85rem; }
  .wiki-progress-copy progress { grid-column: 1 / -1; width: 100%; height: 7px; accent-color: var(--accent); }
  .wiki-progress-copy small { grid-column: 1 / -1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .wiki-progress-actions { margin-inline-start: auto; display: flex; gap: 4px; align-items: center; }
  .wiki-batch-dialog form { display: grid; gap: 6px; }
  .wiki-batch-missing { display: flex; align-items: center; gap: 8px; margin-top: 10px; min-height: 38px; }
  .wiki-book-profile { display: flex; gap: 14px; margin-block: 12px; }
  .wiki-book-profile > div { min-width: 0; flex: 1; }
  .wiki-detail-cover { display: block; width: clamp(68px, 22%, 130px); aspect-ratio: 2 / 3; object-fit: cover; border-radius: var(--radius-sm); background: var(--inset); align-self: start; }
  .wiki-book-facts { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(108px,100%),1fr)); gap: 8px 14px; margin: 0; }
  .wiki-book-facts dt { color: var(--muted); font-size: .82rem; margin-bottom: 2px; }
  .wiki-book-facts dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
  .wiki-book-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 9px; }
  .wiki-book-tags span { color: var(--accent); background: var(--accent-soft); padding: 3px 8px; border-radius: 12px; }
  .wiki-summary { border-block: 1px solid var(--line); padding-block: 10px; }
  .wiki-summary h3 { margin: 0 0 5px; }
  .wiki-summary p { white-space: pre-wrap; color: var(--ink); line-height: 1.55; margin: 0; max-block-size: 15em; overflow: auto; }
  .wiki-summary p.field-help { color: var(--muted); }
  .wiki-volumes { margin-top: 8px; padding-top: 0; border-top: 0; }
  .wiki-volumes ol { margin: 0; max-block-size: 12em; overflow: auto; padding-inline-start: 2em; }
  .wiki-volumes li { display: list-item; padding: 3px 0; border: 0; }
  .wiki-detail-heading { display: flex; align-items: start; justify-content: space-between; gap: 14px; }
  .wiki-detail-heading h2 { margin-block: 2px 5px; overflow-wrap: anywhere; }
  .wiki-detail-heading button { flex: none; }
  .wiki-detail-actions { flex-wrap: wrap; }
  .wiki-detail-actions button { min-height: 42px; }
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
    .wiki-head-actions { justify-content: flex-start; }
    .wiki-workspace .proof-head { align-items: start; gap: 6px; flex-direction: column; }
    .wiki-selects { grid-template-columns: minmax(0, 1fr); }
    .wiki-row { flex-wrap: wrap; align-items: start; }
    .wiki-row-actions { flex-basis: 100%; }
    .wiki-detail { width: 100%; max-width: 100%; height: 100dvh; max-height: 100dvh; margin: 0; border: 0; border-radius: 0; }
    .wiki-detail-heading { position: sticky; top: 0; background: var(--sheet-elevated); }
    .wiki-detail-actions { justify-content: flex-start; }
    #wiki-detail-save-btn { flex-basis: 100%; }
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
