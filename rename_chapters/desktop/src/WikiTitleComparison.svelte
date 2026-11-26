<script lang="ts">
  import BackButton from './BackButton.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import type { WikiTitleComparison } from './studio';

  let { result }: { result: WikiTitleComparison } = $props();
  const pageSize = 30;
  const quantity = new Intl.NumberFormat('vi');
  let page = $state(0);
  let filter = $state<'all' | 'changed' | 'unpaired'>('all');
  const visible = $derived(result.differences.filter(row =>
    filter === 'all' || (filter === 'changed') === Boolean(row.wiki && row.source)));
  const pages = $derived(Math.max(1, Math.ceil(visible.length / pageSize)));
  const rows = $derived(visible.slice(page * pageSize, (page + 1) * pageSize));
</script>

<section aria-label="Kết quả đối chiếu tên chương">
  <p class="summary">
    {quantity.format(result.matched)} tên trùng · {quantity.format(result.differences.length)} mục cần xem
    <small>{quantity.format(result.wiki_count)} chương Wikidich · {quantity.format(result.source_count)} chương nguồn</small>
  </p>
  {#if result.differences.length}
    <label class="filter">
      Hiển thị
      <select bind:value={filter} onchange={() => { page = 0; }}>
        <option value="all">Tất cả mục cần xem</option>
        <option value="changed">Khác tên</option>
        <option value="unpaired">Chưa ghép</option>
      </select>
    </label>
    <small class="method">Ghép theo tên trùng và thứ tự mục lục.</small>
    <div class="columns" aria-hidden="true"><span>Wikidich</span><span>Nguồn</span></div>
    <ul class="differences reader-scrollbar">
      {#each rows as row}
        <li>
          <div aria-label="Wikidich">
            {#if row.wiki}<span class="num">{row.wiki.number}</span><span>{row.wiki.title || 'Chưa có tên'}</span>
            {:else}<small>Chưa ghép</small>{/if}
          </div>
          <div aria-label="Nguồn">
            {#if row.source}<span class="num">{row.source.number}</span><span>{row.source.title || 'Chưa có tên'}</span>
            {:else}<small>Chưa ghép</small>{/if}
          </div>
        </li>
      {:else}
        <li class="field-help">Không có kết quả trong lựa chọn này.</li>
      {/each}
    </ul>
    {#if pages > 1}
      <footer class="pager">
        <BackButton label="Trang trước" disabled={page === 0} onclick={() => { page -= 1; }} />
        <span>{page + 1} / {pages}</span>
        <button type="button" class="studio-icon-btn" aria-label="Trang tiếp" title="Trang tiếp"
          disabled={page + 1 === pages} onclick={() => { page += 1; }}><StudioIcon name="chevron" size={17} /></button>
      </footer>
    {/if}
  {/if}
</section>

<style>
  section { display: grid; gap: 8px; margin-block: 14px; }
  .summary { margin: 0; font-weight: 600; }
  .summary small, .method { display: block; color: var(--muted); font-weight: 400; }
  .filter, .pager { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .pager { justify-content: center; }
  .columns, .differences li { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .columns { color: var(--muted); font-size: .82rem; padding-inline: 8px; }
  .differences { list-style: none; padding: 0; margin: 0; max-height: 37dvh; overflow-y: auto; }
  .differences li { align-items: start; min-height: 37px; border-top: 1px solid var(--line); padding: 8px; }
  .differences li > div { display: flex; min-width: 0; align-items: baseline; gap: 6px; overflow-wrap: anywhere; }
  .num, .differences small { color: var(--muted); font-size: .79rem; }
</style>
