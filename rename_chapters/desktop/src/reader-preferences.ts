import { writable } from 'svelte/store';

export type ReaderPrefs = {
  font: 'serif' | 'sans' | 'mono' | 'noto-serif' | 'noto-sans';
  size: number;
  line: number;
  letterSpacing: number;
  weight: 400 | 500 | 600;
  gutter: number;
  paragraph: number;
  indent: number;
  align: 'start' | 'justify' | 'center' | 'end';
  width: 'narrow' | 'normal' | 'wide';
  paper: 'app' | 'white' | 'sepia' | 'night' | 'oled';
  miniHeader: boolean;
  miniFooter: boolean;
  pageMode: 'scroll' | 'paged';
  pageEffect: 'none' | 'slide' | 'fade';
  turnZones: 'off' | 'sides' | 'wide';
  swipePage: boolean;
  turnDirection: 'ltr' | 'rtl';
  fullscreenScrollbar: boolean;
  comicWidth: 'narrow' | 'normal' | 'wide';
  comicGap: number;
};

const key = 'novel-studio-reader-prefs';
export const defaultReaderPrefs: ReaderPrefs = {
  font: 'serif', size: 20, line: 1.75, paragraph: .65, indent: 0, align: 'start',
  width: 'normal', paper: 'app', miniHeader: true, miniFooter: true, fullscreenScrollbar: false,
  pageMode: 'scroll', pageEffect: 'slide', turnZones: 'off', swipePage: true, turnDirection: 'ltr',
  weight: 400, gutter: 24, letterSpacing: 0, comicWidth: 'wide', comicGap: 0,
};

function bounded(value: unknown, fallback: number, low: number, high: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(low, Math.min(high, value)) : fallback;
}

function width(value: unknown): ReaderPrefs['width'] {
  return value === 'narrow' || value === 'wide' ? value : 'normal';
}

function loadReaderPrefs(storageKey: string, defaults: ReaderPrefs): ReaderPrefs {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as
      (Partial<ReaderPrefs> & { spacing?: string; comicFitVersion?: number }) | null;
    if (data) return {
      font: (['serif', 'sans', 'mono', 'noto-serif', 'noto-sans'] as const).find(font => font === data.font) ?? defaults.font,
      size: bounded(data.size, defaults.size, 14, 44),
      line: bounded(data.line, data.spacing === 'relaxed' ? 1.95 : defaults.line, 1.2, 2.6),
      weight: data.weight === 500 || data.weight === 600 ? data.weight : 400,
      gutter: bounded(data.gutter, defaults.gutter, 8, 48),
      letterSpacing: bounded(data.letterSpacing, defaults.letterSpacing, 0, 2),
      paragraph: bounded(data.paragraph, defaults.paragraph, 0, 2.2),
      indent: bounded(data.indent, defaults.indent, 0, 3),
      align: data.align === 'justify' || data.align === 'center' || data.align === 'end' ? data.align : 'start',
      width: width(data.width),
      paper: data.paper === 'sepia' || data.paper === 'night' || data.paper === 'white' || data.paper === 'oled' ? data.paper : defaults.paper,
      miniHeader: data.miniHeader !== false,
      miniFooter: data.miniFooter !== false,
      pageMode: data.pageMode === 'paged' ? 'paged' : 'scroll',
      pageEffect: data.pageEffect === 'none' || data.pageEffect === 'fade' ? data.pageEffect : defaults.pageEffect,
      turnZones: data.turnZones === 'sides' || data.turnZones === 'wide' ? data.turnZones : 'off',
      swipePage: data.swipePage !== false,
      turnDirection: data.turnDirection === 'rtl' ? 'rtl' : 'ltr',
      fullscreenScrollbar: data.fullscreenScrollbar === true,
      comicWidth: data.comicWidth === 'normal' && !data.comicFitVersion ? 'wide'
        : data.comicWidth ? width(data.comicWidth) : defaults.comicWidth,
      comicGap: bounded(data.comicGap, defaults.comicGap, 0, 20),
    };
  } catch {
    // The default appearance remains available if local storage fails.
  }
  return { ...defaults };
}

function settingsStore(storageKey: string, defaults: ReaderPrefs) {
  const store = writable(loadReaderPrefs(storageKey, defaults));
  store.subscribe(value => {
    try { localStorage.setItem(storageKey, JSON.stringify({ ...value, comicFitVersion: 1 })); }
    catch { /* Keep the current appearance for this session. */ }
  });
  return store;
}

export const readerPrefs = settingsStore(key, defaultReaderPrefs);
export const comicPrefs = settingsStore(key + '-comic', {
  ...defaultReaderPrefs, comicWidth: loadReaderPrefs(key, defaultReaderPrefs).comicWidth,
  comicGap: loadReaderPrefs(key, defaultReaderPrefs).comicGap,
});
export const newsPrefs = settingsStore(key + '-news', { ...defaultReaderPrefs, size: 18 });
export const forumPrefs = settingsStore(key + '-forum', { ...defaultReaderPrefs, font: 'sans', size: 18 });

export type ReaderDisplayKind = 'novel' | 'comic' | 'news' | 'forum';
export const presentation = { novel: readerPrefs, comic: comicPrefs, news: newsPrefs, forum: forumPrefs };
