<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { listeningPosition } from './reader-listening';
  import StudioIcon from './StudioIcon.svelte';

  let { text, anchor = '', active = true }: { text: string; anchor?: string; active?: boolean } = $props();
  const parts = $derived(Array.from(text.matchAll(/[^\r\n]+|[\r\n]+/g), match => ({ text: match[0], start: match.index })));
  const current = $derived(active && anchor && $listeningPosition?.anchor === anchor && $listeningPosition.text === text ? $listeningPosition : null);
  let content: HTMLDivElement;
  let detached = $state(false);

  function showCurrent() {
    const viewport = content?.closest('.reader-scrollbar');
    const mark = content?.querySelector('mark');
    if (!viewport || !mark) return;
    const bounds = viewport.getBoundingClientRect();
    const line = mark.getBoundingClientRect();
    const start = line.top - bounds.top;
    if (start < 16 || start + Math.min(line.height, 40) > viewport.clientHeight - 16) {
      viewport.scrollTop += start - viewport.clientHeight * .3;
    }
  }

  $effect(() => {
    const key = anchor;
    const selected = current;
    if (key && selected && !untrack(() => detached)) {
      void tick().then(() => { if (!detached && current === selected) showCurrent(); });
    }
  });

  $effect(() => {
    if (!active || !anchor) return;
    const viewport = content?.closest('.reader-scrollbar');
    if (!viewport) return;
    const leave = () => { if (current) detached = true; };
    const onScroll = () => {
      const line = content.querySelector('mark')?.getBoundingClientRect();
      if (!line) return;
      const { top, bottom } = viewport.getBoundingClientRect();
      detached = line.bottom < top || line.top + Math.min(line.height, 40) > bottom;
    };
    viewport.addEventListener('scroll', onScroll, { passive: true });
    // A manual gesture also takes precedence in the gap between two spoken passages.
    viewport.addEventListener('wheel', leave, { passive: true });
    viewport.addEventListener('touchmove', leave, { passive: true });
    return () => {
      viewport.removeEventListener('scroll', onScroll);
      viewport.removeEventListener('wheel', leave);
      viewport.removeEventListener('touchmove', leave);
    };
  });
</script>

<div bind:this={content}>
  {#each parts as part (part.start)}{#if /^[\r\n]/.test(part.text)}<span hidden>{part.text}</span>{:else}<span class="reader-paragraph">{#if current && part.start < current.end && part.start + part.text.length > current.start}{@const start = Math.max(0, current.start - part.start)}{@const end = current.end - part.start}{part.text.slice(0, start)}<mark>{part.text.slice(start, end)}</mark>{part.text.slice(end)}{:else}{part.text}{/if}</span>{/if}{/each}
</div>
{#if current && detached}
  <button class="button icon-label follow-listening" type="button" onclick={() => { detached = false; showCurrent(); }}>
    <StudioIcon name="headphones" size={17} /> Về đoạn đang nghe
  </button>
{/if}

<style>
  mark { color: inherit; background: color-mix(in srgb, var(--accent) 24%, transparent); border-radius: .18em; }
  .follow-listening {
    position: fixed; z-index: 12; left: 50%; bottom: calc(var(--studio-dock, 0px) + 58px);
    transform: translateX(-50%); width: max-content; max-width: calc(100vw - 32px);
    background: var(--sheet); box-shadow: 0 3px 18px #0003;
  }
</style>
