<script lang="ts">
  import { onMount } from 'svelte';
  import BookCover from './BookCover.svelte';
  import Skeleton from './Skeleton.svelte';
  import { listLibrary, type LibraryItem } from './studio';
  import { forgetReading, historyKey, readingHistory, type ReaderVisit } from './reader-history';
  import { toast } from './toasts';

  let { onOpen }: { onOpen: (visit: ReaderVisit) => void } = $props();
  let books = $state(new Map<number, LibraryItem>());
  let loading = $state(true);
  let filter = $state<'all' | 'library' | 'vbook'>('all');
  let query = $state('');
  const groups = [{ key: 'all', label: 'Tất cả' }, { key: 'library', label: 'Thư viện' }, { key: 'vbook', label: 'vBook' }] as const;
  const visible = $derived($readingHistory.filter(entry =>
    (filter === 'all' || entry.kind === filter) &&
    [entry.title, entry.chapter].some(text => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  ));

  onMount(() => {
    let active = true;
    void listLibrary().then(items => {
      if (active) books = new Map(items.map(book => [book.id, book]));
    }).catch(cause => { if (active) toast('error', String(cause)); })
      .finally(() => { if (active) loading = false; });
    return () => { active = false; };
  });

  const date = new Intl.DateTimeFormat('vi', { dateStyle: 'short', timeStyle: 'short' });
</script>

<section class="history" aria-label="Lịch sử đọc">
  <header class="heading">
    <div><h1>Lịch sử đọc</h1></div>
    {#if $readingHistory.length}<input type="search" bind:value={query} placeholder="Tìm truyện đã đọc…" aria-label="Tìm truyện đã đọc" />{/if}
  </header>
  {#if $readingHistory.length}
    <nav class="history-filter" aria-label="Lọc lịch sử">
      {#each groups as group}
        <button class="button subtle" type="button" aria-pressed={filter === group.key} onclick={() => filter = group.key}>{group.label}</button>
      {/each}
    </nav>
  {/if}
  {#if loading && $readingHistory.length}
    <Skeleton variant="covers" />
  {:else if visible.length}
    <ul class="history-grid">
      {#each visible as entry (historyKey(entry))}
        {@const book = entry.kind === 'library' ? books.get(entry.id) : undefined}
        <li>
          <button class="history-card" type="button" onclick={() => onOpen(entry)} aria-label={'Đọc tiếp ' + entry.title}>
            <BookCover title={book?.title ?? entry.title} id={book?.id} url={entry.kind === 'vbook' ? entry.cover : book?.cover_url} />
            <div class="history-meta">
              <strong>{book?.title ?? entry.title}</strong>
              {#if entry.chapter}<span>{entry.chapter}</span>{/if}
              <small>{entry.kind === 'vbook' ? entry.source : 'Thư viện'} · {date.format(entry.time)}</small>
            </div>
          </button>
          <button class="clear-entry" type="button" aria-label={'Xóa khỏi lịch sử: ' + entry.title} title="Xóa khỏi lịch sử" onclick={() => forgetReading(entry)}>×</button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">{$readingHistory.length ? 'Không tìm thấy truyện.' : 'Truyện bạn đã đọc sẽ hiện ở đây.'}</p>
  {/if}
</section>

<style>
  .history { display: grid; gap: 14px; }
  .history .heading { margin-bottom: 0; }
  .history-filter { display: flex; gap: 6px; flex-wrap: wrap; }
  .history-filter button[aria-pressed="true"] { color: var(--accent); background: var(--selection); }
  .history-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--reader-card-width)), 1fr)); gap: clamp(10px, 2vw, 22px); list-style: none; padding: 0; margin: 0; }
  .history-grid li { min-width: 0; position: relative; }
  .history-card { display: grid; align-content: start; gap: 8px; min-height: 100%; width: 100%; padding: 8px; text-align: start; background: var(--sheet); }
  .history-meta { display: grid; min-width: 0; gap: 4px; padding: 2px 30px 3px 3px; overflow-wrap: anywhere; }
  .history-meta span, .history-meta small, .empty { color: var(--muted); }
  .clear-entry { position: absolute; bottom: 8px; inset-inline-end: 8px; width: 32px; min-height: 34px; padding: 0; font-size: 20px; }
</style>
