import { invoke } from '@tauri-apps/api/core';
import { embeddedHlsResource, type Playable } from './vbook-playback';

type Box = { type: string; start: number; end: number; body: number };

function u32(bytes: Uint8Array, at: number) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(at);
}

function* boxes(bytes: Uint8Array, start = 0, end = bytes.length): Generator<Box> {
  for (let pos = start; pos + 8 <= end;) {
    const size = u32(bytes, pos);
    const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8));
    const header = size === 1 ? 16 : 8;
    if (pos + header > end) return;
    const length = size === 0 ? end - pos : size === 1
      ? u32(bytes, pos + 8) * 0x100000000 + u32(bytes, pos + 12) : size;
    if (length < header || pos + length > end) return;
    yield { type, start: pos, end: pos + length, body: pos + header };
    pos += length;
  }
}

function find(bytes: Uint8Array, name: string, parent?: Box, skip = 0) {
  for (const box of boxes(bytes, (parent?.body ?? 0) + skip, parent?.end)) {
    if (box.type === name) return box;
  }
}

function videoSample(init: Uint8Array) {
  const moov = find(init, 'moov');
  if (!moov) return;
  for (const trak of boxes(init, moov.body, moov.end)) {
    if (trak.type !== 'trak') continue;
    const mdia = find(init, 'mdia', trak);
    const minf = mdia && find(init, 'minf', mdia);
    const stbl = minf && find(init, 'stbl', minf);
    const stsd = stbl && find(init, 'stsd', stbl);
    if (!mdia || !minf || !stbl || !stsd) continue;
    for (const entry of boxes(init, stsd.body + 8, stsd.end)) {
      if (['vvc1', 'vvi1', 'bvc2', 'hvc1', 'hev1'].includes(entry.type)) {
        return { codec: entry.type, trak, entry, parents: [moov, trak, mdia, minf, stbl, stsd, entry] };
      }
    }
  }
}
type VideoSample = NonNullable<ReturnType<typeof videoSample>>;

function firstVideoSample(init: Uint8Array, track: VideoSample, fragment: Uint8Array) {
  const tkhd = find(init, 'tkhd', track.trak);
  const moof = find(fragment, 'moof');
  if (!tkhd || !moof) return;
  const idOffset = tkhd.body + (init[tkhd.body] === 1 ? 20 : 12);
  if (idOffset + 4 > tkhd.end) return;
  const trackId = u32(init, idOffset);
  for (const traf of boxes(fragment, moof.body, moof.end)) {
    if (traf.type !== 'traf') continue;
    const tfhd = find(fragment, 'tfhd', traf);
    const trun = find(fragment, 'trun', traf);
    if (!tfhd || !trun || tfhd.body + 8 > tfhd.end || trun.body + 12 > trun.end
        || u32(fragment, tfhd.body + 4) !== trackId) continue;
    const flags = u32(fragment, tfhd.body) & 0xffffff;
    const runFlags = u32(fragment, trun.body) & 0xffffff;
    // Fragmented playlists use offsets from moof. File-relative offsets cannot
    // be reused after combining segments into one temporary file.
    if (flags & 1 || !(flags & 0x20000) || !(runFlags & 1) || u32(fragment, trun.body + 4) === 0) return;
    const start = moof.start + (u32(fragment, trun.body + 8) | 0);
    const sampleSizeOffset = trun.body + 12 + ((runFlags & 4) ? 4 : 0) + ((runFlags & 0x100) ? 4 : 0);
    const defaultSizeOffset = tfhd.body + 8 + ((flags & 2) ? 4 : 0) + ((flags & 8) ? 4 : 0);
    const size = runFlags & 0x200 && sampleSizeOffset + 4 <= trun.end ? u32(fragment, sampleSizeOffset)
      : flags & 0x10 && defaultSizeOffset + 4 <= tfhd.end ? u32(fragment, defaultSizeOffset) : 0;
    const mdat = find(fragment, 'mdat');
    if (size > 0 && mdat && start >= mdat.body && start + size <= mdat.end) {
      return fragment.subarray(start, start + size);
    }
  }
}

function vvcConfiguration(sample: Uint8Array) {
  const arrays = new Map<number, Uint8Array[]>();
  for (let offset = 0; offset + 6 <= sample.length;) {
    const length = u32(sample, offset);
    const start = offset + 4;
    if (length < 2 || start + length > sample.length) return;
    const type = sample[start + 1] >>> 3;
    if (type <= 11) break; // VCL NAL, following the parameter sets.
    if (type >= 14 && type <= 16 && length <= 0xffff) {
      const units = arrays.get(type) ?? [];
      units.push(sample.subarray(start, start + length));
      arrays.set(type, units);
    }
    offset = start + length;
  }
  if (!arrays.has(15) || !arrays.has(16)) return;
  const output: number[] = [0, 0, 0, 0, 0xfe, arrays.size]; // full box, four-byte NAL sizes, no PTL.
  for (const [type, units] of arrays) {
    output.push(type, units.length >>> 8, units.length & 255);
    for (const nal of units) {
      output.push(nal.length >>> 8, nal.length & 255);
      for (const byte of nal) output.push(byte);
    }
  }
  return Uint8Array.from(output);
}

function normalizeByteVC2(init: Uint8Array, info: VideoSample, first: Uint8Array) {
  const config = find(init, 'bv2C', info.entry, 78);
  const sample = firstVideoSample(init, info, first);
  const record = sample && vvcConfiguration(sample);
  if (!config || !record || [...info.parents, config].some(box => box.body - box.start !== 8)) {
    throw Error('Không đọc được tham số của luồng ByteVC2.');
  }
  const size = 8 + record.byteLength;
  const delta = size - (config.end - config.start);
  const bytes = new Uint8Array(init.length + delta);
  bytes.set(init.subarray(0, config.start));
  bytes.set(record, config.start + 8);
  bytes.set(init.subarray(config.end), config.start + size);
  const view = new DataView(bytes.buffer);
  view.setUint32(config.start, size);
  bytes.set([118, 118, 99, 67], config.start + 4); // vvcC
  bytes.set([118, 118, 105, 49], info.entry.start + 4); // vvi1 permits in-band parameter sets.
  for (const box of info.parents) view.setUint32(box.start, box.end - box.start + delta);
  return bytes;
}

export function embeddedMp4Playback(source: Playable) {
  if (!source.playlist || !source.resources) return;
  let initAddress = '';
  const segments: string[] = [];
  for (const line of source.playlist.split('\n')) {
    if (/^#EXT-X-(?:STREAM-INF|BYTERANGE|DISCONTINUITY|KEY):/.test(line) || line === '#EXT-X-DISCONTINUITY') return;
    if (line.startsWith('#EXT-X-MAP:')) {
      if (initAddress) return;
      initAddress = line.match(/\bURI="([^"]+)"/)?.[1] ?? '';
    } else if (line && !line.startsWith('#')) {
      if (!source.resources.has(line)) return;
      segments.push(line);
    }
  }
  if (!initAddress || !segments.length || !source.resources.has(initAddress)) return;
  const init = new Uint8Array(embeddedHlsResource(source, initAddress)!);
  const video = videoSample(init);
  if (!video) return;
  return {
    vvc: video.codec === 'bvc2' || video.codec === 'vvc1' || video.codec === 'vvi1',
    async prepare(signal: AbortSignal, onKey: (key: string) => void) {
      const key = await invoke<string>('media_compat_begin');
      onKey(key);
      try {
        function bytes(address: string) { return new Uint8Array(embeddedHlsResource(source, address)!); }
        function append(data: Uint8Array) {
          signal.throwIfAborted();
          return invoke<void>('media_compat_append', data, { headers: { 'x-studio-transfer': key } });
        }
        const first = bytes(segments[0]);
        await append(video.codec === 'bvc2' ? normalizeByteVC2(init, video, first) : init);
        await append(first);
        for (const address of segments.slice(1)) await append(bytes(address));
        signal.throwIfAborted();
        return await invoke<string>('media_compat_play', { key });
      } catch (error) {
        void closeCompatibleMedia(key);
        throw error;
      }
    },
  };
}

export function closeCompatibleMedia(key: string) {
  return invoke<void>('media_compat_close', { key }).catch(() => {});
}
