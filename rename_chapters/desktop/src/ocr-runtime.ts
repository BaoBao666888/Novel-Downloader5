import { invoke } from '@tauri-apps/api/core';
import workerUrl from './ocr-worker.js?url&no-inline';
import loaderUrl from 'tesseract.js-core/tesseract-core-lstm.js?url';
import wasmUrl from 'tesseract.js-core/tesseract-core-lstm.wasm?url';
import { layoutOcr, type OcrLine, type PageBounds } from './ocr-layout';

export type OcrModel = {
  id: string; label: string; bytes: number; installed: boolean;
  quality: 'fast' | 'best' | 'paddle'; language: string;
  name: string; download_bytes: number; detector?: string; recognizer?: string;
};
export const listOcrModels = () => invoke<OcrModel[]>('ocr_models');
export const changeOcrModel = (id: string, install: boolean) => invoke<void>('ocr_model_change', { id, install });

type OcrImage = { page: number; image: HTMLImageElement };
type StripResult = { text?: string; lines?: OcrLine[] };
let occupied = false;
let paddle: Worker | undefined;
let paddleAssets = '';
let releasePaddle: ReturnType<typeof setTimeout> | undefined;

export function clearPaddleWorker() {
  clearTimeout(releasePaddle);
  paddle?.terminate();
  paddle = undefined;
  paddleAssets = '';
}

export async function recognizeImages(images: OcrImage[], anchor: number, model: OcrModel, comic: boolean,
  merge: boolean, signal: AbortSignal, progress: (fraction: number) => void) {
  if (occupied) throw Error('Đang nhận chữ ở ảnh khác.');
  if (!images.length || images.some(({ image }) => !image.naturalWidth || !image.naturalHeight
    || image.naturalWidth * image.naturalHeight > 64_000_000)) {
    throw Error('Có ảnh quá lớn hoặc chưa đọc được. Hãy cắt ảnh rồi thử lại.');
  }
  const width = Math.min(1800, images.find(item => item.page === anchor)!.image.naturalWidth);
  let height = 0;
  const pages = images.map(({ page, image }) => {
    const top = height;
    const scaledHeight = Math.max(1, Math.round(image.naturalHeight * width / image.naturalWidth));
    height += scaledHeight;
    return { page, image, top, height: scaledHeight };
  });
  const focus = pages.find(page => page.page === anchor)!;
  const context = comic ? 540 : 0;
  const start = Math.max(0, focus.top - context);
  const end = Math.min(height, focus.top + focus.height + context);
  const stripHeight = Math.max(430, Math.min(1800, Math.floor(2_500_000 / width) - 280));
  const overlap = 140;
  const lines: OcrLine[] = [];
  const pieces: string[] = [];
  occupied = true;
  let worker: Worker | undefined;
  let rejectPending: ((reason: unknown) => void) | undefined;
  const abort = () => { worker?.terminate(); rejectPending?.(new DOMException('Đã dừng', 'AbortError')); };
  signal.addEventListener('abort', abort, { once: true });
  try {
    signal.throwIfAborted();
    const usePaddle = model.quality === 'paddle';
    const detectorId = model.detector || 'paddle-detection';
    const recognizerId = model.recognizer || 'paddle-recognition';
    const assetKey = detectorId + '/' + recognizerId;
    const alreadyLoaded = usePaddle && !!paddle && paddleAssets === assetKey;
    if (usePaddle) {
      clearTimeout(releasePaddle);
      if (!alreadyLoaded) clearPaddleWorker();
      worker = paddle ?? new Worker(new URL('./paddle-worker.ts', import.meta.url), { type: 'module' });
    } else worker = new Worker(workerUrl);
    function exchange(data: object, transfer: Transferable[], report?: (fraction: number) => void): Promise<StripResult> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => fail(Error('Bộ nhận chữ quá thời gian xử lý ảnh.')), 90_000);
        function fail(cause: unknown) {
          clearTimeout(timer);
          rejectPending = undefined;
          reject(cause);
        }
        rejectPending = fail;
        worker!.onerror = e => fail(Error(e.message || 'Không khởi động được bộ nhận chữ.'));
        worker!.onmessageerror = () => fail(Error('Không đọc được kết quả nhận chữ.'));
        worker!.onmessage = ({ data: reply }) => {
          if (typeof reply.progress === 'number') report?.(reply.progress);
          else if (reply.error) fail(Error(reply.error));
          else {
            clearTimeout(timer);
            rejectPending = undefined;
            resolve(reply);
          }
        };
        worker!.postMessage(data, transfer);
      });
    }
    if (usePaddle && !alreadyLoaded) {
      const detector = await invoke<ArrayBuffer>('ocr_model_read', { id: detectorId });
      signal.throwIfAborted();
      const recognizer = await invoke<ArrayBuffer>('ocr_model_read', { id: recognizerId });
      signal.throwIfAborted();
      await exchange({ type: 'init', detector, recognizer, recognizerId }, [detector, recognizer]);
      paddle = worker;
      paddleAssets = assetKey;
    }
    if (!usePaddle) {
      const bytes = await invoke<ArrayBuffer>('ocr_model_read', { id: model.id });
      signal.throwIfAborted();
      await exchange({
        type: 'init', loader: new URL(loaderUrl, location.href).href, wasm: new URL(wasmUrl, location.href).href,
        lang: model.language, model: bytes, comic,
      }, [bytes]);
    }
    for (let from = start; from < end; from += stripHeight) {
      const to = Math.min(end, from + stripHeight);
      const stripTop = Math.max(start, from - overlap);
      const stripEnd = Math.min(end, to + overlap);
      const parts: { image: ImageBitmap; y: number }[] = [];
      try {
        for (const page of pages) {
          const top = Math.max(page.top, stripTop);
          const bottom = Math.min(page.top + page.height, stripEnd);
          if (bottom <= top) continue;
          const scale = page.image.naturalHeight / page.height;
          const srcTop = Math.round((top - page.top) * scale);
          const srcEnd = Math.round((bottom - page.top) * scale);
          const bitmap = await createImageBitmap(page.image, 0, srcTop, page.image.naturalWidth,
            Math.max(1, Math.min(page.image.naturalHeight - srcTop, srcEnd - srcTop)), {
              resizeWidth: width, resizeHeight: bottom - top, resizeQuality: 'high',
            });
          parts.push({ image: bitmap, y: top - stripTop });
          signal.throwIfAborted();
        }
        const reply = await exchange({ parts, width, height: stripEnd - stripTop }, parts.map(part => part.image),
          fraction => progress((from - start + (to - from) * fraction) / (end - start)));
        if (reply.text) pieces.push(reply.text);
        for (const line of reply.lines ?? []) {
          const y = stripTop + line.y;
          const center = y + line.height / 2;
          if (center >= from && center < to) lines.push({ ...line, y, block: from + ':' + line.block });
        }
      } finally {
        for (const part of parts) part.image.close();
      }
      progress((to - start) / (end - start));
    }
    const regions = layoutOcr(lines, merge, comic, model.language.endsWith('_vert')).filter(region =>
      !comic || region.y < focus.top + focus.height && region.y + region.height > focus.top);
    return {
      regions, lines, width, pages: pages.map(({ page, top, height }): PageBounds => ({ page, top, height })),
      text: regions.length ? regions.map(region => region.text).join(merge ? '\n\n' : '\n') : comic ? '' : pieces.join('\n\n'),
    };
  } catch (error) {
    if (worker && worker === paddle) clearPaddleWorker();
    throw error;
  } finally {
    if (worker && worker === paddle) releasePaddle = setTimeout(clearPaddleWorker, 25_000);
    else worker?.terminate();
    signal.removeEventListener('abort', abort);
    occupied = false;
  }
}
