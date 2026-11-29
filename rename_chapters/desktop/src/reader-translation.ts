import { writable } from 'svelte/store';
import { quickTranslateAuthors, quickTranslateBatch, translateFreeText, vbookTranslateText } from './studio';

export type ReaderTranslation = { engine: string; from: string; to: string; model: string; style: string; enabled?: boolean };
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

export function languageCode(locale: string) {
  const code = locale.trim().toLowerCase().split(/[-_]/)[0];
  if (['cn', 'cmn', 'zho', 'chi'].includes(code) || ['chinese', '中文', '简体中文', '繁體中文'].includes(locale.trim().toLowerCase())) return 'zh';
  return /^[a-z]{2,3}$/.test(code) ? code : '';
}

export function isBuiltinTranslation(engine: string) {
  return engine === 'qt' || engine === 'dichngay';
}

export function isChineseBook(language: string | undefined, sample = '') {
  if (language) return languageCode(language) === 'zh';
  const text = sample.slice(0, 2800);
  if (/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text)) return false;
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  return han >= 4 && han * 2 >= letters;
}

export function authorDisplay(name: string) {
  return name.replace(/(^|[^\p{L}\p{M}])(\p{Ll})/gu, (_, before: string, letter: string) =>
    before + letter.toLocaleUpperCase('vi'));
}

export async function translateReaderAuthors(
  values: string[], options: ReaderTranslation, source: string, trust: boolean, active: () => boolean, book?: string,
) {
  const chinese = source && languageCode(source) !== 'zh' ? [] : values.filter(text => /\p{Script=Han}/u.test(text));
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
  const clean = [...new Set(values.filter(text => text.trim()))];
  const explicitMediaLanguage = (kind === 'subtitles' || kind === 'danmaku') && options.from.trim();
  const locale = trust && !explicitMediaLanguage ? languageCode(sourceLanguage) : '';
  const from = locale && languageCode(options.from) !== locale ? locale : options.from;
  const to = options.to;
  const result = new Map<string, string>();
  if ((locale && locale === languageCode(to)) || !clean.length) return result;
  if (options.engine === 'qt' || options.engine === 'dichngay') {
    if (from && languageCode(from) !== 'zh') return result;
    if (to !== 'vi' && to !== 'hv') return result;
  }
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
