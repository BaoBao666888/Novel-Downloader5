import type { BufferAppendingData, BufferCodecsData } from 'hls.js';

const rate = 16_000;
const maxBytes = 24 * 1024 * 1024;
const types = ['audio', 'audiovideo'] as const;
type AudioBufferType = typeof types[number];
type Fragment = {
  start: number; end: number; init: Uint8Array; data: Uint8Array;
  group: BufferAppendingData['parent']; level: number; pcm?: Float32Array<ArrayBuffer>;
};

export class HlsCaptionAudio {
  private init = new Map<AudioBufferType, Uint8Array>();
  private fragments = new Map<string, Fragment>();
  private bytes = 0;
  private decoder?: OfflineAudioContext;

  codecs(tracks: BufferCodecsData) {
    for (const type of types) {
      const init = tracks[type]?.initSegment;
      if (init?.length && init.length <= 1024 * 1024) this.init.set(type, init);
    }
  }

  append({ type, parent, frag, part, data }: BufferAppendingData, position: number) {
    if (type !== 'audio' && type !== 'audiovideo' || frag.sn === 'initSegment') return;
    const init = this.init.get(type);
    if (!init || !data.length || data.length > maxBytes) return;
    // An append of the initialization segment carries the same Fragment as its
    // data, so compare the actual bytes object as well as the sequence number.
    if (data === init) return;
    const source = part ?? frag;
    const timing = source.elementaryStreams.audio ?? source.elementaryStreams.audiovideo;
    const start = timing?.startPTS ?? source.start;
    const end = timing?.endPTS ?? source.start + source.duration;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end < position - 24 || start > position + 75) return;
    const key = `${parent}:${frag.level}:${frag.cc}:${frag.sn}:${part?.index ?? '-'}`;
    const previous = this.fragments.get(key);
    if (previous) this.bytes -= previous.data.length;
    this.fragments.set(key, { start, end, init, data, group: parent, level: frag.level });
    this.bytes += data.length;
    for (const [id, fragment] of this.fragments) {
      if (this.fragments.size <= 72 && this.bytes <= maxBytes && fragment.end >= position - 24 && fragment.start <= position + 75) continue;
      this.bytes -= fragment.data.length;
      this.fragments.delete(id);
    }
  }

  clear() {
    this.init.clear();
    this.fragments.clear();
    this.bytes = 0;
  }

  private async decode(fragment: Fragment) {
    if (fragment.pcm) return fragment.pcm;
    this.decoder ??= new OfflineAudioContext(1, 1, rate);
    const bytes = new Uint8Array(fragment.init.length + fragment.data.length);
    bytes.set(fragment.init);
    bytes.set(fragment.data, fragment.init.length);
    const audio = await this.decoder.decodeAudioData(bytes.buffer);
    const count = Math.min(audio.length, Math.ceil((fragment.end - fragment.start + 0.2) * rate));
    const pcm = new Float32Array(count);
    for (let channel = 0; channel < audio.numberOfChannels; channel++) {
      const samples = audio.getChannelData(channel);
      for (let i = 0; i < count; i++) pcm[i] += samples[i] / audio.numberOfChannels;
    }
    fragment.pcm = pcm;
    return pcm;
  }

  async read(start: number, end: number, audioTrack: number, current: () => boolean): Promise<string | null> {
    if (end <= start) return null;
    const track = [...this.fragments.values()].filter(fragment => fragment.end > start && fragment.start < end &&
      (audioTrack >= 0 ? fragment.group === 'audio' && fragment.level === audioTrack : fragment.group === 'main'));
    track.sort((a, b) => a.start - b.start || b.end - a.end);
    const selected: Fragment[] = [];
    let available = start;
    for (const fragment of track) {
      if (fragment.start > available + 0.35) break;
      if (fragment.end <= available) continue;
      selected.push(fragment);
      available = fragment.end;
      if (available >= end - 0.15) break;
    }
    // Wait until playback has buffered the window, so we never cache silence
    // over a segment which is simply still arriving.
    if (!selected.length || available < end - 0.15) return null;
    const output = new Uint8Array(Math.ceil((end - start) * rate) * 2);
    const pcm = new DataView(output.buffer);
    let written = 0;
    for (const fragment of selected) {
      if (!current()) return null;
      const audio = await this.decode(fragment);
      const offset = Math.round((fragment.start - start) * rate);
      const first = Math.max(0, offset, written);
      const last = Math.min(output.length / 2, offset + audio.length);
      for (let i = first; i < last; i++) pcm.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, audio[i - offset])) * 32767), true);
      written = Math.max(written, last);
    }
    if (!written || !current()) return null;
    let packed = '';
    for (let i = 0; i < output.length; i += 4096) packed += String.fromCharCode(...output.subarray(i, i + 4096));
    return btoa(packed);
  }
}
