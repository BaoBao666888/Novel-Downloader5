import { untrack } from 'svelte';
import { dismissToast, toast, type ToastKind } from './toasts';

export function observeToast(kind: ToastKind | (() => ToastKind), message: () => string | null | undefined) {
  let lastText = '';
  let lastKind: ToastKind | undefined;
  let progress: number | undefined;
  $effect(() => {
    const text = message()?.trim() ?? '';
    const tone = typeof kind === 'function' ? kind() : kind;
    if (text === lastText && tone === lastKind) return;
    lastText = text;
    lastKind = tone;
    untrack(() => {
      if (progress !== undefined) dismissToast(progress);
      progress = undefined;
      if (!text) return;
      const id = toast(tone, text);
      if (tone === 'progress') progress = id;
    });
  });
  $effect(() => () => {
    if (progress !== undefined) dismissToast(progress);
  });
}
