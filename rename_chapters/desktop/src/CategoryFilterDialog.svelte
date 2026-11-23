<script lang="ts" module>
  export type CategoryFilter = { include: string[]; exclude: string[]; all: boolean };
</script>

<script lang="ts">
  let { names, value, onApply }: { names: string[]; value: CategoryFilter; onApply: (value: CategoryFilter) => void } = $props();
  let dialog: HTMLDialogElement;
  let draft = $state<CategoryFilter>({ include: [], exclude: [], all: false });
  const active = $derived(value.include.length + value.exclude.length);

  function open() {
    draft = { include: [...value.include], exclude: [...value.exclude], all: value.all };
    dialog.showModal();
  }

  function select(name: string, mode: string) {
    draft.include = draft.include.filter(item => item !== name);
    draft.exclude = draft.exclude.filter(item => item !== name);
    if (mode === 'include') draft.include.push(name);
    if (mode === 'exclude') draft.exclude.push(name);
  }
</script>

<button class="button" type="button" aria-haspopup="dialog" onclick={open}>Danh mục{active ? ` · ${active}` : ''}</button>

<dialog bind:this={dialog} aria-labelledby="category-filter-title">
  <h2 id="category-filter-title">Lọc theo danh mục</h2>
  <div class="categories">
    {#each names as name (name)}
      <label>
        <span>{name}</span>
        <select value={draft.include.includes(name) ? 'include' : draft.exclude.includes(name) ? 'exclude' : ''} onchange={event => select(name, event.currentTarget.value)}>
          <option value="">Tất cả</option>
          <option value="include">Hiện</option>
          <option value="exclude">Ẩn</option>
        </select>
      </label>
    {/each}
  </div>
  {#if draft.include.length > 1}
    <label class="match"><input type="checkbox" bind:checked={draft.all} /> Truyện phải có đủ danh mục đã chọn</label>
  {/if}
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => draft = { include: [], exclude: [], all: false }}>Xóa bộ lọc</button>
    <button type="button" class="button primary" onclick={() => { onApply(draft); dialog.close(); }}>Áp dụng</button>
  </div>
</dialog>

<style>
  .categories { display: grid; max-height: min(50vh, 370px); overflow: auto; }
  .categories label { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 7px 0; border-block-end: 1px solid var(--line); }
  .categories label span { overflow-wrap: anywhere; }
  .match { display: flex; align-items: center; gap: 8px; margin-block-start: 12px; }
</style>
