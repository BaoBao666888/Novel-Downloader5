<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import { extensionsForUrl } from "./vbook-url";
  import BackButton from './BackButton.svelte';
  import WikiTitleComparisonPanel from './WikiTitleComparison.svelte';
  import WikiChapterEditor from './WikiChapterEditor.svelte';
  import BookCover from './BookCover.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import Skeleton from './Skeleton.svelte';
  import { observeToast } from './toast-effect.svelte';
  import { toast } from './toasts';
  import {
    applyWikiCheckedCount, compareWikiChapterTitles, type WikiTitleComparison,
    cancelWikiSync,
    discardWikiDetailBatch,
    getUploadRuntimeStatus, getUploadSessionStatus, checkUploadSession,
    loadWikiWorks, listWikiChapters, previewWikiChapter, checkWikiChapterBatch, saveWikiChapterBatch,
    type WikiChapterCheckStatus,
    listWikiChapterDrafts, storeWikiChapterDraft, removeWikiChapterDrafts,
    exportWikiChapterDrafts, importWikiChapterDrafts,
    type WikiChapterDraft, type WikiChapterLink, type WikiChapterPage, type WikiChapterPreview,
    refreshWikiBookDetail,
    removeLocalWikiWorks,
    runWikiDetailBatch,
    sharedBrowserOpen,
    syncWikiWorks,
    updateWikiBookMeta,
    vbookGetSnapshot, vbookToc, type InstalledExtension, type VBookTocItem,
    type WikiBatchKind,
    type WikiDetailProgress,
    type WikiWork,
    type WikiWorks,
  } from './studio';

  type SortMode = 'recent' | 'oldest' | 'title' | 'chapters' | 'views' | 'rating';
  type ScopeFilter = 'all' | 'changed' | 'local' | 'notes' | 'links';

  let {
    active: tabActive = true,
    onAccountSettings, onRecover, recoveredWiki,
    onUploadBook,
  }: {
    active?: boolean;
    onAccountSettings: () => void;
    onRecover: () => void;
    recoveredWiki?: { account: string };
    onUploadBook?: (book: { account: string; title: string; url: string }) => void;
  } = $props();

  let account = $state('');
  let accountDraft = $state('');
  let address = $state('');
  let view = $state<WikiWorks | null>(null);
  let busy = $state<'load' | 'import' | 'sync' | 'remove' | 'open' | 'detail' | 'detail-batch' | 'discard-batch' | 'apply-count' | 'compare-source' | 'compare-titles' | 'save' | null>(null);
  let stopping = $state(false);
  let error = $state('');
  let notice = $state('');
  let scope = $state<ScopeFilter>('all');
  let statusFilter = $state('all');
  let sortBy = $state<SortMode>('recent');
  let query = $state('');
  let page = $state(0);
  let selected = $state(new Set<string>());
  let confirm: HTMLDialogElement;
  let detailDialog: HTMLDialogElement;
  let detailRowId = $state<string | null>(null);
  let draftNotes = $state('');
  let draftLinks = $state('');
  let batchDialog: HTMLDialogElement;
  let sourceDialog: HTMLDialogElement;
  let urlDialog: HTMLDialogElement;
  let filtersDialog: HTMLDialogElement;
  let countDialog: HTMLDialogElement;
  let menu: HTMLDivElement;
  let menuRow = $state<WikiWork | null>(null);
  let compareDialog: HTMLDialogElement;
  let chaptersDialog: HTMLDialogElement;
  let chapterEditor: ReturnType<typeof WikiChapterEditor>;
  let chapterContent: HTMLDivElement;
  let requestedStart = 0;
  let chapterListScroll = 0;
  let chapterBook = $state.raw<WikiWork>();
  let chapters = $state.raw<WikiChapterPage>();
  let wikiChapter = $state.raw<WikiChapterLink>();
  let chapterPreview = $state.raw<WikiChapterPreview>();
  let chapterQuery = $state('');
  let chapterPending = $state(false);
  let chapterError = $state('');
  let chapterBatch: HTMLDialogElement;
  let chapterDrafts = $state.raw<WikiChapterDraft[]>([]);
  let loadingDrafts = $state(false);
  let removingDraft = $state(false);
  let transferringDrafts = $state(false);
  let draftConfirmation = $state.raw<{ action: 'save' | 'discard'; urls: string[] }>();
  let selectedDraftUrls = $state.raw(new Set<string>());
  const selectedDrafts = $derived(chapterDrafts.filter(draft => selectedDraftUrls.has(draft.chapter.url)));
  const allDraftsSelected = $derived(chapterDrafts.length > 0 && selectedDrafts.length === chapterDrafts.length);
  let savingDrafts = $state(false);
  let checkingDrafts = $state(false);
  let stoppingDrafts = $state(false);
  let draftChecks = $state.raw(new Map<string, WikiChapterCheckStatus>());
  const draftBusy = $derived(savingDrafts || checkingDrafts || removingDraft || transferringDrafts);
  const draftCheckLabel: Record<WikiChapterCheckStatus, string> = {
    ready: 'Có thể lưu', already_saved: 'Đã khớp', conflict: 'Cần đối chiếu',
  };
  let draftResult = $state('');
  let failedDraft = $state<{ chapter_url: string; message: string } | null>(null);

  async function readChapterDrafts(book: WikiWork) {
    loadingDrafts = true;
    try {
      chapterDrafts = await listWikiChapterDrafts(account.trim(), book.id);
    } catch (cause) {
      toast('error', 'Chưa mở được bản nháp. ' + String(cause));
    } finally {
      loadingDrafts = false;
    }
  }

  async function queueChapterDraft(draft: WikiChapterDraft) {
    if (!chapterBook) return;
    chapterDrafts = await storeWikiChapterDraft(account.trim(), chapterBook.id, draft);
    forgetDraftChecks([draft.chapter.url]);
    if (failedDraft?.chapter_url === draft.chapter.url) failedDraft = null;
  }

  function forgetDraftChecks(urls: string[]) {
    draftChecks = new Map([...draftChecks].filter(([url]) => !urls.includes(url)));
  }

  function forgetChapterDrafts(urls: string[]) {
    forgetDraftChecks(urls);
    chapterDrafts = chapterDrafts.filter(item => !urls.includes(item.chapter.url));
    selectedDraftUrls = new Set([...selectedDraftUrls].filter(url => !urls.includes(url)));
    if (failedDraft && urls.includes(failedDraft.chapter_url)) failedDraft = null;
  }

  function confirmDraftAction(action: 'save' | 'discard', urls = selectedDrafts.map(draft => draft.chapter.url)) {
    if (!draftBusy && !draftConfirmation && urls.length) draftConfirmation = { action, urls };
  }

  async function removeChapterDrafts() {
    const book = chapterBook;
    const confirmation = draftConfirmation;
    if (!book || draftBusy || confirmation?.action !== 'discard') return;
    removingDraft = true;
    draftResult = '';
    try {
      await removeWikiChapterDrafts(account.trim(), book.id, confirmation.urls);
      forgetChapterDrafts(confirmation.urls);
      draftConfirmation = undefined;
      draftResult = 'Đã bỏ ' + quantity.format(confirmation.urls.length) + ' bản nháp.';
    } catch (cause) {
      toast('error', String(cause));
    } finally {
      removingDraft = false;
    }
  }

  async function transferChapterDrafts(importing: boolean) {
    const book = chapterBook;
    if (!book || draftBusy || draftConfirmation) return;
    transferringDrafts = true;
    try {
      if (importing) {
        const result = await importWikiChapterDrafts(account.trim(), book.id);
        if (result) {
          const previousUrls = new Set(chapterDrafts.map(draft => draft.chapter.url));
          selectedDraftUrls = new Set(result.drafts.map(draft => draft.chapter.url)
            .filter(url => !previousUrls.has(url) || selectedDraftUrls.has(url)));
          chapterDrafts = result.drafts;
          const added = 'Đã nhập ' + quantity.format(result.added) + ' bản nháp.';
          draftResult = result.kept ? added + ' Giữ ' + quantity.format(result.kept) + ' bản đã có.' : added;
        }
      } else {
        const count = await exportWikiChapterDrafts(account.trim(), book.id);
        if (count !== null) toast('success', 'Đã xuất ' + quantity.format(count) + ' bản nháp.');
      }
    } catch (cause) {
      toast('error', String(cause));
    } finally {
      transferringDrafts = false;
    }
  }

  function openChapterEditor(item: WikiChapterLink) {
    if (!chapterBook) return;
    chapterEditor.open(account.trim(), chapterBook, item, chapterDrafts.find(draft => draft.chapter.url === item.url));
  }

  function selectDraft(url: string, selected: boolean) {
    const next = new Set(selectedDraftUrls);
    if (selected) next.add(url);
    else next.delete(url);
    selectedDraftUrls = next;
  }

  function selectAllDrafts(selected: boolean) {
    selectedDraftUrls = new Set(selected ? chapterDrafts.map(draft => draft.chapter.url) : []);
  }

  function showChapterBatch() {
    draftConfirmation = undefined;
    selectAllDrafts(true);
    chapterBatch.showModal();
  }

  async function checkChapterDrafts() {
    const book = chapterBook;
    if (!book || draftBusy || draftConfirmation || !selectedDrafts.length) return;
    const urls = selectedDrafts.map(draft => draft.chapter.url);
    checkingDrafts = true;
    failedDraft = null;
    draftResult = '';
    forgetDraftChecks(urls);
    try {
      const report = await checkWikiChapterBatch(account.trim(), book.id, urls);
      draftChecks = new Map([...draftChecks, ...report.rows.map(row => [row.chapter_url, row.status] as const)]);
      failedDraft = report.failure;
      const count = 'Đã kiểm tra ' + quantity.format(report.rows.length) + ' chương.';
      draftResult = report.canceled ? 'Đã dừng. ' + count : count;
    } catch (cause) {
      draftResult = String(cause);
    } finally {
      checkingDrafts = false;
    }
  }

  async function saveChapterDrafts() {
    const book = chapterBook;
    if (!book || draftBusy || draftConfirmation?.action !== 'save') return;
    const chapterUrls = draftConfirmation.urls;
    draftConfirmation = undefined;
    savingDrafts = true;
    failedDraft = null;
    draftResult = '';
    forgetDraftChecks(chapterUrls);
    try {
      const report = await saveWikiChapterBatch(account.trim(), book.id, chapterUrls);
      if (report.local_warning) toast('warning', report.local_warning);
      else forgetChapterDrafts(report.saved);
      failedDraft = report.failure;
      const saved = 'Đã lưu ' + quantity.format(report.saved.length) + ' chương.';
      draftResult = report.canceled ? 'Đã dừng. ' + saved : saved;
      if (wikiChapter && report.saved.includes(wikiChapter.url)) void readChapter(wikiChapter);
    } catch (cause) {
      draftResult = String(cause);
    } finally {
      savingDrafts = false;
    }
  }

  async function stopDraftOperation() {
    if (stoppingDrafts) return;
    stoppingDrafts = true;
    try {
      await cancelWikiSync();
    } catch (cause) {
      draftResult = String(cause);
    } finally {
      stoppingDrafts = false;
    }
  }
  const wikiChapterRows = $derived.by(() => {
    const search = chapterQuery.trim().toLocaleLowerCase('vi');
    return chapters?.rows.filter(item => !search || item.title.toLocaleLowerCase('vi').includes(search)
      || String(item.number) === search) ?? [];
  });
  let sourceChoices = $state<{ url: string; ext: InstalledExtension }[]>([]);
  let sourceChoice = $state(0);
  let sourceResult = $state.raw<{ count: number; from: number; excerpt: VBookTocItem[]; titles: string[] }>();
  let titleComparison = $state.raw<WikiTitleComparison>();
  let sourceError = $state('');
  let batchKind = $state<WikiBatchKind>('detail');
  const modeLabels: Record<WikiBatchKind, string> = {
    detail: 'Tải chi tiết', count: 'So số chương', volumes: 'Quét tên quyển',
  };
  const completionLabels: Record<WikiBatchKind, string> = {
    detail: 'Đã tải xong chi tiết.', count: 'Đã kiểm tra số chương.', volumes: 'Đã quét tên quyển.',
  };
  const quantity = new Intl.NumberFormat('vi');

  let discardDialog: HTMLDialogElement;
  let detailScope = $state<'filtered' | 'all'>('all');
  let missingSummaryOnly = $state(true);
  let runningProgress = $state<WikiDetailProgress | null>(null);


  const active = $derived(view?.account === account.trim() ? view : null);
  const local = $derived(active?.rows.filter(row => row.local_only) ?? []);
  const differences = $derived(active?.rows.filter(hasDifference).length ?? 0);
  const hasLinks = $derived(active?.rows.some(row => row.url) ?? false);
  const selectedScopeLabel = $derived(scope === 'notes' ? 'Có ghi chú' : scope === 'links' ? 'Có link nguồn' : '');

  const statusOptions = $derived.by(() => {
    const set = new Set<string>();
    for (const row of active?.rows ?? []) {
      if (row.status) set.add(row.status);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  });
  const detailRow = $derived(
    detailRowId ? (active?.rows.find((row) => row.id === detailRowId) ?? null) : null,
  );

  const matches = $derived.by(() => {
    const search = query.trim().toLocaleLowerCase();
    const list = (active?.rows ?? []).filter((row) => {
      if (scope === 'changed' && !hasDifference(row)) return false;
      if (scope === 'local' && !row.local_only) return false;
      if (scope === 'notes' && !row.notes.trim()) return false;
      if (scope === 'links' && !row.extra_links.length) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!search) return true;
      return (
        row.title.toLocaleLowerCase().includes(search) ||
        row.id.toLocaleLowerCase().includes(search) ||
        row.author.toLocaleLowerCase().includes(search) ||
        row.notes.toLocaleLowerCase().includes(search) ||
        row.summary.toLocaleLowerCase().includes(search) ||
        row.tags.some((tag) => tag.toLocaleLowerCase().includes(search)) ||
        row.volumes.some(volume => volume.toLocaleLowerCase().includes(search))
      );
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return (a.updated_ts || 0) - (b.updated_ts || 0);
        case 'title':
          return a.title.localeCompare(b.title, 'vi');
        case 'chapters':
          return (b.chapter_count ?? -1) - (a.chapter_count ?? -1);
        case 'views':
          return (b.views ?? -1) - (a.views ?? -1);
        case 'rating':
          return (b.rating ?? -1) - (a.rating ?? -1);
        case 'recent':
        default:
          return (b.updated_ts || 0) - (a.updated_ts || 0);
      }
    });
    return sorted;
  });

  const pageSize = 40;
  const pages = $derived(Math.max(1, Math.ceil(matches.length / pageSize)));
  const clampedPage = $derived(Math.min(page, pages - 1));
  const displayed = $derived(matches.slice(clampedPage * pageSize, (clampedPage + 1) * pageSize));
  const removal = $derived(local.filter((row) => selected.has(row.id)));

  const batchTargets = $derived((detailScope === 'filtered' ? matches : active?.rows ?? [])
    .filter(row => row.url && (batchKind !== 'detail' || !missingSummaryOnly || !row.summary)));
  const progress = $derived(busy === 'detail-batch'
    ? runningProgress ?? active?.detail_batch
    : active?.detail_batch);

  onMount(() => {
    const subscription = listen<WikiDetailProgress>('wiki-detail-batch', ({ payload }) => {
      if (busy === 'detail-batch' && payload.account === account.trim()) runningProgress = payload;
    }).catch(() => undefined);
    return () => { void subscription.then(unlisten => unlisten?.()); };
  });

  $effect(() => {
    if (!tabActive) return;
    let live = true;
    void (async () => {
      if (untrack(() => account.trim() || busy)) return;
      let { verifiedAccount } = await getUploadRuntimeStatus();
      if (!verifiedAccount && live && (await getUploadSessionStatus()).readable && live) {
        const result = await checkUploadSession();
        if (result.authenticated) verifiedAccount = result.account;
      }
      if (live && !account.trim() && !busy && verifiedAccount) {
        account = verifiedAccount;
        await refresh();
      }
    })().catch(cause => { if (live) error = String(cause); });
    return () => { live = false; };
  });

  function hasDifference(row: WikiWork) {
    return row.checked_chapters !== null && row.checked_chapters !== row.chapter_count;
  }

  function difference(row: WikiWork) {
    if (row.checked_chapters === null || row.chapter_count === null) return '';
    const delta = row.checked_chapters - row.chapter_count;
    return (delta < 0 ? '−' : '+') + quantity.format(Math.abs(delta));
  }

  function browseScope(next: ScopeFilter) {
    scope = next;
    page = 0;
  }

  async function openMenu(event: MouseEvent, row: WikiWork | null = null) {
    event.preventDefault();
    if (busy) return;
    const trigger = event.currentTarget as HTMLElement;
    const rect = trigger.getBoundingClientRect();
    menuRow = row;
    if (menu.matches(':popover-open')) menu.hidePopover();
    await tick();
    if (!tabActive) return;
    menu.showPopover();
    const bounds = menu.getBoundingClientRect();
    const x = event.type === 'contextmenu' ? event.clientX : rect.right - bounds.width;
    const y = event.type === 'contextmenu' ? event.clientY : rect.bottom + 5;
    menu.style.left = Math.max(8, Math.min(x, innerWidth - bounds.width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, innerHeight - bounds.height - 8)) + 'px';
    menu.querySelector('button')?.focus();
  }

  function menuKeys(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const buttons = [...menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(index + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length]?.focus();
  }

  function menuAction(action: () => unknown) {
    menu.hidePopover();
    action();
  }

  function resetFilter() {
    selected = new Set();
    page = 0;
    query = '';
    scope = 'all';
    statusFilter = 'all';
  }

  async function run(operation: NonNullable<typeof busy>, action: () => Promise<void>) {
    if (busy) return;
    busy = operation;
    error = '';
    notice = '';
    try {
      await action();
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
      stopping = false;
    }
  }

  function chooseAccount() {
    accountDraft = account;
    sourceDialog.showModal();
  }

  function openAccount(sync: boolean) {
    account = accountDraft.trim();
    if (!account) return;
    if (sync) void fullSync();
    else void refresh();
  }

  function refresh() {
    return run('load', async () => {
      view = await loadWikiWorks(account.trim());
      resetFilter();
      if (sourceDialog.open) sourceDialog.close();
    });
  }

  function importCache() {
    if (sourceDialog.open) sourceDialog.close();
    onRecover();
  }

  let appliedRecovery: { account: string } | undefined;
  $effect(() => {
    if (!tabActive || !recoveredWiki || appliedRecovery === recoveredWiki || busy) return;
    appliedRecovery = recoveredWiki;
    account = recoveredWiki.account;
    void refresh();
  });

  function fullSync() {
    return run('sync', async () => {
      if (sourceDialog.open) sourceDialog.close();
      const next = await syncWikiWorks(account.trim());
      view = next;
      resetFilter();
      const extra = next.rows.filter((row) => row.local_only).length;
      scope = extra ? 'local' : 'all';
      notice = extra
        ? `Đã tải đủ ${next.server_count} truyện từ Works. Có ${extra} truyện chỉ còn trên máy.`
        : `Đã tải đủ ${next.server_count} truyện từ Works.`;
    });
  }

  function openBatch(kind: WikiBatchKind) {
    batchKind = kind;
    detailScope = matches.length < (active?.rows.length ?? 0) ? 'filtered' : 'all';
    missingSummaryOnly = true;
    batchDialog.showModal();
  }

  function refreshBatch(ids?: string[], kind?: WikiBatchKind) {
    if (ids && (!ids.length || !kind)) return;
    const currentKind = kind ?? active?.detail_batch?.kind ?? 'detail';
    const who = account.trim();
    if (batchDialog.open) batchDialog.close();
    runningProgress = ids
      ? { account: who, kind: currentKind, total: ids.length, remaining: ids.length, failed: 0, current_title: null }
      : null;
    return run('detail-batch', async () => {
      try {
        view = await runWikiDetailBatch(who, ids, kind);
      } catch (cause) {
        view = await loadWikiWorks(who).catch(() => view);
        throw cause;
      } finally {
        runningProgress = null;
      }
      if (!view?.detail_batch) notice = completionLabels[currentKind];
    });
  }

  function runForBook(book: WikiWork, kind: WikiBatchKind) {
    if (detailDialog.open) detailDialog.close();
    void refreshBatch([book.id], kind);
  }

  function applyCount() {
    const book = detailRow;
    countDialog.close();
    const count = book?.checked_chapters;
    if (!book || count == null) return;
    return run('apply-count', async () => {
      view = await applyWikiCheckedCount(account.trim(), book.id, count);
      notice = 'Đã cập nhật số chương trên máy.';
    });
  }

  function discardBatch() {
    discardDialog.close();
    return run('discard-batch', async () => {
      view = await discardWikiDetailBatch(account.trim());
      notice = 'Đã bỏ các tác phẩm còn chờ.';
    });
  }

  async function cancel() {
    stopping = true;
    try {
      await cancelWikiSync();
    } catch (cause) {
      stopping = false;
      error = String(cause);
    }
  }

  function toggle(id: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    selected = next;
  }

  function remove() {
    confirm.close();
    const ids = removal.map((row) => row.id);
    return run('remove', async () => {
      view = await removeLocalWikiWorks(account.trim(), ids);
      resetFilter();
      notice = `Đã xóa ${ids.length} truyện khỏi danh sách trên máy.`;
    });
  }

  function openInBrowser(link: string, title?: string) {
    const target = link.trim() || 'https://wikicv.org/';
    return run('open', async () => {
      if (detailDialog.open) detailDialog.close();
      if (sourceDialog.open) sourceDialog.close();
      if (urlDialog.open) urlDialog.close();
      await sharedBrowserOpen(target, title ?? 'Wikidich', false, true);
      notice = `Đã mở ${target} trong trình duyệt chung.`;
    });
  }

  function openDetail(row: WikiWork) {
    detailRowId = row.id;
    draftNotes = row.notes;
    draftLinks = row.extra_links.join('\n');
    detailDialog?.showModal();
  }

  function saveDetailMeta() {
    if (!detailRow) return;
    const links = draftLinks
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
    const id = detailRow.id;
    return run('save', async () => {
      view = await updateWikiBookMeta(account.trim(), id, draftNotes, links);
      notice = 'Đã lưu ghi chú và link nguồn.';
    });
  }

  function openChapters(book: WikiWork) {
    chapterBook = book;
    chapters = undefined;
    wikiChapter = undefined;
    chapterQuery = '';
    draftResult = '';
    failedDraft = null;
    chapterDrafts = [];
    draftChecks = new Map();
    chaptersDialog.showModal();
    void readChapterDrafts(book);
    void readChapters(0);
  }

  async function readChapters(start: number) {
    const book = chapterBook;
    if (!book || chapterPending) return;
    requestedStart = start;
    chapterListScroll = 0;
    chapterContent.scrollTop = 0;
    chapterError = '';
    chapterPending = true;
    try {
      chapters = await listWikiChapters(account.trim(), book.id, start);
    } catch (cause) {
      chapterError = String(cause);
    } finally {
      chapterPending = false;
    }
  }

  async function readChapter(item: WikiChapterLink) {
    const book = chapterBook;
    if (!book || chapterPending) return;
    if (wikiChapter?.url !== item.url) chapterListScroll = chapterContent.scrollTop;
    chapterContent.scrollTop = 0;
    wikiChapter = item;
    chapterPreview = undefined;
    chapterError = '';
    chapterPending = true;
    try {
      chapterPreview = await previewWikiChapter(account.trim(), book.id, item.url);
    } catch (cause) {
      chapterError = String(cause);
    } finally {
      chapterPending = false;
    }
  }

  function openFromChapterList(edit = false) {
    const book = chapterBook;
    const item = wikiChapter;
    const url = item?.url ?? book?.url;
    if (!url) return;
    chaptersDialog.close();
    void openInBrowser(edit ? url + '/chinh-sua' : url, item?.title || book?.title);
  }

  function openSourceComparison() {
    const book = detailRow;
    if (!book) return;
    sourceResult = undefined;
    titleComparison = undefined;
    sourceError = '';
    sourceChoices = [];
    sourceChoice = 0;
    compareDialog.showModal();
    void run('compare-source', async () => {
      const sources = (await vbookGetSnapshot()).installed.filter(ext => ext.scripts.toc);
      sourceChoices = book.extra_links.flatMap(link => {
        try {
          const url = new URL(link);
          if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return [];
          return extensionsForUrl(url, sources).map(ext => ({ url: url.href, ext }));
        } catch { return []; }
      });
    });
  }

  function compareSource() {
    const book = detailRow;
    const choice = sourceChoices[sourceChoice];
    if (!book || !choice) return;
    sourceError = '';
    sourceResult = undefined;
    titleComparison = undefined;
    void run('compare-source', async () => {
      try {
        const items = await vbookToc(choice.ext.id, choice.url);
        const chapters = items.filter(item => item.item_type !== 'section' && item.url);
        if (!chapters.length) {
          sourceError = 'Nguồn chưa trả về mục lục.';
          return;
        }
        const from = book.chapter_count === null ? 0 : Math.max(0, Math.min(chapters.length, book.chapter_count) - 2);
        sourceResult = { count: chapters.length, from, excerpt: chapters.slice(from, from + 7), titles: chapters.map(chapter => chapter.name) };
      } catch (cause) {
        sourceError = String(cause);
      }
    });
  }

  function compareTitles() {
    const book = detailRow;
    const titles = sourceResult?.titles;
    if (!book?.url || !titles) return;
    titleComparison = undefined;
    sourceError = '';
    void run('compare-titles', async () => {
      try {
        titleComparison = await compareWikiChapterTitles(account.trim(), book.id, titles);
      } catch (cause) {
        sourceError = String(cause);
      }
    });
  }

  function refreshDetail() {
    if (!detailRow) return;
    const id = detailRow.id;
    return run('detail', async () => {
      view = await refreshWikiBookDetail(account.trim(), id);
      notice = 'Đã cập nhật thông tin chi tiết mới từ Wikidich.';
    });
  }

  function triggerUpload(row: WikiWork) {
    if (!row.url || !onUploadBook) return;
    detailDialog?.close();
    onUploadBook({ account: account.trim(), title: row.title, url: row.url });
  }

  observeToast('error', () => error);
  observeToast(
    () => (busy === 'sync' ? 'progress' : 'success'),
    () => (busy === 'sync' ? 'Đang tải tác phẩm…' : notice),
  );
</script>

<section class="wiki-shelf" aria-labelledby="wiki-heading" aria-busy={busy === 'load' || busy === 'sync'}>
  <header class="wiki-heading">
    <div>
      <h1 id="wiki-heading">Tác phẩm</h1>
      {#if active}
        <p>{quantity.format(active.rows.length)} trên máy{active.server_count === null ? '' : ` · ${quantity.format(active.server_count)} trên Wikidich`}</p>
      {/if}
    </div>
    <div class="wiki-heading-actions">
      <button class="button icon-label wiki-account" type="button" disabled={busy !== null} onclick={chooseAccount}
        title={active?.account ? 'Đổi danh sách' : 'Mở danh sách đã lưu'}>
        <StudioIcon name="wikidich" size={17} /><span>{active?.account ? `@${active.account}` : 'Mở danh sách'}</span>
      </button>
      {#if busy === 'sync'}
        <button class="button icon-label" type="button" disabled={stopping} onclick={cancel}>
          <StudioIcon name="pause" size={17} /> Dừng
        </button>
      {:else if active}
        <button class="button primary icon-label" type="button" disabled={busy !== null} onclick={fullSync}
          title="Đồng bộ tác phẩm" aria-label="Đồng bộ tác phẩm"><StudioIcon name="refresh" size={17} /><span class="wide-label">Đồng bộ</span></button>
      {/if}
      <button class="studio-icon-btn" type="button" title="Thao tác danh sách" aria-label="Thao tác danh sách"
        aria-haspopup="menu" disabled={busy !== null} onclick={event => openMenu(event)}>
        <StudioIcon name="more" size={19} />
      </button>
    </div>
  </header>

  {#if progress}
    <section class="wiki-progress" aria-label="Tiến độ xử lý tác phẩm">
      <div class="wiki-progress-copy">
        <strong>{modeLabels[progress.kind]}{busy === 'detail-batch' ? '' : ' · Tạm dừng'}</strong>
        <span class="num">{progress.total - progress.remaining} / {progress.total}</span>
        <progress aria-label={modeLabels[progress.kind]} value={progress.total - progress.remaining} max={progress.total}></progress>
        {#if progress.current_title}
          <small title={progress.current_title}>{progress.current_title}</small>
        {:else if progress.failed}
          <small>{progress.failed} tác phẩm cần thử lại</small>
        {/if}
      </div>
      <div class="wiki-progress-actions">
        {#if busy === 'detail-batch'}
          <button class="button icon-label" type="button" disabled={stopping} onclick={cancel}>
            <StudioIcon name="pause" size={17} /> {stopping ? 'Đang tạm dừng…' : 'Tạm dừng'}
          </button>
        {:else}
          <button class="button primary icon-label" type="button" disabled={busy !== null} onclick={() => refreshBatch()}>
            <StudioIcon name="play" size={17} /> Tiếp tục
          </button>
          <button class="studio-icon-btn" type="button" title="Bỏ lượt đang dở" aria-label="Bỏ lượt đang dở"
            disabled={busy !== null} onclick={() => discardDialog.showModal()}><StudioIcon name="close" size={18} /></button>
        {/if}
      </div>
    </section>
  {/if}

  {#if active}
    <div class="wiki-toolbar">
      <label class="wiki-search">
        <StudioIcon name="search" size={18} />
        <input id="wiki-search-input" type="search" aria-label="Tìm tác phẩm" placeholder="Tìm tên, tác giả, văn án, tên quyển…"
          bind:value={query} oninput={() => { page = 0; }} />
      </label>
      <button class="button icon-label" type="button" onclick={() => filtersDialog.showModal()} aria-label="Lọc và sắp xếp"
        class:filter-active={statusFilter !== 'all' || sortBy !== 'recent' || !!selectedScopeLabel}>
        <StudioIcon name="sliders" size={17} /><span class="wide-label">Lọc</span>
      </button>
    </div>
    <nav class="wiki-scopes" aria-label="Phạm vi tác phẩm">
      <button type="button" aria-pressed={scope === 'all'} onclick={() => browseScope('all')}>Tất cả</button>
      {#if differences || scope === 'changed'}
        <button type="button" aria-pressed={scope === 'changed'} onclick={() => browseScope('changed')}>Chênh chương <small>{differences}</small></button>
      {/if}
      {#if local.length || scope === 'local'}
        <button type="button" aria-pressed={scope === 'local'} onclick={() => browseScope('local')}>Chỉ trên máy <small>{local.length}</small></button>
      {/if}
      {#if selectedScopeLabel}<button type="button" aria-pressed="true" onclick={() => browseScope('all')}>{selectedScopeLabel}<StudioIcon name="close" size={14} /></button>{/if}
    </nav>
  {/if}

  {#if busy === 'load' || (busy === 'sync' && !active)}
    <div class="wiki-loading"><Skeleton variant="covers" count={12} /></div>
  {:else if active && displayed.length}
    <ul class="wiki-cards" aria-label="Danh sách tác phẩm">
      {#each displayed as row (row.id)}
        <li class="wiki-card">
          <button id={`wiki-detail-btn-${row.id}`} class="wiki-book" type="button" aria-label={`Chi tiết ${row.title}`}
            disabled={busy !== null} onclick={() => openDetail(row)} oncontextmenu={event => openMenu(event, row)}>
            <BookCover title={row.title} url={row.cover_url ?? ''} />
            <span class="wiki-book-text">
              <strong class="reader-card-title" title={row.title}>{row.title}</strong>
              <small class="reader-card-title" title={row.author || row.status}>{row.author || row.status || ' '}</small>
              <span class="wiki-card-stats">
                <span>{row.chapter_count === null ? 'Chưa rõ số chương' : `${quantity.format(row.chapter_count)} chương`}</span>
                {#if hasDifference(row)}
                  <span class="chapter-delta" class:lower={row.chapter_count !== null && row.checked_chapters! < row.chapter_count}
                    title="Chênh số chương với Wikidich">{difference(row) || 'Đã kiểm tra'}</span>
                {:else if row.new_chapters}
                  <span class="chapter-delta" title="Chương mới đã đồng bộ">+{quantity.format(row.new_chapters)}</span>
                {/if}
              </span>
            </span>
          </button>
          {#if row.local_only}
            <label class="wiki-card-select">
              <input type="checkbox" aria-label={`Chọn ${row.title} để xóa khỏi máy`} checked={selected.has(row.id)}
                disabled={busy !== null} onchange={event => toggle(row.id, event.currentTarget.checked)} />
              <span>Chỉ trên máy</span>
            </label>
          {/if}
          <button class="book-info-trigger wiki-card-more" type="button" aria-haspopup="menu" aria-label={`Thao tác với ${row.title}`}
            title="Thao tác" disabled={busy !== null} onclick={event => openMenu(event, row)}><span aria-hidden="true">i</span></button>
        </li>
      {/each}
    </ul>
    {#if pages > 1 || removal.length}
      <footer class="wiki-pager">
        {#if pages > 1}
          <button class="studio-icon-btn" type="button" aria-label="Trang trước" disabled={clampedPage === 0} onclick={() => page = clampedPage - 1}>
            <StudioIcon name="back" size={17} />
          </button>
          <span>{clampedPage + 1} / {pages}</span>
          <button class="studio-icon-btn" type="button" aria-label="Trang sau" disabled={clampedPage + 1 === pages} onclick={() => page = clampedPage + 1}>
            <StudioIcon name="forward_nav" size={17} />
          </button>
        {/if}
        {#if removal.length}
          <button class="button icon-label wiki-remove" type="button" disabled={busy !== null} onclick={() => confirm.showModal()}>
            <StudioIcon name="trash" size={17} /> Xóa khỏi máy ({removal.length})
          </button>
        {/if}
      </footer>
    {/if}
  {:else}
    <div class="wiki-empty">
      <StudioIcon name="reader" size={32} />
      <h2>{active ? scope === 'changed' ? 'Chưa có chênh lệch số chương' : 'Không có tác phẩm phù hợp' : 'Chưa mở danh sách'}</h2>
      {#if !active}
        <button class="button primary icon-label" type="button" disabled={busy !== null} onclick={chooseAccount}>
          <StudioIcon name="library" size={17} /> Chọn tài khoản
        </button>
      {/if}
    </div>
  {/if}
</section>

<div class="wiki-menu" popover="auto" role="menu" tabindex="-1" aria-label="Thao tác Wikidich" bind:this={menu} onkeydown={menuKeys}>
  {#if menuRow}
    {@const row = menuRow}
    <button role="menuitem" type="button" onclick={() => menuAction(() => openDetail(row))}><StudioIcon name="info" size={17} /> Chi tiết</button>
    {#if row.url}
      <button role="menuitem" type="button" onclick={() => menuAction(() => openInBrowser(row.url ?? '', row.title))}><StudioIcon name="external" size={17} /> Mở trang</button>
      {#if onUploadBook}
        <button role="menuitem" type="button" onclick={() => menuAction(() => triggerUpload(row))}><StudioIcon name="plus" size={17} /> Đăng chương</button>
      {/if}
      <button role="menuitem" type="button" disabled={!!progress} onclick={() => menuAction(() => runForBook(row, 'count'))}><StudioIcon name="list" size={17} /> So số chương</button>
      <button role="menuitem" type="button" disabled={!!progress} onclick={() => menuAction(() => runForBook(row, 'volumes'))}><StudioIcon name="layers" size={17} /> Quét tên quyển</button>
    {/if}
    {#if row.local_only}
      <button role="menuitem" type="button" onclick={() => menuAction(() => { selected = new Set([row.id]); confirm.showModal(); })}><StudioIcon name="trash" size={17} /> Xóa khỏi máy…</button>
    {/if}
  {:else}
    {#if hasLinks}
      <button role="menuitem" type="button" disabled={!!progress} onclick={() => menuAction(() => openBatch('detail'))}><StudioIcon name="download" size={17} /> Tải chi tiết</button>
      <button role="menuitem" type="button" disabled={!!progress} onclick={() => menuAction(() => openBatch('count'))}><StudioIcon name="list" size={17} /> So số chương</button>
      <button role="menuitem" type="button" disabled={!!progress} onclick={() => menuAction(() => openBatch('volumes'))}><StudioIcon name="layers" size={17} /> Quét tên quyển</button>
    {/if}
    <button role="menuitem" type="button" onclick={() => menuAction(importCache)}><StudioIcon name="archive" size={17} /> Khôi phục dữ liệu…</button>
    <button role="menuitem" type="button" onclick={() => menuAction(() => urlDialog.showModal())}><StudioIcon name="external" size={17} /> Mở địa chỉ Wikidich…</button>
  {/if}
</div>

<dialog bind:this={sourceDialog} class="wiki-settings-dialog" aria-labelledby="wiki-source-title">
  <header class="wiki-detail-heading">
    <h2 id="wiki-source-title">Danh sách theo tài khoản</h2>
    <button class="studio-icon-btn" type="button" aria-label="Đóng" onclick={() => sourceDialog.close()}><StudioIcon name="close" size={18} /></button>
  </header>
  <form onsubmit={event => { event.preventDefault(); openAccount(false); }}>
    <label for="wiki-account">ID tài khoản</label>
    <input id="wiki-account" bind:value={accountDraft} disabled={busy !== null} maxlength="120" autocomplete="off" required />
    <footer class="dialog-actions">
      <button class="button" type="button" onclick={() => { sourceDialog.close(); onAccountSettings(); }}>Cài đặt phiên</button>
      <button class="button" type="submit" disabled={busy !== null || !accountDraft.trim()}>Mở danh sách</button>
      <button class="button primary icon-label" type="button" disabled={busy !== null || !accountDraft.trim()} onclick={() => openAccount(true)}>
        <StudioIcon name="refresh" size={17} /> Đồng bộ
      </button>
    </footer>
  </form>
</dialog>

<dialog bind:this={urlDialog} class="wiki-settings-dialog" aria-labelledby="wiki-url-title">
  <h2 id="wiki-url-title">Mở Wikidich</h2>
  <form onsubmit={event => { event.preventDefault(); void openInBrowser(address); }}>
    <label for="wiki-address">Địa chỉ</label>
    <input id="wiki-address" type="url" bind:value={address} placeholder="https://wikicv.org/" />
    <footer class="dialog-actions">
      <button class="button" type="button" onclick={() => urlDialog.close()}>Hủy</button>
      <button class="button primary icon-label" type="submit"><StudioIcon name="external" size={17} /> Mở trang</button>
    </footer>
  </form>
</dialog>

<dialog bind:this={filtersDialog} class="wiki-settings-dialog" aria-labelledby="wiki-filter-title">
  <h2 id="wiki-filter-title">Lọc và sắp xếp</h2>
  <div class="wiki-filter-fields">
    <label for="wiki-status-filter">Trạng thái</label>
    <select id="wiki-status-filter" bind:value={statusFilter} onchange={() => page = 0}>
      <option value="all">Tất cả trạng thái</option>
      {#each statusOptions as status (status)}<option value={status}>{status}</option>{/each}
    </select>
    <label for="wiki-scope-select">Phạm vi</label>
    <select id="wiki-scope-select" bind:value={scope} onchange={() => page = 0}>
      <option value="all">Tất cả tác phẩm</option><option value="changed">Chênh số chương</option>
      <option value="local">Chỉ trên máy</option><option value="notes">Có ghi chú</option><option value="links">Có link nguồn</option>
    </select>
    <label for="wiki-sort-select">Sắp xếp</label>
    <select id="wiki-sort-select" bind:value={sortBy} onchange={() => page = 0}>
      <option value="recent">Mới nhất</option><option value="oldest">Cũ nhất</option><option value="title">Tên A–Z</option>
      <option value="chapters">Nhiều chương nhất</option><option value="views">Lượt xem cao</option><option value="rating">Đánh giá cao</option>
    </select>
  </div>
  <footer class="dialog-actions">
    <button class="button" type="button" onclick={() => { statusFilter = 'all'; sortBy = 'recent'; browseScope('all'); }}>Đặt lại</button>
    <button class="button primary" type="button" onclick={() => filtersDialog.close()}>Xong</button>
  </footer>
</dialog>

<dialog bind:this={confirm} aria-labelledby="wiki-remove-title">
  <h2 id="wiki-remove-title">Xóa {removal.length} truyện khỏi danh sách trên máy?</h2>
  <p>Thao tác áp dụng cho cache Wikidich của Novel Studio.</p>
  <ul class="wiki-remove-list">
    {#each removal as row (row.id)}
      <li>{row.title} <small>({row.id})</small></li>
    {/each}
  </ul>
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => confirm.close()}>Hủy</button>
    <button class="button primary" type="button" onclick={remove}>Xác nhận xóa</button>
  </div>
</dialog>

<dialog bind:this={batchDialog} class="wiki-batch-dialog" aria-labelledby="wiki-batch-title">
  <h2 id="wiki-batch-title">{modeLabels[batchKind]}</h2>
  <form onsubmit={(event) => {
    event.preventDefault();
    void refreshBatch(batchTargets.map(row => row.id), batchKind);
  }}>
    <label for="wiki-batch-scope">Phạm vi</label>
    <select id="wiki-batch-scope" bind:value={detailScope}>
      <option value="all">Toàn bộ danh sách</option>
      <option value="filtered">Kết quả đang lọc</option>
    </select>
    {#if batchKind === 'detail'}
      <label class="wiki-batch-missing">
        <input type="checkbox" class="preference-switch" role="switch" bind:checked={missingSummaryOnly} />
        Chỉ tác phẩm chưa có văn án
      </label>
    {/if}
    <p aria-live="polite">{batchTargets.length} tác phẩm đã chọn.</p>
    <footer class="dialog-actions">
      <button class="button" type="button" onclick={() => batchDialog.close()}>Hủy</button>
      <button class="button primary icon-label" type="submit" disabled={!batchTargets.length || busy !== null}>
        <StudioIcon name="play" size={17} /> Bắt đầu
      </button>
    </footer>
  </form>
</dialog>

<dialog bind:this={discardDialog} aria-labelledby="wiki-discard-title">
  <h2 id="wiki-discard-title">Bỏ lượt đang dở?</h2>
  <p>Kết quả đã lưu vẫn có trong danh sách.</p>
  <footer class="dialog-actions">
    <button class="button" type="button" onclick={() => discardDialog.close()}>Quay lại</button>
    <button class="button primary" type="button" onclick={discardBatch}>Bỏ lượt tải</button>
  </footer>
</dialog>

<dialog class="wiki-source-comparison" bind:this={compareDialog} aria-labelledby="wiki-comparison-title"
  oncancel={event => { if (busy === 'compare-source' || busy === 'compare-titles') event.preventDefault(); }}>
  <header class="comparison-header">
    <div><h2 id="wiki-comparison-title">Đối chiếu nguồn</h2><small>{detailRow?.title}</small></div>
    <button type="button" class="studio-icon-btn" aria-label="Đóng" disabled={busy === 'compare-source' || busy === 'compare-titles'} onclick={() => compareDialog.close()}><StudioIcon name="close" /></button>
  </header>
  {#if busy === 'compare-source'}
    <Skeleton variant="lines" />
  {:else if !sourceChoices.length}
    <p>Chưa có nguồn đã cài hỗ trợ mục lục cho các link của truyện này.</p>
  {:else}
    <label class="comparison-source">Link nguồn
      <select bind:value={sourceChoice} disabled={busy === 'compare-titles'} onchange={() => { sourceResult = undefined; titleComparison = undefined; sourceError = ''; }}>
        {#each sourceChoices as choice, index}<option value={index}>{choice.ext.name} · {choice.url}</option>{/each}
      </select>
    </label>
    {#if sourceError}<p class="notice error">{sourceError}</p>{/if}
    {#if sourceResult}
      <div class="comparison-counters">
        <div><small>Wikidich đã lưu</small><strong>{detailRow?.chapter_count ?? '—'}</strong></div>
        <div><small>Nguồn</small><strong>{quantity.format(sourceResult.count)}</strong></div>
        {#if detailRow?.chapter_count != null}<div><small>Chênh lệch</small><strong>{sourceResult.count - detailRow.chapter_count}</strong></div>{/if}
      </div>
      {#if busy === 'compare-titles'}
        <Skeleton variant="lines" count={4} />
      {:else if titleComparison}
        {#key titleComparison}<WikiTitleComparisonPanel result={titleComparison} />{/key}
      {:else}
        <ol class="comparison-chapters" start={sourceResult.from + 1}>
          {#each sourceResult.excerpt as chapter}<li title={chapter.name}>{chapter.name}{chapter.pay ? ' · Cần quyền truy cập' : ''}</li>{/each}
        </ol>
      {/if}
    {/if}
    <footer class="dialog-actions">
      {#if busy === 'compare-titles'}
        <button type="button" class="button icon-label" disabled={stopping} onclick={cancel}><StudioIcon name="pause" size={17} /> {stopping ? 'Đang dừng…' : 'Dừng đối chiếu'}</button>
      {:else}
        <button type="button" class="button icon-label" onclick={compareSource}><StudioIcon name="refresh" size={17} />Kiểm tra mục lục</button>
        {#if sourceResult && detailRow?.url}
          <button type="button" class="button icon-label primary" onclick={compareTitles}><StudioIcon name="list" size={17} />So tên chương</button>
          {#if onUploadBook}
            <button type="button" class="button icon-label" onclick={() => { compareDialog.close(); if (detailRow) triggerUpload(detailRow); }}><StudioIcon name="upload" size={17} />Mở Đăng tải</button>
          {/if}
        {/if}
      {/if}
    </footer>
  {/if}
</dialog>

<WikiChapterEditor bind:this={chapterEditor} onDraft={queueChapterDraft} onSaved={(url, removedDraft) => {
  if (removedDraft) forgetChapterDrafts([url]);
  if (wikiChapter?.url === url) void readChapter(wikiChapter);
}} />
<dialog bind:this={chapterBatch} class="wiki-chapter-batch" aria-labelledby="wiki-chapter-batch-title"
  oncancel={event => {
    if (draftBusy || draftConfirmation) {
      event.preventDefault();
      if (!draftBusy) draftConfirmation = undefined;
    }
  }}>
  <header class="comparison-header">
    <div>
      <h2 id="wiki-chapter-batch-title">Bản nháp chương</h2>
      <small>{chapterBook?.title}</small>
    </div>
    <div class="wiki-draft-tools">
      <button type="button" class="studio-icon-btn" aria-label="Nhập bản nháp" title="Nhập bản nháp"
        disabled={draftBusy || Boolean(draftConfirmation)} onclick={() => void transferChapterDrafts(true)}><StudioIcon name="upload" size={18} /></button>
      <button type="button" class="studio-icon-btn" aria-label="Xuất bản nháp" title="Xuất bản nháp"
        disabled={draftBusy || Boolean(draftConfirmation) || !chapterDrafts.length}
        onclick={() => void transferChapterDrafts(false)}><StudioIcon name="download" size={18} /></button>
      <button type="button" class="studio-icon-btn" aria-label="Đóng bản nháp" title="Đóng"
        disabled={draftBusy} onclick={() => chapterBatch.close()}><StudioIcon name="close" size={18} /></button>
    </div>
  </header>
  {#if chapterDrafts.length}
    <div class="wiki-draft-selection">
      <label>
        <input type="checkbox" checked={allDraftsSelected}
          indeterminate={selectedDrafts.length > 0 && !allDraftsSelected} disabled={draftBusy || Boolean(draftConfirmation)}
          onchange={event => selectAllDrafts(event.currentTarget.checked)} />
        Chọn tất cả
      </label>
      <small>{quantity.format(selectedDrafts.length)}/{quantity.format(chapterDrafts.length)} đã chọn</small>
    </div>
    <ul class="wiki-draft-list reader-scrollbar" aria-label="Chương chờ lưu" aria-busy={draftBusy}>
      {#each chapterDrafts as draft (draft.chapter.url)}
        {@const check = draftChecks.get(draft.chapter.url)}
        <li>
          <div class="wiki-draft-row">
            <label class="wiki-draft-choice">
              <input type="checkbox" aria-label={'Chọn chương ' + draft.chapter.number + ' ' + draft.title}
                checked={selectedDraftUrls.has(draft.chapter.url)} disabled={draftBusy || Boolean(draftConfirmation)}
                onchange={event => selectDraft(draft.chapter.url, event.currentTarget.checked)} />
              <small>{draft.chapter.number}</small>
              <span class="wiki-draft-title">
                <span title={draft.title}>{draft.title}</span>
                {#if check}
                  <small class:wiki-draft-conflict={check === 'conflict'}>{draftCheckLabel[check]}</small>
                {/if}
              </span>
            </label>
            <button type="button" class="studio-icon-btn" aria-label={'Sửa bản nháp chương ' + draft.chapter.number} title="Sửa bản nháp"
              disabled={draftBusy || Boolean(draftConfirmation)} onclick={() => openChapterEditor(draft.chapter)}><StudioIcon name="edit" size={17} /></button>
            <button type="button" class="studio-icon-btn" aria-label={'Bỏ bản nháp chương ' + draft.chapter.number} title="Bỏ bản nháp"
              disabled={draftBusy || Boolean(draftConfirmation)} onclick={() => confirmDraftAction('discard', [draft.chapter.url])}><StudioIcon name="trash" size={17} /></button>
          </div>
          {#if failedDraft?.chapter_url === draft.chapter.url}<p class="notice error" role="alert">{failedDraft.message}</p>{/if}
        </li>
      {/each}
    </ul>
  {:else if !draftResult}
    <p class="field-help">Chưa có bản nháp.</p>
  {/if}
  {#if draftResult || savingDrafts || checkingDrafts}
    <p class="wiki-draft-status" role="status">{savingDrafts ? 'Đang lưu từng chương…' : checkingDrafts ? 'Đang kiểm tra bản trên Wikidich…' : draftResult}</p>
  {/if}
  {#if draftConfirmation}
    {@const count = quantity.format(draftConfirmation.urls.length)}
    <p class="wiki-draft-status" role="status">
      {draftConfirmation.action === 'discard'
        ? 'Bỏ ' + count + ' bản nháp khỏi máy?'
        : 'Cập nhật tên và nội dung gốc của ' + count + ' chương trên Wikidich?'}
    </p>
  {/if}
  <footer class="dialog-actions">
    {#if savingDrafts || checkingDrafts}
      <button type="button" class="button" disabled={stoppingDrafts}
        onclick={stopDraftOperation}>{savingDrafts ? 'Dừng lưu' : 'Dừng kiểm tra'}</button>
    {:else if draftConfirmation}
      <button type="button" class="button" disabled={draftBusy} onclick={() => { draftConfirmation = undefined; }}>Quay lại</button>
      {#if draftConfirmation.action === 'discard'}
        <button type="button" class="button icon-label wiki-draft-remove" disabled={draftBusy} onclick={removeChapterDrafts}>
          <StudioIcon name="trash" size={17} /> {removingDraft ? 'Đang bỏ bản nháp…' : 'Bỏ bản nháp'}
        </button>
      {:else}
        <button type="button" class="button primary icon-label" onclick={saveChapterDrafts}>
          <StudioIcon name="check" size={17} /> Lưu lên Wikidich
        </button>
      {/if}
    {:else if chapterDrafts.length}
      <button type="button" class="studio-icon-btn" aria-label="Bỏ các bản nháp đã chọn" title="Bỏ các bản nháp đã chọn"
        disabled={draftBusy || !selectedDrafts.length} onclick={() => confirmDraftAction('discard')}>
        <StudioIcon name="trash" size={17} />
      </button>
      <button type="button" class="button icon-label" disabled={draftBusy || !selectedDrafts.length} onclick={checkChapterDrafts}>
        <StudioIcon name="search" size={16} /> Kiểm tra
      </button>
      <button type="button" class="button primary icon-label" disabled={draftBusy || !selectedDrafts.length} onclick={() => confirmDraftAction('save')}>
        <StudioIcon name="save" size={17} /> Lưu {quantity.format(selectedDrafts.length)} chương
      </button>
    {/if}
  </footer>
</dialog>
<dialog bind:this={chaptersDialog} class="wiki-chapters" aria-labelledby="wiki-chapter-title"
  oncancel={event => { if (chapterPending || loadingDrafts) event.preventDefault(); }}>
  <header class="comparison-header">
    {#if wikiChapter}
      <BackButton label="Về danh sách chương" disabled={chapterPending} onclick={() => {
        wikiChapter = undefined;
        chapterError = '';
        void tick().then(() => { chapterContent.scrollTop = chapterListScroll; });
      }} />
    {/if}
    <div>
      <h2 id="wiki-chapter-title">{wikiChapter?.title || (wikiChapter ? 'Chương ' + wikiChapter.number : 'Danh sách chương')}</h2>
      <small>{chapterBook?.title}</small>
    </div>
    <button type="button" class="studio-icon-btn" title="Đóng" aria-label="Đóng" disabled={chapterPending || loadingDrafts}
      onclick={() => chaptersDialog.close()}><StudioIcon name="close" size={18} /></button>
  </header>
  {#if !wikiChapter && chapters}
    <input type="search" placeholder="Tìm tên hoặc số chương trên trang này…" aria-label="Tìm chương trên trang này" bind:value={chapterQuery} />
  {/if}
  <div class="wiki-chapter-content reader-scrollbar" bind:this={chapterContent}>
    {#if chapterPending}
      <Skeleton variant="lines" count={8} />
    {:else if chapterError}
      <p class="notice error" role="alert">{chapterError}</p>
    {:else if wikiChapter && chapterPreview}
      {#if chapterPreview.partial}<small>Mở trang để đọc toàn bộ chương.</small>{/if}
      <p class="wiki-chapter-text">{chapterPreview.text}</p>
    {:else}
      <ul class="wiki-chapter-list">
        {#each wikiChapterRows as item (item.url)}
          <li><button type="button" onclick={() => void readChapter(item)}>
            <small>{item.number}</small><span title={item.title}>{item.title || 'Chương ' + item.number}</span>
            <StudioIcon name={chapterDrafts.some(draft => draft.chapter.url === item.url) ? 'layers' : 'chevron'} size={16} />
          </button></li>
        {:else}
          <li class="field-help">{chapterQuery ? 'Chưa tìm thấy chương phù hợp.' : 'Chưa có chương.'}</li>
        {/each}
      </ul>
    {/if}
  </div>
  <footer class="dialog-actions">
    {#if !wikiChapter && chapters}
      <BackButton label="Trang trước" disabled={chapterPending || chapters.start === 0}
        onclick={() => chapters && void readChapters(Math.max(0, chapters.start - chapters.page_size))} />
      <small>Trang {Math.floor(chapters.start / chapters.page_size) + 1} / {Math.floor(chapters.last / chapters.page_size) + 1}</small>
      <button type="button" class="studio-icon-btn" aria-label="Trang tiếp" title="Trang tiếp"
        disabled={chapterPending || chapters.start >= chapters.last}
        onclick={() => chapters && void readChapters(chapters.start + chapters.page_size)}><StudioIcon name="chevron" size={18} /></button>
    {/if}
    <button type="button" class="button icon-label" disabled={chapterPending || loadingDrafts} onclick={showChapterBatch}>
      <StudioIcon name="layers" size={17} /> {chapterDrafts.length ? 'Bản nháp (' + quantity.format(chapterDrafts.length) + ')' : 'Bản nháp'}
    </button>
    {#if chapterError}
      <button type="button" class="button icon-label" onclick={() => wikiChapter ? readChapter(wikiChapter) : readChapters(requestedStart)}>
        <StudioIcon name="refresh" size={16} /> Thử lại
      </button>
    {/if}
    <button type="button" class="button icon-label" disabled={chapterPending} onclick={() => openFromChapterList()}>
      <StudioIcon name="external" size={16} /> Mở trang
    </button>
    {#if wikiChapter}
      <button type="button" class="studio-icon-btn" title="Mở form sửa trên Wikidich" aria-label="Mở form sửa trên Wikidich"
        disabled={chapterPending} onclick={() => openFromChapterList(true)}><StudioIcon name="external" size={17} /></button>
      <button type="button" class="button icon-label primary" disabled={chapterPending || loadingDrafts} onclick={() => {
        if (wikiChapter) openChapterEditor(wikiChapter);
      }}><StudioIcon name="edit" size={16} /> Sửa chương</button>
    {/if}
  </footer>
</dialog>

<dialog bind:this={countDialog} aria-labelledby="wiki-count-title">
  <h2 id="wiki-count-title">Đổi số chương trên máy?</h2>
  {#if detailRow && detailRow.checked_chapters !== null}
    <p>{detailRow.title} · {detailRow.chapter_count ?? 'Chưa rõ'} → {quantity.format(detailRow.checked_chapters)} chương.</p>
  {/if}
  <footer class="dialog-actions">
    <button class="button" type="button" onclick={() => countDialog.close()}>Hủy</button>
    <button class="button primary" type="button" onclick={applyCount}>Dùng số trên Wikidich</button>
  </footer>
</dialog>

<dialog bind:this={detailDialog} class="wiki-detail" aria-labelledby="wiki-detail-title">
  {#if detailRow}
    <header class="wiki-detail-heading">
      <h2 id="wiki-detail-title">{detailRow.title}</h2>
      <button class="studio-icon-btn" type="button" aria-label="Đóng chi tiết" title="Đóng chi tiết" disabled={busy !== null}
        onclick={() => detailDialog.close()}><StudioIcon name="close" size={18} /></button>
    </header>
    <div class="wiki-book-profile">
      <div class="wiki-detail-cover"><BookCover title={detailRow.title} url={detailRow.cover_url ?? ''} /></div>
      <div>
        <dl class="wiki-book-facts">
          {#if detailRow.author}<div><dt>Tác giả</dt><dd>{detailRow.author}</dd></div>{/if}
          {#if detailRow.status}<div><dt>Trạng thái</dt><dd>{detailRow.status}</dd></div>{/if}
          {#if detailRow.chapter_count !== null}
            <div><dt>Số chương</dt><dd>{detailRow.chapter_count}{detailRow.new_chapters ? ` (+${detailRow.new_chapters} mới)` : ''}</dd></div>
          {/if}
          {#if detailRow.updated_text}<div><dt>Cập nhật</dt><dd>{detailRow.updated_text}</dd></div>{/if}
          {#if detailRow.views !== null}<div><dt>Lượt xem</dt><dd>{detailRow.views.toLocaleString('vi-VN')}</dd></div>{/if}
          {#if detailRow.rating !== null}<div><dt>Đánh giá</dt><dd>{detailRow.rating.toLocaleString('vi-VN')}</dd></div>{/if}
        </dl>
        {#if detailRow.tags.length}
          <div class="wiki-book-tags" aria-label="Thể loại">
            {#each detailRow.tags as tag}<span>{tag}</span>{/each}
          </div>
        {/if}
      </div>
    </div>
    {#if detailRow.checked_chapters !== null}
      <section class="wiki-comparison" aria-label="Đối chiếu số chương">
        <dl>
          <div><dt>Trên máy</dt><dd>{detailRow.chapter_count === null ? 'Chưa rõ' : quantity.format(detailRow.chapter_count)}</dd></div>
          <div><dt>Trên Wikidich</dt><dd>{quantity.format(detailRow.checked_chapters)}</dd></div>
        </dl>
        {#if hasDifference(detailRow)}
          <button class="button icon-label" type="button" disabled={busy !== null} onclick={() => countDialog.showModal()}>
            <StudioIcon name="check" size={17} /> Đổi số chương…
          </button>
        {:else}<small>Đã khớp số chương</small>{/if}
      </section>
    {/if}
    <section class="wiki-summary" aria-labelledby="wiki-summary-title">
      <h3 id="wiki-summary-title">Văn án</h3>
      {#if detailRow.summary}<p>{detailRow.summary}</p>
      {:else}<p class="field-help">Chưa có văn án trên máy.</p>{/if}
    </section>
    <details class="wiki-volumes">
      <summary>Danh sách quyển{detailRow.volumes.length ? ` · ${detailRow.volumes.length}` : ''}</summary>
      {#if detailRow.volumes.length}
        <ol>{#each detailRow.volumes as volume}<li>{volume}</li>{/each}</ol>
      {:else}<p>{detailRow.volumes_checked ? 'Các quyển trên Wikidich chưa có tên.' : 'Chưa có tên quyển trên máy.'}</p>{/if}
      {#if detailRow.url}
        <button class="button icon-label" type="button" disabled={busy !== null || !!progress} onclick={() => detailRow && runForBook(detailRow, 'volumes')}>
          <StudioIcon name="layers" size={17} /> Quét tên quyển
        </button>
      {/if}
    </details>
    <div class="wiki-detail-form">
      <label for="wiki-detail-notes">Ghi chú truyện</label>
      <textarea
        id="wiki-detail-notes"
        rows="3"
        bind:value={draftNotes}
        disabled={busy !== null}
        placeholder="Ghi chú tiến độ dịch, tình trạng nguồn…"
      ></textarea>
      <label for="wiki-detail-links">Link nguồn bổ sung (mỗi dòng 1 link)</label>
      <textarea
        id="wiki-detail-links"
        rows="3"
        bind:value={draftLinks}
        disabled={busy !== null}
        placeholder="https://…"
      ></textarea>
      {#if detailRow.extra_links.length}
        <button type="button" class="button icon-label compare-link" disabled={!!busy} onclick={openSourceComparison}><StudioIcon name="list" size={17} />Đối chiếu nguồn</button>
      {/if}
    </div>
    <footer class="dialog-actions wiki-detail-actions">
      {#if detailRow.url}
        <button class="button icon-label" type="button" disabled={busy !== null} onclick={() => detailRow && openChapters(detailRow)}>
          <StudioIcon name="list" size={17} /> Danh sách chương
        </button>
        <button id="wiki-detail-refresh-btn" class="button icon-label" type="button"
          disabled={busy !== null} onclick={refreshDetail}>
          <StudioIcon name="refresh" size={17} /> {busy === 'detail' ? 'Đang tải…' : 'Làm mới'}
        </button>
        <button class="button icon-label" type="button" disabled={busy !== null}
          onclick={() => void openInBrowser(detailRow.url ?? '', detailRow.title)}>
          <StudioIcon name="external" size={16} /> Mở trang
        </button>
      {/if}
      {#if detailRow.url && onUploadBook}
        <button id="wiki-detail-upload-btn" class="button icon-label" type="button" disabled={busy !== null}
          onclick={() => triggerUpload(detailRow)}>
          <StudioIcon name="plus" size={16} /> Đăng chương
        </button>
      {/if}
      <button id="wiki-detail-save-btn" class="button primary icon-label" type="button"
        disabled={busy !== null} onclick={saveDetailMeta}>
        <StudioIcon name="save" size={16} /> {busy === 'save' ? 'Đang lưu…' : 'Lưu ghi chú và liên kết'}
      </button>
    </footer>
  {/if}
</dialog>

<style>
  .wiki-chapters { width: min(94vw, 680px); }
  .wiki-chapter-batch { width: min(94vw, 540px); }
  .wiki-chapter-batch .comparison-header > div { min-width: 0; }
  .wiki-draft-tools { display: flex; flex: 0 0 auto; gap: 2px; align-items: center; }
  .wiki-draft-selection { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-inline: 6px; }
  .wiki-draft-selection label, .wiki-draft-choice { display: flex; align-items: center; gap: 8px; min-height: 44px; margin: 0; }
  .wiki-draft-selection small { color: var(--muted); }
  .wiki-draft-selection input, .wiki-draft-choice input { flex: 0 0 auto; accent-color: var(--accent); }
  .wiki-chapter-batch .comparison-header small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .wiki-draft-list { list-style: none; margin: 12px 0; padding: 0; max-height: 47dvh; overflow: auto; }
  .wiki-draft-list li { padding: 0; border: 0; border-block-end: 1px solid var(--line); }
  .wiki-draft-row {
    min-height: 48px; display: grid; grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center; gap: 6px;
  }
  .wiki-draft-row span { color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .wiki-draft-row small { color: var(--muted); font-variant-numeric: tabular-nums; text-align: center; }
  .wiki-draft-title { min-width: 0; display: grid; gap: 3px; }
  .wiki-draft-title small { font-weight: 500; text-align: start; }
  .wiki-draft-title .wiki-draft-conflict { color: var(--warning); }
  .wiki-draft-remove { color: var(--warning); }
  .wiki-draft-status { margin: 10px 0; color: var(--muted); overflow-wrap: anywhere; }
  .wiki-chapter-batch .dialog-actions { flex-wrap: wrap; }
  .wiki-chapters .comparison-header { justify-content: start; align-items: center; }
  .wiki-chapters .comparison-header > div { flex: 1; min-width: 0; }
  .wiki-chapters .comparison-header h2 { overflow-wrap: anywhere; }
  .wiki-chapters input { width: 100%; margin-block: 10px; }
  .wiki-chapter-content { height: min(54dvh, 480px); overflow: auto; overscroll-behavior: contain; }
  .wiki-chapter-list { list-style: none; padding: 0; margin: 0; }
  .wiki-chapter-list button {
    width: 100%; min-height: 44px; display: grid; grid-template-columns: minmax(26px, auto) minmax(0, 1fr) 18px;
    align-items: center; gap: 9px; padding: 5px 8px; border: 0; border-bottom: 1px solid var(--line);
    background: transparent; color: var(--ink); text-align: left;
  }
  .wiki-chapter-list button:hover { background: var(--selection); }
  .wiki-chapter-list span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .wiki-chapter-list small, .wiki-chapter-content small { color: var(--muted); }
  .wiki-chapter-text { font-size: 1rem; line-height: 1.75; white-space: pre-wrap; overflow-wrap: anywhere; padding-inline: 2px 10px; }
  .wiki-chapters .dialog-actions { flex-wrap: wrap; }
  .wiki-source-comparison { width: min(94vw, 700px); }
  .wiki-source-comparison .dialog-actions { flex-wrap: wrap; }
  .comparison-header { display: flex; justify-content: space-between; align-items: start; gap: 10px; }
  .comparison-header small, .comparison-counters small { color: var(--muted); }
  .comparison-source { display: grid; gap: 5px; margin-block: 14px; }
  .comparison-source select { width: 100%; }
  .comparison-counters { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
  .comparison-counters div { display: grid; gap: 3px; background: var(--inset); border-radius: var(--radius-sm); padding: 8px; }
  .comparison-chapters { padding-inline-start: 2.3em; }
  .comparison-chapters li { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-block: 4px; }
  .compare-link { justify-self: start; }

  .wiki-shelf { min-width: 0; display: grid; gap: 12px; padding-block: 10px 18px; }
  .wiki-heading { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
  .wiki-heading h1, .wiki-heading p { margin: 0; }
  .wiki-heading p { font-size: .85rem; color: var(--muted); margin-top: 4px; }
  .wiki-heading-actions { display: flex; align-items: center; gap: 6px; max-width: 100%; }
  .wiki-heading-actions button, .wiki-toolbar > button { min-height: 42px; flex-shrink: 0; }
  .wiki-heading-actions .wiki-account { max-width: min(205px, 43vw); min-width: 0; flex-shrink: 1; }
  .wiki-account span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .wiki-toolbar { display: flex; gap: 8px; min-width: 0; }
  .wiki-search { display: flex; align-items: center; gap: 9px; flex: 1; min-width: 0; margin: 0; padding-inline: 12px 2px; background: var(--inset); border: 1px solid var(--line); border-radius: var(--radius-sm); color: var(--muted); }
  .wiki-search:focus-within { border-color: var(--accent); }
  .wiki-search input { border: 0; background: transparent; min-width: 0; width: 100%; min-height: 41px; padding-inline: 0 8px; outline: none; }
  .filter-active { border-color: var(--accent); color: var(--accent); }
  .wiki-scopes { display: flex; flex-wrap: wrap; gap: 5px; }
  .wiki-scopes button { border: 0; border-radius: 999px; min-height: 36px; padding-inline: 12px; display: flex; align-items: center; gap: 6px; background: transparent; color: var(--muted); font-weight: 650; }
  .wiki-scopes button:hover { background: var(--inset); }
  .wiki-scopes button[aria-pressed='true'] { color: var(--accent); background: var(--accent-soft); }
  .wiki-cards { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--reader-card-width)), 1fr)); gap: 12px; }
  .wiki-card { min-width: 0; position: relative; }
  .wiki-book { display: grid; gap: 7px; width: 100%; min-width: 0; text-align: start; padding: 5px; background: var(--sheet); border: 1px solid var(--line); border-radius: var(--radius-md); color: var(--ink); transition: border-color var(--motion-fast), background var(--motion-fast); }
  .wiki-book:hover { border-color: var(--line-strong); background: var(--sheet-elevated); }
  .wiki-book:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .wiki-book :global(.reader-cover) { --book-ratio: 3 / 4; }
  .wiki-book-text { display: grid; gap: 3px; padding: 2px 6px 5px; min-width: 0; }
  .wiki-book-text strong { font-size: .96rem; }
  .wiki-book-text small { color: var(--muted); }
  .wiki-card-stats { display: flex; align-items: center; justify-content: space-between; gap: 4px; color: var(--muted); min-width: 0; min-height: 23px; font-size: .81rem; }
  .wiki-card-stats > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chapter-delta { display: inline-block; border-radius: 8px; max-width: 55%; overflow: hidden; text-overflow: ellipsis; padding: 2px 5px; background: var(--accent-soft); color: var(--accent); font-weight: 700; white-space: nowrap; }
  .chapter-delta.lower { background: var(--warning-bg); color: var(--warning); }
  .wiki-card-more { position: absolute; top: 10px; right: 10px; }
  .wiki-card-select { position: absolute; top: 10px; left: 10px; margin: 0; display: flex; align-items: center; gap: 4px; min-height: 30px; max-width: calc(100% - 68px); padding: 3px 6px; border-radius: 8px; background: var(--sheet-elevated); font-size: .73rem; }
  .wiki-card-select span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .wiki-card-select input { margin: 0; }
  :global([data-reader-layout='text']) .wiki-book { padding-inline-end: 40px; }
  :global([data-reader-layout='text']) .wiki-card-more { top: 6px; right: 6px; }
  :global([data-reader-layout='text']) .wiki-card-select { top: auto; bottom: 4px; left: auto; right: 5px; padding: 0 4px; min-height: 24px; }
  :global([data-reader-layout='text']) .wiki-card-select span { display: none; }
  .wiki-pager { display: flex; gap: 6px; align-items: center; justify-content: center; flex-wrap: wrap; }
  .wiki-remove { margin-inline-start: auto; }
  .wiki-loading { min-height: 155px; }
  .wiki-empty { display: grid; place-items: center; align-content: center; gap: 11px; padding: 32px 12px; min-height: 210px; color: var(--muted); }
  .wiki-empty h2 { margin: 0; color: var(--ink); }
  .wiki-menu { position: fixed; inset: auto; margin: 0; min-width: 190px; max-width: calc(100vw - 16px); padding: 5px; color: var(--ink); background: var(--sheet-elevated); border: 1px solid var(--line); border-radius: var(--radius-md); box-shadow: var(--shadow-md); }
  .wiki-menu:popover-open { display: grid; }
  .wiki-menu button { display: flex; align-items: center; gap: 8px; text-align: start; background: transparent; border: 0; min-height: 39px; padding-inline: 9px; border-radius: var(--radius-sm); }
  .wiki-menu button:hover, .wiki-menu button:focus-visible { background: var(--selection); }
  .wiki-settings-dialog :is(form, .wiki-filter-fields) { display: grid; gap: 6px; }
  .wiki-settings-dialog .dialog-actions { flex-wrap: wrap; }
  .wiki-settings-dialog :is(input, select) { min-width: 0; width: 100%; }
  .wiki-comparison { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; padding: 10px; margin-block: 10px; background: var(--inset); border: 1px solid var(--line); border-radius: var(--radius-sm); }
  .wiki-comparison dl { display: flex; gap: 18px; margin: 0; flex: 1; }
  .wiki-comparison dt { color: var(--muted); font-size: .82rem; white-space: nowrap; }
  .wiki-comparison dd { margin: 4px 0 0; font-weight: 750; font-variant-numeric: tabular-nums; }
  .wiki-progress { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin: 0; padding: 12px; background: var(--inset); border: 1px solid var(--line); border-radius: var(--radius-sm); }
  .wiki-progress-copy { flex: 1 1 160px; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 10px; align-items: baseline; }
  .wiki-progress-copy span, .wiki-progress-copy small { color: var(--muted); font-size: .85rem; }
  .wiki-progress-copy progress { grid-column: 1 / -1; width: 100%; height: 7px; accent-color: var(--accent); }
  .wiki-progress-copy small { grid-column: 1 / -1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .wiki-progress-actions { margin-inline-start: auto; display: flex; gap: 4px; align-items: center; }
  .wiki-batch-dialog form { display: grid; gap: 6px; }
  .wiki-batch-missing { display: flex; align-items: center; gap: 8px; margin-top: 10px; min-height: 38px; }
  .wiki-book-profile { display: flex; gap: 14px; margin-block: 12px; }
  .wiki-book-profile > div { min-width: 0; flex: 1; }
  .wiki-book-profile > .wiki-detail-cover { flex: 0 0 clamp(68px, 22%, 130px); align-self: start; }
  :global([data-reader-layout='text']) .wiki-detail-cover { display: none; }
  .wiki-book-facts { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(108px,100%),1fr)); gap: 8px 14px; margin: 0; }
  .wiki-book-facts dt { color: var(--muted); font-size: .82rem; margin-bottom: 2px; }
  .wiki-book-facts dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
  .wiki-book-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 9px; }
  .wiki-book-tags span { color: var(--accent); background: var(--accent-soft); padding: 3px 8px; border-radius: 12px; }
  .wiki-summary { border-block: 1px solid var(--line); padding-block: 10px; }
  .wiki-summary h3 { margin: 0 0 5px; }
  .wiki-summary p { white-space: pre-wrap; color: var(--ink); line-height: 1.55; margin: 0; max-block-size: 15em; overflow: auto; }
  .wiki-summary p.field-help { color: var(--muted); }
  .wiki-volumes { margin-top: 8px; padding-top: 0; border-top: 0; }
  .wiki-volumes ol { margin: 0; max-block-size: 12em; overflow: auto; padding-inline-start: 2em; }
  .wiki-volumes li { display: list-item; padding: 3px 0; border: 0; }
  .wiki-detail-heading { display: flex; align-items: start; justify-content: space-between; gap: 14px; }
  .wiki-detail-heading h2 { margin-block: 2px 5px; overflow-wrap: anywhere; }
  .wiki-detail-heading button { flex: none; }
  .wiki-detail-actions { flex-wrap: wrap; }
  .wiki-detail-actions button { min-height: 42px; }
  .wiki-detail { max-height: calc(100dvh - 24px); width: min(640px, calc(100vw - 24px)); }
  .wiki-volumes button { min-height: 40px; margin-top: 8px; }
  @media (max-width: 520px) {
    .wiki-heading-actions { margin-inline-start: auto; }
    .wiki-heading .wide-label, .wiki-toolbar .wide-label { display: none; }
    .wiki-heading-actions .primary, .wiki-toolbar > button { padding-inline: 11px; }
    .wiki-cards { gap: 8px; }
    .wiki-detail { width: 100%; max-width: 100%; height: 100dvh; max-height: 100dvh; margin: 0; border: 0; border-radius: 0; }
    .wiki-detail-heading { position: sticky; top: 0; z-index: 1; background: var(--sheet-elevated); }
    .wiki-detail-actions { justify-content: flex-start; }
    #wiki-detail-save-btn { flex-basis: 100%; }
  }
  .wiki-remove-list { max-height: 30vh; overflow: auto; overflow-wrap: anywhere; }
  .wiki-detail-form { display: grid; gap: 8px; margin-top: 10px; }
  .wiki-detail-form textarea { width: 100%; padding: 8px; border: 1px solid var(--line); border-radius: 6px; background: transparent; color: inherit; font: inherit; box-sizing: border-box; }
</style>
