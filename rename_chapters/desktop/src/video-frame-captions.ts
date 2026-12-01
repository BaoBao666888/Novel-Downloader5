import { Channel, invoke } from '@tauri-apps/api/core';
import { offlineAsrCached, offlineAsrStart, offlineAsrStop, vbookRegisterMedia, vbookReleaseMedia, type RecognizedSubtitleTrack, type SubtitleBookContext } from './studio';
import type { OcrLine } from './ocr-layout';
import type { OcrModel } from './ocr-runtime';
import { desktopHlsLoader, isHls, type Playable } from './vbook-playback';
import type Hls from 'hls.js';
import type { SubtitleCue } from './video-subtitles';

const modelLanguages: Record<string, string> = { zh: 'chi_sim', yue: 'chi_tra', 'zh-hant': 'chi_tra', ja: 'jpn', ko: 'kor', en: 'eng', vi: 'vie', th: 'tha', de: 'deu', fr: 'fra', es: 'spa', id: 'ind' };

export function captionModels(models: OcrModel[], language: string, powerful = false) {
  const lang = modelLanguages[language] ?? 'chi_sim';
  return models.filter(m => m.language === lang).sort((a, b) => {
    const score = (m: OcrModel) => Number(m.installed) * 10 + (lang === 'vie' ? Number(m.quality === 'best') : Number(m.quality === 'paddle') * 2 + Number(powerful ? m.id.startsWith('paddle-server') : m.id === 'paddle-' + lang));
    return score(b) - score(a);
  });
}

function captionText(lines: OcrLine[], width: number) {
  // Avoid counters/logos at the corners. Preserve punctuation and bilingual lines.
  return lines.filter(l => l.width > 0 && Math.abs(l.x + l.width / 2 - width / 2) < width * .33 && /[\p{L}\p{N}]/u.test(l.text))
    .sort((a, b) => Math.abs(a.y - b.y) < Math.min(a.height, b.height) * .45 ? a.x - b.x : a.y - b.y)
    .map(l => l.text.trim()).filter(Boolean).slice(-4).join('\n');
}

function addSample(cues: SubtitleCue[], start: number, end: number, text: string) {
  const keep = cues.flatMap(c => c.end <= start || c.start >= end ? [c] :
    [c.start < start ? { ...c, end: start } : undefined, c.end > end ? { ...c, start: end } : undefined].filter((x): x is SubtitleCue => !!x));
  keep.push({ start, end, text });
  keep.sort((a, b) => a.start - b.start);
  const joined: SubtitleCue[] = [];
  for (const cue of keep) {
    const previous = joined.at(-1);
    if (previous?.text === cue.text && cue.start - previous.end < .12) previous.end = cue.end;
    else joined.push({ ...cue });
  }
  return joined;
}

// Bound every metadata/seek wait. Detaching the reader also releases the auxiliary decoder.
function waitForVideo(video: HTMLVideoElement, event: string, signal: AbortSignal, action: () => void) {
  return new Promise<void>((resolve, reject) => {
    const finish = (reason?: Error) => {
      clearTimeout(timer);
      video.removeEventListener(event, ready);
      video.removeEventListener('error', failed);
      signal.removeEventListener('abort', cancelled);
      if (reason) reject(reason); else resolve();
    };
    const ready = () => finish();
    const failed = () => finish(Error('Không lấy được khung hình của luồng này.'));
    const cancelled = () => finish(new DOMException('Đã dừng', 'AbortError'));
    const timer = setTimeout(failed, 8000);
    video.addEventListener(event, ready, { once: true });
    video.addEventListener('error', failed, { once: true });
    signal.addEventListener('abort', cancelled, { once: true });
    if (signal.aborted) cancelled(); else action();
  });
}

export type FrameRegion = { x: number; y: number; w: number; h: number };
export const defaultRegion: FrameRegion = { x: 0, y: .53, w: 1, h: .47 };
type FrameOptions = { video: HTMLVideoElement; model: OcrModel; book: SubtitleBookContext; identity: string;
  preview?: (player:HTMLVideoElement)=>void; region?: FrameRegion; fps?: number; progress?: (at: number, frames: number, cached: boolean) => void; language: string; auto: boolean; live: boolean; mediaSource?: Playable; signal: AbortSignal;
  publish: (cues: SubtitleCue[], track: RecognizedSubtitleTrack) => void; status: (text: string) => void };

export async function readVideoFrames({video, model, book, identity, language, region = defaultRegion, fps = 2, progress, preview, live, mediaSource, signal, publish, status}: FrameOptions) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) throw Error('Không đọc được hình từ video.');
  const session = await offlineAsrStart();
  const span = live ? 6 : 18;
  const track = 'frame-ocr-v1|' + model.id + '|' + [region.x,region.y,region.w,region.h,fps].join(',') + '|' + identity + (live ? '|' + session : '');
  const descriptor = { track, model: 'tiny' as const, language, live, origin_ms: 0 };
  let decoder: HTMLVideoElement | undefined;
  let auxiliaryHls: Hls | undefined;
  let proxyKey: string | undefined;
  let job: number | undefined;
  let generation: number | undefined;
  let lastSample = -Infinity;
  let highWindow = 0;
  let current = -1;
  let cues: SubtitleCue[] = [];
  let restored: SubtitleCue[] = [];
  let samples = 0;
  let dirty = false;
  let lastWrite = 0;
  async function flush() {
    if (!dirty || current < 0) return;
    await invoke('save_ocr_caption_window', {book, clip:{...descriptor,window:current}, generation, cues, session});
    dirty = false;
    lastWrite = performance.now();
  }
  const interval = 1 / fps;
  const stop = () => { if (job !== undefined) void invoke('ocr_job_stop', { number: job }).catch(() => {}); };
  const delay = () => new Promise<void>(resolve => setTimeout(resolve, 180));
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    job = await invoke<number>('ocr_job_start', { id: model.id, comic: false, progress: new Channel<number>() });
    status('Đang đọc chữ trong hình');
    // A seekable second decoder can scan a few seconds ahead without moving playback.
    // MSE and live streams continue sampling the displayed frame.
    const hlsInput = mediaSource && (mediaSource.playlist || isHls(mediaSource.url,mediaSource.mimeType,mediaSource.type)) ? mediaSource : undefined;
    if (!live && Number.isFinite(video.duration) && video.currentSrc && (!video.currentSrc.startsWith('blob:') || hlsInput)) {
      const candidate = document.createElement('video');
      candidate.muted = true;
      candidate.crossOrigin = 'anonymous';
      let url = video.currentSrc;
      try {
        if (hlsInput && url.startsWith('blob:')) {
          const {default: Hls} = await import('hls.js');
          signal.throwIfAborted();
          if (!Hls.isSupported()) throw Error('Không có bộ đọc HLS.');
          const stream = new Hls({enableWorker:false, maxBufferLength:8,maxMaxBufferLength:12,backBufferLength:2,
            startPosition:video.currentTime, loader:desktopHlsLoader(hlsInput)});
          auxiliaryHls = stream;
          await waitForVideo(candidate, 'loadeddata', signal, ()=>{
            stream.attachMedia(candidate);
            stream.loadSource(hlsInput.url);
          });
        } else {
          if (/^https?:/i.test(url) && !url.startsWith('http://studio-media.localhost/') && mediaSource) {
            const registered = await vbookRegisterMedia(mediaSource.url, mediaSource.mimeType, mediaSource.headers);
            [url, proxyKey] = registered;
          }
          await waitForVideo(candidate, 'loadeddata', signal, () => { candidate.src = url; });
        }
        decoder = candidate;
      } catch {
        auxiliaryHls?.destroy(); auxiliaryHls = undefined;
        candidate.removeAttribute('src'); candidate.load();
        signal.throwIfAborted();
      }
    }
    while (!signal.aborted) {
      if (video.readyState < 2 || video.seeking || !video.videoWidth) { await delay(); continue; }
      const now = video.currentTime;
      const lookAhead = decoder && !live && Number.isFinite(video.duration);
      let at = now;
      if (lookAhead && lastSample >= now - 1 && lastSample <= now + 5) {
        at = lastSample + interval;
        if (at > now + 4 || at >= video.duration) { await delay(); continue; }
      } else if (!lookAhead && Math.abs(now - lastSample) < interval) { await delay(); continue; }
      at = Math.floor((at + 1e-6) / interval) * interval;
      const index = Math.floor(at / span);
      if (!Number.isFinite(index) || index < 0 || index > 65535) throw Error('Mốc thời gian vượt phạm vi nhận chữ.');
      const clip = { ...descriptor, window: index };
      if (current !== index) {
        await flush();
        const cache = await offlineAsrCached(book, clip);
        signal.throwIfAborted();
        generation ??= cache.generation;
        if (generation !== cache.generation) throw Error('Bộ nhớ phụ đề vừa thay đổi.');
        current = index;
        restored = cache.cues ?? [];
        cues = restored;
        highWindow = Math.max(highWindow, index + 1);
      }
      const base = index * span;
      const offset = at - base;
      const cached = restored.find(c => c.start <= offset && c.end > offset);
      lastSample = lookAhead ? at : now;
      let text = cached?.text;
      if (!cached) {
        const top = Math.floor(video.videoHeight * region.y);
        const left = Math.floor(video.videoWidth * region.x);
        const width = Math.max(1, Math.round(video.videoWidth * region.w));
        const height = Math.max(1, Math.round(video.videoHeight * region.h));
        const scale = Math.min(1, 1152 / width, 640 / height);
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const frame = async () => {
          if (decoder && Math.abs(decoder.currentTime - at) > .02) {
            await waitForVideo(decoder, 'seeked', signal, () => { decoder!.currentTime = at; });
          }
          ctx.drawImage(decoder ?? video, left, top, width, height, 0, 0, canvas.width, canvas.height);
          return ctx.getImageData(0, 0, canvas.width, canvas.height);
        };
        let pixels: ImageData;
        try { pixels = await frame(); }
        catch (cause) {
          if (decoder || live || !(cause instanceof DOMException) || cause.name !== 'SecurityError') throw cause;
          let url = video.currentSrc;
          if (!url.startsWith('http://studio-media.localhost/') && !url.startsWith('studio-media://localhost/')) {
            if (!mediaSource || !/^https?:/i.test(url)) throw Error('Luồng này chỉ hỗ trợ nhận giọng nói.');
            const endpoint = await vbookRegisterMedia(mediaSource.url, mediaSource.mimeType, mediaSource.headers);
            url = endpoint[0];
            proxyKey = endpoint[1];
          }
          decoder = document.createElement('video');
          decoder.muted = true;
          decoder.crossOrigin = 'anonymous';
          await waitForVideo(decoder, 'loadeddata', signal, () => { decoder!.src = url; });
          // Reset a tainted canvas before drawing from the Studio media service.
          canvas.width = canvas.width;
          pixels = await frame();
        }
        const input = new Uint8Array(8 + pixels.data.length);
        const header = new DataView(input.buffer);
        header.setUint32(0, canvas.width, true);
        header.setUint32(4, canvas.height, true);
        input.set(pixels.data, 8);
        const result = await invoke<{lines: OcrLine[]}>('ocr_recognize_strip', input, {headers: {'x-studio-ocr-job': String(job)}});
        signal.throwIfAborted();
        text = captionText(result.lines ?? [], canvas.width);
        cues = addSample(cues, offset, Math.min(span, offset + interval), text);
      }
      preview?.(cached ? video : decoder ?? video);
      progress?.(at, ++samples, Boolean(cached));
      publish(cues.filter(c => c.text).map(c => ({ ...c, start: base + c.start, end: base + c.end })), { ...descriptor, windows: highWindow });
      if (!cached) {
        dirty = true;
        if (performance.now()-lastWrite >= 1200) await flush();
        signal.throwIfAborted();
      }
    }
  } finally {
    auxiliaryHls?.destroy();
    if (decoder) { decoder.pause(); decoder.removeAttribute('src'); decoder.load(); }
    if (proxyKey) await vbookReleaseMedia(proxyKey).catch(() => {});
    stop();
    signal.removeEventListener('abort', stop);
    try { await flush(); } finally { await offlineAsrStop(session).catch(() => {}); }
  }
}
