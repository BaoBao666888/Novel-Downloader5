import { invoke } from '@tauri-apps/api/core';
import { writable } from 'svelte/store';

export type Visit = { chapter: string; title: string; words: number | null; time: number; position: number; total: number };
export const visitsChanged = writable(0);
export const latestVisits = (books: string[]) => invoke<Record<string, Visit>>('latest_chapter_visits', { books });
export const chapterVisits = (book: string) => invoke<Visit[]>('chapter_visits', { book });
const words = new Intl.Segmenter(undefined, { granularity: 'word' });
export function countSourceWords(raw: string) {
  let count = 0;
  // Segment short paragraphs separately to avoid repeatedly traversing a whole chapter in WebView2.
  for (const line of raw.split(/\r?\n/)) for (const word of words.segment(line)) if (word.isWordLike) count++;
  return count;
}
let lastActivity = { book: '', chapter: '', time: 0 };
export function touchChapter(book: string, chapter: string) {
  const time = Date.now();
  if (book === lastActivity.book && chapter === lastActivity.chapter && time - lastActivity.time < 60000) return;
  lastActivity = { book, chapter, time };
  void invoke('touch_chapter_visit', lastActivity).then(() => visitsChanged.update(n => n + 1)).catch(console.error);
}
export function rememberChapter(book: string, chapter: string, title: string, position: number, total: number, raw?: string) {
  const visit: Visit = { chapter, title, position, total, words: raw === undefined ? null : countSourceWords(raw), time: Date.now() };
  lastActivity = { book, chapter, time: visit.time };
  void invoke('record_chapter_visit', { book, visit }).then(() => visitsChanged.update(n => n + 1)).catch(console.error);
}
export const readTime = (time: number) => new Date(time).toLocaleString('vi-VN', {dateStyle:'short', timeStyle:'short'});
export function visitDetail(v?: Visit, declared?: number | null) {
  const count = v?.words ?? declared;
  return [count != null ? count.toLocaleString('vi-VN') + ' từ' : '', v ? readTime(v.time) : 'Chưa đọc'].filter(Boolean).join(' · ');
}
