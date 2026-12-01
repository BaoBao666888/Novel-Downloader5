import type { ChapterRules } from './split-preferences';
import type { DownloadPreferences } from './reader-behavior';
import type { OnlineVisit } from './reader-history';
import { Channel, invoke } from '@tauri-apps/api/core';

export type AppUpdateStatus = { enabled: boolean; current: string; ready: string | null };
export const checkAppUpdate = () => invoke<AppUpdateStatus>('app_update_check');
export const installAppUpdate = () => invoke<void>('app_update_install');

export type ReaderWebStatus = { url: string | null; lan: boolean };
export const getReaderWebStatus = () => invoke<ReaderWebStatus>('reader_web_status');
export const startReaderWeb = (lan: boolean, port: number) => invoke<ReaderWebStatus>('start_reader_web', { lan, port });
export const stopReaderWeb = () => invoke<ReaderWebStatus>('stop_reader_web');

export type BrowserBookmark = {
  id: string;
  title: string;
  url: string;
  created_at_ms: number;
};
export type BrowserHistoryEntry = {
  title: string;
  url: string;
  visited_at_ms: number;
};
export type BrowserTabInfo = {
  id: number;
  label: string;
  title: string;
  url: string;
  zoom: number;
  mobile: boolean;
};
export type SavedTabEntry = {
  title: string;
  url: string;
  zoom: number;
  mobile: boolean;
};
export type SharedBrowserSnapshot = {
  tabs: BrowserTabInfo[];
  active_tab_id: number | null;
  bookmarks: BrowserBookmark[];
  history: BrowserHistoryEntry[];
  recent_searches: string[];
  saved_tabs: SavedTabEntry[];
  search_engine: string;
  block_ads: boolean;
  online_suggestions: boolean;
};

export const getSharedBrowserState = () => invoke<SharedBrowserSnapshot>('shared_browser_state');
export const checkpointSharedBrowser = () => invoke<void>('shared_browser_checkpoint');
export const studioBrowserTabLimit = 8;
export type BrowserBounds = { x: number; y: number; width: number; height: number; rightRadius?: number };
export const sharedBrowserSetViewport = (bounds: BrowserBounds | null, occlusions?: BrowserBounds[]) =>
  invoke<void>('shared_browser_set_viewport', { bounds, occlusions });
export const sharedBrowserOpen = (url: string, title?: string | null, newTab?: boolean, reveal?: boolean, background?: boolean) =>
  invoke<SharedBrowserSnapshot>('shared_browser_open', {
    url,
    title: title ?? null,
    newTab: newTab ?? false,
    reveal: reveal ?? false,
    background: background ?? false,
  });
export const sharedBrowserFocusTab = (tabId: number) =>
  invoke<SharedBrowserSnapshot>('shared_browser_focus_tab', { tabId });
export const sharedBrowserCloseTab = (tabId: number) =>
  invoke<SharedBrowserSnapshot>('shared_browser_close_tab', { tabId });
export const sharedBrowserNavigate = (tabId: number, url: string) =>
  invoke<SharedBrowserSnapshot>('shared_browser_navigate', { tabId, url });
export const sharedBrowserAction = (tabId: number, action: 'back' | 'forward' | 'reload') =>
  invoke<SharedBrowserSnapshot>('shared_browser_action', { tabId, action });
export const sharedBrowserSetZoom = (tabId: number, zoom: number) =>
  invoke<SharedBrowserSnapshot>('shared_browser_set_zoom', { tabId, zoom });
export const sharedBrowserFind = (tabId: number, query: string, backwards: boolean, reset: boolean) =>
  invoke<boolean>('shared_browser_find', { tabId, query, backwards, reset });
export const sharedBrowserSetMobile = (tabId: number, mobile: boolean) =>
  invoke<SharedBrowserSnapshot>('shared_browser_set_mobile', { tabId, mobile });
export const sharedBrowserSuggest = (query: string) => invoke<string[]>('shared_browser_suggest', { query });
export const sharedBrowserTranslatePage = (tabId: number, action: 'qt' | 'dichNgay' | 'restore') =>
  invoke<number>('shared_browser_translate_page', { tabId, action });
export const sharedBrowserTranslateTab = (tabId: number) =>
  invoke<SharedBrowserSnapshot>('shared_browser_translate_tab', { tabId });
export const sharedBrowserSetPrefs = (prefs: {
  searchEngine?: string | null;
  blockAds?: boolean | null;
  onlineSuggestions?: boolean | null;
}) =>
  invoke<SharedBrowserSnapshot>('shared_browser_set_prefs', {
    searchEngine: prefs.searchEngine ?? null,
    blockAds: prefs.blockAds ?? null,
    onlineSuggestions: prefs.onlineSuggestions ?? null,
  });
export const sharedBrowserAddBookmark = (title: string, url: string) =>
  invoke<SharedBrowserSnapshot>('shared_browser_add_bookmark', { title, url });
export const sharedBrowserRemoveBookmark = (id: string) =>
  invoke<SharedBrowserSnapshot>('shared_browser_remove_bookmark', { id });
export const sharedBrowserDeleteHistoryEntry = (url: string, timestamp?: number) =>
  invoke<SharedBrowserSnapshot>('shared_browser_delete_history_entry', { url, timestamp: timestamp ?? null });
export const sharedBrowserClearCache = () => invoke<SharedBrowserSnapshot>('shared_browser_clear_cache');
export const sharedBrowserClearHistory = () =>
  invoke<SharedBrowserSnapshot>('shared_browser_clear_history');
export const sharedBrowserClearSearches = () =>
  invoke<SharedBrowserSnapshot>('shared_browser_clear_searches');
export const sharedSearchHistory = (edit?: { kind: 'record' | 'delete'; query: string }) =>
  invoke<string[]>('shared_search_history', { edit: edit ?? null });
export const sharedBrowserClearSaved = (kind: 'bookmarks' | 'tabs') =>
  invoke<SharedBrowserSnapshot>('shared_browser_clear_saved', { kind });
export const sharedBrowserRestoreSession = () =>
  invoke<SharedBrowserSnapshot>('shared_browser_restore_session');
export const sharedBrowserClearBrowsingData = () =>
  invoke<SharedBrowserSnapshot>('shared_browser_clear_browsing_data');
export const importWikiCookieFromBrowser = () =>
  invoke<SessionSecretStatus>('import_wiki_cookie_from_browser');

export const listWikiProfiles = () => invoke<string[]>('list_wiki_profiles');
export const openWiki = (profile: string, address: string) =>
  invoke<void>('open_wiki', { options: { profile, address } });

export type WikiWork = {
  id: string;
  title: string;
  url: string | null;
  chapter_count: number | null;
  checked_chapters: number | null;
  local_only: boolean;
  author: string;
  status: string;
  updated_text: string;
  updated_ts: number;
  views: number | null;
  rating: number | null;
  tags: string[];
  notes: string;
  extra_links: string[];
  cover_url: string | null;
  new_chapters: number | null;
  summary: string;
  volumes: string[];
  volumes_checked: boolean;
};
export type WikiBatchKind = 'detail' | 'count' | 'volumes';
export type WikiDetailProgress = {
  account: string; kind: WikiBatchKind; total: number; remaining: number; failed: number; current_title: string | null;
};
export type WikiWorks = {
  account: string; server_count: number | null; rows: WikiWork[]; detail_batch: WikiDetailProgress | null;
};
export const loadWikiWorks = (account: string) => invoke<WikiWorks>('load_wiki_works', { account });
export type WikiBackup = { account: string; books: number };
export type LegacyStudioPreview = {
  reader: LegacyReaderInspect | null; wikidich: WikiBackup | null; errors: string[];
};
export type LegacyStudioResult = {
  reader: LegacyImportResult | null; wikidich: WikiBackup | null; errors: string[];
};
export const pickLegacyStudioFolder = () => invoke<string | null>('pick_legacy_studio_folder');
export const inspectLegacyStudioFolder = (folder: string) =>
  invoke<LegacyStudioPreview>('inspect_legacy_studio_folder', { folder });
export const restoreLegacyStudioFolder = (folder: string, reader: boolean, wikidich: boolean) =>
  invoke<LegacyStudioResult>('restore_legacy_studio_folder', { folder, reader, wikidich });
export const syncWikiWorks = (account: string) => invoke<WikiWorks>('sync_wiki_works', { account });
export const cancelWikiSync = () => invoke<void>('cancel_wiki_sync');
export const runWikiDetailBatch = (account: string, ids?: string[], kind?: WikiBatchKind) =>
  invoke<WikiWorks>('run_wiki_detail_batch', { account, ids, kind });
export const applyWikiCheckedCount = (account: string, bookId: string, count: number) =>
  invoke<WikiWorks>('apply_wiki_checked_count', { account, bookId, count });
export const discardWikiDetailBatch = (account: string) =>
  invoke<WikiWorks>('discard_wiki_detail_batch', { account });
export const removeLocalWikiWorks = (account: string, ids: string[]) =>
  invoke<WikiWorks>('remove_local_wiki_works', { account, ids });
export const updateWikiBookMeta = (
  account: string,
  bookId: string,
  notes: string,
  extraLinks: string[],
) => invoke<WikiWorks>('update_wiki_book_meta', { account, bookId, notes, extraLinks });
export type WikiChapterLink = { number: number; title: string; url: string };
export type WikiChapterPage = { start: number; last: number; page_size: number; rows: WikiChapterLink[] };
export type ChapterTitle = { number: number; title: string };
export type WikiTitleComparison = {
  wiki_count: number; source_count: number; matched: number;
  differences: { wiki: ChapterTitle | null; source: ChapterTitle | null }[];
};
export const compareWikiChapterTitles = (account: string, bookId: string, source: string[]) =>
  invoke<WikiTitleComparison>('compare_wiki_chapter_titles', { account, bookId, source });
export type WikiChapterPreview = { text: string; partial: boolean };
export const listWikiChapters = (account: string, bookId: string, start: number) =>
  invoke<WikiChapterPage>('list_wiki_chapters', { account, bookId, start });
export const previewWikiChapter = (account: string, bookId: string, chapterUrl: string) =>
  invoke<WikiChapterPreview>('preview_wiki_chapter', { account, bookId, chapterUrl });
export type WikiChapterEdit = { title: string; content: string; revision: string };
export const loadWikiChapterEdit = (account: string, bookId: string, chapterUrl: string) =>
  invoke<WikiChapterEdit>('load_wiki_chapter_edit', { account, bookId, chapterUrl });
export type WikiChapterDraft = { chapter: WikiChapterLink; original: WikiChapterEdit; title: string; content: string };
export type WikiChapterBatchFailure = { chapter_url: string; message: string };
export type WikiChapterCheckStatus = 'ready' | 'already_saved' | 'conflict';
export type WikiChapterCheckReport = {
  rows: { chapter_url: string; status: WikiChapterCheckStatus }[];
  failure: WikiChapterBatchFailure | null;
  canceled: boolean;
};
export type WikiChapterBatchReport = {
  saved: string[];
  failure: WikiChapterBatchFailure | null;
  canceled: boolean;
  local_warning: string | null;
};
export const listWikiChapterDrafts = (account: string, bookId: string) =>
  invoke<WikiChapterDraft[]>('list_wiki_chapter_drafts', { account, bookId });
export const exportWikiChapterDrafts = (account: string, bookId: string) =>
  invoke<number | null>('export_wiki_chapter_drafts', { account, bookId });
export const importWikiChapterDrafts = (account: string, bookId: string) =>
  invoke<{ added: number; kept: number; drafts: WikiChapterDraft[] } | null>('import_wiki_chapter_drafts', { account, bookId });
export const storeWikiChapterDraft = (account: string, bookId: string, draft: WikiChapterDraft) =>
  invoke<WikiChapterDraft[]>('store_wiki_chapter_draft', { account, bookId, draft });
export const removeWikiChapterDrafts = (account: string, bookId: string, chapterUrls: string[]) =>
  invoke<void>('remove_wiki_chapter_drafts', { account, bookId, chapterUrls });
export const checkWikiChapterBatch = (account: string, bookId: string, chapterUrls: string[]) =>
  invoke<WikiChapterCheckReport>('check_wiki_chapter_batch', { account, bookId, chapterUrls });
export const saveWikiChapterBatch = (account: string, bookId: string, chapterUrls: string[]) =>
  invoke<WikiChapterBatchReport>('save_wiki_chapter_batch', { account, bookId, chapterUrls });
export const saveWikiChapterEdit = (draft: WikiChapterEdit & { account: string; book_id: string; chapter_url: string }) =>
  invoke<string | null>('save_wiki_chapter_edit', { draft });
export const refreshWikiBookDetail = (account: string, bookId: string) =>
  invoke<WikiWorks>('refresh_wiki_book_detail', { account, bookId });

export type CreditPlacement = 'start' | 'end' | { line: number };
export type CreditPreview = { revision: number; rows: { name: string; error: string | null }[] };
export type CreditSample = { before: string; credit: string; after: string };
export type CreditResult = { report: { written: string[]; error: string | null }; can_undo: boolean };
export const chooseCreditFolder = () => invoke<string | null>('choose_credit_folder');
export const previewCredit = (text: string, position: CreditPlacement) =>
  invoke<CreditPreview>('preview_credit', { options: { text, position } });
export const sampleCredit = (revision: number, name: string) => invoke<CreditSample>('sample_credit', { revision, name });
export const saveCredit = (revision: number, selection: string[]) => invoke<CreditResult>('save_credit', { revision, selection });
export const undoCredit = () => invoke<CreditResult>('undo_credit');

export type SourceKind = 'txt' | 'zip' | 'epub' | 'docx' | 'html' | 'markdown';
export type BookProfile = { language?: string; author: string; description: string; categories: string[]; shortcut: boolean };
export const EMPTY_BOOK_PROFILE: BookProfile = { author: '', description: '', categories: [], shortcut: false };

export type LibraryItem = {
  id: number;
  title: string;
  path: string;
  kind: SourceKind;
  edit_on_open?: boolean;
  cover_url?: string;
  profile?: BookProfile;
  size: number;
  last_chapter?: number;
  last_read_ratio?: number;
  bookmark_count?: number;
  notes?: string;
};
export type LibraryBookmark = {
  id: number;
  chapter_index: number;
  chapter_title: string;
  ratio: number;
  note: string;
};
export type LegacyBookStatus = 'ready' | 'already_in_library' | 'missing_source' | 'unsupported_format';
export type LegacyBookPreview = {
  book_id: string;
  title: string;
  author: string;
  source_type: string;
  source_path: string;
  last_chapter?: number | null;
  last_read_ratio?: number | null;
  notes?: string | null;
  chapter_count?: number | null;
  word_count?: number | null;
  status: LegacyBookStatus;
};
export type LegacyReaderInspect = {
  db_path: string;
  total_books: number;
  ready_count: number;
  existing_count: number;
  missing_count: number;
  unsupported_count: number;
  books: LegacyBookPreview[];
};
export type LegacyImportResult = {
  imported: number;
  skipped_existing: number;
  skipped_missing: number;
};
export type ReadingCursor = { offset: number; stamp: string };
export type LibraryPage = { text: string; next: ReadingCursor | null; start_offset: number; end_offset: number; total_bytes: number };
export type LibraryChapterMeta = { index: number; title: string; size: number };
export type LibraryChapterList = {
  book_id: number;
  kind: SourceKind;
  encoding: string;
  chapters: LibraryChapterMeta[];
};
export type LibraryChapterContent = {
  index: number;
  title: string;
  text: string;
  encoding: string;
  total_chapters: number;
  truncated: boolean;
  edited?: boolean;
  unfiltered_text?: string;
};

export const listLibrary = () => invoke<LibraryItem[]>('list_library');
export const pickLibraryImport = () => invoke<string[]>('pick_library_import');
export type BookMetadata = { title: string; author: string; description: string; language: string };
export const inspectLibraryImport = (paths: string[], rules: ChapterRules) =>
  invoke<{ metadata: BookMetadata; chapters: number; error?: string }[]>('inspect_library_import', { paths, rules });
export const libraryImportMetadata = (paths: string[]) => invoke<BookMetadata[]>('library_import_metadata', { paths });
export const libraryBookLanguage = (id: number, embeddedOnly = false) => invoke<string>('library_book_language', { id, embeddedOnly });
export const importLibraryReview = (books: { path: string; title: string; profile: BookProfile; edit_on_open: boolean }[], rules?: ChapterRules) =>
  invoke<{ entries: LibraryItem[]; ids: number[] }>('import_library_review', { books, rules });
export const importLibraryPaths = (paths: string[]) =>
  invoke<{ entries: LibraryItem[]; added: number }>('import_library_paths', { paths });
export const removeLibrary = (id: number) => invoke<LibraryItem[]>('remove_library', { id });
export const readLibrary = (id: number, cursor: ReadingCursor | null) =>
  invoke<LibraryPage>('read_library', { id, cursor });
export const listLibraryChapters = (id: number) => invoke<LibraryChapterList>('list_library_chapters', { id });
export type ReaderCleanupRule = { id: number; source: string; replacement: string; whole_line: boolean };
export const getReaderCleanup = (book: string) => invoke<ReaderCleanupRule[]>('get_reader_cleanup', { book });
export const updateReaderCleanup = (book: string, rule: ReaderCleanupRule, remove = false) =>
  invoke<ReaderCleanupRule[]>('update_reader_cleanup', { book, rule, remove });
export const cleanReaderText = (book: string, text: string) =>
  invoke<string>('clean_reader_text', { book, text });

export type ChapterEdit = { title: string; text: string };
export const writeLibraryChapterEdit = (id: number, chapterIndex: number, edit: ChapterEdit | null) =>
  invoke<void>('write_library_chapter_edit', { id, chapterIndex, edit });
export const readVBookChapterEdit = (extension: string, book: string, chapter: string) =>
  invoke<ChapterEdit | null>('read_vbook_chapter_edit', { extension, book, chapter });
export const writeVBookChapterEdit = (extension: string, book: string, chapter: string, edit: ChapterEdit | null) =>
  invoke<void>('write_vbook_chapter_edit', { extension, book, chapter, edit });
export const readLibraryChapter = (id: number, chapterIndex: number) =>
  invoke<LibraryChapterContent>('read_library_chapter', { id, chapterIndex });
export const saveLibraryProgress = (id: number, chapterIndex: number, ratio: number) =>
  invoke<void>('save_library_progress', { id, chapterIndex, ratio });
export const listLibraryBookmarks = (id: number) =>
  invoke<LibraryBookmark[]>('list_library_bookmarks', { id });
export const addLibraryBookmark = (
  id: number,
  chapterIndex: number,
  chapterTitle: string,
  ratio: number,
  note: string,
) => invoke<LibraryBookmark[]>('add_library_bookmark', { id, chapterIndex, chapterTitle, ratio, note });
export const removeLibraryBookmark = (id: number, bookmarkId: number) =>
  invoke<LibraryBookmark[]>('remove_library_bookmark', { id, bookmarkId });
export const updateLibraryNotes = (id: number, notes: string) =>
  invoke<string | null>('update_library_notes', { id, notes });
export type TranslationMode = 'server' | 'tm_translate_beta';

export type TranslateBatchConfig = {
  serverUrl: string;
  maxChars: number;
  delayMs: number;
  retryCount: number;
  retryBackoffMs: number;
  timeoutSec: number;
  targetLang: string;
};

export type NameSetState = {
  sets: Record<string, Record<string, string>>;
  active_set: string;
  version: number;
};

export type VpSetState = {
  entries: Record<string, string>;
  version: number;
};

export type GlobalDictsState = {
  name: Record<string, string>;
  vp: Record<string, string>;
  version: number;
};

export type BookNameHistoryRow = {
  event_id: string;
  book_id: string;
  set_name: string;
  action_type: string;
  source_text: string;
  target_text: string;
  previous_target_text: string;
  origin: string;
  chapter_id: string;
  created_at: string;
};

export type TranslatedChapterView = {
  book_id: number;
  chapter_index: number;
  chapter_id: string;
  title_raw: string;
  title_translated: string;
  raw_text: string;
  translated_text: string;
  translation_mode: string;
  trans_sig: string;
  unit_count: number;
  name_hit_count: number;
  active_set: string;
  name_set_version: number;
  cache_hit_count: number;
  missing_count: number;
};

export type SourceCandidateScore = {
  source: string;
  score: number;
};

export type SelectionNameMapResult = {
  selected_text: string;
  source_candidate: string;
  target_candidate: string;
  match_type: string;
  score: number;
  source_context: string;
  translated_context: string;
  unit_start: number;
  unit_end: number;
  name_suggestions: string[];
  candidates: SourceCandidateScore[];
};

export type SelectionSourceSegmentResult = {
  selected_text: string;
  source_candidate: string;
  translated_candidate: string;
  match_type: string;
  source_context: string;
  translated_context: string;
  source_start: number;
  source_end: number;
  target_start: number;
  target_end: number;
  candidates: SourceCandidateScore[];
};

export type NameSuggestItem = {
  index: number;
  source_text: string;
  han_viet: string;
  google_translate_url: string;
  google_search_url: string;
};

export type NameRightSuggestion = {
  index: number;
  source_text: string;
  target_text: string;
  origin: string;
  score: number;
};

export type NameSuggestResponse = {
  source_text: string;
  han_viet_raw: string;
  items: NameSuggestItem[];
  right_items: NameRightSuggestion[];
};

export type TranslationCacheStats = {
  translation_memory_count: number;
  translation_unit_map_count: number;
  chapter_cache_count: number;
};

export type ClearTranslationCacheOutcome = {
  tm_deleted: number;
  unit_map_deleted: number;
  chapter_cache_deleted: number;
};

export type FreeTextTranslateResult = {
  translated_text: string;
  translation_mode: string;
  target_lang: string;
  active_set: string;
  name_hit_count: number;
  cache_hit_count: number;
  missing_count: number;
};

export type LoadedTextFile = {
  path: string;
  text: string;
  encoding: string;
};

export const getTranslateServerConfig = () =>
  invoke<TranslateBatchConfig>('get_translate_server_config');
export const saveTranslateServerConfig = (config: TranslateBatchConfig) =>
  invoke<TranslateBatchConfig>('save_translate_server_config', { config });
export const getReaderNameSets = (bookId: number | null) =>
  invoke<NameSetState>('get_reader_name_sets', { bookId });
export const saveReaderNameSets = (request: {
  book_id: number | null;
  sets: Record<string, Record<string, string>>;
  active_set?: string | null;
  bump_version?: boolean;
  origin?: string | null;
  chapter_index?: number | null;
}) => invoke<NameSetState>('save_reader_name_sets', { request });
export const updateReaderNameEntry = (request: {
  book_id: number | null;
  source: string;
  target: string;
  set_name?: string | null;
  delete?: boolean;
  chapter_index?: number | null;
  origin?: string | null;
}) => invoke<NameSetState>('update_reader_name_entry', { request });
export const importReaderNameSetText = (
  bookId: number | null,
  setName: string | null,
  rawText: string,
  replace: boolean,
) => invoke<NameSetState>('import_reader_name_set_text', { bookId, setName, rawText, replace });
export const exportReaderNameSetText = (bookId: number | null, setName: string | null) =>
  invoke<string>('export_reader_name_set_text', { bookId, setName });
export const listReaderNameHistory = (bookId: number, limit?: number) =>
  invoke<BookNameHistoryRow[]>('list_reader_name_history', { bookId, limit: limit ?? 100 });
export const getReaderBookVpSet = (bookId: number) =>
  invoke<VpSetState>('get_reader_book_vp_set', { bookId });

export const translateFreeText = (request: {
  text: string;
  translation_mode: TranslationMode;
  target_lang: 'vi' | 'hv';
  set_name?: string | null;
  reader_book?: string;
}, session?: string) => invoke<FreeTextTranslateResult>('translate_free_text', { request, session });

export const editReaderDichNgayName = (source: string, target: string, book?: string) =>
  invoke<void>('edit_reader_dich_ngay_name', { source, target, book });

export const pickAndReadTranslateTextFile = () =>
  invoke<LoadedTextFile | null>('pick_and_read_translate_text_file');

export const exportTranslatedTextFile = (text: string, defaultName?: string | null) =>
  invoke<string | null>('export_translated_text_file', {
    text,
    defaultName: defaultName ?? null,
  });
export const updateReaderBookVpEntry = (
  bookId: number,
  source: string,
  target: string,
  del = false,
) => invoke<VpSetState>('update_reader_book_vp_entry', { bookId, source, target, delete: del });
export const getReaderGlobalDicts = () => invoke<GlobalDictsState>('get_reader_global_dicts');
export const saveReaderGlobalDicts = (
  name?: Record<string, string> | null,
  vp?: Record<string, string> | null,
) => invoke<GlobalDictsState>('save_reader_global_dicts', { name: name ?? null, vp: vp ?? null });
export const translateLibraryChapter = (
  bookId: number,
  chapterIndex: number,
  translationMode: TranslationMode = 'server',
  forceReload = false,
) =>
  invoke<TranslatedChapterView>('translate_library_chapter', {
    bookId,
    chapterIndex,
    translationMode,
    forceReload,
  });
export const reloadReaderChapterTranslation = (
  bookId: number,
  chapterIndex: number,
  translationMode: TranslationMode = 'server',
) =>
  invoke<TranslatedChapterView>('reload_reader_chapter_translation', {
    bookId,
    chapterIndex,
    translationMode,
  });
export const mapReaderSelectionToName = (request: {
  book_id: number;
  chapter_index: number;
  selected_text: string;
  start_offset: number;
  end_offset: number;
  translation_mode: TranslationMode;
  translated_text: string;
}) => invoke<SelectionNameMapResult>('map_reader_selection_to_name', { request });
export const mapReaderSelectionToSource = (request: {
  book_id: number;
  chapter_index: number;
  selected_text: string;
  start_offset: number;
  end_offset: number;
  translation_mode: TranslationMode;
  translated_text: string;
}) => invoke<SelectionSourceSegmentResult>('map_reader_selection_to_source', { request });
export const suggestReaderName = (request: {
  source_text: string;
  book_id: number | null;
  set_name?: string | null;
  dict_type?: string;
  scope?: string;
}) => invoke<NameSuggestResponse>('suggest_reader_name', { request });
export const getReaderTranslationCacheStats = () =>
  invoke<TranslationCacheStats>('get_reader_translation_cache_stats');
export const clearReaderTranslationCache = () =>
  invoke<ClearTranslationCacheOutcome>('clear_reader_translation_cache');

type Match = { num: string | null; title: string | null; source: string };

export type Row = {
  filename: string;
  from_filename: Match;
  from_content: Match;
  error: string | null;
  proposed_name: string | null;
  first_line?: string;
  status: 'proposed' | 'unchanged' | 'missing_number' | 'excluded';
  issues: Array<'invalid_target' | 'duplicate_target' | 'target_exists' | 'target_check_failed'>;
};

export type Preview = { revision: number; rows: Row[]; eligible: string[] };

export type Options = {
  name_format: string;
  strategy: string;
  sort_by: string;
  filename_regexes: string[];
  content_regexes: string[];
  custom_titles: string[] | null;
  include_first_line: boolean;
};

type Operation = { source: string; target: string };
export type Outcome = {
  renamed: Operation[];
  failure: { operation: Operation; error: string } | null;
};

type LineEdit = { file: string; replacement: string };
export type LinePreview = { revision: number; rows: (LineEdit & { current_line: string })[] };
export type LineResult = {
  changed: { file: string; backup: string }[];
  failure: { file: string; error: string; recovery_dir: string | null } | null;
  undo_revision: number | null;
};

export type CombinedRenameOutcome = {
  rename: Outcome | null;
  first_line: LineResult | null;
};

export type PrefaceMode = 'separate' | 'merge' | 'remove';

export type SplitSelection = {
  file: string;
  output_dir: string;
};

export type SplitOptions = {
  pattern: string;
  position: 'before' | 'after';
  rules?: ChapterRules;
  preface_mode: PrefaceMode;
  name_format: string;
};

export type SplitPart = {
  part_index: number;
  boundary_index: number;
  start_byte: number;
  start_char: number;
  title: string;
  filename: string | null;
  preview: string;
  char_count: number;
  is_preface: boolean;
  is_empty: boolean;
  manual: boolean;
  warnings: string[];
  context_before: string;
  context_after: string;
};

export type SplitPreview = {
  revision: number;
  output_dir: string;
  parts: SplitPart[];
  writable_count: number;
  can_undo: boolean;
  can_redo: boolean;
};

export type SplitSearchHit = {
  line_start_byte: number;
  line_start_char: number;
  line_number: number;
  snippet: string;
};

export type SplitOutcome = {
  output_dir: string;
  written: string[];
  skipped_empty: number;
  failure: { filename: string; error: string } | null;
};

export type TocMode = 'append' | 'replace';

export type TextChange = {
  index: number;
  line_number: number;
  before: string;
  after: string;
};

export type TextPreview = {
  revision: number;
  summary: {
    file: string;
    match_count: number;
    changed_count: number;
    toc_entries: number | null;
    changes: TextChange[];
  };
  has_changes: boolean;
};

export type TextResult = {
  outcome: {
    file: string;
    backup: string;
    changed_count: number;
  };
  undo_revision: number | null;
};

export type ArchiveEntry = {
  index: number;
  raw_name: string;
  display_name: string;
  size: number;
  compressed_size: number;
  is_txt: boolean;
  safe: boolean;
  issue: string | null;
};

export type ArchivePreview = {
  revision: number;
  output_dir: string;
  info: {
    archive: string;
    default_output_dir: string;
    entries: ArchiveEntry[];
    total_size: number;
    safe_count: number;
    txt_count: number;
    blocked_count: number;
  };
};

export type EntryPreview = {
  display_name: string;
  encoding: string;
  truncated: boolean;
  text: string;
};

export type ExtractOutcome = {
  output_dir: string;
  extracted: string[];
  failure: { entry: string; error: string } | null;
};

export type MergeEntry = {
  filename: string;
  path: string;
  size: number;
  first_line: string;
};

export type MergePreview = {
  revision: number;
  output_file: string;
  info: {
    folder: string;
    default_output: string;
    entries: MergeEntry[];
    total_size: number;
  };
};

export type MergeOptions = {
  filenames: string[];
  separator: string;
  include_filename_heading: boolean;
  overwrite: boolean;
};

export type MergeOutcome = {
  output_file: string;
  merged_count: number;
  total_chars: number;
};

export const chooseFolder = () => invoke<string | null>('choose_folder');
export const choosePython = () => invoke<string | null>('choose_python');
export const previewRename = (options: Options) => invoke<Preview>('preview_rename', { options });
export const applyRename = (revision: number, selection: string[]) =>
  invoke<Outcome>('apply_rename', { revision, selection });
export const applyRenameWithFirstLine = (
  scanRevision: number,
  renameSelection: string[],
  lineRevision: number | null,
) =>
  invoke<CombinedRenameOutcome>('apply_rename_with_first_line', {
    scanRevision,
    renameSelection,
    lineRevision,
  });
export const previewFirstLine = (scanRevision: number, edits: LineEdit[]) =>
  invoke<LinePreview>('preview_first_line', { scanRevision, edits });
export const applyFirstLine = (revision: number) => invoke<LineResult>('apply_first_line', { revision });
export const undoFirstLine = (revision: number) => invoke<LineResult>('undo_first_line', { revision });

export const chooseSplitFile = () => invoke<SplitSelection | null>('choose_split_file');
export const selectSplitBook = (id: number) => invoke<SplitSelection>('split_library_source', { id });
export const selectSplitSource = (path: string) => invoke<SplitSelection>('select_split_source', { path });
export const addSplitToLibrary = (revision: number, prefaceMode: PrefaceMode, title: string, profile: BookProfile, replaceId?: number) =>
  invoke<number>('add_split_to_library', { revision, prefaceMode, title, profile, replaceId });
export const chooseSplitOutputDir = () => invoke<string | null>('choose_split_output_dir');
export const previewSplit = (options: SplitOptions) => invoke<SplitPreview>('preview_split', { options });
export const refreshSplitView = (revision: number, prefaceMode: PrefaceMode, nameFormat: string) =>
  invoke<SplitPreview>('refresh_split_view', { revision, prefaceMode, nameFormat });
export const nudgeSplitBoundary = (
  revision: number,
  boundaryIndex: number,
  lineDelta: number,
  prefaceMode: PrefaceMode,
  nameFormat: string,
) => invoke<SplitPreview>('nudge_split_boundary', { revision, boundaryIndex, lineDelta, prefaceMode, nameFormat });
export const mergeSplitBoundary = (
  revision: number,
  boundaryIndex: number,
  prefaceMode: PrefaceMode,
  nameFormat: string,
) => invoke<SplitPreview>('merge_split_boundary', { revision, boundaryIndex, prefaceMode, nameFormat });
export const renameSplitBoundary = (
  revision: number,
  boundaryIndex: number,
  title: string,
  prefaceMode: PrefaceMode,
  nameFormat: string,
) => invoke<SplitPreview>('rename_split_boundary', { revision, boundaryIndex, title, prefaceMode, nameFormat });
export const addSplitBoundary = (
  revision: number,
  startByte: number,
  title: string | null,
  prefaceMode: PrefaceMode,
  nameFormat: string,
) => invoke<SplitPreview>('add_split_boundary', { revision, startByte, title, prefaceMode, nameFormat });
export const undoSplit = (revision: number, prefaceMode: PrefaceMode, nameFormat: string) =>
  invoke<SplitPreview>('undo_split', { revision, prefaceMode, nameFormat });
export const redoSplit = (revision: number, prefaceMode: PrefaceMode, nameFormat: string) =>
  invoke<SplitPreview>('redo_split', { revision, prefaceMode, nameFormat });
export const searchSplitText = (revision: number, query: string) =>
  invoke<SplitSearchHit[]>('search_split_text', { revision, query });
export const applySplit = (
  revision: number,
  prefaceMode: PrefaceMode,
  nameFormat: string,
  overwrite: boolean,
) => invoke<SplitOutcome>('apply_split', { revision, prefaceMode, nameFormat, overwrite });

export const chooseTextFile = () => invoke<string | null>('choose_text_file');
export const chooseTocFile = () => invoke<string | null>('choose_toc_file');
export const previewRenumber = (findRegex: string, replaceFormat: string, startNum: number) =>
  invoke<TextPreview>('preview_renumber', { findRegex, replaceFormat, startNum });
export const previewApplyToc = (
  tocRegex: string,
  mainRegex: string,
  mode: TocMode,
  tocContent?: string | null,
) => invoke<TextPreview>('preview_apply_toc', { tocRegex, mainRegex, mode, tocContent: tocContent ?? null });
export const previewReplace = (options: {
  search: string;
  replacement: string;
  use_regex: boolean;
  whole_word: boolean;
  match_case: boolean;
}) => invoke<TextPreview>('preview_replace', { options });
export const applyTextEdit = (revision: number, selectedIndices?: number[]) =>
  invoke<TextResult>('apply_text_edit', { revision, selectedIndices: selectedIndices ?? null });
export const undoTextEdit = (revision: number) => invoke<TextResult>('undo_text_edit', { revision });

export type EncodingOption = {
  id: string;
  label: string;
};

export type TextOpsFont = {
  family: string;
  size: number;
  weight: string;
};

export type FileHistoryEntry = {
  path: string;
  first_opened_at: string;
  last_opened_at: string;
  open_count: number;
};

export type TextOpsPins = {
  find: string[];
  replace: string[];
  split: string[];
  quick_regex: string[];
};

export type AutosaveMeta = {
  id: string;
  path: string;
  title: string;
  encoding: string;
  save_encoding: string;
  content_file: string;
  modified: boolean;
  updated_at: string;
  content_length: number;
};

export type AutosaveDoc = AutosaveMeta & {
  content: string;
};

export type TextOpsState = {
  recent_files: string[];
  history_files: FileHistoryEntry[];
  find_history: string[];
  replace_find_history: string[];
  replace_history: string[];
  split_regex_history: string[];
  split_format_history: string[];
  quick_regex_history: string[];
  pins: TextOpsPins;
  font: TextOpsFont;
  toolbar_visible: boolean;
  word_wrap: boolean;
  autosave_docs: AutosaveMeta[];
};

export type TextOpsStateSnapshot = {
  state: TextOpsState;
  autosave_docs: AutosaveDoc[];
  read_encodings: EncodingOption[];
  save_encodings: EncodingOption[];
};

export type OpenedTextFile = {
  path: string;
  title: string;
  content: string;
  baseline_content: string;
  encoding: string;
  save_encoding: string;
  score: number;
  needs_picker: boolean;
  restored_autosave: boolean;
  autosave_id: string;
  state: TextOpsState;
};

export type EncodingPreviewResult = {
  encoding: string;
  preview: string;
  error: string | null;
};

export type SaveTextFileResult = {
  path: string;
  title: string;
  encoding: string;
  backup: string | null;
  state: TextOpsState;
};

export type FindOptions = {
  search: string;
  use_regex: boolean;
  whole_word: boolean;
  match_case: boolean;
  search_up: boolean;
  cursor_utf16: number;
  selection_start_utf16: number | null;
  selection_end_utf16: number | null;
};

export type FindMatch = {
  found: boolean;
  start_utf16: number;
  end_utf16: number;
  line_number: number;
  matched_text: string;
  wrapped: boolean;
};

export type ContentChange = {
  index: number;
  line_number: number;
  matched: string;
  before: string;
  after: string;
};

export type ContentTransformResult = {
  new_content: string;
  match_count: number;
  changed_count: number;
  toc_entries: number | null;
  truncated: boolean;
  changes: ContentChange[];
};

export type EditorSplitChunk = {
  index: number;
  name: string;
  preview: string;
  char_len: number;
  start_utf16: number;
  end_utf16: number;
  content: string;
};

export type EditorSplitResult = {
  chunks: EditorSplitChunk[];
};

export type ChunkSearchHit = {
  index: number;
  chunk_index: number;
  line_number: number;
  snippet: string;
};

export type ChunkSearchResult = {
  total: number;
  hits: ChunkSearchHit[];
};

export type SplitChunksSaveResult = {
  output_dir: string;
  count: number;
};

export const textOpsGetState = () => invoke<TextOpsStateSnapshot>('text_ops_get_state');
export const textOpsChooseFiles = () => invoke<string[]>('text_ops_choose_files');
export const textOpsChooseSingleTextFile = (title?: string) =>
  invoke<[string, string] | null>('text_ops_choose_single_text_file', { title: title ?? null });
export const textOpsOpenFile = (path: string, encoding?: string | null) =>
  invoke<OpenedTextFile>('text_ops_open_file', { path, encoding: encoding ?? null });
export const textOpsPreviewEncoding = (path: string, encoding: string) =>
  invoke<EncodingPreviewResult>('text_ops_preview_encoding', { path, encoding });
export const textOpsSaveFile = (
  path: string,
  content: string,
  encoding: string,
  createBackup: boolean,
  autosaveId?: string | null,
) =>
  invoke<SaveTextFileResult>('text_ops_save_file', {
    path,
    content,
    encoding,
    createBackup,
    autosaveId: autosaveId ?? null,
  });
export const textOpsSaveFileAs = (
  defaultName: string,
  content: string,
  encoding: string,
  autosaveId?: string | null,
) =>
  invoke<SaveTextFileResult | null>('text_ops_save_file_as', {
    defaultName,
    content,
    encoding,
    autosaveId: autosaveId ?? null,
  });
export const textOpsSaveAutosave = (params: {
  id: string;
  path: string;
  title: string;
  encoding: string;
  saveEncoding: string;
  content: string;
  modified: boolean;
}) => invoke<void>('text_ops_save_autosave', params);
export const textOpsRemoveAutosave = (id: string) =>
  invoke<void>('text_ops_remove_autosave', { id });
export const textOpsRemoveHistoryFiles = (paths: string[]) =>
  invoke<TextOpsState>('text_ops_remove_history_files', { paths });
export const textOpsAddHistory = (key: string, value: string) =>
  invoke<TextOpsState>('text_ops_add_history', { key, value });
export const textOpsTogglePin = (pinKey: string, value: string) =>
  invoke<TextOpsState>('text_ops_toggle_pin', { pinKey, value });
export const textOpsUpdatePrefs = (prefs: {
  font?: TextOpsFont | null;
  toolbarVisible?: boolean | null;
  wordWrap?: boolean | null;
}) =>
  invoke<TextOpsState>('text_ops_update_prefs', {
    font: prefs.font ?? null,
    toolbarVisible: prefs.toolbarVisible ?? null,
    wordWrap: prefs.wordWrap ?? null,
  });
export const textOpsFindInContent = (content: string, options: FindOptions) =>
  invoke<FindMatch>('text_ops_find_in_content', { content, options });
export const textOpsReplaceInContent = (
  content: string,
  options: {
    search: string;
    replacement: string;
    use_regex: boolean;
    whole_word: boolean;
    match_case: boolean;
  },
  limit?: number | null,
) =>
  invoke<ContentTransformResult>('text_ops_replace_in_content', {
    content,
    options,
    limit: limit ?? null,
  });
export const textOpsRenumberInContent = (
  content: string,
  findRegex: string,
  replaceFormat: string,
  startNum: number,
) =>
  invoke<ContentTransformResult>('text_ops_renumber_in_content', {
    content,
    findRegex,
    replaceFormat,
    startNum,
  });
export const textOpsApplyTocInContent = (
  mainContent: string,
  tocContent: string,
  tocRegex: string,
  mainRegex: string,
  mode: TocMode,
) =>
  invoke<ContentTransformResult>('text_ops_apply_toc_in_content', {
    mainContent,
    tocContent,
    tocRegex,
    mainRegex,
    mode,
  });
export const textOpsSplitInContent = (
  content: string,
  regex: string,
  position: 'before' | 'after',
  nameFormat: string,
) =>
  invoke<EditorSplitResult>('text_ops_split_in_content', {
    content,
    regex,
    position,
    nameFormat,
  });
export const textOpsSearchSplitChunks = (chunks: string[], query: string, useRegex: boolean) =>
  invoke<ChunkSearchResult>('text_ops_search_split_chunks', { chunks, query, useRegex });
export const textOpsChooseSplitDir = () => invoke<string | null>('text_ops_choose_split_dir');
export const textOpsExecuteSplitChunks = (
  basePath: string | null,
  outputDir: string | null,
  chunks: Array<[string, string]>,
  overwrite: boolean,
) =>
  invoke<SplitChunksSaveResult>('text_ops_execute_split_chunks', {
    basePath,
    outputDir,
    chunks,
    overwrite,
  });

export const chooseArchiveFile = () => invoke<SplitSelection | null>('choose_archive_file');
export const chooseArchiveOutputDir = () => invoke<string | null>('choose_archive_output_dir');
export const inspectArchive = () => invoke<ArchivePreview>('inspect_archive');
export const previewArchiveEntry = (revision: number, entryIndex: number) =>
  invoke<EntryPreview>('preview_archive_entry', { revision, entryIndex });
export const extractArchive = (revision: number, indices: number[], overwrite: boolean) =>
  invoke<ExtractOutcome>('extract_archive', { revision, indices, overwrite });

export const chooseMergeFolder = () => invoke<MergePreview | null>('choose_merge_folder');
export const chooseMergeOutput = () => invoke<string | null>('choose_merge_output');
export const refreshMerge = () => invoke<MergePreview>('refresh_merge');
export const applyMerge = (revision: number, options: MergeOptions) =>
  invoke<MergeOutcome>('apply_merge', { revision, options });

export type JobMode = 'new' | 'existing';
export type JobStatus =
  | 'planned'
  | 'scheduled'
  | 'linked'
  | 'queued'
  | 'running'
  | 'sending'
  | 'verifying'
  | 'waiting'
  | 'uncertain'
  | 'failed'
  | 'complete';
export type UploadStage =
  | 'prepare'
  | 'authorize'
  | 'history'
  | 'createVolume'
  | 'upload'
  | 'publish'
  | 'verify'
  | 'verifyWait';
export type VolumeStatus = 'planned' | 'created' | 'uploaded' | 'verified';
export type CreditPosition = 'start' | 'end' | { line: number };

export type ChapterValidationReport = {
  errors: string[];
  warnings: string[];
  bytes: number;
};

export type ScannedChapter = {
  filename: string;
  title: string;
  number: number | null;
  bytes: number;
  firstLine: string;
};

export type FolderChapterScan = {
  folder: string;
  chapters: ScannedChapter[];
  validation: ChapterValidationReport;
};

export type CreateJobInput = {
  folder: string;
  mode: JobMode;
  account: string;
  titleVi: string;
  titleCn: string;
  authorCn: string;
  descVi: string;
  bookUrl: string;
  volumeName: string;
  volumeNote: string;
  append: boolean;
  creditText: string;
  creditPosition: CreditPosition;
};

export type ProgressSnapshot = {
  id: string;
  title: string;
  status: JobStatus;
  active: boolean;
  phase: string;
  detail: string;
  error: string;
  done: number;
  max: number;
  percent: number;
};

export type JobVolumeView = {
  key: string;
  name: string;
  note: string;
  append: boolean;
  remoteId: string;
  status: VolumeStatus;
  chapterCount: number;
  chapterIds: string[];
};

export type JobChapterView = {
  id: string;
  title: string;
  number: number | null;
  bytes: number;
  available: boolean;
  hasOriginal: boolean;
};

export type JobView = {
  id: string;
  title: string;
  account: string;
  mode: JobMode;
  status: JobStatus;
  stage: UploadStage;
  bookId: string;
  bookUrl: string;
  publishedUrl: string | null;
  error: string;
  verificationMessage: string | null;
  scheduleMessage: string | null;
  scheduledAt: number | null;
  afterJobId: string | null;
  createdAt: number;
  completedAt: number | null;
  writeAttempted: boolean;
  needsReconcile: boolean;
  filesReleased: boolean;
  scheduleRevision: number;
  totalBytes: number;
  chapterCount: number;
  availableChapterCount: number;
  progress: ProgressSnapshot;
  retryLabel: string | null;
  uploadIssue: string | null;
  pendingConflicts: string[];
  validation: ChapterValidationReport;
  volumes: JobVolumeView[];
  chapters: JobChapterView[];
  canSchedule: boolean;
  scheduleBlockReason: string | null;
  canDelete: boolean;
  deleteBlockReason: string | null;
  canExportRecovery: boolean;
};

export type ScheduleRow = {
  id: string;
  at: number;
  key: string;
  running: boolean;
  afterJobId: string | null;
  immediate: boolean;
  cancelRequested: boolean;
  startupRetry: boolean;
};

export type CrashRecoveryReport = {
  uncertainIds: string[];
  failedIds: string[];
};

export type StorageStats = {
  objectFiles: number;
  objectBytes: number;
};

export type SweepResult = {
  files: number;
  bytes: number;
};

export type StorageCleanupReport = {
  releasedJobs: number;
  swept: SweepResult;
};

export type UploadWorkspaceSnapshot = {
  allowedHost: string;
  crashRecovery: CrashRecoveryReport;
  jobs: JobView[];
  schedules: ScheduleRow[];
  ledgerCount: number;
  storage: StorageStats;
};

export type RecoveryChapterItem = {
  title: string;
  filename: string;
  available: boolean;
};

export type RecoveryVolume = {
  name: string;
  note: string;
  append: boolean;
  remoteId: string;
  chapters: RecoveryChapterItem[];
};

export type RecoveryReport = {
  schema: number;
  jobId: string;
  title: string;
  mode: JobMode;
  bookUrl: string;
  bookId: string;
  metadata: {
    fields: Array<[string, string]>;
    selectedLabels: Record<string, Array<{ value: string; label: string; required: boolean }>>;
  };
  volumes: RecoveryVolume[];
  availableChapters: number;
  missingChapters: number;
  text: string;
};

export type ExportRecoveryOutcome = {
  path: string;
  report: RecoveryReport;
};

export type BackupZipInspection = {
  path: string;
  report: RecoveryReport;
};

export type RestoreBackupOutcome = {
  restoredJobId: string;
  snapshot: UploadWorkspaceSnapshot;
};

export type CleanupStorageOutcome = {
  report: StorageCleanupReport;
  snapshot: UploadWorkspaceSnapshot;
};

export const listUploadWorkspace = () => invoke<UploadWorkspaceSnapshot>('list_upload_workspace');
export const chooseUploadFolder = () => invoke<FolderChapterScan | null>('choose_upload_folder');
export const scanUploadFolder = (folder: string) =>
  invoke<FolderChapterScan>('scan_upload_folder', { folder });
export const createUploadJob = (input: CreateJobInput) =>
  invoke<UploadWorkspaceSnapshot>('create_upload_job', { input });
export const scheduleUploadJob = (id: string, atMs: number, allowDuplicate: boolean) =>
  invoke<UploadWorkspaceSnapshot>('schedule_upload_job', { id, atMs, allowDuplicate });
export const linkUploadJob = (id: string, parentId: string, allowDuplicate: boolean) =>
  invoke<UploadWorkspaceSnapshot>('link_upload_job', { id, parentId, allowDuplicate });
export const cancelUploadSchedule = (id: string) =>
  invoke<UploadWorkspaceSnapshot>('cancel_upload_schedule', { id });
export const deleteUploadJob = (id: string) =>
  invoke<UploadWorkspaceSnapshot>('delete_upload_job', { id });
export const previewUploadJobRecovery = (id: string) =>
  invoke<RecoveryReport>('preview_upload_job_recovery', { id });
export const exportUploadJobRecovery = (id: string, suggestedName: string) =>
  invoke<ExportRecoveryOutcome | null>('export_upload_job_recovery', { id, suggestedName });
export const pickUploadBackupZip = () => invoke<BackupZipInspection | null>('pick_upload_backup_zip');
export const restoreUploadBackupZip = (zipPath: string, account: string) =>
  invoke<RestoreBackupOutcome>('restore_upload_backup_zip', { zipPath, account });
export const cleanupUploadStorage = () => invoke<CleanupStorageOutcome>('cleanup_upload_storage');

export type SessionSecretStatus = {
  configured: boolean;
  readable: boolean;
  masked: string;
};

export type SessionCheckResult = {
  authenticated: boolean;
  account: string;
  host: string;
  message: string;
};

export type LiveRunProgress = {
  jobId: string;
  title: string;
  stage: UploadStage;
  phase: string;
  bytes: number;
  total: number;
  percent: number;
  active: boolean;
};

export type UploadRuntimeStatus = {
  activeRun: LiveRunProgress | null;
  autoScheduleEnabled: boolean;
  lastMessage: string | null;
  lastError: string | null;
  verifiedAccount: string | null;
  mockMode: boolean;
};

export type VerifyNowOutcome = {
  record: { id: string; status: JobStatus; message: string } | null;
  snapshot: UploadWorkspaceSnapshot;
};

export type RunDueVerificationsOutcome = {
  checkedCount: number;
  snapshot: UploadWorkspaceSnapshot;
};

export const getUploadSessionStatus = () =>
  invoke<SessionSecretStatus>('get_upload_session_status');
export const saveUploadSessionCookie = (cookie: string) =>
  invoke<SessionSecretStatus>('save_upload_session_cookie', { cookie });
export const clearUploadSessionCookie = () =>
  invoke<SessionSecretStatus>('clear_upload_session_cookie');
export const checkUploadSession = () => invoke<SessionCheckResult>('check_upload_session');
export const getUploadRuntimeStatus = () =>
  invoke<UploadRuntimeStatus>('get_upload_runtime_status');
export const setUploadAutoSchedule = (enabled: boolean) =>
  invoke<UploadRuntimeStatus>('set_upload_auto_schedule', { enabled });
export const startUploadJobNow = (id: string, revision: number, consentIds: string[]) =>
  invoke<UploadRuntimeStatus>('start_upload_job_now', { id, revision, consentIds });
export const stopActiveUpload = () => invoke<boolean>('stop_active_upload');
export const verifyUploadJobNow = (id: string) =>
  invoke<VerifyNowOutcome>('verify_upload_job_now', { id });
export const runDueUploadVerifications = () =>
  invoke<RunDueVerificationsOutcome>('run_due_upload_verifications');

export type VBookExtensionType =
  | 'novel'
  | 'chinese_novel'
  | 'comic'
  | 'video'
  | 'audio'
  | 'tts'
  | 'translate'
  | 'ai'
  | 'forum'
  | 'news'
  | 'unknown';

export type ExtensionRepo = {
  url: string;
  name: string;
  author: string;
  description: string;
  enabled: boolean;
  locked: boolean;
  last_synced_at: number;
  last_error: string | null;
  plugin_count: number;
};

export type RemoteExtension = {
  id: string;
  name: string;
  author: string;
  version: number;
  source: string;
  host: string;
  icon: string;
  description: string;
  ext_type: VBookExtensionType;
  locale: string;
  language: string;
  country: string;
  is_nsfw: boolean;
  path: string;
  repo_url: string;
};

export type InstalledExtension = {
  id: string;
  name: string;
  author: string;
  version: number;
  source: string;
  host: string;
  regexp: string;
  icon_data_url: string;
  description: string;
  locale: string;
  ext_type: VBookExtensionType;
  is_nsfw: boolean;
  is_local: boolean;
  is_encrypted: boolean;
  pinned: boolean;
  source_url: string;
  repo_url: string;
  scripts: Record<string, string>;
  config_schema: Record<string, unknown>;
  actions: Record<string, unknown>;
  user_config: Record<string, unknown>;
  dynamic_config?: Record<string, unknown>;
  local_storage: Record<string, string>;
  created_at: number;
  updated_at: number;
};

export type ExtensionUpdate = {
  installed_id: string;
  remote: RemoteExtension;
  installed_version: number;
  remote_version: number;
};

export type CatalogExtensionView = {
  remote: RemoteExtension;
  installed: boolean;
  installed_id: string | null;
  installed_version: number | null;
  update_available: boolean;
};

export type VBookWorkspaceSnapshot = {
  repos: ExtensionRepo[];
  updates: ExtensionUpdate[];
  installed: InstalledExtension[];
  bundled_available?: InstalledExtension | null;
  catalog: CatalogExtensionView[];
  types: string[];
  languages: string[];
  authors: string[];
};

export type VBookRefreshError = {
  repo_url: string;
  message: string;
};

export type VBookRefreshResult = {
  snapshot: VBookWorkspaceSnapshot;
  errors: VBookRefreshError[];
  fetched_repos: number;
  total_remote: number;
};

export type VBookBatchUpdateResult = {
  snapshot: VBookWorkspaceSnapshot;
  updated_ids: string[];
  failed: VBookRefreshError[];
};

export type StorageLocation = { root: string; pending: string | null; notice: string | null };
export type StorageItem = { kind: string; id?: string | number };
export type StorageNode = {
  id: string;
  category: 'books' | 'images' | 'cache' | 'history' | 'extensions' | 'other';
  kind: 'book' | 'chapter' | 'image' | 'cache' | 'history' | 'extension' | 'folder' | 'item';
  name: string;
  detail: string;
  bytes: number;
  count: number;
  selection: StorageItem | null;
  children: StorageNode[];
};
export type StorageInventory = {
  total_bytes: number;
  folders: { name: string; bytes: number }[];
  groups: StorageNode[];
};
export const storageLocation = () => invoke<StorageLocation>('storage_location');
export const chooseStorageLocation = () => invoke<StorageLocation | null>('choose_storage_location');
export const cancelStorageMove = () => invoke<StorageLocation>('cancel_storage_move');
export const restartForStorage = () => invoke<void>('restart_for_storage');
export const readerStorageInventory = () => invoke<StorageInventory>('reader_storage_inventory');
export const deleteReaderStorage = (items: StorageItem[]) =>
  invoke<{ deleted: number; errors: string[]; inventory: StorageInventory }>('delete_reader_storage', { items });

export const vbookGetSnapshot = () => invoke<VBookWorkspaceSnapshot>('vbook_get_snapshot');
export const vbookAddRepo = (url: string) =>
  invoke<VBookWorkspaceSnapshot>('vbook_add_repo', { url });
export const vbookRemoveRepo = (url: string) =>
  invoke<VBookWorkspaceSnapshot>('vbook_remove_repo', { url });
export const vbookToggleRepo = (url: string, enabled: boolean) =>
  invoke<VBookWorkspaceSnapshot>('vbook_toggle_repo', { url, enabled });
export const vbookRefreshRepos = () => invoke<VBookRefreshResult>('vbook_refresh_repos');
export const vbookInstallFromUrl = (url: string, targetInstalledId: string | null = null) =>
  invoke<InstalledExtension>('vbook_install_from_url', { url, targetInstalledId });
export const vbookUpdateExtension = (installedId: string) =>
  invoke<InstalledExtension>('vbook_update_extension', { installedId });
export const vbookUpdateAll = () => invoke<VBookBatchUpdateResult>('vbook_update_all');
export const vbookPickAndInstallLocalZip = () =>
  invoke<InstalledExtension | null>('vbook_pick_and_install_local_zip');
export const vbookRestoreBundledFanqie = () => invoke<VBookWorkspaceSnapshot>('vbook_restore_bundled_fanqie');

export const vbookUninstallExtension = (installedId: string) =>
  invoke<VBookWorkspaceSnapshot>('vbook_uninstall_extension', { installedId });
export const vbookTogglePinExtension = (installedId: string, pinned: boolean) =>
  invoke<VBookWorkspaceSnapshot>('vbook_toggle_pin_extension', { installedId, pinned });
export const vbookSaveExtensionConfig = (installedId: string, configJson: string, dynamicChanges: Record<string, unknown>) =>
  invoke<InstalledExtension>('vbook_save_extension_config', { installedId, configJson, dynamicChanges });
export const vbookSourceCookie = (installedId: string, value?: string) =>
  invoke<string>('vbook_source_cookie', { installedId, value });
export type VBookStorageValue = string | number | null;
export const vbookExtensionStorage = (installedId: string, key?: string, value?: VBookStorageValue) =>
  invoke<Record<string, VBookStorageValue>>('vbook_extension_storage', { installedId, key, value });
export type VBookDatabaseRow = { key: string; value: string; createAt: number; updateAt: number };
export const vbookExtensionDatabase = (installedId: string, table: string, book: string, edit?: { key: string; value?: string }) =>
  invoke<VBookDatabaseRow[]>('vbook_extension_database', { installedId, table, book, edit });
export const vbookDynamicSettings = (installedId: string, changes: Record<string, unknown>) =>
  invoke<Record<string, unknown>>('vbook_dynamic_settings', { installedId, changes });
export type VBookExtensionAction = { key: string; name: string; description: string };
export const vbookExtensionActions = (installedId: string) =>
  invoke<{ actions: VBookExtensionAction[]; warning: string | null }>('vbook_extension_actions', { installedId });
export const vbookRunExtensionAction = (installedId: string, key: string) =>
  invoke<string>('vbook_run_extension_action', { installedId, key });
export type SubtitleBookContext = { extension: string; book_url: string; chapter_url: string; title: string; book_title: string };
export const exportVideoSubtitles = (text: string, subtitle: SubtitleBookContext) =>
  invoke<string | null>('export_translated_text_file', { text, subtitle });
export type ReaderAccessStatus = { available: boolean; username: string | null; vip: boolean; downloads: number; subtitles: number; limit: number };
export const readerAccessStatus = (refresh = false) => invoke<ReaderAccessStatus>('reader_access_status', { refresh });
export const readerAccessLogin = () => invoke<void>('reader_access_login');
export type OfflineAsrModel = 'tiny' | 'base' | 'small' | 'sense_voice';
export type OfflineAsrOption = {
  id: OfflineAsrModel; name: string; installed: boolean; ready: boolean; bytes: number;
  ram_gb: number; logical_cores: number; disk_mb: number; fits: boolean;
};
export type OfflineAsrStatus = {
  supported: boolean; selected: OfflineAsrModel; recommended: OfflineAsrModel; models: OfflineAsrOption[];
};
type OfflineAsrClip = { track: string; language: string; window: number; model: OfflineAsrModel; origin_ms?: number; live?: boolean };
export type RecognizedSubtitleTrack = Omit<OfflineAsrClip, 'window'> & { windows: number };
type OfflineAsrCue = { start: number; end: number; text: string };
export const offlineAsrStatus = () => invoke<OfflineAsrStatus>('offline_asr_status');
export const offlineAsrInstall = (model: OfflineAsrModel) => invoke<OfflineAsrStatus>('offline_asr_install', { model });
export const offlineAsrStart = () => invoke<string>('offline_asr_start');
export const offlineAsrStop = (session: string) => invoke<void>('offline_asr_stop', { session });
export const offlineAsrWindow = (book: SubtitleBookContext, clip: OfflineAsrClip, url: string, session: string, generation: number, headers: Record<string, string>, conversionKey?: string) =>
  invoke<OfflineAsrCue[]>('offline_asr_window', { book, clip, url, session, generation, headers, conversionKey });
export const offlineAsrCached = (book: SubtitleBookContext, clip: OfflineAsrClip) =>
  invoke<{ generation: number; cues: OfflineAsrCue[] | null }>('offline_asr_cached', { book, clip });
export const exportRecognizedSubtitles = (book: SubtitleBookContext, track: RecognizedSubtitleTrack) =>
  invoke<number | null>('offline_asr_export', { book, track });
export const offlineAsrDecode = (book: SubtitleBookContext, clip: OfflineAsrClip, generation: number, pcm: string, session?: string) =>
  invoke<OfflineAsrCue[]>('offline_asr_decode', { book, clip, generation, pcm, session });
export type VideoCaptionEdits = {
  ocr_area?: [number,number,number,number] | null; ocr_fps?: number | null;
  overrides: Record<string, string>; replacements: Record<string, string>;
  translation?: import('./reader-translation').ReaderTranslation | null;
  size?: 'sm' | 'md' | 'lg' | 'xl' | null; color?: 'white' | 'gold' | null; background?: 'blur' | 'solid' | 'none' | null;
};
export const getVideoCaptionEdits = (book: SubtitleBookContext) =>
  invoke<[VideoCaptionEdits, number]>('video_caption_edits', { book });
export const saveVideoCaptionEdits = (book: SubtitleBookContext, edits: VideoCaptionEdits, generation: number) =>
  invoke<void>('save_video_caption_edits', { book, edits, generation });
export const vbookFetchCover = (url: string, referer?: string, installedId?: string) =>
  invoke<string>('vbook_fetch_cover', { url, referer, installedId });
export const vbookSaveCover = (url: string, title: string, referer?: string, installedId?: string) =>
  invoke<boolean>('vbook_save_cover', { url, title, referer, installedId });
export const vbookFetchDanmaku = (url: string, headers: Record<string, string>) =>
  invoke<ArrayBuffer>('vbook_fetch_danmaku', { url, headers });
export const vbookFetchSubtitle = (url: string, headers: Record<string, string>, book?: SubtitleBookContext) =>
  invoke<string>('vbook_fetch_subtitle', { url, headers, book });
export const vbookOpenWebsite = (installedId: string, playback?: string, page?: string) =>
  invoke<void>('vbook_open_website', { installedId, playback, page });
export const vbookReadDelay = (installedId: string, preferences: DownloadPreferences) =>
  invoke<number>('vbook_read_delay', { installedId, preferences });
export const studioWebviewVersion = () => invoke<string | null>('studio_webview_version');
export type MediaRuntimeStatus = { path: string | null; source: 'downloaded' | 'path' | 'custom'; ready: boolean; download_bytes: number | null };
export const mediaRuntimeStatus = () => invoke<MediaRuntimeStatus>('media_runtime_status');
export const mediaRuntimeInstall = () => invoke<MediaRuntimeStatus>('media_runtime_install');
export const mediaRuntimeChoose = () => invoke<MediaRuntimeStatus>('media_runtime_choose');
export const mediaRuntimeReset = () => invoke<MediaRuntimeStatus>('media_runtime_reset');

export type VBookRunnerStatus = {
  ready: boolean;
  mock_mode: boolean;
  browser_bridge_ready?: boolean;
  java_path: string | null;
  jar_path: string | null;
  message: string;
};

export type VBookListSource = {
  title: string;
  input: string;
  script: string;
};

export type VBookItemAction = { type: 'list'; source: VBookListSource } | { type: 'detail'; url: string };

export type VBookExploreSection = {
  layout: string;
  shape: string;
  title: string;
  subtitle: string;
  items: VBookSearchItem[];
  lazy: VBookListSource | null;
  more: VBookItemAction | null;
};

export type VBookComment = {
  name: string;
  avatar: string;
  content: string;
  description: string;
  reply_count: number;
  replies: VBookComment[];
  reply: VBookListSource | null;
};

export type VBookSourceRequest =
  | { kind: 'home' | 'explore' | 'genre' }
  | { kind: 'list' | 'comments'; source: VBookListSource; page: string };

export type VBookSourceResponse =
  | { kind: 'groups'; groups: VBookListSource[] }
  | { kind: 'explore'; sections: VBookExploreSection[] }
  | { kind: 'list'; items: VBookSearchItem[]; next: string | null }
  | { kind: 'comments'; comments: VBookComment[]; next: string | null };

export type VBookSearchItem = {
  name: string;
  link: string;
  cover: string;
  description: string;
  host: string;
  item_type: string;
  tag: string;
  action: VBookItemAction | null;
  press?: {
    author: string; time: string; avatar: string; replies: string; views: string; board: string;
    latest_author: string; latest_time: string; pinned: boolean; locked: boolean; hot: boolean;
    threads: string; posts: string;
  };
};

export type VBookSearchPage = {
  items: VBookSearchItem[];
  next: string | null;
};

export type VBookArticle = {
  name: string;
  author: string;
  cover: string;
  time: string;
  edited_time: string;
  source_name: string;
  tags: string[];
  content: string;
  content_format: string;
  comments: VBookListSource[];
};

type PressScalar = string | number;
export type VBookForumPost = {
  id?: PressScalar;
  floor?: PressScalar;
  url?: string;
  is_op?: boolean;
  time?: PressScalar;
  user?: { name?: string; avatar?: string; link?: string; role?: string; title?: string; badges?: string[] };
  content?: string;
  content_format?: string;
  signature?: string;
  signature_format?: string;
  edited?: { time?: PressScalar; by?: string; reason?: string };
  likes?: PressScalar;
  dislikes?: PressScalar;
  reactions?: { type?: string; count?: PressScalar; icon?: string; users?: string[] }[];
  reply_to?: { floor?: PressScalar; user?: string };
  attachments?: { type?: string; link?: string; name?: string; size?: PressScalar }[];
};

export type VBookForumPage = {
  posts: VBookForumPost[];
  page: number | null;
  total_pages: number | null;
  next: string | null;
};

export type VBookDetail = {
  name: string;
  cover: string;
  host: string;
  author: string;
  language?: string;
  description: string;
  detail_html: string;
  detail_text: string;
  ongoing: boolean | null;
  genres: string[];
  genre_sources: VBookListSource[];
  suggestions: VBookListSource[];
  reviews: VBookListSource[];
  comments: VBookListSource[];
  detail_type: string;
  format: string;
  url: string;
};

export type VBookTocItem = {
  words?: number;
  name: string;
  description?: string;
  url: string;
  host: string;
  pay: boolean;
  item_type: string;
  index: number;
};

export type VBookMediaImage = {
  url: string;
  width?: number | null;
  height?: number | null;
  headers: Record<string, string>;
  fallback: string[];
  referrer_policy: string;
  script: string;
};

export type VBookTrackEntry = {
  title: string;
  data: string;
  quality: string;
  track_type: string;
  subtitles: unknown[];
  raw: unknown;
};

export type VBookChapterContent =
  | { kind: 'novel'; html: string; text: string; title: string }
  | { kind: 'comic'; images: VBookMediaImage[] }
  | { kind: 'media_tracks'; media_kind: string; tracks: VBookTrackEntry[] }
  | { kind: 'raw'; data: unknown };

export type VBookResolvedTrack = {
  data: string;
  title: string;
  track_type: string;
  mime_type: string;
  headers: Record<string, string>;
  subtitles: unknown[];
  audios: unknown[];
  lyrics: unknown[];
  time_skip: unknown[];
  raw: unknown;
};

export type VBookTtsVoice = {
  id: string;
  name: string;
  language: string;
};

export type VBookTtsAudio = {
  base64_data: string;
  mime_type: string;
  byte_len: number;
};

export type VBookTranslateOption = {
  id: string;
  name: string;
  direction: string;
  description: string;
};

export type VBookTranslateMeta = {
  languages: VBookTranslateOption[];
  models: VBookTranslateOption[];
  styles: VBookTranslateOption[];
};

export type VBookTranslateResult = {
  text: string;
  segments: unknown[];
};

export type VBookChatMessage = {
  role: string;
  content: string;
};

export type VBookAiStatus = { type: string; text?: string; content?: string; message?: string; delta?: boolean };

export type VBookAiReply = {
  text: string;
  model: string;
};

export type VBookRunnerRuntimeConfig = {
  custom_java_path: string | null;
  prefer_rust: boolean;
  rust_available: boolean;
};

export type LibraryStats = {
  book_count: number;
  txt_count: number;
  zip_count: number;
  epub_count: number;
  document_count: number;
  measured_books: number;
  total_chapters: number;
  total_words: number;
  total_chars: number;
  total_source_bytes: number;
  total_compressed_bytes: number;
  compression_ratio_percent: number;
  elapsed_ms: number;
};

export type ReleaseIntegrityStatus = { state: 'development' | 'verified' | 'failed'; detail: string | null };
export const releaseIntegrityStatus = () => invoke<ReleaseIntegrityStatus>('release_integrity_status');
export const vbookRunnerStatus = () => invoke<VBookRunnerStatus>('vbook_runner_status');
export const getLibraryStats = (refreshStale = false) =>
  invoke<LibraryStats>('library_stats', { refreshStale });
export const vbookReadImage = (
  installedId: string, chapterUrl: string, image: VBookMediaImage, chapterTitle?: string, page?: number, bookTitle?: string, bookUrl?: string, cacheImage?: boolean,
) => invoke<string>('vbook_read_image', { installedId, chapterUrl, image, chapterTitle, page, bookTitle, bookUrl, cacheImage });

export const vbookSourceScreen = (installedId: string, request: VBookSourceRequest) =>
  invoke<VBookSourceResponse>('vbook_source_screen', { installedId, request });

export const vbookSearch = (installedId: string, query: string, page: string | null = null) =>
  invoke<VBookSearchPage>('vbook_search', { installedId, query, page });
export const vbookArticle = (installedId: string, url: string) =>
  invoke<VBookArticle>('vbook_article', { installedId, url });
export const vbookForumPosts = (installedId: string, url: string, page: string) =>
  invoke<VBookForumPage>('vbook_forum_posts', { installedId, url, page });

export const vbookDetail = (installedId: string, url: string) =>
  invoke<VBookDetail>('vbook_detail', { installedId, url });
export const vbookToc = (installedId: string, bookUrl: string) =>
  invoke<VBookTocItem[]>('vbook_toc', { installedId, bookUrl });
export const vbookChap = (
  installedId: string,
  chapterUrl: string,
  contentTypeHint: string | null = null,
  chapterTitle?: string,
  refresh = false,
  bookTitle?: string,
  bookUrl?: string,
) => invoke<VBookChapterContent>('vbook_chap', { installedId, chapterUrl, contentTypeHint, chapterTitle, refresh, bookTitle, bookUrl });
export const vbookResolveTrack = (installedId: string, trackData: string) =>
  invoke<VBookResolvedTrack>('vbook_resolve_track', { installedId, trackData });
export type VoicePerformance = 'auto' | 'light' | 'balanced';
export type OfflineSpeakerVoice = Pick<VBookTtsVoice, 'id' | 'name' | 'language'>;
export type OfflineVoiceStatus = {
  supported: boolean; configured: boolean; selected: string | null; speaker: string; language: string;
  voices: OfflineSpeakerVoice[]; recommended: string; performance: VoicePerformance; threads: number;
  models: {
    id: string; name: string; language: string; bytes: number; installed: boolean; runtime_bytes: number;
    languages: string[]; speakers: OfflineSpeakerVoice[]; license: string; license_url: string;
  }[];
};
export const offlineTtsStatus = () => invoke<OfflineVoiceStatus>('offline_tts_status');
export const changeOfflineTts = (model: string, enabled: boolean, performance: VoicePerformance, allowDownload: boolean,
  speaker?: string, language?: string) =>
  invoke<OfflineVoiceStatus>('offline_tts_change', { model, enabled, performance, allowDownload, speaker, language });
export const offlineTtsSynthesize = (text: string, voice?: string, language?: string) =>
  invoke<VBookTtsAudio>('offline_tts_synthesize', { text, voice, language });
export const deleteOfflineTts = (model: string) => invoke<OfflineVoiceStatus>('offline_tts_delete', { model });

export const vbookTtsVoices = (installedId: string) =>
  invoke<VBookTtsVoice[]>('vbook_tts_voices', { installedId });
export const vbookTtsSynthesize = (installedId: string, text: string, voiceId: string) =>
  invoke<VBookTtsAudio>('vbook_tts_synthesize', { installedId, text, voiceId });
export const vbookTranslateMeta = (installedId: string) =>
  invoke<VBookTranslateMeta>('vbook_translate_meta', { installedId });
export const vbookTranslateText = (
  installedId: string,
  text: string,
  from: string,
  to: string,
  source: string,
  model: string,
  style: string,
  session?: string,
) => invoke<VBookTranslateResult>('vbook_translate_text', { installedId, text, from, to, source, model, style, session });
export const getAiToolPermissions = () => invoke<string[]>('get_ai_tool_permissions');
export const setAiToolPermission = (tool: string, enabled: boolean) =>
  invoke<string[]>('set_ai_tool_permission', { tool, enabled });

export type ReaderAiToolContext =
  | { source: 'local'; id: number; position: number; percent: number }
  | { source: 'online'; extension: string; book: string; chapter: string; percent: number };

export const vbookAiChat = (
  installedId: string,
  messages: VBookChatMessage[],
  selectedModel: string,
  onToken?: (token: string) => void,
  readerContext?: ReaderAiToolContext,
  onStatus?: (status: VBookAiStatus) => void,
) => {
  const args = { installedId, messages, selectedModel };
  if (!onToken) return invoke<VBookAiReply>('vbook_ai_chat', args);
  const channel = new Channel<string>();
  channel.onmessage = onToken;
  const statusChannel = new Channel<VBookAiStatus>();
  if (onStatus) statusChannel.onmessage = onStatus;
  return invoke<VBookAiReply>('vbook_ai_chat_stream', {
    ...args, onToken: channel, onStatus: statusChannel, readerContext, useLibraryTools: true,
  });
};
export type VBookDownloadItem = {
  index: number;
  title: string;
  url: string;
};

export type VBookExportFormat = 'zip' | 'txt';

export type VBookDownloadProgress = {
  completed: number;
  total: number;
  succeeded: number;
  reused: number;
  failed: number;
  current_title: string;
  cancelled: boolean;
};

export type VBookChapterFailure = {
  index: number;
  title: string;
  url: string;
  error: string;
};

export type VBookBatchDownloadResult = {
  output_path: string;
  format: VBookExportFormat;
  total: number;
  succeeded: number;
  failed: number;
  cancelled: boolean;
  failures: VBookChapterFailure[];
};

export type VBookOfflineResult = Pick<VBookBatchDownloadResult, 'total' | 'succeeded' | 'failed' | 'cancelled' | 'failures'>;
export type VBookOfflineBook = { book: OnlineVisit; chapters: VBookDownloadItem[] };
export const vbookOfflineBook = (extension: string, url: string) =>
  invoke<VBookOfflineBook | null>('vbook_offline_book', { extension, url });
export type VBookQueueJob = {
  id: number;
  extension: string;
  url: string;
  title: string;
  source: string;
  cover: string;
  content_type: string;
  total: number;
  completed: number;
  succeeded: number;
  downloaded?: number | null;
  failed: number;
  status: 'waiting' | 'running' | 'finished' | 'failed' | 'cancelled';
  error: string | null;
  updated_at: number;
};
export const vbookQueueAdd = (book: OnlineVisit, items: VBookDownloadItem[], preferences: DownloadPreferences, parallelBooks: number) =>
  invoke<number>('vbook_queue_add', { book, items, preferences, parallelBooks });
export const vbookQueueList = () => invoke<VBookQueueJob[]>('vbook_queue_list');
export const vbookQueueCancel = (id: number) => invoke<void>('vbook_queue_cancel', { id });
export const vbookQueueRemove = (id: number) => invoke<VBookQueueJob[]>('vbook_queue_remove', { id });
export const vbookQueueClearHistory = () => invoke<VBookQueueJob[]>('vbook_queue_clear_history');
export const vbookQueueLimit = (limit: number) => invoke<void>('vbook_queue_limit', { limit });
export const vbookAutoMedia = (url: string, userAgent?: string, referer?: string) =>
  invoke<string>('vbook_auto_media', { url, userAgent, referer });
export const vbookWebviewPlayer = (title: string, html: string, base: string, url?: string, referer?: string, userAgent?: string) =>
  invoke<void>('vbook_webview_player', { title, html, base, url, referer, userAgent });
export const vbookRegisterMedia = (url: string, mime: string, headers: Record<string, string>) =>
  invoke<[string, string]>('vbook_register_media', { url, mime, headers });
export const vbookReleaseMedia = (key: string) => invoke<void>('vbook_release_media', { key });
export const vbookFetchMediaResource = (url: string, origin: string, headers: Record<string, string>, range?: [number, number]) =>
  invoke<ArrayBuffer>('vbook_fetch_media_resource', { url, origin, headers, range });

export const vbookDownloadOffline = (book: OnlineVisit, items: VBookDownloadItem[], preferences?: DownloadPreferences) =>
  invoke<VBookOfflineResult>('vbook_download_offline', { book, items, preferences });

export const vbookExportChapters = (
  installedId: string,
  bookTitle: string,
  contentTypeHint: string | null,
  items: VBookDownloadItem[],
  format: VBookExportFormat,
  bookUrl?: string,
  preferences?: DownloadPreferences,
  onProgress?: (progress: VBookDownloadProgress) => void,
) => {
  const exportProgress = new Channel<VBookDownloadProgress>();
  if (onProgress) exportProgress.onmessage = onProgress;
  return invoke<VBookBatchDownloadResult | null>('vbook_export_chapters', {
    installedId,
    bookTitle,
    contentTypeHint,
    items,
    format,
    bookUrl,
    preferences,
    exportProgress,
  });
};

export const vbookCancelDownload = () => invoke<void>('vbook_cancel_download');

const issueLabels: Record<Row['issues'][number], string> = {
  invalid_target: 'Tên đích không hợp lệ',
  duplicate_target: 'Trùng tên trong danh sách',
  target_exists: 'Tên đích đã tồn tại',
  target_check_failed: 'Không kiểm tra được tên đích',
};

export function rowStatus(row: Row, eligible: boolean): string {
  if (row.issues.length) return row.issues.map((issue) => issueLabels[issue]).join(' · ');
  if (row.status === 'unchanged') return 'Tên đã đúng';
  if (row.status === 'missing_number') return 'Thiếu số chương';
  if (row.status === 'excluded') return 'Đã loại trừ';
  return eligible ? 'Có thể đổi' : 'File đã thay đổi';
}

export const libraryCover = (id: number) => invoke<string | null>('library_cover', { id });
export const chooseLibraryCover = (id: number) => invoke<boolean>('choose_library_cover', { id });

export const libraryOverview = () => invoke<LibraryItem[]>('library_overview');
export const librarySaveProfile = (id: number, title: string, profile: BookProfile) =>
  invoke<LibraryItem[]>('library_save_profile', { id, title, profile });
export const libraryExportFile = (id: number, zipExport: boolean) =>
  invoke<boolean>('library_export_file', { id, zipExport });
export const libraryDeleteBook = (id: number) => invoke<LibraryItem[]>('library_delete_book', { id });

export type QuickOptions = {
  names_first: boolean; personal_first: boolean; by_sentence: boolean; simplify: boolean;
  short: boolean; max_phrase: number; use_pronouns: boolean; use_rules: boolean;
};
export type QuickConfig = {
  available_defaults: string[]; using_defaults: string[]; files: Record<string, string[]>; counts: Record<string, number>; options: QuickOptions };
export type QuickEntry = { source: string; target: string };
export const quickTranslateConfig = () => invoke<QuickConfig>('quick_translate_config');
export const chooseQuickTranslateFile = (kind: string, merge = false) => invoke<QuickConfig | null>('choose_quick_translate_file', { kind, merge });
export const restoreDefaultQuickTranslate = (kind: string) =>
  invoke<QuickConfig>('quick_translate_restore_default', { kind });
export const exportQuickTranslate = (kind: string) =>
  invoke<boolean>('quick_translate_export', { kind });
export const clearQuickTranslateFile = (kind: string) => invoke<QuickConfig>('quick_translate_clear_file', { kind });
export const saveQuickTranslateOptions = (options: QuickOptions) => invoke<QuickConfig>('quick_translate_options', { options });
export const quickTranslateEntries = (kind: string, query: string) => invoke<QuickEntry[]>('quick_translate_entries', { kind, query });
export const editQuickTranslateEntry = (kind: string, source: string, target: string | null, book?: string) =>
  invoke<QuickConfig>('quick_translate_edit', { kind, source, target, book });
export type QuickSelectionMatch = { source_start: number; source_end: number; target_start: number; target_end: number };
export const quickSelectionMatch = (paragraph: string, displayed: string, start: number, end: number, book: string) =>
  invoke<QuickSelectionMatch | null>('quick_selection_match', { paragraph, displayed, start, end, book });
export const quickTermMeanings = (term: string, book?: string) =>
  invoke<string[]>('quick_term_meanings', { term, book });
export const dichNgayNameSuggestions = (source: string) => invoke<string[]>('dich_ngay_name_suggestions', { source });
export const dichNgaySelectionMatch = (paragraph: string, displayed: string, start: number, end: number, book: string) =>
  invoke<QuickSelectionMatch | null>('dich_ngay_selection_match', { paragraph, displayed, start, end, book });
export const quickTranslateAuthors = (names: string[]) => invoke<string[]>('quick_translate_authors', { names });
export const quickTranslateBatch = (values: string[], book?: string, hanViet?: 'qt' | 'dichngay') =>
  invoke<string[]>('quick_translate_batch', { values, book, hanViet });
export const quickTranslateText = (text: string, book?: string) => invoke<string>('quick_translate_text', { text, book });

export type EpubOptions = {
  title: string; author: string; description: string; language: string;
  includeIntro: boolean; includeTocPage: boolean; showChapterTitles: boolean;
};
export type EpubSource =
  | { type: 'local'; bookId: number; indices: number[] }
  | { type: 'online'; extension: string; bookUrl: string; contentType: string; items: VBookDownloadItem[];
      sections: Record<number, string>; preferences: DownloadPreferences };
export type EpubCover = { type: 'none' } | { type: 'local' } | { type: 'source'; url: string } | { type: 'custom'; data: string };
export type EpubTranslation = { engine: 'original' | 'qt' | 'hanViet' | 'dichNgay' }
  | { engine: 'extension'; id: string; from: string; to: string; model: string; style: string };
export type EpubProgress = { phase: 'preparing' | 'chapters' | 'saving'; completed: number; total: number; reused: number; title: string };
export type EpubReceipt = { path: string; bytes: number; chapters: number };
export const chooseEpubCover = () => invoke<string | null>('choose_epub_cover');
export type BookDocumentFormat = 'epub' | 'docx' | 'html' | 'markdown' | 'txt' | 'zip';
export type PlainExportOptions = { bom: boolean; windowsNewlines: boolean; chapterFileTitles: boolean };
export function exportReaderBook(format: BookDocumentFormat, options: EpubOptions, source: EpubSource, cover: EpubCover, translation: EpubTranslation, onProgress: (progress: EpubProgress) => void, plain?: PlainExportOptions) {
  const progress = new Channel<EpubProgress>();
  progress.onmessage = onProgress;
  return invoke<EpubReceipt | null>('reader_export_book', { plan: { format, options, source, cover, translation, plain }, progress });
}
