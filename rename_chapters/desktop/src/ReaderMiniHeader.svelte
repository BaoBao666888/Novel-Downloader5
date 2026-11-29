<script lang="ts">
  let { chapter }: { chapter?: string } = $props();
</script>

{#if chapter}<div class="reading-mini" aria-hidden="true"><strong>{chapter}</strong></div>{/if}

<style>
  .reading-mini {
    position: absolute; z-index: 2; inset: max(0px, env(safe-area-inset-top)) 0 auto;
    display: flex; align-items: center; padding: 7px max(14px, env(safe-area-inset-right)) 7px max(14px, env(safe-area-inset-left));
    color: var(--reader-ink); background: var(--reader-page); border-bottom: 1px solid var(--reader-rule);
    min-height: 31px; font-size: .75rem; pointer-events: none; line-height: 1.2;
  }
  .reading-mini strong { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 580; }
</style>
