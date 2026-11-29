<script lang="ts">
  import { changeReaderBehavior, readerBehavior } from './reader-behavior';
  import ReaderDisplayFields from './ReaderDisplayFields.svelte';
  import { defaultReaderPrefs, readerPrefs } from './reader-preferences';
  import QuickDictionarySettings from './QuickDictionarySettings.svelte';

  let { section }: { section: 'downloads' | 'reader' } = $props();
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
    <label class="check"><input type="checkbox" role="switch" class="preference-switch" checked={$readerBehavior.reuseReadCache}
      onchange={event => changeReaderBehavior({ reuseReadCache: event.currentTarget.checked })} /> Dùng lại chương đã mở khi tải</label>
  </section>
{:else}
  <section class="behavior-panel">
    <header class="reader-display-heading">
      <h2>Giao diện đọc</h2>
      <button type="button" class="button subtle" onclick={() => readerPrefs.set({ ...defaultReaderPrefs })}>Mặc định</button>
    </header>
    <ReaderDisplayFields both />
  </section>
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
    <label class="check"><input type="checkbox" role="switch" class="preference-switch" checked={$readerBehavior.cacheComicImages}
      onchange={event => changeReaderBehavior({ cacheComicImages: event.currentTarget.checked })} /> Lưu ảnh truyện tranh đã xem</label>
    <label class="check"><input type="checkbox" role="switch" class="preference-switch" checked={$readerBehavior.quickTranslation}
      onchange={event => changeReaderBehavior({ quickTranslation: event.currentTarget.checked })} /> Ưu tiên QT khi mở chương</label>
    <label class="check"><input type="checkbox" role="switch" class="preference-switch" checked={$readerBehavior.trustSourceLanguage}
      onchange={event => changeReaderBehavior({ trustSourceLanguage: event.currentTarget.checked })} /> Ưu tiên ngôn ngữ do nguồn khai báo</label>
  </section>
  <QuickDictionarySettings />
{/if}

<style>
  .reader-display-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .behavior-panel { display: grid; gap: 16px; padding: 20px; background: var(--sheet); border: 1px solid var(--line); border-radius: var(--radius); }
  h2, p { margin: 0; }
  p { color: var(--muted); }
  label { display: grid; width: fit-content; gap: 6px; }
  .check { display: flex; align-items: center; gap: 9px; }
  .number-fields { display: flex; flex-wrap: wrap; gap: 12px 20px; }
  .number-fields input { width: 110px; }
</style>
