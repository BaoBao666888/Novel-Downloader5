import { isBuiltinTranslation, translateReaderValues, type ReaderTranslation } from './reader-translation';
import { cleanReaderText } from './studio';
import { pagePatches, type OcrRegion } from './ocr-layout';
import type { OcrModel, recognizeImages } from './ocr-runtime';

export type ComicOcrResult = Awaited<ReturnType<typeof recognizeImages>>;
export type ComicSettings = { model: OcrModel; merge: boolean; auto: boolean; translation: ReaderTranslation };
const key = 'novel-studio-comic-translation';

function saved(): Record<string, ComicSettings> {
  try { return JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; }
  catch { return {}; }
}
export const comicSettings = (book: string): ComicSettings | undefined => saved()[book];
export function rememberComicSettings(book: string, settings: ComicSettings) {
  const settingsByBook = saved();
  delete settingsByBook[book];
  const records = { ...settingsByBook, [book]: settings };
  localStorage.setItem(key, JSON.stringify(Object.fromEntries(Object.entries(records).slice(-80))));
}

export const ocrLanguage = (model: OcrModel | undefined) => ({
  vie: 'vi', eng: 'en', chi_sim: 'zh-Hans', chi_tra: 'zh-Hant', jpn: 'ja', kor: 'ko',
  eslav: 'ru', cyrillic: 'ru', tha: 'th', ell: 'el', ara: 'ar', hin: 'hi', tam: 'ta', tel: 'te',
} as Record<string, string>)[(model?.language ?? '').replace(/_vert$/, '')] ?? '';

const providerText = new Map<string, string>();

export async function translateComicText(regions: OcrRegion[], settings: ReaderTranslation, source: string,
  book: string, active: () => boolean, progress?: (count: number) => void) {
  if (isBuiltinTranslation(settings.engine) && source && !source.startsWith('zh')) {
    throw Error('QT và Dịch Ngay dùng cho tiếng Trung. Hãy chọn tiện ích dịch cho ngôn ngữ này.');
  }
  const texts = [...new Set(regions.map(region => region.text))];
  const builtin = isBuiltinTranslation(settings.engine);
  const prefix = JSON.stringify([book, source, settings]);
  const key = (text: string) => prefix + text;
  const missing = builtin ? texts : texts.filter(text => !providerText.has(key(text)));
  const output = await translateReaderValues(missing, settings, 'chapterContent',
    source, !settings.from, active, book, undefined, progress);
  if (!builtin && active()) {
    for (const text of missing) providerText.set(key(text), output.get(text) ?? text);
    while (providerText.size > 1400) providerText.delete(providerText.keys().next().value!);
    for (const raw of texts) {
      if (!active()) break;
      output.set(raw, await cleanReaderText(book, providerText.get(key(raw)) ?? raw));
    }
  }
  return output;
}

export const makeComicPatches = (result: ComicOcrResult, output: Map<string, string>) =>
  result.regions.flatMap(region => {
    const translated = output.get(region.text)?.trim();
    return translated && translated !== region.text ? pagePatches(region, translated, result.pages, result.width) : [];
  });
