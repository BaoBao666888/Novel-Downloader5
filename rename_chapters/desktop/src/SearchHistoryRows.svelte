<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import { holdForMenu } from './long-press';
  import { sharedSearchHistory } from './studio';
  import { toast } from './toasts';

  let { entries, select, fill, disabled = false }: {
    entries: string[];
    select: (term: string) => void;
    fill?: (term: string) => void;
    disabled?: boolean;
  } = $props();

  async function remove(term: string) {
    try {
      await sharedSearchHistory({ kind: 'delete', query: term });
      toast('success', 'Đã xóa từ khóa khỏi lịch sử.');
    } catch (cause) { toast('error', String(cause)); }
  }
</script>

<ul class="search-history-rows" aria-label="Tìm kiếm gần đây">
  {#each entries as term (term)}
    <li>
      <button class="term" type="button" title={term} {disabled}
        use:holdForMenu={(event) => { event.preventDefault(); if (!disabled) void remove(term); }}
        onclick={() => select(term)}><StudioIcon name="history" size={16} /><span>{term}</span></button>
      {#if fill}
        <button class="studio-icon-btn" type="button" aria-label={`Điền từ khóa ${term}`} title="Điền vào ô tìm kiếm" {disabled}
          onclick={() => fill?.(term)}><StudioIcon name="edit" size={16} /></button>
      {/if}
      <button class="studio-icon-btn" type="button" aria-label={`Xóa từ khóa ${term}`} title="Xóa từ khóa" {disabled}
        onclick={() => remove(term)}><StudioIcon name="close" size={16} /></button>
    </li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  li { display: flex; align-items: center; min-inline-size: 0; border-radius: 8px; }
  li:hover, li:focus-within { background: color-mix(in srgb, var(--accent) 9%, transparent); }
  .term { flex: 1; min-inline-size: 0; display: flex; align-items: center; gap: 10px; text-align: start; user-select: none; min-height: 40px; padding: 7px 8px; border: 0; background: transparent; color: var(--ink); }
  .term :global(svg) { color: var(--muted); flex-shrink: 0; }
  .term span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .studio-icon-btn { flex-shrink: 0; }
</style>
