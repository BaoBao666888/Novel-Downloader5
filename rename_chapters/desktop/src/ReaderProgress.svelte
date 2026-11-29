<script lang="ts">
  let { chapter, total, page, pages, percent, immersive = false }: {
    chapter: number; total: number; page: number; pages?: number; percent?: number; immersive?: boolean;
  } = $props();
</script>

<div class="reader-progress" class:immersive aria-label="Tiến độ đọc">
  {#if chapter > 0 && total > 0}
    <span class="book-chapter" title="Chương đang đọc / Tổng số chương">Chương <b>{chapter}/{total}</b></span>
  {/if}
  <span class="book-location">
    <span title="Trang đang xem">{pages ? page + '/' + pages : 'Trang ' + page}</span>
    {#if percent !== undefined}<strong title="Tiến độ toàn truyện">{percent.toFixed(2)}%</strong>{/if}
  </span>
</div>

<style>
  .reader-progress { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; column-gap: clamp(.55rem, 2vw, 1.1rem); row-gap: .18rem; font-size: .78rem; font-variant-numeric: tabular-nums; color: var(--reader-ink); }
  .book-chapter { opacity: .74; }
  .book-chapter b { font-weight: 590; }
  .book-location { display: inline-flex; align-items: baseline; gap: .68rem; white-space: nowrap; }
  .book-location strong { font-weight: 660; }
  .immersive { position: absolute; z-index: 2; inset: auto 0 0; justify-content: space-between; padding: 6px max(14px, env(safe-area-inset-right)) max(6px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left)); min-height: 28px; background: var(--reader-page); border-top: 1px solid var(--reader-rule); pointer-events: none; }
  .immersive .book-location { margin-inline-start: auto; }
</style>
