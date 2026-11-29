import { getCurrentWindow } from '@tauri-apps/api/window';
import { tick } from 'svelte';

export function readerFullscreen(
  viewport: () => HTMLElement | undefined,
  onChange: (enabled: boolean) => void,
  onError: (cause: unknown) => void,
) {
  let enabled = $state(false);
  let busy = $state(false);
  let controls = $state(false);

  async function set(next: boolean) {
    if (busy || next === enabled) return;
    const body = viewport();
    const range = body ? body.scrollHeight - body.clientHeight : 0;
    const ratio = body && range > 0 ? body.scrollTop / range : 0;
    busy = true;
    try {
      await getCurrentWindow().setFullscreen(next);
      enabled = next;
      controls = false;
      onChange(next);
      await tick();
      if (body && body === viewport()) {
        body.scrollTop = ratio * Math.max(0, body.scrollHeight - body.clientHeight);
        body.focus({ preventScroll: true });
      }
    } catch (cause) {
      onError(cause);
    } finally {
      busy = false;
    }
  }

  function toggleControls() {
    if (enabled) controls = !controls;
  }

  function key(event: KeyboardEvent) {
    if (event.defaultPrevented || document.querySelector('dialog[open]')) return false;
    if (event.key === 'F11' || event.key === 'Escape' && enabled) {
      event.preventDefault();
      if (!event.repeat) void set(!enabled);
      return true;
    }
    if (enabled && event.key.toLowerCase() === 'm' && !(event.ctrlKey || event.altKey || event.metaKey)) {
      event.preventDefault();
      if (!event.repeat) toggleControls();
      return true;
    }
    return false;
  }

  return { get enabled() { return enabled; }, get busy() { return busy; }, get controls() { return controls; }, set, toggleControls, key };
}

export function readingPercent(body: HTMLElement) {
  const range = body.scrollHeight - body.clientHeight;
  return range > 0 ? Math.round(100 * Math.max(0, Math.min(1, body.scrollTop / range))) : 0;
}
