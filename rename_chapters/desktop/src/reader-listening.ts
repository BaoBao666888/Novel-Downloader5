import { writable } from 'svelte/store';

export type ListenChapter = { title: string; text: string };

export type ReaderListening = {
  title: string;
  cover?: string;
  libraryId?: number;
  index: number;
  total: number;
  current: ListenChapter;
  load: (index: number) => Promise<ListenChapter>;
};

export const listeningRequest = writable<ReaderListening | null>(null);
export const listeningWindow = writable({ active: false, expanded: false });

export function speechChunks(text: string) {
  const chunks: string[] = [];
  let pending = '';
  for (const paragraph of text.split(/\r?\n/)) {
    const clean = paragraph.trim();
    if (!clean) continue;
    let rest = pending ? pending + '\n' + clean : clean;
    pending = '';
    while (rest.length > 420) {
      const probe = rest.slice(0, 420);
      const stops = [...probe.matchAll(/[.!?。！？；…]|[ \t]/g)];
      let offset = (stops.at(-1)?.index ?? -1) + 1;
      if (offset < 100) offset = Array.from(probe).slice(0, 390).join('').length;
      if (/[\uD800-\uDBFF]/.test(rest.charAt(offset - 1))) offset -= 1;
      chunks.push(rest.slice(0, offset).trim());
      rest = rest.slice(offset).trimStart();
    }
    pending = rest;
  }
  if (pending) chunks.push(pending);
  return chunks;
}
