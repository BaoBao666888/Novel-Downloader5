import { writable } from 'svelte/store';
import { restoreStudioFonts } from './studio-font-catalog';

void restoreStudioFonts();

type Target = 'app' | 'reading' | 'cover';
type StudioFonts = Record<Target, string> & { names: Record<Target, string> };
const key = 'novel-studio-fonts';
const defaults: StudioFonts = { app: '', reading: '', cover: 'Studio Noto Serif', names: { app: '', reading: '', cover: '' } };

const saved = (() => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}');
    return { ...defaults, ...value, names: { ...defaults.names, ...value?.names } } as StudioFonts;
  } catch { return defaults; }
})();

export const studioFonts = writable(saved);

studioFonts.subscribe(value => {
  for (const target of ['app', 'reading', 'cover'] as const) {
    const name = value[target] === 'installed' ? value.names[target] : value[target];
    const fallback = target === 'app' ? 'system-ui, sans-serif' : 'Georgia, serif';
    const root = document.documentElement.style;
    const property = '--studio-' + target + '-font';
    if (typeof name === 'string' && name.length <= 80 && /^[\p{L}\p{M}\p{N} ._+-]+$/u.test(name)) {
      root.setProperty(property, '"' + name + '", ' + fallback);
    } else {
      root.removeProperty(property);
    }
  }
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
});
