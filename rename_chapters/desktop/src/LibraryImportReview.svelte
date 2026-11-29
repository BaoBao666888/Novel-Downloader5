<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import { importLibraryReview, pickLibraryImport, type LibraryItem } from './studio';

  type Draft = {
    path: string;
    filename: string;
    title: string;
    author: string;
    description: string;
    categories: string;
    shortcut: boolean;
    editOnOpen: boolean;
    included: boolean;
  };

  let { onSaved }: { onSaved: (entries: LibraryItem[], count: number, split?: LibraryItem) => void } = $props();
  let dialog: HTMLDialogElement;
  let rows = $state<Draft[]>([]);
  let index = $state(0);
  let busy = $state(false);
  let picking = $state(false);
  let error = $state('');
  const row = $derived(rows[index]);
  const included = $derived(rows.filter(item => item.included));

  function append(paths: string[]) {
    const known = new Set(rows.map(item => item.path));
    for (const path of paths) {
      if (known.has(path)) continue;
      known.add(path);
      const filename = path.split(/[\\/]/u).at(-1) ?? path;
      rows.push({
        path, filename, title: filename.replace(/\.[^.]+$/u, ''),
        author: '', description: '', categories: '', shortcut: false, included: true, editOnOpen: true,
      });
    }
  }

  export function open(paths: string[]) {
    index = 0;
    rows = [];
    error = '';
    append(paths);
    if (rows.length) dialog.showModal();
  }

  async function addFiles() {
    picking = true;
    error = '';
    try { append(await pickLibraryImport()); }
    catch (cause) { error = String(cause); }
    finally { picking = false; }
  }

  async function save(split: boolean) {
    if (busy || !included.length || (split && !row?.included)) return;
    const invalid = rows.findIndex(item => item.included && !item.title.trim());
    if (invalid >= 0) {
      index = invalid;
      error = 'Nhập tên truyện để lưu.';
      return;
    }
    busy = true;
    error = '';
    const active = included.indexOf(row);
    try {
      const result = await importLibraryReview(included.map(item => ({
        path: item.path,
        title: item.title,
        edit_on_open: item.editOnOpen,
        profile: {
          author: item.author, description: item.description, shortcut: item.shortcut,
          categories: item.categories.split(/[,\n]+/u),
        },
      })));
      const edited = split ? result.entries.find(book => book.id === result.ids[active]) : undefined;
      dialog.close();
      onSaved(result.entries, result.ids.length, edited);
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
    }
  }
</script>

<dialog class="import-review" bind:this={dialog} aria-labelledby="import-heading"
  oncancel={(event) => { if (busy || picking) event.preventDefault(); }}>
  <header>
    <div>
      <h2 id="import-heading">Nhập sách</h2>
      <p>{included.length} / {rows.length} tệp được chọn</p>
    </div>
    <button type="button" class="button subtle" aria-label="Đóng" title="Đóng"
      disabled={busy || picking} onclick={() => dialog.close()}><StudioIcon name="close" size={18} /></button>
  </header>
  <div class="import-body">
    <section aria-label="Tệp đã chọn">
      <div class="files-actions">
        <label><input type="checkbox" checked={rows.length > 0 && included.length === rows.length} disabled={busy}
          onchange={(event) => rows.forEach(item => { item.included = event.currentTarget.checked; })} /> Chọn tất cả</label>
        <button type="button" class="button subtle" onclick={addFiles} disabled={busy || picking}>Thêm tệp</button>
      </div>
      <ul>
        {#each rows as item, position (item.path)}
          <li class:current={position === index}>
            <input type="checkbox" bind:checked={item.included} disabled={busy} aria-label={`Nhập ${item.filename}`} />
            <button type="button" aria-current={position === index ? 'true' : undefined} title={item.path}
              disabled={busy} onclick={() => { index = position; error = ''; }}>{item.filename}</button>
          </li>
        {/each}
      </ul>
    </section>
    {#if row}
      {#key row.path}
        <fieldset class="metadata" disabled={busy}>
          <legend>Thông tin sách</legend>
          <label>Tên truyện <input maxlength="500" bind:value={row.title} /></label>
          <label>Tác giả <input maxlength="300" bind:value={row.author} /></label>
          <label>Danh mục <input placeholder="Ngăn cách bằng dấu phẩy" bind:value={row.categories} /></label>
          <label>Mô tả <textarea rows="3" maxlength="40000" bind:value={row.description}></textarea></label>
          <label class="shortcut"><input type="checkbox" bind:checked={row.editOnOpen} /> Mở chia chương trước khi đọc</label>
          <label class="shortcut"><input type="checkbox" bind:checked={row.shortcut} /> Thêm lối tắt trên kệ</label>
        </fieldset>
      {/key}
    {/if}
  </div>
  {#if error}<p role="alert" class="import-error">{error}</p>{/if}
  <footer>
    <button class="button" type="button" disabled={busy || picking || !row?.included}
      onclick={() => save(true)}><StudioIcon name="split" size={17} /> Lưu và chia chương</button>
    <button class="button primary" type="button" disabled={busy || picking || !included.length}
      onclick={() => save(false)}>{busy ? 'Đang nhập…' : 'Thêm vào thư viện'}</button>
  </footer>
</dialog>

<style>
  .import-review { width: min(48rem, calc(100% - 1.25rem)); padding: 0; max-height: calc(100dvh - 1.25rem); }
  header, footer { display: flex; align-items: center; justify-content: space-between; gap: .65rem; padding: 1rem 1.25rem; }
  header { border-bottom: 1px solid var(--line); }
  header h2 { margin: 0; }
  header p { color: var(--muted); margin: .25rem 0 0; }
  footer { border-top: 1px solid var(--line); justify-content: flex-end; flex-wrap: wrap; }
  .import-body { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.15fr); gap: 1rem; padding: 1rem 1.25rem; }
  .files-actions { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .3rem; }
  .files-actions label, .shortcut { display: flex; align-items: center; gap: .5rem; }
  ul { padding: 0; margin: .5rem 0 0; max-height: 20rem; overflow: auto; list-style: none; }
  li { display: flex; align-items: center; gap: .5rem; border-radius: .4rem; padding: .15rem .45rem; }
  li.current { background: var(--inset); box-shadow: inset 2px 0 var(--accent); }
  li button { width: 100%; min-width: 0; padding: .55rem 0; border: 0; color: inherit; background: transparent; text-align: start; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
  .metadata { display: grid; gap: .65rem; min-width: 0; padding: 0; border: 0; margin: 0; }
  .metadata legend { margin-bottom: .5rem; font-weight: 650; }
  .metadata label:not(.shortcut) { display: grid; gap: .3rem; }
  .metadata label:not(.shortcut) > * { width: 100%; }
  .import-error { margin: 0 1.25rem .75rem; color: var(--warning); }
  @media (max-width: 580px) {
    .import-body { grid-template-columns: minmax(0, 1fr); }
    ul { max-height: 8rem; }
  }
</style>
