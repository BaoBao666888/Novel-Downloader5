import type { InstalledExtension } from './studio';

function sourceHost(value: string): string {
  try {
    return new URL(value.includes('://') ? value : `https://${value}`).hostname
      .toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function extensionsForUrl(url: URL, installed: InstalledExtension[], strict = false) {
  const host = sourceHost(url.href);
  const candidates = installed.filter(ext => ext.scripts.detail || ext.scripts.toc || ext.scripts.chap || ext.scripts.article || ext.scripts.posts);
  const fallback: InstalledExtension[] = [];
  const matches: InstalledExtension[] = [];
  for (const ext of candidates) {
    const pattern = ext.regexp.trim();
    if (pattern) {
      try {
        const insensitive = pattern.startsWith('(?i)');
        const re = new RegExp(insensitive ? pattern.slice(4) : pattern, insensitive ? 'i' : '');
        if (re.test(url.href)) matches.push(ext);
        continue;
      } catch {
        // Older packages may use a regular expression syntax unavailable in JS.
      }
    }
    const domain = sourceHost(ext.host || ext.source);
    if (domain && (host === domain || host.endsWith(`.${domain}`))) fallback.push(ext);
  }
  return matches.length || strict ? matches : fallback;
}
