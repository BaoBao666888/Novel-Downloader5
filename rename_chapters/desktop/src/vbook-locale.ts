import type { VBookTranslateOption } from './studio';

const names = new Intl.DisplayNames(['vi'], { type: 'language', fallback: 'none' });
const regions = new Intl.DisplayNames(['vi'], { type: 'region', fallback: 'none' });
const localeTag = (language: string) => language.trim().replaceAll('_', '-');
const flags: Record<string, string> = {
  VN: '<path fill="#d41825" d="M0 0h24v16H0z"/><path fill="#ffdf29" d="m12 2.5 1.5 3.9h4.3l-3.5 2.7 1.4 4.1-3.7-2.5-3.7 2.5 1.4-4.1-3.5-2.7h4.3z"/>',
  CN: '<path fill="#df221e" d="M0 0h24v16H0z"/><path fill="#ffdf29" d="m5 2 .8 2.1H8l-1.8 1.4.7 2.2L5 6.3 3.1 7.7l.7-2.2L2 4.1h2.2zM9 2h1v1H9zm2 1h1v1h-1zm0 3h1v1h-1zM9 7h1v1H9z"/>',
  TW: '<path fill="#dd1420" d="M0 0h24v16H0z"/><path fill="#101e83" d="M0 0h12v8H0z"/><path fill="white" d="m6 1 .7 1.7 1.4-.8-.5 1.7L9 4l-1.4.4.5 1.7-1.4-.8L6 7l-.7-1.7-1.4.8.5-1.7L3 4l1.4-.4-.5-1.7 1.4.8z"/>',
  JP: '<path fill="white" d="M0 0h24v16H0z"/><circle fill="#bc002d" cx="12" cy="8" r="4.5"/>',
  KR: '<path fill="white" d="M0 0h24v16H0z"/><circle fill="#cc1837" cx="12" cy="8" r="4"/><path d="M8 8a4 4 0 0 0 8 0c-2.6-3-4 3-8 0" fill="#17478c"/><path stroke="#121212" d="m4 6 3-3m-1 4 3-3m6 8 3-3m-1 4 3-3M4 10l3 3m-1-4 3 3m6-9 3 3m-1-4 3 3"/>',
  US: '<path fill="#fff" d="M0 0h24v16H0z"/><path stroke="#bc3b4a" stroke-width="1.25" d="M0 1h24M0 3.4h24M0 5.7h24M0 8h24M0 10.4h24M0 12.8h24M0 15h24"/><path fill="#263e71" d="M0 0h11v8H0z"/><path stroke="#fff" d="M2 2h1m2 0h1m2 0h1M3 4h1m2 0h1M2 6h1m2 0h1m2 0h1"/>',
};

export function languageName(id: string, label?: string) {
  const name = label?.trim();
  if (name && name.toLowerCase() !== id.trim().toLowerCase()) return name;
  try { return names.of(localeTag(id)) || name || id; } catch { return name || id; }
}

export function preferVietnamese(languages: VBookTranslateOption[]) {
  return languages.find(row => /^vi(?:[-_]|$)/i.test(row.id))?.id ?? '';
}

export function localeFlag(language: string) {
  try {
    const locale = new Intl.Locale(localeTag(language));
    const region = locale.maximize().region;
    if (!region || !/^[A-Z]{2}$/.test(region)) return null;
    const name = languageName(language);
    const flag = flags[region];
    return {
      name, region: regions.of(region) || region,
      image: flag ? 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16">' + flag + '</svg>') : '',
      emoji: String.fromCodePoint(...[...region].map(letter => 127397 + letter.charCodeAt(0))),
    };
  } catch { return null; }
}
