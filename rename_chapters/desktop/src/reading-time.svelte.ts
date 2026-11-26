import { get, writable } from 'svelte/store';

export type Activity = 'read' | 'watch' | 'listen';
export type DayTime = Record<Activity, number>;
type ReadingTime = { total: DayTime; days: Record<string, DayTime> };

const storageKey = 'novel-studio-reading-time';
const kinds: Activity[] = ['read', 'watch', 'listen'];
const empty = (): DayTime => ({ read: 0, watch: 0, listen: 0 });

function parseTime(value: unknown): DayTime {
  if (!value || typeof value !== 'object') return empty();
  const row = value as Partial<DayTime>;
  return Object.fromEntries(kinds.map(kind => [
    kind, Number.isFinite(row[kind]) ? Math.max(0, Number(row[kind])) : 0,
  ])) as DayTime;
}

function load(): ReadingTime {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    const days = Object.entries(saved.days ?? {}).slice(-366).map(([key, day]) => [key, parseTime(day)]);
    return { total: parseTime(saved.total), days: Object.fromEntries(days) };
  } catch {
    return { total: empty(), days: {} };
  }
}

export const readingTime = writable(load());

export function activityDate(date: Date) {
  return [[date.getFullYear(), 4], [date.getMonth() + 1, 2], [date.getDate(), 2]]
    .map(([value, size]) => String(value).padStart(size, '0')).join('-');
}

function recordActivity(kind: Activity, elapsed: number) {
  const record = get(readingTime);
  const end = new Date();
  let start = new Date(end.getTime() - elapsed);
  while (start < end) {
    const next = new Date(start);
    next.setHours(24, 0, 0, 0);
    const stop = Math.min(next.getTime(), end.getTime());
    const day = activityDate(start);
    record.days[day] ??= empty();
    record.days[day][kind] += stop - start.getTime();
    record.total[kind] += stop - start.getTime();
    start = new Date(stop);
  }
  record.days = Object.fromEntries(Object.entries(record.days).sort(([a], [b]) => a.localeCompare(b)).slice(-366));
  readingTime.set({ ...record });
  try { localStorage.setItem(storageKey, JSON.stringify(record)); } catch { /* Preserve this session. */ }
}

export function observeReadingTime(activity: () => Activity | undefined) {
  $effect(() => {
    const kind = activity();
    if (!kind) return;
    const meter = kind;
    let previous = performance.now();
    let touched = previous;
    let focused = document.visibilityState === 'visible';
    const idleLimit = 5 * 60_000;
    function update(nextFocused: boolean) {
      const now = performance.now();
      const end = meter === 'read' ? Math.min(now, touched + idleLimit) : now;
      if (focused && end > previous) recordActivity(meter, Math.min(Math.round(end - previous), 16_000));
      previous = now;
      focused = nextFocused;
    }
    const interact = () => { touched = performance.now(); };
    const blur = () => update(false);
    const focus = () => { update(document.visibilityState === 'visible'); interact(); };
    const tick = setInterval(() => update(focused && document.visibilityState === 'visible'), 15_000);
    document.addEventListener('visibilitychange', focus);
    window.addEventListener('blur', blur);
    window.addEventListener('focus', focus);
    window.addEventListener('pagehide', blur);
    for (const event of ['pointerdown', 'keydown', 'scroll']) {
      window.addEventListener(event, interact, { capture: true, passive: true });
    }
    return () => {
      clearInterval(tick);
      blur();
      document.removeEventListener('visibilitychange', focus);
      window.removeEventListener('blur', blur);
      window.removeEventListener('focus', focus);
      window.removeEventListener('pagehide', blur);
      for (const event of ['pointerdown', 'keydown', 'scroll']) window.removeEventListener(event, interact, true);
    };
  });
}
