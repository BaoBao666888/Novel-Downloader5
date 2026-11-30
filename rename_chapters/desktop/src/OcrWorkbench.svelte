<script lang="ts">
  import { onMount } from 'svelte';
  import { recognizeImage, changeOcrModel, listOcrModels, type OcrModel } from './ocr-runtime';
  import StudioIcon from './StudioIcon.svelte';
  let { pageImage, page }: { pageImage?: HTMLImageElement; page?: number } = $props();
  let models = $state<OcrModel[]>([]);
  let selected = $state(localStorage.getItem('novel-studio-ocr-language') || 'vie');
  let model = $derived(models.find(item => item.id === selected));
  let file = $state<File>();
  let result = $state('');
  let message = $state('');
  let busy = $state<'' | 'model' | 'read'>('');
  let percent = $state(0);
  let controller: AbortController | undefined;
  let modelOpen = $state(false);
  onMount(() => {
    void listOcrModels().then(items => {
      models = items;
      if (!items.some(m => m.id === selected)) selected = items[0]?.id || 'vie';
    }).catch(e => message = String(e));
    return () => controller?.abort();
  });
  async function update(id: string, install: boolean) {
    if (busy) return;
    busy = 'model'; message = '';
    try { await changeOcrModel(id, install); models = await listOcrModels(); }
    catch (err) { message = String(err); }
    finally { busy = ''; }
  }
  async function read() {
    if (busy || !model?.installed || !(pageImage || file)) return;
    busy = 'read'; percent = 0; result = message = '';
    const job = new AbortController();
    controller = job;
    let address = '';
    try {
      let source = pageImage;
      if (!source && file) {
        if (file.size > 24 * 1024 * 1024) throw Error('Ảnh vượt 24 MB. Hãy cắt ảnh rồi thử lại.');
        source = new Image(); address = URL.createObjectURL(file); source.src = address;
        await source.decode();
      }
      if (!source) return;
      job.signal.throwIfAborted();
      result = await recognizeImage(source, selected, !!pageImage, job.signal, fraction => { percent = Math.round(fraction * 100); });
      if (!result) message = 'Không tìm thấy chữ trong ảnh.';
    } catch (err) { if (!job.signal.aborted) message = String(err); }
    finally { if (address) URL.revokeObjectURL(address); busy = ''; controller = undefined; }
  }
  const size = (bytes: number) => (bytes / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' MB';
</script>
<section class="ocr-tool" aria-label="Nhận chữ từ ảnh">
  <header><h2>{page ? 'Nhận chữ · Trang ' + page : 'Nhận chữ từ ảnh'}</h2>
    <button type="button" class="studio-icon-btn" aria-expanded={modelOpen} title="Quản lý ngôn ngữ" aria-label="Quản lý ngôn ngữ" onclick={() => modelOpen = !modelOpen}><StudioIcon name="settings" /></button>
  </header>
  {#if modelOpen}
    <ul aria-label="Ngôn ngữ OCR">
      {#each models as item (item.id)}
        <li><span>{item.label} <small>{size(item.bytes)}</small></span>
          <button class="button subtle" disabled={!!busy} onclick={() => update(item.id, !item.installed)}>{item.installed ? 'Gỡ' : 'Tải'}</button></li>
      {/each}
    </ul>
  {/if}
  {#if !pageImage}
    <label>Ảnh cần đọc <input type="file" accept="image/png,image/jpeg,image/webp,image/bmp" disabled={!!busy} onchange={e => { file = e.currentTarget.files?.[0]; message = result = ''; }} /></label>
  {/if}
  <label>Ngôn ngữ trong ảnh
    <select bind:value={selected} disabled={!!busy} onchange={e => { localStorage.setItem('novel-studio-ocr-language', e.currentTarget.value); result = message = ''; }}>
      {#each models as item (item.id)}<option value={item.id}>{item.label}</option>{/each}
    </select>
  </label>
  <div class="actions">
    {#if model && !model.installed}
      <button class="button primary icon-label" disabled={!!busy} onclick={() => update(selected, true)}><StudioIcon name="download" size={16} />{busy === 'model' ? 'Đang cập nhật…' : 'Tải ' + model.label + ' · ' + size(model.bytes)}</button>
    {:else}
      <button class="button primary icon-label" disabled={!!busy || !model || !(pageImage || file)} onclick={read}><StudioIcon name="ocr" size={17} />Nhận chữ</button>
    {/if}
    {#if busy === 'read'}<progress max="100" value={percent} aria-label="Tiến độ nhận chữ"></progress><button class="button subtle" onclick={() => controller?.abort()}>Dừng</button>{/if}
  </div>
  {#if message}<p role="status">{message}</p>{/if}
  {#if result}
    <label>Văn bản <textarea rows="8" bind:value={result}></textarea></label>
    <button type="button" class="button subtle icon-label" onclick={async () => { try { await navigator.clipboard.writeText(result); message = 'Đã sao chép.'; } catch { message = 'Hãy chọn văn bản rồi sao chép.'; } }}><StudioIcon name="copy" size={16} />Sao chép</button>
  {/if}
</section>
<style>
  .ocr-tool { display: grid; gap: 14px; max-width: 42rem; }
  header, li, .actions { display: flex; gap: 8px; align-items: center; }
  header, li { justify-content: space-between; }
  h2, p { margin: 0; }
  ul { display: grid; gap: 4px; margin: 0; padding: 8px 12px; background: var(--inset); border-radius: var(--radius-md); }
  label { display: grid; gap: 5px; }
  input, select, textarea { min-width: 0; width: 100%; }
  small { color: var(--muted); }
  button { justify-self: start; }
  progress { min-width: 0; max-width: 7rem; }
</style>
