<script lang="ts">
  import { readerPrefs } from './reader-preferences';

  let { comic = false }: { comic?: boolean } = $props();
</script>

<div class="settings-grid reader-display-fields">
  {#if comic}
    <h3>Trang tranh</h3>
    <label class="settings-field">Khổ ảnh
      <select bind:value={$readerPrefs.comicWidth}>
        <option value="narrow">Hẹp</option><option value="normal">Vừa</option><option value="wide">Vừa chiều ngang</option>
      </select>
    </label>
    <label class="settings-field">Khoảng cách ảnh · {$readerPrefs.comicGap} px
      <input type="range" min="0" max="20" class="studio-range" style:--range-fill={((($readerPrefs.comicGap - 0) / (20 - 0)) * 100) + '%'} bind:value={$readerPrefs.comicGap} />
    </label>
  {:else}
    <h3>Văn bản</h3>
    <label class="settings-field">Kiểu chữ
      <select bind:value={$readerPrefs.font}><option value="serif">Có chân</option><option value="sans">Không chân</option></select>
    </label>
    <label class="settings-field">Canh chữ
      <select bind:value={$readerPrefs.align}><option value="start">Trái</option><option value="justify">Đều hai bên</option><option value="center">Giữa</option></select>
    </label>
    <label class="settings-field">Cỡ chữ · {$readerPrefs.size}
      <input type="range" min="15" max="36" class="studio-range" style:--range-fill={((($readerPrefs.size - 15) / (36 - 15)) * 100) + '%'} bind:value={$readerPrefs.size} />
    </label>
    <label class="settings-field">Giãn dòng · {$readerPrefs.line}
      <input type="range" min="1.2" max="2.6" step=".05" class="studio-range" style:--range-fill={((($readerPrefs.line - 1.2) / (2.6 - 1.2)) * 100) + '%'} bind:value={$readerPrefs.line} />
    </label>
    <label class="settings-field">Giãn đoạn · {$readerPrefs.paragraph}
      <input type="range" min="0" max="2.2" step=".05" class="studio-range" style:--range-fill={((($readerPrefs.paragraph - 0) / (2.2 - 0)) * 100) + '%'} bind:value={$readerPrefs.paragraph} />
    </label>
    <label class="settings-field">Thụt đầu dòng · {$readerPrefs.indent}
      <input type="range" min="0" max="3" step=".1" class="studio-range" style:--range-fill={((($readerPrefs.indent - 0) / (3 - 0)) * 100) + '%'} bind:value={$readerPrefs.indent} />
    </label>
    <label class="settings-field">Khổ đọc
      <select bind:value={$readerPrefs.width}><option value="narrow">Hẹp</option><option value="normal">Vừa</option><option value="wide">Rộng</option></select>
    </label>
  {/if}
  <h3>Giao diện đọc</h3>
  <label class="settings-field">Màu trang
    <select bind:value={$readerPrefs.paper}><option value="app">Theo ứng dụng</option><option value="sepia">Giấy ấm</option><option value="night">Đọc ban đêm</option></select>
  </label>
  <label class="reader-display-toggle">
    <input type="checkbox" role="switch" class="preference-switch" bind:checked={$readerPrefs.miniHeader} />
    Thanh thông tin khi đọc toàn màn hình
  </label>
</div>

<style>
  h3 { grid-column: 1 / -1; font-size: .88rem; color: var(--muted); margin: 0; border-bottom: 1px solid var(--line); padding-bottom: 5px; }
  .reader-display-fields { margin-block: 14px; }
  .reader-display-toggle { display: flex; align-items: center; gap: 8px; align-self: end; min-height: 38px; font-size: .88rem; }
</style>
