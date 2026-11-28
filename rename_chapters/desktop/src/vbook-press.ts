import { marked } from 'marked';

const allowed = new Set('a b blockquote br caption code dd del details div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img li ol p pre s small span strong sub summary sup table tbody td th thead tr ul'.split(' '));
const blocked = new Set('audio base button embed form input link math meta noscript object script select style svg template textarea'.split(' '));
const lineBreak = new Set('blockquote br dd div figcaption h1 h2 h3 h4 h5 h6 hr li p pre tr'.split(' '));

export function isPress(type?: string) {
  return type === 'news' || type === 'forum';
}

export function pressLink(value: unknown, base: string) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const url = new URL(value.trim(), base || undefined);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* Invalid extension link. */ }
  return undefined;
}

export function pressTitle(value: string) {
  const inert = document.createElement('template');
  inert.innerHTML = value;
  inert.content.querySelectorAll('script,style').forEach(node => node.remove());
  return (inert.content.textContent ?? '').trim() || value.trim();
}

export function pressTime(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (!/^\d{9,13}$/.test(String(value))) return String(value);
  const epoch = Number(value);
  const date = new Date(epoch < 1e12 ? epoch * 1000 : epoch);
  return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(date);
}

export function pressContent(source: unknown, format: unknown, base: string, translations = new Map<string, string>(), allowMedia = false) {
  const result = document.createElement('div');
  const text: string[] = [];
  const inert = document.createElement('template');
  const body = typeof source === 'string' ? source : '';
  try {
    inert.innerHTML = format === 'markdown' ? marked.parse(body, { async: false }) : body;
  } catch {
    inert.content.append(document.createTextNode(body));
  }

  function copy(node: Node, parent: HTMLElement, depth: number) {
    if (depth > 64) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = node.textContent ?? '';
      const value = raw.trim();
      if (value && !parent.closest('pre,code')) text.push(value);
      const translated = parent.closest('pre,code') ? undefined : translations.get(value);
      const display = translated === undefined ? raw : raw.replace(value, () => translated);
      parent.append(document.createTextNode(display));
      return;
    }
    if (!(node instanceof Element) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
    const tag = node.localName;
    if (blocked.has(tag)) return;
    if (tag === 'video') {
      if (!allowMedia) return;
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'none';
      const direct = pressLink(node.getAttribute('src') || node.getAttribute('data-src'), base);
      if (direct?.startsWith('https:')) video.src = direct;
      for (const entry of node.querySelectorAll('source[src]')) {
        const url = pressLink(entry.getAttribute('src'), base);
        if (!url?.startsWith('https:')) continue;
        const source = document.createElement('source');
        source.src = url;
        const mime = entry.getAttribute('type') ?? '';
        if (/^(?:video\/|application\/(?:vnd\.apple\.mpegurl|x-mpegurl)$)/i.test(mime)) source.type = mime;
        video.append(source);
      }
      if (video.hasAttribute('src') || video.firstChild) parent.append(video);
      return;
    }
    if (tag === 'iframe' || node.matches('div.fb-post,div.fb-video,blockquote.tiktok-embed')) {
      const url = pressLink(node.getAttribute('data-src') || node.getAttribute('data-s9e-mediaembed-src') ||
        node.getAttribute('src') || node.getAttribute('data-href') || node.getAttribute('cite'), base);
      if (url) {
        const link = document.createElement('a');
        link.href = url;
        link.dataset.pressSkipSpeech = '';
        if (allowMedia && (tag === 'iframe' || node.matches('div.fb-video,blockquote.tiktok-embed'))) {
          link.dataset.pressEmbed = '';
          link.textContent = 'Phát nội dung nhúng';
        } else {
          link.textContent = 'Mở nội dung nhúng';
        }
        parent.append(link);
      }
      return;
    }
    const element = allowed.has(tag) ? document.createElement(tag) : parent;
    if (element !== parent) {
      if (element instanceof HTMLAnchorElement) {
        const url = pressLink(node.getAttribute('href'), base);
        if (url) element.href = url;
      } else if (element instanceof HTMLImageElement) {
        const url = pressLink(node.getAttribute('data-src') || node.getAttribute('src'), base);
        if (!url) return;
        element.src = url;
        element.alt = node.getAttribute('alt') ?? '';
        element.loading = 'lazy';
        element.referrerPolicy = 'no-referrer';
      }
      parent.append(element);
    }
    for (const child of node.childNodes) copy(child, element, depth + 1);
  }

  for (const node of inert.content.childNodes) copy(node, result, 0);
  return { html: result.innerHTML, inputs: text };
}

export function pressSpeech(root: HTMLElement) {
  const spans: { node: Text; start: number }[] = [];
  const parts: string[] = [];
  let length = 0;
  const append = (value: string) => {
    parts.push(value);
    length += value.length;
  };
  function collect(node: Node, bodyStart: number) {
    if (node instanceof Text) {
      if (node.length && (length > bodyStart || node.data.trim())) {
        spans.push({ node, start: length });
        append(node.data);
      }
      return;
    }
    if (!(node instanceof HTMLElement) || node.hidden || node.hasAttribute('data-press-skip-speech')) return;
    const breakLine = lineBreak.has(node.localName);
    if (breakLine && length > bodyStart && !parts.at(-1)?.endsWith('\n')) append('\n');
    const children = node instanceof HTMLDetailsElement && !node.open ? [...node.children].filter(child => child.localName === 'summary').slice(0, 1) : node.childNodes;
    for (const child of children) collect(child, bodyStart);
    if (breakLine && length > bodyStart && !parts.at(-1)?.endsWith('\n')) append('\n');
  }

  for (const body of root.querySelectorAll<HTMLElement>('[data-press-speech]')) {
    if (!body.textContent?.trim()) continue;
    if (length) append('\n\n');
    const author = body.closest('.forum-post')?.querySelector<HTMLElement>('[data-press-author]');
    if (author?.textContent?.trim()) {
      collect(author, length);
      append(': ');
    }
    const bodyStart = length;
    for (const child of body.childNodes) collect(child, bodyStart);
  }

  const raw = parts.join('');
  const text = raw.trim();
  const leading = raw.length - raw.trimStart().length;
  return {
    text,
    ranges(from: number, to: number) {
      const ranges: Range[] = [];
      for (const { node, start } of spans) {
        if (start >= to + leading) break;
        const left = Math.max(0, from + leading - start);
        const right = Math.min(node.length, to + leading - start);
        if (left >= right || !node.isConnected) continue;
        const range = document.createRange();
        range.setStart(node, left);
        range.setEnd(node, right);
        ranges.push(range);
      }
      return ranges;
    },
  };
}
