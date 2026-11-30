<script lang="ts">
  import { tick } from 'svelte';
  import StudioIcon from './StudioIcon.svelte';
  import VBookComicPage from './VBookComicPage.svelte';
  import OcrWorkbench from './OcrWorkbench.svelte';
  import type { ComicPatch } from './ocr-layout';
  import type { VBookMediaImage } from './studio';

  let { extensionId, chapterUrl, chapterTitle, bookTitle, bookUrl, bookKey, images, controls, locale }: {
    extensionId: string; chapterUrl: string; chapterTitle: string; bookTitle?: string; bookUrl?: string;
    bookKey: string; images: VBookMediaImage[]; controls: boolean; locale: string;
  } = $props();
  let refs: (ReturnType<typeof VBookComicPage> | undefined)[] = [];
  let edits = $state.raw(new Map<number, ComicPatch[]>());
  const patches = $derived.by(() => {
    const pages = new Map<number, ComicPatch[]>();
    for (const changes of edits.values()) {
      for (const patch of changes) {
        const previous = pages.get(patch.page) ?? [];
        pages.set(patch.page, [...previous.filter(entry => !overlaps(entry, patch)), patch]);
      }
    }
    return pages;
  });
  let showTranslation = $state(true);
  let anchor = $state(0);
  let dialog = $state<HTMLDialogElement>();
  async function open(page: number) {
    anchor = page;
    await tick();
    dialog?.showModal();
  }

  async function readContext(page: number, signal: AbortSignal) {
    const from = Math.max(1, page - 1);
    const to = Math.min(images.length, page + 1);
    const context = [];
    for (let neighbor = from; neighbor <= to; neighbor++) {
      signal.throwIfAborted();
      const component = refs[neighbor - 1];
      if (!component) throw Error('Không mở được ảnh trang ' + neighbor + '.');
      try {
        context.push({ page: neighbor, image: await component.imageForOcr() });
      } catch (err) {
        throw Error('Không đọc được ảnh trang ' + neighbor + '. ' + String(err));
      }
    }
    return context;
  }

  const overlaps = (a: ComicPatch, b: ComicPatch) => {
    const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return width > 0 && height > 0 && width * height >= Math.min(a.width * a.height, b.width * b.height) * .5;
  };

  function overlay(next: ComicPatch[]) {
    const updated = new Map(edits);
    updated.delete(anchor);
    if (next.length) updated.set(anchor, next);
    edits = updated;
    showTranslation = true;
    dialog?.close();
  }
</script>

{#if controls && patches.size}
  <div class="comic-translation-tools">
    <button type="button" class="button subtle icon-label" aria-pressed={showTranslation} onclick={() => showTranslation = !showTranslation}>
      <StudioIcon name="translate" size={17} />{showTranslation ? 'Xem ảnh gốc' : 'Hiện bản dịch'}
    </button>
  </div>
{/if}
<div class="comic-pages" aria-label={images.length + ' trang truyện tranh'}>
  {#each images as image, index}
    <VBookComicPage bind:this={refs[index]} {extensionId} {chapterUrl} {chapterTitle} {bookTitle} {bookUrl} {image} {controls}
      page={index + 1} patches={showTranslation ? patches.get(index + 1) : undefined} onTranslate={() => open(index + 1)} />
  {/each}
</div>
{#if anchor}
  <dialog class="comic-ocr-dialog" bind:this={dialog} aria-label="Dịch ảnh truyện tranh" onclose={() => anchor = 0}>
    <OcrWorkbench comic={{ anchor, locale, book: bookKey, readContext, overlay }} />
    <footer><button type="button" class="button subtle" onclick={() => dialog?.close()}>Đóng</button></footer>
  </dialog>
{/if}

<style>
  .comic-ocr-dialog { width: min(600px, calc(100% - 24px)); max-height: 86dvh; overflow: auto; }
  .comic-ocr-dialog footer { display: flex; justify-content: flex-end; margin-top: 12px; }
  .comic-translation-tools { display: flex; justify-content: center; margin-block: 8px; }
</style>
