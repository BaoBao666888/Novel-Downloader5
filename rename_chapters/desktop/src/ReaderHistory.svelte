<script lang="ts">
  import BackButton from './BackButton.svelte';
  import ReaderTranslateButton from './ReaderTranslateButton.svelte';
  import { isPress } from './vbook-press';
  import BookCover from './BookCover.svelte';
  import Skeleton from './Skeleton.svelte';
  import { removeVBookReading, historyKey, onlineBookLanguage, vbookReading, type OnlineVisit } from './reader-history';
  import type { InstalledExtension } from './studio';
  import type { ReaderLabels } from './reader-translation';
  import { toast } from './toasts';

  let { onOpen, onAdd, onDownload, active = true, sources = [] }: {
    active?: boolean;
    sources?: InstalledExtension[];
    onOpen: (visit: OnlineVisit) => void;
    onAdd: (visit: OnlineVisit) => void;
    onDownload: (visit: OnlineVisit) => void;
  } = $props();
  let selected = $state<OnlineVisit | null>(null);
  let actionDialog: HTMLDialogElement;
  let confirmRemove = $state(false);
  let query = $state('');
  let translations = $state.raw(new Map<string, ReaderLabels>());
  const sourceLocales = $derived(new Map(sources.map(source => [source.id, source.locale])));
  const all = $derived($vbookReading?.history ?? []);
  const visible = $derived(all.filter(entry => {
    const label = translations.get(historyKey(entry));
    return [entry.title, entry.chapter, entry.source, label?.title, label?.chapter]
      .some(text => text?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  }));
  const labelEntries = $derived(all.map(entry => ({
    id: historyKey(entry), book: historyKey(entry), extension: entry.extension,
    language: onlineBookLanguage(entry, sourceLocales.get(entry.extension)),
    title: entry.title, chapter: entry.chapter,
  })));

  function showActions(entry: OnlineVisit) {
    selected = entry;
    confirmRemove = false;
    actionDialog.showModal();
  }

  function doAction(action: (visit: OnlineVisit) => void) {
    const entry = selected;
    actionDialog.close();
    if (entry) action(entry);
  }

  async function share(entry: OnlineVisit) {
    try {
      await navigator.clipboard.writeText(entry.url);
      toast('success', 'Đã sao chép liên kết.');
    } catch (cause) { toast('error', String(cause)); }
  }

  async function forget(entry: OnlineVisit) {
    try {
      await removeVBookReading(entry, false);
      toast('success', 'Đã xóa khỏi lịch sử.');
    } catch (cause) { toast('error', String(cause)); }
  }

  const date = new Intl.DateTimeFormat('vi', { dateStyle: 'short', timeStyle: 'short' });
</script>

<section class="history" aria-label="Lịch sử">
  <header class="heading">
    <h1>Lịch sử</h1>
    <div class="history-heading-tools">
      {#if all.length}<input type="search" bind:value={query} placeholder="Tìm trong lịch sử…" aria-label="Tìm trong lịch sử" />{/if}
      <ReaderTranslateButton {active} {labelEntries} kind="discovery" onLabels={values => { translations = values; }} />
    </div>
  </header>
  {#if !$vbookReading}
    <Skeleton variant="covers" />
  {:else if visible.length}
    <ul class="history-grid">
      {#each visible as entry (historyKey(entry))}
        {@const label = translations.get(historyKey(entry))}
        <li oncontextmenu={event => { event.preventDefault(); showActions(entry); }}>
          <button class="history-card" type="button" onclick={() => onOpen(entry)} aria-label={'Mở ' + entry.title}>
            <BookCover title={entry.title} url={entry.cover} referer={entry.url} extensionId={entry.extension} />
            <div class="history-meta">
              <strong class="reader-card-title" title={(label?.title ?? entry.title)}>{(label?.title ?? entry.title)}</strong>
              <span class="reader-card-title" title={(label?.chapter ?? entry.chapter)}>{(label?.chapter ?? entry.chapter) || (entry.contentType === 'news' ? 'Tin tức' : entry.contentType === 'forum' ? 'Diễn đàn' : 'Chưa đọc')}</span>
              <small class="reader-card-title" title={entry.source}>{entry.source}{entry.time ? ' · ' + date.format(entry.time) : ''}</small>
            </div>
          </button>
          <button class="book-info-trigger history-info" type="button" aria-haspopup="dialog"
            aria-label={'Thao tác với ' + entry.title} title="Thông tin và thao tác"
            onclick={() => showActions(entry)}><span aria-hidden="true">i</span></button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">{$vbookReading.history.length ? 'Không tìm thấy kết quả.' : 'Nội dung vBook đã xem sẽ hiện ở đây trong 30 ngày.'}</p>
  {/if}
</section>



<dialog class="history-action-dialog" bind:this={actionDialog} aria-labelledby="history-actions-title">
  <h2 id="history-actions-title">{confirmRemove ? 'Xóa khỏi lịch sử?' : (selected && (translations.get(historyKey(selected))?.title ?? selected.title))}</h2>
  {#if confirmRemove}
    <p>{selected?.title}</p>
    {#if !isPress(selected?.contentType)}<p>Mục lục, chương đã tải và ảnh đã lưu của truyện sẽ bị xóa.</p>{/if}
    <div class="dialog-actions">
      <BackButton onclick={() => { confirmRemove = false; }} />
      <button class="button primary" type="button" onclick={() => doAction(forget)}>Xóa</button>
    </div>
  {:else}
    <div class="history-actions">
      {#if !isPress(selected?.contentType)}
      <button class="button" type="button" onclick={() => doAction(onAdd)}>Thêm vào thư viện</button>
      <button class="button" type="button" onclick={() => doAction(onDownload)}>Tải xuống</button>
      {/if}
      <button class="button" type="button" onclick={() => doAction(share)}>Chia sẻ</button>
      <button class="button" type="button" onclick={() => confirmRemove = true}>Xóa khỏi lịch sử</button>
    </div>
    <div class="dialog-actions"><button class="button" type="button" onclick={() => actionDialog.close()}>Đóng</button></div>
  {/if}
</dialog>

<style>
  .history { display: grid; gap: 14px; }
  .history .heading { flex-direction: row; align-items: center; flex-wrap: wrap; margin-bottom: 0; }
  .history .heading h1 { white-space: nowrap; }
  .history-heading-tools { margin-inline-start: auto; display: flex; align-items: center; justify-content: flex-end; gap: .55rem; min-width: 0; }
  .history-heading-tools input { width: min(340px, 42vw); min-width: 110px; }
  .history-action-dialog { width: min(390px, calc(100vw - 32px)); }
  .history-action-dialog h2 { margin-block-end: 16px; overflow-wrap: anywhere; }
  .history-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--reader-card-width)), 1fr)); gap: clamp(10px, 2vw, 22px); list-style: none; padding: 0; margin: 0; }
  .history-grid li { min-width: 0; position: relative; }
  .history-card { display: grid; align-content: start; gap: 8px; min-height: 100%; width: 100%; padding: 8px; text-align: start; background: var(--sheet); }
  .history-meta { display: grid; min-width: 0; gap: 4px; padding: 2px 30px 3px 3px; overflow-wrap: anywhere; }
  .history-meta span, .history-meta small, .empty { color: var(--muted); }
  .history-info { position: absolute; inset-block-start: 10px; inset-inline-end: 10px; }
  .history-actions { display: grid; gap: 8px; }
  .history-actions .button { justify-content: start; text-align: start; }
</style>
