<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import { expandReaderSelection, type ReaderSelection } from './selection';
  import { toast } from './toasts';

  let { selected, container, onEdit, onDismiss, onTools, onListen, engine = '', external = false }: {
    selected: ReaderSelection; container: HTMLElement; onEdit: () => void; onDismiss: () => void; onListen: () => void; onTools: (tool: 'search' | 'replace' | 'junk') => void; engine?: string; external?: boolean;
  } = $props();

  let toolbar = $state<HTMLDivElement>();
  let x = $state(0);
  let y = $state(0);
  let visible = $state(false);

  function place() {
    if (!toolbar) return;
    const clip = container.closest('.reader-scrollbar')?.getBoundingClientRect();
    const top = Math.max(0, clip?.top ?? 0);
    const bottom = Math.min(window.innerHeight, clip?.bottom ?? window.innerHeight);
    const rect = [...selected.range.getClientRects()].find(item => item.height > 0 && item.bottom > top && item.top < bottom);
    if (!rect) { visible = false; return; }
    const { offsetWidth: width, offsetHeight: height } = toolbar;
    x = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + rect.width / 2 - width / 2));
    y = rect.top - top >= height + 8 ? rect.top - height - 8 : Math.min(bottom - height - 4, rect.bottom + 8);
    y = Math.max(top, y);
    visible = true;
  }

  $effect(() => {
    if (!toolbar) return;
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(selected.text);
      toast('success', 'Đã sao chép đoạn chọn.');
    } catch (cause) {
      toast('error', String(cause));
    }
  }
</script>

<div bind:this={toolbar} class="selection-toolbar" role="group" aria-label="Đoạn đã chọn"
  style:left={x + 'px'} style:top={y + 'px'} style:visibility={visible ? 'visible' : 'hidden'}>
  <button type="button" class="studio-icon-btn previous" title="Chọn thêm trước" aria-label="Chọn thêm trước"
    onpointerdown={event => event.preventDefault()} onclick={() => expandReaderSelection(container, selected, -1)}><StudioIcon name="chevron" size={16} /></button>
  <button type="button" class="studio-icon-btn" title="Chọn thêm sau" aria-label="Chọn thêm sau"
    onpointerdown={event => event.preventDefault()} onclick={() => expandReaderSelection(container, selected, 1)}><StudioIcon name="chevron" size={16} /></button>
  <button type="button" class="edit-term icon-label" title={external ? 'Sửa từ' : engine ? 'Sửa tên · ' + engine : 'Sửa tên'}
    onpointerdown={event => event.preventDefault()} onclick={onEdit}><StudioIcon name="edit" size={16} /><span>{external ? 'Sửa từ' : 'Sửa tên'}</span></button>
  <button type="button" class="studio-icon-btn" title="Nghe từ đoạn này" aria-label="Nghe từ đoạn này"
    onpointerdown={event => event.preventDefault()} onclick={onListen}><StudioIcon name="headphones" size={16} /></button>
  <button type="button" class="studio-icon-btn" title="Tìm nguyên văn" aria-label="Tìm nguyên văn"
    onpointerdown={event => event.preventDefault()} onclick={() => onTools('search')}><StudioIcon name="search" size={16} /></button>
  {#if !external}<button type="button" class="studio-icon-btn" title="Sửa từ" aria-label="Sửa từ"
    onpointerdown={event => event.preventDefault()} onclick={() => onTools('replace')}><StudioIcon name="swap" size={16} /></button>{/if}
  <button type="button" class="studio-icon-btn" title="Xóa rác" aria-label="Xóa rác"
    onpointerdown={event => event.preventDefault()} onclick={() => onTools('junk')}><StudioIcon name="trash" size={16} /></button>
  <button type="button" class="studio-icon-btn" title="Sao chép" aria-label="Sao chép"
    onpointerdown={event => event.preventDefault()} onclick={copy}><StudioIcon name="copy" size={16} /></button>
  <button type="button" class="studio-icon-btn" title="Bỏ chọn" aria-label="Bỏ chọn"
    onpointerdown={event => event.preventDefault()} onclick={onDismiss}><StudioIcon name="close" size={16} /></button>
</div>

<style>
  .selection-toolbar {
    z-index: 45; position: fixed; display: flex; align-items: center;
    gap: 2px; padding: 3px; border: 1px solid var(--line-strong); border-radius: var(--radius-md);
    background: var(--sheet); box-shadow: 0 8px 22px #0004; user-select: none;
  }
  .selection-toolbar .studio-icon-btn { width: 38px; min-height: 38px; color: var(--muted); }
  @media (max-width: 440px) { .selection-toolbar .studio-icon-btn { width: 32px; } .edit-term span { display: none; } }
  .previous :global(svg) { transform: rotate(180deg); }
  .edit-term { min-height: 38px; padding-inline: 10px; border: 0; border-radius: var(--radius-sm); background: var(--selection); color: var(--accent); }
</style>
