import { vbookFetchDanmaku } from './studio';
import { httpHeaders, mediaUrl } from './vbook-playback';

export type DanmakuLine = { time: number; text: string; mode: 'top' | 'bottom' | 'scroll'; color: string };
export type DanmakuSource = { data: string; type: string; label: string; language: string; headers: Record<string, string> };

export function danmakuSources(raw: unknown, fallback?: unknown) {
  const result: DanmakuSource[] = [];
  const seen = new Set<string>();
  for (const candidate of [raw, fallback]) {
    if (!candidate || typeof candidate !== 'object' || !('danmaku' in candidate)) continue;
    const input = candidate.danmaku;
    const type = 'danmakuType' in candidate && typeof candidate.danmakuType === 'string' ? candidate.danmakuType : '';
    for (const value of (Array.isArray(input) ? input : [input]).slice(0, 16)) {
      const row = typeof value === 'string' ? { data: value } : value;
      if (!row || typeof row !== 'object' || typeof row.data !== 'string' || !row.data.trim() || seen.has(row.data)) continue;
      seen.add(row.data);
      result.push({ data: row.data, label: typeof row.label === 'string' ? row.label : `Nguồn ${result.length + 1}`,
        type: typeof row.type === 'string' ? row.type : type, language: typeof row.language === 'string' ? row.language : '',
        headers: httpHeaders(row.headers) });
    }
  }
  return result;
}

export function parseDanmaku(body: string, type = ''): DanmakuLine[] {
  const lines: DanmakuLine[] = [];
  const entry = (time: unknown, text: unknown, position?: unknown, color?: unknown) => {
    if (typeof text !== 'string' || lines.length >= 100_000) return;
    if (time === null || time === undefined || time === '') return;
    const at = Number(time);
    const message = text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 300);
    if (!Number.isFinite(at) || at < 0 || at > 172800 || !message) return;
    const kind = String(position ?? '').toLowerCase();
    const mode = ['top', '5'].includes(kind) ? 'top' : ['bottom', '4'].includes(kind) ? 'bottom' : 'scroll';
    const rgb = typeof color === 'string' && /^#?[\da-f]{6}$/i.test(color) && (color.startsWith('#') || /[a-f]/i.test(color))
      ? '#' + color.replace(/^#/, '') : '#' + ((Number(color ?? 0xffffff) || 0) & 0xffffff).toString(16).padStart(6, '0');
    lines.push({ time: at, text: message, mode, color: rgb });
  };
  const trimmed = body.replace(/^\ufeff/, '').trim();
  if (trimmed.startsWith('<')) {
    const xml = new DOMParser().parseFromString(trimmed, 'application/xml');
    for (const row of xml.querySelectorAll('d[p], chat[vpos]')) {
      if (row.localName === 'chat') {
        const mail = row.getAttribute('mail') ?? '';
        const mode = /\bue\b/.test(mail) ? 'top' : /\bshita\b/.test(mail) ? 'bottom' : '';
        entry(Number(row.getAttribute('vpos')) / 100, row.textContent, mode);
        continue;
      }
      const [time, mode, , color] = (row.getAttribute('p') ?? '').split(',');
      if (Number(mode) < 7) entry(time, row.textContent, mode, color);
    }
  } else if (/^(?:\[Script Info\]|\[Events\])/i.test(trimmed)) {
    for (const row of trimmed.matchAll(/^Dialogue:\s*[^,]*,([\d.:]+),(?:[^,]*,){7}(.*)$/gm)) {
      const parts = row[1].split(':').map(Number);
      const mode = /\\move\(/.test(row[2]) ? 'scroll' : /\\pos\(/.test(row[2]) ? 'top' : 'scroll';
      entry(parts[0] * 3600 + parts[1] * 60 + parts[2], row[2].replace(/\{[^}]*\}/g, '').replace(/\\N/gi, ' '), mode);
    }
  } else if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const value = JSON.parse(trimmed);
    const rows = Array.isArray(value) ? value : value.comments ?? value.data;
    if (!Array.isArray(rows)) return [];
    for (const row of rows.slice(0, 100_000)) {
      if (Array.isArray(row)) {
        if (typeof row[4] === 'string') {
          const mode = ['dplayer', 'artplayer'].includes(type) || Number(row[1]) <= 2
            ? Number(row[1]) === 1 ? 'top' : Number(row[1]) === 2 ? 'bottom' : 'scroll' : row[1];
          entry(row[0], row[4], mode, row[2]);
        } else for (const comment of row) {
          if (typeof comment?.c !== 'string') continue;
          const [time, color, mode] = comment.c.split(',');
          entry(time, comment.m, mode, color);
        }
      } else if (typeof row?.c === 'string') {
        const [time, color, mode] = row.c.split(',');
        entry(time, row.m, mode, color);
      } else if (typeof row?.p === 'string') {
        const [time, mode, color] = row.p.split(',');
        entry(time, row.m, mode, color);
      } else if (row?.chat?.content) {
        const mode = /\bue\b/.test(row.chat.mail ?? '') ? 'top' : /\bshita\b/.test(row.chat.mail ?? '') ? 'bottom' : '';
        entry(Number(row.chat.vpos) / 100, row.chat.content, mode);
      } else if (row?.time !== undefined || row?.timeMs !== undefined) {
        entry(row.timeMs !== undefined ? Number(row.timeMs) / 1000 : row.time, row.text, row.mode, row.color);
      }
    }
  }
  lines.sort((a, b) => a.time - b.time);
  const stride = Math.max(1, Math.ceil(lines.length / 20_000));
  return stride === 1 ? lines : lines.filter((_, index) => index % stride === 0);
}

// DmSegMobileReply contains repeated field 1 (DanmakuElem).
function parseProtobuf(bytes: Uint8Array): string {
  function scan(data: Uint8Array, receive: (field: number, value: number | Uint8Array) => void) {
    let cursor = 0;
    function integer() {
      let sum = 0;
      for (let shift = 0; shift < 70 && cursor < data.length; shift += 7) {
        const byte = data[cursor++];
        if (shift <= 49) sum += (byte & 127) * 2 ** shift;
        if (!(byte & 128)) return sum;
      }
      throw Error('Bình luận protobuf không hợp lệ.');
    }
    while (cursor < data.length) {
      const key = integer(), field = Math.floor(key / 8), wire = key % 8;
      if (!field) break;
      if (wire === 0) receive(field, integer());
      else if (wire === 2) {
        const size = integer();
        if (size > data.length - cursor) throw Error('Bình luận protobuf thiếu dữ liệu.');
        receive(field, data.subarray(cursor, cursor + size)); cursor += size;
      } else if (wire === 5) cursor += 4;
      else if (wire === 1) cursor += 8;
      else break;
    }
  }
  const rows: { timeMs: number; mode: number; text: string; color: number }[] = [];
  const decode = new TextDecoder();
  scan(bytes, (field, value) => {
    if (field !== 1 || typeof value === 'number' || rows.length >= 30_000) return;
    const row = { timeMs: 0, mode: 1, text: '', color: 0xffffff };
    scan(value, (tag, datum) => {
      if (tag === 7 && datum instanceof Uint8Array) row.text = decode.decode(datum);
      if (typeof datum === 'number') {
        if (tag === 2) row.timeMs = datum;
        else if (tag === 3) row.mode = datum;
        else if (tag === 5) row.color = datum;
      }
    });
    if (row.mode < 7 && row.text) rows.push(row);
  });
  return JSON.stringify(rows);
}

export async function loadDanmaku(source: DanmakuSource, origin: string, baseHeaders: Record<string, string>) {
  const raw = source.data.trim();
  const inline = /^data:|^[\[<{]|\n/i.test(raw);
  const url = inline ? '' : mediaUrl(raw, origin);
  let bytes: Uint8Array | undefined;
  let text = raw;
  if (url) {
    const headers = new URL(url).origin === new URL(origin).origin ? baseHeaders :
      Object.fromEntries(Object.entries(baseHeaders).filter(([name]) => /^(?:referer|user-agent)$/i.test(name)));
    bytes = new Uint8Array(await vbookFetchDanmaku(url, { ...headers, ...source.headers }));
  } else if (/^data:/i.test(raw)) {
    const comma = raw.indexOf(',');
    if (comma < 0 || raw.length > 12_000_000) return [];
    const data = decodeURIComponent(raw.slice(comma + 1));
    bytes = /;base64$/i.test(raw.slice(0, comma)) ? Uint8Array.from(atob(data), char => char.charCodeAt(0)) : new TextEncoder().encode(data);
  }
  if (bytes?.[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream('gzip'));
    const reader = stream.getReader();
    let total = 0;
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    try {
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        total += next.value.length;
        if (total > 8_000_000) throw Error('Dữ liệu bình luận nén quá lớn.');
        chunks.push(new Uint8Array(next.value));
      }
    } finally { await reader.cancel(); }
    bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
  }
  if (bytes) {
    if (['proto', 'protobuf', 'bilibili-proto'].includes(source.type.toLowerCase())) text = parseProtobuf(bytes);
    else {
      text = new TextDecoder().decode(bytes);
      if (!/^[\s\ufeff]*[\[<{]/u.test(text) && bytes[0] === 10) text = parseProtobuf(bytes);
    }
  }
  return parseDanmaku(text, source.type);
}

export function activeDanmaku(lines: DanmakuLine[], time: number) {
  let low = 0, high = lines.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (lines[middle].time <= time) low = middle + 1; else high = middle;
  }
  const active: { line: DanmakuLine; id: number; lane: number; progress: number }[] = [];
  for (let id = Math.max(0, low - 54); id < low; id++) {
    const line = lines[id];
    const progress = (time - line.time) / (line.mode === 'scroll' ? 7 : 4);
    if (progress < 1) active.push({ line, id, progress, lane: id % (line.mode === 'scroll' ? 7 : 3) });
  }
  return active.slice(-30);
}
