export function mediaUrl(value: string, base?: string): string {
  try {
    const url = new URL(value, base);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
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

function httpHeaders(raw: unknown) {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([name, value]) =>
    typeof value === 'string' ? [[name.toLowerCase(), value]] : [],
  ));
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
    const headers = { ...defaults, ...httpHeaders('headers' in row ? row.headers : null) };
    tracks.set(key, { text, url, label, language, headers });
  }
  return [...tracks.values()];
}

export function isHls(url: string, mimeType: string, type: string) {
  return mimeType.toLowerCase().includes('mpegurl') || type.toLowerCase() === 'hls' ||
    new URL(url).pathname.toLowerCase().endsWith('.m3u8');
}
