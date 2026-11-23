<script lang="ts">
  import { onMount } from 'svelte';
  import { changeReaderBehavior, readerBehavior } from './reader-behavior';
  import { chooseQuickTranslateDirectory, quickTranslateConfig } from './studio';
  import { toast } from './toasts';

  let { section }: { section: 'downloads' | 'reader' } = $props();
  let directory = $state('');
  let picking = $state(false);
  onMount(() => {
    if (section === 'reader') void quickTranslateConfig().then(path => directory = path ?? '')
      .catch(cause => toast('error', String(cause)));
  });

  async function chooseDirectory() {
    picking = true;
    try { directory = await chooseQuickTranslateDirectory() ?? directory; }
    catch (cause) { toast('error', String(cause)); }
    finally { picking = false; }
  }
</script>

{#if section === 'downloads'}
  <section class="behavior-panel">
    <h2>Tải xuống</h2>
    <p>Nguồn có cài đặt riêng sẽ dùng cài đặt của nguồn.</p>
    <div class="number-fields">
      <label>Số lượt tải cùng lúc
        <input type="number" min="1" max="30" value={$readerBehavior.workers}
          onchange={event => changeReaderBehavior({ workers: event.currentTarget.valueAsNumber })} />
      </label>
      <label>Chờ ít nhất (giây)
        <input type="number" min="0" max="60" step="0.1" value={$readerBehavior.delayMinMs / 1000}
          onchange={event => changeReaderBehavior({ delayMinMs: event.currentTarget.valueAsNumber * 1000 })} />
      </label>
      <label>Chờ nhiều nhất (giây)
        <input type="number" min={$readerBehavior.delayMinMs / 1000} max="60" step="0.1" value={$readerBehavior.delayMaxMs / 1000}
          onchange={event => changeReaderBehavior({ delayMaxMs: event.currentTarget.valueAsNumber * 1000 })} />
      </label>
    </div>
    <label class="check"><input type="checkbox" checked={$readerBehavior.reuseReadCache}
      onchange={event => changeReaderBehavior({ reuseReadCache: event.currentTarget.checked })} /> Dùng lại chương đã mở khi tải</label>
  </section>
{:else}
  <section class="behavior-panel">
    <h2>Đọc truyện</h2>
    <label>Tải trước chương
      <select value={$readerBehavior.neighbors}
        onchange={event => changeReaderBehavior({ neighbors: Number(event.currentTarget.value) })}>
        <option value="0">Tắt</option>
        {#each [1, 2, 3, 4, 5] as count (count)}<option value={count}>{count} chương</option>{/each}
      </select>
    </label>
    <p>Tải chương kế tiếp trước, rồi đến chương trước đó theo thời gian chờ của nguồn hoặc của app.</p>
    <h3>Dịch QT</h3>
    <p>Dùng bộ từ điển QT trên máy để dịch truyện tiếng Trung.</p>
    <div class="dictionary-row">
      <button type="button" class="button" disabled={picking} onclick={chooseDirectory}>Chọn thư mục từ điển</button>
      <span>{directory || 'Chưa chọn thư mục'}</span>
    </div>
    <label class="check"><input type="checkbox" disabled={!directory} checked={$readerBehavior.quickTranslation}
      onchange={event => changeReaderBehavior({ quickTranslation: event.currentTarget.checked })} /> Ưu tiên bản dịch QT khi mở chương</label>
  </section>
{/if}

<style>
  .behavior-panel { display: grid; gap: 16px; padding: 20px; background: var(--sheet); border: 1px solid var(--line); border-radius: var(--radius); }
  h2, h3, p { margin: 0; }
  p { color: var(--muted); }
  label { display: grid; width: fit-content; gap: 6px; }
  .check, .dictionary-row { display: flex; align-items: center; gap: 9px; }
  .number-fields, .dictionary-row { display: flex; flex-wrap: wrap; gap: 12px 20px; }
  .number-fields input { width: 110px; }
  .dictionary-row span { min-width: 0; overflow-wrap: anywhere; color: var(--muted); }
</style>
