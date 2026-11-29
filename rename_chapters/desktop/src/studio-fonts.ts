import { writable } from 'svelte/store';

type Target = 'app' | 'reading' | 'cover';
type StudioFonts = Record<Target, string>;
const targets = ['app', 'reading', 'cover'] as const;
const key = 'novel-studio-fonts';
const defaults: StudioFonts = { app: '', reading: '', cover: 'Studio Noto Serif' };

export const bundledFonts = [
  ['Studio Noto Sans', 'Noto Sans'], ['Studio Noto Serif', 'Noto Serif'],
  ['Be Vietnam Pro', 'Be Vietnam Pro'], ['Literata', 'Literata'],
] as const;

const saved = (() => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}');
    const result = { ...defaults };
    for (const target of targets) {
      const choice = value?.[target];
      if (typeof choice !== 'string') continue;
      result[target] = choice === 'installed' && typeof value.names?.[target] === 'string'
        ? 'system:' + value.names[target] : choice;
    }
    return result;
  } catch { return defaults; }
})();

export const studioFonts = writable(saved);
export const systemFontValue = (name: string) => 'system:' + name;

studioFonts.subscribe(value => {
  const root = document.documentElement.style;
  for (const target of targets) {
    const name = value[target].replace(/^system:/, '');
    const fallback = target === 'app' ? 'system-ui, sans-serif' : 'Georgia, serif';
    const property = '--studio-' + target + '-font';
    if (name && name.length <= 160 && !/[\u0000-\u001f\u007f]/u.test(name)) {
      root.setProperty(property, JSON.stringify(name) + ', ' + fallback);
    } else {
      root.removeProperty(property);
    }
  }
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
});
