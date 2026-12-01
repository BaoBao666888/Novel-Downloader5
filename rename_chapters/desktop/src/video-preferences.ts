import { writable } from 'svelte/store';

type Mode = 'off' | 'one' | 'all';
export type CaptionSize = 'sm' | 'md' | 'lg' | 'xl';
export type Prefs = {
  volume: number;
  narrationVolume: number;
  narrationVideoGain: number;
  rate: number;
  resumeVideo: boolean;
  subtitleTranslation?: import('./reader-translation').ReaderTranslation;
  preload: boolean;
  cacheCaptionData: boolean;
  autoplay: boolean;
  next: boolean;
  autoSkip: boolean;
  shuffle: boolean;
  repeat: Mode;
  captionSize: CaptionSize;
  captionColor: 'white' | 'gold';
  captionBg: 'blur' | 'solid' | 'none';
  bullets: boolean;
};
const defaults: Prefs = {
  volume: 0.85,
  narrationVolume: 0.85,
  narrationVideoGain: 0.32,
  rate: 1,
  preload: true,
  resumeVideo: false,
  cacheCaptionData: false,
  autoplay: true,
  next: true,
  autoSkip: false,
  shuffle: false,
  repeat: 'off',
  captionSize: 'md',
  captionColor: 'white',
  captionBg: 'blur',
  bullets: true,
};
function loadPrefs(key: string, fallback?: Prefs): Prefs {
  try {
    const stored = localStorage.getItem(key);
    if (!stored && fallback) return { ...fallback };
    const raw = JSON.parse(stored ?? '{}');
    const gain = (value: unknown, fallback: number) =>
      typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
    const volume = gain(raw?.volume, defaults.volume);
    return { ...defaults, ...raw, volume,
      captionColor: raw?.captionColor === 'gold' ? 'gold' : 'white',
      narrationVolume: gain(raw?.narrationVolume, volume),
      narrationVideoGain: gain(raw?.narrationVideoGain, defaults.narrationVideoGain),
    } as Prefs;
  } catch {
    return defaults;
  }
}

function playbackSettings(key: string, fallback?: Prefs) {
  const preferences = writable(loadPrefs(key, fallback));
  preferences.subscribe(value => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  });
  return preferences;
}

const playbackKey = 'novel-studio-playback';
export const videoPrefs = playbackSettings(playbackKey);
export const audioPrefs = playbackSettings(playbackKey + '-audio', loadPrefs(playbackKey));
