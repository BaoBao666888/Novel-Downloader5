<script lang="ts">
  import { onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import { dismissToast, toasts, type Toast } from './toasts';

  let host: HTMLDivElement;
  let compact = $state(false);
  const icons = { success: '✓', error: '×', warning: '!', info: 'i', progress: '·' };
  let swipe = $state<{ id: number; pointer: number; origin: number; dx: number } | null>(null);

  onMount(() => {
    const home = host.parentElement!;
    const compactWindow = matchMedia('(max-width: 760px)');
    const updateSize = () => { compact = compactWindow.matches; };
    updateSize();
    compactWindow.addEventListener('change', updateSize);
    function attach() {
      const top = [...document.querySelectorAll<HTMLDialogElement>('dialog:modal')].at(-1);
      const target = top ?? home;
      if (host.parentElement !== target) target.append(host);
    }
    const observer = new MutationObserver(attach);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    return () => {
      compactWindow.removeEventListener('change', updateSize);
      observer.disconnect();
      home.append(host);
    };
  });

  function start(event: PointerEvent, item: Toast) {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    swipe = { id: item.id, pointer: event.pointerId, origin: event.clientX, dx: 0 };
  }

  function move(event: PointerEvent) {
    if (swipe?.pointer === event.pointerId) swipe.dx = event.clientX - swipe.origin;
  }

  function finish(event: PointerEvent) {
    if (swipe?.pointer !== event.pointerId) return;
    if (event.type === 'pointerup' && Math.abs(swipe.dx) > 75) dismissToast(swipe.id);
    swipe = null;
  }

  function duration(node: Element) {
    return Number.parseFloat(getComputedStyle(node).getPropertyValue('--motion-fast')) || 0;
  }
</script>

{#snippet card(item: Toast)}
  <div class="toast-card {item.kind}" role="group" aria-label="Thông báo"
    style:translate={swipe?.id === item.id ? swipe.dx + 'px 0' : undefined}
    onpointerdown={(event) => start(event, item)} onpointermove={move} onpointerup={finish} onpointercancel={finish}
    transition:fly={{ x: 18, duration: duration(document.documentElement) }}>
    <span class="toast-icon" aria-hidden="true">{icons[item.kind]}</span>
    <p role={item.kind === 'error' ? 'alert' : 'status'}>{item.text}</p>
    <button type="button" aria-label="Đóng thông báo" onclick={() => dismissToast(item.id)}>×</button>
  </div>
{/snippet}

<div class="toast-host" bind:this={host}>
  <div class="toast-stack results">
    {#each $toasts.filter(item => item.kind !== 'progress').slice(compact ? -2 : -4) as item (item.id)}
      {@render card(item)}
    {/each}
  </div>
  <div class="toast-stack progress-stack">
    {#each $toasts.filter(item => item.kind === 'progress').slice(compact ? -1 : -3) as item (item.id)}
      {@render card(item)}
    {/each}
  </div>
</div>

<style>
  .toast-host { position: fixed; inset: 0; z-index: 10000; pointer-events: none; }
  .toast-stack { position: absolute; inset-inline-end: clamp(12px, 2vw, 30px); display: grid; gap: 9px; width: min(390px, calc(100vw - 24px)); }
  .results { inset-block-start: 70px; }
  .progress-stack { inset-block-end: 20px; }
  .toast-card { --signal: var(--accent); display: grid; grid-template-columns: 26px minmax(0, 1fr) 36px; align-items: start; gap: 10px; padding: 11px; border: 1px solid var(--line); border-inline-start: 3px solid var(--signal); border-radius: var(--radius-md); background: var(--sheet-elevated); box-shadow: var(--shadow-md); color: var(--ink); pointer-events: auto; touch-action: pan-y; overflow-wrap: anywhere; }
  .toast-card.success { --signal: light-dark(#237146, #88d7a6); }
  .toast-card.warning { --signal: light-dark(#986309, #f5c16f); }
  .toast-card.error { --signal: var(--warning); }
  .toast-icon { display: grid; place-items: center; border-radius: 50%; inline-size: 26px; block-size: 26px; margin-block-start: 5px; color: var(--signal); background: color-mix(in srgb, var(--signal) 14%, var(--sheet)); font-weight: 800; }
  .progress .toast-icon { border: 2px solid var(--line); border-top-color: var(--signal); animation: spin 1s linear infinite; color: transparent; }
  .toast-card p { margin: 7px 0; max-height: min(26vh, 14rem); overflow: auto; white-space: pre-wrap; }
  .toast-card button { min-width: 36px; min-height: 36px; padding: 0; background: transparent; border: 0; font-size: 21px; }
  @keyframes spin { to { transform: rotate(1turn); } }
  :global([data-motion='none']) .progress .toast-icon { animation: none; }
  @media (max-width: 760px) {
    .progress-stack { inset-block-end: calc(var(--studio-dock, 0px) + 8px); }
    .toast-card { gap: 6px; padding-block: 7px; }
    .toast-card p { max-height: 16vh; }
  }
  @media (prefers-reduced-motion: reduce) { .progress .toast-icon { animation: none; } }
</style>
