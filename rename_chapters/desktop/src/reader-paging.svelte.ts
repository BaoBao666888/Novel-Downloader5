import type { ReaderPrefs } from './reader-preferences';

export function wholeBookPercent(chapter: number, chapters: number, fraction: number) {
  if (chapter < 0 || chapters < 1) return undefined;
  return Math.min(100, Math.floor((chapter + Math.max(0, Math.min(1, fraction))) * 100 / chapters));
}

export function readerPaging(
  preferences: () => ReaderPrefs,
  state: () => { ready: boolean; fullscreen: boolean; comic?: boolean },
  chapterStep: (direction: 1 | -1) => void,
  toggleControls: () => void,
) {
  let body: HTMLElement | undefined;
  let page = $state(1);
  let pages = $state(1);
  let fraction = $state(0);
  let pulse = 0;
  let animation: Animation | undefined;
  let scrollTarget: number | undefined;
  let lastTurn = 0;
  let touch: [number, number] | undefined;
  let swipeUntil = 0;

  const items = () => body?.getElementsByClassName('comic-page');
  const height = () => Math.max(1, body?.clientHeight ?? 1);
  const step = () => Math.max(1, height() - 34);
  function topOf(item: Element) {
    return item.getBoundingClientRect().top - body!.getBoundingClientRect().top + body!.scrollTop;
  }

  function measure() {
    if (!body || !state().ready || !body.clientHeight) return;
    const range = Math.max(0, body.scrollHeight - body.clientHeight);
    const position = Math.max(0, body.scrollTop);
    fraction = range <= 1 ? 1 : Math.min(1, position / range);
    const images = state().comic ? items() : undefined;
    if (images?.length) {
      const marker = position + height() * .32;
      let first = 0, end = images.length;
      while (first < end) {
        const middle = (first + end) >>> 1;
        if (topOf(images[middle]) <= marker) first = middle + 1;
        else end = middle;
      }
      pages = images.length;
      page = range > 1 && fraction >= .999 ? pages : Math.max(1, first);
      return;
    }
    pages = 1 + Math.ceil(Math.max(0, range - 1) / step());
    page = range <= 1 ? 1 : fraction >= .999 ? pages : Math.min(pages, 1 + Math.floor((position + 2) / step()));
  }

  function observe(element: HTMLElement) {
    body = element;
    const resize = new ResizeObserver(schedule);
    const mutation = new MutationObserver(() => {
      resize.disconnect();
      resize.observe(element);
      for (const child of element.children) if (child instanceof HTMLElement) resize.observe(child);
      schedule();
    });
    function schedule() {
      cancelAnimationFrame(pulse);
      pulse = requestAnimationFrame(() => {
        const size = height() + 'px';
        if (element.style.getPropertyValue('--reader-screen-page') !== size) element.style.setProperty('--reader-screen-page', size);
        measure();
      });
    }
    let wheelAt = 0;
    let gesture = 0;
    const wheel = (event: WheelEvent) => {
      if (!state().ready || preferences().pageMode !== 'paged' || event.ctrlKey || !event.deltaY
        || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      const now = performance.now();
      if (now - wheelAt > 140) gesture = 0;
      wheelAt = now;
      if (gesture === Infinity) return;
      gesture += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height() : 1);
      if (Math.abs(gesture) >= 22) {
        turn(gesture > 0 ? 1 : -1);
        gesture = Infinity;
      }
    };
    element.addEventListener('wheel', wheel, { passive: false });
    resize.observe(element);
    for (const child of element.children) if (child instanceof HTMLElement) resize.observe(child);
    mutation.observe(element, { childList: true, subtree: true });
    schedule();
    return { destroy: () => {
      cancelAnimationFrame(pulse); resize.disconnect(); mutation.disconnect(); animation?.cancel();
      element.removeEventListener('wheel', wheel); body = undefined;
    } };
  }

  function turn(direction: 1 | -1) {
    if (!body || !state().ready) return;
    measure();
    const now = performance.now();
    const limit = Math.max(0, body.scrollHeight - height());
    const at = now - lastTurn < 450 && scrollTarget !== undefined ? scrollTarget : body.scrollTop;
    if (direction > 0 ? at >= limit - 2 : at <= 2) {
      if (scrollTarget !== undefined && Math.abs(body.scrollTop - scrollTarget) > 2 && now - lastTurn < 450) return;
      chapterStep(direction);
      return;
    }
    const images = state().comic && preferences().pageMode === 'paged' ? items() : undefined;
    let next = at + step() * direction;
    if (images?.length) {
      const nextImage = images[Math.max(0, Math.min(images.length - 1, page - 1 + direction))];
      next = topOf(nextImage);
    }
    scrollTarget = Math.max(0, Math.min(limit, next));
    lastTurn = now;
    const motion = document.documentElement.dataset.motion;
    const reduce = motion === 'none' || motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const effect = reduce ? 'none' : preferences().pageEffect;
    body.scrollTo({ top: scrollTarget, behavior: effect === 'slide' ? 'smooth' : 'instant' });
    if (effect === 'fade') {
      animation?.cancel();
      animation = body.animate([{ opacity: .28 }, { opacity: 1 }], { duration: 170, easing: 'ease-out' });
    }
    measure();
  }

  function targetIsContent(event: MouseEvent | TouchEvent) {
    return !(event.target instanceof Element && event.target.closest('a,button,input,textarea,select,video,audio,[contenteditable]'))
      && !window.getSelection()?.toString();
  }

  function direction(physical: 1 | -1): 1 | -1 {
    return (preferences().turnDirection === 'rtl' ? -physical : physical) as 1 | -1;
  }

  function tap(event: MouseEvent) {
    if (!state().ready || !state().fullscreen || !body || event.button !== 0 || event.defaultPrevented
      || !targetIsContent(event) || performance.now() < swipeUntil) return;
    const bounds = body.getBoundingClientRect();
    if (bounds.width <= 0) return;
    const x = (event.clientX - bounds.left) / bounds.width;
    const zones = preferences().turnZones;
    const edge = zones === 'off' ? 0 : zones === 'wide' ? .32 : .2;
    if (x < edge) turn(direction(-1));
    else if (x > 1 - edge) turn(direction(1));
    else toggleControls();
  }

  function swipe(event: TouchEvent) {
    const options = preferences();
    if (!state().ready || !targetIsContent(event) || !options.swipePage && options.pageMode !== 'paged') { touch = undefined; return; }
    if (event.type === 'touchstart') {
      const point = event.touches.length === 1 ? event.touches[0] : undefined;
      touch = point ? [point.clientX, point.clientY] : undefined;
    } else if (event.type === 'touchend' && touch) {
      const point = event.changedTouches[0];
      const dx = point.clientX - touch[0], dy = point.clientY - touch[1];
      touch = undefined;
      if (options.swipePage && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.65) {
        swipeUntil = performance.now() + 400;
        turn(direction(dx < 0 ? 1 : -1));
      } else if (options.pageMode === 'paged' && Math.abs(dy) >= 48 && Math.abs(dy) > Math.abs(dx) * 1.65) {
        swipeUntil = performance.now() + 400;
        turn(dy < 0 ? 1 : -1);
      }
    } else touch = undefined;
  }

  function key(event: KeyboardEvent) {
    if (!state().ready || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey
      || document.querySelector('dialog[open]')
      || event.target instanceof Element && event.target.closest('a,button,input,textarea,select,[contenteditable]')) return false;
    const forward = event.key === 'PageDown' || event.key === ' ' && !event.shiftKey;
    const back = event.key === 'PageUp' || event.key === ' ' && event.shiftKey;
    if (!(forward || back || event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return false;
    event.preventDefault();
    if (forward || back) turn(forward ? 1 : -1);
    else turn(direction(event.key === 'ArrowLeft' ? -1 : 1));
    return true;
  }

  function reset() {
    scrollTarget = undefined; lastTurn = 0; page = 1; pages = 1; fraction = 0;
  }

  return { observe, measure, turn, tap, swipe, key, reset, get page() { return page; },
    get pages() { return pages; }, get fraction() { return fraction; } };
}
