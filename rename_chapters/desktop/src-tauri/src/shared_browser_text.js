(action, expectedUrl, job, translated = []) => {
  if (location.href !== expectedUrl || !document.body) return null;
  const key = '__novelStudioPageText';
  const previous = globalThis[key];
  const restore = () => {
    for (const item of previous?.applied ?? []) {
      if (item.node.isConnected && item.node.nodeValue === item.translated) {
        item.node.nodeValue = item.original;
      }
    }
  };
  if (action === 'restore') {
    restore();
    delete globalThis[key];
    return [];
  }
  if (action === 'apply') {
    if (previous?.job !== job || previous.items.length !== translated.length) return null;
    previous.items.forEach((item, index) => {
      if (!item.node.isConnected || item.node.nodeValue !== item.original || !translated[index]) return;
      item.translated = item.original.replace(item.text, () => translated[index]);
      item.node.nodeValue = item.translated;
    });
    previous.applied = [...previous.applied, ...previous.items.filter(item => item.translated)];
    previous.items = [];
    return [];
  }
  const items = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const skip = 'script,style,noscript,textarea,input,select,option,code,pre,form,[hidden],[aria-hidden="true"],[contenteditable],[data-private]';
  let units = 0;
  for (let i = 0; i < 18000 && items.length < 180; i++) {
    const node = walker.nextNode();
    if (!node) break;
    const parent = node.parentElement;
    const original = node.nodeValue;
    const text = original.trim();
    if (!parent || !/\p{Script=Han}/u.test(text) || text.length > 2800 ||
        text.includes('<!--NOVEL-STUDIO-TEXT-->') || parent.closest(skip) ||
        !parent.getClientRects().length) continue;
    if (units + text.length > 9000) break;
    units += text.length;
    items.push({ node, original, text });
  }
  globalThis[key] = { job, items, applied: previous?.applied ?? [] };
  return items.map(item => item.text);
}
