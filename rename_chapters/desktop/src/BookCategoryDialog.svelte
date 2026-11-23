<script lang="ts">
  let dialog: HTMLDialogElement;
  let names = $state<string[]>([]);
  let title = $state('');
  let selected = $state<string[]>([]);
  let newName = $state('');
  let resolve: ((value: string[] | null) => void) | undefined;

  export function choose(bookTitle: string, categories: string[]) {
    if (dialog.open) return Promise.resolve(null);
    title = bookTitle;
    names = categories;
    selected = [];
    newName = '';
    dialog.showModal();
    return new Promise<string[] | null>(done => resolve = done);
  }

  function create() {
    const value = newName.trim();
    if (!value) return;
    const name = names.find(item => item.toLocaleLowerCase() === value.toLocaleLowerCase()) ?? value;
    if (!names.includes(name)) names = [...names, name];
    if (!selected.includes(name)) selected = [...selected, name];
    newName = '';
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    create();
    resolve?.(selected);
    resolve = undefined;
    dialog.close();
  }
</script>

<dialog bind:this={dialog} aria-labelledby="add-book-title" onclose={() => { resolve?.(null); resolve = undefined; }}>
  <h2 id="add-book-title">Thêm vào thư viện</h2>
  <p>{title}</p>
  <form onsubmit={save}>
    {#if names.length}
      <fieldset>
        <legend>Danh mục</legend>
        {#each names as name (name)}
          <label><input type="checkbox" bind:group={selected} value={name} /> {name}</label>
        {/each}
      </fieldset>
    {/if}
    <div class="new-category">
      <input bind:value={newName} maxlength="80" placeholder="Tên danh mục mới" aria-label="Tên danh mục mới" />
      <button type="button" class="button" disabled={!newName.trim()} onclick={create}>Tạo</button>
    </div>
    <div class="dialog-actions">
      <button type="button" class="button" onclick={() => dialog.close()}>Hủy</button>
      <button type="submit" class="button primary">Thêm truyện</button>
    </div>
  </form>
</dialog>

<style>
  p { margin-block-start: 0; overflow-wrap: anywhere; color: var(--muted); }
  form { display: grid; gap: 14px; }
  fieldset { display: flex; flex-wrap: wrap; gap: 8px 16px; max-height: 220px; overflow: auto; border: 1px solid var(--line); border-radius: var(--radius-sm); }
  label { display: inline-flex; align-items: center; gap: 7px; }
  .new-category { display: flex; gap: 8px; }
  .new-category input { flex: 1; min-width: 0; }
</style>
