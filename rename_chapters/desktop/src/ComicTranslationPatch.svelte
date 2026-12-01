<script lang="ts">
  import type { ComicPatch } from './ocr-layout';
  import { readerSelection, type ReaderSelection } from './selection';
  let { patch, onEdit }: { patch: ComicPatch; onEdit: (selection: ReaderSelection | null) => void } = $props();
  const background = $derived(patch.background ?? '#fff');
  const brightness = $derived((parseInt(background.slice(1, 3), 16) * 299
    + parseInt(background.slice(3, 5), 16) * 587 + parseInt(background.slice(5, 7), 16) * 114) / 1000);
  let box = $state<HTMLDivElement>();
  let text = $state<HTMLSpanElement>();

  $effect(() => {
    const value = patch.text;
    if (!box || !text || !value) return;
    const target = box, label = text;
    function fit() {
      let small = 4, large = Math.max(4, Math.floor(Math.min(38, target.clientHeight * .8, target.clientWidth / 2)));
      while (small < large) {
        const size = Math.ceil((small + large) / 2);
        label.style.fontSize = size + 'px';
        if (label.scrollHeight <= target.clientHeight - 2 && label.scrollWidth <= target.clientWidth - 2) small = size;
        else large = size - 1;
      }
      label.style.fontSize = small + 'px';
    }
    const observer = new ResizeObserver(fit);
    observer.observe(target);
    fit();
    return () => observer.disconnect();
  });
</script>

<div bind:this={box} class="comic-patch" style:left={(patch.x * 100) + '%'} style:top={(patch.y * 100) + '%'}
  style:width={(patch.width * 100) + '%'} style:height={(patch.height * 100) + '%'}
  style:background style:color={brightness < 138 ? '#fff' : '#151515'} aria-hidden={!patch.hasText}>
  {#if patch.hasText}
    <span class="reader-paragraph" bind:this={text}>{patch.text}</span>
    <button type="button" class="patch-edit" aria-label="Chỉnh từ trong bóng thoại" title={patch.text}
      onpointerdown={event => event.preventDefault()}
      onclick={event => { event.stopPropagation(); onEdit(readerSelection(box)); }}>✎</button>
  {/if}
</div>

<style>
  .comic-patch {
    position: absolute; display: grid; place-items: center; text-align: center;
    padding: 1px; overflow: hidden; pointer-events: none;
  }
  .patch-edit {
    position: absolute; inset: 0 0 auto auto; opacity: 0; width: 22px; height: 22px; min-height: 0; border: 0; border-radius: 0; padding: 0;
    pointer-events: auto; background: transparent; color: inherit; text-align: end;
  }
  .comic-patch:hover .patch-edit, .patch-edit:focus-visible { opacity: 1; outline: 1px solid currentColor; outline-offset: -1px; }
  span {
    pointer-events: auto; user-select: text; min-width: 0; width: 100%; overflow-wrap: normal; word-break: normal; hyphens: none; line-height: 1.12;
    font-family: var(--reader-font, sans-serif); font-weight: 650; white-space: normal;
  }
</style>
