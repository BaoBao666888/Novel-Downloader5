<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import Skeleton from './Skeleton.svelte';
  import { inspectLegacyStudioFolder, pickLegacyStudioFolder, restoreLegacyStudioFolder,
    type LegacyStudioPreview, type LegacyStudioResult } from './studio';

  let { onRestored }: { onRestored: (result: LegacyStudioResult) => void } = $props();
  let dialog: HTMLDialogElement;
  let folder = $state('');
  let preview = $state<LegacyStudioPreview>();
  let result = $state<LegacyStudioResult>();
  let busy = $state<'scan' | 'restore'>();
  let problem = $state('');
  let reader = $state(false);
  let wikidich = $state(false);

  export function open() {
    folder = '';
    preview = undefined;
    result = undefined;
    problem = '';
    dialog.showModal();
    void choose();
  }

  async function choose() {
    if (busy) return;
    busy = 'scan';
    problem = '';
    try {
      const picked = await pickLegacyStudioFolder();
      if (!picked) return;
      folder = picked;
      preview = undefined;
      result = undefined;
      preview = await inspectLegacyStudioFolder(folder);
      reader = !!preview.reader?.ready_count;
      wikidich = !!preview.wikidich?.books;
    } catch (cause) {
      problem = String(cause);
    } finally {
      busy = undefined;
    }
  }

  async function restore() {
    if (busy || !folder || (!reader && !wikidich)) return;
    busy = 'restore';
    problem = '';
    try {
      result = await restoreLegacyStudioFolder(folder, reader, wikidich);
      onRestored(result);
    } catch (cause) {
      problem = String(cause);
    } finally {
      busy = undefined;
    }
  }
</script>

<dialog class="recovery" bind:this={dialog} aria-labelledby="recovery-title"
  oncancel={event => { if (busy) event.preventDefault(); }}>
  <header>
    <h2 id="recovery-title">Khôi phục dữ liệu cũ</h2>
    <button type="button" class="studio-icon-btn" disabled={!!busy} aria-label="Đóng" onclick={() => dialog.close()}><StudioIcon name="close" /></button>
  </header>
  <button type="button" class="button icon-label folder" disabled={!!busy} onclick={choose}>
    <StudioIcon name="files" size={18} /><span title={folder}>{folder || 'Chọn thư mục Novel Studio'}</span>
  </button>
  {#if busy === 'scan'}
    <Skeleton variant="lines" />
  {:else if result}
    {#if result.reader}<p>Thư viện đã nhập {result.reader.imported} truyện · {result.reader.skipped_existing} đã có · {result.reader.skipped_missing} thiếu tệp hoặc chưa hỗ trợ.</p>{/if}
    {#if result.wikidich}<p>Đã khôi phục danh sách Wikidich của <strong>{result.wikidich.account}</strong>.</p>{/if}
  {:else if preview}
    {#if preview.reader}
      <label class="source-row">
        <StudioIcon name="library" size={23} />
        <span><strong>Thư viện</strong><small>{preview.reader.ready_count} có thể khôi phục · {preview.reader.existing_count} đã có</small></span>
        <input type="checkbox" role="switch" class="preference-switch" bind:checked={reader} disabled={!preview.reader.ready_count || !!busy} />
      </label>
      {#if preview.reader.missing_count + preview.reader.unsupported_count > 0}
        <p class="muted">{preview.reader.missing_count} thiếu tệp · {preview.reader.unsupported_count} chưa hỗ trợ.</p>
      {/if}
    {/if}
    {#if preview.wikidich}
      <label class="source-row">
        <StudioIcon name="wikidich" size={23} />
        <span><strong>Wikidich</strong><small>{preview.wikidich.account} · {preview.wikidich.books} tác phẩm</small></span>
        <input type="checkbox" role="switch" class="preference-switch" bind:checked={wikidich} disabled={!preview.wikidich.books || !!busy} />
      </label>
    {/if}
    {#if !preview.reader && !preview.wikidich && !preview.errors.length}<p>Không thấy dữ liệu Reader hoặc Wikidich trong thư mục này.</p>{/if}
  {/if}
  {#each result?.errors ?? preview?.errors ?? [] as error}<p class="notice error">{error}</p>{/each}
  {#if problem}<p class="notice error">{problem}</p>{/if}
  <footer class="dialog-actions">
    {#if result}
      <button type="button" class="button primary" onclick={() => dialog.close()}>Xong</button>
    {:else}
      <button type="button" class="button primary icon-label" disabled={!!busy || (!reader && !wikidich)} onclick={restore}>
        <StudioIcon name="download" size={17} />{busy === 'restore' ? 'Đang khôi phục…' : 'Khôi phục'}
      </button>
    {/if}
  </footer>
</dialog>

<style>
  .recovery { width: min(94vw, 490px); }
  header, .source-row { display: flex; align-items: center; gap: 10px; justify-content: space-between; }
  h2 { font-size: 1.2rem; }
  .folder { max-width: 100%; margin-block: 10px; }
  .folder span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .source-row { border: 1px solid var(--line); background: var(--sheet); padding: 12px; border-radius: var(--radius-md); margin-block: 8px; }
  .source-row > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .source-row :global(svg) { color: var(--accent); }
  .source-row small, .muted { display: block; color: var(--muted); font-size: .84rem; }
  p { margin-block: 6px; overflow-wrap: anywhere; }
</style>
