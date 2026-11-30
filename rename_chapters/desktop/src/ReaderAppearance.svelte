<script lang="ts">
  import type { ReaderLayout } from './ui-prefs';
  let { value, change, posterScale, changeScale }: { posterScale: number; changeScale: (value: number) => void; value: ReaderLayout; change: (layout: ReaderLayout) => void } = $props();
  const options = [
    { key: 'gallery', title: 'Bìa lớn', note: 'Ưu tiên ảnh bìa' },
    { key: 'compact', title: 'Bìa nhỏ', note: 'Hiện nhiều truyện hơn' },
    { key: 'text', title: 'Chỉ văn bản', note: 'Ẩn ảnh bìa' },
  ] as const;
</script>

<section class="settings-section">
  <h2>Hiển thị truyện</h2>
  <div class="previews" role="group" aria-label="Cách hiển thị truyện">
    {#each options as option}
      <button class="preview" type="button" aria-pressed={value === option.key} onclick={() => change(option.key)}>
        <span class="sample {option.key}" aria-hidden="true">
          {#each ['H', 'M', 'T'] as label}
            <i><b>{label}</b><span></span><span></span></i>
          {/each}
        </span>
        <strong>{option.title}</strong>
        <small>{option.note}</small>
      </button>
    {/each}
  </div>
  {#if value !== 'text'}
    <label class="poster-scale"><span>Cỡ bìa phim <output>{posterScale}%</output></span>
      <input type="range" class="studio-range" style:--range-fill={((posterScale - 70) / 80 * 100) + '%'} min="70" max="150" step="5" value={posterScale} oninput={e => changeScale(e.currentTarget.valueAsNumber)} />
    </label>
  {/if}
</section>

<style>
  .poster-scale { display: grid; gap: 8px; max-width: 30rem; margin-top: 16px; }
  .poster-scale span { display: flex; justify-content: space-between; }
  .poster-scale output { color: var(--accent); font-variant-numeric: tabular-nums; }
  .previews { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); gap: 12px; }
  .preview { display: grid; gap: 5px; padding: 10px; text-align: start; background: var(--sheet); }
  .preview[aria-pressed="true"] { border-color: var(--accent); background: var(--selection); }
  .preview small { color: var(--muted); }
  .sample { display: flex; align-items: center; gap: 6px; height: 92px; padding: 8px; border-radius: var(--radius-sm); background: var(--inset); overflow: hidden; }
  .sample i { display: grid; flex: 1; min-width: 0; gap: 4px; }
  .sample b { display: grid; place-items: center; height: 54px; border-radius: 3px; color: var(--ink); font: 24px Georgia, serif; box-shadow: inset 3px 0 color-mix(in srgb, var(--ink) 13%, transparent); background: color-mix(in srgb, #769f94 30%, var(--sheet)); }
  .sample i:nth-child(2) b { background: color-mix(in srgb, #ad8a66 26%, var(--sheet)); }
  .sample i:nth-child(3) b { background: color-mix(in srgb, #677dac 30%, var(--sheet)); }
  .sample i span { height: 3px; border-radius: 2px; background: var(--line-strong); width: 88%; }
  .sample i span:last-child { width: 54%; opacity: .8; }
  .sample.compact { gap: 9px; }
  .sample.compact b { height: 37px; width: 80%; }
  .sample.text { display: grid; align-content: center; gap: 10px; }
  .sample.text b { display: none; }
</style>
