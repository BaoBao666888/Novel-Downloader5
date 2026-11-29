export function longPress(node: HTMLElement, onPress: (event: MouseEvent) => void, mouse = false) {
  let timer: ReturnType<typeof setTimeout>;
  let start: PointerEvent | undefined;
  let suppressClick = false;
  let recent: ReturnType<typeof setTimeout>;
  function cancel() { clearTimeout(timer); start = undefined; }
  function down(event: PointerEvent) {
    cancel();
    if ((!mouse && event.pointerType === 'mouse') || !event.isPrimary || event.button !== 0) return;
    start = event;
    timer = setTimeout(() => {
      if (!start) return;
      const { clientX, clientY } = start;
      suppressClick = true;
      clearTimeout(recent);
      recent = setTimeout(() => { suppressClick = false; }, 1200);
      node.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY }));
      cancel();
    }, 510);
  }
  function move(event: PointerEvent) {
    if (start && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 9) cancel();
  }
  function click(event: MouseEvent) {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function context(event: MouseEvent) { cancel(); onPress(event); }
  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', cancel);
  node.addEventListener('pointercancel', cancel);
  node.addEventListener('pointerleave', cancel);
  node.addEventListener('contextmenu', context);
  node.addEventListener('click', click, true);
  return { destroy() {
    cancel(); clearTimeout(recent);
    node.removeEventListener('pointerdown', down);
    node.removeEventListener('pointermove', move);
    node.removeEventListener('pointerup', cancel);
    node.removeEventListener('pointercancel', cancel);
    node.removeEventListener('pointerleave', cancel);
    node.removeEventListener('contextmenu', context);
    node.removeEventListener('click', click, true);
  } };
}

export function holdForMenu(node: HTMLElement, onPress: (event: MouseEvent) => void) {
  return longPress(node, onPress, true);
}
