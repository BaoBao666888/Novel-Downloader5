<script lang="ts">
  import BookLanguageField from './BookLanguageField.svelte';
  import { readChapterRules, type ImportSplitDraft } from './split-preferences';
  import StudioIcon from './StudioIcon.svelte';
  import { importLibraryReview, inspectLibraryImport, pickLibraryImport, type LibraryItem } from './studio';

  type Draft = {
    path: string;
    filename: string;
    title: string;
    author: string;
    language: string;
    description: string;
    categories: string;
    shortcut: boolean;
    included: boolean;
    chapters?: number;
    issue?: string;
  };

  let { onSaved, onAdvanced }: {
    onSaved: (entries: LibraryItem[], count: number) => void;
    onAdvanced: (draft: ImportSplitDraft, finish: (replaced: boolean) => boolean, cancel: () => void) => void;
  } = $props();
  let dialog: HTMLDialogElement;
  let rows = $state<Draft[]>([]);
  let index = $state(0);
  let busy = $state(false);
  let picking = $state(false);
  let error = $state('');
  let inspection = 0;
  let metadataOpen = $state(false);
  const row = $derived(rows[index]);
  const included = $derived(rows.filter(item => item.included && !item.issue));

  function profile(item: Draft) {
    return { author: item.author, language: item.language, description: item.description,
      shortcut: item.shortcut, categories: item.categories.split(/[,\n]+/u) };
  }

  export function resume() {
    if (!dialog.open && rows.length) dialog.showModal();
  }

  function advanced() {
    if (!row || row.issue || busy || picking) return;
    const item = row;
    dialog.close();
    onAdvanced({ path: item.path, title: item.title, profile: profile(item) }, replaced => {
      if (!replaced) return false;
      rows = rows.filter(row => row.path !== item.path);
      index = Math.min(index, Math.max(0, rows.length - 1));
      return rows.length > 0;
    }, resume);
  }

  async function append(paths: string[]) {
    const request = ++inspection;
    const start = rows.length;
    const known = new Set(rows.map(item => item.path));
    for (const path of paths) {
      if (known.has(path)) continue;
      if (rows.length >= 500) { error = 'Mỗi lượt nhập tối đa 500 tệp.'; break; }
      known.add(path);
      const filename = path.split(/[\\/]/u).at(-1) ?? path;
      rows.push({
        path, filename, title: filename.replace(/\.[^.]+$/u, ''),
        author: '', language: '', description: '', categories: '', shortcut: false, included: true,
      });
    }
    if (start === rows.length) return;
    const selected = rows.slice(start);
    picking = true;
    try {
      const inspected = await inspectLibraryImport(selected.map(item => item.path), readChapterRules());
      if (request !== inspection) return;
      for (const [i, item] of selected.entries()) {
        const entry = inspected[i];
        if (!entry) continue;
        item.chapters = entry.chapters;
        item.issue = entry.error;
        const data = entry.metadata;
        item.title = data.title || item.title;
        item.author = data.author;
        item.description = data.description;
        item.language = data.language;
      }
    } catch (cause) {
      if (request === inspection) error = String(cause);
    } finally {
      if (request === inspection) picking = false;
    }
  }

  export function open(paths: string[]) {
    index = 0;
    rows = [];
    error = '';
    metadataOpen = false;
    void append(paths);
    if (rows.length) dialog.showModal();
  }

  async function addFiles() {
    picking = true;
    error = '';
    try { await append(await pickLibraryImport()); }
    catch (cause) { error = String(cause); }
    finally { picking = false; }
  }

  async function save() {
    if (busy || picking || !included.length) return;
    const invalid = rows.findIndex(item => item.included && !item.title.trim());
    if (invalid >= 0) {
      index = invalid;
      error = 'Nhập tên truyện để lưu.';
      return;
    }
    busy = true;
    error = '';
    try {
      const result = await importLibraryReview(included.map(item => ({
        path: item.path, title: item.title, edit_on_open: false, profile: profile(item),
      })), readChapterRules());
      dialog.close();
      onSaved(result.entries, result.ids.length);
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
            <input type="checkbox" bind:checked={item.included} disabled={busy || !!item.issue} aria-label={`Nhập ${item.filename}`} />
            <button type="button" aria-current={position === index ? 'true' : undefined} title={item.path}
              disabled={busy} onclick={() => { index = position; error = ''; }}>{item.filename}<small>{item.issue ? 'Không đọc được' : item.chapters === undefined ? 'Đang đọc…' : item.chapters + ' chương'}</small></button>
          </li>
        {/each}
      </ul>
    </section>
    {#if row}
      {#key row.path}
        <fieldset class="metadata" disabled={busy || picking}>
          {#if row.issue}<p class="import-error" role="status">{row.issue}</p>{/if}
          <label>Tên truyện <input maxlength="500" bind:value={row.title} /></label>
          <label>Tác giả <input maxlength="300" bind:value={row.author} /></label>
          <button class="button subtle metadata-toggle" type="button" aria-expanded={metadataOpen}
            onclick={() => { metadataOpen = !metadataOpen; }}><StudioIcon name="edit" size={16} /> Thông tin khác</button>
          {#if metadataOpen}
          <BookLanguageField bind:value={row.language} />
          {#if included.length > 1}
            <button class="button subtle" type="button" onclick={() => {
              const { language } = row;
              included.forEach(item => { item.language = language; });
            }}>Dùng ngôn ngữ này cho các tệp đã chọn</button>
          {/if}
          <label>Danh mục <input placeholder="Ngăn cách bằng dấu phẩy" bind:value={row.categories} /></label>
          <label>Mô tả <textarea rows="3" maxlength="40000" bind:value={row.description}></textarea></label>
          <label class="shortcut"><input type="checkbox" bind:checked={row.shortcut} /> Thêm lối tắt trên kệ</label>
          {/if}
        </fieldset>
      {/key}
    {/if}
  </div>
  {#if error}<p role="alert" class="import-error">{error}</p>{/if}
  <footer>
    <button class="button" type="button" disabled={busy || picking || !row || !!row.issue}
      onclick={advanced}><StudioIcon name="split" size={17} /> Chia chương nâng cao</button>
    <button class="button primary" type="button" disabled={busy || picking || !included.length}
      onclick={save}>{busy ? 'Đang nhập…' : picking ? 'Đang đọc thông tin…' : 'Thêm vào thư viện'}</button>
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
  li button small { display: block; color: var(--muted); margin-top: .15rem; }
  .metadata-toggle { justify-self: start; }
  .metadata label:not(.shortcut) { display: grid; gap: .3rem; }
  .metadata label:not(.shortcut) > * { width: 100%; }
  .import-error { margin: 0 1.25rem .75rem; color: var(--warning); }
  @media (max-width: 580px) {
    .import-body { grid-template-columns: minmax(0, 1fr); }
    ul { max-height: 8rem; }
  }
</style>
