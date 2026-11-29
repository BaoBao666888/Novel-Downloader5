<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import { studioFonts } from './studio-fonts';
  import { downloadedFonts, downloadStudioFont, optionalFonts } from './studio-font-catalog';
  const items = [
    ['app', 'Ứng dụng'],
    ['reading', 'Nội dung đọc'],
    ['cover', 'Bìa mẫu'],
  ] as const;
  let downloading = $state('');
  let error = $state('');
  async function download(font: typeof optionalFonts[number]) {
    if (downloading) return;
    downloading = font.family;
    error = '';
    try { await downloadStudioFont(font); }
    catch (cause) { error = cause instanceof Error ? cause.message : String(cause); }
    finally { downloading = ''; }
  }
</script>

<section class="settings-section">
  <h2>Phông chữ</h2>
  <div class="settings-grid">
    {#each items as [key, label] (key)}
      <label class="settings-field">{label}
        <select bind:value={$studioFonts[key]}>
          <option value="">Theo mặc định</option>
          <option value="Studio Noto Sans">Noto Sans</option>
          <option value="Studio Noto Serif">Noto Serif</option>
          {#each optionalFonts as font (font.family)}
            <option disabled={!$downloadedFonts.has(font.family)} value={font.family}>{font.family}</option>
          {/each}
          <option value="installed">Phông đã cài trên máy</option>
        </select>
      </label>
      {#if $studioFonts[key] === 'installed'}
        <label class="settings-field">Tên phông · {label}
          <input maxlength={80} placeholder="Ví dụ Noto Sans CJK SC" bind:value={$studioFonts.names[key]} />
        </label>
      {/if}
    {/each}
  </div>
  <div class="font-downloads" aria-label="Phông tải thêm">
    {#each optionalFonts as font (font.family)}
      {#if !$downloadedFonts.has(font.family)}
        <button type="button" class="button icon-label" disabled={downloading !== ''} onclick={() => download(font)}>
          <StudioIcon name="download" size={16} />
          {downloading === font.family ? 'Đang tải…' : font.family}
        </button>
      {/if}
    {/each}
  </div>
  {#if error}<p role="alert" class="row-error">{error}</p>{/if}
</section>

<style>
  .font-downloads { display: flex; flex-wrap: wrap; gap: .5rem; }
  .font-downloads:empty { display: none; }
</style>
