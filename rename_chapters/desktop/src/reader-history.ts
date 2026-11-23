import { invoke } from '@tauri-apps/api/core';
import { writable } from 'svelte/store';
import type { BookProfile } from './studio';

export type OnlineVisit = {
  extension: string; source: string; url: string; chapterUrl: string;
  title: string; chapter: string; cover: string; contentType: string; time?: number; profile?: BookProfile;
};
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

export function historyKey(entry: OnlineVisit) {
  return JSON.stringify([entry.extension, entry.url]);
}

export const refreshVBookReading = () => request('vbook_get_reading');
export const rememberReading = (entry: OnlineVisit, keepHistory: boolean) =>
  request('vbook_record_reading', { entry, keepHistory });
export const saveVBookReading = (entry: OnlineVisit) => request('vbook_save_reading', { entry });
export const removeVBookReading = (entry: OnlineVisit, saved: boolean) =>
  request('vbook_remove_reading', { extension: entry.extension, url: entry.url, saved });


export const editSavedVBook = (entry: OnlineVisit, title: string, profile: BookProfile) =>
  request('vbook_edit_saved', { extension: entry.extension, url: entry.url, title, profile });
