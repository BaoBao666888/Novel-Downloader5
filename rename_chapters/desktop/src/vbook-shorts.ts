import type { VBookSearchItem } from './studio';

export type ShortItem = { url: string; title: string };
export type ShortList = { items: ShortItem[]; selected: string; more: () => Promise<ShortItem[]> };

export function shortUrl(item: VBookSearchItem) {
  return item.action?.type === 'detail' ? item.action.url : item.link;
}

export function shortItems(items: VBookSearchItem[]): ShortItem[] {
  const seen = new Set<string>();
  return items.flatMap(item => {
    const url = shortUrl(item);
    if (item.item_type !== 'short' || !url || item.action?.type === 'list' || seen.has(url)) return [];
    seen.add(url);
    return [{ url, title: item.name }];
  });
}
