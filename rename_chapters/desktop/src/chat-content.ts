import katex from 'katex';
import { Marked } from 'marked';
import { pressContent } from './vbook-press';

export function splitChatReply(raw: string) {
  const thoughts: string[] = [];
  const answer = raw.replace(/<think>([\s\S]*?)(?:<\/think>|$)/gi, (_, text: string) => {
    thoughts.push(text.trim());
    return '';
  });
  return { answer: answer.trim(), thoughts: thoughts.filter(Boolean).join('\n\n') };
}

export function chatMarkdown(body: string) {
  const formulas: { text: string; displayMode: boolean }[] = [];
  const prefix = 'CHATMATH' + crypto.getRandomValues(new Uint32Array(1))[0] + 'FORMULA';
  const marker = new RegExp(prefix + '(\\d+)END', 'g');
  const renderer = new Marked({
    extensions: [{
      name: 'chatMath',
      level: 'inline',
      start(source) { return source.search(/\$|\\[(\[]/); },
      tokenizer(source) {
        const match = /^(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([^\n]+?)\\\)|\$(?![\s$])([^\n$]+?)\$(?!\d))/.exec(source);
        if (!match) return;
        const text = match.slice(1).find(piece => piece !== undefined) ?? '';
        const index = formulas.push({ text, displayMode: match[1] !== undefined || match[2] !== undefined }) - 1;
        return { type: 'chatMath', raw: match[0], index };
      },
      renderer(token) { return prefix + token.index + 'END'; },
    }],
  });
  const markdown = renderer.parse(body, { async: false, breaks: true });
  const clean = pressContent(markdown, 'html', '').html;
  if (!formulas.length) return clean;

  const template = document.createElement('template');
  template.innerHTML = clean;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const replacements: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.data.includes(prefix)) replacements.push(node);
  }
  for (const node of replacements) {
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const match of node.data.matchAll(marker)) {
      const index = match.index ?? 0;
      fragment.append(node.data.slice(cursor, index));
      const formula = formulas[Number(match[1])];
      if (formula) {
        const element = document.createElement('span');
        element.className = formula.displayMode ? 'chat-math display' : 'chat-math';
        try {
          element.innerHTML = katex.renderToString(formula.text, {
            displayMode: formula.displayMode, output: 'mathml', trust: false, maxExpand: 300, maxSize: 8,
          });
        } catch { element.textContent = formula.text; }
        fragment.append(element);
      }
      cursor = index + match[0].length;
    }
    fragment.append(node.data.slice(cursor));
    node.replaceWith(fragment);
  }
  return template.innerHTML;
}
