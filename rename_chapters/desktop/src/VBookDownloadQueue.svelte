<script lang="ts">
  import { onMount } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import BookCover from './BookCover.svelte';
  import { readerTranslations, storedTranslation, translateReaderValues, quickDictionaryChanges,
    dichNgayNamesChanged, externalReplacementsChanged } from './reader-translation';
  import StudioIcon from './StudioIcon.svelte';
  import { changeReaderBehavior, readerBehavior } from './reader-behavior';
  import {
    vbookQueueCancel,
    vbookQueueClearHistory,
    vbookQueueLimit,
    vbookQueueList,
    vbookQueueRemove,
    type VBookQueueJob,
  } from './studio';
  import { toast } from './toasts';

  let dialog: HTMLDialogElement;
  let jobs = $state<VBookQueueJob[]>([]);
  let busyId = $state<number | null>(null);
  let clearing = $state(false);
  let opened = $state(false);
  let titles = $state.raw(new Map<number, string>());
  const jobIdentity = $derived(JSON.stringify(jobs.map(job => [job.id, job.extension, job.url, job.title])));
  $effect(() => {
    if (!opened) return;
    const entries = JSON.parse(jobIdentity) as [number, string, string, string][];
    const settings = $readerTranslations;
    const trust = $readerBehavior.trustSourceLanguage;
    const revisions = [$quickDictionaryChanges, $dichNgayNamesChanged, $externalReplacementsChanged];
    let current = true;
    const next = new Map<number, string>();
    const groups = new Map<string, { ids: [number, string][]; options: NonNullable<ReturnType<typeof storedTranslation>>['options']; book: string }>();
    for (const [id, extension, url, title] of entries) {
      const book = JSON.stringify([extension, url]);
      const saved = storedTranslation(settings, book, extension);
      if (!saved || saved.options.enabled === false || saved.options.engine === 'raw') continue;
      const scopedBook = saved.scope === 'book' ? book : '';
      const groupKey = JSON.stringify([saved.options, scopedBook, revisions]);
      const group = groups.get(groupKey);
      if (group) group.ids.push([id, title]);
      else groups.set(groupKey, { ids: [[id, title]], options: saved.options, book: scopedBook });
    }
    const task = setTimeout(async () => {
      for (const { ids, options, book } of groups.values()) {
        if (!current) return;
        const translated = await translateReaderValues(ids.map(([, title]) => title), options, 'detail', '', trust, () => current, book)
          .catch(() => new Map<string, string>());
        for (const [id, title] of ids) if (translated.has(title)) next.set(id, translated.get(title)!);
      }
      if (current) titles = next;
    }, 80);
    return () => { current = false; clearTimeout(task); };
  });

  const pending = $derived(jobs.filter(job => job.status === 'waiting' || job.status === 'running').length);
  const finishedCount = $derived(jobs.filter(job => job.status !== 'waiting' && job.status !== 'running').length);
  const labels: Record<VBookQueueJob['status'], string> = {
    waiting: 'Đang chờ',
    running: 'Đang tải',
    finished: 'Đã tải',
    failed: 'Lỗi',
    cancelled: 'Đã hủy',
  };

  onMount(() => {
    let current = true;
    const unlisten = listen<VBookQueueJob[]>('vbook-queue-changed', event => { jobs = event.payload; });
    void vbookQueueList().then(value => { if (current) jobs = value; }).catch(() => {});
    void unlisten.catch(() => {});
    return () => { current = false; void unlisten.then(cleanup => cleanup()).catch(() => {}); };
  });

  async function cancel(id: number) {
    busyId = id;
    try {
      await vbookQueueCancel(id);
    } catch (cause) {
      toast('error', String(cause));
    } finally {
      busyId = null;
    }
  }

  async function removeHistory(id: number) {
    busyId = id;
    try {
      jobs = await vbookQueueRemove(id);
      toast('success', 'Đã xóa khỏi lịch sử tải.');
    } catch (cause) {
      toast('error', String(cause));
    } finally {
      busyId = null;
    }
  }

  async function clearHistory() {
    if (!finishedCount || clearing) return;
    clearing = true;
    try {
      jobs = await vbookQueueClearHistory();
      toast('success', 'Đã xóa lịch sử tải.');
    } catch (cause) {
      toast('error', String(cause));
    } finally {
      clearing = false;
    }
  }

  async function updateParallel(count: number) {
    changeReaderBehavior({ parallelBooks: count });
    try {
      await vbookQueueLimit(count);
    } catch (cause) {
      toast('error', String(cause));
    }
  }



  function formatTimestamp(ms: number) {
    if (!ms) return '';
    try {
      return new Date(ms).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      });
    } catch {
      return '';
    }
  }
</script>

<button class="queue-open studio-icon-btn" type="button" aria-label="Hàng đợi & lịch sử tải" title="Hàng đợi & lịch sử tải" onclick={() => { opened = true; dialog.showModal(); }}>
  <StudioIcon name="download" size={18} />
  {#if pending}<span class="queue-count">{pending}</span>{/if}
</button>

<dialog class="queue-dialog" bind:this={dialog} onclose={() => { opened = false; }} aria-labelledby="vbook-queue-title">
  <header class="queue-head">
    <div class="queue-title-block">
      <h2 id="vbook-queue-title">Hàng đợi &amp; lịch sử tải</h2>
      <small>{pending ? `${pending} đang chạy · ` : ''}{finishedCount} truyện trong lịch sử</small>
    </div>
    <button class="studio-icon-btn" type="button" aria-label="Đóng" title="Đóng" onclick={() => dialog.close()}>
      <StudioIcon name="close" size={20} />
    </button>
  </header>

  <div class="queue-toolbar">
    <label class="queue-limit">
      <span>Tải đồng thời</span>
      <select value={$readerBehavior.parallelBooks} onchange={event => updateParallel(Number(event.currentTarget.value))}>
        {#each [1, 2, 3, 4, 5, 6] as number}<option value={number}>{number}</option>{/each}
      </select>
    </label>
    {#if finishedCount > 0}
      <button class="button subtle icon-label" type="button" disabled={clearing} onclick={clearHistory} title="Xóa lịch sử tải">
        <StudioIcon name="trash" size={15} />
        <span>Xóa lịch sử ({finishedCount})</span>
      </button>
    {/if}
  </div>

  <ul class="queue-jobs">
    {#each jobs as job (job.id)}
      {@const active = job.status === 'waiting' || job.status === 'running'}
      {@const title = titles.get(job.id) ?? job.title}
      <li class="queue-row" data-status={job.status}>
        <div class="queue-thumb" aria-hidden="true">
          <BookCover {title} url={job.cover} referer={job.url} extensionId={job.extension} />
        </div>
        <div class="queue-book">
          <strong {title}>{title}</strong>
          <small>
            <span class="queue-badge">{labels[job.status]}</span>
            · {job.source}
            {#if job.failed} · {job.failed} lỗi{/if}
            {#if job.updated_at} · {formatTimestamp(job.updated_at)}{/if}
          </small>
        </div>
        <span class="queue-progress-count">{!active && job.downloaded != null ? job.downloaded + ' chương' : job.completed + '/' + job.total}</span>
        {#if active}
          <button class="studio-icon-btn" type="button" title="Hủy tải" aria-label={'Hủy tải ' + job.title}
            disabled={busyId === job.id} onclick={() => cancel(job.id)}>
            <StudioIcon name="close" size={17} />
          </button>
        {:else}
          <button class="studio-icon-btn queue-remove-btn" type="button"
            title="Xóa khỏi lịch sử tải"
            aria-label={'Xóa lịch sử ' + job.title}
            disabled={busyId === job.id} onclick={() => removeHistory(job.id)}>
            <StudioIcon name="trash" size={16} />
          </button>
        {/if}
        <progress value={job.completed} max={Math.max(1, job.total)} aria-label={'Tiến độ ' + job.title}></progress>
        {#if job.error}<details><summary>Chi tiết lỗi</summary><p>{job.error}</p></details>{/if}
      </li>
    {:else}
      <li class="queue-empty">Chưa có lịch sử tải nào.</li>
    {/each}
  </ul>
</dialog>

<style>
  .queue-open { position: relative; width: auto; min-width: 40px; padding-inline: 8px; gap: 4px; }
  .queue-count { min-width: 1.25em; color: var(--accent); font-size: .78rem; font-variant-numeric: tabular-nums; font-weight: 700; }
  .queue-dialog { width: min(600px, calc(100% - 20px)); max-height: calc(100dvh - 28px); }
  .queue-head { display: flex; align-items: start; justify-content: space-between; gap: 14px; }
  .queue-title-block { min-width: 0; display: grid; gap: 3px; }
  .queue-title-block h2 { margin: 0; font-size: 1.08rem; }
  .queue-title-block small { color: var(--muted); font-size: .78rem; }
  .queue-toolbar {
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;
    margin-block: 12px 10px;
  }
  .queue-limit { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); font-size: .88rem; }
  .queue-limit select { width: 68px; }
  .queue-jobs { list-style: none; padding: 0; margin: 0; overflow: auto; max-height: 60dvh; }
  .queue-row {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 8px 10px;
    padding: 10px 0;
    border-top: 1px solid var(--line);
  }
  .queue-thumb {
    width: 38px; height: 48px; border-radius: var(--radius-sm); border: 1px solid var(--line);
    background: var(--inset); color: var(--muted);
    display: grid; place-items: center; overflow: hidden; flex: none;
  }
  .queue-thumb { --book-ratio: 38 / 48; }
  .queue-book { min-width: 0; display: grid; gap: 4px; }
  .queue-book strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .92rem; }
  .queue-book small, .queue-progress-count, details { color: var(--muted); }
  .queue-book small { font-size: .78rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .queue-badge {
    display: inline-block; padding: 1px 6px; border-radius: 999px;
    font-size: .72rem; font-weight: 650; background: var(--inset); border: 1px solid var(--line);
  }
  [data-status='running'] .queue-badge { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 42%, var(--line)); background: var(--selection); }
  [data-status='finished'] .queue-badge { color: #16a34a; border-color: color-mix(in srgb, #16a34a 35%, var(--line)); }
  [data-status='failed'] .queue-badge { color: var(--error); border-color: color-mix(in srgb, var(--error) 35%, var(--line)); }
  .queue-progress-count { font-variant-numeric: tabular-nums; font-size: .82rem; white-space: nowrap; }
  .queue-remove-btn { color: var(--muted); }
  .queue-remove-btn:hover:not(:disabled) { color: var(--error); }
  progress, details { grid-column: 1 / -1; width: 100%; }
  progress { height: 4px; accent-color: var(--accent); border-radius: 999px; }
  details { font-size: .8rem; overflow-wrap: anywhere; }
  .queue-empty { color: var(--muted); padding: 18px 0; text-align: center; }
</style>
