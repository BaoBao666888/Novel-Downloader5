<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import type { ChapterEdit } from './studio';

  let { save }: { save: (edit: ChapterEdit | null) => Promise<void> } = $props();
  const id = $props.id();
  let dialog: HTMLDialogElement;
  let title = $state('');
  let text = $state('');
  let edited = $state(false);
  let busy = $state(false);
  let error = $state('');

  export function open(chapter: ChapterEdit, hasEdit: boolean) {
    title = chapter.title;
    text = chapter.text;
    edited = hasEdit;
    error = '';
    dialog.showModal();
  }

  async function apply(edit: ChapterEdit | null) {
    busy = true;
    error = '';
    try {
      await save(edit);
      dialog.close();
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
    }
  }
</script>

<dialog class="chapter-editor" bind:this={dialog} aria-labelledby={id} oncancel={event => { if (busy) event.preventDefault(); }}>
  <form onsubmit={event => { event.preventDefault(); if (!busy && title.trim()) void apply({ title: title.trim(), text }); }}>
    <h2 id={id}>Sửa chương</h2>
    <label>Tiêu đề <input bind:value={title} required maxlength="500" disabled={busy} /></label>
    <label>Nội dung <textarea rows="13" bind:value={text} disabled={busy} spellcheck="false"></textarea></label>
    {#if error}<p class="notice error" role="alert">{error}</p>{/if}
    <div class="dialog-actions">
      {#if edited}
        <button class="button" type="button" disabled={busy} onclick={() => apply(null)}>Khôi phục bản gốc</button>
      {/if}
      <button class="button" type="button" disabled={busy} onclick={() => dialog.close()}>Hủy</button>
      <button class="button primary icon-label" type="submit" disabled={busy || !title.trim()}>
        <StudioIcon name="save" size={17} /> Lưu
      </button>
    </div>
  </form>
</dialog>

<style>
  .chapter-editor { width: min(780px, calc(100% - 20px)); max-height: calc(100dvh - 24px); }
  form, label { display: grid; gap: 8px; }
  form { gap: 14px; }
  label { font-size: .85rem; }
  h2 { margin: 0; }
  textarea { min-height: 130px; max-height: 52dvh; resize: vertical; line-height: 1.55; }
  .dialog-actions { flex-wrap: wrap; }
</style>
