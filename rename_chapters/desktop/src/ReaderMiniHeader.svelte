<script lang="ts">
  let { book, title, progress }: { book?: string; title: string; progress: string } = $props();
</script>

<div class="reading-mini" aria-hidden="true">
  <span>{#if book && book !== title}<small>{book}</small>{/if}<strong>{title}</strong></span>
  {#if progress}<small class="reading-mini-progress">{progress}</small>{/if}
</div>

<style>
  .reading-mini {
    position: absolute; z-index: 2; inset: max(0px, env(safe-area-inset-top)) 0 auto;
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding: 7px max(14px, env(safe-area-inset-right)) 7px max(14px, env(safe-area-inset-left));
    color: var(--reader-ink); background: var(--reader-page); border-bottom: 1px solid var(--reader-rule);
    min-height: 31px; font-size: .75rem; pointer-events: none; line-height: 1.2;
  }
  .reading-mini > span { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
  .reading-mini strong, .reading-mini small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .reading-mini small { color: inherit; opacity: .73; font-size: .71rem; }
  .reading-mini > span > small { max-width: 38vw; }
  .reading-mini-progress { flex-shrink: 0; font-variant-numeric: tabular-nums; }
</style>
