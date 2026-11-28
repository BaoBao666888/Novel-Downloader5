import { listen } from '@tauri-apps/api/event';
import { writable } from 'svelte/store';
import { mediaRuntimeInstall, mediaRuntimeStatus, type MediaRuntimeStatus } from './studio';

export const mediaRuntimeProgress = writable<{ bytes: number; total: number } | null>(null);
export const mediaRuntimeConsent = writable<number | null>(null);
let pending: Promise<MediaRuntimeStatus | null> | undefined;
let decide: ((accept: boolean) => void) | undefined;

export function respondMediaRuntimeConsent(accept: boolean) {
  const complete = decide;
  if (!complete) return;
  decide = undefined;
  mediaRuntimeConsent.set(null);
  complete(accept);
}

function ask(total: number, signal?: AbortSignal) {
  return new Promise<boolean>(resolve => {
    const cancel = () => respondMediaRuntimeConsent(false);
    decide = accept => {
      signal?.removeEventListener('abort', cancel);
      resolve(accept);
    };
    signal?.addEventListener('abort', cancel, { once: true });
    mediaRuntimeConsent.set(total);
  });
}

async function download(total: number) {
  const stop = await listen<number>('media-runtime-progress', ({ payload }) => {
    mediaRuntimeProgress.set({ bytes: payload, total });
  });
  try {
    mediaRuntimeProgress.set({ bytes: 0, total });
    return await mediaRuntimeInstall();
  } finally {
    stop();
    mediaRuntimeProgress.set(null);
  }
}

async function prepare(signal?: AbortSignal) {
  const runtime = await mediaRuntimeStatus();
  signal?.throwIfAborted();
  if (runtime.ready) return runtime;
  const total = runtime.download_bytes;
  if (!total || !await ask(total, signal)) return null;
  signal?.throwIfAborted();
  return download(total);
}

export function ensureMediaRuntime(signal?: AbortSignal) {
  pending ??= prepare(signal).finally(() => { pending = undefined; });
  return pending;
}
