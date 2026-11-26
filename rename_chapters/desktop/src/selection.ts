import { quickSelectionMatch } from './studio';

export type ReaderSelection = {
  text: string;
  range: Range;
  start: number;
  end: number;
  paragraph: number;
  within?: { shown: string; start: number; end: number };
};

function prefixLength(container: HTMLElement, node: Node, offset: number) {
  const prefix = document.createRange();
  prefix.selectNodeContents(container);
  prefix.setEnd(node, offset);
  return prefix.toString().length;
}

export function readerSelection(container?: HTMLElement | null): ReaderSelection | null {
  const selection = window.getSelection();
  if (!container || !selection?.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;
  const text = range.toString().trim();
  if (!text || text.length > 360) return null;

  const anchor = range.startContainer;
  const element = anchor instanceof Element ? anchor : anchor.parentElement;
  const first = element?.closest('.reader-paragraph');
  const paragraph = first?.contains(range.endContainer)
    ? [...container.querySelectorAll('.reader-paragraph')].indexOf(first) : -1;
  let within: ReaderSelection['within'];
  if (first instanceof HTMLElement && paragraph >= 0) {
    const shown = first.textContent ?? '';
    const left = prefixLength(first, anchor, range.startOffset);
    const right = prefixLength(first, range.endContainer, range.endOffset);
    within = { shown, start: [...shown.slice(0, left)].length, end: [...shown.slice(0, right)].length };
  }
  return {
    within, text, range: range.cloneRange(), paragraph,
    start: prefixLength(container, anchor, range.startOffset),
    end: prefixLength(container, range.endContainer, range.endOffset),
  };
}

export function expandReaderSelection(container: HTMLElement, selection: ReaderSelection, direction: -1 | 1) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const text = container.textContent ?? '';
  const start = selection.start;
  const end = selection.end;
  // Expand by one Han character or by a whole word in spaced languages.
  const token = direction < 0
    ? text.slice(0, start).match(/(?:\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{M}\p{N}])+)\s*$/u)
    : text.slice(end).match(/^\s*(?:\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{M}\p{N}])+)/u);
  if (!token || /[\r\n]/.test(token[0])) return;
  let offset = direction < 0 ? start - token[0].length : end + token[0].length;
  const range = selection.range.cloneRange();
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (offset <= node.length) {
      if (direction < 0) range.setStart(node, offset);
      else range.setEnd(node, offset);
      const active = window.getSelection();
      active?.removeAllRanges();
      active?.addRange(range);
      return;
    }
    offset -= node.length;
  }
}

export function selectedParagraph(text: string, shown: string, index: number): string {
  if (index < 0) return '';
  const raw = text.split(/[\r\n]+/).filter(Boolean);
  const translated = shown.split(/[\r\n]+/).filter(Boolean);
  return raw.length === translated.length ? raw[index] ?? '' : '';
}


export async function cleanupSelection(selection: ReaderSelection | null, raw: string, shown: string, book: string, qt: boolean) {
  if (!selection) return '';
  if (raw === shown) return selection.text;
  if (!qt || !selection.within) return '';
  const paragraph = selectedParagraph(raw, shown, selection.paragraph);
  if (!paragraph) return '';
  const { start, end, shown: displayed } = selection.within;
  const match = await quickSelectionMatch(paragraph, displayed, start, end, book);
  return match ? [...paragraph].slice(match.source_start, match.source_end).join('') : '';
}
