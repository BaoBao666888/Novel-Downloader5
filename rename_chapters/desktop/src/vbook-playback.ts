import type { Loader, LoaderContext } from 'hls.js';
import { vbookFetchMediaResource } from './studio';

export function mediaUrl(value: string, base?: string): string {
  try {
    const url = new URL(value, base);
    if (!(url.protocol === 'https:' || url.protocol === 'http:' && url.hostname === '127.0.0.1') || url.username || url.password) return '';
    return url.href;
  } catch {
    return '';
  }
}

export function toWebVtt(source: string) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (text.length > 4_000_000) return null;
  if (/^WEBVTT(?:\s|$)/.test(text)) return text;
  const time = /^\d{2,}:\d{2}:\d{2}[,.]\d{3} *--> *\d{2,}:\d{2}:\d{2}[,.]\d{3}/;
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

function inlineSubtitle(data: string): string | null {
  if (!/^data:/i.test(data)) return data;
  const comma = data.indexOf(',');
  if (comma < 0) return null;
  try {
    const metadata = data.slice(5, comma);
    const payload = decodeURIComponent(data.slice(comma + 1));
    if (!/;base64$/i.test(metadata)) return payload;
    return new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(atob(payload), byte => byte.charCodeAt(0)),
    );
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
    const text = inline ? inlineSubtitle(data.trim()) : null;
    let url = inline ? '' : mediaUrl(data, source);
    if (!inline && !url) {
      try {
        const local = new URL(data, source);
        if (local.protocol === 'http:' && local.hostname === '127.0.0.1' && !local.username && !local.password) url = local.href;
      } catch { /* Ignore invalid links. */ }
    }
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

export function isHls(url: string, mimeType: string, type: string) {
  if (mimeType.toLowerCase().includes('mpegurl') || type.toLowerCase() === 'hls') return true;
  try { return new URL(url).pathname.toLowerCase().endsWith('.m3u8'); }
  catch { return false; }
}

export function inlineHls(source: string, base: string) {
  const value = source.trim();
  if (value.length > 2_000_000) return '';
  const playlist = /^data:[^,]*mpegurl[^,]*,/i.test(value) || value.startsWith('#EXTM3U')
    ? inlineSubtitle(value) : null;
  if (!playlist?.trimStart().startsWith('#EXTM3U')) return '';
  const absolute = (url: string) => {
    const result = mediaUrl(url.trim(), base);
    if (!result) throw Error('Danh sách HLS có địa chỉ không hợp lệ.');
    return result;
  };
  return playlist.replace(/\r\n?/g, '\n').split('\n').map(line => {
    if (!line.trim()) return line;
    if (line.trimStart().startsWith('#')) return line.replace(/\bURI="([^"]+)"/g, (_, url: string) => `URI="${absolute(url)}"`);
    return absolute(line);
  }).join('\n');
}

export type Playable = {
  url: string;
  playlist?: string;
  headers: Record<string, string>;
  mimeType: string;
  type: string;
};

export function makePlayable(data: string, base: string, headers: Record<string, string>, mimeType = '', type = ''): Playable | null {
  const playlist = inlineHls(data, base);
  if (playlist) {
    const origin = mediaUrl(base);
    if (!origin) return null;
    const entry = new URL(origin);
    entry.hash = '';
    entry.searchParams.set('novel-studio-inline', '1');
    return { url: entry.href, playlist, headers, mimeType: 'application/vnd.apple.mpegurl', type: 'hls' };
  }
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
  let host = base;
  try {
    const decoded = JSON.parse(payload) as { data?: unknown; embed?: unknown; host?: unknown };
    if (typeof decoded.host === 'string') host = mediaUrl(decoded.host, base) || base;
    if (typeof decoded.embed === 'string') {
      const embed = mediaUrl(decoded.embed, host);
      if (embed) return { url: embed, html: '', host };
    }
    if (typeof decoded.data === 'string') payload = decoded.data;
  } catch { /* A plain URL or HTML is also accepted. */ }
  if (payload.startsWith('<')) {
    const markup = new DOMParser().parseFromString(payload, 'text/html');
    const frame = markup.querySelector('iframe[src]')?.getAttribute('src') ?? '';
    return { url: frame ? mediaUrl(frame, host) : '', html: payload, host };
  }
  return { url: mediaUrl(payload, host), html: '', host };
}

function timing() { return { start: 0, first: 0, end: 0 }; }

export function desktopHlsLoader(source: Playable) {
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
        if (Object.keys(headers).length || context.url.startsWith('http://')) {
          return vbookFetchMediaResource(context.url, source.url, headers, range);
        }
        try {
          const response = await fetch(context.url, {
            signal: abort.signal, credentials: 'omit', headers: range ? { Range: `bytes=${range[0]}-${range[1]}` } : {},
          });
          if (!response.ok) throw Error('Nguồn phát không phản hồi.');
          return await response.arrayBuffer();
        } catch (cause) {
          if (abort.signal.aborted) throw cause;
          return vbookFetchMediaResource(context.url, source.url, {}, range);
        }
      };
      void bytes().then(data => {
        if (abort.signal.aborted) return;
        finish();
        this.stats.loading.first = this.stats.loading.end = performance.now();
        this.stats.loaded = this.stats.total = data.byteLength;
        this.stats.chunkCount = 1;
        const payload = context.responseType === 'arraybuffer' ? data : new TextDecoder().decode(data);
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
