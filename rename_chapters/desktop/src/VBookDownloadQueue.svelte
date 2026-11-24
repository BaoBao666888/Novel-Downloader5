<script lang="ts">
  import { onMount } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import StudioIcon from './StudioIcon.svelte';
  import { changeReaderBehavior, readerBehavior } from './reader-behavior';
  import { vbookQueueCancel, vbookQueueLimit, vbookQueueList, type VBookQueueJob } from './studio';
  import { toast } from './toasts';

  let dialog: HTMLDialogElement;
  let jobs = $state<VBookQueueJob[]>([]);
  const pending = $derived(jobs.filter(job => job.status === 'waiting' || job.status === 'running').length);
  const labels = { waiting: 'Đang chờ', running: 'Đang tải', finished: 'Đã tải', failed: 'Lỗi', cancelled: 'Đã hủy' };

  onMount(() => {
    let current = true;
    const unlisten = listen<VBookQueueJob[]>('vbook-queue-changed', event => { jobs = event.payload; });
    void vbookQueueList().then(value => { if (current) jobs = value; }).catch(() => {});
    void unlisten.catch(() => {});
    return () => { current = false; void unlisten.then(cleanup => cleanup()).catch(() => {}); };
  });

  async function cancel(id: number) {
    try { await vbookQueueCancel(id); }
    catch (cause) { toast('error', String(cause)); }
  }

  async function updateParallel(count: number) {
    changeReaderBehavior({ parallelBooks: count });
    try { await vbookQueueLimit(count); }
    catch (cause) { toast('error', String(cause)); }
  }
</script>

<button class="queue-open" type="button" aria-label="Hàng đợi tải" title="Hàng đợi tải" onclick={() => dialog.showModal()}>
  <StudioIcon name="download" size={18} />
  {#if pending}<span class="queue-count">{pending}</span>{/if}
</button>

<dialog class="queue-dialog" bind:this={dialog} aria-labelledby="vbook-queue-title">
  <header class="queue-head">
    <h2 id="vbook-queue-title">Hàng đợi tải</h2>
    <button class="studio-icon-btn" type="button" aria-label="Đóng" onclick={() => dialog.close()}><StudioIcon name="close" size={20} /></button>
  </header>
  <label class="queue-limit">Số truyện tải đồng thời
    <select value={$readerBehavior.parallelBooks} onchange={event => updateParallel(Number(event.currentTarget.value))}>
      {#each [1, 2, 3, 4, 5, 6] as number}<option value={number}>{number}</option>{/each}
    </select>
  </label>
  <ul class="queue-jobs">
    {#each jobs as job (job.id)}
      <li>
        <div class="queue-book">
          <strong title={job.title}>{job.title}</strong>
          <small>{job.source} · {labels[job.status]}{job.failed ? ` · ${job.failed} chương lỗi` : ''}</small>
        </div>
        <span class="queue-progress-count">{job.completed}/{job.total}</span>
        {#if job.status === 'waiting' || job.status === 'running'}
          <button class="studio-icon-btn" type="button" title="Hủy tải" aria-label={'Hủy tải ' + job.title} onclick={() => cancel(job.id)}>
            <StudioIcon name="close" size={17} />
          </button>
        {/if}
        <progress value={job.completed} max={job.total} aria-label={'Tiến độ ' + job.title}></progress>
        {#if job.error}<details><summary>Chi tiết lỗi</summary><p>{job.error}</p></details>{/if}
      </li>
    {:else}
      <li class="queue-empty">Chưa có truyện nào trong hàng đợi.</li>
    {/each}
  </ul>
</dialog>

<style>
  .queue-count { min-width: 1.25em; color: var(--accent); font-size: .78rem; font-variant-numeric: tabular-nums; }
  .queue-dialog { width: min(570px, calc(100% - 24px)); max-height: calc(100dvh - 30px); }
  .queue-head, .queue-limit { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  h2 { margin: 0; }
  .queue-limit { margin-block: 12px; color: var(--muted); }
  .queue-limit select { width: 72px; }
  .queue-jobs { list-style: none; padding: 0; margin: 0; overflow: auto; max-height: 62dvh; }
  .queue-jobs li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 7px; padding: 12px 0; border-top: 1px solid var(--line); }
  .queue-book { min-width: 0; display: grid; gap: 4px; }
  .queue-book strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .queue-book small, .queue-progress-count, details { color: var(--muted); }
  .queue-progress-count { font-variant-numeric: tabular-nums; font-size: .85rem; }
  progress, details { grid-column: 1 / -1; width: 100%; }
  progress { height: 5px; accent-color: var(--accent); }
  details { font-size: .8rem; overflow-wrap: anywhere; }
  .queue-empty { color: var(--muted); }
</style>
