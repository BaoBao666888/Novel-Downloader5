import type { BufferAppendingData } from 'hls.js';
import { desktopHlsLoader, type Playable } from './vbook-playback';

const rate = 16_000;
const maxBytes = 24 * 1024 * 1024;
type AudioBufferType = 'audio' | 'audiovideo';
type Fragment = { start: number; end: number; init: Uint8Array; data: Uint8Array };

async function encodeWindow(fragments: Fragment[], start: number, end: number, signal: AbortSignal) {
  const decoder = new OfflineAudioContext(1, 1, rate);
  const output = new Uint8Array(Math.ceil((end - start) * rate) * 2);
  const pcm = new DataView(output.buffer);
  let written = 0;
  for (const fragment of fragments) {
    signal.throwIfAborted();
    const input = new Uint8Array(fragment.init.length + fragment.data.length);
    input.set(fragment.init);
    input.set(fragment.data, fragment.init.length);
    const audio = await decoder.decodeAudioData(input.buffer);
    const offset = Math.round((fragment.start - start) * rate);
    const first = Math.max(0, offset, written);
    const last = Math.min(output.length / 2, offset + audio.length, Math.ceil((fragment.end - start) * rate));
    const channels = Array.from({ length: audio.numberOfChannels }, (_, channel) => audio.getChannelData(channel));
    for (let i = first; i < last; i++) {
      let sum = 0;
      for (const channel of channels) sum += channel[i - offset];
      const sample = Math.max(-1, Math.min(1, sum / channels.length));
      pcm.setInt16(i * 2, Math.round(sample * 32767), true);
    }
    written = Math.max(written, last);
  }
  signal.throwIfAborted();
  let packed = '';
  for (let i = 0; i < output.length; i += 4096) packed += String.fromCharCode(...output.subarray(i, i + 4096));
  return btoa(packed);
}

export async function readHlsCaptionWindow(source: Playable, start: number, end: number, audioTrack: number, signal: AbortSignal) {
  const { default: Hls } = await import('hls.js');
  signal.throwIfAborted();
  if (!Hls.isSupported()) throw Error('Thiết bị chưa hỗ trợ đọc âm thanh từ luồng HLS.');
  const media = document.createElement('video');
  media.muted = true;
  const span = end - start;
  const player = new Hls({
    autoStartLoad: false,
    enableWorker: false,
    startLevel: 0,
    maxBufferLength: span + 1,
    maxMaxBufferLength: span + 2,
    maxBufferSize: maxBytes,
    backBufferLength: 0,
    loader: desktopHlsLoader(source, maxBytes),
  });
  let cancel = () => {};
  let timeout: ReturnType<typeof setTimeout> | undefined;
  function dispose() {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
    player.destroy();
    media.removeAttribute('src');
    media.load();
  }
  let fragments: Fragment[];
  try {
    fragments = await new Promise<Fragment[]>((resolve, reject) => {
      const init = new Map<AudioBufferType, Uint8Array>();
      const queue: Fragment[] = [];
      let position = start;
      let bytes = 0;
      cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, { once: true });
      timeout = setTimeout(() => reject(Error('Hết thời gian tải đoạn âm thanh.')), 75_000);

      player.on(Hls.Events.MEDIA_ATTACHED, () => player.loadSource(source.url));
      player.on(Hls.Events.MANIFEST_PARSED, () => {
        if (audioTrack >= 0 && player.audioTracks[audioTrack]) player.audioTrack = audioTrack;
        player.startLoad(Math.max(0, start - 0.5));
      });
      player.on(Hls.Events.ERROR, (_, detail) => {
        if (detail.fatal) reject(Error(detail.reason || detail.details));
      });
      player.on(Hls.Events.BUFFER_CODECS, (_, tracks) => {
        for (const type of ['audio', 'audiovideo'] as const) {
          const segment = tracks[type]?.initSegment;
          if (segment?.length && segment.length <= 1024 * 1024) init.set(type, segment);
        }
      });
      player.on(Hls.Events.BUFFER_APPENDING, (_, entry: BufferAppendingData) => {
        const { type, parent, frag, part, data } = entry;
        if (type !== 'audio' && type !== 'audiovideo' || frag.sn === 'initSegment') return;
        const selected = player.audioTrack;
        if (selected >= 0 ? parent !== 'audio' || frag.level !== selected : parent !== 'main') return;
        const header = init.get(type);
        if (!header || !data.length || data === header) return;
        const segment = part ?? frag;
        const timing = segment.elementaryStreams.audio ?? segment.elementaryStreams.audiovideo;
        const from = timing?.startPTS ?? segment.start;
        const until = timing?.endPTS ?? segment.start + segment.duration;
        if (!Number.isFinite(from) || !Number.isFinite(until) || until <= position || from >= end) return;
        if (from > position + .35) {
          reject(Error('Luồng phát thiếu một đoạn âm thanh.'));
          return;
        }
        bytes += data.length;
        if (bytes > maxBytes || queue.length >= 72) {
          reject(Error('Đoạn âm thanh vượt giới hạn xử lý.'));
          return;
        }
        queue.push({ start: from, end: until, init: header, data });
        position = until;
        if (position >= end - .2) resolve(queue);
      });
      player.attachMedia(media);
    });
  } finally { dispose(); }
  return encodeWindow(fragments, start, end, signal);
}
