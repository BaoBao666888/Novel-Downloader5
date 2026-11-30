import { Channel, invoke } from '@tauri-apps/api/core';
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
export async function recognizeImages(images: OcrImage[], anchor: number, model: OcrModel, comic: boolean,
  merge: boolean, signal: AbortSignal, progress: (fraction: number) => void) {
  signal.throwIfAborted();
  if (occupied) throw Error('Đang nhận chữ ở ảnh khác.');
  if (!images.length || images.some(({ image }) => !image.naturalWidth || !image.naturalHeight
    || image.naturalWidth * image.naturalHeight > 64_000_000)) {
    throw Error('Có ảnh quá lớn hoặc chưa đọc được. Hãy cắt ảnh rồi thử lại.');
  }
  const main = images.find(item => item.page === anchor);
  if (!main) throw Error('Không tìm thấy trang cần nhận chữ.');
  const width = Math.min(1800, main.image.naturalWidth);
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
  let number: number | undefined;
  let stop: Promise<void> | undefined;
  let pendingProgress: ((fraction: number) => void) | undefined;
  const channel = new Channel<number>();
  channel.onmessage = fraction => pendingProgress?.(fraction);
  const stopJob = () => {
    if (number !== undefined) stop ??= invoke<void>('ocr_job_stop', { number }).catch(() => {});
  };
  signal.addEventListener('abort', stopJob, { once: true });
  try {
    signal.throwIfAborted();
    number = await invoke<number>('ocr_job_start', { id: model.id, comic, progress: channel });
    signal.throwIfAborted();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!context) throw Error('Không mở được ảnh để nhận chữ.');
    canvas.width = width;
    for (let from = start; from < end; from += stripHeight) {
      const to = Math.min(end, from + stripHeight);
      const stripTop = Math.max(start, from - overlap);
      const stripEnd = Math.min(end, to + overlap);
      canvas.height = stripEnd - stripTop;
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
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
        try { context.drawImage(bitmap, 0, top - stripTop); } finally { bitmap.close(); }
        signal.throwIfAborted();
      }
      const pixels = context.getImageData(0, 0, width, canvas.height).data;
      const input = new Uint8Array(8 + pixels.length);
      const header = new DataView(input.buffer);
      header.setUint32(0, width, true);
      header.setUint32(4, canvas.height, true);
      input.set(pixels, 8);
      pendingProgress = fraction => progress((from - start + (to - from) * fraction) / (end - start));
      const reply = await invoke<StripResult>('ocr_recognize_strip', input, {
        headers: { 'x-studio-ocr-job': String(number) },
      });
      signal.throwIfAborted();
      pendingProgress = undefined;
      if (reply.text) pieces.push(reply.text);
      for (const line of reply.lines ?? []) {
        const y = stripTop + line.y;
        const center = y + line.height / 2;
        if (center >= from && center < to) lines.push({ ...line, y, block: from + ':' + (line.block ?? '') });
      }
      progress((to - start) / (end - start));
    }
    const regions = layoutOcr(lines, merge, comic, model.language.endsWith('_vert')).filter(region =>
      !comic || region.y < focus.top + focus.height && region.y + region.height > focus.top);
    return {
      regions, lines, width, pages: pages.map(({ page, top, height }): PageBounds => ({ page, top, height })),
      text: regions.length ? regions.map(region => region.text).join(merge ? '\n\n' : '\n') : comic ? '' : pieces.join('\n\n'),
    };
  } finally {
    pendingProgress = undefined;
    signal.removeEventListener('abort', stopJob);
    stopJob();
    await stop;
    occupied = false;
  }
}
