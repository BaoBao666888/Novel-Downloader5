import { writable } from 'svelte/store';

export type ToastKind = 'success' | 'error' | 'info' | 'warning' | 'progress';
export type Toast = { id: number; kind: ToastKind; text: string };
export const toasts = writable<Toast[]>([]);
let nextId = 0;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

export function dismissToast(id: number) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  toasts.update(items => items.filter(item => item.id !== id));
}

export function toast(kind: ToastKind, message: string) {
  const text = message.trim();
  if (!text) return;
  const id = ++nextId;
  toasts.update(items => [...items, { id, kind, text }]);
  if (kind !== 'progress') {
    timers.set(id, setTimeout(() => dismissToast(id), kind === 'error' ? 14000 : 6500));
  }
  return id;
}
