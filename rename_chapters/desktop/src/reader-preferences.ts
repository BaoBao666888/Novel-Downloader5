import { writable } from 'svelte/store';

export type ReaderPrefs = {
  font: 'serif' | 'sans';
  size: number;
  line: number;
  paragraph: number;
  indent: number;
  align: 'start' | 'justify' | 'center';
  width: 'narrow' | 'normal' | 'wide';
  paper: 'app' | 'sepia' | 'night';
  miniHeader: boolean;
  comicWidth: 'narrow' | 'normal' | 'wide';
  comicGap: number;
};

const key = 'novel-studio-reader-prefs';
export const defaultReaderPrefs: ReaderPrefs = {
  font: 'serif', size: 20, line: 1.75, paragraph: .65, indent: 0, align: 'start',
  width: 'normal', paper: 'app', miniHeader: true, comicWidth: 'normal', comicGap: 0,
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
      font: data.font === 'sans' ? 'sans' : 'serif',
      size: bounded(data.size, defaultReaderPrefs.size, 15, 36),
      line: bounded(data.line, data.spacing === 'relaxed' ? 1.95 : defaultReaderPrefs.line, 1.2, 2.6),
      paragraph: bounded(data.paragraph, defaultReaderPrefs.paragraph, 0, 2.2),
      indent: bounded(data.indent, defaultReaderPrefs.indent, 0, 3),
      align: data.align === 'justify' || data.align === 'center' ? data.align : 'start',
      width: width(data.width),
      paper: data.paper === 'sepia' || data.paper === 'night' ? data.paper : 'app',
      miniHeader: data.miniHeader !== false,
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
