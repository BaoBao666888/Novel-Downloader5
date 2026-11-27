import { writable } from 'svelte/store';

export type DownloadPreferences = {
  workers: number;
  delayMinMs: number;
  delayMaxMs: number;
  reuseReadCache: boolean;
};

type ReaderBehavior = DownloadPreferences & {
  neighbors: number;
  cacheComicImages: boolean;
  parallelBooks: number;
  quickTranslation: boolean;
  trustSourceLanguage: boolean;
};

const key = 'novel-studio-reader-behavior';
const defaults: ReaderBehavior = {
  workers: 1, delayMinMs: 2000, delayMaxMs: 3000, reuseReadCache: false,
  neighbors: 1, cacheComicImages: !/Android/i.test(globalThis.navigator?.userAgent ?? ''), parallelBooks: 2, quickTranslation: false, trustSourceLanguage: true,
};

function bounded(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
}

function normalize(value: Partial<ReaderBehavior>): ReaderBehavior {
  const minDelay = bounded(value.delayMinMs, defaults.delayMinMs, 0, 60000);
  return {
    workers: bounded(value.workers, 1, 1, 30),
    delayMinMs: minDelay,
    delayMaxMs: bounded(value.delayMaxMs, Math.max(minDelay, defaults.delayMaxMs), minDelay, 60000),
    reuseReadCache: value.reuseReadCache === true,
    parallelBooks: bounded(value.parallelBooks, 2, 1, 6),
    cacheComicImages: typeof value.cacheComicImages === 'boolean' ? value.cacheComicImages : defaults.cacheComicImages,
    neighbors: bounded(value.neighbors, 1, 0, 5),
    quickTranslation: value.quickTranslation === true,
    trustSourceLanguage: value.trustSourceLanguage !== false,
  };
}

function load() {
  try { return normalize(JSON.parse(localStorage.getItem(key) ?? '{}')); }
  catch { return defaults; }
}

const state = writable(load());
export const readerBehavior = { subscribe: state.subscribe };

export function changeReaderBehavior(changes: Partial<ReaderBehavior>) {
  state.update(current => {
    const next = normalize({ ...current, ...changes });
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { /* Keep the settings for this session. */ }
    return next;
  });
}
