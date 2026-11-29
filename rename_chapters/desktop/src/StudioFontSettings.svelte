<script lang="ts">
  import { invoke } from '@tauri-apps/api/core';
  import { onMount } from 'svelte';
  import { bundledFonts, studioFonts, systemFontValue } from './studio-fonts';

  const items = [
    ['app', 'Ứng dụng'], ['reading', 'Nội dung đọc'], ['cover', 'Bìa mẫu'],
  ] as const;
  let fonts = $state<string[]>([]);
  let loading = $state(true);
  let error = $state('');

  onMount(() => {
    void invoke<string[]>('studio_system_fonts').then(value => fonts = value)
      .catch(cause => error = String(cause)).finally(() => loading = false);
  });
</script>

<section class="settings-section">
  <h2>Phông chữ</h2>
  <div class="settings-grid">
    {#each items as [key, label] (key)}
      {@const missing = $studioFonts[key].startsWith('system:') && !fonts.some(name => systemFontValue(name) === $studioFonts[key])}
      <label class="settings-field">{label}
        <select bind:value={$studioFonts[key]}>
          <option value="">Theo mặc định</option>
          <optgroup label="Có sẵn trong app">
            {#each bundledFonts as [value, label] (value)}<option {value}>{label}</option>{/each}
          </optgroup>
          {#if missing}<option value={$studioFonts[key]}>{$studioFonts[key].slice(7)}</option>{/if}
          {#if fonts.length}
            <optgroup label="Đã cài trên máy">
              {#each fonts as name (name)}<option value={systemFontValue(name)}>{name}</option>{/each}
            </optgroup>
          {/if}
        </select>
      </label>
    {/each}
  </div>
  {#if loading}<p class="muted" role="status">Đang nạp danh sách phông…</p>{/if}
  {#if error}<p role="alert" class="row-error">{error}</p>{/if}
</section>
