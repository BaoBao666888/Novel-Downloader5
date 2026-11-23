<script lang="ts">
  import BookCover from './BookCover.svelte';
  import Skeleton from './Skeleton.svelte';
  import { removeVBookReading, historyKey, vbookReading, type OnlineVisit } from './reader-history';
  import { toast } from './toasts';

  let { onOpen }: { onOpen: (visit: OnlineVisit) => void } = $props();
  let query = $state('');
  const visible = $derived(($vbookReading?.history ?? []).filter(entry =>
    [entry.title, entry.chapter, entry.source].some(text => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  ));

  function forget(entry: OnlineVisit) {
    void removeVBookReading(entry, false).catch(cause => toast('error', String(cause)));
  }

  const date = new Intl.DateTimeFormat('vi', { dateStyle: 'short', timeStyle: 'short' });
</script>

<section class="history" aria-label="Lịch sử vBook">
  <header class="heading">
    <h1>Lịch sử vBook</h1>
    {#if $vbookReading?.history.length}<input type="search" bind:value={query} placeholder="Tìm truyện đã xem…" aria-label="Tìm truyện đã xem" />{/if}
  </header>
  {#if !$vbookReading}
    <Skeleton variant="covers" />
  {:else if visible.length}
    <ul class="history-grid">
      {#each visible as entry (historyKey(entry))}
        <li>
          <button class="history-card" type="button" onclick={() => onOpen(entry)} aria-label={'Mở ' + entry.title}>
            <BookCover title={entry.title} url={entry.cover} />
            <div class="history-meta">
              <strong>{entry.title}</strong>
              {#if entry.chapter}<span>{entry.chapter}</span>{/if}
              <small>{entry.source}{entry.time ? ' · ' + date.format(entry.time) : ''}</small>
            </div>
          </button>
          <button class="clear-entry" type="button" aria-label={'Xóa khỏi lịch sử: ' + entry.title} title="Xóa khỏi lịch sử" onclick={() => forget(entry)}>×</button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">{$vbookReading.history.length ? 'Không tìm thấy truyện.' : 'Truyện vBook đã xem sẽ hiện ở đây trong 30 ngày.'}</p>
  {/if}
</section>

<style>
  .history { display: grid; gap: 14px; }
  .history .heading { margin-bottom: 0; }
  .history-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--reader-card-width)), 1fr)); gap: clamp(10px, 2vw, 22px); list-style: none; padding: 0; margin: 0; }
  .history-grid li { min-width: 0; position: relative; }
  .history-card { display: grid; align-content: start; gap: 8px; min-height: 100%; width: 100%; padding: 8px; text-align: start; background: var(--sheet); }
  .history-meta { display: grid; min-width: 0; gap: 4px; padding: 2px 30px 3px 3px; overflow-wrap: anywhere; }
  .history-meta span, .history-meta small, .empty { color: var(--muted); }
  .clear-entry { position: absolute; bottom: 8px; inset-inline-end: 8px; width: 32px; min-height: 34px; padding: 0; font-size: 20px; }
</style>
