<script lang="ts">
  import BookCover from './BookCover.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { longPress } from './long-press';
  import { vbookFetchCover, vbookSaveCover } from './studio';
  import { toast } from './toasts';
  let { title, url, referer, extensionId }: { title: string; url: string; referer?: string; extensionId?: string } = $props();
  let menu: HTMLDivElement;
  const remote = $derived(/^https?:\/\//i.test(url));
  const inline = $derived(/^data:image\/(png|jpeg|webp|gif|avif);base64,/i.test(url));
  function open(event: MouseEvent) {
    event.preventDefault();
    if (!remote && !inline) return;
    menu.showPopover();
    const box = menu.getBoundingClientRect();
    const target = (event.currentTarget as HTMLElement).getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(event.clientX || target.left, innerWidth - box.width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(event.clientY || target.top, innerHeight - box.height - 8)) + 'px';
    menu.querySelector('button')?.focus();
  }
  async function copyImage() {
    try {
      const png = (async () => {
        const data = inline ? url : await vbookFetchCover(url, referer, extensionId);
        const image = new Image(); image.src = data; await image.decode();
        if (image.naturalWidth * image.naturalHeight > 20_000_000) throw Error('Ảnh bìa quá lớn.');
        const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        canvas.getContext('2d')?.drawImage(image, 0, 0);
        return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Không đọc được ảnh bìa.'))));
      })();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      toast('success', 'Đã sao chép ảnh.');
    } catch (cause) { toast('error', String(cause)); }
  }
  async function save() {
    try {
      if (remote && await vbookSaveCover(url, title, referer, extensionId)) toast('success', 'Đã lưu ảnh bìa.');
      if (inline) {
        const link = document.createElement('a'); link.href = url;
        link.download = title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 100) + '.' + url.slice(11).split(';')[0];
        link.click();
      }
    } catch (cause) { toast('error', String(cause)); }
  }
  async function copyLink() {
    try { await navigator.clipboard.writeText(remote ? url.split('#', 1)[0] : url); toast('success', 'Đã sao chép link ảnh.'); }
    catch (cause) { toast('error', String(cause)); }
  }
</script>

<button type="button" class="cover-trigger" aria-label="Thao tác ảnh bìa" title="Thao tác ảnh bìa"
  disabled={!remote && !inline} use:longPress={open} onclick={open}>
  <BookCover {title} {url} {referer} {extensionId} />
</button>
<div popover="auto" bind:this={menu} class="cover-menu" role="group" aria-label="Thao tác ảnh bìa">
  <button type="button" class="icon-label" onclick={() => { menu.hidePopover(); void save(); }}><StudioIcon name="download" size={17} /> Lưu ảnh bìa</button>
  <button type="button" class="icon-label" onclick={() => { menu.hidePopover(); void copyImage(); }}><StudioIcon name="copy" size={17} /> Sao chép ảnh</button>
  {#if remote}<button type="button" class="icon-label" onclick={() => { menu.hidePopover(); void copyLink(); }}><StudioIcon name="link" size={17} /> Sao chép link ảnh</button>{/if}
</div>

<style>
  .cover-trigger { width: 100%; padding: 0; border: 0; background: transparent; border-radius: var(--radius-sm); }
  .cover-menu { position: fixed; margin: 0; padding: 5px; width: min(220px, calc(100vw - 16px)); color: var(--ink);
    background: var(--sheet); border: 1px solid var(--line); border-radius: var(--radius-md); box-shadow: var(--shadow); }
  .cover-menu button { width: 100%; min-height: 43px; border: 0; background: transparent; justify-content: flex-start; text-align: start; }
  .cover-menu button:is(:hover,:focus-visible) { background: var(--selection); }
</style>
