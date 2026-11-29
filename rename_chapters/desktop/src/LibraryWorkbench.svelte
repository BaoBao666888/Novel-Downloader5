<script lang="ts">
  import { observeReadingTime } from './reading-time.svelte';
  import ReaderAiChat from './ReaderAiChat.svelte';
  import { externalReplacementsChanged } from './reader-translation';
  import ReaderTranslateButton from './ReaderTranslateButton.svelte';
  import { listeningRequest, paragraphStart } from './reader-listening';
  import { authorDisplay, translateReaderValues, type ReaderTranslation } from './reader-translation';
  import ReaderTextTools from "./ReaderTextTools.svelte";
  import ReaderSelectionToolbar from "./ReaderSelectionToolbar.svelte";
  import { cleanupSelection, readerSelection, type ReaderSelection } from "./selection";
  import QuickTermEditor from './QuickTermEditor.svelte';
  import { quickDictionaryChanges } from './reader-translation';
  import StudioIcon from './StudioIcon.svelte';
  import ReaderDisplayFields from './ReaderDisplayFields.svelte';
  import ReaderMiniHeader from './ReaderMiniHeader.svelte';
  import ReaderParagraphs from './ReaderParagraphs.svelte';
  import ReaderLoading from './ReaderLoading.svelte';
  import ChapterEditDialog from './ChapterEditDialog.svelte';
  import { readerFullscreen, readingPercent } from './reader-fullscreen.svelte';
  import BackButton from './BackButton.svelte';
  import { readerBehavior } from './reader-behavior';
  import CategoryFilterDialog, { type CategoryFilter } from './CategoryFilterDialog.svelte';
  import { observeToast } from './toast-effect.svelte';
  import BookCover from './BookCover.svelte';
  import { longPress } from './long-press';
  import LibraryBookActions, { type ShelfAction, type ShelfBook } from './LibraryBookActions.svelte';
  import LibraryImportReview from './LibraryImportReview.svelte';
  import Skeleton from './Skeleton.svelte';
  import { historyKey, vbookReading, type OnlineVisit } from './reader-history';
  import { toast } from './toasts';
  import { defaultReaderPrefs, readerPrefs } from './reader-preferences';
  import { onMount } from 'svelte';
  import {
    addLibraryBookmark,
    clearReaderTranslationCache,
    exportReaderNameSetText,
    getReaderBookVpSet,
    getReaderGlobalDicts,
    getReaderNameSets,
    getReaderTranslationCacheStats,
    pickLibraryImport,
    importReaderNameSetText,
    libraryOverview,
    listLibraryBookmarks,
    listLibraryChapters,
    listReaderNameHistory,
    mapReaderSelectionToName,
    mapReaderSelectionToSource,
    readLibrary,
    readLibraryChapter,
    writeLibraryChapterEdit,
    type ChapterEdit,
    reloadReaderChapterTranslation,
    removeLibraryBookmark,
    saveLibraryProgress,
    saveReaderGlobalDicts,
    saveReaderNameSets,
    suggestReaderName,
    quickTranslateText,
    translateLibraryChapter,
    updateLibraryNotes,
    updateReaderBookVpEntry,
    updateReaderNameEntry,
    type BookNameHistoryRow,
    type GlobalDictsState,
    type LibraryBookmark,
    type LibraryChapterContent,
    type LibraryChapterList,
    type LibraryItem,
    type LibraryPage,
    type NameRightSuggestion,
    type NameSetState,
    type NameSuggestItem,
    type ReadingCursor,
    type SelectionNameMapResult,
    type TranslatedChapterView,
    type TranslationCacheStats,
    type TranslationMode,
  } from './studio';
  import { translate, type I18nKey } from './i18n';
  import type { AppLocale } from './ui-prefs';

  let { locale = 'vi', active, onFullscreenChange, onTranslationSettings, onStorage, onOpenOnline, onRecover, onSplit }: {
    locale?: AppLocale; active: boolean; onFullscreenChange: (enabled: boolean) => void;
    onTranslationSettings: () => void;
    onStorage: () => void;
    onRecover: () => void;
    onSplit: (book: LibraryItem) => void;
    onOpenOnline: (visit: OnlineVisit, action?: ShelfAction) => void;
  } = $props();
  const t = (key: I18nKey, params?: Record<string, string | number>) => translate(locale, key, params);

  let importReview: ReturnType<typeof LibraryImportReview>;
  let books = $state<LibraryItem[]>([]);
  let coverRevision = $state(0);
  let readerAiChat: ReturnType<typeof ReaderAiChat>;
  function openReaderAi() {
    if (!current || (!chapter && !page)) return;
    void readerAiChat.open({
      key: JSON.stringify([current.id, chapter?.index ?? 'page']),
      book: readerLabel(current.title),
      chapter: chapter ? readerLabel(displayedChapterTitle) : readerLabel(current.title),
      text: chapter ? displayedChapterText : readerLabel(page?.text ?? ''),
      tools: chapter
        ? { source: 'local', id: current.id, position: chapter.index, percent: Math.round(readProgress) }
        : undefined,
    });
  }

  let selected = $state<number | null>(null);
  let query = $state('');
  let readMode = $state<'chapter' | 'page'>('chapter');
  let viewLang = $state<'raw' | 'trans' | 'quick'>('raw');
  let quickText = $state<string | null>(null);
  let quickRevision = -1;
  let translateMode = $state<TranslationMode>('server');

  // Chapter reader state
  let toc = $state<LibraryChapterList | null>(null);
  let chapter = $state<LibraryChapterContent | null>(null);
  let translatedView = $state<TranslatedChapterView | null>(null);
  let localInfo: HTMLDialogElement;
  let tocOpen = $state(false);
  let tocQuery = $state('');

  // Stream page reader state (for plain TXT without chapters or user toggle)
  let page = $state<LibraryPage | null>(null);
  let cursors = $state<Array<ReadingCursor | null>>([null]);

  // Selection & Edit Name V3 state
  let selectionSnapshot = $state.raw<ReaderSelection | null>(null);
  let selectedEngine = $state('');
  let selectedTranslation = $state<ReaderTranslation>();
  let translationEditRatio: number | null = null;
  let selectionTimer: ReturnType<typeof setTimeout> | undefined;
  let selectionMapped = $state<SelectionNameMapResult | null>(null);
  let selectionSourceInput = $state('');
  let selectionTargetInput = $state('');
  let mappingBusy = $state(false);

  // Name & Dictionary Dialog state
  let dictType = $state<'name' | 'vp'>('name');
  let dictScope = $state<'book' | 'global'>('book');
  let nameSetState = $state<NameSetState>({
    sets: { 'Mặc định': {} },
    active_set: 'Mặc định',
    version: 1,
  });
  let bookVpEntries = $state<Record<string, string>>({});
  let globalDicts = $state<GlobalDictsState>({ name: {}, vp: {}, version: 1 });
  let nameHistory = $state<BookNameHistoryRow[]>([]);
  let nameTab = $state<'entries' | 'bulk' | 'history' | 'server'>('entries');
  let entryFilter = $state('');
  let formSource = $state('');
  let formTarget = $state('');
  let bulkText = $state('');
  let bulkReplace = $state(false);
  let newSetName = $state('');

  // Hán-Việt & Dictionary Suggestion state
  let suggestOrigin = $state<'selection' | 'manager'>('selection');
  let suggestSource = $state('');
  let suggestHvRaw = $state('');
  let suggestLeftItems = $state<NameSuggestItem[]>([]);
  let suggestRightItems = $state<NameRightSuggestion[]>([]);
  let suggestBusy = $state(false);

  // Server Config & Cache Stats
  let cacheStats = $state<TranslationCacheStats>({
    translation_memory_count: 0,
    translation_unit_map_count: 0,
    chapter_cache_count: 0,
  });

  let pending = $state<'load' | 'import' | 'read' | 'translate' | 'save' | null>('load');
  let catalogError = $state('');
  let readError = $state('');
  let message = $state('');

  let reader: HTMLDivElement;
  let readingOptions: HTMLDialogElement;
  const fullscreen = readerFullscreen(() => reader, enabled => onFullscreenChange(enabled), cause => toast('error', String(cause)));
  let readerTools: HTMLDialogElement;
  let quickTermEditor: QuickTermEditor;
  let chapterEditor: ReturnType<typeof ChapterEditDialog>;
  let readProgress = $state(0);

  async function saveChapterEdit(edit: ChapterEdit | null) {
    if (selected === null || !chapter) return;
    const index = chapter.index;
    const ratio = currentScrollRatio();
    await writeLibraryChapterEdit(selected, index, edit);
    translatedView = null;
    await openChapter(index, ratio);
    if (chapter && toc) {
      toc = { ...toc, chapters: toc.chapters.map(item => item.index === index ? { ...item, title: chapter!.title } : item) };
    }
    toast('success', edit ? 'Đã lưu chương.' : 'Đã khôi phục bản gốc.');
  }
  let chapterTextNode = $state<HTMLDivElement | null>(null);
  let bookActions: ReturnType<typeof LibraryBookActions>;
  let shelfPage = $state(0);
  let categoryFilter = $state<CategoryFilter>({ include: [], exclude: [], all: false });
  const shelfPageSize = 60;
  let selectionNameDialog: HTMLDialogElement;
  let nameManagerDialog: HTMLDialogElement;
  let nameSuggestDialog: HTMLDialogElement;
  let bookmarksDialog: HTMLDialogElement;

  // Bookmarks, reading ratio & notes state
  let bookmarks = $state<LibraryBookmark[]>([]);
  let bookmarkNoteDraft = $state('');
  let bookNotesDraft = $state('');
  let bookmarkBusy = $state(false);
  let bookmarkError = $state('');
  let progressSaveTimer: ReturnType<typeof setTimeout> | null = null;

  // Legacy SQLite import state


  const current = $derived(books.find((book) => book.id === selected));
  observeReadingTime(() => active && current && (chapter || page?.text) && pending !== 'read' ? 'read' : undefined);
  const shelfBooks = $derived<ShelfBook[]>([
    ...books.map(entry => ({ type: 'file' as const, entry })),
    ...($vbookReading?.saved ?? []).map(entry => ({ type: 'online' as const, entry })),
  ]);
  const categoryNames = $derived([...new Set(shelfBooks.flatMap(book => book.entry.profile?.categories ?? []))].sort((a, b) => a.localeCompare(b)));
  const matchedBooks = $derived.by(() => {
    const text = query.trim().toLocaleLowerCase();
    const include = categoryFilter.include.filter(name => categoryNames.includes(name));
    const exclude = categoryFilter.exclude.filter(name => categoryNames.includes(name));
    return shelfBooks.filter(({ entry }) => {
      const names = entry.profile?.categories ?? [];
      const included = !include.length || (categoryFilter.all
        ? include.every(name => names.includes(name))
        : include.some(name => names.includes(name)));
      return included && !exclude.some(name => names.includes(name)) &&
        (!text || entry.title.toLocaleLowerCase().includes(text) || entry.profile?.author.toLocaleLowerCase().includes(text));
    }).sort((a, b) => Number(Boolean(b.entry.profile?.shortcut)) - Number(Boolean(a.entry.profile?.shortcut)));
  });
  function applyCategoryFilter(value: CategoryFilter) {
    categoryFilter = value;
    shelfPage = 0;
  }
  const shelfPages = $derived(Math.max(1, Math.ceil(matchedBooks.length / shelfPageSize)));
  const clampedShelfPage = $derived(Math.min(shelfPage, shelfPages - 1));
  const shelfWindow = $derived(matchedBooks.slice(clampedShelfPage * shelfPageSize, (clampedShelfPage + 1) * shelfPageSize));

  let readerAuthorText = $state.raw(new Map<string, string>());
  const authorInputs = $derived(selected === null ? shelfWindow.map(({ entry }) => entry.profile?.author ?? '') : [current?.profile?.author ?? '']);
  const readerTocText = $derived(tocOpen ? toc?.chapters.map(item => item.title) ?? [] : []);
  const readerBookTitles = $derived(current?.title ? [current.title] : []);
  let readerTranslationText = $state.raw(new Map<string, string>());
  const readerTranslationInputs = $derived(selected === null
    ? shelfWindow.map(({ entry }) => entry.title)
    : readMode === 'chapter' && chapter ? [chapter.title, chapter.text] : [page?.text ?? '']);
  let translatingReader = $state(false);
  const awaitingTranslation = (text: string) => translatingReader && /\p{Script=Han}/u.test(text) && !readerTranslationText.has(text);
  const readerLabel = (text: string) => readerTranslationText.get(text) ?? (awaitingTranslation(text) ? '…' : text);
  const readerAuthor = (text = '') => readerAuthorText.get(text) ?? authorDisplay(text);

  function updateShelf(next: LibraryItem[]) {
    books = next;
    if (selected !== null && !next.some(book => book.id === selected)) {
      selected = null;
      chapter = null;
      toc = null;
    }
  }

  function cardKey(book: ShelfBook) {
    return book.type === 'file' ? String(book.entry.id) : historyKey(book.entry);
  }

  function openShelfBook(book: ShelfBook) {
    if (book.type === 'online') onOpenOnline(book.entry);
    else if (book.entry.edit_on_open) onSplit(book.entry);
    else void openBook(book.entry.id);
  }
  const filteredChapters = $derived.by(() => {
    const list = toc?.chapters ?? [];
    const q = tocQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((ch) => ch.title.toLowerCase().includes(q) || readerLabel(ch.title).toLowerCase().includes(q) || String(ch.index + 1) === q);
  });
  const hasChapters = $derived((toc?.chapters.length ?? 0) > 0);
  const displayedChapterTitle = $derived.by(() => {
    if (!chapter) return '';
    if (viewLang === 'trans' && translatedView && translatedView.chapter_index === chapter.index) {
      return translatedView.title_translated || chapter.title;
    }
    return chapter.title;
  });
  const displayedChapterText = $derived.by(() => {
    if (!chapter) return '';
    const readerTranslation = readerTranslationText.get(chapter.text);
    if (readerTranslation) return readerTranslation;
    if (viewLang === 'quick' && quickText !== null) return quickText;
    if (viewLang === 'trans' && translatedView && translatedView.chapter_index === chapter.index) {
      return translatedView.translated_text || chapter.text;
    }
    return chapter.text;
  });

  const titleIsFirstLine = $derived(
    displayedChapterText.trimStart().split('\n', 1)[0]?.trim() === displayedChapterTitle.trim(),
  );

  const activeDictEntries = $derived.by((): Record<string, string> => {
    if (dictScope === 'global') {
      return dictType === 'vp' ? globalDicts.vp : globalDicts.name;
    }
    if (dictType === 'vp') {
      return bookVpEntries;
    }
    return nameSetState.sets[nameSetState.active_set] ?? {};
  });

  const filteredDictRows = $derived.by(() => {
    const entries = Object.entries(activeDictEntries);
    const q = entryFilter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      ([src, tgt]) => src.toLowerCase().includes(q) || tgt.toLowerCase().includes(q),
    );
  });

  const selectionExistingMeta = $derived.by(() => {
    const src = selectionSourceInput.trim();
    if (!src) return null;
    const bookMap = nameSetState.sets[nameSetState.active_set] ?? {};
    if (Object.prototype.hasOwnProperty.call(bookMap, src)) {
      return { scope: 'book' as const, setName: nameSetState.active_set, target: bookMap[src] };
    }
    if (Object.prototype.hasOwnProperty.call(globalDicts.name, src)) {
      return { scope: 'global' as const, setName: 'Name chung', target: globalDicts.name[src] };
    }
    return null;
  });

  onMount(() => {
    void reload();
    const onLibraryChanged = () => {
      coverRevision += 1;
      void reload();
    };
    window.addEventListener('novel-studio-library-changed', onLibraryChanged);
    return () => {
      window.removeEventListener('novel-studio-library-changed', onLibraryChanged);
      if (progressSaveTimer) clearTimeout(progressSaveTimer);
    };
  });

  function formatSize(bytes: number): string {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function savedChapterIndex(bookId: number): number {
    const fromCatalog = books.find((b) => b.id === bookId)?.last_chapter;
    if (typeof fromCatalog === 'number' && fromCatalog >= 0) return fromCatalog;
    try {
      const raw = localStorage.getItem(`novel-studio-lib-ch-${bookId}`);
      const parsed = raw ? Number(raw) : 0;
      return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  function persistChapterIndex(bookId: number, idx: number) {
    books = books.map((b) => (b.id === bookId ? { ...b, last_chapter: idx } : b));
    try {
      localStorage.setItem(`novel-studio-lib-ch-${bookId}`, String(idx));
    } catch {
      // ignore storage errors
    }
  }

  function currentScrollRatio(): number {
    if (!reader) return 0;
    const max = reader.scrollHeight - reader.clientHeight;
    if (max <= 0) return 0;
    return Math.max(0, Math.min(1, reader.scrollTop / max));
  }

  function restoreScrollRatio(ratio: number) {
    if (!reader) return;
    const bounded = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
    requestAnimationFrame(() => {
      if (!reader) return;
      const max = Math.max(0, reader.scrollHeight - reader.clientHeight);
      reader.scrollTop = Math.round(max * bounded);
    });
  }

  function captureChapterSelection() {
    clearTimeout(selectionTimer);
    if (document.querySelector('dialog[open]')) return;
    if (!active || !chapter || readMode !== 'chapter') { selectionSnapshot = null; return; }
    selectionTimer = setTimeout(() => { selectionSnapshot = readerSelection(chapterTextNode); }, 70);
  }

  function dismissSelection() {
    window.getSelection()?.removeAllRanges();
    selectionSnapshot = null;
  }

  const externalTranslation = $derived(Boolean(chapter && readerTranslationText.has(chapter.text) &&
    selectedEngine && !['qt', 'dichngay', 'raw'].includes(selectedEngine)));
  const nameEngine = $derived((chapter && readerTranslationText.has(chapter.text) && selectedEngine) ||
    (viewLang === 'quick' ? 'qt' : 'dichngay'));

  let textTools: ReturnType<typeof ReaderTextTools>;

  function listeningAnchor(id: number, index?: number) {
    return JSON.stringify(['local', id, index ?? ['file', cursors.at(-1) ?? null]]);
  }

  function listenToBook(offset?: number) {
    if (!current) return;
    const book = current;
    const mode = viewLang;
    const server = translateMode;
    const option = selectedTranslation;
    const index = chapter?.index ?? 0;
    const chapterTitle = displayedChapterTitle || book.title;
    const text = chapter ? displayedChapterText : readerLabel(page?.text ?? '');
    if (!text.trim()) return;
    const trust = $readerBehavior.trustSourceLanguage;
    listeningRequest.set({
      title: readerLabel(book.title), cover: book.cover_url, libraryId: book.id, bookKey: 'local:' + book.id, index,
      startAt: offset === undefined ? undefined : paragraphStart(text, offset),
      total: toc?.chapters.length || 1, current: { title: readerLabel(chapterTitle), text, anchor: listeningAnchor(book.id, chapter?.index) },
      load: async next => {
        const item = await readLibraryChapter(book.id, next);
        const bookKey = 'local:' + book.id;
        const anchor = listeningAnchor(book.id, next);
        if (option) {
          const result = await translateReaderValues([item.text], option, 'chapterContent', '', trust, () => true, bookKey);
          return { title: item.title, anchor, text: result.get(item.text) ?? item.text };
        }
        if (mode === 'quick') return { title: item.title, anchor, text: await quickTranslateText(item.text, bookKey) };
        if (mode === 'trans') {
          const translation = await translateLibraryChapter(book.id, next, server, false);
          return { title: translation.title_translated || item.title, anchor, text: translation.translated_text || item.text };
        }
        return { ...item, anchor };
      },
    });
  }

  function openReaderTextTools(tool: 'search' | 'replace' | 'junk', useSelection = false) {
    if (!chapter || selected === null) return;
    const snapshot = useSelection ? readerSelection(chapterTextNode) ?? selectionSnapshot : null;
    const id = selected;
    const currentChapter = chapter;
    const shown = displayedChapterText;
    const book = 'local:' + id;
    const output = externalTranslation && tool === 'replace';
    void textTools.open({
      book, title: displayedChapterTitle, raw: output ? shown : currentChapter.unfiltered_text ?? currentChapter.text, tool,
      guess: async () => {
        if (!snapshot) return '';
        if (output) return snapshot.text;
        if (viewLang === 'trans' && !readerTranslationText.has(currentChapter.text) && shown !== currentChapter.text) {
          const mapped = await mapReaderSelectionToSource({
            book_id: id, chapter_index: currentChapter.index, selected_text: snapshot.text,
            start_offset: [...shown.slice(0, snapshot.start)].length,
            end_offset: [...shown.slice(0, snapshot.end)].length,
            translation_mode: translateMode, translated_text: shown,
          });
          return mapped.source_candidate;
        }
        return cleanupSelection(snapshot, currentChapter.text, shown, book, nameEngine === 'qt');
      },
      changed: async () => {
        if (selected !== id || !chapter || chapter.index !== currentChapter.index) return;
        dismissSelection();
        if (output) {
          translationEditRatio = currentScrollRatio();
          externalReplacementsChanged.update(value => value + 1);
          return;
        }
        const ratio = currentScrollRatio();
        const latest = await readLibraryChapter(id, currentChapter.index);
        const existing = readerTranslationText.get(currentChapter.text);
        const result = existing && selectedEngine !== 'qt' && selectedEngine !== 'dichngay'
          ? null
          : viewLang === 'quick' ? await quickTranslateText(latest.text, book)
          : viewLang === 'trans' ? await translateLibraryChapter(id, latest.index, translateMode, false) : null;
        if (selected !== id || chapter?.index !== currentChapter.index) return;
        if (existing !== undefined && latest.text !== chapter.text) {
          readerTranslationText = new Map(readerTranslationText).set(latest.text, existing);
        }
        if (typeof result === 'string') quickText = result;
        else if (result) translatedView = result;
        chapter = latest;
        restoreScrollRatio(ratio);
      },
    });
  }

  function editSelectedName() {
    selectionSnapshot = readerSelection(chapterTextNode) ?? selectionSnapshot;
    if (!selectionSnapshot || !chapter) return;
    if (externalTranslation) openReaderTextTools('replace', true);
    else if (nameEngine === 'qt') openQuickTerm();
    else if (readerTranslationText.has(chapter.text)) openQuickTerm(nameEngine === 'dichngay' ? 'dichngay' : 'qt');
    else void openSelectionEditNameModal();
  }

  function onReaderKeydown(event: KeyboardEvent) {
    if (!active || selected === null || event.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (fullscreen.key(event)) return;
    if (pending !== null) return;
    if (event.altKey && event.key === 'ArrowLeft') {
      event.preventDefault();
      if (readMode === 'chapter' && chapter && chapter.index > 0) {
        void openChapter(chapter.index - 1);
      } else if (readMode === 'page' && cursors.length >= 2) {
        void loadPage(cursors.slice(0, -1));
      }
    } else if (event.altKey && event.key === 'ArrowRight') {
      event.preventDefault();
      if (readMode === 'chapter' && chapter && chapter.index + 1 < chapter.total_chapters) {
        void openChapter(chapter.index + 1);
      } else if (readMode === 'page' && page?.next) {
        void loadPage([...cursors, page.next]);
      }
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'g' && hasChapters) {
      event.preventDefault();
      tocOpen = !tocOpen;
    }
  }

  export async function reload() {
    pending = 'load';
    catalogError = '';
    try {
      updateShelf(await libraryOverview());
    } catch (cause) {
      catalogError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function addBooks() {
    if (pending) return;
    pending = 'import';
    catalogError = '';
    message = '';
    try {
      const paths = await pickLibraryImport();
      if (paths.length) importReview.open(paths);
    } catch (cause) {
      catalogError = String(cause);
    } finally {
      pending = null;
    }
  }

  function finishImport(entries: LibraryItem[], count: number, split?: LibraryItem) {
    updateShelf(entries);
    query = '';
    shelfPage = 0;
    message = `Đã thêm ${count} sách.`;
    if (split) onSplit(split);
  }

  export async function readNewBook(id: number) {
    await reload();
    await openBook(id, true);
  }

  async function refreshBookDictionaries(bookId: number | null) {
    try {
      const [ns, gd, stats] = await Promise.all([
        getReaderNameSets(bookId),
        getReaderGlobalDicts(),
        getReaderTranslationCacheStats(),
      ]);
      nameSetState = ns;
      globalDicts = gd;
      cacheStats = stats;
      if (bookId !== null) {
        const [vp, hist] = await Promise.all([
          getReaderBookVpSet(bookId),
          listReaderNameHistory(bookId, 80),
        ]);
        bookVpEntries = vp.entries;
        nameHistory = hist;
      } else {
        bookVpEntries = {};
        nameHistory = [];
      }
    } catch {
      // ignore dictionary preload failure
    }
  }

  async function openBook(id: number, fromStart = false) {
    if (pending) return;
    selected = id;
    toc = null;
    chapter = null;
    quickText = null;
    if (viewLang !== 'trans') viewLang = $readerBehavior.quickTranslation ? 'quick' : 'raw';
    translatedView = null;
    selectionSnapshot = null;
    page = null;
    cursors = [null];
    tocOpen = false;
    tocQuery = '';
    readError = '';
    pending = 'read';
    try {
      await refreshBookDictionaries(id);
      const list = await listLibraryChapters(id);
      toc = list;
      if (list.chapters.length > 0) {
        readMode = 'chapter';
        const savedBook = books.find((b) => b.id === id);
        const target = fromStart ? 0 : Math.min(savedChapterIndex(id), list.chapters.length - 1);
        const savedRatio =
          savedBook && savedBook.last_chapter === target ? (savedBook.last_read_ratio ?? 0) : 0;
        chapter = await readLibraryChapter(id, target);

        persistChapterIndex(id, target);
        if (viewLang === 'trans') {
          translatedView = await translateLibraryChapter(id, target, translateMode, false);
          cacheStats = await getReaderTranslationCacheStats();
        } else if (viewLang === 'quick') {
          await translateQuickChapter();
        }
        restoreScrollRatio(savedRatio);
      } else if (list.kind === 'zip') {
        readMode = 'chapter';
        readError = 'Tệp ZIP không có tệp .txt hợp lệ nào để đọc.';
      } else if (list.kind === 'epub') {
        readMode = 'chapter';
        readError = 'Tệp EPUB không có chương văn bản hợp lệ nào để đọc.';
      } else if (list.kind !== 'txt') {
        readMode = 'chapter';
        readError = 'Tài liệu không có văn bản để đọc.';
      } else {
        readMode = 'page';
        page = await readLibrary(id, null);

        cursors = [null];
        if (reader) reader.scrollTop = 0;
      }
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function openChapter(index: number, preserveRatio = 0) {
    if (selected === null || pending) return;
    pending = 'read';
    readError = '';
    selectionSnapshot = null;
    try {
      chapter = await readLibraryChapter(selected, index);
      quickText = null;

      readMode = 'chapter';
      persistChapterIndex(selected, index);
      tocOpen = false;
      if (viewLang === 'trans') {
        translatedView = await translateLibraryChapter(selected, index, translateMode, false);
        cacheStats = await getReaderTranslationCacheStats();
      } else if (viewLang === 'quick') {
        await translateQuickChapter();
      }
      restoreScrollRatio(preserveRatio);
      const bookId = selected;
      books = books.map((b) => (b.id === bookId ? { ...b, last_read_ratio: preserveRatio } : b));
      void saveLibraryProgress(bookId, index, preserveRatio).catch(() => {});
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  function handleReaderScroll() {
    readProgress = readingPercent(reader);
    if (pending === 'read') return;
    if (selected === null || readMode !== 'chapter' || !chapter) return;
    const bookId = selected;
    const chapIdx = chapter.index;
    const ratio = currentScrollRatio();
    books = books.map((b) => (b.id === bookId ? { ...b, last_read_ratio: ratio } : b));
    if (progressSaveTimer) clearTimeout(progressSaveTimer);
    progressSaveTimer = setTimeout(() => {
      void saveLibraryProgress(bookId, chapIdx, ratio).catch(() => {});
    }, 650);
  }

  async function openBookmarksModal() {
    if (!current || selected === null) return;
    bookmarkError = '';
    bookmarkNoteDraft = '';
    bookNotesDraft = current.notes ?? '';
    bookmarksDialog.showModal();
    bookmarkBusy = true;
    try {
      bookmarks = await listLibraryBookmarks(selected);
    } catch (cause) {
      bookmarkError = String(cause);
    } finally {
      bookmarkBusy = false;
    }
  }

  async function createBookmarkHere() {
    if (selected === null || !chapter || bookmarkBusy) return;
    bookmarkBusy = true;
    bookmarkError = '';
    const ratio = currentScrollRatio();
    try {
      const updated = await addLibraryBookmark(
        selected,
        chapter.index,
        displayedChapterTitle,
        ratio,
        bookmarkNoteDraft,
      );
      bookmarks = updated;
      bookmarkNoteDraft = '';
      books = books.map((b) =>
        b.id === selected ? { ...b, bookmark_count: updated.length } : b,
      );
    } catch (cause) {
      bookmarkError = String(cause);
    } finally {
      bookmarkBusy = false;
    }
  }

  async function deleteBookmark(bookmarkId: number) {
    if (selected === null || bookmarkBusy) return;
    bookmarkBusy = true;
    bookmarkError = '';
    try {
      const updated = await removeLibraryBookmark(selected, bookmarkId);
      bookmarks = updated;
      books = books.map((b) =>
        b.id === selected ? { ...b, bookmark_count: updated.length } : b,
      );
    } catch (cause) {
      bookmarkError = String(cause);
    } finally {
      bookmarkBusy = false;
    }
  }

  async function jumpToBookmark(bm: LibraryBookmark) {
    bookmarksDialog.close();
    await openChapter(bm.chapter_index, bm.ratio);
  }

  async function saveBookNotes() {
    if (selected === null || bookmarkBusy) return;
    bookmarkBusy = true;
    bookmarkError = '';
    try {
      const saved = await updateLibraryNotes(selected, bookNotesDraft);
      bookNotesDraft = saved ?? '';
      books = books.map((b) =>
        b.id === selected ? { ...b, notes: saved ?? undefined } : b,
      );
    } catch (cause) {
      bookmarkError = String(cause);
    } finally {
      bookmarkBusy = false;
    }
  }

  async function translateQuickChapter() {
    const revision = $quickDictionaryChanges;
    if (!chapter || selected === null || (quickText !== null && quickRevision === revision)) return;
    const original = chapter;
    const book = selected;
    try {
      const result = await quickTranslateText(original.text, 'local:' + book);
      if (chapter === original && selected === book && revision === $quickDictionaryChanges) {
        quickText = result;
        quickRevision = revision;
      }
    }
    catch (cause) {
      toast('error', String(cause));
      viewLang = 'raw';
    }
  }

  async function switchViewLang(nextLang: 'raw' | 'trans' | 'quick') {
    if (pending !== null || !chapter || selected === null) return;
    const ratio = currentScrollRatio();
    viewLang = nextLang;
    selectionSnapshot = null;
    if (nextLang === 'trans') {
      if (!translatedView || translatedView.chapter_index !== chapter.index || translatedView.translation_mode !== translateMode) {
        pending = 'translate';
        readError = '';
        try {
          translatedView = await translateLibraryChapter(selected, chapter.index, translateMode, false);
          cacheStats = await getReaderTranslationCacheStats();
        } catch (cause) {
          readError = String(cause);
        } finally {
          pending = null;
        }
      }
    } else if (nextLang === 'quick' && (quickText === null || quickRevision !== $quickDictionaryChanges)) {
      pending = 'translate';
      await translateQuickChapter();
      pending = null;
    }
    restoreScrollRatio(ratio);
  }

  async function onTranslateModeChange() {
    if (viewLang === 'trans' && selected !== null && chapter && pending === null) {
      const ratio = currentScrollRatio();
      pending = 'translate';
      readError = '';
      try {
        translatedView = await translateLibraryChapter(selected, chapter.index, translateMode, false);
        cacheStats = await getReaderTranslationCacheStats();
        restoreScrollRatio(ratio);
      } catch (cause) {
        readError = String(cause);
      } finally {
        pending = null;
      }
    }
  }

  async function reloadCurrentChapterTranslation() {
    if (selected === null || !chapter || pending !== null) return;
    const ratio = currentScrollRatio();
    pending = 'translate';
    readError = '';
    try {
      viewLang = 'trans';
      translatedView = await reloadReaderChapterTranslation(selected, chapter.index, translateMode);
      cacheStats = await getReaderTranslationCacheStats();
      restoreScrollRatio(ratio);
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function retranslatePreservingRatio() {
    if (selected === null || !chapter) return;
    const ratio = currentScrollRatio();
    if (viewLang === 'trans') {
      translatedView = await translateLibraryChapter(selected, chapter.index, translateMode, false);
      cacheStats = await getReaderTranslationCacheStats();
      restoreScrollRatio(ratio);
    }
  }

  function openQuickTerm(mode: 'qt' | 'dichngay' = 'qt') {
    if (selected === null || !chapter) return;
    const snap = selectionSnapshot;
    quickTermEditor.open('local:' + selected, snap, () => {
      if (readerTranslationText.has(chapter?.text ?? '')) translationEditRatio = currentScrollRatio();
      dismissSelection();
      if (viewLang === 'quick') {
        const ratio = currentScrollRatio();
        void translateQuickChapter().then(() => restoreScrollRatio(ratio));
      }
    }, chapter.text, displayedChapterText, mode);
  }

  async function openSelectionEditNameModal() {
    if (selected === null || !chapter) return;
    const snap = selectionSnapshot;
    if (mappingBusy) return;
    selectionMapped = null;
    selectionSourceInput = '';
    selectionTargetInput = snap?.text ?? '';
    selectionNameDialog.showModal();

    if (!snap || !snap.text) return;
    if (displayedChapterText === chapter.text) {
      selectionSourceInput = Array.from(snap.text).slice(0, 80).join('');
      selectionTargetInput = '';
      return;
    }
    mappingBusy = true;
    try {
      const mapped = await mapReaderSelectionToName({
        book_id: selected,
        chapter_index: chapter.index,
        selected_text: snap.text,
        start_offset: [...displayedChapterText.slice(0, snap.start)].length,
        end_offset: [...displayedChapterText.slice(0, snap.end)].length,
        translation_mode: translateMode,
        translated_text: viewLang === 'trans' ? displayedChapterText : chapter.text,
      });
      selectionMapped = mapped;
      if (mapped.source_candidate) {
        selectionSourceInput = mapped.source_candidate;
      }
      if (mapped.target_candidate) {
        selectionTargetInput = mapped.target_candidate;
      }
    } catch (cause) {
      readError = String(cause);
    } finally {
      mappingBusy = false;
    }
  }

  async function saveSelectionName(event: SubmitEvent) {
    event.preventDefault();
    if (selected === null || !chapter || pending !== null) return;
    const src = selectionSourceInput.trim();
    const tgt = selectionTargetInput.trim();
    if (!src || !tgt) return;

    pending = 'save';
    readError = '';
    try {
      const meta = selectionExistingMeta;
      if (meta && meta.scope === 'global') {
        const nextGlobal = { ...globalDicts.name, [src]: tgt };
        globalDicts = await saveReaderGlobalDicts(nextGlobal, null);
      } else {
        nameSetState = await updateReaderNameEntry({
          book_id: selected,
          source: src,
          target: tgt,
          set_name: nameSetState.active_set,
          delete: false,
          chapter_index: chapter.index,
          origin: 'reader_selection',
        });
      }
      selectionNameDialog.close();
      selectionSnapshot = null;
      await refreshBookDictionaries(selected);
      await retranslatePreservingRatio();
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function deleteSelectionName() {
    if (selected === null || !chapter || pending !== null) return;
    const src = selectionSourceInput.trim();
    if (!src) return;
    pending = 'save';
    readError = '';
    try {
      const meta = selectionExistingMeta;
      if (meta && meta.scope === 'global') {
        const nextGlobal = { ...globalDicts.name };
        delete nextGlobal[src];
        globalDicts = await saveReaderGlobalDicts(nextGlobal, null);
      } else {
        nameSetState = await updateReaderNameEntry({
          book_id: selected,
          source: src,
          target: '',
          set_name: nameSetState.active_set,
          delete: true,
          chapter_index: chapter.index,
          origin: 'reader_selection',
        });
      }
      selectionNameDialog.close();
      selectionSnapshot = null;
      await refreshBookDictionaries(selected);
      await retranslatePreservingRatio();
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function openNameManager() {
    await refreshBookDictionaries(selected);
    bulkText = await exportReaderNameSetText(
      dictScope === 'book' ? selected : null,
      nameSetState.active_set,
    ).catch(() => '');
    nameManagerDialog.showModal();
  }

  async function saveManagerSingleEntry(event: SubmitEvent) {
    event.preventDefault();
    const src = formSource.trim();
    const tgt = formTarget.trim();
    if (!src || !tgt || pending !== null) return;
    pending = 'save';
    readError = '';
    try {
      if (dictScope === 'global') {
        if (dictType === 'vp') {
          globalDicts = await saveReaderGlobalDicts(null, { ...globalDicts.vp, [src]: tgt });
        } else {
          globalDicts = await saveReaderGlobalDicts({ ...globalDicts.name, [src]: tgt }, null);
        }
      } else if (dictType === 'vp' && selected !== null) {
        const vp = await updateReaderBookVpEntry(selected, src, tgt, false);
        bookVpEntries = vp.entries;
      } else {
        nameSetState = await updateReaderNameEntry({
          book_id: selected,
          source: src,
          target: tgt,
          set_name: nameSetState.active_set,
          delete: false,
          chapter_index: chapter?.index ?? null,
          origin: 'reader_edit',
        });
      }
      formSource = '';
      formTarget = '';
      await refreshBookDictionaries(selected);
      await retranslatePreservingRatio();
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function removeManagerEntry(src: string) {
    if (pending !== null) return;
    pending = 'save';
    readError = '';
    try {
      if (dictScope === 'global') {
        if (dictType === 'vp') {
          const next = { ...globalDicts.vp };
          delete next[src];
          globalDicts = await saveReaderGlobalDicts(null, next);
        } else {
          const next = { ...globalDicts.name };
          delete next[src];
          globalDicts = await saveReaderGlobalDicts(next, null);
        }
      } else if (dictType === 'vp' && selected !== null) {
        const vp = await updateReaderBookVpEntry(selected, src, '', true);
        bookVpEntries = vp.entries;
      } else {
        nameSetState = await updateReaderNameEntry({
          book_id: selected,
          source: src,
          target: '',
          set_name: nameSetState.active_set,
          delete: true,
          chapter_index: chapter?.index ?? null,
          origin: 'reader_edit',
        });
      }
      await refreshBookDictionaries(selected);
      await retranslatePreservingRatio();
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function switchActiveNameSet(nextSet: string) {
    if (pending !== null) return;
    pending = 'save';
    try {
      nameSetState = await saveReaderNameSets({
        book_id: selected,
        sets: nameSetState.sets,
        active_set: nextSet,
        bump_version: false,
        origin: 'reader_set_switch',
        chapter_index: chapter?.index ?? null,
      });
      await refreshBookDictionaries(selected);
      await retranslatePreservingRatio();
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function createNewNameSet() {
    const trimmed = newSetName.trim();
    if (!trimmed || pending !== null) return;
    if (nameSetState.sets[trimmed]) {
      newSetName = '';
      return;
    }
    pending = 'save';
    try {
      const nextSets = { ...nameSetState.sets, [trimmed]: {} };
      nameSetState = await saveReaderNameSets({
        book_id: selected,
        sets: nextSets,
        active_set: trimmed,
        bump_version: false,
        origin: 'reader_set_add',
        chapter_index: chapter?.index ?? null,
      });
      newSetName = '';
      await refreshBookDictionaries(selected);
      await retranslatePreservingRatio();
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function deleteCurrentNameSet() {
    const keys = Object.keys(nameSetState.sets);
    if (keys.length <= 1 || pending !== null) return;
    pending = 'save';
    try {
      const nextSets = { ...nameSetState.sets };
      delete nextSets[nameSetState.active_set];
      const nextActive = Object.keys(nextSets)[0] || 'Mặc định';
      nameSetState = await saveReaderNameSets({
        book_id: selected,
        sets: nextSets,
        active_set: nextActive,
        bump_version: false,
        origin: 'reader_set_delete',
        chapter_index: chapter?.index ?? null,
      });
      await refreshBookDictionaries(selected);
      await retranslatePreservingRatio();
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function applyBulkNameText(event: SubmitEvent) {
    event.preventDefault();
    if (!bulkText.trim() || pending !== null) return;
    pending = 'save';
    readError = '';
    try {
      nameSetState = await importReaderNameSetText(
        selected,
        nameSetState.active_set,
        bulkText,
        bulkReplace,
      );
      await refreshBookDictionaries(selected);
      await retranslatePreservingRatio();
      nameTab = 'entries';
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function clearAllTranslationMemory() {
    if (pending !== null) return;
    pending = 'save';
    try {
      await clearReaderTranslationCache();
      cacheStats = await getReaderTranslationCacheStats();
      translatedView = null;
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function openNameSuggestFrom(origin: 'selection' | 'manager') {
    const src = (origin === 'selection' ? selectionSourceInput : formSource).trim();
    if (!src) return;
    suggestOrigin = origin;
    suggestSource = src;
    suggestLeftItems = [];
    suggestRightItems = [];
    suggestHvRaw = '';
    suggestBusy = true;
    nameSuggestDialog.showModal();
    try {
      const res = await suggestReaderName({
        source_text: src,
        book_id: selected,
        set_name: nameSetState.active_set,
        dict_type: dictType,
        scope: dictScope,
      });
      suggestHvRaw = res.han_viet_raw;
      suggestLeftItems = res.items;
      suggestRightItems = res.right_items;
    } catch (cause) {
      readError = String(cause);
    } finally {
      suggestBusy = false;
    }
  }

  function pickSuggestion(sourceText: string, targetText: string) {
    if (suggestOrigin === 'selection') {
      if (sourceText) selectionSourceInput = sourceText;
      if (targetText) selectionTargetInput = targetText;
    } else {
      if (sourceText) formSource = sourceText;
      if (targetText) formTarget = targetText;
    }
    nameSuggestDialog.close();
  }

  async function loadPage(nextCursors: Array<ReadingCursor | null>) {
    if (selected === null || pending) return;
    pending = 'read';
    readError = '';
    try {
      page = await readLibrary(selected, nextCursors.at(-1) ?? null);
      cursors = nextCursors;
      readMode = 'page';
      if (reader) reader.scrollTop = 0;
    } catch (cause) {
      readError = String(cause);
    } finally {
      pending = null;
    }
  }

  async function toggleReadMode() {
    if (!current || current.kind !== 'txt' || pending) return;
    if (readMode === 'chapter') {
      await loadPage([null]);
    } else if (hasChapters) {
      const target = Math.min(savedChapterIndex(current.id), (toc?.chapters.length ?? 1) - 1);
      await openChapter(target);
    }
  }

  observeToast("error", () => catalogError);
  observeToast("success", () => !catalogError ? message : null);
  observeToast("error", () => readError);
  observeToast("error", () => bookmarkError);
</script>

<svelte:window onkeydown={onReaderKeydown} />
<svelte:document onselectionchange={captureChapterSelection} />

{#snippet libraryTranslate()}
    <ReaderTranslateButton active={active && (!fullscreen.enabled || fullscreen.controls)}
      scopeBook={selected !== null ? 'local:' + selected : ''}
      chapterIdentity={selected !== null && chapter ? JSON.stringify([selected, chapter.index]) : ''} authors={authorInputs}
      text={readerTranslationInputs} tocText={readerTocText} titles={readerBookTitles} fallbackQT={viewLang === 'quick'} kind={selected === null ? 'discovery' : 'chapterContent'}
      onPending={pending => { translatingReader = pending; }}
      onResult={(values, engine, settings) => {
        readerTranslationText = values;
        selectedTranslation = settings;
        selectedEngine = engine ?? '';
        if (chapter && values.has(chapter.text) && translationEditRatio !== null) {
          restoreScrollRatio(translationEditRatio);
          translationEditRatio = null;
        }
      }} onAuthors={values => { readerAuthorText = values; }}
      onOriginal={() => { viewLang = 'raw'; }} />
{/snippet}

<section class="heading" hidden={Boolean(current) || fullscreen.enabled} inert={Boolean(current) || fullscreen.enabled}>
  <h1>Thư viện</h1>
  <div class="heading-actions">
    {#if !current}{@render libraryTranslate()}{/if}
    <button
      id="library-stats-btn"
      class="button subtle icon-label"
      type="button"
      title={t('stats.btn')}
      disabled={pending !== null}
      onclick={onStorage}
    >
      <StudioIcon name="layers" size={16} /><span class="hide-xs">Bộ nhớ</span>
    </button>
    <button
      id="library-legacy-import-btn"
      class="button subtle icon-label"
      type="button"
      title="Khôi phục dữ liệu Novel Studio cũ"
      disabled={pending !== null}
      onclick={onRecover}
    >
      <StudioIcon name="download" size={16} /><span class="hide-xs">Khôi phục</span>
    </button>
    <button class="button subtle icon-label" type="button" title="Quản lý Từ điển / Name riêng" disabled={pending !== null} onclick={openNameManager}>
      <StudioIcon name="text" size={16} /><span class="hide-xs">Từ điển</span>
    </button>
    <button class="button primary icon-label" type="button" disabled={pending !== null} onclick={addBooks}>
      <StudioIcon name="plus" size={16} /><span>{pending === 'import' ? 'Đang mở…' : 'Thêm truyện'}</span>
    </button>
  </div>
</section>

<div class="workspace" class:shelf-view={!current} class:reading-view={Boolean(current)}>
  <aside class="shelf" aria-label="Truyện đã lưu" hidden={Boolean(current) || fullscreen.enabled} inert={Boolean(current) || fullscreen.enabled}>
    <div class="shelf-head">
      <h2>Truyện đã lưu</h2>
      {#if shelfBooks.length}
        <div class="shelf-filters">
          <input type="search" aria-label="Tìm truyện hoặc tác giả" placeholder="Tìm theo tên truyện…" bind:value={query} oninput={() => shelfPage = 0} />
          {#if categoryNames.length}
            <CategoryFilterDialog names={categoryNames} value={categoryFilter} onApply={applyCategoryFilter} />
          {/if}
        </div>
      {/if}
    </div>
    {#if catalogError}
      <button class="button" type="button" disabled={pending !== null} onclick={reload}>Tải lại danh mục</button>
    {/if}
    {#if pending === 'load'}
      <div class="shelf-loading"><Skeleton variant={current ? 'lines' : 'covers'} /></div>
    {:else if shelfWindow.length}
      <ul class="shelf-items">
        {#each shelfWindow as book (cardKey(book))}
          {@const item = book.entry}
          <li class="shelf-card">
            <button class="shelf-book" type="button" aria-pressed={book.type === 'file' && selected === book.entry.id}
              disabled={pending !== null} onclick={() => openShelfBook(book)} use:longPress={event => bookActions.open(event, book)}>
              {#if book.type === 'file'}
                <BookCover title={item.title} url={book.entry.cover_url} id={book.entry.id} revision={coverRevision} />
              {:else}
                <BookCover title={item.title} url={book.entry.cover} referer={book.entry.url} extensionId={book.entry.extension} />
              {/if}
              <div class="book-info">
                <div class="book-row-top">
                  <span class="book-title reader-card-title" title={readerLabel(item.title)}>{readerLabel(item.title)}</span>
                  <span class="kind-tag" class:is-zip={book.type === 'online' || book.entry.kind === 'zip'}
                    class:is-epub={book.type === 'file' && book.entry.kind === 'epub'}
                    title={book.type === 'online' ? book.entry.source : undefined}>{book.type === 'online' ? book.entry.source || 'Truyện online' : book.entry.kind.toUpperCase()}</span>
                </div>
                <div class="book-row-meta">
                  {#if book.type === 'file'}
                    <small>{readerAuthor(book.entry.profile?.author) || (selected === book.entry.id ? 'Đang mở' : book.entry.last_chapter !== undefined ? `Chương ${book.entry.last_chapter + 1}` : 'Chưa đọc')}</small>
                    {#if book.entry.size}<small class="num-stat">{formatSize(book.entry.size)}</small>{/if}
                  {:else}
                    <small>{readerAuthor(book.entry.profile?.author) || book.entry.chapter || book.entry.source}</small>
                  {/if}
                </div>
              </div>
            </button>
            <button type="button" class="book-info-trigger shelf-more" aria-haspopup="true" aria-label={`Thao tác với ${item.title}`}
              disabled={pending !== null} onclick={event => bookActions.open(event, book)}><span aria-hidden="true">i</span></button>
          </li>
        {/each}
      </ul>
      {#if shelfPages > 1}
        <nav class="shelf-pager" aria-label="Trang thư viện">
          <button class="button" type="button" disabled={clampedShelfPage === 0} onclick={() => shelfPage = clampedShelfPage - 1}>Trước</button>
          <span>{clampedShelfPage + 1}/{shelfPages} · {matchedBooks.length.toLocaleString('vi')} truyện</span>
          <button class="button" type="button" disabled={clampedShelfPage + 1 === shelfPages} onclick={() => shelfPage = clampedShelfPage + 1}>Sau</button>
        </nav>
      {/if}
    {:else if !catalogError}
      <p class="shelf-empty">{shelfBooks.length ? 'Không tìm thấy truyện.' : 'Thư viện đang trống.'}</p>
    {/if}
  </aside>

  <section
    class="proof reader reader-paper"
    class:reader-immersive={fullscreen.enabled}
    data-paper={$readerPrefs.paper} data-width={$readerPrefs.width} data-font={$readerPrefs.font}
    data-fullscreen-scrollbar={$readerPrefs.fullscreenScrollbar}
    style:--reader-weight={$readerPrefs.weight} style:--reader-letter-spacing={$readerPrefs.letterSpacing + 'px'}
    style:--reader-page-gutter={$readerPrefs.gutter + 'px'}
    style:--reader-size={$readerPrefs.size + 'px'} style:--reader-spacing={$readerPrefs.line}
    style:--reader-align={$readerPrefs.align} style:--reader-paragraph-gap={$readerPrefs.paragraph + 'em'}
    style:--reader-indent={$readerPrefs.indent + 'em'}
    hidden={!current}
    aria-label="Khung đọc"
    aria-busy={pending === 'read' || pending === 'translate'}
  >
    {#if current}
      {#if fullscreen.enabled && !fullscreen.controls && $readerPrefs.miniHeader}
        <ReaderMiniHeader book={readerLabel(current.title)} title={readerLabel(chapter ? displayedChapterTitle : current.title)} progress={readProgress + '%'} />
      {/if}
      <header class="proof-head reader-header" hidden={fullscreen.enabled && !fullscreen.controls}
        inert={fullscreen.enabled && !fullscreen.controls}>
        <BackButton label="Về kệ sách" disabled={pending !== null} onclick={async () => {
          await fullscreen.set(false);
          if (!fullscreen.enabled) { selected = null; readError = ''; }
        }} />
        <div class="reader-title-group">
          <small title={readerLabel(current.title)}>{readerLabel(current.title)}</small>
          <h2 title={readerLabel(chapter ? displayedChapterTitle : current.title)}>{readerLabel(chapter ? displayedChapterTitle : current.title)}</h2>
        </div>
        <div class="proof-actions">
          {#if readMode === 'chapter' && chapter}
            <div class="lang-segmented reader-lang-switch" role="group" aria-label="Chế độ hiển thị">
              <button type="button" class="seg-btn" class:active={viewLang === 'raw'} aria-pressed={viewLang === 'raw'}
                disabled={pending !== null} onclick={() => void switchViewLang('raw')}>Gốc</button>
              <button type="button" class="seg-btn" class:active={viewLang === 'trans'} aria-pressed={viewLang === 'trans'}
                disabled={pending !== null} onclick={() => void switchViewLang('trans')}>Dịch</button>
              <button type="button" class="seg-btn" class:active={viewLang === 'quick'} aria-pressed={viewLang === 'quick'}
                disabled={pending !== null} onclick={() => void switchViewLang('quick')}>QT</button>
            </div>
          {/if}
          {#if chapter || page}
            <button type="button" class="studio-icon-btn" title="Nghe truyện" aria-label="Nghe truyện" disabled={pending !== null}
              onclick={() => listenToBook()}><StudioIcon name="headphones" size={19} /></button>
          {/if}
          {#if !chapter && page}
            <button class="studio-icon-btn" type="button" title="Hỏi AI" aria-label="Hỏi AI"
              disabled={pending !== null} onclick={openReaderAi}><StudioIcon name="chat" size={18} /></button>
          {/if}
          {#if hasChapters}
            <button class="studio-icon-btn" type="button" aria-expanded={tocOpen} title="Mục lục" aria-label="Mục lục"
              disabled={pending !== null} onclick={() => (tocOpen = !tocOpen)}><StudioIcon name="list" size={18} /></button>
          {/if}
          <button class="studio-icon-btn" type="button" title="Dấu trang & Ghi chú" aria-label="Dấu trang"
            disabled={pending !== null} onclick={() => void openBookmarksModal()}><StudioIcon name="bookmark" size={18} /></button>
          <button class="studio-icon-btn" type="button" title="Tùy chọn đọc" aria-label="Tùy chọn đọc" onclick={() => readingOptions.showModal()}>
            <StudioIcon name="sliders" size={18} />
          </button>
          <button class="studio-icon-btn" type="button" disabled={fullscreen.busy}
            title={fullscreen.enabled ? 'Thoát toàn màn hình (Esc)' : 'Toàn màn hình (F11)'}
            aria-label={fullscreen.enabled ? 'Thoát toàn màn hình' : 'Toàn màn hình'} onclick={() => fullscreen.set(!fullscreen.enabled)}>
            <StudioIcon name={fullscreen.enabled ? 'shrink' : 'fullscreen'} size={18} />
          </button>
          {#if readMode === 'chapter' && chapter}
            <button class="studio-icon-btn" type="button" title="Thao tác chương" aria-label="Thao tác chương"
              disabled={pending !== null} onclick={() => readerTools.showModal()}><StudioIcon name="more" size={18} /></button>
          {/if}
        </div>
      </header>
    {/if}

    {#if active && selectionSnapshot && chapterTextNode}
      <ReaderSelectionToolbar selected={selectionSnapshot} container={chapterTextNode} onEdit={editSelectedName} onDismiss={dismissSelection}
        onListen={() => { const offset = selectionSnapshot?.start; dismissSelection(); listenToBook(offset); }}
        onTools={tool => openReaderTextTools(tool, true)} external={externalTranslation} engine={nameEngine === 'qt' ? 'QT' : 'Dịch Ngay'} />
    {/if}

    {#if current && (!fullscreen.enabled || fullscreen.controls)}
      <div class="reader-translation-tools">{@render libraryTranslate()}</div>
    {/if}
    {#if readError}
      <div class="reader-file-error notice error" hidden={fullscreen.enabled && !fullscreen.controls}>
        <span>{readError}</span>

        {#if current}
          <button class="button" type="button" disabled={pending !== null} onclick={() => openBook(current.id)}>
            Mở lại từ đầu
          </button>
        {/if}
      </div>
    {/if}

    {#if tocOpen && toc && hasChapters && (!fullscreen.enabled || fullscreen.controls)}
      <div class="toc-panel" role="region" aria-label="Mục lục chương">
        {#if current}
          <button class="toc-book-link" type="button" onclick={() => localInfo.showModal()} aria-label={'Thông tin ' + current.title}>
            <span><BookCover id={current.id} title={current.title} revision={coverRevision} /></span>
            <span><strong>{readerLabel(current.title)}</strong><small>{readerAuthor(current.profile?.author)}</small></span><StudioIcon name="chevron" size={16} />
          </button>
        {/if}
        <div class="toc-bar">
          <input
            type="search"
            aria-label="Tìm chương trong mục lục"
            placeholder="Tìm tiêu đề hoặc số thứ tự…"
            bind:value={tocQuery}
          />
          <span class="num-stat">{filteredChapters.length} chương</span>
        </div>
        <ul class="toc-list">
          {#each filteredChapters as item (item.index)}
            <li>
              <button
                type="button"
                class:active={chapter?.index === item.index && readMode === 'chapter'}
                disabled={pending !== null}
                onclick={() => openChapter(item.index)}
              >
                <span class="toc-idx num-stat">{item.index + 1}</span>
                <span class="toc-name">{readerLabel(item.title)}</span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events (Keyboard invokes fullscreen controls from the window handler.) -->
    <div
      class="proof-body reading-body reader-scrollbar"
      bind:this={reader}
      role="region"
      tabindex="0"
      aria-label="Nội dung trang"
      onmouseup={captureChapterSelection}
      onkeyup={captureChapterSelection}
      onscroll={handleReaderScroll}
      onclick={fullscreen.tap}
    >
      {#if pending === 'read'}
        <ReaderLoading />
      {:else if readMode === 'chapter' && chapter}
        {#key `${selected}-${chapter.index}`}
        <article class="reading-page reader-prose">
          <h3 class="chapter-heading" class:visually-hidden={titleIsFirstLine}>{readerLabel(displayedChapterTitle)}</h3>
          {#if chapter.truncated}
            <p class="notice">Chương vượt quá 2 MB, đang hiển thị phần đầu.</p>
          {/if}
          {#if awaitingTranslation(chapter.text) && displayedChapterText === chapter.text}<ReaderLoading message="Đang dịch chương" />{/if}
          <div bind:this={chapterTextNode} style:visibility={awaitingTranslation(chapter.text) && displayedChapterText === chapter.text ? 'hidden' : undefined}>
            <ReaderParagraphs text={displayedChapterText} anchor={current ? listeningAnchor(current.id, chapter.index) : ''} {active} />
          </div>
        </article>
        {/key}
      {:else if readMode === 'page' && page?.text}
        <article class="reading-page reader-prose"><ReaderParagraphs text={readerLabel(page.text)} anchor={current ? listeningAnchor(current.id) : ''} {active} /></article>
      {:else if !readError}
        <div class="empty">
          <div class="paper" aria-hidden="true"><span></span><span></span><span></span></div>
          {#if page}
            <h3>Tệp không có nội dung</h3>
          {:else}
            <h3>{books.length ? 'Chọn một truyện để đọc' : 'Thêm truyện để bắt đầu đọc'}</h3>
          {/if}
        </div>
      {/if}
    </div>

    {#if readMode === 'chapter' && chapter}
      <footer class="proof-footer reader-footer" hidden={fullscreen.enabled && !fullscreen.controls} inert={fullscreen.enabled && !fullscreen.controls}>
        <button
          class="button subtle icon-label"
          type="button"
          disabled={pending !== null || chapter.index <= 0}
          onclick={() => chapter && openChapter(chapter.index - 1)}
        >
          <StudioIcon name="back" size={16} /><span>Trước</span>
        </button>
        <span class="reader-footer-status num-stat" aria-live="polite">
          Ch.{chapter.index + 1}/{chapter.total_chapters} · {readProgress}%
        </span>
        <button
          class="button primary icon-label"
          type="button"
          disabled={pending !== null || chapter.index + 1 >= chapter.total_chapters}
          onclick={() => chapter && openChapter(chapter.index + 1)}
        >
          <span>Sau</span><StudioIcon name="forward_nav" size={16} />
        </button>
      </footer>
    {:else if readMode === 'page' && page}
      <footer class="proof-footer reader-footer" hidden={fullscreen.enabled && !fullscreen.controls} inert={fullscreen.enabled && !fullscreen.controls}>
        <span class="num-stat" aria-live="polite">Trang {cursors.length}</span>
        <div class="proof-actions">
          <BackButton label="Trang trước" disabled={pending !== null || cursors.length < 2} onclick={() => loadPage(cursors.slice(0, -1))} />
          <button
            class="button primary"
            type="button"
            disabled={pending !== null || !page.next}
            onclick={() => page?.next && loadPage([...cursors, page.next])}
          >
            Trang sau
          </button>
        </div>
      </footer>
    {/if}
  </section>
</div>

<!-- Dialog 1: Edit Name V3 từ đoạn bôi đen -->
<dialog bind:this={selectionNameDialog} class="modal-box" aria-labelledby="sel-name-title">
  <form onsubmit={saveSelectionName}>
    <header class="modal-head">
      <h2 id="sel-name-title">Sửa Name riêng theo đoạn chọn</h2>
      <button type="button" class="button subtle" onclick={() => selectionNameDialog.close()}>
        Đóng
      </button>
    </header>
    <p class="modal-hint">
      {#if mappingBusy}
        Đang tìm cụm gốc…
      {:else if selectionMapped?.source_candidate}
        Tên dịch sẽ lưu vào <strong>{nameSetState.active_set}</strong>.
      {:else}
        Nhập hoặc chọn cụm chữ Hán gốc để gán tên tiếng Việt.
      {/if}
    </p>

    {#if selectionMapped?.name_suggestions?.length}
      <div class="chip-row" aria-label="Gợi ý cụm gốc trong câu">
        {#each selectionMapped.name_suggestions as sug (sug)}
          <button
            type="button"
            class="chip-btn"
            class:active={selectionSourceInput === sug}
            onclick={() => (selectionSourceInput = sug)}
          >
            {sug}
          </button>
        {/each}
      </div>
    {/if}

    <div class="field-grid">
      <label class="field-label">
        <span>Tên gốc (Tiếng Trung)</span>
        <input
          type="text"
          required
          placeholder="Ví dụ: 萧炎"
          bind:value={selectionSourceInput}
        />
      </label>
      <label class="field-label">
        <span>Tên dịch (Tiếng Việt)</span>
        <div class="input-with-btn">
          <input
            type="text"
            required
            placeholder="Ví dụ: Tiêu Viêm"
            bind:value={selectionTargetInput}
          />
          <button
            type="button"
            class="button"
            disabled={!selectionSourceInput.trim()}
            onclick={() => openNameSuggestFrom('selection')}
          >
            Gợi ý Hán-Việt
          </button>
        </div>
      </label>
    </div>

    <div class="chip-row" aria-label="Viết hoa tên dịch">
      <button type="button" class="chip-btn" title="Viết thường" onclick={() => { selectionTargetInput = selectionTargetInput.toLocaleLowerCase('vi'); }}>aa</button>
      <button type="button" class="chip-btn" title="Viết hoa đầu từng từ" onclick={() => {
        selectionTargetInput = selectionTargetInput.toLocaleLowerCase('vi').replace(/(^|[^\p{L}])(\p{L})/gu, (_, prefix, letter) => prefix + letter.toLocaleUpperCase('vi'));
      }}>Aa Aa</button>
      <button type="button" class="chip-btn" title="Viết hoa toàn bộ" onclick={() => { selectionTargetInput = selectionTargetInput.toLocaleUpperCase('vi'); }}>AA</button>
    </div>

    {#if selectionMapped?.source_context}
      <div class="context-card">
        <div><small>Ngữ cảnh gốc:</small> <span>{selectionMapped.source_context}</span></div>
        <div><small>Ngữ cảnh dịch:</small> <span>{selectionMapped.translated_context}</span></div>
      </div>
    {/if}

    <div class="dialog-actions">
      {#if selectionExistingMeta}
        <button
          type="button"
          class="button"
          disabled={pending !== null}
          onclick={deleteSelectionName}
        >
          Xóa khỏi {selectionExistingMeta.setName}
        </button>
      {/if}
      <button type="button" class="button" onclick={() => selectionNameDialog.close()}>Hủy</button>
      <button type="submit" class="button primary" disabled={mappingBusy || pending !== null}>
        {selectionExistingMeta ? 'Cập nhật và dịch lại' : 'Lưu và dịch lại'}
      </button>
    </div>
  </form>
</dialog>

<!-- Dialog 2: Quản lý Name riêng / VP / Lịch sử / Server DichNgay -->
<dialog bind:this={nameManagerDialog} class="modal-box modal-wide" aria-labelledby="name-mgr-title">
  <header class="modal-head">
    <div>
      <h2 id="name-mgr-title">Name riêng &amp; Từ điển dịch thuật</h2>
      <p class="modal-hint">
        Scope hiện tại: <strong>{current ? current.title : 'Toàn cục'}</strong> · Bộ đang áp dụng:
        <strong>{nameSetState.active_set}</strong> (v{nameSetState.version})
      </p>
    </div>
    <button type="button" class="button subtle" onclick={() => nameManagerDialog.close()}>
      Đóng
    </button>
  </header>

  <div class="tab-strip" role="tablist">
    <button
      type="button"
      class="tab-btn"
      class:active={nameTab === 'entries'}
      onclick={() => (nameTab = 'entries')}
    >
      Danh sách từ ({Object.keys(activeDictEntries).length})
    </button>
    <button
      type="button"
      class="tab-btn"
      class:active={nameTab === 'bulk'}
      onclick={() => (nameTab = 'bulk')}
    >
      Nhập / Xuất nhanh
    </button>
    <button
      type="button"
      class="tab-btn"
      class:active={nameTab === 'history'}
      onclick={() => (nameTab = 'history')}
    >
      Lịch sử ({nameHistory.length})
    </button>
    <button
      type="button"
      class="tab-btn"
      class:active={nameTab === 'server'}
      onclick={() => (nameTab = 'server')}
    >
      Bộ nhớ dịch
    </button>
  </div>

  {#if nameTab === 'entries'}
    <div class="dict-toolbar">
      <label class="inline-field">
        <span>Loại từ điển</span>
        <select bind:value={dictType}>
          <option value="name">Name (Tên riêng)</option>
          <option value="vp">VietPhrase (Cụm từ)</option>
        </select>
      </label>
      <label class="inline-field">
        <span>Phạm vi</span>
        <select bind:value={dictScope}>
          <option value="book">Theo truyện đang mở</option>
          <option value="global">Dùng chung toàn cục</option>
        </select>
      </label>
      {#if dictScope === 'book' && dictType === 'name'}
        <label class="inline-field">
          <span>Bộ Name</span>
          <select
            value={nameSetState.active_set}
            onchange={(e) => switchActiveNameSet((e.currentTarget as HTMLSelectElement).value)}
          >
            {#each Object.keys(nameSetState.sets) as sName (sName)}
              <option value={sName}>{sName}</option>
            {/each}
          </select>
        </label>
        <div class="set-add-inline">
          <input
            type="text"
            placeholder="Tên bộ mới…"
            bind:value={newSetName}
          />
          <button
            type="button"
            class="button"
            disabled={!newSetName.trim() || pending !== null}
            onclick={createNewNameSet}
          >
            + Tạo bộ
          </button>
          {#if Object.keys(nameSetState.sets).length > 1}
            <button
              type="button"
              class="button subtle"
              disabled={pending !== null}
              onclick={deleteCurrentNameSet}
            >
              Xóa bộ
            </button>
          {/if}
        </div>
      {/if}
    </div>

    <form class="entry-add-bar" onsubmit={saveManagerSingleEntry}>
      <input
        type="text"
        required
        placeholder="Tên gốc tiếng Trung (VD: 萧炎)"
        bind:value={formSource}
      />
      <input
        type="text"
        required
        placeholder="Tên dịch tiếng Việt (VD: Tiêu Viêm)"
        bind:value={formTarget}
      />
      <button
        type="button"
        class="button"
        disabled={!formSource.trim()}
        onclick={() => openNameSuggestFrom('manager')}
      >
        Gợi ý
      </button>
      <button type="submit" class="button primary" disabled={pending !== null}>
        Lưu mục
      </button>
    </form>

    <div class="table-filter-bar">
      <input
        type="search"
        placeholder="Lọc theo chữ Hán hoặc nghĩa tiếng Việt…"
        bind:value={entryFilter}
      />
      <span class="num-stat">{filteredDictRows.length} mục</span>
    </div>

    <div class="dict-table-wrap">
      <table class="dict-table">
        <thead>
          <tr>
            <th>Tên gốc</th>
            <th>Tên dịch</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {#each filteredDictRows as [src, tgt] (src)}
            <tr>
              <td class="cjk-cell">{src}</td>
              <td>{tgt}</td>
              <td class="action-cell">
                <button
                  type="button"
                  class="button subtle"
                  onclick={() => {
                    formSource = src;
                    formTarget = tgt;
                  }}
                >
                  Sửa
                </button>
                <button
                  type="button"
                  class="button subtle"
                  disabled={pending !== null}
                  onclick={() => removeManagerEntry(src)}
                >
                  Xóa
                </button>
              </td>
            </tr>
          {:else}
            <tr>
              <td colspan="3" class="empty-cell">Chưa có mục nào trong bộ từ điển này.</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else if nameTab === 'bulk'}
    <form class="bulk-form" onsubmit={applyBulkNameText}>
      <p class="modal-hint">
        Mỗi dòng một cặp theo định dạng <code>Tên_gốc=Tên_dịch</code> (tương thích hoàn toàn với TM
        Translate và Reader Server).
      </p>
      <textarea
        rows="10"
        placeholder="萧炎=Tiêu Viêm&#10;药老=Dược Lão"
        bind:value={bulkText}
      ></textarea>
      <div class="bulk-controls">
        <label class="checkbox-label">
          <input type="checkbox" bind:checked={bulkReplace} />
          <span>Thay thế toàn bộ bộ hiện tại (bỏ chọn nếu chỉ muốn gộp thêm)</span>
        </label>
        <button type="submit" class="button primary" disabled={pending !== null}>
          Áp dụng danh sách
        </button>
      </div>
    </form>
  {:else if nameTab === 'history'}
    <div class="dict-table-wrap">
      <table class="dict-table">
        <thead>
          <tr>
            <th>Thao tác</th>
            <th>Bộ</th>
            <th>Tên gốc</th>
            <th>Tên dịch mới</th>
            <th>Trước đó</th>
          </tr>
        </thead>
        <tbody>
          {#each nameHistory as item (item.event_id)}
            <tr>
              <td><span class="kind-tag">{item.action_type}</span></td>
              <td>{item.set_name}</td>
              <td class="cjk-cell">{item.source_text || '—'}</td>
              <td>{item.target_text || '—'}</td>
              <td>{item.previous_target_text || '—'}</td>
            </tr>
          {:else}
            <tr>
              <td colspan="5" class="empty-cell">Chưa có lịch sử chỉnh sửa Name riêng cho truyện này.</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else if nameTab === 'server'}
    <div class="server-form">
      <div><button type="button" class="button" onclick={async () => {
        nameManagerDialog?.close();
        await fullscreen.set(false);
        if (!fullscreen.enabled) onTranslationSettings();
      }}>Cài đặt dịch thuật</button></div>
      <div class="cache-card">
        <div>
          <strong>Bộ nhớ dịch</strong>
          <p class="modal-hint num-stat">
            {cacheStats.translation_memory_count} câu đã lưu · {cacheStats.chapter_cache_count} chương đã lưu
          </p>
        </div>
        <button
          type="button"
          class="button"
          disabled={pending !== null}
          onclick={clearAllTranslationMemory}
        >
          Xóa bộ nhớ dịch
        </button>
      </div>
    </div>
  {/if}
</dialog>

<!-- Dialog 3: Popup Gợi ý Hán-Việt viết hoa tăng dần & Từ điển (TM Translate flow) -->
<dialog bind:this={nameSuggestDialog} class="modal-box modal-wide" aria-labelledby="suggest-title">
  <header class="modal-head">
    <div>
      <h2 id="suggest-title">Gợi ý Name — {suggestSource}</h2>
      <p class="modal-hint">
        {#if suggestBusy}
          Đang lấy âm Hán-Việt từ DichNgay (tl=hv)…
        {:else}
          Âm Hán-Việt gốc: <strong>{suggestHvRaw}</strong> · Bấm vào 1 dòng để chọn ngay.
        {/if}
      </p>
    </div>
    <button type="button" class="button subtle" onclick={() => nameSuggestDialog.close()}>
      Đóng
    </button>
  </header>

  <div class="suggest-split">
    <div class="suggest-col">
      <h3>Biến thể Hán-Việt viết hoa tăng dần</h3>
      <table class="dict-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Gốc</th>
            <th>Hán-Việt</th>
          </tr>
        </thead>
        <tbody>
          {#each suggestLeftItems as row (row.index)}
            <tr
              class="clickable-row"
              onclick={() => pickSuggestion(row.source_text, row.han_viet)}
            >
              <td class="num-stat">{row.index}</td>
              <td class="cjk-cell">{row.source_text}</td>
              <td><strong>{row.han_viet}</strong></td>
            </tr>
          {:else}
            <tr>
              <td colspan="3" class="empty-cell">
                {suggestBusy ? 'Đang tải…' : 'Không có gợi ý Hán-Việt.'}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <div class="suggest-col">
      <h3>Gợi ý từ Name / VietPhrase</h3>
      <table class="dict-table">
        <thead>
          <tr>
            <th>Tên gợi ý</th>
            <th>Nguồn</th>
            <th>Chọn</th>
          </tr>
        </thead>
        <tbody>
          {#each suggestRightItems as row (row.index)}
            <tr>
              <td><strong>{row.target_text}</strong></td>
              <td><span class="kind-tag">{row.origin}</span></td>
              <td>
                <button
                  type="button"
                  class="button subtle"
                  onclick={() => pickSuggestion(row.source_text, row.target_text)}
                >
                  Dùng
                </button>
              </td>
            </tr>
          {:else}
            <tr>
              <td colspan="3" class="empty-cell">Chưa có mục trùng trong từ điển.</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
</dialog>

<ChapterEditDialog bind:this={chapterEditor} save={saveChapterEdit} />

<QuickTermEditor bind:this={quickTermEditor} />
<ReaderTextTools bind:this={textTools} />
<ReaderAiChat bind:this={readerAiChat} />

<dialog bind:this={readerTools} class="modal-box reader-tools" aria-labelledby="library-reader-tools-title">
  <h2 id="library-reader-tools-title">Thao tác chương</h2>
  <div class="lang-segmented" role="group" aria-label="Nội dung truyện">
    <button type="button" class="seg-btn" class:active={viewLang === 'raw'} aria-pressed={viewLang === 'raw'}
      onclick={() => { readerTools.close(); void switchViewLang('raw'); }}>Bản gốc</button>
    <button type="button" class="seg-btn" class:active={viewLang === 'trans'} aria-pressed={viewLang === 'trans'}
      onclick={() => { readerTools.close(); void switchViewLang('trans'); }}>Bản dịch</button>
    <button type="button" class="seg-btn" class:active={viewLang === 'quick'} aria-pressed={viewLang === 'quick'}
      onclick={() => { readerTools.close(); void switchViewLang('quick'); }}>Dịch QT</button>
    <button class="button icon-label" type="button" onclick={() => { readerTools.close(); openQuickTerm(); }}>
      <StudioIcon name="edit" size={17} /> Sửa tên và từ khóa QT
    </button>
  </div>
  <button class="button icon-label" type="button" id="library-bookmarks-btn" onclick={() => {
    readerTools.close(); void openBookmarksModal();
  }}><StudioIcon name="bookmark" size={17} /> Dấu trang{current?.bookmark_count ? ` (${current.bookmark_count})` : ''}</button>
  {#if chapter}
    <button class="button icon-label" type="button" onclick={() => { readerTools.close(); openReaderAi(); }}>
      <StudioIcon name="chat" size={17} /> Hỏi AI
    </button>
    <button class="button icon-label" type="button" onclick={() => { readerTools.close(); openReaderTextTools('search'); }}>
      <StudioIcon name="search" size={17} /> Nguyên văn và quy tắc
    </button>
  {/if}
  {#if chapter && !chapter.truncated}
    <button class="button icon-label" type="button" onclick={() => {
      readerTools.close(); if (chapter) chapterEditor.open({ ...chapter, text: chapter.unfiltered_text ?? chapter.text }, !!chapter.edited);
    }}><StudioIcon name="edit" size={17} /> Sửa chương</button>
  {/if}
  <div class="dialog-actions"><button class="button" type="button" onclick={() => readerTools.close()}>Đóng</button></div>
</dialog>

<dialog bind:this={readingOptions} class="modal-box" aria-labelledby="reader-options-title">
  <h2 id="reader-options-title">Tùy chọn đọc</h2>
  <ReaderDisplayFields />
  {#if hasChapters}
      <label class="settings-field">Nguồn bản dịch
        <select bind:value={translateMode} disabled={pending !== null} onchange={onTranslateModeChange}>
          <option value="server">Dịch Ngay</option><option value="tm_translate_beta">Bộ nhớ dịch (thử nghiệm)</option>
        </select>
      </label>
  {/if}
  <div class="reading-actions">
    <button class="button subtle" type="button" disabled={pending !== null}
      onclick={() => { readingOptions.close(); void openNameManager(); }}>Từ điển</button>
    {#if readMode === 'chapter' && chapter}
      {#if viewLang === 'trans'}
        <button class="button subtle" type="button" disabled={pending !== null}
          onclick={() => { readingOptions.close(); void reloadCurrentChapterTranslation(); }}>Dịch lại chương</button>
      {/if}
    {/if}
    {#if current?.kind === 'txt' && hasChapters && toc?.encoding.startsWith('utf-8')}
      <button class="button subtle" type="button" disabled={pending !== null}
        onclick={() => { readingOptions.close(); void toggleReadMode(); }}>
        {readMode === 'chapter' ? 'Đọc theo trang' : 'Đọc theo chương'}
      </button>
    {/if}
  </div>
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => { readerPrefs.set({ ...defaultReaderPrefs }); }}>Mặc định</button>
    <button class="button primary" type="button" onclick={() => readingOptions.close()}>Xong</button>
  </div>
</dialog>

<dialog bind:this={localInfo} aria-label="Thông tin tác phẩm">
  {#if current}
    <header class="toc-title"><h2>{current.title}</h2><button type="button" class="studio-icon-btn" aria-label="Đóng" onclick={() => localInfo.close()}><StudioIcon name="close" /></button></header>
    {#if current.profile?.author}<p>{current.profile.author}</p>{/if}
    <p>{toc?.chapters.length ?? 0} chương · {current.kind.toUpperCase()}</p>
    {#if current.profile?.description}<p>{current.profile.description}</p>{/if}
  {/if}
</dialog>

<LibraryImportReview bind:this={importReview} onSaved={finishImport} />

<LibraryBookActions {onSplit} onRead={(id) => void openBook(id)} bind:this={bookActions} {active} onUpdate={updateShelf}
  displayTitle={readerLabel} displayAuthor={readerAuthor} onCover={() => { coverRevision += 1; }} onOnline={onOpenOnline} />

<dialog id="library-bookmarks-dialog" class="modal-box modal-wide" bind:this={bookmarksDialog} aria-labelledby="library-bookmarks-title">
  <div class="modal-head">
    <div>
      <h2 id="library-bookmarks-title">Dấu trang &amp; Ghi chú</h2>
      {#if current}
        <p class="modal-hint">{current.title}</p>
      {/if}
    </div>
    <button type="button" class="button subtle" onclick={() => bookmarksDialog.close()}>Đóng</button>
  </div>


  {#if chapter}
    <div class="bookmark-add-box">
      <div class="bookmark-add-meta">
        <strong>{displayedChapterTitle}</strong>
        <span class="num-stat">{Math.round(currentScrollRatio() * 100)}%</span>
      </div>
      <div class="input-with-btn">
        <input
          id="bookmark-note-input"
          type="text"
          placeholder="Ghi chú ngắn cho dấu trang (tùy chọn)…"
          bind:value={bookmarkNoteDraft}
          disabled={bookmarkBusy}
        />
        <button
          id="bookmark-add-btn"
          type="button"
          class="button primary"
          disabled={bookmarkBusy}
          onclick={createBookmarkHere}
        >
          Lưu dấu trang
        </button>
      </div>
    </div>
  {/if}

  <div class="bookmark-section">
    <h3>Danh sách dấu trang (<span class="num-stat">{bookmarks.length}</span>)</h3>
    {#if bookmarks.length}
      <ul class="bookmark-list">
        {#each bookmarks as bm (bm.id)}
          <li class="bookmark-row">
            <button
              type="button"
              class="bookmark-jump"
              disabled={bookmarkBusy}
              onclick={() => jumpToBookmark(bm)}
            >
              <span class="bookmark-title">
                Chương {bm.chapter_index + 1}: {bm.chapter_title}
              </span>
              <span class="bookmark-sub">
                {Math.round(bm.ratio * 100)}%{bm.note ? ` · ${bm.note}` : ''}
              </span>
            </button>
            <button
              type="button"
              class="button subtle"
              disabled={bookmarkBusy}
              onclick={() => deleteBookmark(bm.id)}
            >
              Xóa
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="modal-hint">Chưa có dấu trang nào cho truyện này.</p>
    {/if}
  </div>

  <div class="bookmark-section">
    <label class="field-label" for="book-notes-textarea">
      Ghi chú truyện
      <textarea
        id="book-notes-textarea"
        rows="4"
        placeholder="Lưu tóm tắt, cảm nhận hoặc thông tin cần nhớ về truyện…"
        bind:value={bookNotesDraft}
        disabled={bookmarkBusy}
      ></textarea>
    </label>
    <div class="dialog-actions">
      <button
        id="book-notes-save-btn"
        type="button"
        class="button primary"
        disabled={bookmarkBusy}
        onclick={saveBookNotes}
      >
        Lưu ghi chú
      </button>
    </div>
  </div>
</dialog>

<style>
  .reader-translation-tools { display: flex; justify-content: flex-end; }
  .heading[hidden], .shelf[hidden] { display: none; }
  .heading-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex-shrink: 0; }
  .workspace.reading-view { grid-template-columns: minmax(0, 1fr); }
  .shelf { min-width: 0; padding: 0; overflow: hidden; }
  .shelf-head { display: grid; gap: 12px; padding: 16px; }
  .shelf-items { margin: 0; padding: 0; list-style: none; max-height: 46vh; overflow: auto; }
  .shelf-card { position: relative; min-width: 0; }
  .shelf-card .shelf-book { padding-inline-end: 43px; }
  .shelf-card .shelf-more {
    position: absolute; z-index: 1; inset-inline-end: 6px; inset-block-start: 6px;
  }
  .shelf-view .shelf-card .shelf-more { inset-inline-end: 10px; inset-block-start: 10px; }
  .shelf-filters { display: flex; flex-wrap: wrap; gap: 8px; }
  .shelf-filters input { min-width: 0; flex: 1; }
  .shelf-pager { display: flex; gap: 10px; align-items: center; justify-content: space-between; padding: 10px 16px; border-block-start: 1px solid var(--line); }
  .shelf-items .shelf-book {
    width: 100%; min-height: 58px; display: flex; align-items: center; gap: 10px; padding: 9px 14px;
    text-align: start; border: 0; border-top: 1px solid var(--line);
    background: var(--sheet); color: var(--ink); font-weight: 600;
    transition: background-color var(--motion-fast) var(--ease-out);
  }
  .shelf-items button:focus-visible { outline-offset: -3px; }
  .shelf-items button:hover:not(:disabled) { background: var(--inset); }
  .shelf-items button[aria-pressed="true"] {
    background: var(--selection); color: var(--accent); box-shadow: inset 3px 0 var(--accent);
  }
  .reader[hidden] { display: none; }
  .workspace.shelf-view { grid-template-columns: minmax(0, 1fr); }
  .shelf-loading { padding: 0 16px 16px; }
  .book-info { display: grid; gap: 5px; flex: 1; min-width: 0; }
  .shelf-book :global(.reader-cover) { width: 43px; flex-shrink: 0; }
  .shelf-view .shelf-items {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--reader-card-width)), 1fr));
    gap: clamp(12px, 2vw, 22px); padding: 0 16px 16px; overflow: visible; max-height: none;
  }
  .shelf-view .shelf-book {
    height: 100%; display: grid; align-content: start; padding: 8px;
    border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--sheet);
  }
  .shelf-view .shelf-book :global(.reader-cover) { width: 100%; }
  .shelf-view .book-row-top { align-items: start; }
  .shelf-view .book-info { padding: 3px 2px; }
  .shelf-view .shelf-head { grid-template-columns: 1fr minmax(160px, 380px); align-items: center; }
  .shelf-view .shelf-head h2 { margin: 0; }
  @media (max-width: 520px) { .shelf-view .shelf-head { grid-template-columns: 1fr; } }
  .book-row-top, .book-row-meta {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0;
  }
  .book-title, .book-row-meta small:first-child {
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;
  }
  .book-row-meta small { color: var(--muted); font-size: 11.5px; font-weight: 400; }
  .kind-tag {
    max-width: 48%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 0; padding: 1px 6px; border-radius: 4px; font-size: 10.5px; font-weight: 700;
    letter-spacing: 0.03em; background: var(--inset); color: var(--muted); border: 1px solid var(--line);
  }
  .kind-tag.is-zip {
    background: var(--accent-soft); color: var(--accent); border-color: color-mix(in srgb, var(--accent) 32%, var(--line));
  }
  .kind-tag.is-epub {
    background: color-mix(in srgb, #0f766e 12%, var(--inset));
    color: #0f766e;
    border-color: color-mix(in srgb, #0f766e 32%, var(--line));
  }
  :global([data-theme='dark']) .kind-tag.is-epub {
    color: #5eead4;
  }
  .num-stat { font-variant-numeric: tabular-nums; }
  .shelf-empty { padding: 0 16px 16px; color: var(--muted); font-size: 13px; }

  .reader-title-group { min-width: 0; }
  .reader h2 { overflow-wrap: anywhere; }
  .reader .notice .button { margin-top: 8px; }

  .lang-segmented {
    display: inline-flex; align-items: center; padding: 2px;
    border-radius: var(--radius-sm); background: var(--inset); border: 1px solid var(--line);
  }
  .seg-btn {
    border: 0; background: transparent; color: var(--muted); font-weight: 600; font-size: 12px;
    padding: 4px 10px; border-radius: calc(var(--radius-sm) - 2px); cursor: pointer;
    transition: background-color var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
  }
  .seg-btn.active {
    background: var(--accent); color: #fff;
  }

  .toc-panel {
    border-bottom: 1px solid var(--line);
    background: var(--inset);
    padding: 10px 14px 12px;
  }
  .toc-bar {
    display: flex; align-items: center; gap: 10px; margin-bottom: 8px;
  }
  .toc-bar input { flex: 1; min-height: 32px !important; }
  .toc-bar span { font-size: 12px; color: var(--muted); white-space: nowrap; }
  .toc-list {
    list-style: none; margin: 0; padding: 0;
    max-height: 220px; overflow: auto;
    border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--sheet);
  }
  .toc-list button {
    width: 100%; display: grid; grid-template-columns: 40px minmax(0, 1fr);
    align-items: center; gap: 8px; padding: 7px 10px;
    border: 0; border-bottom: 1px solid var(--line);
    background: transparent; color: var(--ink); text-align: start; font-size: 13px;
    transition: background-color var(--motion-fast) var(--ease-out);
  }
  .toc-list li:last-child button { border-bottom: 0; }
  .toc-list button:hover:not(:disabled) { background: var(--inset); }
  .toc-list button.active { background: var(--selection); color: var(--accent); font-weight: 600; }
  .toc-idx { color: var(--muted); font-size: 12px; }
  .toc-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .reader-header { min-height: 54px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px clamp(10px, 2.2vw, 22px); background: var(--reader-page); border-bottom: 1px solid var(--reader-rule); }
  .reader-header h2 { margin: 0; font: 650 clamp(.94rem, 2vw, 1.15rem)/1.25 var(--reader-font); }
  .reader-title-group { flex: 1 1 180px; min-width: 0; }
  .reader-header .proof-actions { margin-left: auto; display: flex; align-items: center; flex-wrap: nowrap; gap: 2px; }
  .reader-lang-switch { margin-inline-end: 4px; }
  .reader-title-group h2, .reader-title-group small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .reader-title-group small { opacity: .73; font-size: .73rem; }
  .reader-header[hidden], .reader-footer[hidden], .reader-file-error[hidden] { display: none; }
  .reader-footer {
    min-height: 50px; display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 8px clamp(10px, 2.5vw, 24px); background: var(--reader-page); border-top: 1px solid var(--reader-rule);
  }
  .reader-footer-status { font-size: .85rem; color: var(--reader-ink); opacity: .78; text-align: center; }
  .reader.reader-immersive {
    display: flex; flex-direction: column; background: var(--reader-page);
  }
  .reader-immersive .proof-head, .reader-immersive .proof-footer {
    position: absolute; z-index: 3; inset-inline: 0; padding-inline: clamp(12px, 5vw, 72px);
    background: var(--reader-page);
  }
  .reader-immersive .proof-head { inset-block-start: env(safe-area-inset-top); border-bottom: 1px solid var(--reader-rule); }
  .reader-immersive .proof-footer { inset-block-end: env(safe-area-inset-bottom); border-top: 1px solid var(--reader-rule); }
  .reader-immersive .toc-panel, .reader-immersive .reader-file-error {
    position: absolute; z-index: 4; inset: 60px 0 auto;
  }
  .reader-immersive .reading-body { flex: 1 1 auto; min-height: 0; max-height: none; }
  .reader-immersive .reading-page { padding-block-start: max(44px, 5vh); padding-block-end: 70px; }
  .reading-body {
    color: var(--reader-ink); background: var(--reader-page);
    min-height: clamp(340px, 68dvh, 860px);
    max-height: max(360px, calc(100dvh - var(--studio-dock, 0px) - 142px));
  }
  @media (max-width: 560px) {
    .hide-xs { display: none; }
    .reader-lang-switch { display: none; }
    .reader-header { padding-inline: 8px; gap: 4px; }
    .reading-body { min-height: 240px; max-height: max(240px, calc(100dvh - var(--studio-dock, 0px) - 210px)); }
    .reading-page { padding: 14px 12px 24px; }
  }
  .reader-tools { width: min(360px, calc(100% - 20px)); }
  .reader-tools > button { display: flex; justify-content: start; width: 100%; margin-block: 8px; }
  .reading-actions { display: flex; gap: 8px; flex-wrap: wrap; padding-block: 10px; border-top: 1px solid var(--line); }
  .reading-body:focus-visible {
    outline: 1px solid color-mix(in srgb, var(--accent) 55%, transparent);
    outline-offset: -1px;
  }
  .reading-page {
    box-sizing: content-box;
    max-width: var(--reader-width); margin-inline: auto; padding: 20px min(var(--reader-page-gutter, 24px), 8vw) 28px;
  }
  .chapter-heading {
    font: 600 1.15em/1.36 var(--reader-font);
    letter-spacing: -0.015em;
    color: var(--reader-ink);
    margin: 0 0 18px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--reader-rule);
  }
  .chapter-heading.visually-hidden {
    position: absolute; clip-path: inset(50%); width: 1px; height: 1px;
    overflow: hidden; margin: 0; padding: 0; border: 0;
  }

  .reading-page { animation: page-appear var(--motion-fast) var(--ease-out); }
  @keyframes page-appear { from { opacity: .7; } }

  .modal-box {
    width: min(560px, calc(100vw - 28px));
    max-height: 86vh;
    overflow: auto;
  }
  .modal-box.modal-wide {
    width: min(820px, calc(100vw - 28px));
  }
  .modal-head {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 8px;
  }
  .modal-head h2 { margin: 0; font-size: 18px; }
  .modal-hint { margin: 4px 0 12px; color: var(--muted); font-size: 13px; }

  .chip-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .chip-btn {
    border: 1px solid var(--line); background: var(--inset); color: var(--ink);
    border-radius: 999px; padding: 3px 10px; font-size: 12.5px; cursor: pointer;
  }
  .chip-btn.active {
    background: var(--selection); color: var(--accent); border-color: var(--accent); font-weight: 600;
  }

  .field-grid { display: grid; gap: 10px; margin-bottom: 12px; }
  .field-label { display: grid; gap: 4px; font-size: 13px; font-weight: 600; }
  .input-with-btn { display: grid; grid-template-columns: 1fr auto; gap: 8px; }

  .context-card {
    display: grid; gap: 4px; padding: 9px 12px; margin-bottom: 12px;
    border-radius: var(--radius-sm); background: var(--inset); border: 1px solid var(--line);
    font-size: 12.5px;
  }
  .context-card small { color: var(--muted); font-weight: 600; }

  .tab-strip {
    display: flex; gap: 6px; flex-wrap: wrap; border-bottom: 1px solid var(--line);
    padding-bottom: 8px; margin-bottom: 12px;
  }
  .tab-btn {
    border: 1px solid transparent; background: transparent; color: var(--muted);
    padding: 5px 11px; border-radius: var(--radius-sm); font-size: 13px; font-weight: 600; cursor: pointer;
  }
  .tab-btn.active {
    background: var(--selection); color: var(--accent); border-color: color-mix(in srgb, var(--accent) 30%, var(--line));
  }

  .dict-toolbar {
    display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin-bottom: 10px;
  }
  .inline-field { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
  .set-add-inline { display: flex; align-items: center; gap: 6px; }
  .set-add-inline input { width: 130px; }

  .entry-add-bar {
    display: grid; grid-template-columns: 1fr 1fr auto auto; gap: 8px; margin-bottom: 10px;
  }
  .table-filter-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px;
  }
  .table-filter-bar input { flex: 1; }
  .table-filter-bar span { font-size: 12px; color: var(--muted); }

  .dict-table-wrap {
    max-height: 280px; overflow: auto; border: 1px solid var(--line); border-radius: var(--radius-sm);
  }
  .dict-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .dict-table th, .dict-table td {
    padding: 7px 10px; border-bottom: 1px solid var(--line); text-align: start;
  }
  .dict-table th { background: var(--inset); font-size: 12px; color: var(--muted); position: sticky; top: 0; }
  .cjk-cell { font-weight: 600; }
  .action-cell { display: flex; gap: 6px; }
  .empty-cell { text-align: center !important; color: var(--muted); padding: 18px !important; }

  .bulk-form, .server-form { display: grid; gap: 10px; }
  .bulk-form textarea { width: 100%; font-family: Consolas, monospace; font-size: 13px; padding: 8px; }
  .bulk-controls { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .checkbox-label { display: flex; align-items: center; gap: 6px; font-size: 13px; }

  .cache-card {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 10px 12px; border-radius: var(--radius-sm); background: var(--inset); border: 1px solid var(--line);
  }

  .suggest-split { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .suggest-col h3 { font-size: 13px; margin: 0 0 6px; color: var(--muted); }
  .clickable-row { cursor: pointer; }
  .clickable-row:hover { background: var(--selection); }

  .bookmark-add-box {
    display: grid; gap: 8px; padding: 10px 12px; margin-bottom: 12px;
    border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--inset);
  }
  .bookmark-add-meta { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; }
  .bookmark-section { display: grid; gap: 8px; margin-top: 12px; }
  .bookmark-section h3 { margin: 0; font-size: 13.5px; color: var(--muted); }
  .bookmark-list {
    list-style: none; margin: 0; padding: 0; max-height: 220px; overflow: auto;
    border: 1px solid var(--line); border-radius: var(--radius-sm);
  }
  .bookmark-row {
    display: flex; align-items: center; gap: 8px; padding: 6px 8px;
    border-bottom: 1px solid var(--line);
  }
  .bookmark-row:last-child { border-bottom: 0; }
  .bookmark-jump {
    flex: 1; min-width: 0; display: grid; gap: 2px; text-align: start;
    border: 0; background: transparent; color: var(--ink); padding: 4px 6px; border-radius: var(--radius-sm); cursor: pointer;
  }
  .bookmark-jump:hover:not(:disabled) { background: var(--inset); }
  .bookmark-title { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bookmark-sub { font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #book-notes-textarea { width: 100%; font-family: inherit; font-size: 13px; padding: 8px; resize: vertical; }

</style>
