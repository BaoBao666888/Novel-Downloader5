import { Channel, invoke } from '@tauri-apps/api/core';
import { offlineAsrCached, offlineAsrStart, offlineAsrStop, vbookRegisterMedia, vbookReleaseMedia, type RecognizedSubtitleTrack, type SubtitleBookContext } from './studio';
import type { OcrLine } from './ocr-layout';
import type { OcrModel } from './ocr-runtime';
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
  if (text) keep.push({ start, end, text });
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

type FrameOptions = { video: HTMLVideoElement; model: OcrModel; book: SubtitleBookContext; identity: string;
  language: string; auto: boolean; live: boolean; mediaSource?: { url: string; mimeType: string; headers: Record<string, string> }; signal: AbortSignal;
  publish: (cues: SubtitleCue[], track: RecognizedSubtitleTrack) => void; status: (text: string) => void };

export async function readVideoFrames({video, model, book, identity, language, auto, live, mediaSource, signal, publish, status}: FrameOptions) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) throw Error('Không đọc được hình từ video.');
  const session = await offlineAsrStart();
  const span = live ? 6 : 18;
  const track = 'frame-ocr-v1|' + model.id + '|' + identity + (live ? '|' + session : '');
  const descriptor = { track, model: 'tiny' as const, language, live, origin_ms: 0 };
  let decoder: HTMLVideoElement | undefined;
  let proxyKey: string | undefined;
  let job: number | undefined;
  let generation: number | undefined;
  let lastSample = -Infinity;
  let highWindow = 0;
  let current = -1;
  let cues: SubtitleCue[] = [];
  let restored: SubtitleCue[] = [];
  let samples = 0;
  const observed = new Set<string>();
  let probing = auto;
  const stop = () => { if (job !== undefined) void invoke('ocr_job_stop', { number: job }).catch(() => {}); };
  const delay = () => new Promise<void>(resolve => setTimeout(resolve, 180));
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    job = await invoke<number>('ocr_job_start', { id: model.id, comic: false, progress: new Channel<number>() });
    status(auto ? 'Đang tìm chữ trong hình…' : 'Đang đọc chữ trong hình');
    while (!signal.aborted) {
      if (video.readyState < 2 || video.seeking || !video.videoWidth || Math.abs(video.currentTime - lastSample) < .72) { await delay(); continue; }
      const at = video.currentTime;
      const index = Math.floor(at / span);
      if (!Number.isFinite(index) || index < 0 || index > 65535) throw Error('Mốc thời gian vượt phạm vi nhận chữ.');
      const clip = { ...descriptor, window: index };
      if (current !== index) {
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
      lastSample = at;
      let text = cached?.text;
      if (!cached) {
        const top = Math.floor(video.videoHeight * .53);
        const height = Math.max(1, video.videoHeight - top);
        const scale = Math.min(1, 1152 / video.videoWidth, 640 / height);
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const frame = async () => {
          if (decoder && Math.abs(decoder.currentTime - at) > .02) {
            await waitForVideo(decoder, 'seeked', signal, () => { decoder!.currentTime = at; });
          }
          ctx.drawImage(decoder ?? video, 0, top, video.videoWidth, height, 0, 0, canvas.width, canvas.height);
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
        cues = addSample(cues, offset, Math.min(span, offset + 1.15), text);
      }
      if (text) observed.add(text);
      if (probing && observed.size >= 2) {
        probing = false;
        status('Đang đọc chữ trong hình');
      }
      if (probing && ++samples >= 12) throw Error('Chưa tìm thấy dòng phụ đề thay đổi.');
      if (!probing && !cached && text) {
        await invoke('save_ocr_caption_window', { book, clip, generation, cues, session });
        signal.throwIfAborted();
      }
      if (!probing) publish(cues.map(c => ({ ...c, start: base + c.start, end: base + c.end })), { ...descriptor, windows: highWindow });
      if (!probing) observed.clear();
    }
  } finally {
    if (decoder) { decoder.pause(); decoder.removeAttribute('src'); decoder.load(); }
    if (proxyKey) await vbookReleaseMedia(proxyKey).catch(() => {});
    stop();
    signal.removeEventListener('abort', stop);
    await offlineAsrStop(session).catch(() => {});
  }
}
