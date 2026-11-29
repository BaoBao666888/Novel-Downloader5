import { writable } from 'svelte/store';

export type ListenChapter = { title: string; text: string; anchor: string };
export type SpeechChunk = { text: string; start: number; end: number };
export type ListeningPosition = { anchor: string; text: string; start: number; end: number };

export type ReaderListening = {
  title: string;
  cover?: string;
  libraryId?: number;
  bookKey: string;
  index: number;
  total: number;
  current: ListenChapter;
  startAt?: number;
  load: (index: number) => Promise<ListenChapter>;
};

export type SpeechReplacement = { from: string; to: string };
export type SpeechSplit = 'paragraph' | 'sentence' | 'length';
export type EngineAvailability = 'online' | 'offline';
export type SleepTimer = { type: 'time' | 'chapter'; minutes: number; chapters: number; automatic: boolean };

export type ListeningPreferences = {
  engine: string; voice: string; speed: number; volume: number; next: boolean;
  split: SpeechSplit; limit: number; prefetch: boolean; removeDecorations: boolean;
  replacements: SpeechReplacement[];
  timer: SleepTimer;
};

export const listeningRequest = writable<ReaderListening | null>(null);
export const listeningWindow = writable({ active: false, expanded: false });
export const listeningTextEdits = writable<{ anchor: string; text: string } | null>(null);
export const listeningPosition = writable<ListeningPosition | null>(null);

export const defaultListeningPrefs: ListeningPreferences = {
  engine: 'system', voice: '', speed: 1, volume: .85, next: true,
  split: 'paragraph', limit: 420, prefetch: true, removeDecorations: true, replacements: [],
  timer: { type: 'time', minutes: 20, chapters: 1, automatic: false },
};
export const maxSpeechRules = 150;
export const speechRuleLength = 180;
const preferencesKey = 'novel-studio-reading-audio';
const scopesKey = 'novel-studio-reading-audio-books';
const decorative = ['\u200B', '\uFEFF', '※', '◆', '◇', '★', '☆', '━', '─', '＊', '•'];

export function speechLimit(value: unknown) {
  const limit = Number(value);
  return Number.isFinite(limit) && limit >= 40 ? Math.min(1000, Math.round(limit)) : defaultListeningPrefs.limit;
}

function readPreferences(value: Partial<ListeningPreferences>): ListeningPreferences {
  const replacements = Array.isArray(value.replacements) ? value.replacements : [];
  const bounded = (value: unknown, low: number, high: number, otherwise: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : otherwise;
  return {
    engine: typeof value.engine === 'string' && value.engine ? value.engine : 'system',
    voice: typeof value.voice === 'string' ? value.voice : '',
    speed: bounded(value.speed, .65, 2, 1),
    volume: bounded(value.volume, 0, 1, .85),
    next: value.next !== false,
    split: value.split === 'sentence' || value.split === 'length' ? value.split : 'paragraph',
    limit: speechLimit(value.limit),
    prefetch: value.prefetch !== false,
    removeDecorations: value.removeDecorations !== false,
    timer: {
      type: value.timer?.type === 'chapter' ? 'chapter' : 'time',
      minutes: Math.round(bounded(value.timer?.minutes, 1, 240, 20)),
      chapters: Math.round(bounded(value.timer?.chapters, 1, 50, 1)),
      automatic: value.timer?.automatic === true,
    },
    replacements: replacements.slice(0, maxSpeechRules).filter(item =>
      item && typeof item.from === 'string' && typeof item.to === 'string' && Boolean(item.from.trim()))
      .map(item => ({ from: item.from.slice(0, speechRuleLength), to: item.to.slice(0, speechRuleLength) })),
  };
}

function readScope(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); }
  catch { return null; }
}

function bookPreferences(): Record<string, ListeningPreferences> {
  const stored = readScope(scopesKey);
  return stored && typeof stored === 'object' && !Array.isArray(stored)
    ? stored as Record<string, ListeningPreferences> : {};
}

export function listeningPreferences(book?: string) {
  const common = readPreferences((readScope(preferencesKey) ?? {}) as Partial<ListeningPreferences>);
  const listed = book ? bookPreferences()[book] : undefined;
  return { common, book: listed && typeof listed === 'object' ? readPreferences(listed) : undefined };
}

export function saveListeningPreferences(prefs: ListeningPreferences | null, book?: string) {
  try {
    if (book) {
      const records = Object.entries(bookPreferences()).filter(([key]) => key !== book);
      if (prefs) records.unshift([book, readPreferences(prefs)]);
      localStorage.setItem(scopesKey, JSON.stringify(Object.fromEntries(records.slice(0, 300))));
    } else if (prefs) localStorage.setItem(preferencesKey, JSON.stringify(readPreferences(prefs)));
  } catch { /* The current session can still use the selected settings. */ }
}

export function extensionSpeechMode(extension: { config_schema: Record<string, unknown>; user_config: Record<string, unknown>; dynamic_config?: Record<string, unknown> }): EngineAvailability {
  const schema = extension.config_schema.offline;
  const declared = extension.dynamic_config?.offline ?? extension.user_config.offline ??
    (schema && typeof schema === 'object' && 'default' in schema ? schema.default : schema);
  if (declared === true || declared === 'true') return 'offline';
  return 'online';
}

export function extensionSpeechLimits(extension?: {
  config_schema: Record<string, unknown>; user_config: Record<string, unknown>;
}) {
  const setting = (key: string) => {
    const declared = extension?.config_schema[key];
    return extension?.user_config[key] ??
      (declared && typeof declared === 'object' && 'default' in declared ? declared.default : declared);
  };
  const configured = (key: string) => {
    const value = setting(key);
    return typeof value === 'number' || typeof value === 'string' && value.trim() ? Number(value) : NaN;
  };
  const max = configured('max_length');
  const preload = configured('preload_size');
  const ahead = Number.isFinite(preload) ? Math.max(0, Math.min(8, Math.floor(preload))) : 1;
  const parallel = setting('preload_parallel');
  return {
    max: Number.isFinite(max) && max > 0 ? Math.floor(max) : 1000,
    preload: ahead > 0,
    ahead,
    parallel: parallel === true || parallel === 'true',
  };
}

export function forgetListeningBook(book: string) {
  saveListeningPreferences(null, book);
  listeningRequest.update(session => session?.bookKey === book ? null : session);
}

type TextRun = { start: number; end: number; source: number; sourceEnd: number; literal: boolean };

function substitute(text: string, prefs: ListeningPreferences) {
  const terms = new Map<string, string>(prefs.removeDecorations ? decorative.map(mark => [mark, '']) : []);
  for (const { from, to } of prefs.replacements) {
    if (from.trim()) terms.set(from, to);
  }
  if (!terms.size) return { text, runs: [] as TextRun[] };
  const pattern = new RegExp([...terms.keys()].sort((a, b) => b.length - a.length)
    .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gu');
  const runs: TextRun[] = [];
  const pieces: string[] = [];
  let offset = 0;
  let length = 0;
  const append = (part: string, start: number, end: number, literal: boolean) => {
    if (!part.length) return;
    const next = length + part.length;
    if (next > 16 * 1024 * 1024) throw new Error('Nội dung sau khi thay từ quá dài.');
    runs.push({ start: length, end: next, source: start, sourceEnd: end, literal });
    pieces.push(part);
    length = next;
  };
  for (const match of text.matchAll(pattern)) {
    const word = match[0];
    append(text.slice(offset, match.index), offset, match.index, true);
    offset = match.index + word.length;
    append(terms.get(word) ?? '', match.index, offset, false);
  }
  if (!offset) return { text, runs: [] as TextRun[] };
  append(text.slice(offset), offset, text.length, true);
  return { text: pieces.join(''), runs };
}

export function speechChunks(original: string, prefs = defaultListeningPrefs, providerMaximum = 1000): SpeechChunk[] {
  const { text, runs } = substitute(original, prefs);
  const limit = Math.min(speechLimit(prefs.limit), Math.max(1, providerMaximum));
  const chunks: SpeechChunk[] = [];
  let at = 0;
  function offset(position: number, end: boolean) {
    if (!runs.length) return position;
    while (at + 1 < runs.length && (end ? runs[at].end < position : runs[at].end <= position)) at++;
    const run = runs[at];
    return run.literal ? run.source + position - run.start : end ? run.sourceEnd : run.source;
  }
  function split(from: number, to: number) {
    while (from < to) {
      const rest = text.slice(from, Math.min(to, from + limit + 1));
      from += rest.length - rest.trimStart().length;
      if (from >= to) break;
      let end = Math.min(from + limit, to);
      if (end < to) {
        const probe = text.slice(from, end);
        const cut = [...probe.matchAll(/[.!?。！？；…]|\s/g)].at(-1);
        if (cut && cut.index >= limit * .55) end = from + cut.index + 1;
        if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end = end - 1 === from ? end + 1 : end - 1;
      }
      const spoken = text.slice(from, end).trimEnd();
      if (/[\p{L}\p{N}]/u.test(spoken)) chunks.push({
        text: spoken, start: offset(from, false), end: offset(from + spoken.length, true),
      });
      from = end;
    }
  }
  if (prefs.split === 'length') split(0, text.length);
  else if (prefs.split === 'sentence' && typeof Intl.Segmenter === 'function') {
    const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' });
    for (const segment of sentences.segment(text)) split(segment.index, segment.index + segment.segment.length);
  } else {
    for (const match of text.matchAll(/[^\r\n]+/g)) split(match.index, match.index + match[0].length);
  }
  return chunks;
}

export function paragraphStart(text: string, offset: number) {
  return Math.max(text.lastIndexOf('\n', offset - 1), text.lastIndexOf('\r', offset - 1)) + 1;
}

/** Map the edge of a spoken passage to the same place in the edited text. */
export function mapSpeechOffset(before: string, after: string, offset: number): number {
  if (offset <= 0 || before === after) return Math.max(0, offset);
  if (offset >= before.length) return after.length;
  let prefix = 0;
  let suffix = 0;
  const length = Math.min(before.length, after.length);
  while (prefix < length && before[prefix] === after[prefix]) prefix++;
  if (offset <= prefix) return offset;
  while (suffix < length - prefix && before.at(-suffix - 1) === after.at(-suffix - 1)) suffix++;
  if (offset >= before.length - suffix) return offset + after.length - before.length;

  // Edits can touch the same word throughout the chapter. Keep cues on their
  // original line and use the surrounding unchanged phrase within that line.
  const oldLines = before.split(/(?<=\n)/);
  const newLines = after.split(/(?<=\n)/);
  if (oldLines.length === newLines.length) {
    let oldStart = 0;
    let newStart = 0;
    for (let index = 0; index < oldLines.length; index++) {
      const oldLine = oldLines[index];
      const newLine = newLines[index];
      if (oldStart + oldLine.length >= offset) {
        if (oldLine !== before) return newStart + mapSpeechOffset(oldLine, newLine, offset - oldStart);
        break;
      }
      oldStart += oldLine.length;
      newStart += newLine.length;
    }
  }
  const tail = after.slice(prefix, after.length - suffix);
  for (const width of [24, 12, 6, 3]) {
    const phrase = before.slice(offset, Math.min(before.length - suffix, offset + width));
    if (phrase.length === width && phrase.trim()) {
      const match = tail.indexOf(phrase);
      if (match >= 0 && match === tail.lastIndexOf(phrase)) return prefix + match;
    }
  }
  return after.length - suffix;
}
