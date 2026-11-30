export const chapterRules = [
  ['cn', 'Tiếng Trung', '第十二章 / 第3卷'],
  ['vi', 'Tiếng Việt', 'Chương 12 / Hồi IV'],
  ['en', 'Tiếng Anh', 'Chapter 12'],
  ['pipe', 'Hai cột số', '001｜1. Tên chương'],
  ['number', 'Số có dấu phân cách', '12. Tên chương'],
  ['space', 'Số có khoảng trắng', '12 Tên chương'],
] as const;

export type ChapterRules = { disabled: string[]; custom: string; size: number; fallback: boolean };
export type ImportSplitDraft = { path: string; title: string; profile: import('./studio').BookProfile };
const key = 'novel-studio-chapter-rules';

export function chapterRulesDefaults(): ChapterRules {
  return { disabled: [], custom: '', size: 4500, fallback: true };
}
export function readChapterRules(): ChapterRules {
  try { return { ...chapterRulesDefaults(), ...JSON.parse(localStorage.getItem(key) ?? '{}') }; }
  catch { return chapterRulesDefaults(); }
}
export function saveChapterRules(rules: ChapterRules) {
  localStorage.setItem(key, JSON.stringify(rules));
}
