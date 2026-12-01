<script lang="ts">
  import { videoPrefs } from './video-preferences';
  import type { AppLocale } from './ui-prefs';
  import type { ComponentProps } from 'svelte';
  import { audioDock } from './media-dock';
  import ReaderExportDialog from './ReaderExportDialog.svelte';
  import ReaderDisplayFields from './ReaderDisplayFields.svelte';
  import ReaderProgress from './ReaderProgress.svelte';
  import { readerPaging, wholeBookPercent } from './reader-paging.svelte';
  import ReaderMiniHeader from './ReaderMiniHeader.svelte';
  import ReaderParagraphs from './ReaderParagraphs.svelte';
  import ReaderLoading from './ReaderLoading.svelte';
  import ChapterEditDialog from './ChapterEditDialog.svelte';
  import { defaultReaderPrefs, readerPrefs, comicPrefs } from './reader-preferences';
  import { readerFullscreen, readingPercent } from './reader-fullscreen.svelte';
  import { observeToast } from './toast-effect.svelte';
  import BackButton from './BackButton.svelte';
  import { observeReadingTime } from './reading-time.svelte';
  import type { ShortList } from './vbook-shorts';
  import ReaderAiChat from './ReaderAiChat.svelte';
  import ReaderTranslateButton from './ReaderTranslateButton.svelte';
  import { listeningRequest, paragraphStart } from './reader-listening';
  import { isChineseBook, sourceLocale, externalReplacementsChanged, translateReaderValues, type ReaderTranslation } from './reader-translation';
  import ReaderTextTools from "./ReaderTextTools.svelte";
  import ReaderSelectionToolbar from "./ReaderSelectionToolbar.svelte";
  import { cleanupSelection, readerSelection, type ReaderSelection } from "./selection";
  import QuickTermEditor from './QuickTermEditor.svelte';
  import { quickDictionaryChanges } from './reader-translation';
  import ExtensionAvatar from './ExtensionAvatar.svelte';
  import { localeFlag } from './vbook-locale';
  import StudioIcon from './StudioIcon.svelte';
  import BookCoverMenu from './BookCoverMenu.svelte';
  import BookCover from './BookCover.svelte';
  import Skeleton from './Skeleton.svelte';
  import BookCategoryDialog from './BookCategoryDialog.svelte';
  import ReaderHistory from './ReaderHistory.svelte';
  import type { ShelfAction, ShelfTransfer } from './LibraryBookActions.svelte';
  import {
    historyKey, readSavedManifest, refreshSavedManifest, refreshVBookReading, rememberReading, removeVBookReading,
    videoPosition, saveReadingScroll, saveVBookReading, vbookReading, type OnlineBookManifest, type OnlineVisit,
  } from './reader-history';
  import { toast } from './toasts';
  import { listen } from '@tauri-apps/api/event';
  import { readerBehavior } from './reader-behavior';
  import { onMount, tick, untrack } from 'svelte';
  import VBookSourceBrowser from './VBookSourceBrowser.svelte';
  import VBookPressReader from './VBookPressReader.svelte';
  import { isPress, pressTitle } from './vbook-press';
  import type { VBookSearchItem } from './studio';
  import VBookComments from './VBookComments.svelte';
  import VBookPlayback from './VBookPlayback.svelte';
  import { danmakuSources } from './vbook-danmaku';
  import { declaredAudio, isHls, makePlayable, mediaUrl, subtitleHeaders, webviewPayload, type Playable } from './vbook-playback';
  import TocVisit from './TocVisit.svelte';
  import { chapterVisits, rememberChapter, touchChapter, visitsChanged, type Visit } from './chapter-visits';
  import VBookComicReader from './VBookComicReader.svelte';
  import { extensionsForUrl } from './vbook-url';
  import {
    libraryOverview,
    quickTranslateText,
    vbookAddRepo,
    vbookAiChat,
    vbookCancelDownload,
    vbookChap,
    vbookDetail,
    vbookDynamicSettings,
    vbookExtensionActions,
    vbookExtensionStorage,
    vbookExtensionDatabase,
    vbookSourceCookie,
    type VBookStorageValue,
    vbookRunExtensionAction,
    vbookOpenWebsite,
    vbookReadDelay,
    vbookQueueAdd,
    type VBookQueueJob,
    vbookAutoMedia,
    vbookWebviewPlayer,
    vbookOfflineBook,
    vbookExportChapters,
    vbookGetSnapshot,
    vbookInstallFromUrl,
    vbookPickAndInstallLocalZip,
    vbookRefreshRepos,
    vbookRemoveRepo,
    vbookResolveTrack,
    vbookRunnerStatus,
    vbookSaveExtensionConfig,
    vbookToc,
    vbookTogglePinExtension,
    vbookToggleRepo,
    vbookTranslateMeta,
    vbookTranslateText,
    vbookTtsSynthesize,
    vbookTtsVoices,
    vbookUninstallExtension,
    vbookRestoreBundledFanqie,
    vbookUpdateAll,
    vbookUpdateExtension,
    type CatalogExtensionView,
    type ExtensionRepo,
    type ExtensionUpdate,
    type InstalledExtension,
    type VBookAiReply,
    type VBookOfflineBook,
    type VBookOfflineResult,
    readVBookChapterEdit,
    writeVBookChapterEdit,
    type ChapterEdit,
    type VBookChapterContent,
    type VBookDetail,
    type VBookDownloadItem,
    type VBookExtensionAction,
    type VBookDownloadProgress,
    type VBookResolvedTrack,
    type VBookRunnerStatus,
    type VBookListSource,
    type VBookTocItem,
    type VBookTrackEntry,
    type VBookTranslateMeta,
    type VBookTranslateResult,
    type VBookTtsAudio, cleanReaderText,
    type VBookTtsVoice,
    type VBookWorkspaceSnapshot,
  } from './studio';

  type Props = {
    parentBusy?: boolean;
    active: boolean;
    onFullscreenChange: (enabled: boolean) => void;
    onStorage: () => void;
    onBackToLibrary: () => void;
    onRestoreMedia: () => void;
    onAiSettings?: () => void;
    onVoiceSettings?: () => void;
    locale?: AppLocale;
    onUseTitles?: (titles: string[]) => boolean;
    onSendTitlesToTextOps?: (titles: string[]) => boolean;
  };

  type TabId = 'updates' | 'installed' | 'catalog';

  const installedGroups = [
    ['explore', 'Khám phá'], ['tts', 'Nghe truyện (TTS)'], ['translate', 'Dịch'],
    ['video', 'Video'], ['ai', 'AI'], ['other', 'Khác'], ['all', 'Tất cả'],
  ] as const;
  type InstalledGroup = typeof installedGroups[number][0];
  const discoverable = new Set(['novel', 'chinese_novel', 'comic', 'video', 'audio', 'news', 'forum']);
  const knownTypes = new Set([...discoverable, 'tts', 'translate', 'ai']);

  function matchesInstalledGroup(type: string, group: InstalledGroup) {
    if (group === 'all') return true;
    if (group === 'explore') return discoverable.has(type);
    if (group === 'other') return !knownTypes.has(type);
    return type === group;
  }

  const CATALOG_PAGE_SIZE = 40;

  let {
    parentBusy = false,
    onUseTitles,
    onSendTitlesToTextOps,
    onStorage,
    onBackToLibrary, onRestoreMedia,
    onAiSettings, onVoiceSettings, locale = 'vi',
    active,
    onFullscreenChange,
  }: Props = $props();

  let snapshot = $state<VBookWorkspaceSnapshot | null>(null);
  let runnerStatus = $state<VBookRunnerStatus | null>(null);
  let activeTab = $state<TabId>('installed');
  let catalogRefreshing = $state(false);
  const recentSourcesKey = 'studio-vbook-recent-sources';
  function readRecentSources(): Record<string, number> {
    try { return JSON.parse(localStorage.getItem(recentSourcesKey) ?? '{}') ?? {}; }
    catch { return {}; }
  }
  let recentSources = $state(readRecentSources());

  function markSourceViewed(ext: InstalledExtension) {
    if (isEngineType(ext.ext_type)) return;
    const updates = { ...recentSources, [ext.id]: Date.now() };
    recentSources = Object.fromEntries(Object.entries(updates).sort((a, b) => b[1] - a[1]).slice(0, 250));
    try { localStorage.setItem(recentSourcesKey, JSON.stringify(recentSources)); } catch { /* Session ordering still applies. */ }
  }

  function installOrigin(ext: InstalledExtension) {
    return ext.source_url.startsWith('dev:') ? 'dev' : ext.is_local ? 'zip' : 'catalog';
  }

  let busy = $state<string | null>(null);
  let error = $state('');
  let notice = $state('');

  let installedSearch = $state('');
  let installedGroup = $state<InstalledGroup>('explore');
  let catalogSearch = $state('');
  let filterType = $state('all');
  let filterLang = $state('all');
  let filterAuthor = $state('all');
  let showNsfw = $state(false);
  let catalogPage = $state(1);

  let reposDialog = $state<HTMLDialogElement | undefined>(undefined);
  let repoInputUrl = $state('');
  let directZipUrl = $state('');

  let configDialog = $state<HTMLDialogElement | undefined>(undefined);
  let configTarget = $state<InstalledExtension | null>(null);
  const connectionKeys = ['thread_num', 'delay_min', 'delay_max', 'delay'] as const;
  type ConnectionKey = typeof connectionKeys[number];
  let connectionDraft = $state<Partial<Record<ConnectionKey, string>>>({});
  let removeSource = $state(false);
  let cookieDraft = $state('');
  let cookieLoaded = $state(false);
  let cookieBusy = $state(false);
  let storageEntries = $state<Record<string, VBookStorageValue>>({});
  let storageLoaded = $state(false);
  let storageBusy = $state(false);
  let storageSelected = $state<string | null>(null);
  let storageKey = $state('');
  let storageValue = $state('');
  let storageType = $state<'text' | 'number'>('text');
  let storageTable = $state('');
  let storageBook = $state('');
  let dynamicSchema = $state<Record<string, unknown>>({});
  const databaseFields = $derived(Object.entries({ ...configTarget?.config_schema, ...dynamicSchema })
    .flatMap(([key, raw]) => {
      const field = raw && typeof raw === 'object' ? raw as { mode?: string; title?: string } : null;
      return field?.mode === 'database' ? [{ key, title: field.title || key }] : [];
    }));
  let inspectorSession = $state(0);

  type ConfigDraft = Record<string, string | number | boolean>;
  let configDraft = $state<ConfigDraft>({});
  let dynamicChanges: Record<string, string> = {};
  let configPending = $state(false);
  let configError = $state('');
  let configEpoch = 0;
  let configTimer: ReturnType<typeof setTimeout> | undefined;
  let extensionActions = $state<VBookExtensionAction[]>([]);
  let actionsWarning = $state(false);
  let actionsPending = $state(false);
  let actionDialog: HTMLDialogElement;
  let selectedAction = $state<VBookExtensionAction | null>(null);
  let actionPending = $state(false);

  // Browse installed sources and their book pages.
  type ReaderPage = 'sources' | 'extension' | 'book' | 'chapter' | 'engine' | 'history' | 'press';
  let pressVisit = $state<OnlineVisit | null>(null);
  let shortFeed = $state<(ShortList & { current: number; exhausted: boolean })>();
  let shortFetching: Promise<void> | undefined;
  let shortWheel = 0;
  let shortTouch: { x: number; y: number } | undefined;
  const shortMode = $derived.by(() => readerPage === 'chapter' && (!!shortFeed || exploreDetail?.format === 'short'));
  let readerPage = $state<ReaderPage>('sources');
  type BrowseFrame = {
    id: number; extension: InstalledExtension; list: VBookListSource | null;
    bookScope?: string;
    browser?: ReturnType<typeof VBookSourceBrowser>;
  };
  type ReaderLocation = { page: ReaderPage; browse: number | null; scroll: number; restore?: () => void };
  const readerBackStack: ReaderLocation[] = [];
  let fromLibrary = false;
  let browseFrames = $state<BrowseFrame[]>([]);
  let browseId = $state<number | null>(null);
  let nextBrowseId = 0;
  const currentBrowse = $derived(browseFrames.find(frame => frame.id === browseId));
  let openedChapter = $state<number | null>(null);
  let readerPageHeading = $state<HTMLElement>();
  let urlMatches = $state<InstalledExtension[]>([]);
  let urlDialog: HTMLDialogElement;
  let bookAddress = $state('');
  let detailPending = $state(false);
  let descriptionExpanded = $state(false);
  let tocPending = $state(false);
  let tocReady = $state(false);
  let savedBookUrl = $state('');
  let chapterToc: HTMLDialogElement;
  let chapterTocOpen = $state(false);
  let readingBody = $state<HTMLElement>();
  let readingScrollTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingScroll: { entry: OnlineVisit; scroll: number } | undefined;
  let restoringScroll = false;
  let tocSearch = $state('');
  let tocPage = $state(0);
  const tocPageSize = 80;
  let shelfBusy = $state(false);
  let categoryDialog: BookCategoryDialog;
  let downloadDialog: HTMLDialogElement;
  let exportDialog: ReaderExportDialog;
  let quickText = $state<string | null>(null);
  let quickRevision = -1;
  let onlineSelection = $state.raw<ReaderSelection | null>(null);
  let onlineParagraphs = $state<HTMLDivElement>();
  let selectionTimer: ReturnType<typeof setTimeout> | undefined;
  let selectedEngine = $state('');
  let selectedTranslation = $state<ReaderTranslation>();
  let translationEditRatio: number | null = null;
  let quickTermEditor: QuickTermEditor;
  let comicReader = $state<ReturnType<typeof VBookComicReader>>();
  let quickVisible = $state(false);
  let quickPending = $state(false);
  let prefetchEpoch = 0;
  let prefetchDelay = new AbortController();
  let prefetchRunning = false;
  let prefetchQueue: Array<() => Promise<void>> = [];
  let prefetched = new Map<string, Promise<VBookChapterContent>>();
  let unsaveDialog: HTMLDialogElement;
  type DownloadPreset = 'one' | '10' | '20' | '50' | 'all' | 'custom';
  let downloadPreset = $state<DownloadPreset>('10');
  let downloadFromCurrent = $state(false);
  let downloadAnchor = $state<number>();
  let downloadVolume = $state<number>();
  let downloadFirst = $state<number>();
  let downloadLast = $state<number>();
  const currentDownloadChapter = $derived.by(() => {
    const opened = exploreToc.find(chapter => chapter.index === openedChapter && chapter.url);
    if (opened) return opened.index;
    if (!exploreTarget) return undefined;
    const entry = [...($vbookReading?.saved ?? []), ...($vbookReading?.history ?? [])]
      .find(book => book.extension === exploreTarget?.id && book.url === currentBookUrl());
    return entry?.chapterUrl ? exploreToc.find(chapter => chapter.url === entry.chapterUrl)?.index : undefined;
  });
  const downloadChoices = $derived.by(() => {
    const volume = downloadVolume === undefined ? undefined : volumes.find(group => group.section?.index === downloadVolume);
    const within = volume?.chapters ?? exploreToc;
    return within.filter(chapter => chapter.item_type !== 'section' && chapter.url.trim());
  });
  const hasCurrentDownloadChapter = $derived(downloadChoices.some(chapter => chapter.index === currentDownloadChapter));
  const pickedDownloads = $derived.by((): VBookDownloadItem[] => {
    const anchor = downloadFromCurrent && hasCurrentDownloadChapter ? currentDownloadChapter : downloadAnchor;
    let start = Math.max(0, downloadChoices.findIndex(chapter => chapter.index === anchor));
    if (downloadPreset === 'all' && downloadVolume !== undefined) start = 0;
    const count = downloadPreset === 'one' ? 1 : Number(downloadPreset);
    const picked = downloadPreset === 'custom'
      ? downloadChoices.filter(chapter => {
          const position = titlePositions.get(chapter.index);
          return position !== undefined && downloadFirst !== undefined && downloadLast !== undefined
            && position >= downloadFirst && position <= downloadLast;
        })
      : downloadChoices.slice(start, Number.isFinite(count) ? start + count : undefined);
    return picked.map(chapter => ({ index: chapter.index, title: chapter.name || 'Chương ' + (chapter.index + 1), url: chapter.url }));
  });
  let offlineBook = $state<VBookOfflineBook | null>(null);
  let offlineView = $state(false);


  let initialSnapshot: Promise<void> | undefined;
  let relatedInputs = $state<{ id: number; text: string[] }>();
  let relatedDisplay = $state.raw<{ id: number; values: Map<string, string> }>();
  let pendingRelated = $state(false);
  const relatedValues = $derived(relatedDisplay?.id === browseId ? relatedDisplay?.values : undefined);
  const downloadedUrls = $derived(new Set(offlineBook?.chapters.map(chapter => chapter.url)));
  const canDownloadChapter = (chapter: VBookTocItem) => Boolean(chapter.url) && !downloadedUrls.has(chapter.url);
  let exploreTarget = $state<InstalledExtension | null>(null);
  let exploreDirectUrl = $state('');
  let commentSource = $state<VBookListSource | null>(null);
  let playerSource = $state<Playable | null>(null);
  let playerWebview = $state<ReturnType<typeof webviewPayload> | null>(null);
  let mediaAutoplay = $state(false);
  const shuffledEpisodes = new Set<number>();
  let selectedTrack = $state<VBookTrackEntry | null>(null);
  let exploreDetail = $state<VBookDetail | null>(null);
  let translatedText = $state.raw(new Map<string, string>());
  let translatedAuthors = $state.raw(new Map<string, string>());
  const authorText = $derived(exploreDetail?.author ? [exploreDetail.author] : []);
  const bookTitleText = $derived(exploreDetail?.name ? [exploreDetail.name] : []);
  let translatedComments = $state<string[]>([]);
  const readerText = $derived.by(() => {
    if (readerPage === 'chapter') {
      if (exploreChap?.kind === 'novel') return [chapterTitle, chapterOriginal, ...translatedComments];
      return [chapterTitle, ...translatedComments];
    }
    if (readerPage !== 'book') return [];
    const detail = exploreDetail;
    return [
      detail?.description, detail?.detail_text,
      ...(detail?.genres ?? []), ...[...(detail?.genre_sources ?? []), ...(detail?.suggestions ?? []),
      ...(detail?.reviews ?? []), ...(detail?.comments ?? [])].map(source => source.title),
      ...translatedComments,
    ].filter((text): text is string => !!text);
  });
  let exploreToc = $state<VBookTocItem[]>([]);
  let translatingReader = $state(false);
  let translationRestore: { chapter: string; ratio: number } | undefined;
  function finishReaderTranslation() {
    const restore = translationRestore;
    if (!restore || translatingReader || quickPending || restore.chapter !== chapterUrl) return;
    translationRestore = undefined;
    void tick().then(() => {
      if (readerPage === 'chapter' && restore.chapter === chapterUrl) restoreSelectionScroll(restore.ratio);
    });
  }
  const isAwaitingTranslation = (text: string) => translatingReader && /\p{Script=Han}/u.test(text) && !translatedText.has(text);
  const displayed = (text: string) => translatedText.get(text) || text;
  let firstTitle = $state<number | undefined>(1);
  let lastTitle = $state<number | undefined>(undefined);
  const titleRows = $derived(
    exploreToc.filter((item) => item.item_type !== 'section')
      .map((item) => ({ index: item.index, title: item.name.replace(/\s+/g, ' ').trim(), url: item.url }))
      .filter((item) => item.title)
  );
  const titlePositions = $derived(new Map(titleRows.map((item, index) => [item.index, index + 1])));
  function tocGroups(entries: VBookTocItem[]) {
    const groups: { section?: VBookTocItem; chapters: VBookTocItem[] }[] = [];
    let group: (typeof groups)[number] = { chapters: [] };
    for (const entry of entries) {
      if (entry.item_type === 'section') {
        if (group.section || group.chapters.length) groups.push(group);
        group = { section: entry, chapters: [] };
      } else {
        group.chapters.push(entry);
      }
    }
    if (group.section || group.chapters.length) groups.push(group);
    return groups;
  }

  const volumes = $derived(tocGroups(exploreToc));
  let bookTocSearch = $state('');
  let bookTocReversed = $state(false);
  let bookLoadError = $state(false);
  let tocLoadError = $state(false);
  const displayedVolumes = $derived.by(() => {
    const query = bookTocSearch.trim().toLocaleLowerCase('vi');
    const groups = bookTocReversed ? [...volumes].reverse() : volumes;
    return groups.flatMap(({ section, chapters }) => {
      const ordered = bookTocReversed ? [...chapters].reverse() : chapters;
      const matching = !query || section?.name.toLocaleLowerCase('vi').includes(query)
        ? ordered : ordered.filter(chapter => displayed(chapter.name).toLocaleLowerCase('vi').includes(query)
          || chapter.name.toLocaleLowerCase('vi').includes(query)
          || displayed(chapter.description ?? '').toLocaleLowerCase('vi').includes(query)
          || String(titlePositions.get(chapter.index) ?? '') === query);
      return matching.length || !query ? [{ section, chapters: matching }] : [];
    });
  });
  const chapterChoices = $derived.by(() => {
    const query = tocSearch.trim().toLocaleLowerCase('vi');
    return volumes.flatMap(({ section, chapters }) => {
      const matchingVolume = section?.name.toLocaleLowerCase('vi').includes(query);
      return chapters.filter(chapter => !query || matchingVolume
        || chapter.name.toLocaleLowerCase('vi').includes(query)
        || String(titlePositions.get(chapter.index) ?? '').includes(query))
        .map(chapter => ({ chapter, section }));
    });
  });
  const tocPageCount = $derived(Math.max(1, Math.ceil(chapterChoices.length / tocPageSize)));
  const tocWindow = $derived(chapterChoices.slice(tocPage * tocPageSize, (tocPage + 1) * tocPageSize));
  const readerTocText = $derived(readerPage === 'book'
    ? exploreToc.flatMap(chapter => [chapter.name, chapter.description ?? ''])
    : chapterTocOpen ? tocWindow.flatMap(({ chapter, section }) => [chapter.name, chapter.description ?? '', section?.name ?? '']) : []);
  const canUseTitles = $derived(
    firstTitle !== undefined && lastTitle !== undefined &&
    Number.isInteger(firstTitle) && Number.isInteger(lastTitle) &&
    firstTitle >= 1 && firstTitle <= lastTitle && lastTitle <= titleRows.length
  );
  let exploreChap = $state<VBookChapterContent | null>(null);
  const comicAppearance = $derived(exploreChap?.kind === 'comic' ? $comicPrefs : $readerPrefs);
  const chapterComments = $derived(exploreChap?.kind === 'novel' ? paragraphComments(exploreChap.html) : []);
  const savedOnline = $derived($vbookReading?.saved.some(saved =>
    saved.extension === exploreTarget?.id && saved.url === (savedBookUrl || exploreDetail?.url || bookAddress)) ?? false);
  const activeBookTitle = $derived(exploreDetail?.name || [...($vbookReading?.saved ?? []), ...($vbookReading?.history ?? [])].find(v => v.extension === exploreTarget?.id && v.url === currentBookUrl())?.title || '');
  const isComicBook = $derived((exploreDetail?.detail_type || exploreTarget?.ext_type) === 'comic');
  const canDownload = $derived(!['audio', 'video'].includes(exploreDetail?.detail_type || exploreTarget?.ext_type || ''));
  const queuedBooks = new Map<number, OnlineVisit>();

  let exploreChapTitle = $state('');
  let chapterError = $state('');
  let chapterEdited = $state(false);
  let readProgress = $state(0);
  let chapterEditor: ReturnType<typeof ChapterEditDialog>;
  let chapterTools: HTMLDialogElement;
  let readerAiChat: ReturnType<typeof ReaderAiChat>;
  function openReaderAi() {
    if (!exploreChap || !chapterUrl) return;
    chapterTools.close();
    const entry = onlineEntry();
    void readerAiChat.open({
      key: JSON.stringify([exploreTarget?.id, chapterUrl]),
      book: displayed(exploreDetail?.name ?? ''),
      chapter: displayed(chapterTitle),
      text: exploreChap.kind === 'novel' ? chapterDisplay : '',
      tools: entry && exploreChap.kind === 'novel' && exploreToc.length
        ? { source: 'online', extension: entry.extension, book: entry.url, chapter: chapterUrl, percent: Math.round(readProgress) }
        : undefined,
    });
  }

  let chapterOptions: HTMLDialogElement;
  const fullscreen = readerFullscreen(() => readingBody, enabled => onFullscreenChange(enabled), cause => toast('error', String(cause)));
  observeReadingTime(() => {
    if (!active || readerPage !== 'chapter' || !exploreChap || chapterIssue || exploreBusy) return undefined;
    if (exploreChap.kind === 'novel' || exploreChap.kind === 'comic') return 'read';
    if (exploreChap.kind === 'media_tracks' && mediaPlaying) return exploreChap.media_kind === 'audio' ? 'listen' : 'watch';
  });
  let unfilteredChapter = $state('');
  const chapterOriginal = $derived(exploreChap?.kind === 'novel' ? exploreChap.text : '');
  const chapterDisplay = $derived(translatedText.get(chapterOriginal) ?? (quickVisible ? quickText : chapterOriginal) ?? '');
  const nameEngine = $derived(translatedText.has(chapterOriginal) && selectedEngine === 'dichngay' ? 'dichngay' : 'qt');
  const externalTranslation = $derived(Boolean(translatedText.has(chapterOriginal) &&
    selectedEngine && !['qt', 'dichngay', 'raw'].includes(selectedEngine)));
  const chapterTitle = $derived((exploreChap?.kind === 'novel' && exploreChap.title) || exploreChapTitle || 'Đọc chương');
  const chapterIssue = $derived(chapterError
    || (exploreChap?.kind === 'raw' ? 'Định dạng chương này chưa được hỗ trợ.' : '')
    || (exploreChap?.kind === 'media_tracks' && exploreChap.media_kind !== 'audio' && !exploreChap.tracks.length ? 'Chương này chưa có nguồn phát.' : '')
    || (exploreChap?.kind === 'comic' && !exploreChap.images.length ? 'Chương này chưa có ảnh.' : ''));
  const readable = $derived(exploreToc.filter(chapter => chapter.url && chapter.item_type !== 'section'));
  const chapterPosition = $derived(readable.findIndex(chapter => chapter.index === openedChapter));
  const paging = readerPaging(() => comicAppearance,
    () => ({ ready: active && readerPage === 'chapter' && !exploreBusy && !chapterIssue
      && (exploreChap?.kind === 'novel' || exploreChap?.kind === 'comic'),
      fullscreen: fullscreen.enabled, comic: exploreChap?.kind === 'comic' }),
    direction => {
      const entry = chapterPosition >= 0 ? readable[chapterPosition + direction] : undefined;
      if (entry) void openExploreChap(entry, undefined, false, direction < 0 ? 1000 : 0);
    }, fullscreen.toggleControls);
  const readerSourceLanguage = $derived.by(() => {
    const stored = ($vbookReading?.saved ?? []).find(visit => visit.extension === exploreTarget?.id && visit.url === currentBookUrl());
    return sourceLocale(stored?.profile?.language) || sourceLocale(exploreTarget?.locale ?? stored?.sourceLanguage);
  });
  const progressChapters = $derived(exploreToc.filter(chapter => chapter.item_type !== 'section'));
  const bookChapterIndex = $derived(progressChapters.findIndex(chapter => chapter.index === openedChapter));
  const wholeProgress = $derived(wholeBookPercent(bookChapterIndex, progressChapters.length, paging.fraction));
  let chapterUrl = $state('');
  let copyNotice = $state('');
  let batchProgress = $state<VBookDownloadProgress | null>(null);
  let batchResult = $state<VBookOfflineResult | null>(null);
  let batchBusy = $state(false);
  let mediaPlaying = $state(false);
  let resolvedTrack = $state<VBookResolvedTrack | null>(null);
  let playerInitialRatio = $state(0);
  let exploreError = $state('');
  let exploreBusy = $state(false);

  // Modal Dùng thử (tts / translate / ai)
  let engineTarget = $state<InstalledExtension | null>(null);
  let engineError = $state('');
  let engineBusy = $state(false);
  // TTS
  let ttsVoices = $state<VBookTtsVoice[]>([]);
  let ttsVoiceId = $state('');
  let ttsInput = $state('Xin chào đạo hữu, đây là đoạn đọc thử nghiệm từ Novel Studio.');
  let ttsResult = $state<VBookTtsAudio | null>(null);
  // Translate
  let translateMeta = $state<VBookTranslateMeta | null>(null);
  let trFrom = $state('');
  let trTo = $state('vi');
  let trModel = $state('');
  let trStyle = $state('');
  let trInput = $state('你好，道友！');
  let trResult = $state<VBookTranslateResult | null>(null);
  // AI
  let aiModels = $state<string[]>([]);
  let aiModel = $state('');
  let aiPrompt = $state('Tóm tắt ngắn vai trò của nguồn mở rộng vBook.');
  let aiReply = $state<VBookAiReply | null>(null);

  let isBusy = $derived(parentBusy || busy !== null);
  let repos: ExtensionRepo[] = $derived(snapshot?.repos ?? []);
  let updates: ExtensionUpdate[] = $derived(snapshot?.updates ?? []);
  let installed: InstalledExtension[] = $derived(snapshot?.installed ?? []);
  let catalog: CatalogExtensionView[] = $derived(snapshot?.catalog ?? []);

  let updateByInstalledId = $derived(new Map(updates.map((u) => [u.installed_id, u])));

  let filteredInstalled = $derived.by(() => {
    const q = installedSearch.trim().toLowerCase();
    return installed
      .filter(item => matchesInstalledGroup(item.ext_type, installedGroup)
        && (!q || [item.name, item.author, item.host, item.description].some(value => value.toLowerCase().includes(q))))
      .sort((a, b) => {
        const devOrder = Number(installOrigin(b) === 'dev') - Number(installOrigin(a) === 'dev');
        if (devOrder) return devOrder;
        const pinOrder = Number(b.pinned) - Number(a.pinned);
        if (pinOrder) return pinOrder;
        const orderTime = (item: InstalledExtension) => Math.max(item.created_at, recentSources[item.id] ?? 0);
        return orderTime(b) - orderTime(a) || a.name.localeCompare(b.name, 'vi');
      });
  });

  let filteredCatalog = $derived.by(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalog.filter((entry) => {
      const r = entry.remote;
      if (!showNsfw && r.is_nsfw) return false;
      if (filterType !== 'all' && r.ext_type !== filterType) return false;
      if (filterLang !== 'all' && r.language !== filterLang) return false;
      if (filterAuthor !== 'all' && r.author !== filterAuthor) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.author.toLowerCase().includes(q) ||
        r.host.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    });
  });

  let totalCatalogPages = $derived(
    Math.max(1, Math.ceil(filteredCatalog.length / CATALOG_PAGE_SIZE)),
  );
  let safeCatalogPage = $derived(Math.min(catalogPage, totalCatalogPages));
  let pagedCatalog = $derived(
    filteredCatalog.slice(
      (safeCatalogPage - 1) * CATALOG_PAGE_SIZE,
      safeCatalogPage * CATALOG_PAGE_SIZE,
    ),
  );

  let configFields = $derived.by(() => {
    if (!configTarget) return [];
    const schema = { ...configTarget.config_schema, ...dynamicSchema };
    const groupingField = (key: string) => /(?:^|[_-])(?:group|section)(?:$|[_-])/i.test(key);
    const dynamicKeys = Object.keys(dynamicSchema).sort((a, b) => Number(groupingField(b)) - Number(groupingField(a)));
    const keys = [...dynamicKeys, ...Object.keys(configTarget.config_schema)
      .filter(key => !Object.hasOwn(dynamicSchema, key))];
    return keys
      .filter(key => !connectionKeys.some(connectionKey => connectionKey === key) || Object.hasOwn(dynamicSchema, key))
      .map((key) => {
        const raw = schema[key];
        const obj =
          raw && typeof raw === 'object' && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : null;
        const modeRaw = obj ? String(obj.mode ?? '').toLowerCase() : '';
        if (['database', 'legacy', 'hidden'].includes(modeRaw)) return null;

        const formatRaw = obj ? String(obj.format ?? obj.type ?? 'text').toLowerCase() : typeof raw;
        const label = obj ? String(obj.title ?? obj.prompt ?? obj.name ?? key) : key;
        const subtitle = obj && obj.subtitle ? String(obj.subtitle) : '';
        const options =
          obj && Array.isArray(obj.values)
            ? obj.values.map((item) => String(item))
            : obj && Array.isArray(obj.items)
              ? obj.items.map((item) => String(item))
              : obj && Array.isArray(obj.options)
                ? obj.options.map((item) => String(item))
                : null;
        const defaultValue = obj ? (obj.default ?? '') : (raw ?? '');
        const fieldKind =
          modeRaw === 'toggle' || formatRaw === 'switch' || formatRaw === 'boolean' || formatRaw === 'bool'
            ? ('boolean' as const)
            : modeRaw === 'select' || (options !== null && modeRaw !== 'list')
              ? ('select' as const)
              : modeRaw === 'list'
                ? ('list' as const)
                : formatRaw === 'number'
                  ? ('number' as const)
                  : ('text' as const);
        return {
          key,
          label,
          subtitle,
          format: fieldKind,
          options,
          defaultValue,
        };
      })
      .filter((f): f is NonNullable<typeof f> => f !== null);
  });

  function typeLabel(raw: string): string {
    switch (raw) {
      case 'novel':
        return 'Tiểu thuyết';
      case 'chinese_novel':
        return 'Tiểu thuyết Trung';
      case 'comic':
        return 'Truyện tranh';
      case 'video':
        return 'Video';
      case 'audio':
        return 'Âm thanh / Podcast';
      case 'tts':
        return 'TTS';
      case 'translate':
        return 'Dịch thuật';
      case 'ai':
        return 'Trợ lý AI';
      case 'forum':
        return 'Diễn đàn';
      case 'news':
        return 'Tin tức';
      default:
        return 'Khác';
    }
  }

  function isEngineType(raw: string): boolean {
    return raw === 'tts' || raw === 'translate' || raw === 'ai';
  }

  function initials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'VB';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  async function loadSnapshot() {
    busy = 'load';
    error = '';
    try {
      const [snap, status] = await Promise.all([vbookGetSnapshot(), vbookRunnerStatus()]);
      snapshot = snap;
      runnerStatus = status;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  onMount(() => {
    initialSnapshot = loadSnapshot();
    const onStorageChanged = () => { void loadSnapshot(); };
    window.addEventListener('novel-studio-vbook-changed', onStorageChanged);
    let unlisten: (() => void) | undefined;
    void listen<VBookDownloadProgress>('vbook-download-progress', (ev) => {
      batchProgress = ev.payload;
    }).then((fn) => {
      unlisten = fn;
    });
    const queue = listen<VBookQueueJob[]>('vbook-queue-changed', event => {
      for (const job of event.payload) {
        const book = queuedBooks.get(job.id);
        if (!book || job.status === 'waiting' || job.status === 'running') continue;
        queuedBooks.delete(job.id);
        if (book.extension === exploreTarget?.id && book.url === currentBookUrl()) {
          void vbookOfflineBook(book.extension, book.url).then(data => {
            if (book.extension === exploreTarget?.id && book.url === currentBookUrl()) offlineBook = data;
          }).catch(() => {});
        }
      }
    });
    return () => {
      void queue.then(unlisten => unlisten()).catch(() => {});
      if (unlisten) unlisten();
      window.removeEventListener('novel-studio-vbook-changed', onStorageChanged);
    };
  });

  $effect(() => {
    if (active && readerPage === 'sources' && activeTab === 'catalog') {
      untrack(() => void refreshCatalogInBackground());
    }
  });

  async function refreshCatalogInBackground() {
    if (catalogRefreshing || busy === 'refresh') return;
    catalogRefreshing = true;
    try {
      const result = await vbookRefreshRepos();
      if (result.fetched_repos) snapshot = await vbookGetSnapshot();
    } catch { /* Keep the last usable catalog while offline. */ }
    finally { catalogRefreshing = false; }
  }

  async function refreshAllRepos() {
    if (isBusy || catalogRefreshing) return;
    busy = 'refresh';
    error = '';
    notice = '';
    try {
      const res = await vbookRefreshRepos();
      snapshot = res.snapshot;
      if (res.errors.length > 0) {
        error = res.errors.map((e) => `${e.repo_url}: ${e.message}`).join(' · ');
      }
      notice = `Đã đồng bộ ${res.fetched_repos} kho (${res.total_remote} nguồn · ${res.snapshot.updates.length} bản cập nhật mới).`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function installFromCatalog(view: CatalogExtensionView) {
    if (isBusy) return;
    busy = `install:${view.remote.id}`;
    error = '';
    notice = '';
    try {
      const ext = await vbookInstallFromUrl(view.remote.path, view.installed_id ?? null);
      snapshot = await vbookGetSnapshot();
      notice = view.update_available
        ? `Đã cập nhật ${ext.name} lên v${ext.version} (giữ nguyên cấu hình).`
        : `Đã cài đặt ${ext.name} (v${ext.version}).`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function updateSingle(installedId: string, name: string) {
    if (isBusy) return;
    busy = `update:${installedId}`;
    error = '';
    notice = '';
    try {
      const ext = await vbookUpdateExtension(installedId);
      snapshot = await vbookGetSnapshot();
      notice = `Đã cập nhật ${name} lên v${ext.version}.`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function updateAll() {
    if (isBusy || updates.length === 0) return;
    busy = 'update-all';
    error = '';
    notice = '';
    try {
      const res = await vbookUpdateAll();
      snapshot = res.snapshot;
      if (res.failed.length > 0) {
        error = res.failed.map((f) => f.message).join(' · ');
      }
      notice = `Đã cập nhật ${res.updated_ids.length} nguồn mở rộng (giữ nguyên cấu hình & ghim).`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function pickLocalZip() {
    if (isBusy) return;
    busy = 'local';
    error = '';
    notice = '';
    try {
      const ext = await vbookPickAndInstallLocalZip();
      if (!ext) return;
      snapshot = await vbookGetSnapshot();
      activeTab = 'installed';
      notice = `Đã cài nguồn cục bộ ${ext.name} (v${ext.version}).`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function togglePin(ext: InstalledExtension) {
    if (isBusy) return;
    busy = `pin:${ext.id}`;
    error = '';
    try {
      snapshot = await vbookTogglePinExtension(ext.id, !ext.pinned);
      if (configTarget?.id === ext.id) {
        configTarget = snapshot.installed.find(item => item.id === ext.id) ?? ext;
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function uninstall(ext: InstalledExtension) {
    if (isBusy) return;
    busy = `remove:${ext.id}`;
    error = '';
    notice = '';
    try {
      snapshot = await vbookUninstallExtension(ext.id);
      if (configTarget?.id === ext.id) configDialog?.close();
      if (snapshot.bundled_available?.id === ext.id) activeTab = 'catalog';
      notice = `Đã gỡ nguồn ${ext.name}.`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function restoreBundled() {
    if (isBusy) return;
    busy = 'restore-fanqie';
    error = '';
    notice = '';
    try {
      snapshot = await vbookRestoreBundledFanqie();
      activeTab = 'installed';
      notice = 'Đã thêm lại nguồn Fanqie.';
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  function openReposDialog() {
    error = '';
    reposDialog?.showModal();
  }

  async function addRepoSubmit() {
    const url = repoInputUrl.trim();
    if (!url || isBusy) return;
    busy = 'add-repo';
    error = '';
    try {
      snapshot = await vbookAddRepo(url);
      repoInputUrl = '';
      notice = `Đã thêm kho nguồn ${url}. Bấm Làm mới kho để tải danh sách.`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function toggleRepo(repo: ExtensionRepo) {
    if (isBusy) return;
    busy = `repo:${repo.url}`;
    error = '';
    try {
      snapshot = await vbookToggleRepo(repo.url, !repo.enabled);
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function removeRepo(repo: ExtensionRepo) {
    if (isBusy || repo.locked) return;
    busy = `del-repo:${repo.url}`;
    error = '';
    try {
      snapshot = await vbookRemoveRepo(repo.url);
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function installDirectZipUrl() {
    const url = directZipUrl.trim();
    if (!url || isBusy) return;
    busy = 'direct-zip';
    error = '';
    notice = '';
    try {
      const ext = await vbookInstallFromUrl(url, null);
      snapshot = await vbookGetSnapshot();
      directZipUrl = '';
      reposDialog?.close();
      activeTab = 'installed';
      notice = `Đã cài đặt ${ext.name} (v${ext.version}) từ URL.`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  function parseListDraft(raw: unknown): string {
    if (Array.isArray(raw)) return raw.map((x) => String(x)).join('\n');
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) return parsed.map((x) => String(x)).join('\n');
        } catch {
          // fallback raw lines
        }
      }
      return raw;
    }
    return '';
  }

  function configFieldDraft(raw: unknown, value: unknown): string | number | boolean {
    const field = raw && typeof raw === 'object' ? raw as Record<string, unknown> : null;
    const selected = value ?? field?.default ?? (field ? '' : raw) ?? '';
    if (field?.mode === 'list') return parseListDraft(selected);
    if (field?.mode === 'toggle') return selected === true || selected === 'true';
    if (field?.mode === 'select' && Array.isArray(field.values) && field.values.length) {
      const options = field.values.map(String);
      return options.includes(String(selected)) ? String(selected) : options[0];
    }
    if (typeof selected === 'string' || typeof selected === 'number' || typeof selected === 'boolean') return selected;
    return JSON.stringify(selected);
  }

  function serializedConfig(value: string | number | boolean | undefined, format: string): string {
    if (format === 'list') return JSON.stringify(String(value ?? '').split('\n').map(line => line.trim()).filter(Boolean));
    if (format === 'boolean') return value === true || value === 'true' ? 'true' : 'false';
    return String(value ?? '');
  }

  async function loadDynamicConfig(ext: InstalledExtension) {
    if (!ext.scripts.config) return;
    const epoch = ++configEpoch;
    configPending = true;
    configError = '';
    try {
      const schema = await vbookDynamicSettings(ext.id, dynamicChanges);
      if (configEpoch !== epoch) return;
      const draft = { ...configDraft };
      for (const [key, field] of Object.entries(schema)) {
        const changed = dynamicChanges[key];
        draft[key] = configFieldDraft(field, (changed && typeof field === 'object' && field !== null &&
          'mode' in field && field.mode === 'list' ? configDraft[key] : changed) ?? ext.dynamic_config?.[key]);
      }
      dynamicSchema = schema;
      configDraft = draft;
    } catch (cause) {
      if (configEpoch === epoch) configError = String(cause);
    } finally {
      if (configEpoch === epoch) configPending = false;
    }
  }

  async function loadActions(ext: InstalledExtension) {
    actionsPending = true;
    try {
      const result = await vbookExtensionActions(ext.id);
      if (configTarget?.id === ext.id) {
        extensionActions = result.actions;
        actionsWarning = Boolean(result.warning);
      }
    } catch {
      if (configTarget?.id === ext.id) actionsWarning = true;
    } finally {
      if (configTarget?.id === ext.id) actionsPending = false;
    }
  }

  function updateConfigDraft(key: string, value: string | number | boolean, format: string) {
    configDraft = { ...configDraft, [key]: value };
    if (!Object.hasOwn(dynamicSchema, key) || !configTarget) return;
    dynamicChanges = { ...dynamicChanges, [key]: serializedConfig(value, format) };
    clearTimeout(configTimer);
    configEpoch += 1;
    configPending = true;
    const ext = configTarget;
    configTimer = setTimeout(() => void loadDynamicConfig(ext), 300);
  }

  function connectionNumber(raw: unknown): number | undefined {
    const value = raw && typeof raw === 'object' ? (raw as { default?: unknown }).default : raw;
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
    const numeric = Number(value);
    return Number.isSafeInteger(numeric) && numeric >= 0 ? numeric : undefined;
  }

  const connectionLimit = $derived.by(() => {
    const schema = configTarget?.config_schema ?? {};
    const lo = connectionNumber(schema.delay_min);
    const hi = connectionNumber(schema.delay_max);
    const fixed = connectionNumber(schema.delay);
    const rangeMinimum = lo !== undefined && hi !== undefined ? Math.min(lo, hi) : (lo ?? hi);
    const rangeMaximum = lo !== undefined && hi !== undefined ? Math.max(lo, hi) : (lo ?? hi);
    const floor = (range: number | undefined) => fixed === undefined && range === undefined
      ? undefined : Math.min(60000, Math.max(fixed ?? 0, range ?? 0));
    return { minimum: floor(rangeMinimum), defaultEnd: floor(rangeMaximum),
      maximumWorkers: Math.max(1, Math.min(30, connectionNumber(schema.thread_num) ?? 30)) };
  });

  async function loadSourceCookieFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || file.size === 0) return;
    if (file.size > 96 * 1024) { toast('error', 'Tệp cookie quá lớn.'); return; }
    const session = inspectorSession;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const charset = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
        : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
      if (session !== inspectorSession) return;
      const draft = new TextDecoder(charset, { fatal: true }).decode(bytes).trim();
      if (draft) cookieDraft = draft;
    } catch {
      if (session === inspectorSession) toast('error', 'Không đọc được tệp cookie dạng văn bản.');
    }
  }

  async function loadSourceCookie(value?: string, refresh = false) {
    const ext = configTarget;
    if (!ext || cookieBusy || (value === undefined && cookieLoaded && !refresh)) return;
    const session = inspectorSession;
    cookieBusy = true;
    try {
      const saved = await vbookSourceCookie(ext.id, value);
      if (session !== inspectorSession) return;
      cookieDraft = saved;
      cookieLoaded = true;
      if (value !== undefined) toast('success', value.trim() ? 'Đã lưu cookie.' : 'Đã xóa cookie.');
    } catch (cause) {
      if (session === inspectorSession) toast('error', String(cause));
    } finally {
      if (session === inspectorSession) cookieBusy = false;
    }
  }

  function selectStorageEntry(key: string | null) {
    storageSelected = key;
    storageKey = key ?? '';
    const value = key === null ? '' : storageEntries[key];
    storageValue = String(value ?? '');
    storageType = typeof value === 'number' ? 'number' : 'text';
  }

  async function editSourceStorage(action: 'load' | 'save' | 'delete') {
    const ext = configTarget;
    if (!ext || storageBusy || (action === 'load' && storageLoaded)) return;
    const key = storageSelected ?? storageKey.trim();
    if (action !== 'load' && !key) return;
    if (action === 'save' && storageSelected === null && Object.hasOwn(storageEntries, key)) {
      toast('error', 'Tên này đã có. Hãy chọn mục đó để sửa.');
      return;
    }
    let value: VBookStorageValue = storageValue;
    if (action === 'save' && storageType === 'number') {
      value = Number(storageValue);
      if (!storageValue.trim() || !Number.isFinite(value)) {
        toast('error', 'Hãy nhập một số hợp lệ.');
        return;
      }
    }
    const session = inspectorSession;
    storageBusy = true;
    try {
      const entries = storageTable
        ? Object.fromEntries((await vbookExtensionDatabase(
            ext.id, storageTable, storageBook, action === 'load' ? undefined : { key, value: action === 'save' ? storageValue : undefined },
          )).map(row => [row.key, row.value]))
        : await vbookExtensionStorage(ext.id, action === 'load' ? undefined : key, action === 'save' ? value : undefined);
      if (session !== inspectorSession) return;
      storageEntries = entries;
      storageLoaded = true;
      selectStorageEntry(action === 'save' ? key : null);
      if (action !== 'load') toast('success', action === 'save' ? 'Đã lưu mục.' : 'Đã xóa mục.');
    } catch {
      if (session === inspectorSession) toast('error', 'Không đọc hoặc lưu được bộ nhớ của nguồn.');
    } finally {
      if (session === inspectorSession) storageBusy = false;
    }
  }

  function changeStorageScope() {
    storageEntries = {};
    storageLoaded = false;
    selectStorageEntry(null);
    void editSourceStorage('load');
  }

  function resetInspector() {
    clearTimeout(configTimer);
    configEpoch += 1;
    inspectorSession += 1;
    cookieDraft = '';
    cookieLoaded = false;
    cookieBusy = false;
    storageEntries = {};
    storageTable = '';
    storageBook = '';
    storageLoaded = false;
    storageBusy = false;
    selectStorageEntry(null);
    removeSource = false;
  }

  export async function openAiCatalog() {
    await initialSnapshot;
    activeTab = 'catalog';
    filterType = 'ai';
    catalogSearch = '';
    catalogPage = 1;
    showReaderPage('sources');
  }

  export async function openListeningExtensionSettings(id: string) {
    try {
      const source = installed.find(item => item.id === id) ??
        (await vbookGetSnapshot()).installed.find(item => item.id === id);
      if (source) openConfigDialog(source);
    } catch (cause) { toast('error', String(cause)); }
  }

  function openConfigDialog(ext: InstalledExtension) {
    resetInspector();
    configTarget = snapshot?.installed.find(candidate => candidate.id === ext.id) ?? ext;
    const current = configTarget;
    connectionDraft = Object.fromEntries(connectionKeys.map(key => [key, String(current.user_config[key] ?? '')]));
    if (!connectionDraft.delay_min && !connectionDraft.delay_max) {
      connectionDraft.delay_min = connectionDraft.delay;
      delete connectionDraft.delay;
    }
    dynamicChanges = {};
    dynamicSchema = {};
    configError = '';
    configPending = false;
    actionsWarning = false;
    extensionActions = [];
    const settings = { ...current.config_schema, ...current.user_config };
    configDraft = Object.fromEntries(Object.keys(settings)
      .map(key => [key, configFieldDraft(current.config_schema[key], current.user_config[key])]));
    if (!configDialog?.open) configDialog?.showModal();
    void loadDynamicConfig(current);
    void loadActions(current);
  }

  async function saveConfigSubmit() {
    if (!configTarget || isBusy || configPending) return;
    busy = 'save-config';
    error = '';
    try {
      const payload = { ...configTarget.user_config };
      for (const field of configFields) {
        if (!Object.hasOwn(dynamicSchema, field.key)) {
          payload[field.key] = serializedConfig(configDraft[field.key], field.format);
        }
      }
      for (const key of connectionKeys) {
        const value = connectionNumber(connectionDraft[key]);
        if (value === undefined) {
          delete payload[key];
        } else if (key === 'thread_num') {
          payload[key] = String(Math.max(1, Math.min(connectionLimit.maximumWorkers, value)));
        } else {
          const minimum = connectionLimit.minimum ?? 0;
          const fallback = key === 'delay_max' ? (connectionLimit.defaultEnd ?? minimum) : minimum;
          payload[key] = String(value < minimum ? fallback : Math.min(60000, value));
        }
      }
      const updated = await vbookSaveExtensionConfig(configTarget.id, JSON.stringify(payload), dynamicChanges);
      snapshot = await vbookGetSnapshot();
      if (exploreTarget?.id === updated.id) exploreTarget = updated;
      configDialog?.close();
      notice = `Đã lưu cấu hình cho ${updated.name}.`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function runSourceAction() {
    const ext = configTarget;
    const action = selectedAction;
    if (!ext || !action || actionPending) return;
    actionPending = true;
    try {
      const result = await vbookRunExtensionAction(ext.id, action.key);
      actionDialog.close();
      toast('success', result || 'Đã hoàn tất thao tác.');
      await Promise.all([loadActions(ext), loadDynamicConfig(ext)]);
    } catch (cause) {
      toast('error', String(cause));
    } finally {
      actionPending = false;
    }
  }

  function openSourceWebsite() {
    if (!exploreTarget) return;
    const page = readerPage === 'chapter' ? chapterUrl : readerPage === 'book' ? currentBookUrl() : '';
    void vbookOpenWebsite(exploreTarget.id, undefined, /^https?:\/\//i.test(page) ? page : undefined)
      .catch(cause => toast('error', String(cause)));
  }

  const detailAddress = $derived(mediaUrl(bookAddress || currentBookUrl()));

  async function detailShare() {
    if (!detailAddress) return;
    try {
      await navigator.clipboard.writeText(detailAddress);
      toast('success', 'Đã sao chép link truyện.');
    } catch (cause) { toast('error', String(cause)); }
  }

  function selectSource(ext: InstalledExtension) {
    bookAddress = '';
    bookTocSearch = '';
    bookTocReversed = false;
    bookLoadError = false;
    tocLoadError = false;
    shuffledEpisodes.clear();
    savedBookUrl = '';
    tocReady = false;
    offlineBook = null;
    offlineView = false;
    exploreTarget = ext;
    exploreDetail = null;
    exploreToc = [];
    exploreChap = null;
    exploreChapTitle = '';
    copyNotice = '';
    batchProgress = null;
    batchResult = null;
    resolvedTrack = null;
    playerSource = null;
    playerWebview = null;
    commentSource = null;
    exploreError = '';
    chapterError = '';
    openedChapter = null;
  }

  function setReaderPage(page: ReaderPage, scroll = 0) {
    if (readerPage === 'chapter' && page !== 'chapter') {
      parkPlayer();
      flushReadingScroll();
      shortFeed = undefined;
      shortFetching = undefined;
      chapterToc?.close();
      chapterError = '';
      commentSource = null;
      prefetchEpoch += 1;
      prefetchDelay.abort();
      prefetchQueue = [];
      prefetched.clear();
    }
    readerPage = page;
    void tick().then(() => {
      window.scrollTo({ top: scroll, behavior: 'instant' });
      readerPageHeading?.focus({ preventScroll: true });
    });
  }

  function showReaderPage(page: ReaderPage, restore?: () => void) {
    if (readerPage !== page) {
      readerBackStack.push({ page: readerPage, browse: browseId, scroll: window.scrollY, restore });
    }
    setReaderPage(page);
  }

  function goBack() {
    if (readerPage === 'extension' && currentBrowse?.browser?.goBack()) return;
    const prior = readerBackStack.pop();
    if (!prior) return;
    if (readerPage === 'extension') browseFrames = browseFrames.filter(frame => frame.id !== browseId);
    browseId = prior.browse;
    prior.restore?.();
    if (prior.page === 'extension' && currentBrowse) exploreTarget = currentBrowse.extension;
    setReaderPage(prior.page, prior.scroll);
    if (prior.page === 'sources' && fromLibrary) {
      fromLibrary = false;
      onBackToLibrary();
    }
  }

  function browseSource(extension: InstalledExtension, list: VBookListSource | null, bookScope?: string) {
    browseId = ++nextBrowseId;
    browseFrames = [...browseFrames, { id: browseId, extension, list, bookScope }];
  }

  function openSourcePage(ext: InstalledExtension) {
    markSourceViewed(ext);
    showReaderPage('extension');
    selectSource(ext);
    browseSource(ext, null);
  }

  function openRelated(source: VBookListSource) {
    if (!exploreTarget || exploreBusy || batchBusy) return;
    const saved = {
      extension: exploreTarget, address: bookAddress, detail: exploreDetail, toc: exploreToc,
      offlineBook, offlineView, descriptionExpanded, firstTitle, lastTitle, tocReady, savedBookUrl,
    };
    showReaderPage('extension', () => {
      selectSource(saved.extension);
      bookAddress = saved.address;
      exploreDetail = saved.detail;
      exploreToc = saved.toc;
      offlineBook = saved.offlineBook;
      offlineView = saved.offlineView;
      descriptionExpanded = saved.descriptionExpanded;
      firstTitle = saved.firstTitle;
      lastTitle = saved.lastTitle;
      tocReady = saved.tocReady;
      savedBookUrl = saved.savedBookUrl;
    });
    browseSource(exploreTarget, source, JSON.stringify([exploreTarget.id, currentBookUrl()]));
  }

  async function loadExploreBookByUrl(bookUrl: string, readStandalone = true, restore?: () => void) {
    if (!exploreTarget || exploreBusy || batchBusy) return;
    if (isPress(exploreTarget.ext_type)) {
      openPress(exploreTarget, bookUrl);
      return;
    }
    if (bookAddress !== bookUrl) shuffledEpisodes.clear();
    bookAddress = bookUrl;
    bookTocSearch = '';
    bookTocReversed = false;
    bookLoadError = false;
    tocLoadError = false;
    offlineView = false;
    descriptionExpanded = false;
    detailPending = !!exploreTarget.scripts.detail;
    tocPending = !!exploreTarget.scripts.toc;
    tocReady = false;
    showReaderPage('book', restore);
    exploreBusy = true;
    exploreError = '';
    exploreDetail = null;
    exploreToc = [];
    exploreChap = null;
    exploreChapTitle = '';
    copyNotice = '';
    batchResult = null;
    resolvedTrack = null;
    playerSource = null;
    playerWebview = null;
    commentSource = null;
    try {
      if (exploreTarget.scripts.detail) {
        try {
          exploreDetail = await vbookDetail(exploreTarget.id, bookUrl);
          if (!exploreTarget.scripts.toc) recordOnline();
        } catch (cause) {
          bookLoadError = true;
          if (!exploreTarget.scripts.toc) throw cause;
          exploreError = String(cause);
        } finally {
          detailPending = false;
        }
      }
      if (exploreTarget.scripts.toc) {
        exploreToc = await vbookToc(exploreTarget.id, exploreDetail?.url || bookUrl);
        tocReady = true;
        if (exploreDetail || exploreToc.length) recordOnline();
      } else if (readStandalone && exploreTarget.scripts.chap && !exploreTarget.scripts.detail) {
        exploreBusy = false;
        setReaderPage('chapter');
        await openExploreChap({ name: '', url: bookUrl, host: '', pay: false, item_type: 'chapter', index: 0 });
      }
      firstTitle = 1;
      lastTitle = titleRows.length;
      offlineBook = await vbookOfflineBook(exploreTarget.id, exploreDetail?.url || bookUrl).catch(() => null);
    } catch (cause) {
      if (exploreDetail) recordOnline();
      tocLoadError = Boolean(exploreTarget?.scripts.toc);
      exploreError = String(cause);
      const local = await vbookOfflineBook(exploreTarget.id, exploreDetail?.url || bookUrl).catch(() => null);
      if (local) {
        loadOffline(local);
        bookLoadError = false;
        tocLoadError = false;
        exploreError = '';
      }
    } finally {
      detailPending = false;
      tocPending = false;
      exploreBusy = false;
    }
  }

  async function extendShortFeed() {
    if (shortFetching) return shortFetching;
    const feed = shortFeed;
    if (!feed || feed.exhausted) return;
    const request = (async () => {
      try {
        const extra = await feed.more();
        if (shortFeed !== feed) return;
        const seen = new Set(feed.items.map(item => item.url));
        const appended = extra.filter(item => !seen.has(item.url) && !!seen.add(item.url));
        if (appended.length) feed.items = [...feed.items, ...appended];
        else feed.exhausted = true;
      } catch (cause) {
        if (shortFeed === feed) toast('error', String(cause));
      }
    })();
    shortFetching = request;
    try { await request; } finally { if (shortFetching === request) shortFetching = undefined; }
  }

  async function showShort(index: number) {
    const ext = exploreTarget;
    const feed = shortFeed;
    if (!ext || !feed || exploreBusy || batchBusy || shelfBusy || index < 0) return;
    if (index >= feed.items.length) await extendShortFeed();
    if (shortFeed !== feed || !feed.items[index] || exploreBusy || shelfBusy) return;
    const item = feed.items[index];
    feed.current = index;
    flushReadingScroll();
    const identity = $vbookReading?.saved.find(book => book.extension === ext.id && book.url === item.url);
    savedBookUrl = identity?.url ?? '';
    bookAddress = item.url;
    exploreDetail = identity ? shelfDetail(identity) : null;
    exploreToc = [];
    exploreChap = null;
    exploreChapTitle = item.title;
    chapterUrl = item.url;
    chapterError = '';
    exploreBusy = true;
    showReaderPage('chapter');
    try {
      const toc = ext.scripts.toc ? await vbookToc(ext.id, item.url) : [];
      if (shortFeed !== feed) return;
      exploreToc = toc;
      const first = toc.find(chapter => chapter.url && chapter.item_type !== 'section');
      if (ext.scripts.toc && !first) throw Error('Nguồn chưa có video có thể phát.');
      exploreBusy = false;
      await openExploreChap(first ? { ...first, name: item.title || first.name } : {
        name: item.title, url: item.url, host: '', pay: false, item_type: 'chapter', index: 0,
      }, 'video', false, 0, true);
    } catch (cause) {
      if (shortFeed === feed) chapterError = String(cause);
    } finally {
      exploreBusy = false;
    }
    if (shortFeed === feed && feed.current + 4 >= feed.items.length) void extendShortFeed();
  }

  function openShort(list: ShortList) {
    if (exploreBusy || batchBusy) return;
    const current = list.items.findIndex(item => item.url === list.selected);
    if (current < 0) return;
    shortFeed = { ...list, current, exhausted: false };
    void showShort(current);
  }

  function stepShort(direction: number) {
    if (shortFeed) void showShort(shortFeed.current + direction);
    else if (shortMode && !exploreBusy) playEpisode(readable[chapterPosition + direction], true);
  }

  async function openShortDetails() {
    const address = currentBookUrl();
    if (!exploreTarget || !address || exploreBusy) return;
    await loadExploreBookByUrl(address, false, chapterReturn());
  }

  async function saveShort() {
    if (shelfBusy || !exploreTarget || !currentBookUrl() || savedOnline || exploreBusy) return;
    const url = currentBookUrl();
    shelfBusy = true;
    try {
      if (!exploreDetail && exploreTarget.scripts.detail) exploreDetail = await vbookDetail(exploreTarget.id, url);
      const entry = onlineEntry(chapterUrl, chapterTitle, 'video');
      if (entry && await addOnlineBook(entry, currentBookManifest())) toast('success', 'Đã thêm video vào thư viện.');
    } catch (cause) {
      toast('error', String(cause));
    } finally {
      shelfBusy = false;
    }
  }

  function swipeShort(event: TouchEvent) {
    if (!shortMode) return;
    if (event.type === 'touchstart') {
      const touch = event.touches[0];
      shortTouch = touch && !(event.target as Element)?.closest('button,select,input,dialog')
        ? { x: touch.clientX, y: touch.clientY } : undefined;
    } else if (event.type === 'touchend' && shortTouch) {
      const touch = event.changedTouches[0];
      if (touch) {
        const dy = shortTouch.y - touch.clientY;
        if (Math.abs(dy) > 55 && Math.abs(dy) > Math.abs(shortTouch.x - touch.clientX)) stepShort(Math.sign(dy));
      }
      shortTouch = undefined;
    }
  }

  function wheelShort(event: WheelEvent) {
    if (!shortMode || Math.abs(event.deltaY) < Math.abs(event.deltaX)
      || (event.target as Element)?.closest('dialog,select,input') || Math.abs(event.deltaY) < 4) return;
    if (performance.now() - shortWheel < 570) return;
    shortWheel = performance.now();
    stepShort(Math.sign(event.deltaY));
  }

  function openPress(extension: InstalledExtension, url: string, name = '', cover = '') {
    pressVisit = {
      extension: extension.id, source: extension.name, url, chapterUrl: '', chapter: '',
      title: pressTitle(name) || extension.name, cover, contentType: extension.ext_type, sourceLanguage: sourceLocale(extension.locale),
    };
    savePressVisit(pressVisit, extension);
    showReaderPage('press');
  }

  function savePressVisit(visit: OnlineVisit, extension: InstalledExtension) {
    const keep = extension.config_schema.ignore !== true &&
      extension.user_config.ignore !== true && extension.user_config.ignore !== 'true';
    if (keep) void rememberReading(visit, true).catch(cause => toast('error', String(cause)));
  }

  async function openExploreItem(url: string, itemType?: string, item?: VBookSearchItem) {
    if (!exploreTarget || exploreBusy || batchBusy) return;
    if (isPress(exploreTarget.ext_type)) {
      openPress(exploreTarget, url, item?.name, item?.cover);
      return;
    }
    if (itemType === 'short') {
      openShort({ items: [{ url, title: '' }], selected: url, more: async () => [] });
      return;
    }
    if (itemType === 'stream') {
      bookAddress = url;
      exploreDetail = null;
      exploreToc = [];
      await openExploreChap({ name: '', url, host: '', pay: false, item_type: 'chapter', index: 0 }, 'video');
      return;
    }
    await loadExploreBookByUrl(url);
    if (exploreDetail?.format === 'short') playEpisode(readable[0], true);
  }

  function paragraphComments(html: string): VBookListSource[] {
    const fragment = document.createElement('template');
    fragment.innerHTML = html;
    return [...fragment.content.querySelectorAll('comment')].flatMap((tag, index) => {
      const script = tag.getAttribute('script');
      const count = Number(tag.getAttribute('count'));
      if (!script || !Number.isInteger(count) || count <= 0) return [];
      return [{ title: `Đoạn ${index + 1} · ${count} bình luận`, script, input: tag.getAttribute('input') || '' }];
    });
  }

  async function openComments(source: VBookListSource) {
    commentSource = source;
    await tick();
    document.querySelector('.vbook-reader-page .comments-pane')?.scrollIntoView({ block: 'start' });
  }

  async function revealChapter() {
    await tick();
    readingBody?.focus({ preventScroll: true });
  }

  async function openExploreByUrl(event: SubmitEvent) {
    event.preventDefault();
    urlMatches = [];
    let url: URL;
    try {
      url = new URL(exploreDirectUrl.trim());
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error();
    } catch {
      toast('error', 'Hãy dán một liên kết bắt đầu bằng http hoặc https.');
      return;
    }
    const matches = extensionsForUrl(url, snapshot?.installed ?? []);
    if (matches.length === 1) await openMatchedUrl(matches[0], url.href);
    else if (matches.length) urlMatches = matches;
    else toast('error', 'Chưa có nguồn đã cài hỗ trợ địa chỉ này.');
  }

  export async function openMatchedUrl(ext: InstalledExtension, url: string) {
    if (urlDialog?.open) urlDialog.close();
    markSourceViewed(ext);
    selectSource(ext);
    await loadExploreBookByUrl(url);
  }

  function onlineEntry(chapterUrl = '', chapter = '', contentType?: string): OnlineVisit | null {
    if (!exploreTarget || !bookAddress) return null;
    return {
      extension: exploreTarget.id, source: exploreTarget.name,
      url: savedBookUrl || exploreDetail?.url || bookAddress, chapterUrl,
      contentType: contentType || exploreDetail?.detail_type || exploreTarget.ext_type,
      sourceLanguage: sourceLocale(exploreTarget.locale),
      title: activeBookTitle || chapter || exploreTarget.name, chapter, cover: exploreDetail?.cover || '',
      profile: { author: exploreDetail?.author || '', description: exploreDetail?.description || '', categories: [], shortcut: false },
    };
  }

  function recordOnline(url = '', chapter = '', contentType?: string) {
    if (exploreTarget) markSourceViewed(exploreTarget);
    const entry = onlineEntry(url, chapter, contentType);
    if (!entry || !exploreTarget) return;
    const keepHistory = exploreTarget.config_schema.ignore !== true &&
      exploreTarget.user_config.ignore !== true && exploreTarget.user_config.ignore !== 'true';
    void rememberReading(entry, keepHistory, url ? undefined : currentBookManifest()).catch(cause => toast('error', String(cause)));
  }

  function currentBookManifest(): OnlineBookManifest | undefined {
    if (offlineView) return undefined;
    if (!exploreDetail && !tocReady) return undefined;
    return { detail: exploreDetail, toc: tocReady ? exploreToc : null };
  }

  async function addOnlineBook(entry: OnlineVisit, manifest?: OnlineBookManifest): Promise<OnlineVisit | null> {
    const saved = $vbookReading?.saved.find(item => item.extension === entry.extension && item.url === entry.url);
    if (saved) return saved;
    const local = await libraryOverview();
    const names = [...new Set([...local, ...($vbookReading?.saved ?? [])]
      .flatMap(book => book.profile?.categories ?? []))].sort((a, b) => a.localeCompare(b, 'vi'));
    const categories = await categoryDialog.choose(entry.title, names);
    if (!categories) return null;
    const added = { ...entry, profile: { author: '', description: '', shortcut: false, ...entry.profile, categories } };
    await saveVBookReading(added, manifest);
    toast('success', 'Đã thêm truyện vào thư viện.');
    return added;
  }

  function addHistoryBook(entry: OnlineVisit) {
    void addOnlineBook(entry).catch(cause => toast('error', String(cause)));
  }

  async function changeOnlineShelf(remove = false) {
    const entry = readerPage === 'chapter' ? onlineEntry(chapterUrl, exploreChapTitle) : onlineEntry();
    if (!entry || shelfBusy || exploreBusy) return;
    shelfBusy = true;
    try {
      if (remove) {
        await removeVBookReading(entry, true);
        offlineBook = null;
        toast('success', 'Đã gỡ truyện khỏi thư viện.');
      } else {
        await addOnlineBook(entry, currentBookManifest());
      }
    } catch (cause) {
      toast('error', String(cause));
    } finally {
      shelfBusy = false;
    }
  }

  function openHistory() {
    showReaderPage('history');
    void refreshVBookReading().catch(cause => toast('error', String(cause)));
  }

  function loadOffline(local: VBookOfflineBook) {
    offlineBook = local;
    offlineView = true;
    tocReady = false;
    bookAddress = local.book.url;
    const profile = local.book.profile;
    exploreDetail = {
      name: local.book.title, cover: local.book.cover, author: profile?.author || '',
      description: profile?.description || '', url: local.book.url, detail_type: local.book.contentType,
      host: '', detail_html: '', detail_text: '', format: '', ongoing: null,
      genres: [], genre_sources: [], suggestions: [], reviews: [], comments: [],
    };
    exploreToc = local.chapters.map(chapter => ({
      name: chapter.title, index: chapter.index, url: chapter.url,
      host: '', pay: false, item_type: 'chapter',
    }));
    firstTitle = 1;
    lastTitle = titleRows.length;
    showReaderPage('book');
  }

  function openDownload(action: ShelfTransfer = 'download', chapter?: VBookTocItem, volume?: VBookTocItem) {
    if (action === 'export') {
      void openExport();
      return;
    }
    downloadAnchor = chapter?.index;
    downloadVolume = volume?.index;
    downloadFromCurrent = !chapter && !volume && hasCurrentDownloadChapter;
    downloadPreset = volume ? 'all' : chapter ? 'one' : '10';
    downloadFirst = firstTitle ?? 1;
    downloadLast = lastTitle ?? titleRows.length;
    downloadDialog.showModal();
  }

  function downloadFromToc(chapter?: VBookTocItem, volume?: VBookTocItem) {
    if (chapterToc?.open) chapterToc.close();
    openDownload('download', chapter, volume);
  }

  async function submitDownload(event: SubmitEvent) {
    event.preventDefault();
    const items = pickedDownloads;
    if (!items.length) return;
    downloadDialog.close();
    await downloadRange(items);
  }

  export async function resumeOnline(visit: OnlineVisit, action?: ShelfAction, fromShelf = false) {
    await initialSnapshot;
    const ext = snapshot?.installed.find(item => item.id === visit.extension);
    if (!ext) {
      toast('warning', 'Nguồn của truyện này chưa được cài.');
      return;
    }
    if (exploreBusy || batchBusy) return;
    if (fromShelf) {
      readerBackStack.length = 0;
      browseFrames = [];
      browseId = null;
      setReaderPage('sources');
      fromLibrary = true;
    }
    if (isPress(ext.ext_type)) {
      selectSource(ext);
      openPress(ext, visit.url, visit.title, visit.cover);
      return;
    }
    const [manifest, local] = await Promise.all([
      readSavedManifest(visit).catch(() => null),
      vbookOfflineBook(ext.id, visit.url).catch(() => null),
    ]);
    if (exploreBusy || batchBusy) return;
    selectSource(ext);
    savedBookUrl = visit.url;
    if (manifest && (manifest.toc !== null || !ext.scripts.toc)) {
      bookAddress = visit.url;
      offlineBook = local;
      exploreDetail = manifest.detail ?? shelfDetail(visit);
      exploreToc = manifest.toc ?? [];
      tocReady = manifest.toc !== null;
      firstTitle = 1;
      lastTitle = titleRows.length;
      showReaderPage('book');
    } else {
      await loadExploreBookByUrl(visit.url, action !== 'detail');
      if (!exploreDetail && readerPage === 'book') exploreDetail = shelfDetail(visit);
      const loaded = currentBookManifest();
      if (loaded && tocReady) {
        void refreshSavedManifest(visit, loaded).catch(cause => toast('error', String(cause)));
      }
    }
    if (exploreDetail && visit.profile) {
      exploreDetail = { ...exploreDetail, name: visit.title, author: visit.profile.author,
        description: visit.profile.description, detail_text: '' };
    }
    if (action === 'detail') return;
    if (action) {
      if (canDownload && titleRows.length) openDownload(action);
      else toast('info', 'Tải và xuất hỗ trợ truyện chữ và truyện tranh có mục lục.');
      return;
    }
    if (chapterUrl === visit.chapterUrl && readerPage === 'chapter') return;
    const entry = visit.chapterUrl
      ? exploreToc.find(item => item.url === visit.chapterUrl) ?? {
          name: visit.chapter, url: visit.chapterUrl, host: '', pay: false, item_type: 'chapter', index: -1,
        }
      : fromShelf ? readable[0] : undefined;
    if (entry) await openExploreChap(entry, visit.contentType, false, visit.scrollPermille, exploreDetail?.format === 'short', true);
  }

  function shelfDetail(visit: OnlineVisit): VBookDetail {
    return {
      name: visit.title, cover: visit.cover, author: visit.profile?.author || '',
      description: visit.profile?.description || '', url: visit.url, detail_type: visit.contentType,
      host: '', detail_html: '', detail_text: '', format: '', ongoing: null,
      genres: [], genre_sources: [], suggestions: [], reviews: [], comments: [],
    };
  }

  async function refreshBookToc() {
    if (!exploreTarget || exploreBusy || batchBusy) return;
    const entry = onlineEntry();
    exploreBusy = true;
    tocLoadError = false;
    try {
      const toc = await vbookToc(exploreTarget.id, exploreDetail?.url || bookAddress);
      exploreToc = toc;
      tocReady = true;
      offlineView = false;
      firstTitle = 1;
      lastTitle = titleRows.length;
      if (entry) await refreshSavedManifest(entry, { detail: null, toc });
      toast('success', 'Đã cập nhật mục lục.');
    } catch (cause) {
      tocLoadError = true;
      toast('error', String(cause));
    } finally {
      exploreBusy = false;
    }
  }

  function chapterReturn() {
    const chapter = currentChapterRow();
    const feed = shortFeed;
    const media = readingBody?.querySelector<HTMLMediaElement>('video, .audio-stage audio');
    const ratio = media && Number.isFinite(media.duration) && media.duration > 0
      ? Math.round(1000 * media.currentTime / media.duration)
      : readingBody ? readingPercent(readingBody) * 10 : 0;
    const autoplay = !!media && !media.paused;
    return () => {
      shortFeed = feed;
      void tick().then(() => {
        if (readerPage === 'chapter') void openExploreChap(chapter, undefined, false, ratio, autoplay);
      });
    };
  }

  async function showChapterBook() {
    chapterToc.close();
    await fullscreen.set(false);
    if (!fullscreen.enabled) showReaderPage('book', chapterReturn());
  }

  function openChapterToc() {
    tocSearch = '';
    const selected = chapterChoices.findIndex(({ chapter }) => chapter.index === openedChapter);
    tocPage = Math.max(0, Math.floor(selected / tocPageSize));
    chapterTocOpen = true;
    chapterToc.showModal();
    void tick().then(() => chapterToc.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }));
  }

  function flushReadingScroll() {
    clearTimeout(readingScrollTimer);
    const position = pendingScroll;
    pendingScroll = undefined;
    if (position) {
      touchChapter(historyKey(position.entry), position.entry.chapterUrl);
      void saveReadingScroll(position.entry, position.scroll).catch(cause => toast('error', String(cause)));
    }
  }

  function trackReadingScroll(event: Event) {
    const body = event.currentTarget as HTMLElement;
    paging.measure();
    readProgress = readingPercent(body);
    if (readerPage !== 'chapter' || restoringScroll || !chapterUrl || chapterIssue || !exploreChap) return;
    const length = body.scrollHeight - body.clientHeight;
    const entry = onlineEntry(chapterUrl, exploreChapTitle);
    if (length <= 0 || !entry) return;
    pendingScroll = { entry, scroll: Math.round(Math.max(0, Math.min(1, body.scrollTop / length)) * 1000) };
    clearTimeout(readingScrollTimer);
    readingScrollTimer = setTimeout(flushReadingScroll, 650);
  }

  function useChapterTitles(event: SubmitEvent) {
    event.preventDefault();
    if (!canUseTitles || firstTitle === undefined || lastTitle === undefined) return;
    const titles = titleRows.slice(firstTitle - 1, lastTitle).map((item) => item.title);
    onUseTitles?.(titles);
  }

  function sendTitlesToTextOps() {
    if (!canUseTitles || firstTitle === undefined || lastTitle === undefined) return;
    const titles = titleRows.slice(firstTitle - 1, lastTitle).map((item) => item.title);
    onSendTitlesToTextOps?.(titles);
  }

  async function copyChapterTitles() {
    if (!canUseTitles || firstTitle === undefined || lastTitle === undefined) return;
    const titles = titleRows.slice(firstTitle - 1, lastTitle).map((item) => item.title);
    if (!titles.length) return;
    copyNotice = '';
    exploreError = '';
    try {
      await navigator.clipboard.writeText(titles.join('\n'));
      copyNotice = `Đã sao chép ${titles.length} tiêu đề vào clipboard.`;
    } catch (cause) {
      exploreError = `Không sao chép được vào clipboard: ${String(cause)}`;
    }
  }

  async function downloadRange(items: VBookDownloadItem[]) {
    if (!exploreTarget || batchBusy || exploreBusy || !canDownload) return;
    const entry = onlineEntry();
    if (!items.length || !entry) return;
    try {
      const saved = await addOnlineBook(entry, currentBookManifest());
      if (!saved) return;
      const id = await vbookQueueAdd(saved, items, $readerBehavior, $readerBehavior.parallelBooks);
      queuedBooks.set(id, saved);
      toast('success', 'Đã thêm truyện vào hàng đợi tải.');
    } catch (cause) {
      toast('error', String(cause));
    }
  }

  async function openExport() {
    const target = exploreTarget;
    if (!target || batchBusy || exploreBusy || !canDownload) return;
    const detail = exploreDetail;
    const url = currentBookUrl();
    const rawCover = detail?.cover?.trim() || '';
    const cover = rawCover.startsWith('//') ? 'https:' + rawCover : rawCover;
    const contentType = detail?.detail_type || target.ext_type || 'novel';
    const comic = contentType === 'comic';
    const chapters = titleRows.map(({ index, title, url }) => ({
      index, title, url, available: Boolean(url) && (!comic || downloadedUrls.has(url)),
    }));
    if (!chapters.length) return;
    const byIndex = new Map(chapters.map(item => [item.index, item]));
    const sections = Object.fromEntries(volumes.flatMap(({ section, chapters }) =>
      section ? chapters.map(item => [item.index, section.name]) : []));
    const title = detail?.name || target.name;
    const select = (indices: number[]) => indices.flatMap(index => {
      const item = byIndex.get(index);
      return item ? [{ index, url: item.url, title: item.title }] : [];
    });
    await exportDialog.open({
      title, author: detail?.author || '', description: detail?.description || '',
      language: readerSourceLanguage || 'und',
      cover: /^https?:\/\//i.test(cover) ? { type: 'source', url: cover }
        : cover.startsWith('data:image/') ? { type: 'custom', data: cover } : { type: 'none' },
      coverPreview: cover, coverReferer: url, extensionId: target.id,
      comic, chapters, current: currentDownloadChapter,
      source: (indices, reuseReadCache) => ({
        type: 'online', extension: target.id, bookUrl: url, contentType,
        items: select(indices), sections, preferences: { ...$readerBehavior, reuseReadCache },
      }),
      legacy: comic ? async (format, indices, reuseReadCache, onProgress) => {
        batchBusy = true;
        batchResult = null;
        try {
          const result = await vbookExportChapters(target.id, title, contentType, select(indices), format, url,
            { ...$readerBehavior, reuseReadCache },
            progress => onProgress({ phase: 'chapters', completed: progress.completed, total: progress.total, reused: progress.reused, title: progress.current_title }));
          if (!result) return null;
          batchResult = result;
          if (result.failed || result.cancelled) toast('warning', `Đã lưu ${result.succeeded}/${result.total} chương.`);
          return { path: result.output_path, chapters: result.succeeded };
        } finally { batchBusy = false; }
      } : undefined,
    });
  }

  async function cancelBatchDownload() {
    try {
      await vbookCancelDownload();
    } catch (cause) {
      exploreError = String(cause);
    }
  }

  async function showQuickTranslation(chapter: VBookChapterContent, refresh = false) {
    if (chapter.kind !== 'novel' || quickPending || !isChineseBook(readerSourceLanguage, chapter.text)) return;
    const revision = $quickDictionaryChanges;
    if (!refresh && quickText !== null && quickRevision === revision) {
      quickVisible = true;
      return;
    }
    const url = chapterUrl;
    quickPending = true;
    try {
      const translated = await quickTranslateText(chapter.text, quickBookKey());
      if (chapterUrl === url && exploreChap === chapter && revision === $quickDictionaryChanges) {
        quickText = translated;
        quickRevision = revision;
        quickVisible = true;
      }
    } catch (cause) {
      if (chapterUrl === url && exploreChap === chapter) toast('error', String(cause));
    } finally {
      if (chapterUrl === url && exploreChap === chapter) {
        quickPending = false;
        finishReaderTranslation();
      }
    }
  }

  function quickBookKey() {
    return exploreTarget ? JSON.stringify([exploreTarget.id, currentBookUrl()]) : '';
  }

  function captureChapterSelection() {
    clearTimeout(selectionTimer);
    if (!active || readerPage !== 'chapter' || document.querySelector('dialog[open]')) return;
    selectionTimer = setTimeout(() => { onlineSelection = readerSelection(onlineParagraphs); }, 70);
  }

  function dismissSelection() {
    window.getSelection()?.removeAllRanges();
    onlineSelection = null;
  }

  let textTools: ReturnType<typeof ReaderTextTools>;

  function listeningAnchor(book: string, url: string) {
    return JSON.stringify([book, url]);
  }

  function listenToBook(offset?: number) {
    const extension = exploreTarget;
    if (!extension || exploreChap?.kind !== 'novel' || !chapterDisplay.trim()) return;
    const bookUrl = currentBookUrl();
    const book = quickBookKey();
    const title = displayed(exploreDetail?.name || extension.name);
    const language = exploreDetail?.language ?? '';
    const hint = exploreDetail?.detail_type || extension.ext_type;
    const applyQT = quickVisible;
    const option = selectedTranslation;
    const preferences = { ...$readerBehavior };
    const chapters = [...readable];
    const index = Math.max(0, chapterPosition);
    let lastRequest = performance.now();
    listeningRequest.set({
      title, cover: exploreDetail?.cover, bookKey: book, index, total: chapters.length || 1,
      startAt: offset === undefined ? undefined : paragraphStart(chapterDisplay, offset),
      current: { title: displayed(chapterTitle), text: chapterDisplay, anchor: listeningAnchor(book, chapterUrl) },
      load: async next => {
        const item = chapters[next];
        const pause = await vbookReadDelay(extension.id, preferences);
        const wait = pause - (performance.now() - lastRequest);
        if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
        lastRequest = performance.now();
        const edit = await readVBookChapterEdit(extension.id, bookUrl, item.url).catch(() => null);
        const raw = edit ?? await vbookChap(extension.id, item.url, hint, item.name, false, title, bookUrl);
        if (!('text' in raw)) throw new Error('Chương này không có văn bản để đọc.');
        const text = await cleanReaderText(book, raw.text);
        if (option) {
          const result = await translateReaderValues([text], option, 'chapterContent', language, preferences.trustSourceLanguage, () => true, book);
          return { title: raw.title || item.name, anchor: listeningAnchor(book, item.url), text: result.get(text) ?? text };
        }
        return { title: raw.title || item.name, anchor: listeningAnchor(book, item.url), text: applyQT ? await quickTranslateText(text, book) : text };
      },
    });
  }

  function openReaderTextTools(tool: 'search' | 'replace' | 'junk', useSelection = false) {
    if (exploreChap?.kind !== 'novel') return;
    const snapshot = useSelection ? readerSelection(onlineParagraphs) ?? onlineSelection : null;
    const book = quickBookKey();
    const raw = chapterOriginal;
    const shown = chapterDisplay;
    const url = chapterUrl;
    const output = externalTranslation && tool === 'replace';
    void textTools.open({
      book, title: chapterTitle, raw: output ? shown : unfilteredChapter, tool,
      guess: async () => output ? snapshot?.text ?? '' : cleanupSelection(snapshot, raw, shown, book, nameEngine === 'qt'),
      changed: async () => {
        if (chapterUrl !== url || exploreChap?.kind !== 'novel') return;
        dismissSelection();
        const ratio = readingBody ? readingPercent(readingBody) : 0;
        if (output) {
          translationEditRatio = ratio;
          externalReplacementsChanged.update(value => value + 1);
          return;
        }
        const current = exploreChap;
        const text = await cleanReaderText(book, unfilteredChapter);
        const quick = quickVisible ? await quickTranslateText(text, book) : null;
        if (chapterUrl !== url || exploreChap !== current) return;
        const previous = translatedText.get(chapterOriginal);
        if (previous !== undefined && text !== chapterOriginal) {
          translatedText = new Map(translatedText).set(text, previous);
        }
        quickText = quick;
        exploreChap = { ...current, text };
        await tick();
        restoreSelectionScroll(ratio);
      },
    });
  }

  function openQuickTerm(engine: 'qt' | 'dichngay' = 'qt') {
    const chapter = exploreChap;
    if (chapter?.kind !== 'novel') return;
    const snap = readerSelection(onlineParagraphs) ?? onlineSelection;
    quickTermEditor.open(quickBookKey(), snap, () => {
      dismissSelection();
      if (chapter !== exploreChap) return;
      const ratio = readingBody ? readingPercent(readingBody) : 0;
      if (translatedText.has(chapterOriginal)) translationEditRatio = ratio;
      if (quickVisible && engine === 'qt') {
        void showQuickTranslation(chapter, true).then(async () => {
          await tick();
          if (chapter === exploreChap) restoreSelectionScroll(ratio);
        });
      } else quickText = null;
    }, chapterOriginal, chapterDisplay, engine);
  }

  function restoreSelectionScroll(ratio: number) {
    if (!readingBody) return;
    readingBody.scrollTop = ratio * (readingBody.scrollHeight - readingBody.clientHeight) / 100;
  }

  function chapterCacheKey(url: string, hint: string) {
    return JSON.stringify([exploreTarget?.id, savedBookUrl || exploreDetail?.url || bookAddress, hint, url]);
  }

  async function fetchQueuedChapters() {
    if (prefetchRunning) return;
    prefetchRunning = true;
    try {
      let next = prefetchQueue.shift();
      while (next) {
        await next();
        next = prefetchQueue.shift();
      }
    } finally {
      prefetchRunning = false;
    }
  }

  function queueNeighborChapters(entry: VBookTocItem, hint: string) {
    const ext = exploreTarget;
    const count = $readerBehavior.neighbors;
    if (!ext || !count || offlineView || !['novel', 'chinese_novel'].includes(hint) || ext.id === 'studio-fanqie-bridge' ||
      [true, 'true'].includes(ext.user_config.ignore as boolean | string) || ext.config_schema.ignore === true) return;

    const position = readable.findIndex(item => item.url === entry.url);
    if (position < 0) return;
    const neighbors = [];
    for (let distance = 1; distance <= count; distance += 1) {
      neighbors.push(readable[position + distance], readable[position - distance]);
    }
    const title = exploreDetail?.name;
    const url = savedBookUrl || exploreDetail?.url || bookAddress;
    const epoch = ++prefetchEpoch;
    prefetchDelay.abort();
    prefetchDelay = new AbortController();
    const signal = prefetchDelay.signal;
    prefetchQueue = [];
    prefetched.delete(chapterCacheKey(entry.url, hint));
    const keys = new Set(neighbors.filter(Boolean).map(item => chapterCacheKey(item.url, hint)));
    for (const key of prefetched.keys()) {
      if (!keys.has(key)) prefetched.delete(key);
    }
    for (const neighbor of neighbors) {
      if (!neighbor || !neighbor.url) continue;
      const key = chapterCacheKey(neighbor.url, hint);
      prefetchQueue.push(async () => {
        if (signal.aborted || prefetched.has(key)) return;
        const wait = await vbookReadDelay(ext.id, $readerBehavior).catch(() => null);
        if (wait === null || signal.aborted) return;
        await new Promise<void>(resolve => {
          const finish = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', finish);
            resolve();
          };
          const timer = setTimeout(finish, wait);
          signal.addEventListener('abort', finish, { once: true });
        });
        if (epoch !== prefetchEpoch || prefetched.has(key) || batchBusy || exploreBusy) return;
        const request = vbookChap(ext.id, neighbor.url, hint, neighbor.name, false, title, url);
        prefetched.set(key, request);
        await request.catch(() => {
          if (prefetched.get(key) === request) prefetched.delete(key);
        });
      });
    }
    void fetchQueuedChapters();
  }

  function currentBookUrl() {
    return savedBookUrl || exploreDetail?.url || bookAddress || chapterUrl;
  }

  let recordedChapter = '';
  let tocVisits = $state.raw(new Map<string, Visit>());
  $effect(() => {
    $visitsChanged;
    if (!chapterTocOpen) return;
    const key = quickBookKey();
    let live = true;
    tocVisits = new Map();
    void chapterVisits(key).then(rows => { if (live) tocVisits = new Map(rows.map(v => [v.chapter, v])); }).catch(console.error);
    return () => { live = false; };
  });
  function chapterReady(raw?: string) {
    const book = quickBookKey();
    if (!book || !chapterUrl || chapterError || readerPage !== 'chapter') return;
    const key = JSON.stringify([book, chapterUrl]);
    if (recordedChapter === key) return;
    recordedChapter = key;
    const title = currentChapterRow().name || exploreChapTitle || (exploreChap?.kind === 'novel' ? exploreChap.title : '');
    recordOnline(chapterUrl, title);
    const saved = $vbookReading?.saved.some(item => item.extension === exploreTarget?.id && item.url === currentBookUrl());
    if (!saved && (exploreTarget?.config_schema.ignore === true || [true, 'true'].includes(exploreTarget?.user_config.ignore as boolean | string))) return;
    rememberChapter(book, chapterUrl, title, Math.max(0, chapterPosition), readable.length, raw);
  }
  function currentChapterRow(): VBookTocItem {
    return readable[chapterPosition] ?? {
      name: exploreChapTitle, url: chapterUrl, host: '', pay: false, item_type: 'chapter', index: openedChapter ?? 0,
    };
  }

  async function saveOnlineChapter(edit: ChapterEdit | null) {
    if (!exploreTarget || exploreChap?.kind !== 'novel' || !chapterUrl) return;
    const row = currentChapterRow();
    const scroll = readingBody ? readingPercent(readingBody) * 10 : 0;
    await writeVBookChapterEdit(exploreTarget.id, currentBookUrl(), chapterUrl, edit);
    await openExploreChap(row, 'novel', false, scroll);
    toast('success', edit ? 'Đã lưu chương.' : 'Đã khôi phục bản gốc.');
  }

  async function backFromChapter() {
    await fullscreen.set(false);
    if (!fullscreen.enabled) goBack();
  }

  function readerKeys(event: KeyboardEvent) {
    if (active && shortMode && !document.querySelector('dialog[open]')
      && !(event.target instanceof Element && event.target.closest('button,select,input'))
      && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) stepShort(event.key.endsWith('Down') ? 1 : -1);
      return;
    }
    if (active && readerPage === 'chapter' && (fullscreen.enabled || exploreChap?.kind === 'novel' || exploreChap?.kind === 'comic')) {
      if (!fullscreen.key(event)) paging.key(event);
    }
  }

  async function openExploreChap(entry: VBookTocItem, contentType?: string, refresh = false, scroll = 0, autoplay = false, resuming = false) {
    if (!exploreTarget || exploreBusy || batchBusy || !entry.url || entry.item_type === 'section') return;
    const previous = !refresh && frame?.key === frameKey(exploreTarget.id, currentBookUrl(), entry.url) && frame.props.source ? frame : undefined;
    if (previous) {
      useMediaEpisode(previous, entry);
      if (!pip && !returningPip) playback?.reopenVideo();
      audioReduced = false;
      if (resuming && readerPage === 'book') setReaderPage('chapter');
      else showReaderPage('chapter');
      return;
    }
    recordedChapter = '';
    parkPlayer();
    flushReadingScroll();
    restoringScroll = true;
    exploreBusy = true;
    chapterError = '';
    chapterEdited = false;
    paging.reset();
    readProgress = 0;
    if (!autoplay || exploreChap?.kind !== 'media_tracks') exploreChap = null;
    mediaAutoplay = autoplay;
    quickText = null;
    unfilteredChapter = '';
    translationEditRatio = null;
    onlineSelection = null;
    quickPending = false;
    quickVisible = false;
    prefetchQueue = [];
    prefetchDelay.abort();
    prefetchEpoch += 1;
    exploreChapTitle = entry.name || exploreToc.find(row=>row.url===entry.url)?.name || 'Chương ' + Math.max(1,entry.index+1);
    chapterUrl = entry.url;
    translationRestore = undefined;
    openedChapter = entry.index;
    resolvedTrack = null;
    playerInitialRatio = scroll;
    selectedTrack = null;
    playerSource = null;
    playerWebview = null;
    commentSource = null;
    if (resuming && readerPage === 'book') setReaderPage('chapter');
    else showReaderPage('chapter');
    try {
      const hint = contentType || exploreDetail?.detail_type || exploreTarget.ext_type;
      const bookUrl = currentBookUrl();
      const edit = !['comic', 'audio', 'video', 'stream', 'short'].includes(hint) && bookUrl
        ? await readVBookChapterEdit(exploreTarget.id, bookUrl, entry.url).catch(() => null) : null;
      if (edit) {
        chapterEdited = true;
        exploreChap = { ...edit, html: '', kind: 'novel' };
      } else {
        const load = () => vbookChap(exploreTarget!.id, entry.url, hint, entry.name, refresh, activeBookTitle, bookUrl);
        const prepared = refresh ? undefined : prefetched.get(chapterCacheKey(entry.url, hint));
        exploreChap = await (prepared ? prepared.catch(load) : load());
      }
      if (exploreChap.kind === 'media_tracks' && exploreChap.media_kind !== 'audio') {
        const known = [...($vbookReading?.saved ?? []), ...($vbookReading?.history ?? [])]
          .find(item=>item.extension === exploreTarget?.id && item.url === bookUrl);
        playerInitialRatio = $videoPrefs.resumeVideo && known
          ? await videoPosition(known,entry.url).catch(()=>null) ?? (known.chapterUrl === entry.url ? known.scrollPermille ?? scroll : 0) : 0;
      }
      if (exploreChap.kind === 'novel') {
        unfilteredChapter = exploreChap.text;
        exploreChap = { ...exploreChap, text: await cleanReaderText(quickBookKey(), unfilteredChapter) };
      }
      if (exploreChap.kind === 'novel' && unfilteredChapter.trim()) chapterReady(edit ? undefined : unfilteredChapter);
      if ($readerBehavior.quickTranslation) void showQuickTranslation(exploreChap);
      await revealChapter();
      if (readingBody) {
        readingBody.scrollTop = (readingBody.scrollHeight - readingBody.clientHeight) * scroll / 1000;
        readProgress = readingPercent(readingBody);
      }
      if (exploreChap.kind === 'novel' && scroll > 0 && (translatingReader || quickPending)) {
        translationRestore = { chapter: chapterUrl, ratio: scroll / 10 };
      }
      exploreBusy = false;
      if (exploreChap.kind === 'media_tracks') {
        const initial = exploreChap.tracks[0] ?? (exploreChap.media_kind === 'audio' ? {
          title: 'Nguồn mặc định', data: entry.url, quality: '', track_type: 'auto', subtitles: [], raw: null,
        } : null);
        if (initial) void tick().then(() => { if (chapterUrl === entry.url) void runResolveTrack(initial, autoplay); });
      } else {
        queueNeighborChapters(entry, hint);
      }
    } catch (cause) {
      chapterError = String(cause);
    } finally {
      requestAnimationFrame(() => { restoringScroll = false; });
      exploreBusy = false;
    }
  }

  function trackHost(track: unknown, fallback: string) {
    const host = track && typeof track === 'object' && 'host' in track ? track.host : null;
    return typeof host === 'string' ? mediaUrl(host, fallback) || fallback : fallback;
  }

  function trackAudios(raw: unknown) {
    if (!raw || typeof raw !== 'object') return [];
    if ('audios' in raw && Array.isArray(raw.audios) && raw.audios.length) return raw.audios;
    return 'audio' in raw && typeof raw.audio === 'string' && raw.audio.trim() ? [raw.audio] : [];
  }

  const mediaHeaders = $derived(subtitleHeaders(selectedTrack?.raw, resolvedTrack?.headers));
  const mediaAudios = $derived.by(() => {
    const raw = resolvedTrack?.audios?.length ? resolvedTrack.audios : trackAudios(resolvedTrack?.raw ?? selectedTrack?.raw);
    return declaredAudio(raw, trackHost(resolvedTrack?.raw ?? selectedTrack?.raw, playerSource?.url || chapterUrl), mediaHeaders);
  });

  async function resolvePlayerTrack(extension: InstalledExtension, track: VBookTrackEntry, chapter: string, book: string, kind: string) {
    const result = extension.scripts.track ? await vbookResolveTrack(extension.id, track.data) : null;
    const data = result?.data ?? track.data;
    const declaredType = result?.raw && typeof result.raw === 'object' && 'type' in result.raw ? result.track_type : '';
    const type = (declaredType || track.track_type || 'auto').toLowerCase();
    const mime = result?.mime_type || '';
    const base = mediaUrl(chapter) || mediaUrl(book) || mediaUrl(extension.source);
    const host = trackHost(result?.raw ?? track.raw, base);
    const headers = subtitleHeaders(track.raw, result?.headers);
    const page = type === 'webview' || type === 'auto' && /^\s*(?:<|\{|data:text\/html)/i.test(data) ? webviewPayload(data, host) : null;
    if (type === 'webview' || type === 'auto' && page?.html) {
      if (!page || (!page.url && !page.html)) throw Error('Nguồn chưa cung cấp địa chỉ phát trong WebView.');
      let source: Playable | null = null;
      if (type === 'webview' && page.url && !page.direct) {
        try {
          const stream = await vbookAutoMedia(page.url, headers['user-agent'], headers.referer || chapter);
          source = makePlayable(stream, page.url, { referer: page.url, ...headers }, mime === 'text/html' ? '' : mime);
        } catch { /* The source can still play inside its own WebView. */ }
      }
      return { result, page, source };
    }
    const choice = kind === 'audio'
      ? declaredAudio(result?.audios?.length ? result.audios : trackAudios(result?.raw ?? track.raw), host, headers)[0]?.src
      : undefined;
    const direct = choice ?? makePlayable(data, host, headers, mime, type);
    const obvious = direct && (choice || direct.playlist
      || /^data:(?:audio|video)\//i.test(direct.url)
      || mime.toLowerCase().startsWith('video/')
      || mime.toLowerCase().startsWith('audio/')
      || isHls(direct.url, mime, type)
      || /\.mpd(?:[?#]|$)/i.test(direct.url)
      || /\.(?:mp4|m4[av]|mp3|aac|ogg|opus|oga|ogv|wav|webm|weba|mov|flac|mkv|flv)(?:[?#]|$)/i.test(direct.url));
    const source = type === 'auto' && !obvious && direct
      ? makePlayable(await vbookAutoMedia(direct.url), direct.url, { referer: direct.url, ...headers }, mime)
      : direct;
    if (!source) throw Error('Nguồn chưa cung cấp luồng phát hợp lệ.');
    return { result, page: null, source };
  }

  async function runResolveTrack(track: VBookTrackEntry, autoplay = true) {
    if (!exploreTarget || exploreBusy) return;
    const extension = exploreTarget;
    const chapter = chapterUrl;
    const book = currentBookUrl();
    const kind = exploreChap?.kind === 'media_tracks' ? exploreChap.media_kind : '';
    exploreBusy = true;
    chapterError = '';
    resolvedTrack = null;
    playerSource = null;
    playerWebview = null;
    selectedTrack = track;
    mediaAutoplay = autoplay;
    try {
      const { result, page, source } = await resolvePlayerTrack(extension, track, chapter, book, kind);
      if (exploreTarget?.id !== extension.id || chapterUrl !== chapter) return;
      resolvedTrack = result;
      playerWebview = page;
      playerSource = source;
    } catch (cause) {
      if (exploreTarget?.id === extension.id && chapterUrl === chapter) chapterError = cause instanceof Error ? cause.message : String(cause);
    } finally {
      exploreBusy = false;
    }
  }

  type PlaybackProps = ComponentProps<typeof VBookPlayback>;
  type PlaybackFrame = {
    key: string;
    visit: OnlineVisit;
    extension: InstalledExtension;
    episodes: VBookTocItem[];
    resolved: VBookResolvedTrack | null;
    page: ReturnType<typeof webviewPayload> | null;
    props: PlaybackProps;
  };
  let playback = $state<ReturnType<typeof VBookPlayback>>();
  let frame = $state.raw<PlaybackFrame>();
  let mount = $state<HTMLDivElement>();
  let parking = $state<HTMLDivElement>();
  let mediaSlot = $state<HTMLDivElement>();
  let pip = $state(false);
  let returningPip = $state(false);
  let audioReduced = $state(false);
  let backgroundBusy = $state(false);
  const backgroundPlayed = new Set<string>();
  const frameKey = (extension: string, book: string, chapter: string) => JSON.stringify([extension, book, chapter]);
  const currentMediaKey = $derived(readerPage === 'chapter' && exploreChap?.kind === 'media_tracks' && exploreTarget
    ? frameKey(exploreTarget.id, currentBookUrl(), chapterUrl) : '');
  const attached = $derived(active && !audioReduced && !!frame && currentMediaKey === frame.key);
  function useMediaEpisode(selected: PlaybackFrame, entry: VBookTocItem) {
    exploreChap = { kind: 'media_tracks', media_kind: selected.props.kind, tracks: selected.props.servers };
    exploreChapTitle = entry.name || selected.visit.chapter;
    chapterUrl = entry.url;
    openedChapter = entry.index;
    selectedTrack = selected.props.selected;
    resolvedTrack = selected.resolved;
    playerSource = selected.props.source;
    playerWebview = selected.page;
    playerInitialRatio = selected.props.initialRatio ?? 0;
    mediaAutoplay = selected.props.autoplay;
  }

  const currentPlayer = $derived.by((): PlaybackFrame | undefined => {
    if (!currentMediaKey || !exploreTarget || exploreChap?.kind !== 'media_tracks') return;
    const visit = onlineEntry(chapterUrl, exploreChapTitle, exploreChap.media_kind);
    if (!visit) return;
    return {
      key: currentMediaKey, visit, extension: exploreTarget, episodes: [...readable],
      resolved: resolvedTrack, page: playerWebview,
      props: {
        locale, onAiSettings, onVoiceSettings, shortMode, repeatShort: !!shortFeed, onDoubleTap: shortMode ? saveShort : undefined,
        sourceExtension: exploreTarget.id, sourceLanguage: exploreDetail?.language || exploreTarget.locale,
        sourceBook: JSON.stringify([exploreTarget.id, currentBookUrl()]),
        subtitleBook: { extension: exploreTarget.id, book_url: currentBookUrl(), chapter_url: chapterUrl, title: chapterTitle, book_title: exploreDetail?.name || chapterTitle },
        source: playerSource, kind: exploreChap.media_kind, title: displayed(chapterTitle),
        album: displayed(exploreDetail?.name ?? ''), cover: exploreDetail?.cover,
        subtitles: [...(resolvedTrack?.subtitles ?? []), ...(selectedTrack?.subtitles ?? [])],
        bulletSources: danmakuSources(resolvedTrack?.raw, selectedTrack?.raw),
        mediaBase: trackHost(resolvedTrack?.raw ?? selectedTrack?.raw, chapterUrl),
        audios: mediaAudios, lyrics: resolvedTrack?.lyrics ?? [], timeSkips: resolvedTrack?.time_skip ?? [],
        servers: exploreChap.tracks, selected: selectedTrack,
        busy: exploreBusy, error: chapterIssue, webview: !!playerWebview, autoplay: mediaAutoplay,
        initialRatio: playerInitialRatio,
        hasPrevious: (shortFeed?.current ?? chapterPosition) > 0,
        hasNext: shortFeed ? !shortFeed.exhausted || shortFeed.current + 1 < shortFeed.items.length : chapterPosition >= 0 && chapterPosition + 1 < readable.length,
        hasPlaylist: !shortFeed && !!exploreToc.length,
        onServer: track => { if (attached) void runResolveTrack(track, mediaPlaying); },
        onPrevious: () => { if (attached) shortMode ? stepShort(-1) : playEpisode(readable[chapterPosition - 1]); },
        onNext: () => { if (attached) shortMode ? stepShort(1) : playEpisode(readable[chapterPosition + 1]); },
        onPlaylist: openChapterToc,
        onWebview: startWebviewPlayback,
        onEnded: handlePlaybackEnd,
        onError: mediaError,
      },
    };
  });

  $effect(() => {
    const next = currentPlayer;
    if (!next) return;
    untrack(() => {
      const prior = frame;
      if (!active && prior?.key !== next.key) return;
      if (prior?.key !== next.key) {
        audioReduced = false;
        if (prior?.props.kind !== next.props.kind) pip = false;
        backgroundPlayed.clear();
      }
      frame = next;
    });
  });

  function movePlayer(parent?: HTMLElement) {
    if (!parent || !mount || mount.parentElement === parent || !parent.isConnected) return;
    // The atomic DOM move keeps the decoder and a native PiP window attached.
    const destination = parent as HTMLElement & { moveBefore?: (child: Node, before: Node | null) => void };
    if (destination.moveBefore && mount.isConnected) destination.moveBefore(mount, null);
    else destination.appendChild(mount);
  }

  function parkPlayer() { movePlayer(parking); }

  $effect.pre(() => {
    if (!attached) parkPlayer();
  });
  $effect(() => {
    if (attached) movePlayer(mediaSlot);
    else if (frame?.props.kind === 'video' && !pip && !returningPip) untrack(() => playback?.pausePlayback());
  });

  function mediaError(message: string) {
    if (attached) chapterError = message;
    else toast('error', message);
  }

  function mediaChapterReady() {
    if (!frame) return;
    if (attached && exploreTarget && frame.key === frameKey(exploreTarget.id, currentBookUrl(), chapterUrl)) {
      chapterReady();
      return;
    }
    const { visit, extension, episodes } = frame;
    const book = historyKey(visit);
    const key = JSON.stringify([book, visit.chapterUrl]);
    if (recordedChapter === key) return;
    recordedChapter = key;
    const keep = extension.config_schema.ignore !== true && ![true, 'true'].includes(extension.user_config.ignore as boolean | string);
    void rememberReading(visit, keep).catch(cause => toast('error', String(cause)));
    if (keep || $vbookReading?.saved.some(entry => historyKey(entry) === book)) {
      rememberChapter(book, visit.chapterUrl, visit.chapter, Math.max(0, episodes.findIndex(row => row.url === visit.chapterUrl)), episodes.length);
    }
  }

  function frameProgress(permille: number) {
    if (!frame) return;
    const clamped = Math.round(Math.max(0, Math.min(1000, permille)));
    if (mediaPlaying) touchChapter(historyKey(frame.visit), frame.visit.chapterUrl);
    void saveReadingScroll(frame.visit, clamped, frame.props.kind === 'video').catch(cause => toast('error', String(cause)));
  }

  function handlePlaybackEnd(mode: 'next' | 'all' | 'shuffle' | 'shuffle_all') {
    if (attached) { episodeEnded(mode); return; }
    if (frame?.props.kind === 'audio') void nextBackgroundAudio(1, mode);
  }

  function backgroundIndex(selected: PlaybackFrame) {
    return selected.episodes.findIndex(item => item.url === selected.visit.chapterUrl);
  }

  async function nextBackgroundAudio(direction: -1 | 1, mode?: 'next' | 'all' | 'shuffle' | 'shuffle_all') {
    const prior = frame;
    if (!prior || prior.props.kind !== 'audio' || backgroundBusy) return;
    const index = backgroundIndex(prior);
    if (index < 0) return;
    const list = prior.episodes;
    let row = list[mode === 'all' ? (index + 1) % list.length : index + direction];
    if (mode === 'shuffle' || mode === 'shuffle_all') {
      backgroundPlayed.add(prior.visit.chapterUrl);
      let choices = list.filter(item => !backgroundPlayed.has(item.url));
      if (!choices.length && mode === 'shuffle_all') {
        backgroundPlayed.clear();
        choices = list.filter(item => item.url !== prior.visit.chapterUrl);
      }
      row = choices[Math.floor(Math.random() * choices.length)] ?? (mode === 'shuffle_all' && list.length === 1 ? list[0] : undefined);
    }
    if (!row) return;
    if (row.url === prior.visit.chapterUrl) {
      playback?.restartPlayback();
      return;
    }
    backgroundBusy = true;
    try {
      const { extension, visit } = prior;
      const media = await vbookChap(extension.id, row.url, 'audio', row.name, false, visit.title, visit.url);
      if (frame !== prior || media.kind !== 'media_tracks' || media.media_kind !== 'audio') return;
      const track = media.tracks[0] ?? { title: 'Nguồn mặc định', data: row.url, quality: '', track_type: 'auto', subtitles: [], raw: null };
      const { result, page, source } = await resolvePlayerTrack(extension, track, row.url, visit.url, 'audio');
      if (frame !== prior) return;
      if (!source) throw Error('Bài này cần mở trong trình duyệt.');
      const entry = { ...visit, chapterUrl: row.url, chapter: row.name, scrollPermille: 0 };
      const sameReader = currentMediaKey === prior.key;
      const nextIndex = list.indexOf(row);
      const next: PlaybackFrame = {
        ...prior, key: frameKey(extension.id, visit.url, row.url), visit: entry, resolved: result, page,
        props: { ...prior.props, source, title: row.name, lyrics: result?.lyrics ?? [], timeSkips: result?.time_skip ?? [],
          servers: media.tracks, selected: track, error: '', initialRatio: 0, autoplay: true,
          hasPrevious: nextIndex > 0, hasNext: nextIndex + 1 < list.length, webview: !!page },
      };
      frame = next;
      if (sameReader) useMediaEpisode(next, row);

    } catch (cause) {
      if (frame === prior) toast('error', String(cause));
    } finally {
      backgroundBusy = false;
    }
  }

  async function restorePlayer() {
    const current = frame;
    if (!current) return;
    onRestoreMedia();
    if (currentMediaKey === current.key) audioReduced = false;
    else {
      await resumeOnline({ ...current.visit, scrollPermille: playback?.mediaRatio() });
      if (currentMediaKey === current.key) audioReduced = false;
    }
  }

  function pipChanged(open: boolean) {
    const restore = pip && !open && !attached && playback?.isPlaying();
    returningPip = Boolean(restore);
    pip = open;
    if (restore) void restorePlayer().finally(() => { returningPip = false; });
  }

  function stopBackgroundAudio() {
    playback?.pausePlayback();
    if (currentMediaKey === frame?.key && active) audioReduced = false;
    else frame = undefined;
  }

  $effect(() => {
    const selected = frame;
    const playing = mediaPlaying;
    if (!selected || selected.props.kind !== 'audio' || !selected.props.source || attached) {
      audioDock.set(null);
      return;
    }
    const index = backgroundIndex(selected);
    audioDock.set({
      title: selected.props.title, album: selected.props.album, cover: selected.props.cover,
      extensionId: selected.extension.id, coverReferer: selected.visit.url,
      playing, busy: backgroundBusy || selected.props.busy,
      previous: index > 0 ? () => void nextBackgroundAudio(-1) : undefined,
      next: index >= 0 && index + 1 < selected.episodes.length ? () => void nextBackgroundAudio(1) : undefined,
      toggle: () => playback?.togglePlayback(), restore: restorePlayer, stop: stopBackgroundAudio,
    });
  });

  async function startWebviewPlayback() {
    if (!exploreTarget || !playerWebview) return;
    try {
      const page = playerWebview;
      await vbookWebviewPlayer(chapterTitle, page.html, page.host, page.url || undefined,
        page.direct ? chapterUrl : mediaHeaders.referer || chapterUrl, mediaHeaders['user-agent']);
    } catch (cause) {
      chapterError = String(cause);
    }
  }

  function playEpisode(entry?: VBookTocItem, continuePlayback = false) {
    if (entry) void openExploreChap(entry, undefined, false, 0, continuePlayback);
  }

  function episodeEnded(mode: 'next' | 'all' | 'shuffle' | 'shuffle_all') {
    if (shortMode) { if (!shortFeed) stepShort(1); return; }
    if (chapterPosition < 0 || !readable.length) return;
    if (mode === 'shuffle' || mode === 'shuffle_all') {
      shuffledEpisodes.add(chapterPosition);
      let candidates = readable.filter((_, index) => !shuffledEpisodes.has(index));
      if (!candidates.length && mode === 'shuffle_all') {
        shuffledEpisodes.clear();
        shuffledEpisodes.add(chapterPosition);
        candidates = readable.filter((_, index) => index !== chapterPosition);
        if (!candidates.length && selectedTrack) void runResolveTrack(selectedTrack, true);
      }
      playEpisode(candidates[Math.floor(Math.random() * candidates.length)], true);
      return;
    }
    shuffledEpisodes.clear();
    const next = mode === 'all' ? (chapterPosition + 1) % readable.length : chapterPosition + 1;
    if (next === chapterPosition) {
      if (selectedTrack) void runResolveTrack(selectedTrack, true);
    } else playEpisode(readable[next], true);
  }

  async function openEngineDialog(ext: InstalledExtension) {
    engineTarget = ext;
    engineError = '';
    ttsVoices = [];
    ttsVoiceId = '';
    ttsResult = null;
    translateMeta = null;
    trResult = null;
    aiModels = [];
    aiModel = '';
    aiReply = null;
    showReaderPage('engine');

    if (ext.ext_type === 'tts') {
      await loadTtsVoices();
    } else if (ext.ext_type === 'translate') {
      await loadTranslateMeta();
    } else if (ext.ext_type === 'ai') {
      const modelSchema = ext.config_schema?.model as Record<string, unknown> | undefined;
      const vals = Array.isArray(modelSchema?.values) ? modelSchema.values.map(String) : [];
      aiModels = vals;
      aiModel = String(ext.user_config?.model ?? modelSchema?.default ?? vals[0] ?? '');
    }
  }

  async function loadTtsVoices() {
    if (!engineTarget || engineBusy) return;
    engineBusy = true;
    engineError = '';
    try {
      ttsVoices = await vbookTtsVoices(engineTarget.id);
      if (ttsVoices.length > 0 && !ttsVoiceId) {
        ttsVoiceId = ttsVoices[0].id;
      }
    } catch (cause) {
      engineError = String(cause);
    } finally {
      engineBusy = false;
    }
  }

  async function runTtsSynthesize() {
    if (!engineTarget || engineBusy || !ttsVoiceId) return;
    engineBusy = true;
    engineError = '';
    ttsResult = null;
    try {
      ttsResult = await vbookTtsSynthesize(engineTarget.id, ttsInput, ttsVoiceId);
    } catch (cause) {
      engineError = String(cause);
    } finally {
      engineBusy = false;
    }
  }

  async function loadTranslateMeta() {
    if (!engineTarget || engineBusy) return;
    engineBusy = true;
    engineError = '';
    try {
      translateMeta = await vbookTranslateMeta(engineTarget.id);
      const fromLang = translateMeta.languages.find((l) => l.direction === 'from' || l.direction === '');
      const toLang = translateMeta.languages.find((l) => l.id === 'vi' || l.direction === 'to' || l.direction === '');
      trFrom = fromLang?.id ?? '';
      trTo = toLang?.id ?? 'vi';
      trModel = translateMeta.models[0]?.id ?? '';
      trStyle = translateMeta.styles[0]?.id ?? '';
    } catch (cause) {
      engineError = String(cause);
    } finally {
      engineBusy = false;
    }
  }

  async function runTranslateTest() {
    if (!engineTarget || engineBusy) return;
    engineBusy = true;
    engineError = '';
    trResult = null;
    try {
      trResult = await vbookTranslateText(
        engineTarget.id,
        trInput,
        trFrom,
        trTo,
        'chapterContent',
        trModel,
        trStyle,
      );
    } catch (cause) {
      engineError = String(cause);
    } finally {
      engineBusy = false;
    }
  }

  async function runAiTest() {
    if (!engineTarget || engineBusy || !aiPrompt.trim()) return;
    engineBusy = true;
    engineError = '';
    aiReply = null;
    try {
      aiReply = await vbookAiChat(
        engineTarget.id,
        [{ role: 'user', content: aiPrompt.trim() }],
        aiModel,
      );
    } catch (cause) {
      engineError = String(cause);
    } finally {
      engineBusy = false;
    }
  }
  observeToast("error", () => error);
  observeToast("success", () => !error ? notice : null);
  observeToast("progress", () => batchBusy ? 'Đang tải các chương đã chọn…' : '');
  observeToast("error", () => exploreError);
  observeToast("success", () => copyNotice);
  observeToast("error", () => engineError);
</script>

{#snippet extensionIcon(name: string, url: string)}
  <ExtensionAvatar {url} initials={initials(name)} />
{/snippet}

<div hidden bind:this={parking}>
  {#if frame}
    <div class="online-media-mount" class:fill-video={frame.props.kind !== 'audio'} bind:this={mount}>
      <VBookPlayback {...frame.props} bind:this={playback} active={attached}
        onPlayingChange={value => { mediaPlaying = value; }} onMediaReady={mediaChapterReady} onPipChange={pipChanged}
        onMinimizeAudio={() => { audioReduced = true; }} onProgress={frameProgress} />
    </div>
  {/if}
</div>

{#if readerPage === 'sources'}
<section class="heading sources-heading">
  <h1>Nguồn vBook</h1>
  <div class="source-tools">
    <button class="button primary icon-label" type="button" id="vbook-open-url-dialog" disabled={!snapshot || exploreBusy || batchBusy} onclick={() => {
      urlMatches = []; urlDialog.showModal();
      document.getElementById('vbook-direct-url-input')?.focus();
    }}><StudioIcon name="link" size={18} /> Mở link</button>
    <button class="studio-icon-btn" type="button" aria-label="Lịch sử" title="Lịch sử" onclick={openHistory}>
      <StudioIcon name="history" />
    </button>
    <details class="source-overflow">
      <summary class="studio-icon-btn" aria-label="Thao tác nguồn" title="Thao tác nguồn"><StudioIcon name="more" /></summary>
      <div class="source-menu">
        <button type="button" class="icon-label" onclick={(event) => { event.currentTarget.closest('details')!.open = false; onStorage(); }}>
          <StudioIcon name="storage" size={17} /> Dung lượng
        </button>
        <button type="button" class="icon-label" disabled={isBusy} onclick={(event) => { event.currentTarget.closest('details')!.open = false; openReposDialog(); }}>
          <StudioIcon name="browser" size={17} /> Quản lý kho ({repos.length})
        </button>
        <button type="button" class="icon-label" disabled={isBusy} onclick={(event) => { event.currentTarget.closest('details')!.open = false; pickLocalZip(); }}>
          <StudioIcon name="archive" size={17} /> Cài từ ZIP…
        </button>
        <button type="button" class="icon-label" disabled={isBusy} onclick={(event) => { event.currentTarget.closest('details')!.open = false; refreshAllRepos(); }}>
          <StudioIcon name="refresh" size={17} /> Làm mới kho
        </button>
      </div>
    </details>
  </div>
</section>

<div class="vbook-tabbar">
  <div class="vbook-tabs" role="tablist" aria-label="Danh mục nguồn vBook">
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === 'updates'}
      class:active={activeTab === 'updates'}
      onclick={() => (activeTab = 'updates')}
    >
      Cần cập nhật <span class="tab-count num">{updates.length}</span>
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === 'installed'}
      class:active={activeTab === 'installed'}
      onclick={() => (activeTab = 'installed')}
    >
      Đã cài <span class="tab-count num">{installed.length}</span>
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === 'catalog'}
      class:active={activeTab === 'catalog'}
      onclick={() => (activeTab = 'catalog')}
    >
      Kho nguồn <span class="tab-count num">{catalog.length + (snapshot?.bundled_available ? 1 : 0)}</span>
    </button>
  </div>
  <div class="tabbar-end">
    {#if runnerStatus}
      <span
        class={runnerStatus.ready ? 'badge accent runner-badge' : 'badge warn runner-badge'}
      >
        {runnerStatus.mock_mode
          ? 'Đang dùng dữ liệu mẫu'
          : runnerStatus.ready ? 'Có thể mở nguồn' : 'Cần thiết lập trong Cài đặt'}
      </span>
    {/if}
    {#if activeTab === 'updates' && updates.length > 0}
      <button class="button primary" type="button" onclick={updateAll} disabled={isBusy}>
        {busy === 'update-all' ? 'Đang cập nhật…' : `Cập nhật tất cả (${updates.length})`}
      </button>
    {/if}
  </div>
</div>

{#snippet loadingExtensions(compact: boolean)}
  <div class="ext-grid" aria-busy="true" aria-label="Đang tải nguồn">
    {#each Array.from({ length: 9 }) as _, index}
      <article class="ext-card" class:compact-ext={compact} aria-hidden="true">
        <div class="ext-head ext-placeholder">
          <div class="ext-skeleton-icon skeleton-block"></div>
          <div class="ext-title-wrap"><div class="ext-skeleton-line skeleton-block" style:width={(45 + index % 3 * 13) + '%'}></div>
            <div class="ext-skeleton-line skeleton-block" style:width="88%"></div></div>
        </div>
        {#if !compact}<div class="ext-foot"><div class="ext-skeleton-action skeleton-block"></div></div>{/if}
      </article>
    {/each}
  </div>
{/snippet}
<section class="vbook-panel">
  {#if busy === 'load' && !snapshot}
    {@render loadingExtensions(true)}
  {:else if activeTab === 'updates'}
    {#if updates.length === 0}
      <div class="empty">
        <div class="paper" aria-hidden="true"><span></span><span></span><span></span></div>
        <h3>Mọi nguồn đã ở phiên bản mới nhất</h3>
        <p>Các nguồn đã được cập nhật.</p>
        <div class="empty-actions">
          <button class="button" type="button" onclick={refreshAllRepos} disabled={isBusy}>Làm mới kho</button>
          <button class="button" type="button" onclick={() => (activeTab = 'catalog')}>Mở Kho nguồn</button>
        </div>
      </div>
    {:else}
      <div class="ext-grid">
        {#each updates as item (item.installed_id)}
          <article class="ext-card">
            <div class="ext-head">
              {@render extensionIcon(item.remote.name, item.remote.icon)}
              <div class="ext-title-wrap">
                <div class="ext-name-row">
                  <strong class="ext-name">{item.remote.name}</strong>
                  <span class="badge accent num">v{item.installed_version} → v{item.remote_version}</span>
                  <span class="badge muted">{typeLabel(item.remote.ext_type)}</span>
                </div>
                <div class="ext-meta">
                  <span>{item.remote.host || item.remote.source}</span>
                  {#if item.remote.author}<span>· {item.remote.author}</span>{/if}
                  {#if item.remote.locale}<span>· {item.remote.locale}</span>{/if}
                </div>
              </div>
            </div>
            {#if item.remote.description}
              <p class="ext-desc">{item.remote.description}</p>
            {/if}
            <div class="ext-foot">
              <button
                class="button primary mini-action"
                type="button"
                onclick={() => updateSingle(item.installed_id, item.remote.name)}
                disabled={isBusy}
              >
                {busy === `update:${item.installed_id}` ? 'Đang cập nhật…' : 'Cập nhật'}
              </button>
            </div>
          </article>
        {/each}
      </div>
    {/if}
  {:else if activeTab === 'installed'}
    {#if installed.length > 0}
      <div class="vbook-filters">
        <select bind:value={installedGroup} aria-label="Loại nguồn đã cài">
          {#each installedGroups as [id, label] (id)}<option value={id}>{label}</option>{/each}
        </select>
        <input
          type="search"
          bind:value={installedSearch}
          placeholder="Tìm trong nguồn đã cài…"
          aria-label="Tìm trong nguồn đã cài"
        />
        <span class="filter-count num">{filteredInstalled.length} / {installed.length} nguồn</span>
      </div>
    {/if}
    {#if filteredInstalled.length === 0}
      <div class="empty">
        <div class="paper" aria-hidden="true"><span></span><span></span><span></span></div>
        <h3>{installed.length === 0 ? 'Chưa có nguồn mở rộng nào được cài' : 'Chưa có nguồn phù hợp'}</h3>
        <p>
          {installed.length === 0
            ? 'Bấm Làm mới kho và chọn nguồn trong Kho nguồn, hoặc cài trực tiếp từ gói ZIP.'
            : 'Đổi loại nguồn hoặc thử từ khóa khác.'}
        </p>
        {#if installed.length === 0}
          <div class="empty-actions">
            <button class="button primary" type="button" onclick={() => (activeTab = 'catalog')}>Xem Kho nguồn</button>
            <button class="button" type="button" onclick={pickLocalZip} disabled={isBusy}>Cài từ ZIP…</button>
          </div>
        {/if}
      </div>
    {:else}
      <div class="ext-grid">
        {#each filteredInstalled as ext (ext.id)}
          {@const pendingUpdate = updateByInstalledId.get(ext.id)}
          <article class="ext-card compact-ext" class:pinned={ext.pinned}>
            <button class="ext-open" type="button" aria-label={`Mở ${ext.name}`} disabled={isBusy}
              onclick={() => isEngineType(ext.ext_type) ? openEngineDialog(ext) : openSourcePage(ext)}>
              {@render extensionIcon(ext.name, ext.icon_data_url)}
              <span class="ext-title-wrap">
                <strong class="ext-name" title={ext.name}>{ext.name}
                  {#if installOrigin(ext) === 'dev'}<small class="origin-mark">DEV</small>
                  {:else if installOrigin(ext) === 'zip'}<small class="origin-mark">ZIP</small>{/if}
                </strong>
                <span class="ext-desc" title={ext.description || ext.host || ext.source}>{ext.description || ext.host || ext.source}</span>
              </span>
            </button>
            <div class="ext-card-tools">
              {#if pendingUpdate}
                <button class="studio-icon-btn update-source" type="button" disabled={isBusy}
                  aria-label={`Cập nhật ${ext.name}`} title={`Cập nhật v${pendingUpdate.remote_version}`} onclick={() => updateSingle(ext.id, ext.name)}>
                  <StudioIcon name="download" size={17} />
                </button>
              {/if}
              <button class="studio-icon-btn" type="button" disabled={isBusy} aria-label={ext.pinned ? 'Bỏ ghim' : 'Ghim'}
                title={ext.pinned ? 'Bỏ ghim' : 'Ghim'} aria-pressed={ext.pinned} onclick={() => togglePin(ext)}>
                <StudioIcon name={ext.pinned ? 'pinned' : 'pin'} size={17} />
              </button>
              <button class="studio-icon-btn" type="button" disabled={isBusy} aria-label={`Cài đặt ${ext.name}`} title="Cài đặt nguồn"
                onclick={() => openConfigDialog(ext)}>
                <StudioIcon name="settings" size={18} />
              </button>
            </div>
          </article>
        {/each}
      </div>
    {/if}
  {:else}
    <div class="vbook-filters">
      <input
        type="search"
        bind:value={catalogSearch}
        oninput={() => (catalogPage = 1)}
        placeholder="Tìm tên nguồn, tác giả, domain…"
        aria-label="Tìm trong kho nguồn"
      />
      <select bind:value={filterType} onchange={() => (catalogPage = 1)} aria-label="Lọc theo loại">
        <option value="all">Mọi loại</option>
        {#each snapshot?.types ?? [] as t (t)}
          <option value={t}>{typeLabel(t)}</option>
        {/each}
      </select>
      <select bind:value={filterLang} onchange={() => (catalogPage = 1)} aria-label="Lọc theo ngôn ngữ">
        <option value="all">Mọi ngôn ngữ</option>
        {#each snapshot?.languages ?? [] as lang (lang)}
          <option value={lang}>{lang.toUpperCase()}</option>
        {/each}
      </select>
      <select bind:value={filterAuthor} onchange={() => (catalogPage = 1)} aria-label="Lọc theo tác giả">
        <option value="all">Mọi tác giả</option>
        {#each snapshot?.authors ?? [] as author (author)}
          <option value={author}>{author}</option>
        {/each}
      </select>
      <label class="nsfw-toggle">
        <input type="checkbox" bind:checked={showNsfw} onchange={() => (catalogPage = 1)} />
        <span>Hiện NSFW</span>
      </label>
      <span class="filter-count num">{filteredCatalog.length} nguồn</span>
    </div>

    {#if snapshot?.bundled_available}
      {@const bundled = snapshot.bundled_available}
      <div class="ext-grid bundled-source">
        <article class="ext-card">
          <div class="ext-head">
            {@render extensionIcon(bundled.name, bundled.icon_data_url)}
            <div class="ext-title-wrap">
              <strong class="ext-name">{bundled.name}</strong>
              <p class="ext-desc">Nguồn đi kèm bộ cài</p>
            </div>
          </div>
          <div class="ext-foot">
            <button class="button primary mini-action" type="button" disabled={isBusy} onclick={restoreBundled}>Thêm lại</button>
          </div>
        </article>
      </div>
    {/if}
    {#if catalogRefreshing && catalog.length === 0}
      {@render loadingExtensions(false)}
    {:else if pagedCatalog.length === 0 && !snapshot?.bundled_available}
      <div class="empty">
        <div class="paper" aria-hidden="true"><span></span><span></span><span></span></div>
        <h3>{catalog.length === 0 ? 'Chưa có dữ liệu từ kho nguồn' : 'Không tìm thấy nguồn phù hợp'}</h3>
        <p>
          {catalog.length === 0
            ? 'Bấm Làm mới kho để tải danh sách từ các kho đang bật.'
            : 'Thử nới lỏng bộ lọc hoặc bật Hiện NSFW.'}
        </p>
        {#if catalog.length === 0}
          <button class="button primary" type="button" onclick={refreshAllRepos} disabled={isBusy || catalogRefreshing}>
            Làm mới kho ngay
          </button>
        {/if}
      </div>
    {:else}
      <div class="ext-grid">
        {#each pagedCatalog as entry (entry.remote.id)}
          {@const r = entry.remote}
          <article class="ext-card">
            <div class="ext-head">
              {@render extensionIcon(r.name, r.icon)}
              <div class="ext-title-wrap">
                <div class="ext-name-row">
                  <strong class="ext-name">{r.name}</strong>
                  <span class="badge num">v{r.version}</span>
                  <span class="badge muted">{typeLabel(r.ext_type)}</span>
                  {#if r.is_nsfw}<span class="badge warn">18+</span>{/if}
                </div>
                <div class="ext-meta">
                  <span>{r.host || r.source}</span>
                  {#if r.author}<span>· {r.author}</span>{/if}
                  {#if r.locale}<span>· {r.locale}</span>{/if}
                </div>
              </div>
            </div>
            {#if r.description}
              <p class="ext-desc">{r.description}</p>
            {/if}
            <div class="ext-foot">
              {#if !entry.installed}
                <button
                  class="button primary mini-action"
                  type="button"
                  onclick={() => installFromCatalog(entry)}
                  disabled={isBusy}
                >
                  {busy === `install:${r.id}` ? 'Đang cài…' : 'Cài đặt'}
                </button>
              {:else if entry.update_available}
                <button
                  class="button primary mini-action"
                  type="button"
                  onclick={() => installFromCatalog(entry)}
                  disabled={isBusy}
                >
                  {busy === `install:${r.id}`
                    ? 'Đang cập nhật…'
                    : `Cập nhật v${entry.installed_version} → v${r.version}`}
                </button>
              {:else}
                <span class="badge accent">Đã cài (v{entry.installed_version})</span>
              {/if}
            </div>
          </article>
        {/each}
      </div>

      {#if totalCatalogPages > 1}
        <div class="vbook-pager">
          <BackButton label="Trang trước" disabled={safeCatalogPage <= 1} onclick={() => (catalogPage = Math.max(1, safeCatalogPage - 1))} />
          <span class="num">Trang {safeCatalogPage} / {totalCatalogPages}</span>
          <button
            class="mini-btn"
            type="button"
            disabled={safeCatalogPage >= totalCatalogPages}
            onclick={() => (catalogPage = Math.min(totalCatalogPages, safeCatalogPage + 1))}
          >
            Trang sau
          </button>
        </div>
      {/if}
    {/if}
  {/if}
</section>

{/if}


<dialog class="vbook-dialog url-dialog" bind:this={urlDialog} aria-labelledby="vbook-url-title">
  <h2 id="vbook-url-title">Mở liên kết</h2>
<form class="reader-url" onsubmit={openExploreByUrl} novalidate>
  <label for="vbook-direct-url-input">Liên kết</label>
  <div class="repo-form-row">
    <input id="vbook-direct-url-input" type="url" placeholder="Dán liên kết…" bind:value={exploreDirectUrl}
      oninput={() => { urlMatches = []; }} />
    <button id="vbook-direct-url-btn" class="button primary" type="submit" disabled={!snapshot || !exploreDirectUrl.trim() || exploreBusy || batchBusy}>Mở</button>
  </div>
    {#if urlMatches.length}
    <div class="detail-links" aria-label="Nguồn hỗ trợ">
      {#each urlMatches as ext (ext.id)}
        <button type="button" class="button" onclick={() => openMatchedUrl(ext, exploreDirectUrl.trim())}>{ext.name}</button>
      {/each}
    </div>
  {/if}
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => urlDialog.close()}>Đóng</button>
  </div>
</form>
</dialog>

<dialog id="vbook-repos-dialog" class="vbook-dialog" bind:this={reposDialog}>
  <h3>Quản lý kho nguồn vBook</h3>
  <p>Thêm liên kết tệp <code>plugin.json</code> theo chuẩn repo vBook, hoặc cài nhanh từ một URL gói ZIP.</p>

  <div class="repo-form-row">
    <input
      id="vbook-repo-url-input"
      type="url"
      bind:value={repoInputUrl}
      placeholder="https://.../plugin.json"
      aria-label="URL file plugin.json của kho"
    />
    <button class="button primary" type="button" onclick={addRepoSubmit} disabled={isBusy || !repoInputUrl.trim()}>
      {busy === 'add-repo' ? 'Đang thêm…' : 'Thêm kho'}
    </button>
  </div>

  <ul class="repo-list">
    {#each repos as repo (repo.url)}
      <li>
        <div class="repo-item-row">
          <label class="repo-check">
            <input
              type="checkbox"
              checked={repo.enabled}
              onchange={() => toggleRepo(repo)}
              disabled={isBusy}
            />
            <div>
              <strong>{repo.name}</strong>
              <span class="repo-url">{repo.url}</span>
              <span class="repo-stat num">
                {repo.plugin_count} nguồn
                {#if repo.last_error}· Lỗi: {repo.last_error}{/if}
              </span>
            </div>
          </label>
          {#if !repo.locked}
            <button class="mini-btn danger" type="button" onclick={() => removeRepo(repo)} disabled={isBusy}>
              Xóa
            </button>
          {/if}
        </div>
      </li>
    {/each}
  </ul>

  <div class="direct-zip-box">
    <label for="vbook-direct-zip-input">Cài trực tiếp từ URL gói <code>.zip</code></label>
    <div class="repo-form-row">
      <input
        id="vbook-direct-zip-input"
        type="url"
        bind:value={directZipUrl}
        placeholder="https://.../extension.zip"
      />
      <button class="button" type="button" onclick={installDirectZipUrl} disabled={isBusy || !directZipUrl.trim()}>
        {busy === 'direct-zip' ? 'Đang cài…' : 'Cài URL'}
      </button>
    </div>
  </div>

  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => reposDialog?.close()}>Đóng</button>
  </div>
</dialog>

<dialog id="vbook-config-dialog" class="vbook-dialog source-inspector" bind:this={configDialog}
  aria-labelledby="source-inspector-title" onclose={() => { if (!configDialog?.open) resetInspector(); }}>
  {#if configTarget}
    {@const source = configTarget}
    {@const country = localeFlag(source.locale)}
    <header class="inspector-head">
      {@render extensionIcon(source.name, source.icon_data_url)}
      <div class="inspector-title">
        <h3 id="source-inspector-title">{source.name}</h3>
        <span>{[source.author, `v${source.version}`].filter(Boolean).join(' · ')}
          · {typeLabel(source.ext_type)}
          {#if country}
            <span class="country" title={country.name + ' · ' + country.region}>
              {#if country.image}<img src={country.image} width="19" height="13" alt={country.name} />
              {:else}<span aria-label={country.name}>{country.emoji}</span>{/if}
            </span>
          {/if}
        </span>
      </div>
      <button class="studio-icon-btn" type="button" title="Đóng" aria-label="Đóng cài đặt nguồn" onclick={() => configDialog?.close()}>
        <StudioIcon name="close" size={19} />
      </button>
    </header>
    {#if source.description.trim()}<p class="inspector-description">{source.description.replaceAll('\\n', '\n')}</p>{/if}
    <div class="inspector-source">
      <span title={source.source}>{source.source || source.host || 'Nguồn cục bộ'}</span>
      {#if source.source}
        <button class="studio-icon-btn" type="button" title="Trang nguồn" aria-label="Trang nguồn" onclick={async () => {
          try { await vbookOpenWebsite(source.id); configDialog?.close(); }
          catch (cause) { toast('error', String(cause)); }
        }}><StudioIcon name="external" size={17} /></button>
      {/if}
      <button class="studio-icon-btn" type="button" title={source.pinned ? 'Bỏ ghim' : 'Ghim'}
        aria-label={source.pinned ? 'Bỏ ghim' : 'Ghim'} aria-pressed={source.pinned} disabled={isBusy}
        onclick={() => togglePin(source)}><StudioIcon name={source.pinned ? 'pinned' : 'pin'} size={17} /></button>
      <button class="studio-icon-btn remove-source" type="button" title="Gỡ nguồn" aria-label="Gỡ nguồn" aria-expanded={removeSource}
        disabled={isBusy} onclick={() => { removeSource = !removeSource; }}><StudioIcon name="trash" size={17} /></button>
    </div>
    {#if removeSource}
      <div class="source-confirm">
        <strong>Gỡ {source.name}?</strong>
        <button class="studio-icon-btn" type="button" aria-label="Giữ nguồn" title="Giữ nguồn" onclick={() => { removeSource = false; }}>
          <StudioIcon name="close" size={17} />
        </button>
        <button class="button danger icon-label" type="button" disabled={isBusy} onclick={() => uninstall(source)}>
          <StudioIcon name="trash" size={16} /> Gỡ nguồn
        </button>
      </div>
    {/if}
    {#key inspectorSession}
      <details class="inspector-section" ontoggle={event => { if (event.currentTarget.open) void loadSourceCookie(); }}>
        <summary><StudioIcon name="link" size={17} />Cookie</summary>
        {#if cookieBusy && !cookieLoaded}
          <Skeleton count={2} />
        {:else}
          <div class="cookie-editor">
            <textarea class="cfg-textarea" rows="3" aria-label="Cookie của nguồn" autocomplete="off"
              spellcheck="false" disabled={cookieBusy || !cookieLoaded} bind:value={cookieDraft} placeholder="tên=giá trị; tên2=giá trị2"></textarea>
            <div class="cookie-tools">
              <label class="studio-icon-btn cookie-file" title="Chọn tệp cookie">
                <StudioIcon name="files" size={18} />
                <input type="file" accept=".txt,.cookie,text/plain" aria-label="Chọn tệp cookie"
                  disabled={cookieBusy || !cookieLoaded} onchange={event => loadSourceCookieFile(event.currentTarget)} />
              </label>
              <button class="studio-icon-btn" type="button" title="Tải lại cookie" aria-label="Tải lại cookie" disabled={cookieBusy}
                onclick={() => loadSourceCookie(undefined, true)}><StudioIcon name="refresh" size={18} /></button>
              <button class="studio-icon-btn" type="button" title="Xóa nội dung" aria-label="Xóa nội dung" disabled={cookieBusy || !cookieDraft}
                onclick={() => { cookieDraft = ''; }}><StudioIcon name="trash" size={18} /></button>
              <button class="studio-icon-btn" type="button" title="Lưu cookie" aria-label="Lưu cookie" disabled={cookieBusy || !cookieLoaded}
                onclick={() => loadSourceCookie(cookieDraft)}><StudioIcon name="save" size={18} /></button>
            </div>
          </div>
          <p class="muted-hint">Dán header hoặc chọn tệp văn bản rồi lưu. Để trống rồi lưu để xóa.</p>
        {/if}
      </details>
      <details class="inspector-section" ontoggle={event => { if (event.currentTarget.open) void editSourceStorage('load'); }}>
        <summary><StudioIcon name="storage" size={17} />Bộ nhớ cục bộ</summary>
        {#if databaseFields.length}
          <div class="storage-scope">
            <select class="cfg-input" aria-label="Bảng dữ liệu" disabled={storageBusy} bind:value={storageTable} onchange={changeStorageScope}>
              <option value="">Bộ nhớ cục bộ</option>
              {#each databaseFields as table (table.key)}<option value={table.key}>{table.title}</option>{/each}
            </select>
            {#if storageTable}
              <input type="search" class="cfg-input" aria-label="Mã truyện" placeholder="Mã truyện · để trống nếu dùng chung"
                disabled={storageBusy} value={storageBook} onchange={event => { storageBook = event.currentTarget.value; changeStorageScope(); }} />
            {/if}
          </div>
        {/if}
        <div class="source-storage">
          <div class="storage-index">
            <div class="storage-index-head">
              <strong>Các mục</strong>
              <button class="studio-icon-btn" type="button" aria-label="Thêm mục" title="Thêm mục" onclick={() => selectStorageEntry(null)}>
                <StudioIcon name="plus" size={17} />
              </button>
            </div>
            {#if storageBusy && !storageLoaded}
              <Skeleton count={2} />
            {:else}
              <div class="storage-keys">
                {#each Object.keys(storageEntries) as key (key)}
                  <button type="button" aria-pressed={storageSelected === key} title={key} onclick={() => selectStorageEntry(key)}>{key}</button>
                {:else}
                  <p class="muted-hint">Chưa có mục nào.</p>
                {/each}
              </div>
            {/if}
          </div>
          <div class="storage-editor">
            <label for="source-storage-key">Tên</label>
            <input class="cfg-input" id="source-storage-key" bind:value={storageKey} readonly={storageSelected !== null} />
            <div class="storage-value-label">
              <label for="source-storage-value">Giá trị</label>
              {#if !storageTable}
                <select class="cfg-input" aria-label="Loại giá trị" bind:value={storageType}>
                  <option value="text">Chữ</option>
                  <option value="number">Số</option>
                </select>
              {/if}
            </div>
            <textarea class="cfg-textarea" id="source-storage-value" rows="3" bind:value={storageValue}></textarea>
            <div class="storage-buttons">
              {#if storageSelected !== null}
                <button class="studio-icon-btn remove-source" type="button" aria-label="Xóa mục đã chọn" title="Xóa mục đã chọn"
                  disabled={storageBusy} onclick={() => editSourceStorage('delete')}><StudioIcon name="trash" size={18} /></button>
              {/if}
              <button class="button icon-label" type="button" disabled={!storageKey.trim() || storageBusy || !storageLoaded}
                onclick={() => editSourceStorage('save')}><StudioIcon name="save" size={17} /> Lưu mục</button>
            </div>
          </div>
        </div>
      </details>
    {/key}
  {/if}

  {#if configFields.length || configPending || configError}
  <section class="inspector-section plugin-settings">
    <h4><StudioIcon name="sliders" size={17} />Tùy chọn của nguồn</h4>
  {#if configPending && !configFields.length}<Skeleton count={2} />{/if}
  {#if configError}<p role="status" class="muted-hint">Không tải được cài đặt bổ sung. <button class="mini-btn" type="button" onclick={() => configTarget && loadDynamicConfig(configTarget)}>Thử lại</button></p>{/if}
  <div class="config-fields">
    {#each configFields as field (field.key)}
      <div class="config-row">
        {#if field.format === 'list'}<strong>{field.label}</strong>
        {:else}<label for={`cfg-${field.key}`}>{field.label}</label>{/if}
        {#if field.subtitle}
          <span class="field-sub">{field.subtitle}</span>
        {/if}
        {#if field.format === 'boolean'}
          <input id={`cfg-${field.key}`} class="setting-switch" type="checkbox" role="switch"
            checked={configDraft[field.key] === true || configDraft[field.key] === 'true'}
            onchange={event => updateConfigDraft(field.key, event.currentTarget.checked, field.format)} />
        {:else if field.format === 'select' && field.options}
          <select
            id={`cfg-${field.key}`}
            value={String(configDraft[field.key] ?? '')}
            onchange={(e) => {
              updateConfigDraft(field.key, (e.currentTarget as HTMLSelectElement).value, field.format);
            }}
          >
            {#each field.options as opt}
              <option value={opt}>{opt}</option>
            {/each}
          </select>
        {:else if field.format === 'list'}
          {@const listValue = String(configDraft[field.key] ?? '').split('\n')}
          <div id={`cfg-${field.key}`} class="config-list">
            {#each listValue as item, index}
              <div>
                <input class="cfg-input" value={item} aria-label={`${field.label} ${index + 1}`} oninput={event => {
                  listValue[index] = event.currentTarget.value;
                  updateConfigDraft(field.key, listValue.join('\n'), field.format);
                }} />
                <button class="studio-icon-btn" type="button" aria-label={`Xóa dòng ${index + 1}`} title="Xóa dòng" onclick={() => {
                  listValue.splice(index, 1);
                  updateConfigDraft(field.key, listValue.join('\n'), field.format);
                }}><StudioIcon name="close" size={17} /></button>
              </div>
            {/each}
            <button class="studio-icon-btn" type="button" aria-label={`Thêm dòng cho ${field.label}`} title="Thêm dòng"
              onclick={() => updateConfigDraft(field.key, [...listValue, ''].join('\n'), field.format)}><StudioIcon name="plus" size={18} /></button>
          </div>
        {:else if field.format === 'number'}
          <input
            id={`cfg-${field.key}`}
            class="cfg-input"
            type="number"
            value={String(configDraft[field.key] ?? '')}
            oninput={(e) => {
              updateConfigDraft(field.key, (e.currentTarget as HTMLInputElement).value, field.format);
            }}
          />
        {:else}
          <input
            id={`cfg-${field.key}`}
            class="cfg-input"
            type="text"
            value={String(configDraft[field.key] ?? '')}
            oninput={(e) => {
              updateConfigDraft(field.key, (e.currentTarget as HTMLInputElement).value, field.format);
            }}
          />
        {/if}
      </div>
    {/each}
  </div>

  </section>
  {/if}

  {#if configTarget}
    <details class="inspector-section">
      <summary><StudioIcon name="download" size={17} />Tải xuống</summary>
      <div class="connection-fields">
        <label for="source-workers">Số luồng
          <input id="source-workers" class="cfg-input" type="number" min="1" max={connectionLimit.maximumWorkers}
            placeholder={String(connectionNumber(configTarget.config_schema.thread_num) ?? 'Mặc định')}
            value={connectionDraft.thread_num ?? ''} oninput={event => { connectionDraft.thread_num = event.currentTarget.value; }} />
        </label>
        <label for="source-delay">Chờ (ms)
          <input id="source-delay" class="cfg-input" type="number" min={connectionLimit.minimum ?? 0} max="60000"
            placeholder={String(connectionNumber(configTarget.config_schema.delay_min ?? configTarget.config_schema.delay) ?? 'Mặc định')}
            value={connectionDraft.delay_min ?? ''} oninput={event => { connectionDraft.delay_min = event.currentTarget.value; delete connectionDraft.delay; }} />
        </label>
        <label for="source-delay-max">Đến (ms)
          <input id="source-delay-max" class="cfg-input" type="number" min={connectionLimit.minimum ?? 0} max="60000"
            placeholder={String(connectionNumber(configTarget.config_schema.delay_max) ?? 'Giữ nguyên')}
            value={connectionDraft.delay_max ?? ''} oninput={event => { connectionDraft.delay_max = event.currentTarget.value; delete connectionDraft.delay; }} />
        </label>
      </div>
      <p class="muted-hint">Tối đa {connectionLimit.maximumWorkers} luồng{connectionLimit.minimum === undefined ? '' : `, chờ tối thiểu ${connectionLimit.minimum} ms`}. Điền một ô chờ để dùng thời gian cố định.</p>
    </details>
  {/if}

  {#if actionsPending || extensionActions.length || actionsWarning}
    <details class="inspector-section source-actions">
      <summary><StudioIcon name="play" size={17} />Thao tác</summary>
      {#if actionsPending}<Skeleton count={1} />{/if}
      {#each extensionActions as action (action.key)}
        <button type="button" class="button icon-label" disabled={actionPending}
          onclick={() => { selectedAction = action; actionDialog.showModal(); }}><StudioIcon name="play" size={16} />{action.name}</button>
      {/each}
      {#if actionsWarning}<p class="muted-hint">Một số thao tác của nguồn chưa mở được.</p>{/if}
    </details>
  {/if}
  <div class="dialog-actions inspector-footer">
    <button class="button primary icon-label" type="button" onclick={saveConfigSubmit} disabled={isBusy || configPending || !configTarget}>
      <StudioIcon name="check" size={18} />{busy === 'save-config' ? 'Đang lưu…' : 'Lưu cài đặt'}
    </button>
  </div>
</dialog>

<dialog bind:this={actionDialog} aria-labelledby="source-action-title" oncancel={event => { if (actionPending) event.preventDefault(); }}>
  <h3 id="source-action-title">{selectedAction?.name ?? 'Thao tác của nguồn'}</h3>
  {#if selectedAction?.description}<p>{selectedAction.description}</p>{/if}
  {#if actionPending}<Skeleton count={2} />{/if}
  <div class="dialog-actions">
    <BackButton disabled={actionPending} onclick={() => actionDialog.close()} />
    <button class="button primary" type="button" disabled={actionPending} onclick={runSourceAction}>Bắt đầu</button>
  </div>
</dialog>

{#if readerPage === 'history'}
  <BackButton onclick={goBack} label="Về nguồn vBook" />
  <ReaderHistory {active} sources={snapshot?.installed} onOpen={resumeOnline} onAdd={addHistoryBook} onDownload={entry => resumeOnline(entry, 'download')} />
{/if}

<dialog class="reader-toc-dialog" bind:this={chapterToc} onclose={() => { chapterTocOpen = false; }} aria-labelledby="online-toc-title">
  <header class="toc-title">
    <h2 id="online-toc-title">Mục lục <span class="num">{chapterChoices.length}</span></h2>
    {#if canDownload && readable.some(canDownloadChapter)}
      <button class="studio-icon-btn" type="button" aria-label="Tải chương" title="Tải chương"
        disabled={exploreBusy || batchBusy} onclick={() => { chapterToc.close(); openDownload(); }}><StudioIcon name="download" size={18} /></button>
    {/if}
    <button class="studio-icon-btn" type="button" aria-label="Đóng mục lục" title="Đóng mục lục"
      onclick={() => chapterToc.close()}><StudioIcon name="close" size={19} /></button>
  </header>
  {#if exploreDetail}
    <button class="toc-book-link" type="button" onclick={showChapterBook} aria-label={'Thông tin ' + exploreDetail.name}>
      <span><BookCover title={exploreDetail.name} url={exploreDetail.cover} referer={currentBookUrl()} extensionId={exploreTarget?.id} /></span>
      <span><strong>{displayed(exploreDetail.name)}</strong><small>{translatedAuthors.get(exploreDetail.author) ?? exploreDetail.author}</small></span>
      <StudioIcon name="chevron" size={16} />
    </button>
  {/if}
  <input type="search" aria-label="Tìm chương" placeholder="Tìm tên hoặc số chương…"
    bind:value={tocSearch} oninput={() => { tocPage = 0; }} />
  <ul class="online-toc-rows">
    {#each tocWindow as { chapter, section }, index (chapter.index)}
      {#if section && (index === 0 || tocWindow[index - 1].section?.index !== section.index)}
        <li class="toc-volume-label downloadable-toc-row"><strong>{displayed(section.name)}</strong>{@render volumeDownload(section)}</li>
      {/if}
      <li class="downloadable-toc-row">
        <button type="button" class="explore-item-btn" class:visited={tocVisits.has(chapter.url)} aria-current={openedChapter === chapter.index ? 'true' : undefined}
          disabled={!chapter.url}
          onclick={() => { chapterToc.close(); if (exploreChap?.kind === 'media_tracks') playEpisode(chapter); else void openExploreChap(chapter); }}>
          {#if titlePositions.has(chapter.index)}<small>{titlePositions.get(chapter.index)}</small>{/if}
          <span class="toc-chapter-text">
            <strong title={displayed(chapter.name)}>{displayed(chapter.name)}</strong>
            {#if chapterTocOpen}<TocVisit book={quickBookKey()} chapter={chapter.url} kind={exploreDetail?.detail_type || exploreTarget?.ext_type}
              visit={tocVisits.get(chapter.url)} declared={chapter.words} />{/if}
            {#if chapter.description}<small class="toc-description" title={displayed(chapter.description)}>{displayed(chapter.description)}</small>{/if}
          </span>
          {#if chapter.pay}<small class="chapter-vip" aria-label="Chương VIP" title="Chương VIP"><StudioIcon name="crown" size={15} /></small>{/if}
        </button>
        {@render chapterDownload(chapter)}
      </li>
    {:else}
      <li class="muted-hint">Chưa tìm thấy chương phù hợp.</li>
    {/each}
  </ul>
  {#if tocPageCount > 1}
    <footer class="toc-page-controls">
      <BackButton label="Trang trước" disabled={tocPage === 0} onclick={() => { tocPage -= 1; }} />
      <span>{tocPage + 1} / {tocPageCount}</span>
      <button class="studio-icon-btn" type="button" aria-label="Trang sau" title="Trang sau"
        disabled={tocPage + 1 >= tocPageCount} onclick={() => { tocPage += 1; }}><StudioIcon name="chevron" /></button>
    </footer>
  {/if}
</dialog>

<BookCategoryDialog bind:this={categoryDialog} />
<ReaderExportDialog bind:this={exportDialog} />

<dialog bind:this={downloadDialog} aria-labelledby="download-book-title">
  <h2 id="download-book-title">Tải để đọc ngoại tuyến</h2>
  <form class="download-book-form" onsubmit={submitDownload}>
      {#if downloadVolume !== undefined}
        <p class="download-scope">{volumes.find(group => group.section?.index === downloadVolume)?.section?.name}</p>
      {/if}
      {#if hasCurrentDownloadChapter && downloadVolume === undefined && downloadPreset !== 'custom'}
        <label class="download-from"><input type="checkbox" bind:checked={downloadFromCurrent} /> Từ chương đang xem</label>
      {/if}
      <fieldset class="download-presets">
        <legend>Số chương</legend>
        {#each [['one', '1 chương'], ['10', '10 chương'], ['20', '20 chương'], ['50', '50 chương'], ['all', 'Tất cả'], ['custom', 'Tùy chỉnh']] as [value, label]}
          <label><input type="radio" name="download-preset" {value} bind:group={downloadPreset} /><span>{label}</span></label>
        {/each}
      </fieldset>
    {#if downloadPreset === 'custom'}
      <fieldset class="toc-range">
        <legend>Phạm vi chương</legend>
        <label>Từ chương <input type="number" min="1" max={titleRows.length} bind:value={downloadFirst} required /></label>
        <label>Đến chương <input type="number" min="1" max={titleRows.length} bind:value={downloadLast} required /></label>
      </fieldset>
    {/if}
    <small class="muted-hint" aria-live="polite">{pickedDownloads.length} chương được chọn</small>
    <div class="dialog-actions">
      <button type="button" class="button" onclick={() => downloadDialog.close()}>Hủy</button>
      <button type="submit" class="button primary" disabled={!pickedDownloads.length || batchBusy}>Thêm vào hàng đợi</button>
    </div>
  </form>
</dialog>

<dialog bind:this={unsaveDialog} aria-labelledby="unsave-book-title">
  <h2 id="unsave-book-title">Xóa truyện khỏi máy?</h2>
  <p>{exploreDetail?.name || exploreTarget?.name}</p>
  <p>Mục lục, chương tải xuống và ảnh đã lưu của truyện sẽ bị xóa.</p>
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => unsaveDialog.close()}>Giữ lại</button>
    <button type="button" class="button primary" onclick={() => { unsaveDialog.close(); void changeOnlineShelf(true); }}>Gỡ truyện</button>
  </div>
</dialog>

<svelte:window onkeydown={readerKeys} />
<svelte:document onselectionchange={captureChapterSelection} />

<ChapterEditDialog bind:this={chapterEditor} save={saveOnlineChapter} />

<dialog class="online-reader-settings" bind:this={chapterOptions} aria-labelledby="online-reader-options-title">
  <h2 id="online-reader-options-title">Tùy chọn đọc</h2>
  <ReaderDisplayFields comic={exploreChap?.kind === 'comic'} />
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => (exploreChap?.kind === 'comic' ? comicPrefs : readerPrefs).set({ ...defaultReaderPrefs })}>Mặc định</button>
    <button class="button primary" type="button" onclick={() => chapterOptions.close()}>Xong</button>
  </div>
</dialog>

<QuickTermEditor bind:this={quickTermEditor} />
<ReaderTextTools bind:this={textTools} />
<ReaderAiChat bind:this={readerAiChat} />

<dialog bind:this={chapterTools} class="chapter-tools" aria-labelledby="chapter-tools-title">
  <h2 id="chapter-tools-title">Thao tác chương</h2>
  {#if exploreChap}
    <button class="button icon-label" type="button" onclick={openReaderAi}>
      <StudioIcon name="chat" size={17} /> Hỏi AI
    </button>
  {/if}
  {#if exploreChap?.kind === 'novel'}
    <button class="button icon-label" type="button" onclick={() => {
      chapterTools.close();
      if (exploreChap?.kind === 'novel') chapterEditor.open({ title: chapterTitle, text: unfilteredChapter }, chapterEdited);
    }}><StudioIcon name="edit" size={17} /> Sửa chương</button>
    <button class="button icon-label" type="button" disabled={quickPending} onclick={() => {
      chapterTools.close();
      if (quickVisible) quickVisible = false;
      else if (exploreChap?.kind === 'novel') void showQuickTranslation(exploreChap);
    }}><StudioIcon name="translate" size={17} /> {quickVisible ? 'Xem nguyên văn' : 'Dịch QT'}</button>
    <button class="button icon-label" type="button" onclick={() => { chapterTools.close(); openReaderTextTools('search'); }}>
      <StudioIcon name="search" size={17} /> Nguyên văn và quy tắc
    </button>
    <button class="button icon-label" type="button" onclick={() => {
      chapterTools.close();
      if (externalTranslation) openReaderTextTools('replace');
      else openQuickTerm(nameEngine);
    }}>
      <StudioIcon name="edit" size={17} /> {externalTranslation ? 'Sửa từ' : 'Sửa tên'}
    </button>
  {/if}
  {#if !savedOnline && exploreChap}
    <button class="button icon-label" type="button" disabled={shelfBusy} onclick={() => {
      chapterTools.close(); void changeOnlineShelf();
    }}><StudioIcon name="bookmark" size={17} /> Thêm vào thư viện</button>
  {/if}
  {#if chapterUrl}
    <button class="button icon-label" type="button" onclick={() => {
      chapterTools.close(); void openExploreChap(currentChapterRow(), undefined, true);
    }}><StudioIcon name="refresh" size={17} /> Tải lại chương</button>
  {/if}
  {#if exploreTarget?.source}
    <button class="button icon-label" type="button" onclick={async () => {
      chapterTools.close(); await fullscreen.set(false); if (!fullscreen.enabled) openSourceWebsite();
    }}><StudioIcon name="external" size={17} /> Trang nguồn</button>
  {/if}
  <div class="dialog-actions"><button class="button" type="button" onclick={() => chapterTools.close()}>Đóng</button></div>
</dialog>

{#snippet bookText(title: string, text: string, id: string)}
  <section class="book-info">
    <h2>{title}</h2>
    {#if text.length > 420 && id === 'vbook-detail-text'}
      <details class="long-book-detail">
        <summary>Xem chi tiết</summary>
        <p class="book-description">{text}</p>
      </details>
    {:else}
      <p {id} class="book-description"
        class:description-preview={text.length > 420 && !descriptionExpanded}>{text}</p>
      {#if text.length > 420}
        <button type="button" class="mini-btn" aria-expanded={descriptionExpanded}
          aria-controls={id} onclick={() => { descriptionExpanded = !descriptionExpanded; }}>
          {descriptionExpanded ? 'Thu gọn' : 'Đọc tiếp'}
        </button>
      {/if}
    {/if}
  </section>
{/snippet}

{#snippet relatedGroup(title: string, sources: VBookListSource[])}
  {#if sources.length}
    <section class="book-info">
      <h2>{title}</h2>
      <div class="detail-links">
        {#each sources as source}
          <button class="mini-btn" type="button" disabled={exploreBusy || batchBusy} onclick={() => openRelated(source)}>{displayed(source.title) || title}</button>
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet readerTranslate()}
  <ReaderTranslateButton {active} extension={exploreTarget?.id}
    scopeBook={exploreTarget && JSON.stringify([exploreTarget.id, currentBookUrl()]) || ''}
    chapterIdentity={readerPage === 'chapter' ? chapterUrl : ''}
    sourceLanguage={readerSourceLanguage} text={readerText}
    onPending={stage => { translatingReader = stage; if (!stage) finishReaderTranslation(); }} tocText={readerTocText} titles={bookTitleText} authors={authorText} fallbackQT={quickVisible}
    kind={readerPage === 'chapter' ? 'chapterContent' : 'detail'}
    onResult={(values, engine, settings) => {
      translatedText = values;
      selectedTranslation = settings;
      selectedEngine = engine ?? '';
      if (values.has(chapterOriginal) && translationEditRatio !== null) {
        const ratio = translationEditRatio;
        const chapter = exploreChap;
        translationEditRatio = null;
        void tick().then(() => { if (chapter === exploreChap) restoreSelectionScroll(ratio); });
      }
    }} onAuthors={values => { translatedAuthors = values; }}
    onOriginal={() => { quickVisible = false; }} />
{/snippet}

{#snippet bookSourceFailure(title: string)}
  <div class="reader-source-empty" role="status">
    <StudioIcon name="warning" size={24} />
    <strong>{title}</strong>
    {#if exploreTarget?.source}
      <button type="button" class="button icon-label" onclick={openSourceWebsite}>
        <StudioIcon name="external" size={16} /> Trang nguồn
      </button>
    {/if}
  </div>
{/snippet}

{#snippet chapterDownload(chapter: VBookTocItem)}
  {#if canDownload && canDownloadChapter(chapter)}
    <button type="button" class="studio-icon-btn toc-download" title={'Tải ' + chapter.name}
      aria-label={'Tải ' + chapter.name} disabled={exploreBusy || batchBusy} onclick={() => downloadFromToc(chapter)}>
      <StudioIcon name="download" size={17} />
    </button>
  {/if}
{/snippet}

{#snippet volumeDownload(section: VBookTocItem)}
  {#if canDownload && volumes.find(group => group.section?.index === section.index)?.chapters.some(canDownloadChapter)}
    <button type="button" class="studio-icon-btn toc-download" title={'Tải ' + section.name}
      aria-label={'Tải ' + section.name} disabled={exploreBusy || batchBusy} onclick={() => downloadFromToc(undefined, section)}>
      <StudioIcon name="download" size={17} />
    </button>
  {/if}
{/snippet}

{#snippet bookChapters(chapters: VBookTocItem[])}
  <ul class="explore-list">
          {#each chapters as ch (ch.index)}
            <li class="downloadable-toc-row">
              <button
                type="button"
                class="explore-item-btn"
                onclick={() => openExploreChap(ch)}
                disabled={exploreBusy || batchBusy || !ch.url}
              >
                <span class="toc-chapter-text">
                <strong title={ch.name}>
                  {#if titlePositions.has(ch.index)}
                    <small class="toc-position">{titlePositions.get(ch.index)}.</small>
                  {/if}
                  {displayed(ch.name)}
                </strong>
                {#if ch.description}<small class="toc-description" title={ch.description}>{displayed(ch.description)}</small>{/if}
                </span>
                {#if ch.pay}<span class="chapter-vip" aria-label="Chương VIP" title="Chương VIP"><StudioIcon name="crown" size={15} /></span>{/if}
              </button>
              {@render chapterDownload(ch)}
            </li>
          {/each}
        </ul>
{/snippet}

{#if (readerPage === 'extension' || readerPage === 'book' || readerPage === 'chapter' || readerPage === 'press') && exploreTarget}
<section class="vbook-reader-page" class:has-book-actions={readerPage === 'book' && Boolean(exploreDetail || exploreToc.length)}>
  {#if readerPage === 'book' || readerPage === 'extension'}
  <header class="reader-page-header">
    <BackButton onclick={goBack} disabled={batchBusy || exploreBusy} />
    <h1 tabindex="-1" bind:this={readerPageHeading}>{readerPage === 'book' ? displayed(exploreDetail?.name || exploreTarget.name) : (currentBrowse?.list ? relatedValues?.get(currentBrowse.list.title) ?? (pendingRelated ? '…' : currentBrowse.list.title) : exploreTarget.name)}</h1>
    {#if readerPage === 'book'}
      {@render readerTranslate()}
      <details class="source-overflow">
        <summary class="studio-icon-btn" title="Thao tác truyện" aria-label="Thao tác truyện">
          <StudioIcon name="more" size={19} />
        </summary>
        <div class="source-menu">
          <button type="button" class="icon-label" disabled={!detailAddress} onclick={event => {
            event.currentTarget.closest('details')!.open = false;
            if (exploreTarget && detailAddress) {
              void vbookOpenWebsite(exploreTarget.id, undefined, detailAddress).catch(cause => toast('error', String(cause)));
            }
          }}><StudioIcon name="external" size={17} /> Trang nguồn</button>
          <button type="button" class="icon-label" disabled={!detailAddress} onclick={event => {
            event.currentTarget.closest('details')!.open = false;
            void detailShare();
          }}><StudioIcon name="link" size={17} /> Chia sẻ</button>
        </div>
      </details>
    {/if}
    {#if readerPage === 'extension'}
      {#if currentBrowse?.list}
        {#key browseId}
          {@const id = currentBrowse.id}
          <ReaderTranslateButton {active} extension={exploreTarget.id} sourceLanguage={exploreTarget.locale}
            scopeBook={currentBrowse.bookScope} text={relatedInputs?.id === id ? relatedInputs.text : []} kind="discovery" stickyOnce
            onPending={pending => { pendingRelated = pending; }}
            onResult={values => { relatedDisplay = { id, values }; }} />
        {/key}
      {/if}
      <button type="button" class="studio-icon-btn" aria-label="Cài đặt nguồn" title="Cài đặt nguồn"
        onclick={() => exploreTarget && openConfigDialog(exploreTarget)}><StudioIcon name="settings" size={19} /></button>
    {/if}
  </header>
  {/if}
  {#if readerPage === 'book' && !exploreDetail && (bookLoadError || tocLoadError)}
    {@render bookSourceFailure('Không mở được truyện')}
  {/if}

  {#each browseFrames as frame (frame.id)}
    {@const visible = readerPage === 'extension' && browseId === frame.id}
    <div hidden={!visible}>
      <VBookSourceBrowser extension={frame.extension} blocked={exploreBusy || batchBusy} active={visible}
        onOpen={openExploreItem} onShort={openShort} onOpenWebsite={openSourceWebsite} initialList={frame.list} relatedTranslations={visible ? relatedValues : undefined} relatedPending={visible && pendingRelated}
        onRelatedText={text => { if (visible) relatedInputs = { id: frame.id, text }; }} bind:this={frame.browser} />
    </div>
  {/each}

  {#if readerPage === 'extension'}
    {#if !['home','explore','genre','search'].some(key => exploreTarget?.scripts[key]) && !currentBrowse?.list}
      <button type="button" class="button icon-label" onclick={() => { urlMatches = []; urlDialog.showModal(); }}>
        <StudioIcon name="link" size={17} /> Mở link truyện
      </button>
    {/if}
  {:else if readerPage === 'press' && pressVisit}
    {#key pressVisit.url}
      <VBookPressReader extension={exploreTarget} visit={pressVisit} {active} onBack={goBack}
        onMetadata={(visit, extension) => savePressVisit(visit, extension)} />
    {/key}
  {:else if readerPage === 'book'}
    {#if exploreDetail || exploreToc.length}
            <div class="book-actions" role="group" aria-label="Thao tác truyện">
              <button class="button primary icon-label" type="button" disabled={shelfBusy || exploreBusy}
                onclick={() => savedOnline ? unsaveDialog.showModal() : changeOnlineShelf()}>
                <StudioIcon name={savedOnline ? 'check' : 'plus'} size={16} />
                <span>{savedOnline ? 'Đã lưu' : 'Thêm thư viện'}</span>
              </button>
              {#if canDownload && titleRows.length}
                {#if batchBusy}
                  <button class="button icon-label" type="button" onclick={cancelBatchDownload}>
                    <StudioIcon name="close" size={16} /><span>Hủy tải</span>
                  </button>
                {:else}
                  <button class="button icon-label" type="button" disabled={exploreBusy || !readable.length} onclick={() => openDownload()}>
                    <StudioIcon name="download" size={16} /><span>Tải xuống</span>
                  </button>
                  <button class="studio-icon-btn" type="button" title="Xuất sách" aria-label="Xuất sách"
                    disabled={exploreBusy || !readable.length} onclick={openExport}><StudioIcon name="archive" size={18} /></button>
                {/if}
              {/if}
            </div>
    {/if}
    <div class="book-layout" class:paired={Boolean((exploreDetail || detailPending) && exploreTarget.scripts.toc)}>
      {#if detailPending}
        <div class="detail-box detail-placeholder" aria-busy="true">
          <div class="detail-hero">
            <div class="detail-cover"><div class="skeleton-block cover-placeholder" aria-hidden="true"></div></div>
            <div class="detail-meta"><Skeleton count={4} /></div>
          </div>
        </div>
      {:else if exploreDetail}
        {@const book = exploreDetail}
        <div class="detail-box">
          <div class="detail-hero">
            <div class="detail-cover"><BookCoverMenu title={book.name} url={book.cover} referer={detailAddress || exploreTarget.source} extensionId={exploreTarget.id} /></div>
            <dl class="detail-meta">
              {#if book.author}<div><dt>Tác giả</dt><dd>{translatedAuthors.get(book.author) ?? (translatingReader && /\p{Script=Han}/u.test(book.author) ? '…' : book.author)}</dd></div>{/if}
              {#if book.format}<div><dt>Định dạng</dt><dd>{book.format}</dd></div>{/if}
              {#if book.ongoing !== null}<div><dt>Trạng thái</dt><dd>{book.ongoing ? 'Đang cập nhật' : 'Đã hoàn thành'}</dd></div>{/if}
              <div><dt>Nguồn</dt><dd>{exploreTarget.name}</dd></div>
            </dl>
          </div>
          {#if book.description.trim()}
            {@render bookText('Giới thiệu', displayed(book.description), 'vbook-description')}
          {/if}
          {#if book.detail_text.trim() && book.detail_text.trim() !== book.description.trim()}
            {@render bookText('Thông tin chi tiết', displayed(book.detail_text), 'vbook-detail-text')}
          {/if}
          {#if book.genre_sources.length || book.genres.length}
            <section class="book-info">
              <h2>Thể loại</h2>
              <div class="detail-links">
                {#each book.genre_sources as source}
                  <button class="mini-btn" type="button" disabled={exploreBusy || batchBusy} onclick={() => openRelated(source)}>{displayed(source.title) || 'Thể loại'}</button>
                {/each}
                {#each book.genres.filter(genre => !book.genre_sources.some(source => source.title === genre)) as genre}
                  <span class="genre-tag">{displayed(genre)}</span>
                {/each}
              </div>
            </section>
          {/if}
          {@render relatedGroup('Truyện gợi ý', book.suggestions)}
          {@render relatedGroup('Đánh giá', book.reviews)}
          {#if book.comments.length || commentSource}
            <section class="book-info">
              <h2>Bình luận</h2>
              <div class="detail-links">
                {#each book.comments as source}
                  <button class="mini-btn" type="button" aria-pressed={commentSource === source}
                    onclick={() => openComments(source)}>{displayed(source.title) || 'Xem bình luận'}</button>
                {/each}
              </div>
              {#if commentSource}
                {#key commentSource}
                  <VBookComments extensionId={exploreTarget.id} source={commentSource} referer={currentBookUrl()} translations={translatedText} onText={text => { translatedComments = text; }} onClose={() => commentSource = null} />
                {/key}
              {/if}
            </section>
          {/if}
        </div>
      {/if}

      <div class="book-sections">
        {#if offlineBook?.chapters.length}
          <div class="offline-status">
            <span>Đã tải {offlineBook.chapters.length} chương</span>
            {#if offlineView}<button type="button" class="button subtle" disabled={exploreBusy || batchBusy}
              onclick={() => loadExploreBookByUrl(bookAddress)}>Mở mục lục online</button>{/if}
          </div>
        {/if}
      {#if exploreTarget?.scripts.toc}
      <div class="toc-title">
        <h2>Mục lục {#if !tocPending}<span class="num">{volumes.reduce((total, group) => total + group.chapters.length, 0)}</span>{/if}</h2>
        <button class="studio-icon-btn" type="button" aria-label="Cập nhật mục lục" title="Cập nhật mục lục"
          disabled={exploreBusy || batchBusy} onclick={refreshBookToc}><StudioIcon name="refresh" size={18} /></button>
      </div>
      {#if tocPending}
        <div class="toc-placeholder" role="status" aria-label="Đang tải mục lục">
          {#each Array.from({ length: 7 }) as _, index}
            <div class="toc-placeholder-row" aria-hidden="true">
              <span class="skeleton-block" style:--line-width={52 - index % 3 * 8 + '%'}></span>
            </div>
          {/each}
        </div>
      {:else if !exploreToc.length}
        {#if exploreDetail || (!bookLoadError && !tocLoadError)}
          {@render bookSourceFailure(tocLoadError ? 'Không tải được mục lục' : 'Nguồn chưa có chương')}
        {/if}
      {:else}
        {#if tocLoadError}{@render bookSourceFailure('Không cập nhật được mục lục')}{/if}
        <div class="toc-tools">
          <input type="search" aria-label="Tìm trong mục lục" placeholder="Tìm tên, số hoặc mô tả chương…" bind:value={bookTocSearch} />
          <button class="studio-icon-btn" type="button" aria-label="Đảo thứ tự mục lục" title="Đảo thứ tự mục lục"
            aria-pressed={bookTocReversed} onclick={() => { bookTocReversed = !bookTocReversed; }}>
            <StudioIcon name="sort" size={18} />
          </button>
        </div>
        {#if titleRows.length > 0}
          <details class="toc-titles">
            <summary>Chọn phạm vi chương</summary>
            <form class="toc-range" onsubmit={useChapterTitles}>
              <label>
                Từ mục
                <input type="number" min="1" max={titleRows.length} bind:value={firstTitle} required />
              </label>
              <label>
                Đến mục
                <input type="number" min="1" max={titleRows.length} bind:value={lastTitle} required />
              </label>
              {#if onUseTitles}
                <button class="mini-btn" type="submit" disabled={!canUseTitles || parentBusy || exploreBusy || batchBusy}>
                  Sang Đổi tên
                </button>
              {/if}
              {#if onSendTitlesToTextOps}
                <button
                  id="vbook-textops-titles-btn"
                  class="mini-btn"
                  type="button"
                  onclick={sendTitlesToTextOps}
                  disabled={!canUseTitles || parentBusy || exploreBusy || batchBusy}
                >
                  Sang Xử lý văn bản
                </button>
              {/if}
              <button
                id="vbook-copy-titles-btn"
                class="mini-btn"
                type="button"
                onclick={copyChapterTitles}
                disabled={!canUseTitles || exploreBusy || batchBusy}
              >
                Sao chép tiêu đề
              </button>
            </form>
          </details>
        {/if}
            {#if batchProgress}
              <div class="batch-progress-box">
                <progress class="batch-progress" value={batchProgress.completed} max={Math.max(1, batchProgress.total)}></progress>
                <div class="batch-progress-meta num">
                  <span>{batchProgress.completed}/{batchProgress.total} chương ({batchProgress.succeeded} đạt, {batchProgress.failed} lỗi)</span>
                  <span>{batchProgress.cancelled ? 'Đã hủy' : batchProgress.current_title}</span>
                </div>
              </div>
            {/if}
                        {#if batchResult && batchResult.failed > 0}
              <p class="muted-hint">Có {batchResult.failed} chương không tải được.</p>
            {/if}
        {#each displayedVolumes as { section, chapters } (section?.index ?? -1)}
          {#if section}
            <div class="toc-volume volume-with-download">
              <details open>
                <summary><strong>{displayed(section.name)}</strong><small class="num">{chapters.length}</small></summary>
                {@render bookChapters(chapters)}
              </details>
              {@render volumeDownload(section)}
            </div>
          {:else}
            {@render bookChapters(chapters)}
          {/if}
        {:else}
          <p class="muted-hint">Không tìm thấy chương phù hợp.</p>
        {/each}
      {/if}

      {/if}
      </div>
    </div>
  {:else}
    {@const canFullscreen = exploreChap?.kind === 'novel' || exploreChap?.kind === 'comic'}
    <div class="online-reader reader-paper" class:reader-immersive={fullscreen.enabled} class:short-reader={shortMode} class:media-reader={exploreChap?.kind === 'media_tracks'} class:video-reader={exploreChap?.kind === 'media_tracks' && exploreChap.media_kind !== 'audio'}
          data-paper={comicAppearance.paper} data-width={comicAppearance.width} data-font={comicAppearance.font}
    data-fullscreen-scrollbar={comicAppearance.fullscreenScrollbar}
    style:--reader-weight={comicAppearance.weight} style:--reader-letter-spacing={comicAppearance.letterSpacing + 'px'}
    style:--reader-page-gutter={comicAppearance.gutter + 'px'}
      style:--reader-size={comicAppearance.size + 'px'} style:--reader-spacing={comicAppearance.line}
      style:--reader-align={comicAppearance.align} style:--reader-paragraph-gap={comicAppearance.paragraph + 'em'}
      style:--reader-indent={comicAppearance.indent + 'em'}>
      {#if fullscreen.enabled && !fullscreen.controls && comicAppearance.miniHeader}
        <ReaderMiniHeader chapter={displayed(chapterTitle)} />
      {/if}
      {#if canFullscreen && fullscreen.enabled && !fullscreen.controls && comicAppearance.miniFooter}
        <ReaderProgress chapter={bookChapterIndex + 1} total={progressChapters.length} page={paging.page}
          pages={paging.pages} percent={wholeProgress} immersive />
      {/if}
      <header class="chapter-toolbar" hidden={fullscreen.enabled && !fullscreen.controls}
        inert={fullscreen.enabled && !fullscreen.controls}>
        <BackButton onclick={backFromChapter} disabled={batchBusy || exploreBusy} />
        <div class="chapter-identity">
          {#if exploreDetail?.name}<small title={displayed(exploreDetail.name)}>{displayed(exploreDetail.name)}</small>{/if}
          <h1 tabindex="-1" bind:this={readerPageHeading} title={displayed(chapterTitle)}>{displayed(chapterTitle)}</h1>
        </div>
        <nav class="chapter-buttons" aria-label="Điều khiển chương">
          <button class="studio-icon-btn chapter-prev" type="button" title="Chương trước" aria-label="Chương trước"
            disabled={exploreBusy || chapterPosition <= 0} onclick={() => openExploreChap(readable[chapterPosition - 1])}>
            <StudioIcon name="chevron" size={18} />
          </button>
          <button class="studio-icon-btn chapter-next" type="button" title="Chương sau" aria-label="Chương sau"
            disabled={exploreBusy || chapterPosition < 0 || chapterPosition + 1 >= readable.length} onclick={() => openExploreChap(readable[chapterPosition + 1])}>
            <StudioIcon name="chevron" size={18} />
          </button>
          {#if exploreChap?.kind === 'novel'}
            <button type="button" class="studio-icon-btn" title="Nghe truyện" aria-label="Nghe truyện" disabled={exploreBusy}
              onclick={() => listenToBook()}><StudioIcon name="headphones" size={19} /></button>
          {/if}
          {#if exploreToc.length}
            <button class="studio-icon-btn" type="button" title="Mục lục" aria-label="Mục lục" disabled={exploreBusy} onclick={openChapterToc}>
              <StudioIcon name="list" size={18} />
            </button>
          {/if}
          {#if canFullscreen || fullscreen.enabled}
            <button class="studio-icon-btn" type="button" title="Tùy chọn đọc" aria-label="Tùy chọn đọc" onclick={() => chapterOptions.showModal()}>
              <StudioIcon name="sliders" size={18} />
            </button>
            <button class="studio-icon-btn" type="button" title={fullscreen.enabled ? 'Thoát toàn màn hình (Esc)' : 'Toàn màn hình (F11)'}
              aria-label={fullscreen.enabled ? 'Thoát toàn màn hình' : 'Toàn màn hình'} disabled={fullscreen.busy}
              onclick={() => fullscreen.set(!fullscreen.enabled)}>
              <StudioIcon name={fullscreen.enabled ? 'shrink' : 'fullscreen'} size={18} />
            </button>
          {/if}
          {#if exploreChap?.kind === 'comic'}
            <button class="studio-icon-btn" type="button" title="Dịch ảnh truyện tranh" aria-label="Dịch ảnh truyện tranh"
              onclick={() => comicReader?.openSettings()}><StudioIcon name="translate" size={20} /></button>
          {:else}
            {@render readerTranslate()}
          {/if}
          <button class="studio-icon-btn" type="button" title="Thao tác chương" aria-label="Thao tác chương" disabled={exploreBusy} onclick={() => chapterTools.showModal()}>
            <StudioIcon name="more" size={18} />
          </button>
        </nav>
      </header>

      {#if active && onlineSelection && onlineParagraphs}
        <ReaderSelectionToolbar selected={onlineSelection} container={onlineParagraphs} external={externalTranslation}
          onEdit={() => externalTranslation ? openReaderTextTools('replace', true) : openQuickTerm(nameEngine)}
          onDismiss={dismissSelection} onListen={() => { const offset = onlineSelection?.start; dismissSelection(); listenToBook(offset); }}
          onTools={tool => openReaderTextTools(tool, true)} engine={nameEngine === 'qt' ? 'QT' : 'Dịch Ngay'} />
      {/if}

      {#if shortMode}
        <div class="short-tools" aria-label="Video ngắn">
          <strong class="num">{shortFeed ? shortFeed.current + 1 : Math.max(1, chapterPosition + 1)} / {shortFeed?.items.length ?? readable.length}</strong>
          <button class="studio-icon-btn" type="button" aria-label="Video trước" title="Video trước"
            disabled={exploreBusy || (shortFeed?.current ?? chapterPosition) <= 0} onclick={() => stepShort(-1)}>
            <StudioIcon name="sort" size={17} />
          </button>
          <button class="studio-icon-btn" type="button" aria-label="Video sau" title="Video sau"
            disabled={exploreBusy || (shortFeed ? shortFeed.exhausted && shortFeed.current + 1 >= shortFeed.items.length : chapterPosition + 1 >= readable.length)}
            onclick={() => stepShort(1)}><StudioIcon name="chevron" size={17} /></button>
          <button class="studio-icon-btn" type="button" aria-label="Lưu video" title="Lưu video" disabled={shelfBusy || exploreBusy || savedOnline} onclick={saveShort}>
            <StudioIcon name={savedOnline ? 'check' : 'bookmark'} size={18} />
          </button>
          <button class="studio-icon-btn" type="button" aria-label="Chi tiết video" title="Chi tiết video" disabled={exploreBusy} onclick={openShortDetails}>
            <StudioIcon name="info" size={18} />
          </button>
        </div>
      {/if}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Keyboard invokes fullscreen controls from the window handler.) -->
      <section class="online-reading-body reader-scrollbar" aria-label="Nội dung chương" tabindex="0"
        bind:this={readingBody} use:paging.observe onscroll={trackReadingScroll} onclick={paging.tap}
        data-page-mode={canFullscreen ? comicAppearance.pageMode : undefined}
        data-comic-paged={exploreChap?.kind === 'comic' && comicAppearance.pageMode === 'paged'}
        data-reader-swipe={canFullscreen && comicAppearance.swipePage}
        onwheel={wheelShort}
        ontouchstart={event => shortMode ? swipeShort(event) : paging.swipe(event)}
        ontouchend={event => shortMode ? swipeShort(event) : paging.swipe(event)}
        ontouchcancel={paging.swipe}
        onpointerup={captureChapterSelection} onkeyup={captureChapterSelection}>
        {#if exploreBusy && !exploreChap}
          <ReaderLoading />
        {:else if chapterIssue && exploreChap?.kind !== 'media_tracks'}
          <div class="chapter-unavailable" role="alert">
            <StudioIcon name="warning" size={27} />
            <h2>Không mở được chương</h2>
            <p>{chapterIssue}</p>
            {#if exploreTarget.source}
              <button type="button" class="button icon-label" onclick={async () => {
                await fullscreen.set(false);
                if (!fullscreen.enabled) openSourceWebsite();
              }}><StudioIcon name="external" size={17} /> Trang nguồn</button>
            {/if}
          </div>
        {/if}

        {#if exploreChap && (!chapterIssue || exploreChap.kind === 'media_tracks')}
          {#if exploreChap.kind === 'novel'}
            <article class="chapter-prose reader-prose" aria-busy={quickPending}>
              {#if isAwaitingTranslation(chapterOriginal) || quickPending && quickText === null && !translatedText.has(chapterOriginal)}
                <ReaderLoading message="Đang dịch chương" />
              {:else}
              <div bind:this={onlineParagraphs}><ReaderParagraphs text={chapterDisplay} anchor={listeningAnchor(quickBookKey(), chapterUrl)} {active} /></div>
              {/if}
              {#if chapterComments.length && (!fullscreen.enabled || fullscreen.controls)}
                <div class="detail-links">
                  {#each chapterComments as source}
                    <button class="mini-btn" type="button" onclick={() => openComments(source)}>{source.title}</button>
                  {/each}
                </div>
              {/if}
            </article>
          {:else if exploreChap.kind === 'comic'}
            {#key chapterUrl}
              <VBookComicReader onReady={() => chapterReady()} bind:this={comicReader} {active} extensionId={exploreTarget.id} {chapterUrl} {chapterTitle} bookTitle={activeBookTitle}
                bookUrl={currentBookUrl()} bookKey={quickBookKey()} locale={exploreTarget.locale} images={exploreChap.images}
                controls={!fullscreen.enabled || fullscreen.controls} />
            {/key}
          {:else if exploreChap.kind === 'media_tracks'}
            <div class="online-media-slot" bind:this={mediaSlot}></div>
          {/if}
        {/if}
        {#if commentSource && (!fullscreen.enabled || fullscreen.controls)}
          {#key commentSource}
            <VBookComments extensionId={exploreTarget.id} source={commentSource} referer={chapterUrl} translations={translatedText} onText={text => { translatedComments = text; }} onClose={() => commentSource = null} />
          {/key}
        {/if}
      </section>

      {#if (exploreChap?.kind === 'novel' || exploreChap?.kind === 'comic') && readable.length > 0 && (!fullscreen.enabled || fullscreen.controls)}
        <footer class="chapter-footer">
          <button class="button subtle icon-label" type="button" disabled={exploreBusy || chapterPosition <= 0}
            onclick={() => openExploreChap(readable[chapterPosition - 1])}>
            <StudioIcon name="back" size={16} /><span>Trước</span>
          </button>
          <ReaderProgress chapter={bookChapterIndex + 1} total={progressChapters.length}
            page={paging.page} pages={paging.pages} percent={wholeProgress} />
          <button class="button primary icon-label" type="button" disabled={exploreBusy || chapterPosition < 0 || chapterPosition + 1 >= readable.length}
            onclick={() => openExploreChap(readable[chapterPosition + 1])}>
            <span>Sau</span><StudioIcon name="forward_nav" size={16} />
          </button>
        </footer>
      {/if}
    </div>
  {/if}

</section>
{/if}

{#if readerPage === 'engine'}
<section id="vbook-engine-page" class="vbook-reader-page">
  <BackButton onclick={goBack} label="Về nguồn vBook" />
  <h3>
    Dùng thử: {engineTarget?.name ?? ''}
    {#if engineTarget}
      <span class="badge muted">{typeLabel(engineTarget.ext_type)}</span>
    {/if}
  </h3>


  {#if engineTarget?.ext_type === 'tts'}
    <div class="config-fields">
      <div class="config-row">
        <label for="tts-voice-select">Giọng đọc (<span class="num">{ttsVoices.length}</span>)</label>
        <div class="repo-form-row">
          <select id="tts-voice-select" bind:value={ttsVoiceId} disabled={engineBusy}>
            {#each ttsVoices as v (v.id)}
              <option value={v.id}>{v.name} ({v.language})</option>
            {/each}
          </select>
          <button class="button" type="button" onclick={loadTtsVoices} disabled={engineBusy}>Nạp giọng</button>
        </div>
      </div>
      <div class="config-row">
        <label for="tts-text-input">Đoạn văn tổng hợp</label>
        <textarea id="tts-text-input" class="cfg-textarea" rows="3" bind:value={ttsInput}></textarea>
      </div>
      {#if ttsResult}
        <div class="resolved-box">
          <div class="ext-name-row">
            <span class="badge accent">{ttsResult.mime_type}</span>
            <span class="badge num">{ttsResult.byte_len} bytes</span>
          </div>
          <p class="muted-hint">Đã tạo giọng đọc.</p>
        </div>
      {/if}
    </div>
    <div class="dialog-actions">
      <button class="button primary" type="button" onclick={runTtsSynthesize} disabled={engineBusy || !ttsVoiceId}>
        {engineBusy ? 'Đang chạy…' : 'Tổng hợp giọng nói'}
      </button>
    </div>
  {:else if engineTarget?.ext_type === 'translate'}
    <div class="config-fields">
      <div class="repo-form-row">
        <select bind:value={trFrom} aria-label="Ngôn ngữ nguồn" disabled={engineBusy}>
          <option value="">Tự nhận diện</option>
          {#each translateMeta?.languages ?? [] as lang (lang.id)}
            <option value={lang.id}>{lang.name}</option>
          {/each}
        </select>
        <select bind:value={trTo} aria-label="Ngôn ngữ đích" disabled={engineBusy}>
          {#each translateMeta?.languages ?? [] as lang (lang.id)}
            <option value={lang.id}>{lang.name}</option>
          {/each}
        </select>
      </div>
      {#if (translateMeta?.models.length ?? 0) > 0 || (translateMeta?.styles.length ?? 0) > 0}
        <div class="repo-form-row">
          {#if (translateMeta?.models.length ?? 0) > 0}
            <select bind:value={trModel} aria-label="Model dịch" disabled={engineBusy}>
              {#each translateMeta?.models ?? [] as m (m.id)}
                <option value={m.id}>{m.name}</option>
              {/each}
            </select>
          {/if}
          {#if (translateMeta?.styles.length ?? 0) > 0}
            <select bind:value={trStyle} aria-label="Phong cách dịch" disabled={engineBusy}>
              {#each translateMeta?.styles ?? [] as s (s.id)}
                <option value={s.id}>{s.name}</option>
              {/each}
            </select>
          {/if}
        </div>
      {/if}
      <div class="config-row">
        <label for="tr-input">Văn bản thử nghiệm</label>
        <textarea id="tr-input" class="cfg-textarea" rows="3" bind:value={trInput}></textarea>
      </div>
      {#if trResult}
        <div class="resolved-box">
          <strong>Kết quả dịch</strong>
          <p class="chap-text">{trResult.text}</p>
        </div>
      {/if}
    </div>
    <div class="dialog-actions">
      <button class="button primary" type="button" onclick={runTranslateTest} disabled={engineBusy || !trInput.trim()}>
        {engineBusy ? 'Đang dịch…' : 'Dịch thử'}
      </button>
    </div>
  {:else if engineTarget?.ext_type === 'ai'}
    <div class="config-fields">
      {#if aiModels.length > 0}
        <div class="config-row">
          <label for="ai-model-select">Model</label>
          <select id="ai-model-select" bind:value={aiModel} disabled={engineBusy}>
            {#each aiModels as m (m)}
              <option value={m}>{m}</option>
            {/each}
          </select>
        </div>
      {/if}
      <div class="config-row">
        <label for="ai-prompt-input">Câu hỏi thử nghiệm</label>
        <textarea id="ai-prompt-input" class="cfg-textarea" rows="3" bind:value={aiPrompt}></textarea>
      </div>
      {#if aiReply}
        <div class="resolved-box">
          <strong>Phản hồi AI</strong>
          <p class="chap-text">{aiReply.text}</p>
        </div>
      {/if}
    </div>
    <div class="dialog-actions">
      <button class="button primary" type="button" onclick={runAiTest} disabled={engineBusy || !aiPrompt.trim()}>
        {engineBusy ? 'Đang gửi…' : 'Gửi AI'}
      </button>
    </div>
  {:else}
    <div class="dialog-actions">
    </div>
  {/if}
</section>
{/if}

<style>
  .visited:not([aria-current="true"]) .toc-chapter-text { opacity: .74; }
  .ext-placeholder { align-items: center; min-width: 0; }
  .ext-placeholder .ext-title-wrap { flex: 1; }
  .ext-skeleton-icon { width: 42px; height: 42px; border-radius: 10px; flex: none; }
  .ext-skeleton-line { height: 10px; margin-block: 5px; border-radius: 4px; }
  .ext-skeleton-action { height: 27px; width: 68px; border-radius: 6px; }


  .num {
    font-variant-numeric: tabular-nums;
  }





  .vbook-tabbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }

  .tabbar-end {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .runner-badge {
    padding: 4px 10px;
    font-size: 0.8571rem;
  }

  .vbook-tabs {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 4px;
    border-radius: var(--radius-md);
    border: 1px solid var(--line);
    background: var(--sheet);
  }

  .vbook-tabs button {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 32px;
    padding: 4px 12px;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--muted);
    font-size: 0.9286rem;
    font-weight: 600;
    transition: background-color var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
  }

  .vbook-tabs button.active {
    background: var(--selection);
    color: var(--ink);
    border-color: color-mix(in srgb, var(--accent) 28%, var(--line));
  }

  .tab-count {
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 0.8214rem;
    background: var(--inset);
    color: var(--ink);
    border: 1px solid var(--line);
  }

  .vbook-panel {
    background: var(--sheet);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    padding: 16px;
    box-shadow: var(--shadow-sm);
  }

  .vbook-filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 14px;
  }

  .vbook-filters input[type='search'] {
    width: auto;
    flex: 1 1 220px;
    min-width: 180px;
    min-height: 36px;
    padding: 6px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    background: var(--inset);
    color: var(--ink);
  }

  .vbook-filters select {
    width: auto;
    flex: 0 1 auto;
    max-width: 190px;
    min-height: 36px;
    padding: 6px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    background: var(--inset);
    color: var(--ink);
  }

  .nsfw-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.9286rem;
    color: var(--muted);
    padding: 0 4px;
    cursor: pointer;
  }

  .filter-count {
    margin-left: auto;
    font-size: 0.8929rem;
    color: var(--muted);
  }

  .ext-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
    gap: 12px;
  }

  .ext-card {
    display: grid;
    grid-template-rows: auto 1fr auto;
    gap: 10px;
    padding: 14px;
    border-radius: var(--radius-md);
    border: 1px solid var(--line);
    background: var(--sheet-elevated);
    transition: border-color var(--motion-fast) var(--ease-out), box-shadow var(--motion-fast) var(--ease-out);
  }

  .ext-card.compact-ext {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: auto;
    align-items: center;
    gap: 2px;
    padding: 4px;
  }
  .ext-open {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 8px;
    min-height: 54px;
    border: 0;
    border-radius: var(--radius-sm);
    color: var(--ink);
    background: transparent;
    text-align: start;
  }
  .ext-open:hover:not(:disabled) { background: var(--inset); }
  .ext-card .ext-desc, .ext-open .ext-name {
    display: block;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .ext-card-tools { display: flex; }
  .update-source { color: var(--accent); }

  .ext-card:hover {
    border-color: var(--line-strong);
    box-shadow: var(--shadow-sm);
  }

  .ext-card.pinned {
    border-color: color-mix(in srgb, var(--accent) 42%, var(--line));
  }

  .ext-head {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr);
    gap: 10px;
    align-items: start;
  }

  .bundled-source { margin-block-end: 12px; }

  .origin-mark { margin-inline-start: 3px; color: var(--muted); font-size: .62em; }
  .ext-title-wrap {
    min-width: 0;
  }

  .ext-name-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .ext-name {
    font-size: 1.0357rem;
    font-weight: 650;
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .ext-meta {
    margin-top: 3px;
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    font-size: 0.8571rem;
    color: var(--muted);
    overflow-wrap: anywhere;
  }

  .ext-desc {
    margin: 0;
    font-size: 0.8929rem;
    line-height: 1.45;
    color: var(--muted);
    overflow-wrap: anywhere;
  }

  .ext-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    padding-top: 6px;
    border-top: 1px solid var(--line);
  }

  .mini-action {
    min-height: 30px;
    padding: 4px 12px;
    font-size: 0.8929rem;
  }



  .empty-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }

  .vbook-pager {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    margin-top: 14px;
    font-size: 0.9286rem;
    color: var(--muted);
  }

  .vbook-dialog {
    width: min(560px, calc(100vw - 24px));
    max-height: calc(100vh - 36px);
    overflow: auto;
  }


  .vbook-dialog h3 {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font: 600 18px/1.3 Cambria, "Times New Roman", serif;
  }

  .heading.sources-heading { flex-direction: row; align-items: center; flex-wrap: wrap; gap: 5px; }
  .sources-heading .source-tools { display: flex; align-items: center; gap: 5px; margin: 0; }
  .source-overflow { position: relative; }
  .source-overflow > summary.studio-icon-btn { display: grid; place-items: center; }
  .source-overflow > summary::before { display: none; }
  .source-menu {
    display: grid;
    min-width: 174px;
    z-index: 3;
    position: absolute;
    inset-inline-end: 0;
    margin-block-start: 4px;
    padding: 4px;
    border-radius: var(--radius-md);
    border: 1px solid var(--line);
    background: var(--sheet);
    box-shadow: var(--shadow-dialog);
  }
  .source-menu button {
    justify-content: flex-start;
    min-height: 44px;
    padding: 6px 9px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--ink);
  }
  .source-menu button:hover:not(:disabled) { background: var(--inset); }

  .source-inspector {
    width: min(640px, calc(100vw - 22px));
    max-height: min(840px, calc(100dvh - 30px));
    padding: clamp(12px, 3vw, 24px);
  }
  .inspector-head, .inspector-source, .source-confirm {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .inspector-head { gap: 12px; }
  .inspector-description { white-space: pre-wrap; overflow-wrap: anywhere; color: var(--muted); margin: 0; }
  .country img { display: inline-block; vertical-align: middle; border-radius: 2px; }
  .inspector-title { flex: 1; min-width: 0; }
  .source-inspector .inspector-title h3 {
    font: inherit; font-size: 1.2143rem; font-weight: 700; line-height: 1.3;
    display: block;
    overflow-wrap: anywhere;
  }
  .inspector-title > span { color: var(--muted); font-size: 0.8571rem; }
  .country { display: inline-block; margin-inline-start: 5px; }
  .inspector-source {
    margin-block: 10px 4px;
    border-radius: var(--radius-md);
    background: var(--inset);
    padding-inline-start: 10px;
    gap: 0;
  }
  .inspector-source > span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    color: var(--muted);
    font-size: 0.9286rem;
  }
  .remove-source, .source-confirm .danger { color: var(--warning); }
  .source-confirm .danger:hover { background: var(--warning-bg); border-color: var(--warning-border); }
  .source-confirm { flex-wrap: wrap; justify-content: flex-end; padding-block: 6px; }
  .source-confirm strong { flex: 1; font-size: 0.9286rem; }
  .inspector-section { border-block-start: 1px solid var(--line); padding: 5px 0; margin: 0; }
  .inspector-section summary, .inspector-section h4 {
    display: flex;
    align-items: center;
    gap: 9px;
    min-height: 40px;
    margin: 0;
    font-weight: 650;
  }
  .inspector-section summary::before { order: 1; margin-inline-start: auto; }
  .inspector-section :is(summary, h4) :global(svg) { color: var(--accent); flex-shrink: 0; }
  .inspector-section .muted-hint { margin: 5px 0 8px; }
  .cookie-editor { display: grid; gap: 4px; }
  .cookie-editor textarea { width: 100%; resize: vertical; overflow-wrap: anywhere; }
  .cookie-file { position: relative; cursor: pointer; }
  .cookie-file input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: inherit; }
  .cookie-file:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .cookie-tools { display: flex; justify-content: flex-end; gap: 3px; }
  .config-list > div { display: flex; gap: 5px; align-items: center; }
  .config-list > div input { flex: 1; min-width: 0; }
  .plugin-settings .config-fields { margin: 0 0 7px; }
  .config-list { display: grid; gap: 3px; }
  .setting-switch {
    appearance: none;
    width: 44px;
    height: 25px;
    margin: 2px 0 3px;
    border: 1px solid var(--line-strong);
    border-radius: 25px;
    background: var(--inset);
    cursor: pointer;
  }
  .setting-switch::before {
    content: '';
    display: block;
    width: 17px;
    height: 17px;
    margin: 3px;
    border-radius: 50%;
    background: var(--muted);
    transition: transform var(--motion-fast) var(--ease-out);
  }
  .setting-switch:checked { background: var(--selection); border-color: var(--accent); }
  .setting-switch:checked::before { transform: translateX(18px); background: var(--accent); }
  .connection-fields { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .connection-fields label { display: grid; gap: 4px; font-size: 0.8571rem; font-weight: 650; }
  .connection-fields input { min-width: 0; width: 100%; }
  .storage-scope { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0; }
  .storage-scope input { flex: 1; min-width: min(100%, 200px); }
  .storage-scope select { max-width: 100%; }
  .source-storage {
    display: grid;
    grid-template-columns: minmax(105px, 2fr) minmax(0, 3fr);
    gap: 9px;
    padding-block: 4px 8px;
  }
  .storage-index, .storage-editor { min-width: 0; padding: 8px; border-radius: var(--radius-md); background: var(--inset); }
  .storage-index-head, .storage-value-label, .storage-buttons {
    display: flex; align-items: center; justify-content: space-between; gap: 5px;
  }
  .storage-index-head { font-size: 0.8571rem; }
  .storage-keys { display: grid; gap: 3px; max-height: 156px; overflow: auto; }
  .storage-keys button {
    min-width: 0;
    min-height: 38px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--ink);
    padding: 4px 7px;
    text-align: start;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .storage-keys button:hover, .storage-keys button[aria-pressed='true'] { background: var(--selection); }
  .storage-editor { display: grid; align-content: start; gap: 5px; }
  .storage-editor :is(input, textarea) { min-width: 0; width: 100%; }
  .storage-editor label { font-size: 0.8571rem; font-weight: 650; }
  .storage-buttons { justify-content: flex-end; }
  .inspector-footer { border-block-start: 1px solid var(--line); margin-top: 6px; padding-top: 10px; }
  @media (max-width: 520px) {
    .source-inspector { margin-block: auto 8px; }
    .source-storage { grid-template-columns: minmax(0, 1fr); }
    .storage-keys { display: flex; overflow-x: auto; }
    .storage-keys button { flex: 0 0 auto; max-width: 180px; min-height: 44px; }
  }

  .repo-form-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }

  .repo-form-row input,
  .repo-form-row select {
    width: auto;
    flex: 1 1 180px;
    min-width: 0;
    min-height: 36px;
    padding: 6px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    background: var(--inset);
    color: var(--ink);
  }

  .repo-list {
    margin: 14px 0;
    padding: 0;
    list-style: none;
    max-height: 240px;
    overflow: auto;
  }

  .repo-item-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }




  .repo-check {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
    cursor: pointer;
  }

  .repo-check div {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .repo-url,
  .repo-stat {
    font-size: 0.8571rem;
    color: var(--muted);
    overflow-wrap: anywhere;
  }

  .direct-zip-box {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px dashed var(--line);
  }

  .direct-zip-box label {
    display: block;
    font-size: 0.8929rem;
    font-weight: 600;
    color: var(--muted);
  }

  .config-fields {
    display: grid;
    gap: 12px;
    margin-top: 14px;
  }

  .config-row {
    display: grid;
    gap: 4px;
  }

  .config-row label {
    font-size: 0.9286rem;
    font-weight: 600;
  }

  .field-sub,
  .muted-hint {
    font-size: 0.8571rem;
    color: var(--muted);
    margin: 0;
  }

  .cfg-input,
  .cfg-textarea,
  .config-row select {
    min-height: 36px;
    padding: 6px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    background: var(--inset);
    color: var(--ink);
  }

  .reader-url { display: grid; gap: 8px; margin-block-end: 20px; }
  .vbook-reader-page { display: grid; gap: 16px; min-width: 0; }
  .reader-page-header { display: flex; align-items: start; gap: 8px; }
  .reader-page-header h1 {
    flex: 1; min-width: 0; margin: 0; overflow-wrap: anywhere; align-self: center;
    font-size: clamp(1.6rem, 4vw, 2.5rem);
  }
  .toc-title, .toc-page-controls { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .toc-title h2 { margin: 0; }
  .reader-toc-dialog .toc-title h2 { margin-inline-end: auto; }
  .reader-toc-dialog { width: min(620px, calc(100% - 20px)); max-height: calc(100dvh - 24px); }
  .reader-toc-dialog input { width: 100%; margin-block: 8px; }
  .online-toc-rows { list-style: none; margin: 4px 0 10px; padding: 2px; overflow: hidden auto; max-height: min(52dvh, 490px); }
  .online-toc-rows .downloadable-toc-row { min-inline-size: 0; align-items: stretch; padding-block: 2px; }
  .online-toc-rows .explore-item-btn {
    display: flex; align-items: center; gap: 10px; min-height: 48px;
    width: auto; flex: 1 1 0; padding: 7px 10px; text-align: start;
    color: var(--ink); background: var(--sheet);
  }
  .online-toc-rows .toc-chapter-text { flex: 1; color: inherit; font-size: .9rem; }
  .online-toc-rows .toc-download { flex: 0 0 41px; width: 41px; align-self: center; }
  .online-toc-rows .explore-item-btn[aria-current] {
    box-shadow: inset 3px 0 var(--accent); border-color: var(--accent); color: var(--ink); background: var(--selection);
  }
  .online-toc-rows .explore-item-btn > small { color: var(--muted); flex-shrink: 0; }
  .online-toc-rows .explore-item-btn > small:last-child:not(:first-child) { max-inline-size: 30%; overflow: hidden; text-overflow: ellipsis; }
  .toc-page-controls { justify-content: center; }
  .online-reader {
    position: relative; display: flex; flex-direction: column; min-width: 0;
    height: max(380px, calc(100dvh - var(--studio-dock, 0px) - 54px));
    border: 1px solid var(--reader-rule); border-radius: var(--radius-md); overflow: hidden;
  }
  .online-reader.reader-immersive {
    position: fixed; height: auto; border: 0; border-radius: 0;
  }
  .short-reader { position: relative; min-height: 410px; height: calc(100dvh - var(--studio-dock, 0px) - 100px); }
  .short-reader .online-reading-body { overflow: hidden; scrollbar-width: none; touch-action: pan-x; background: #06090f; }
  .short-tools { display: flex; align-items: center; justify-content: flex-end; gap: 5px; padding-inline: 8px; color: var(--muted); }
  .short-tools strong { margin-inline-end: auto; padding-inline-start: 10px; }
  .short-reader .chapter-footer { display: none; }
  .short-reader .chapter-buttons .chapter-prev, .short-reader .chapter-buttons .chapter-next { display: none; }
  .online-reading-body { min-height: 0; flex: 1 1 auto; overflow: auto; }
  .online-media-slot { display: contents; }
  .online-reader.media-reader:not(.video-reader) { height: auto; min-height: 0; }
  .video-reader .online-reading-body, .online-media-mount.fill-video { height: 100%; min-height: 0; }
  .online-reader.video-reader .online-reading-body { overflow: hidden; }
  .chapter-vip { color: var(--warning); display: inline-flex; align-items: center; flex: none; }
  .online-media-mount { min-width: 0; }
  .online-reading-body:has(:global(.studio-player)) { padding: 0; overflow-y: auto; }
  .online-reading-body:focus { outline: none; }
  .online-reading-body:focus-visible { outline: 1px solid color-mix(in srgb, var(--accent) 45%, transparent); outline-offset: -1px; }
  .chapter-toolbar {
    display: flex; flex-shrink: 0; align-items: center; gap: 10px; min-height: 54px; z-index: 3;
    padding: 6px clamp(8px, 1.8vw, 22px);
    border-bottom: 1px solid var(--reader-rule); background: var(--reader-page);
  }
  .chapter-toolbar[hidden] { display: none; }
  .chapter-footer {
    display: flex; flex-shrink: 0; align-items: center; justify-content: space-between; gap: 10px;
    min-height: 48px; padding: 6px clamp(10px, 2vw, 22px);
    border-top: 1px solid var(--reader-rule); background: var(--reader-page);
  }
  .reader-immersive .chapter-toolbar {
    position: absolute; inset: env(safe-area-inset-top) 0 auto;
    box-shadow: 0 6px 25px color-mix(in srgb, var(--reader-ink) 13%, transparent);
  }
  .reader-immersive .chapter-footer {
    position: absolute; z-index: 3; inset: auto 0 env(safe-area-inset-bottom);
  }
  .chapter-identity { flex: 1; min-width: 0; }
  .chapter-identity h1, .chapter-identity small { display: block; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chapter-identity h1 { font: 650 clamp(.95rem, 2vw, 1.2rem)/1.24 var(--reader-font); }
  .chapter-identity h1:focus { outline: none; }
  .chapter-identity small { font-size: .74rem; opacity: .72; }
  .chapter-buttons { display: flex; align-items: center; gap: 2px; flex: none; }
  .chapter-prev :global(svg) { transform: rotate(180deg); }
  .chapter-prose { max-width: var(--reader-width); box-sizing: content-box; margin-inline: auto; padding: clamp(20px, 3.5vh, 36px) min(var(--reader-page-gutter, 24px), 8vw) 56px; }
  .reader-immersive .chapter-prose { padding-block-start: max(54px, 6vh); }
  .chapter-unavailable {
    width: min(100%, 36rem); margin-inline: auto; min-height: 100%;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 20px; gap: 13px; text-align: center;
  }
  .chapter-unavailable h2, .chapter-unavailable p { margin: 0; overflow-wrap: anywhere; }
  .chapter-unavailable h2 { font: 650 1.2rem/1.25 var(--reader-font); }
  .chapter-unavailable p { opacity: .82; }
  .chapter-unavailable > :global(svg) { color: var(--error); }
  .chapter-tools { width: min(360px, calc(100% - 20px)); }
  .chapter-tools > button { width: 100%; justify-content: flex-start; margin-block: 4px; }
  .online-reader-settings { width: min(585px, calc(100% - 20px)); }
  @media (max-width: 620px) {
    .chapter-toolbar { flex-wrap: wrap; gap: 3px 6px; padding-inline: 6px; }
    .chapter-buttons { justify-content: space-between; min-width: 100%; }
    .chapter-buttons button { width: 38px; min-height: 38px; }
    .online-reader { height: max(300px, calc(100dvh - var(--studio-dock, 0px) - 82px)); border-radius: var(--radius-sm); }
  }
  .detail-links { display: flex; flex-wrap: wrap; gap: 8px; margin-block-start: 8px; }
  .book-layout { display: grid; gap: clamp(14px, 2vw, 24px); align-items: start; }
  .book-sections { display: grid; min-width: 0; gap: 8px; }
  .offline-status { display: flex; gap: 10px; align-items: center; color: var(--muted); }
  .book-sections:empty { display: none; }
  .book-sections h2 { display: flex; gap: 9px; align-items: center; font-size: 1.2rem; margin: 0 0 5px; }
  .book-sections h2 span { color: var(--muted); font-size: .85em; font-weight: 500; }
  .detail-box {
    display: grid; gap: 18px; min-width: 0;
    padding: clamp(14px, 2vw, 23px); border-radius: var(--radius-md); border: 1px solid var(--line); background: var(--sheet);
  }
  .detail-hero {
    display: flex; align-items: start; gap: clamp(12px, 2vw, 24px); min-width: 0;
  }
  .detail-cover { width: clamp(104px, calc(49% * var(--poster-scale, 1)), min(68%, var(--reader-cover-width))); flex-shrink: 0; }
  .detail-meta { display: grid; flex: 1; min-width: 0; gap: 10px; margin: 0; padding-block: 3px; overflow-wrap: anywhere; }
  .detail-meta dt { color: var(--muted); font-size: .8rem; }
  .detail-meta dd { margin: 2px 0 0; font-size: clamp(.88rem, 1.25vw, 1.02rem); font-weight: 650; }
  .book-info { border-block-start: 1px solid var(--line); padding-block-start: 13px; min-width: 0; }
  .book-info h2 { font-size: clamp(1rem, 1.5vw, 1.16rem); margin: 0 0 6px; }
  .book-description { font-size: clamp(.94rem, 1.35vw, 1.06rem); line-height: 1.57; margin: 0 0 7px; white-space: pre-wrap; overflow-wrap: anywhere; }
  .description-preview { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; line-clamp: 5; overflow: hidden; }
  .long-book-detail summary { color: var(--accent); }
  .long-book-detail .book-description { margin-top: 8px; }
  .genre-tag { padding: 5px 9px; border-radius: 20px; background: var(--sheet-elevated); color: var(--muted); font-size: .83rem; }
  .toc-volume { border: 1px solid var(--line); border-radius: var(--radius-sm); padding-inline: 8px; min-width: 0; }
  .toc-volume summary, .toc-volume-label { color: var(--ink); padding: 9px 6px; }
  .toc-volume summary { display: flex; align-items: center; gap: 10px; justify-content: space-between; }
  .toc-volume summary strong { margin-inline-end: auto; }
  .toc-volume-label { font-size: .92rem; border-block-end: 1px solid var(--line); }
  .cover-placeholder { width: 100%; aspect-ratio: 2 / 3; height: auto; }
  .toc-placeholder { display: grid; gap: 6px; }
  .toc-placeholder-row {
    min-height: 42px; display: flex; align-items: center; padding: 8px 10px;
    border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--sheet-elevated);
  }
  .source-actions .button { margin: 0 5px 5px 0; }
  .has-book-actions { padding-block-end: 82px; }
  .book-actions {
    position: fixed; inset-inline-start: calc(50% + var(--studio-rail, 0px) / 2); transform: translateX(-50%);
    inset-block-end: calc(var(--studio-dock, 0px) + 16px);
    z-index: 8; display: flex; align-items: center; gap: 6px;
    width: max-content; max-inline-size: calc(100vw - 24px); padding: 6px;
    border: 1px solid var(--line); border-radius: 18px; background: var(--sheet);
    box-shadow: 0 5px 18px color-mix(in srgb, var(--ink) 14%, transparent);
  }
  .toc-tools { display: flex; gap: 6px; align-items: center; }
  .toc-tools input { min-width: 0; flex: 1; }
  .toc-chapter-text { display: grid; min-width: 0; text-align: start; }
  .toc-chapter-text strong, .toc-description { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .toc-description { color: var(--muted); margin-block-start: 3px; font-size: .8rem; }
  .book-actions button { min-height: 38px; padding-inline: 14px; }
  .downloadable-toc-row { display: flex; align-items: center; gap: 4px; }
  .downloadable-toc-row > .explore-item-btn, .downloadable-toc-row > strong { flex: 1; min-width: 0; }
  .toc-download { color: var(--accent); }
  .volume-with-download { position: relative; }
  .volume-with-download:has(> .toc-download) summary { min-height: 46px; padding-inline-end: 46px; }
  .volume-with-download > .toc-download { position: absolute; inset-block-start: 3px; inset-inline-end: 3px; }
  .download-presets { display: flex; flex-wrap: wrap; gap: 6px; }
  .download-presets label { display: flex; align-items: center; gap: 5px; padding: 7px 9px; border: 1px solid var(--line); border-radius: var(--radius-sm); cursor: pointer; }
  .download-presets label:has(input:checked) { background: var(--accent-soft); border-color: var(--accent); }
  .download-presets legend { padding-inline: 4px; }
  .download-scope { margin: 0; font-weight: 650; }
  .download-from { display: flex; align-items: center; gap: 7px; }
  .download-book-form { display: grid; gap: 12px; }
  @media (min-width: 880px) {
    .book-layout.paired { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  }
  :global([data-reader-layout='text']) .detail-cover { display: none; }
  .url-dialog { width: min(94vw, 520px); }
  .url-dialog .reader-url { margin: 0; padding: 0; border: 0; background: transparent; }
  :global(.comic-pages) {
    width: max(30%, calc(100% - 2 * var(--comic-inset, 0px))); min-width: 0; margin-inline: auto;
    display: grid; justify-items: center; gap: 0; padding-block-end: 40px;
  }
  .reader-immersive :global(.comic-pages) { padding-block-start: 31px; }
  .online-reading-body[data-comic-paged='true'] { scroll-snap-type: y mandatory; }
  .online-reading-body[data-comic-paged='true'] :global(.comic-pages) { gap: 0; padding: 0; }
  .online-reading-body[data-comic-paged='true'] :global(.comic-pages) :global(.comic-page) {
    scroll-snap-align: start; scroll-snap-stop: always;
    background: var(--reader-page);
  }
  .online-reading-body:has(:global(.comic-pages)) { touch-action: pan-x pan-y; padding-inline: 0; }



  .toc-titles summary {
    cursor: pointer;
    font-size: 0.85rem;
  }

  .toc-range {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 8px;
    margin-block: 8px;
  }

  .toc-range label {
    display: grid;
    gap: 4px;
    font-size: 0.8rem;
  }

  .toc-range input {
    inline-size: 5.5rem;
  }

  .toc-position {
    opacity: 0.72;
    font-variant-numeric: tabular-nums;
  }



  .batch-progress-box {
    display: grid;
    gap: 4px;
    margin-top: 8px;
  }

  .batch-progress {
    width: 100%;
    height: 8px;
  }

  .batch-progress-meta {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.8214rem;
    color: var(--muted);
    overflow: hidden;
  }

  .explore-list {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 6px;
  }

  .explore-list li {
    border: none;
    padding: 0;
  }

  .explore-item-btn {
    width: 100%;
    min-height: 42px;
    text-align: left;
    display: grid;
    align-content: center;
    gap: 2px;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    background: var(--sheet-elevated);
    color: var(--ink);
  }

  .explore-item-btn:hover:not(:disabled) {
    background: var(--selection);
    border-color: var(--line-strong);
  }

  .explore-item-btn span {
    font-size: 0.8214rem;
    color: var(--muted);
    overflow-wrap: anywhere;
  }

  .resolved-box {
    display: grid;
    gap: 6px;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line);
    background: var(--sheet);
  }

  .chap-text {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-family: inherit;
    font-size: 0.9286rem;
    line-height: 1.5;
    max-height: 180px;
    overflow: auto;
  }

  @media (max-width: 720px) {
    .ext-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
