import { invoke } from '@tauri-apps/api/core';
import { writable } from 'svelte/store';
import { sourceLocale } from './reader-translation';
import type { BookProfile, VBookDetail, VBookTocItem } from './studio';

export type OnlineVisit = {
  extension: string; source: string; url: string; chapterUrl: string;
  title: string; chapter: string; cover: string; contentType: string; sourceLanguage?: string; time?: number; profile?: BookProfile; scrollPermille?: number;
};
export type OnlineBookManifest = { detail: VBookDetail | null; toc: VBookTocItem[] | null };
type VBookReading = { saved: OnlineVisit[]; history: OnlineVisit[] };

const reading = writable<VBookReading | null>(null);
export const vbookReading = { subscribe: reading.subscribe };
let pending: Promise<unknown> = Promise.resolve();

function request(command: string, args?: Record<string, unknown>) {
  const task = pending.then(async () => {
    const next = await invoke<VBookReading>(command, args);
    reading.set(next);
    return next;
  });
  pending = task.catch(() => {});
  return task;
}

const LEGACY_KEY = 'novel-studio-reading-history';

function legacyVisits(): OnlineVisit[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter(entry => entry?.kind === 'vbook' && Number.isSafeInteger(entry.time) && entry.time > 0 &&
      ['title', 'chapter', 'extension', 'source', 'url', 'chapterUrl', 'cover', 'contentType'].every(key => typeof entry[key] === 'string'));
  } catch {
    return [];
  }
}

export async function migrateVBookHistory() {
  await request('vbook_import_reading', { entries: legacyVisits() });
  try { localStorage.removeItem(LEGACY_KEY); }
  catch { /* The native store records completion. */ }
}

export function onlineBookLanguage(entry: OnlineVisit, installedLocale?: string) {
  return sourceLocale(entry.profile?.language) || sourceLocale(installedLocale ?? entry.sourceLanguage);
}

export function historyKey(entry: OnlineVisit) {
  return JSON.stringify([entry.extension, entry.url]);
}

export const refreshVBookReading = () => request('vbook_get_reading');
export const rememberReading = (entry: OnlineVisit, keepHistory: boolean, manifest?: OnlineBookManifest) =>
  request('vbook_record_reading', { entry, keepHistory, manifest });
export const saveVBookReading = (entry: OnlineVisit, manifest?: OnlineBookManifest) =>
  request('vbook_save_reading', { entry, manifest });
export const readSavedManifest = (entry: OnlineVisit) =>
  invoke<OnlineBookManifest | null>('vbook_read_saved_manifest', { extension: entry.extension, url: entry.url });
export const refreshSavedManifest = (entry: OnlineVisit, manifest: OnlineBookManifest) =>
  invoke<void>('vbook_refresh_saved_manifest', { extension: entry.extension, url: entry.url, manifest });

export function videoPosition(entry: Pick<OnlineVisit,'extension'|'url'>, chapter: string) {
  return pending.then(()=>invoke<number | null>('video_position',{book:JSON.stringify([entry.extension,entry.url]),chapter}));
}

export function saveReadingScroll(entry: OnlineVisit, scroll: number, video = false) {
  const task = pending.then(async () => {
    if (video) await invoke('video_position',{book:historyKey(entry),chapter:entry.chapterUrl,permille:scroll});
    await invoke<void>('vbook_save_reading_scroll', {
      extension: entry.extension, url: entry.url, chapterUrl: entry.chapterUrl, scroll,
    });
    reading.update(state => {
      if (!state) return state;
      const update = (books: OnlineVisit[]) => books.map(book =>
        book.extension === entry.extension && book.url === entry.url && book.chapterUrl === entry.chapterUrl
          ? { ...book, scrollPermille: scroll } : book,
      );
      return { saved: update(state.saved), history: update(state.history) };
    });
  });
  pending = task.catch(() => {});
  return task;
}
export const removeVBookReading = (entry: OnlineVisit, saved: boolean) =>
  request('vbook_remove_reading', { extension: entry.extension, url: entry.url, saved });


export const editSavedVBook = (entry: OnlineVisit, title: string, profile: BookProfile) =>
  request('vbook_edit_saved', { extension: entry.extension, url: entry.url, title, profile });
