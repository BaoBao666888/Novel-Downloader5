import type { Loader, LoaderContext } from 'hls.js';
import { vbookFetchMediaResource } from './studio';

export function mediaUrl(value: string, base?: string): string {
  const raw = value.trim();
  if (/^data:(?:audio|video)\/[a-z0-9.+-]+(?:;[^,]*)?,/i.test(raw)) {
    return raw.length <= 16_000_000 ? raw : '';
  }
  try {
    const url = new URL(raw, base);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    return url.href;
  } catch {
    return '';
  }
}

export function needsMediaProxy(url: string, headers: Record<string, string>) {
  if (url.startsWith('data:')) return false;
  if (Object.keys(headers).length > 0) return true;
  return url.startsWith('http://');
}

function assTimeToVtt(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[.:](\d{1,3})$/);
  if (!m) return null;
  const hh = m[1].padStart(2, '0');
  const mm = m[2];
  const ss = m[3];
  const ms = (m[4].length === 2 ? m[4] + '0' : m[4].padEnd(3, '0')).slice(0, 3);
  return `${hh}:${mm}:${ss}.${ms}`;
}

function cleanAssDialogue(text: string): string {
  return text
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\N|\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .trim();
}

export function assToWebVtt(source: string): string | null {
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  let inEvents = false;
  let formatCols = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
  const cues: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('[')) {
      inEvents = /^\[events\]$/i.test(line);
      continue;
    }
    if (!inEvents && !/^Dialogue:/i.test(line)) continue;
    if (/^Format:/i.test(line)) {
      formatCols = line
        .slice(7)
        .split(',')
        .map(col => col.trim().toLowerCase());
      continue;
    }
    if (/^Dialogue:/i.test(line)) {
      const rest = line.slice(9).trimStart();
      const parts: string[] = [];
      let cursor = 0;
      for (let i = 0; i < formatCols.length - 1; i += 1) {
        const comma = rest.indexOf(',', cursor);
        if (comma < 0) break;
        parts.push(rest.slice(cursor, comma).trim());
        cursor = comma + 1;
      }
      parts.push(rest.slice(cursor));
      const startIdx = formatCols.indexOf('start');
      const endIdx = formatCols.indexOf('end');
      const textIdx = formatCols.indexOf('text');
      const start = assTimeToVtt(parts[startIdx] ?? '');
      const end = assTimeToVtt(parts[endIdx] ?? '');
      const body = cleanAssDialogue(parts[textIdx] ?? '');
      if (start && end && body) {
        cues.push(`${start} --> ${end}\n${body}`);
      }
    }
  }
  return cues.length ? 'WEBVTT\n\n' + cues.join('\n\n') + '\n' : null;
}

export function toWebVtt(source: string) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (text.length > 4_000_000) return null;
  if (/^WEBVTT(?:\s|$)/.test(text)) return text;
  if (/\[Script Info\]/i.test(text) || /^Dialogue:/m.test(text)) {
    const converted = assToWebVtt(text);
    if (converted) return converted;
  }
  const time = /^(\d{1,2}:)?\d{2}:\d{2}[,.]\d{3}\s*-->\s*(\d{1,2}:)?\d{2}:\d{2}[,.]\d{3}/;
  const cues = text.trim().split(/\n\s*\n/).flatMap(block => {
    const lines = block.split('\n');
    if (/^\d+$/.test(lines[0]?.trim())) lines.shift();
    if (!time.test(lines[0] ?? '')) return [];
    lines[0] = lines[0].replaceAll(',', '.');
    return [lines.join('\n')];
  });
  return cues.length ? 'WEBVTT\n\n' + cues.join('\n\n') + '\n' : null;
}

export function subtitleHeaders(track: unknown, resolved?: Record<string, string>) {
  const raw = track && typeof track === 'object' && 'headers' in track ? track.headers : null;
  return { ...httpHeaders(raw), ...httpHeaders(resolved) };
}

export function httpHeaders(raw: unknown) {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([name, value]) =>
    typeof value === 'string' ? [[name.toLowerCase(), value]] : [],
  ));
}

function scopedDefaults(defaults: Record<string, string>, source: string, target: string) {
  try {
    if (new URL(source).origin === new URL(target).origin) return defaults;
    return Object.fromEntries(Object.entries(defaults).filter(([name]) =>
      name.toLowerCase() === 'referer' || name.toLowerCase() === 'user-agent'));
  } catch {
    return {};
  }
}

function base64Bytes(value: string) {
  const native = (Uint8Array as typeof Uint8Array & { fromBase64?: (input: string) => Uint8Array<ArrayBuffer> }).fromBase64;
  if (native) return native(value);
  const decoded = atob(value);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

function inlineTextPayload(data: string): string | null {
  if (!/^data:/i.test(data)) return data;
  const comma = data.indexOf(',');
  if (comma < 0) return null;
  try {
    const metadata = data.slice(5, comma);
    const payload = decodeURIComponent(data.slice(comma + 1));
    if (!/;base64$/i.test(metadata)) return payload;
    return new TextDecoder().decode(base64Bytes(payload));
  } catch {
    return null;
  }
}

export function vbookSubtitles(items: unknown[], source: string, defaults: Record<string, string>) {
  const tracks = new Map<string, { text: string | null; url: string; label: string; language: string; headers: Record<string, string> }>();
  for (const item of items.slice(0, 16)) {
    const row = typeof item === 'string' ? { data: item } : item;
    if (!row || typeof row !== 'object') continue;
    const data = 'data' in row ? row.data : 'url' in row ? row.url : null;
    if (typeof data !== 'string' || !data.trim() || data.length > 4_000_000) continue;
    const inline = /^data:/i.test(data) || data.includes('\n') || data.trim() === 'WEBVTT';
    const text = inline ? inlineTextPayload(data.trim()) : null;
    const url = inline ? '' : mediaUrl(data, source);
    if (!url && text === null) continue;
    const key = url || data;
    if (tracks.has(key)) continue;
    const lang = 'language' in row ? row.language : 'lang' in row ? row.lang : '';
    const language = typeof lang === 'string' && /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(lang) ? lang : 'und';
    const label = 'label' in row && typeof row.label === 'string' ? row.label : language === 'und' ? 'Phụ đề' : language;
    const headers = { ...scopedDefaults(defaults, source, url), ...httpHeaders('headers' in row ? row.headers : null) };
    tracks.set(key, { text, url, label, language, headers });
  }
  return [...tracks.values()];
}

export type LyricLine = {
  time: number | null;
  text: string;
};

export function parseLrcLyrics(source: string): LyricLine[] {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  let offsetSec = 0;
  const timed: LyricLine[] = [];
  const plain: LyricLine[] = [];

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const offsetMatch = line.match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if (offsetMatch) {
      offsetSec = Number(offsetMatch[1]) / 1000;
      continue;
    }
    const tags = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (tags.length > 0) {
      const content = line.replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, '').trim();
      if (!content) continue;
      for (const m of tags) {
        const min = Number(m[1]);
        const sec = Number(m[2]);
        const fracRaw = m[3] ?? '0';
        const frac = Number(fracRaw) / (fracRaw.length === 3 ? 1000 : fracRaw.length === 2 ? 100 : 10);
        const time = Math.max(0, min * 60 + sec + frac - offsetSec);
        timed.push({ time, text: content });
      }
    } else if (!/^\[(ti|ar|al|by|re|ve):/i.test(line)) {
      plain.push({ time: null, text: line });
    }
  }

  if (timed.length > 0) {
    timed.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
    return timed;
  }
  return plain;
}

export function extractLyricSources(items: unknown[], source: string, defaults: Record<string, string>) {
  const out: { text: string | null; url: string; label: string; headers: Record<string, string> }[] = [];
  for (const item of items.slice(0, 8)) {
    const row = typeof item === 'string' ? { data: item } : item;
    if (!row || typeof row !== 'object') continue;
    const raw = 'data' in row && typeof row.data === 'string' ? row.data
      : 'url' in row && typeof row.url === 'string' ? row.url
      : 'lyric' in row && typeof row.lyric === 'string' ? row.lyric
      : '';
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const inline = /^data:/i.test(trimmed) || trimmed.includes('\n') || /^\[\d{1,3}:\d{2}/.test(trimmed) || !/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/');
    const text = inline ? inlineTextPayload(trimmed) : null;
    const url = inline ? '' : mediaUrl(trimmed, source);
    if (!url && text === null) continue;
    const label = 'label' in row && typeof row.label === 'string' && row.label.trim() ? row.label : 'Lời bài hát';
    const headers = { ...scopedDefaults(defaults, source, url), ...httpHeaders('headers' in row ? row.headers : null) };
    out.push({ text, url, label, headers });
  }
  return out;
}

export type TimeSkipSegment = {
  start: number;
  end: number;
  label: string;
};

function parseTimestampValue(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return raw > 86_400 ? raw / 1000 : raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
    const parts = trimmed.split(':').map(Number);
    if (parts.length === 2 && parts.every(Number.isFinite)) return parts[0] * 60 + parts[1];
    if (parts.length === 3 && parts.every(Number.isFinite)) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return null;
}

export function parseTimeSkips(items: unknown[]): TimeSkipSegment[] {
  const segments: TimeSkipSegment[] = [];
  for (const [index, entry] of items.entries()) {
    if (Array.isArray(entry) && entry.length >= 2) {
      const start = parseTimestampValue(entry[0]);
      const end = parseTimestampValue(entry[1]);
      if (start !== null && end !== null && end > start) {
        segments.push({ start, end, label: typeof entry[2] === 'string' && entry[2].trim() ? entry[2].trim() : index === 0 ? 'Bỏ qua mở đầu' : 'Bỏ qua đoạn này' });
      }
      continue;
    }
    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const start = parseTimestampValue(obj.start ?? obj.from ?? obj.begin ?? obj.startTime);
      const end = parseTimestampValue(obj.end ?? obj.to ?? obj.finish ?? obj.endTime);
      if (start !== null && end !== null && end > start) {
        const rawLabel = obj.label ?? obj.title ?? obj.name;
        segments.push({
          start,
          end,
          label: typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel.trim() : start < 120 ? 'Bỏ qua mở đầu' : 'Bỏ qua kết thúc',
        });
      }
    }
  }
  return segments;
}

export function isHls(url: string, mimeType: string, type: string) {
  if (mimeType.toLowerCase().includes('mpegurl') || type.toLowerCase() === 'hls') return true;
  try { return new URL(url).pathname.toLowerCase().endsWith('.m3u8'); }
  catch { return false; }
}

export function isDash(url: string, mimeType: string, type: string) {
  const m = mimeType.toLowerCase();
  const t = type.toLowerCase();
  if (m.includes('dash+xml') || t === 'dash' || t === 'mpd') return true;
  try { return new URL(url).pathname.toLowerCase().endsWith('.mpd'); }
  catch { return false; }
}

export function inferMediaFormatBadge(url: string, mimeType: string, type: string, hasPlaylist = false): string {
  if (hasPlaylist || isHls(url, mimeType, type)) return 'HLS';
  if (isDash(url, mimeType, type)) return 'DASH';
  if (mimeType.includes('/')) return mimeType.split('/')[1].split(';')[0].toUpperCase();
  try {
    const match = new URL(url).pathname.match(/\.([a-z0-9]{2,5})$/i);
    if (match) return match[1].toUpperCase();
  } catch { /* ignore */ }
  return type && type !== 'auto' && type !== 'native' ? type.toUpperCase() : 'STREAM';
}

const inlineHlsResource = /^data:(?:(?:audio|video)\/[a-z0-9.+-]+|application\/(?:octet-stream|mp4|mpeg-ts)|binary\/octet-stream)(?:;[^,]*)?,/i;
const maxPlaylistBytes = 96 * 1024 * 1024;
const maxInlineResource = 32 * 1024 * 1024;

function hlsResourceBytes(url: string, range?: [number, number]) {
  const comma = url.indexOf(',');
  const metadata = url.slice(0, comma);
  const payload = decodeURIComponent(url.slice(comma + 1));
  const bytes = /;base64$/i.test(metadata)
    ? base64Bytes(payload)
    : new TextEncoder().encode(payload);
  return range ? bytes.buffer.slice(range[0], range[1] + 1) : bytes.buffer;
}

export function embeddedHlsResource(source: Playable, url: string) {
  const embedded = source.resources?.get(url);
  return embedded ? hlsResourceBytes(embedded) : undefined;
}

export function inlineHls(source: string, base: string) {
  const value = source.trim();
  const comma = value.indexOf(',');
  const metadata = comma >= 0 && comma < 200 ? value.slice(0, comma) : '';
  const wrapped = /^data:[^,]*mpegurl/i.test(metadata);
  if (!wrapped && !value.startsWith('#EXTM3U')) return null;
  if (value.length > maxPlaylistBytes) throw Error('Nguồn nhúng quá nhiều dữ liệu vào video này.');
  let list = inlineTextPayload(value)?.trimStart() ?? '';
  // A few extensions wrap an already URI-encoded playlist in a data URL.
  if (wrapped && /^%23EXTM3U/i.test(list)) {
    try { list = decodeURIComponent(list).trimStart(); }
    catch { throw Error('Danh sách HLS không đọc được.'); }
  }
  if (!list.startsWith('#EXTM3U')) return null;
  const origin = mediaUrl(base);
  if (!origin) throw Error('Không tìm được địa chỉ nguồn của video.');
  const resources = new Map<string, string>();
  const namespace = new URL(`/__novel_studio_hls/${crypto.randomUUID()}/`, origin);
  const url = new URL('playlist.m3u8', namespace).href;
  const resource = (raw: string) => {
    const address = raw.trim();
    if (/^data:/i.test(address)) {
      if (address.length > maxInlineResource || !inlineHlsResource.test(address)) {
        throw Error('Một đoạn video nhúng không hợp lệ hoặc vượt giới hạn.');
      }
      const path = new URL(`segment-${resources.size}.mp4`, namespace).href;
      resources.set(path, address);
      return path;
    }
    const result = mediaUrl(address, base);
    if (!result) throw Error('Danh sách HLS có địa chỉ không hợp lệ.');
    return result;
  };
  const playlist = list.split('\n').map(line => {
    const trimmed = line.trim();
    if (!trimmed) return '';
    return trimmed.startsWith('#') ? trimmed.replace(/\bURI="([^"]+)"/g, (_, address: string) => `URI="${resource(address)}"`) : resource(trimmed);
  }).join('\n');
  return { url, playlist, resources };
}

export type DashParsedStream = {
  videoUrl: string;
  videoMime: string;
  audioUrl?: string;
  audioMime?: string;
  qualities: { label: string; url: string; mime: string }[];
};

export function parseDashMpd(xml: string, manifestUrl: string): DashParsedStream | null {
  try {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) return null;
    const sets = [...doc.querySelectorAll('AdaptationSet')];
    const videos: { label: string; url: string; mime: string; height: number }[] = [];
    const audios: { url: string; mime: string }[] = [];

    for (const set of sets) {
      const setMime = (set.getAttribute('mimeType') || '').toLowerCase();
      const setBase = set.querySelector(':scope > BaseURL')?.textContent?.trim() ?? '';
      for (const rep of set.querySelectorAll('Representation')) {
        const mime = (rep.getAttribute('mimeType') || setMime || '').toLowerCase();
        const repBase = rep.querySelector(':scope > BaseURL')?.textContent?.trim() ?? setBase;
        if (!repBase) continue;
        const resolved = mediaUrl(repBase, manifestUrl);
        if (!resolved) continue;
        if (mime.startsWith('audio/') || set.getAttribute('contentType') === 'audio') {
          audios.push({ url: resolved, mime: mime || 'audio/mp4' });
        } else {
          const height = Number(rep.getAttribute('height') || 0);
          const bandwidth = Number(rep.getAttribute('bandwidth') || 0);
          const label = height ? `${height}p` : bandwidth ? `${Math.round(bandwidth / 1000)}k` : `Video ${videos.length + 1}`;
          videos.push({ label, url: resolved, mime: mime || 'video/mp4', height });
        }
      }
    }
    videos.sort((a, b) => b.height - a.height);
    if (!videos.length && audios.length) {
      return { videoUrl: audios[0].url, videoMime: audios[0].mime, qualities: [] };
    }
    if (!videos.length) return null;
    return {
      videoUrl: videos[0].url,
      videoMime: videos[0].mime,
      audioUrl: audios[0]?.url,
      audioMime: audios[0]?.mime,
      qualities: videos.map(({ label, url, mime }) => ({ label, url, mime })),
    };
  } catch {
    return null;
  }
}

export type Playable = {
  url: string;
  playlist?: string;
  resources?: ReadonlyMap<string, string>;
  headers: Record<string, string>;
  mimeType: string;
  type: string;
};

export function makePlayable(data: string, base: string, headers: Record<string, string>, mimeType = '', type = ''): Playable | null {
  const inline = inlineHls(data, base);
  if (inline) return { ...inline, headers, mimeType: 'application/vnd.apple.mpegurl', type: 'hls' };
  const url = mediaUrl(data, base);
  return url ? { url, mimeType, type, headers } : null;
}

export function declaredAudio(items: unknown[], base: string, headers: Record<string, string>) {
  return items.slice(0, 24).flatMap((item, index) => {
    if (typeof item === 'string') item = { data: item };
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    if (typeof row.data !== 'string') return [];
    const own = httpHeaders(row.headers);
    const target = mediaUrl(row.data, base);
    const inherited = scopedDefaults(headers, base, target || base);
    const src = makePlayable(row.data, base, Object.keys(own).length ? own : inherited,
      typeof row.mimeType === 'string' ? row.mimeType : '', typeof row.type === 'string' ? row.type : '');
    return src ? [{ src, label: typeof row.label === 'string' && row.label.trim() ? row.label : `Âm thanh ${index + 1}` }] : [];
  });
}

export function webviewPayload(data: string, base: string) {
  let payload = data.trim();
  function http(value: string, host?: string) {
    const url = mediaUrl(value, host);
    return /^https?:\/\//i.test(url) ? url : '';
  }
  let host = http(base);
  try {
    const decoded = JSON.parse(payload) as { data?: unknown; url?: unknown; embed?: unknown; html?: unknown; host?: unknown };
    const embed = typeof decoded.embed === 'string' ? http(decoded.embed) : '';
    if (embed) return { url: embed, html: '', host, direct: true };
    if (typeof decoded.host === 'string') host = http(decoded.host, host || undefined) || host;
    const value = decoded.html ?? decoded.data ?? decoded.url;
    if (typeof value === 'string') payload = value.trim();
  } catch { /* A plain URL or HTML is also accepted. */ }
  const inline = /^data:text\/html(?:;[^,]*)?,/i.test(payload);
  if (inline) {
    payload = payload.length <= 2_000_000 ? inlineTextPayload(payload)?.trimStart() ?? '' : '';
  }
  if (payload.startsWith('<')) {
    const markup = document.createElement('template');
    markup.innerHTML = payload;
    const frame = markup.content.querySelector('iframe[src]')?.getAttribute('src')?.trim() ?? '';
    const url = /^https?:\/\//i.test(frame) ? http(frame) : '';
    return { url, html: payload, host, direct: false };
  }
  if (mediaUrl(payload).startsWith('data:')) {
    const escaped = payload.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    const tag = payload.startsWith('data:audio') ? 'audio' : 'video';
    return { url: '', html: `<${tag} src="${escaped}" controls autoplay playsinline style="width:100%;height:98vh"></${tag}>`, host, direct: false };
  }
  return { url: !inline && payload ? http(payload, host || undefined) : '', html: '', host, direct: false };
}

const vvcCodec = /^(?:vvc1|vvi1|h\.?266|bvc2|bytevc2)(?:[.\s]|$)/i;
export const unsupportedVvc = 'Thiết bị chưa phát được luồng ByteVC2 (H.266). Hãy chọn luồng khác nếu có.';

export function unsupportedVvcMime(mime: string) {
  const tag = mime.match(/^video\/(h266|vvc|bytevc2|bvc2)(?:[;\s]|$)/i);
  const codecs = mime.match(/(?:^|;)\s*codecs="([^"]+)"/i)?.[1];
  if (!tag && !codecs?.split(',').some(codec => vvcCodec.test(codec.trim()))) return false;
  const declared = codecs ? `video/mp4; codecs="${codecs}"` : mime;
  return !document.createElement('video').canPlayType(declared);
}

function compatibleHlsManifest(playlist: string) {
  if (!playlist.includes('#EXT-X-STREAM-INF:')) return playlist;
  const lines = playlist.split('\n');
  const excluded = new Set<number>();
  let alternatives = 0;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
    const codecs = line.match(/(?:^#EXT-X-STREAM-INF:|,)CODECS="([^"]+)"/i)?.[1];
    const vvc = codecs?.split(',').some(codec => vvcCodec.test(codec.trim()));
    if (!vvc || (typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported(`video/mp4; codecs="${codecs}"`))) {
      alternatives++;
      continue;
    }
    excluded.add(index);
    for (let next = index + 1; next < lines.length; next++) {
      const address = lines[next].trim();
      if (!address) continue;
      if (address.startsWith('#EXT')) break;
      if (address.startsWith('#')) continue;
      excluded.add(next);
      break;
    }
  }
  if (!excluded.size) return playlist;
  if (!alternatives) throw Error(unsupportedVvc);
  return lines.filter((_, index) => !excluded.has(index)).join('\n');
}

function timing() { return { start: 0, first: 0, end: 0 }; }

async function boundedHlsBody(response: Response, limit: number) {
  if (!response.body) throw Error('Nguồn phát không có dữ liệu.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw Error('Đoạn phát vượt giới hạn.');
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output.buffer;
}

export function desktopHlsLoader(source: Playable, maxResponseBytes?: number) {
  return class DesktopLoader implements Loader<LoaderContext> {
    context: LoaderContext | null = null;
    stats = {
      aborted: false, loaded: 0, total: 0, retry: 0, chunkCount: 0, bwEstimate: 0,
      loading: timing(), parsing: { start: 0, end: 0 }, buffering: timing(),
    };
    private abortRequest?: AbortController;
    private timer?: ReturnType<typeof setTimeout>;

    load(...[context, config, callbacks]: Parameters<Loader<LoaderContext>['load']>) {
      this.context = context;
      this.stats.loading.start = performance.now();
      const abort = new AbortController();
      this.abortRequest = abort;
      const finish = () => clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.abort();
        callbacks.onTimeout(this.stats, context, null);
      }, Math.min(60000, config.loadPolicy.maxLoadTimeMs || config.timeout || 30000));
      const range: [number, number] | undefined = context.rangeStart !== undefined && context.rangeEnd !== undefined && context.rangeEnd > context.rangeStart
        ? [context.rangeStart, context.rangeEnd - 1] : undefined;
      const sameOrigin = new URL(context.url).origin === new URL(source.url).origin;
      const headers = sameOrigin ? source.headers : {};
      const bytes = async () => {
        if (source.playlist && context.url === source.url) {
          return new TextEncoder().encode(source.playlist).buffer;
        }
        const embedded = source.resources?.get(context.url);
        if (embedded) return hlsResourceBytes(embedded, range);
        if (context.url.length <= maxInlineResource && inlineHlsResource.test(context.url)) return hlsResourceBytes(context.url, range);
        if (Object.keys(headers).length || context.url.startsWith('http://')) {
          return vbookFetchMediaResource(context.url, source.url, headers, range);
        }
        let response: Response;
        try {
          response = await fetch(context.url, {
            signal: abort.signal, credentials: 'omit', headers: range ? { Range: `bytes=${range[0]}-${range[1]}` } : {},
          });
          if (!response.ok) throw Error('Nguồn phát không phản hồi.');
        } catch (cause) {
          if (abort.signal.aborted) throw cause;
          return vbookFetchMediaResource(context.url, source.url, {}, range);
        }
        return maxResponseBytes ? boundedHlsBody(response, maxResponseBytes) : response.arrayBuffer();
      };
      void bytes().then(data => {
        if (abort.signal.aborted) return;
        if (maxResponseBytes && data.byteLength > maxResponseBytes) {
          finish();
          callbacks.onError({ code: 0, text: 'Đoạn phát vượt giới hạn.' }, context, null, this.stats);
          return;
        }
        finish();
        this.stats.loading.first = this.stats.loading.end = performance.now();
        this.stats.loaded = this.stats.total = data.byteLength;
        this.stats.chunkCount = 1;
        let payload: string | ArrayBuffer = data;
        if (context.responseType !== 'arraybuffer') {
          try { payload = compatibleHlsManifest(new TextDecoder().decode(data)); }
          catch (error) {
            callbacks.onError({ code: 0, text: String(error) }, context, null, this.stats);
            return;
          }
        }
        callbacks.onSuccess({ url: context.url, data: payload }, this.stats, context, null);
      }, error => {
        if (abort.signal.aborted) return;
        finish();
        callbacks.onError({ code: 0, text: String(error) }, context, null, this.stats);
      });
    }

    abort() { this.stats.aborted = true; this.abortRequest?.abort(); clearTimeout(this.timer); }
    destroy() { this.abort(); this.context = null; }
  };
}

export function mediaTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return '0:00';
  const seconds = Math.floor(value);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  const s = (seconds % 60).toString().padStart(2, '0');
  return h ? `${h}:${m.toString().padStart(2, '0')}:${s}` : `${m}:${s}`;
}
