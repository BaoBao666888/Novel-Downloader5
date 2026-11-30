<script lang="ts">
  import { tick } from 'svelte';
  import BookCover from './BookCover.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { audioDock, audioDockExpanded } from './media-dock';
  import { listeningWindow } from './reader-listening';

  let { inBrowser = false }: { inBrowser?: boolean } = $props();
  let dialog = $state<HTMLDialogElement>();
  let point = $state<{ x: number; y: number }>();
  let viewport = $state({ width: 0, height: 0 });
  let drag: { x: number; y: number; left: number; top: number } | undefined;
  let dragged = false;

  function size() {
    viewport = { width: innerWidth, height: innerHeight };
  }

  async function open() {
    if (!$audioDock || dragged) return;
    audioDockExpanded.set(true);
    await tick();
    if ($audioDock && $audioDockExpanded && !dialog?.open) dialog?.showModal();
  }

  function close() {
    dialog?.close();
    audioDockExpanded.set(false);
  }

  $effect(() => {
    if (!$audioDock && $audioDockExpanded) close();
  });

  function move(event: PointerEvent) {
    if (!drag || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5 && !dragged) return;
    dragged = true;
    point = { x: drag.left + event.clientX - drag.x, y: drag.top + event.clientY - drag.y };
  }

  const left = $derived(point ? Math.max(8, Math.min(viewport.width - 58, point.x)) + 'px' : undefined);
  const top = $derived(point && !inBrowser
    ? Math.max(8, Math.min(viewport.height - (viewport.width < 760 ? 124 : 58), point.y)) + 'px' : undefined);
</script>

<svelte:window onresize={size} />

{#if $audioDock && !$audioDockExpanded}
  <button type="button" class="studio-audio-mini" class:playing={$audioDock.playing} class:after-listener={$listeningWindow.active}
    title={$audioDock.title} aria-label="Mở trình phát thu gọn" style:left={left} style:top={top}
    onpointerdown={event => {
      if (event.button !== 0 || !event.isPrimary) return;
      size();
      const rect = event.currentTarget.getBoundingClientRect();
      drag = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
      dragged = false;
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onpointermove={move} onpointerup={() => { drag = undefined; }}
    onpointercancel={() => { drag = undefined; dragged = false; }}
    onclick={() => { void open(); dragged = false; }}>
    <StudioIcon name="music" size={23} />
  </button>
{/if}

<dialog bind:this={dialog} aria-label="Trình phát thu gọn" onclose={() => audioDockExpanded.set(false)}
  oncancel={event => { event.preventDefault(); close(); }}>
  {#if $audioDock}
    <header>
      <strong>Đang nghe</strong>
      <button class="studio-icon-btn" type="button" title="Thu nhỏ" aria-label="Thu nhỏ trình phát" onclick={close}><StudioIcon name="minus" /></button>
      <button class="studio-icon-btn" type="button" title="Dừng phát" aria-label="Dừng phát âm thanh" onclick={() => { $audioDock?.stop(); close(); }}><StudioIcon name="close" /></button>
    </header>
    <div class="dock-meta">
      <div class="dock-cover" class:playing={$audioDock.playing}>
        <BookCover url={$audioDock.cover} title={$audioDock.title} referer={$audioDock.coverReferer} extensionId={$audioDock.extensionId} variant="album" />
      </div>
      <div><h2>{$audioDock.title}</h2>{#if $audioDock.album}<p>{$audioDock.album}</p>{/if}</div>
    </div>
    <div class="dock-actions">
      <button class="studio-icon-btn" type="button" disabled={!$audioDock.previous || $audioDock.busy} aria-label="Bài trước" onclick={() => $audioDock?.previous?.()}><StudioIcon name="skipback" /></button>
      <button class="button primary" type="button" disabled={$audioDock.busy} aria-label={$audioDock.playing ? 'Tạm dừng' : 'Tiếp tục phát'}
        onclick={() => $audioDock?.toggle()}><StudioIcon name={$audioDock.playing ? 'pause' : 'play'} size={21} /></button>
      <button class="studio-icon-btn" type="button" disabled={!$audioDock.next || $audioDock.busy} aria-label="Bài sau" onclick={() => $audioDock?.next?.()}><StudioIcon name="skipnext" /></button>
    </div>
    <footer><button class="button subtle icon-label" type="button" onclick={() => { const restore = $audioDock?.restore; close(); restore?.(); }}><StudioIcon name="external" size={16} />Mở trình phát</button></footer>
  {/if}
</dialog>

<style>
  .studio-audio-mini { position: fixed; z-index: 55; right: 14px; bottom: calc(var(--studio-dock, 0px) + 10px); width: 49px; height: 49px; border-radius: 50%; display: grid; place-items: center; touch-action: none; border: 1px solid var(--line-strong); color: var(--accent); background: var(--sheet); box-shadow: 0 4px 14px #0003; }
  .studio-audio-mini.after-listener { right: 72px; }
  .studio-audio-mini.playing { color: var(--accent-ink); background: var(--accent); }
  dialog { width: min(400px, 92vw); padding: 15px; }
  header { display: flex; align-items: center; gap: 4px; }
  header strong { flex: 1; }
  .dock-meta { display: grid; grid-template-columns: 65px minmax(0, 1fr); gap: 13px; align-items: center; margin: 12px 0 16px; }
  .dock-meta h2, .dock-meta p { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dock-meta h2 { font-size: 1.05rem; }
  .dock-meta p { margin-top: 4px; font-size: .88rem; color: var(--muted); }
  .dock-cover { aspect-ratio: 1; border-radius: 50%; overflow: hidden; background: var(--inset); }
  .dock-cover :global(img) { width: 100%; height: 100%; object-fit: cover; }
  .dock-cover.playing { animation: record-turn 16s linear infinite; }
  @keyframes record-turn { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .dock-cover.playing { animation: none; } }
  .dock-actions, footer { display: flex; justify-content: center; align-items: center; gap: 12px; }
  footer { margin-top: 12px; }
</style>
