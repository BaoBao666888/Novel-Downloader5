import { writable } from 'svelte/store';

export type ReaderPrefs = {
  font: 'serif' | 'sans' | 'mono';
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
  fullscreenScrollbar: boolean;
  comicWidth: 'narrow' | 'normal' | 'wide';
  comicGap: number;
};

const key = 'novel-studio-reader-prefs';
export const defaultReaderPrefs: ReaderPrefs = {
  font: 'serif', size: 20, line: 1.75, paragraph: .65, indent: 0, align: 'start',
  width: 'normal', paper: 'app', miniHeader: true, fullscreenScrollbar: false,
  weight: 400, gutter: 24, letterSpacing: 0, comicWidth: 'normal', comicGap: 0,
};

function bounded(value: unknown, fallback: number, low: number, high: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(low, Math.min(high, value)) : fallback;
}

function width(value: unknown): ReaderPrefs['width'] {
  return value === 'narrow' || value === 'wide' ? value : 'normal';
}

function loadReaderPrefs(): ReaderPrefs {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null') as
      (Partial<ReaderPrefs> & { spacing?: string }) | null;
    if (data) return {
      font: data.font === 'sans' || data.font === 'mono' ? data.font : 'serif',
      size: bounded(data.size, defaultReaderPrefs.size, 14, 44),
      line: bounded(data.line, data.spacing === 'relaxed' ? 1.95 : defaultReaderPrefs.line, 1.2, 2.6),
      weight: data.weight === 500 || data.weight === 600 ? data.weight : 400,
      gutter: bounded(data.gutter, defaultReaderPrefs.gutter, 8, 48),
      letterSpacing: bounded(data.letterSpacing, defaultReaderPrefs.letterSpacing, 0, 2),
      paragraph: bounded(data.paragraph, defaultReaderPrefs.paragraph, 0, 2.2),
      indent: bounded(data.indent, defaultReaderPrefs.indent, 0, 3),
      align: data.align === 'justify' || data.align === 'center' || data.align === 'end' ? data.align : 'start',
      width: width(data.width),
      paper: data.paper === 'sepia' || data.paper === 'night' || data.paper === 'white' || data.paper === 'oled' ? data.paper : 'app',
      miniHeader: data.miniHeader !== false,
      fullscreenScrollbar: data.fullscreenScrollbar === true,
      comicWidth: width(data.comicWidth),
      comicGap: bounded(data.comicGap, defaultReaderPrefs.comicGap, 0, 20),
    };
  } catch {
    // The default appearance remains available if local storage fails.
  }
  return { ...defaultReaderPrefs };
}

export const readerPrefs = writable(loadReaderPrefs());
readerPrefs.subscribe(value => {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* Keep the current appearance for this session. */ }
});
