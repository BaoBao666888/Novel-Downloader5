<script lang="ts">
  import BackButton from './BackButton.svelte';
  import Skeleton from './Skeleton.svelte';
  import { observeToast } from './toast-effect.svelte';
  import { onMount } from 'svelte';
  import { getLibraryStats, readerStorageInventory, deleteReaderStorage, type LibraryStats, type StorageInventory, type StorageItem } from './studio';

  let { onBack }: { onBack: () => void } = $props();
  const categories = [
    { id: 'all', label: 'Tất cả' },
    { id: 'books', label: 'Truyện' },
    { id: 'cache', label: 'Bộ nhớ tạm' },
    { id: 'images', label: 'Ảnh' },
    { id: 'extensions', label: 'Nguồn vBook' },
    { id: 'other', label: 'Dữ liệu khác' },
  ] as const;
  let inventory = $state<StorageInventory | null>(null);
  let totals = $state<LibraryStats | null>(null);
  let filter = $state<string>('all');
  let search = $state('');
  let selected = $state(new Map<string, StorageItem>());
  let busy = $state(false);
  let error = $state('');
  let notice = $state('');
  let confirmation = $state<HTMLDialogElement>();
  const visible = $derived((inventory?.rows ?? []).filter(row =>
    (filter === 'all' || filter === row.category) &&
    `${row.name} ${row.detail}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  ));
  let page = $state(0);
  const pageSize = 100;
  const pages = $derived(Math.max(1, Math.ceil(visible.length / pageSize)));
  const currentPage = $derived(Math.min(page, pages - 1));
  const rows = $derived(visible.slice(currentPage * pageSize, (currentPage + 1) * pageSize));
  const selectable = $derived(rows.flatMap(row => row.selection ? [row.selection] : []));
  const allSelected = $derived(selectable.length > 0 && selectable.every(item => selected.has(key(item))));

  onMount(() => { void load(); });

  function key(item: StorageItem) { return JSON.stringify(item); }

  function bytes(count: number) {
    for (const [unit, factor] of [['GB', 1024 ** 3], ['MB', 1024 ** 2], ['KB', 1024]] as const) {
      if (count >= factor) return `${(count / factor).toLocaleString('vi', { maximumFractionDigits: 1 })} ${unit}`;
    }
    return `${count.toLocaleString('vi')} B`;
  }

  function toggle(item: StorageItem, checked: boolean) {
    const draft = new Map(selected);
    if (checked) draft.set(key(item), item);
    else draft.delete(key(item));
    selected = draft;
  }

  function selectVisible() {
    const draft = new Map(selected);
    for (const item of selectable) {
      if (allSelected) draft.delete(key(item));
      else draft.set(key(item), item);
    }
    selected = draft;
  }

  async function load(measure = false) {
    busy = true;
    error = '';
    try {
      totals = await getLibraryStats(measure);
      inventory = await readerStorageInventory();
      const present = new Set(inventory.rows.flatMap(row => row.selection ? [key(row.selection)] : []));
      selected = new Map([...selected].filter(([id]) => present.has(id)));
    } catch (cause) {
      error = String(cause);
    } finally { busy = false; }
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
      notice = `Đã xử lý ${result.deleted} mục đã chọn.`;
      error = result.errors.join('\n');
      totals = await getLibraryStats(false);
    } catch (cause) {
      error = String(cause);
    } finally { busy = false; }
  }
  observeToast("success", () => notice);
  observeToast("error", () => error);
</script>

<section class="storage-workbench" aria-labelledby="reader-storage-title">
  <header>
    <BackButton onclick={onBack} />
    <h1 id="reader-storage-title">Dung lượng Reader</h1>
    {#if inventory}<p class="total">Dữ liệu trên đĩa <strong>{bytes(inventory.total_bytes)}</strong></p>{/if}
      {#if inventory?.folders.length}
      <details class="library-metrics">
        <summary>Dung lượng theo thư mục</summary>
        <dl>
          {#each inventory.folders as folder (folder.name)}
            <div><dt>{folder.name}</dt><dd>{bytes(folder.bytes)}</dd></div>
          {/each}
        </dl>
      </details>
    {/if}
  {#if totals}
      <p class="summary">{totals.book_count.toLocaleString('vi')} truyện · {totals.total_chapters.toLocaleString('vi')} chương · {totals.total_words.toLocaleString('vi')} từ đã đo</p>
      <details class="library-metrics">
        <summary>Chỉ số thư viện</summary>
        <dl>
          <div><dt>Định dạng</dt><dd>{totals.txt_count} TXT · {totals.zip_count} ZIP · {totals.epub_count} EPUB</dd></div>
          <div><dt>Đã đo</dt><dd>{totals.measured_books}/{totals.book_count} truyện · {totals.total_chars.toLocaleString('vi')} ký tự</dd></div>
          <div><dt>Dung lượng nguồn đã đo</dt><dd>{bytes(totals.total_source_bytes)}</dd></div>
          <div><dt>Ước tính khi nén</dt><dd>{bytes(totals.total_compressed_bytes)} · tiết kiệm {totals.compression_ratio_percent}%</dd></div>
        </dl>
      </details>
    {/if}
  </header>

  <div class="storage-controls">
    <nav aria-label="Nhóm dữ liệu">
      {#each categories as category (category.id)}
        <button class="button" type="button" aria-pressed={filter === category.id} onclick={() => { filter = category.id; page = 0; }}>{category.label}</button>
      {/each}
    </nav>
    <div class="storage-actions">
      <input type="search" aria-label="Tìm dữ liệu" placeholder="Tìm theo tên…" bind:value={search} oninput={() => page = 0} />
      <button class="button" type="button" onclick={() => load()} disabled={busy}>Làm mới</button>
      <button class="button" type="button" onclick={() => load(true)} disabled={busy}>Đo lại thư viện</button>
      <button class="button" type="button" onclick={() => confirmation?.showModal()} disabled={busy || !selected.size}>Xóa mục đã chọn ({selected.size})</button>
    </div>
  </div>

  {#if busy}<Skeleton />{/if}

  <div class="storage-table">
    <table>
      <thead>
        <tr>
          <th scope="col"><input type="checkbox" aria-label="Chọn các mục đang hiện" checked={allSelected} disabled={busy || !selectable.length} onchange={selectVisible} /></th>
          <th scope="col">Tên</th>
          <th scope="col">Dung lượng</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as row}
          <tr>
            <td>
              {#if row.selection}
                <input type="checkbox" aria-label={`Chọn ${row.name}`} checked={selected.has(key(row.selection))}
                  disabled={busy} onchange={e => row.selection && toggle(row.selection, e.currentTarget.checked)} />
              {/if}
            </td>
            <td>
              <strong>{row.name}</strong>
              {#if row.detail}<small>{row.detail}</small>{/if}
            </td>
            <td class="size">{bytes(row.bytes)}</td>
          </tr>
        {:else}
          <tr><td colspan="3">Chưa có mục nào trong nhóm này.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if pages > 1}
    <nav class="storage-actions" aria-label="Trang dung lượng">
      <button class="button" type="button" disabled={currentPage === 0} onclick={() => page = currentPage - 1}>Trước</button>
      <span>{currentPage + 1}/{pages} · {visible.length.toLocaleString('vi')} mục</span>
      <button class="button" type="button" disabled={currentPage + 1 === pages} onclick={() => page = currentPage + 1}>Sau</button>
    </nav>
  {/if}
</section>

<dialog bind:this={confirmation} aria-labelledby="storage-delete-title">
  <h2 id="storage-delete-title">Xóa {selected.size} mục đã chọn?</h2>
  <p>Truyện liên kết chỉ được gỡ khỏi thư viện. Tệp tải về, ảnh, bộ nhớ tạm và nguồn đã chọn sẽ bị xóa.</p>
  <div class="storage-actions">
    <button class="button" type="button" onclick={() => confirmation?.close()}>Giữ lại</button>
    <button class="button primary" type="button" onclick={remove}>Xóa {selected.size} mục</button>
  </div>
</dialog>

<style>
  .storage-workbench { display: grid; gap: 16px; }
  h1 { margin-block: 12px 4px; }
  .summary, .total { margin-block: 4px; }
  .summary, small { color: var(--muted); }
  .library-metrics summary { cursor: pointer; }
  .library-metrics dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 8px; }
  .library-metrics dd { margin: 4px 0 0; color: var(--muted); }
  .storage-controls { display: grid; gap: 8px; }
  nav, .storage-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  nav button[aria-pressed="true"] { border-color: var(--accent); }
  .storage-table { overflow-x: auto; }
  table { width: 100%; text-align: start; border-collapse: collapse; }
  th, td { padding: 8px; border-block-end: 1px solid var(--line); text-align: start; }
  td:first-child { width: 44px; }
  td input, th input { width: 18px; height: 18px; }
  td small { display: block; overflow-wrap: anywhere; margin-block-start: 4px; }
  .size { white-space: nowrap; font-variant-numeric: tabular-nums; }
  dialog { max-width: min(90vw, 32rem); }
</style>
