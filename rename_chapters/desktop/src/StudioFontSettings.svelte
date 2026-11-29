<script lang="ts">
  import { studioFonts } from './studio-fonts';
  const items = [
    ['app', 'Ứng dụng'],
    ['reading', 'Nội dung đọc'],
    ['cover', 'Bìa mẫu'],
  ] as const;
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
  <p class="field-help">Cài phông vào hệ điều hành rồi nhập đúng tên. App dùng phông mặc định khi máy chưa có phông đó.</p>
</section>
