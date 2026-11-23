import { writable } from 'svelte/store';

export type LibraryVisit = { kind: 'library'; id: number; title: string; chapter: string };
export type OnlineVisit = {
  kind: 'vbook'; extension: string; source: string; url: string; chapterUrl: string;
  title: string; chapter: string; cover: string; contentType: string;
};
export type ReaderVisit = (LibraryVisit | OnlineVisit) & { time: number };

const STORAGE_KEY = 'novel-studio-reading-history';
const CAPACITY = 200;

function readHistory(): ReaderVisit[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter((entry): entry is ReaderVisit => entry &&
      typeof entry.title === 'string' && typeof entry.chapter === 'string' && Number.isFinite(entry.time) &&
      (entry.kind === 'library' && Number.isSafeInteger(entry.id) ||
        entry.kind === 'vbook' && ['extension', 'source', 'url', 'chapterUrl', 'cover', 'contentType'].every(key => typeof entry[key] === 'string'))
    ).slice(0, CAPACITY);
  } catch {
    return [];
  }
}

export function historyKey(entry: LibraryVisit | OnlineVisit) {
  return entry.kind === 'library' ? 'library:' + entry.id : JSON.stringify([entry.extension, entry.url]);
}

const entries = writable<ReaderVisit[]>(readHistory());
export const readingHistory = { subscribe: entries.subscribe };

function update(change: (rows: ReaderVisit[]) => ReaderVisit[]) {
  entries.update(rows => {
    const saved = change(rows);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); }
    catch { /* The current session can still use history. */ }
    return saved;
  });
}

export function rememberReading(entry: LibraryVisit | OnlineVisit) {
  const key = historyKey(entry);
  update(rows => [{ ...entry, time: Date.now() }, ...rows.filter(row => historyKey(row) !== key)].slice(0, CAPACITY));
}

export function forgetReading(entry: ReaderVisit) {
  const key = historyKey(entry);
  update(rows => rows.filter(row => historyKey(row) !== key));
}
