<script lang="ts">
  let { variant = 'lines', count = 4 }: { variant?: 'lines' | 'covers'; count?: number } = $props();
</script>

<div class="skeleton-layout" class:skeleton-covers={variant === 'covers'} role="status" aria-label="Đang tải">
  {#each Array.from({ length: count }) as _, index}
    <div class="skeleton-block" aria-hidden="true" style:--line-width={100 - index % 4 * 9 + '%'}></div>
  {/each}
</div>
