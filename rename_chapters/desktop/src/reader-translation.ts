import { writable } from 'svelte/store';
import { quickTranslateAuthors, quickTranslateBatch, translateFreeText, vbookTranslateText } from './studio';

export type ReaderTranslation = { engine: string; from: string; to: string; model: string; style: string; enabled?: boolean };
export type ReaderLabelEntry = {
  id: string; book: string; extension: string; language: string; title: string; author?: string; chapter?: string;
};
export type ReaderLabels = { title: string; author?: string; chapter?: string };
export type TranslationScope = 'once' | 'book' | 'extension' | 'all';
export type ReaderTextKind = 'chapterContent' | 'tableOfContent' | 'detail' | 'discovery' | 'subtitles' | 'danmaku';

const storageKey = 'novel-studio-reader-translation';
export const defaultTranslation: ReaderTranslation = { engine: 'qt', from: 'zh', to: 'vi', model: '', style: '' };

function load(): Record<string, ReaderTranslation> {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

export const readerTranslations = writable(load());
export const quickDictionaryChanges = writable(0);
export const externalReplacementsChanged = writable(0);
export const dichNgayNamesChanged = writable(0);
export const notifyQuickDictionaryChanged = () => quickDictionaryChanges.update(value => value + 1);

function key(scope: TranslationScope, book: string, extension: string) {
  if (scope === 'book' && book) return 'book:' + book;
  if (scope === 'extension' && extension) return 'source:' + extension;
  if (scope === 'all') return 'all';
  return '';
}

export function storedTranslation(values: Record<string, ReaderTranslation>, book: string, extension: string) {
  for (const scope of ['book', 'extension', 'all'] as const) {
    const match = values[key(scope, book, extension)];
    if (match && typeof match.engine === 'string') return { scope, options: match };
  }
  return undefined;
}

export function rememberTranslation(scope: TranslationScope, book: string, extension: string, value?: ReaderTranslation) {
  const id = key(scope, book, extension);
  if (!id) return;
  readerTranslations.update(values => {
    const next = { ...values };
    delete next[id];
    if (value) next[id] = value;
    const retained = Object.fromEntries(Object.entries(next).slice(-400));
    try { localStorage.setItem(storageKey, JSON.stringify(retained)); } catch { /* Keep this session usable. */ }
    return retained;
  });
}

export function sourceLocale(locale: string | undefined) {
  const raw = locale?.trim().replace(/_/g, '-') ?? '';
  const normalized = raw.toLowerCase();
  if (['zh-cn', 'zh-sg', '简体中文', '簡體中文', '中文简体', '中文（简体）'].includes(normalized)) return 'zh-Hans';
  if (['zh-tw', 'zh-hk', 'zh-mo', '繁體中文', '繁体中文', '中文（繁體）'].includes(normalized)) return 'zh-Hant';
  if (['chinese', '中文'].includes(normalized)) return 'zh';
  if (['global', 'all', 'auto', 'any', 'mul', 'und', 'unknown', 'mixed', 'zxx', 'xx'].includes(normalized)) return '';
  return /^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/i.test(raw) ? raw : '';
}

export function languageCode(locale: string | undefined) {
  const code = sourceLocale(locale).toLowerCase().split('-')[0];
  return ['cn', 'cmn', 'zho', 'chi'].includes(code) ? 'zh' : code;
}

export function isBuiltinTranslation(engine: string) {
  return engine === 'qt' || engine === 'dichngay';
}

export function isChineseBook(language: string | undefined, sample = '') {
  const known = languageCode(language);
  if (known) return known === 'zh';
  const text = sample.slice(0, 2800);
  if (/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text)) return false;
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  return han >= 2 && han * 2 >= letters;
}

export function authorDisplay(name: string) {
  return name.replace(/(^|[^\p{L}\p{M}])(\p{Ll})/gu, (_, before: string, letter: string) =>
    before + letter.toLocaleUpperCase('vi'));
}

export async function translateReaderAuthors(
  values: string[], options: ReaderTranslation, source: string, trust: boolean, active: () => boolean, book?: string,
) {
  const chinese = languageCode(source) && languageCode(source) !== 'zh' && !isBuiltinTranslation(options.engine)
    ? [] : values.filter(text => /\p{Script=Han}/u.test(text));
  const readings = chinese.length ? await quickTranslateAuthors(chinese) : [];
  const result = new Map(chinese.map((text, index) => [text, readings[index] || text]));
  if (!active()) return result;
  if (options.engine !== 'qt' && options.engine !== 'dichngay') {
    const missing = values.filter(text => !result.has(text) || result.get(text) === text);
    const translated = await translateReaderValues(missing, options, 'detail', source, trust, active, book);
    for (const [text, value] of translated) result.set(text, value);
  }
  for (const name of values) result.set(name, authorDisplay(result.get(name) ?? name));
  return result;
}

export async function translateReaderValues(
  values: string[], options: ReaderTranslation, kind: ReaderTextKind, sourceLanguage: string, trust: boolean, active: () => boolean, book?: string,
  session?: string, onProgress?: (count: number) => void,
) {
  const builtin = isBuiltinTranslation(options.engine);
  const clean = [...new Set(values.filter(text => text.trim() && (!builtin || /\p{Script=Han}/u.test(text))))];
  const explicitMediaLanguage = (kind === 'subtitles' || kind === 'danmaku') && options.from.trim();
  const locale = !builtin && trust && !explicitMediaLanguage ? sourceLocale(sourceLanguage) : '';
  const from = locale && languageCode(options.from) !== languageCode(locale) ? languageCode(locale) : options.from;
  const to = options.to;
  const result = new Map<string, string>();
  const inputLanguage = languageCode(from);
  if ((!builtin && inputLanguage && inputLanguage === languageCode(to)) || !clean.length) return result;
  if (builtin && to !== 'vi' && to !== 'hv') return result;
  const request = async (text: string) => {
    if (options.engine === 'dichngay') {
      return (await translateFreeText({ text, target_lang: 'vi', translation_mode: 'server', reader_book: book }, session)).translated_text;
    }
    const response = await vbookTranslateText(options.engine, text, from, to, kind, options.model, options.style, session);
    return response.text || response.segments.map(segment => {
      if (!segment || typeof segment !== 'object') return '';
      const data = segment as Record<string, unknown>;
      return typeof data.translated === 'string' ? data.translated : typeof data.text === 'string' ? data.text : '';
    }).join('');
  };
  const hanViet = to === 'hv' && (options.engine === 'qt' || options.engine === 'dichngay') ? options.engine : undefined;
  const local = options.engine === 'qt' || hanViet !== undefined;
  let done = 0;
  async function applyBatch(batch: string[]) {
    let translated: string[];
    if (local) translated = await quickTranslateBatch(batch, book, hanViet);
    else if (batch.length === 1) translated = [await request(batch[0])];
    else {
      const divider = '<!--NOVEL-STUDIO-TEXT-->';
      if (batch.some(text => text.includes(divider))) {
        translated = [];
        for (const text of batch) {
          if (!active()) return;
          translated.push(await request(text));
        }
      } else {
        translated = (await request(batch.join('\n' + divider + '\n'))).split(divider).map(text => text.trim());
        if (translated.length !== batch.length) {
          translated = [];
          for (const text of batch) {
            if (!active()) return;
            translated.push(await request(text));
          }
        }
      }
    }
    if (!active()) return;
    done += batch.length;
    onProgress?.(done);
    batch.forEach((text, index) => {
      const value = translated[index];
      if (value !== undefined && value !== text && (options.engine === 'qt' || value.trim())) result.set(text, value);
    });
  }

  const batchLimit = local ? 256 : 24;
  let batch: string[] = [];
  let length = 0;
  for (const text of clean) {
    if (!active()) return result;
    if (batch.length && (batch.length >= batchLimit || length + text.length > 10_000)) {
      await applyBatch(batch);
      batch = [];
      length = 0;
    }
    batch.push(text);
    length += text.length;
  }
  if (batch.length && active()) await applyBatch(batch);
  return result;
}
