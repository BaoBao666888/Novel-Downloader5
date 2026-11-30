import { invoke } from '@tauri-apps/api/core';
import workerUrl from './ocr-worker.js?url&no-inline';
import loaderUrl from 'tesseract.js-core/tesseract-core-lstm.js?url';
import wasmUrl from 'tesseract.js-core/tesseract-core-lstm.wasm?url';

export type OcrModel = { id: string; label: string; bytes: number; installed: boolean };
export const listOcrModels = () => invoke<OcrModel[]>('ocr_models');
export const changeOcrModel = (id: string, install: boolean) => invoke<void>('ocr_model_change', { id, install });

let occupied = false;
export async function recognizeImage(image: HTMLImageElement, lang: string, comic: boolean, signal: AbortSignal, progress: (fraction: number) => void) {
  if (occupied) throw Error('Đang nhận chữ ở ảnh khác.');
  const width = image.naturalWidth, height = image.naturalHeight;
  if (!width || !height || width * height > 64_000_000) throw Error('Ảnh quá lớn hoặc chưa đọc được. Hãy cắt ảnh rồi thử lại.');
  occupied = true;
  let worker: Worker | undefined;
  let rejectPending: ((reason: unknown) => void) | undefined;
  const abort = () => { worker?.terminate(); rejectPending?.(new DOMException('Đã dừng', 'AbortError')); };
  signal.addEventListener('abort', abort, { once: true });
  try {
    signal.throwIfAborted();
    const model = await invoke<ArrayBuffer>('ocr_model_read', { id: lang });
    signal.throwIfAborted();
    worker = new Worker(workerUrl);
    let done = 0, rows = 0;
    function exchange(data: object, transfer: Transferable[]): Promise<{ text?: string }> {
      return new Promise((resolve, reject) => {
        rejectPending = reject;
        worker!.onerror = e => reject(Error(e.message || 'Không khởi động được bộ nhận chữ.'));
        worker!.onmessage = ({ data: reply }) => {
          if (typeof reply.progress === 'number') progress((done + rows * reply.progress) / height);
          else if (reply.error) reject(Error(reply.error));
          else resolve(reply);
        };
        worker!.postMessage(data, transfer);
      });
    }
    await exchange({ type: 'init', loader: new URL(loaderUrl, location.href).href, wasm: new URL(wasmUrl, location.href).href, lang, model, comic }, [model]);
    const scale = Math.min(1, 1800 / width);
    const targetWidth = Math.max(1, Math.round(width * scale));
    const maxRows = Math.max(1, Math.floor(Math.min(2400, 2_500_000 / targetWidth) / scale));
    const pieces: string[] = [];
    while (done < height) {
      rows = Math.min(maxRows, height - done);
      const bitmap = await createImageBitmap(image, 0, done, width, rows, {
        resizeWidth: targetWidth, resizeHeight: Math.max(1, Math.round(rows * scale)), resizeQuality: 'high',
      });
      if (signal.aborted) { bitmap.close(); signal.throwIfAborted(); }
      const { text } = await exchange({ image: bitmap }, [bitmap]);
      if (text) pieces.push(text);
      done += rows;
      progress(done / height);
    }
    return pieces.join('\n\n');
  } finally {
    worker?.terminate();
    signal.removeEventListener('abort', abort);
    occupied = false;
  }
}
