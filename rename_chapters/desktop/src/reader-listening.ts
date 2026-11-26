import { writable } from 'svelte/store';

export type ListenChapter = { title: string; text: string; anchor: string };
export type SpeechChunk = { text: string; start: number; end: number };
export type ListeningPosition = { anchor: string; text: string; start: number; end: number };

export type ReaderListening = {
  title: string;
  cover?: string;
  libraryId?: number;
  index: number;
  total: number;
  current: ListenChapter;
  startAt?: number;
  load: (index: number) => Promise<ListenChapter>;
};

export const listeningRequest = writable<ReaderListening | null>(null);
export const listeningWindow = writable({ active: false, expanded: false });
export const listeningPosition = writable<ListeningPosition | null>(null);

export function speechChunks(text: string) {
  const chunks: SpeechChunk[] = [];
  for (const match of text.matchAll(/[^\r\n]+/g)) {
    const line = match[0];
    let start = match.index + line.length - line.trimStart().length;
    const end = match.index + line.trimEnd().length;
    while (start < end) {
      let offset = Math.min(start + 420, end);
      if (offset < end) {
        const probe = text.slice(start, offset);
        const stop = [...probe.matchAll(/[.!?。！？；…]|[ \t]/g)].at(-1);
        if (stop && stop.index >= 100) offset = start + stop.index + 1;
        if (/[\uD800-\uDBFF]/.test(text.charAt(offset - 1))) offset -= 1;
      }
      const spoken = text.slice(start, offset).trimEnd();
      if (spoken) chunks.push({ text: spoken, start, end: start + spoken.length });
      start = offset;
      while (start < end && /\s/.test(text.charAt(start))) start += 1;
    }
  }
  return chunks;
}

export function paragraphStart(text: string, offset: number) {
  return Math.max(text.lastIndexOf('\n', offset - 1), text.lastIndexOf('\r', offset - 1)) + 1;
}
