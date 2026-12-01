<script lang="ts">
  import { comicInsetMin, comicInsetMax, presentation, type ReaderDisplayKind } from './reader-preferences';

  const { kind = 'novel', comic = false }: { kind?: ReaderDisplayKind; comic?: boolean } = $props();
  const selected = $derived(comic ? 'comic' : kind);
  const readerPrefs = $derived(presentation[selected]);
  const papers = [
    { id: 'app', label: 'Theo app' }, { id: 'white', label: 'Giấy trắng' }, { id: 'sepia', label: 'Giấy ấm' },
    { id: 'night', label: 'Ban đêm' }, { id: 'oled', label: 'Đen' },
  ] as const;
</script>

{#if selected !== 'comic'}
<div class="reader-paper reader-preview" data-paper={$readerPrefs.paper} data-font={$readerPrefs.font}
  style:--reader-size={$readerPrefs.size + 'px'} style:--reader-spacing={$readerPrefs.line}
  style:--reader-paragraph-gap={$readerPrefs.paragraph + 'em'} style:--reader-align={$readerPrefs.align}
  style:--reader-indent={$readerPrefs.indent + 'em'} style:--reader-weight={$readerPrefs.weight}
  style:--reader-letter-spacing={$readerPrefs.letterSpacing + 'px'}
  style:--reader-page-gutter={$readerPrefs.gutter + 'px'}>
  <div class="reader-prose">
    <span class="reader-paragraph">Sương tan dần trên sông. Ánh sáng lên chậm sau hàng cây.</span>
    <span class="reader-paragraph">Ở bờ bên kia, người đưa đò đã mở dây neo.</span>
  </div>
</div>
{/if}
<div class="settings-grid reader-display-fields">
  {#if selected === 'comic'}
    <h3>Trang tranh</h3>
    <label class="settings-field">Khoảng cách ảnh · {$readerPrefs.comicInset} px
      <input type="range" min={comicInsetMin} max={comicInsetMax} class="studio-range"
        style:--range-fill={100 * ($readerPrefs.comicInset-comicInsetMin) / (comicInsetMax-comicInsetMin) + '%'} value={$readerPrefs.comicInset} oninput={event=>{const comicInset=event.currentTarget.valueAsNumber; readerPrefs.update(prefs=>({...prefs,comicInset}));}} />
      <small>0 px vừa hai mép. Kéo về số âm để phóng to.</small>
    </label>
    <button type="button" class="button subtle" onclick={()=>readerPrefs.update(prefs=>({...prefs,comicInset:0}))}>Vừa chiều ngang</button>
  {/if}
  {#if selected !== 'comic'}
    <h3>Văn bản</h3>
    <label class="settings-field">Kiểu chữ
      <select bind:value={$readerPrefs.font}><option value="serif">Có chân</option><option value="sans">Không chân</option><option value="mono">Chữ đều</option><option value="noto-serif">Noto Serif</option><option value="noto-sans">Noto Sans</option></select>
    </label>
    <label class="settings-field">Canh chữ
      <select bind:value={$readerPrefs.align}><option value="start">Trái</option><option value="justify">Đều hai bên</option><option value="center">Giữa</option><option value="end">Phải</option></select>
    </label>
    <label class="settings-field">Cỡ chữ · {$readerPrefs.size}
      <input type="range" min="14" max="44" class="studio-range" style:--range-fill={((($readerPrefs.size - 14) / (44 - 14)) * 100) + '%'} bind:value={$readerPrefs.size} />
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
    <label class="settings-field">Độ đậm
      <select bind:value={$readerPrefs.weight}>
        <option value={400}>Thường</option><option value={500}>Vừa</option><option value={600}>Đậm</option>
      </select>
    </label>
    <label class="settings-field">Giãn chữ · {$readerPrefs.letterSpacing} px
      <input type="range" min="0" max="2" step=".1" class="studio-range"
        style:--range-fill={($readerPrefs.letterSpacing * 50) + '%'} bind:value={$readerPrefs.letterSpacing} />
    </label>
    <label class="settings-field">Lề hai bên · {$readerPrefs.gutter} px
      <input type="range" min="8" max="48" class="studio-range"
        style:--range-fill={(($readerPrefs.gutter - 8) * 2.5) + '%'} bind:value={$readerPrefs.gutter} />
    </label>
    <label class="settings-field">Khổ đọc
      <select bind:value={$readerPrefs.width}><option value="narrow">Hẹp</option><option value="normal">Vừa</option><option value="wide">Rộng</option></select>
    </label>
  {/if}
  <h3>Giao diện đọc</h3>
  <fieldset class="paper-options">
    <legend>Màu trang</legend>
    {#each papers as paper (paper.id)}
      <label>
        <input type="radio" bind:group={$readerPrefs.paper} value={paper.id} />
        <span class="reader-paper paper-swatch" data-paper={paper.id} aria-hidden="true">Aa</span>
        {paper.label}
      </label>
    {/each}
  </fieldset>
  {#if selected === 'comic' || selected === 'novel'}
  <h3>Chuyển trang</h3>
  <label class="settings-field">Cách đọc
    <select bind:value={$readerPrefs.pageMode}>
      <option value="scroll">Cuộn liên tục</option>
      <option value="paged">{selected === 'comic' ? 'Từng ảnh' : 'Từng màn hình'}</option>
    </select>
  </label>
  <label class="settings-field">Hiệu ứng chuyển trang
    <select bind:value={$readerPrefs.pageEffect}>
      <option value="none">Tức thì</option><option value="slide">Trượt</option><option value="fade">Mờ dần</option>
    </select>
  </label>
  <label class="settings-field">Vùng chạm khi toàn màn hình
    <select bind:value={$readerPrefs.turnZones}>
      <option value="off">Tắt</option><option value="sides">Hai mép hẹp</option><option value="wide">Hai mép rộng</option>
    </select>
  </label>
  <label class="settings-field">Chiều lật
    <select bind:value={$readerPrefs.turnDirection}>
      <option value="ltr">Trái sang phải</option><option value="rtl">Phải sang trái</option>
    </select>
  </label>
  <div class="page-zone-preview" aria-label="Vùng chạm" data-zones={$readerPrefs.turnZones} data-direction={$readerPrefs.turnDirection}>
    <span>{$readerPrefs.turnDirection === 'ltr' ? 'Trước' : 'Sau'}</span>
    <span>Hiện điều khiển</span>
    <span>{$readerPrefs.turnDirection === 'ltr' ? 'Sau' : 'Trước'}</span>
  </div>
  <label class="reader-display-toggle">
    <input type="checkbox" role="switch" class="preference-switch" bind:checked={$readerPrefs.swipePage} />
    Vuốt ngang để chuyển trang
  </label>
  <label class="reader-display-toggle">
    <input type="checkbox" role="switch" class="preference-switch" bind:checked={$readerPrefs.miniHeader} />
    Tên truyện ở đầu màn hình
  </label>
  <label class="reader-display-toggle">
    <input type="checkbox" role="switch" class="preference-switch" bind:checked={$readerPrefs.miniFooter} />
    Tiến độ ở cuối màn hình
  </label>
  <label class="reader-display-toggle">
    <input type="checkbox" role="switch" class="preference-switch" bind:checked={$readerPrefs.fullscreenScrollbar} />
    Thanh cuộn khi đọc toàn màn hình
  </label>
  {/if}
</div>

<style>
  .page-zone-preview { grid-column: 1 / -1; display: grid; grid-template-columns: 20% 1fr 20%; min-height: 44px; border: 1px solid var(--line); border-radius: 7px; overflow: hidden; font-size: .8rem; text-align: center; align-items: stretch; background: var(--inset); }
  .page-zone-preview[data-zones='wide'] { grid-template-columns: 32% 1fr 32%; }
  .page-zone-preview span { display: grid; align-content: center; padding: 4px; }
  .page-zone-preview[data-zones='off'] span:not(:nth-child(2)) { visibility: hidden; }
  .page-zone-preview[data-zones]:not([data-zones='off']) span:is(:first-child,:last-child) { color: var(--accent); background: var(--selection); }
  .reader-preview { padding: .95rem min(var(--reader-page-gutter), 8vw); border: 1px solid var(--reader-rule); border-radius: 10px; }
  .reader-preview .reader-prose { max-block-size: 10rem; overflow: auto; }
  .paper-options { grid-column: 1/-1; display: flex; flex-wrap: wrap; gap: .55rem; border: 0; padding: 0; margin: 0; }
  .paper-options legend { margin-block-end: .4rem; }
  .paper-options label { position: relative; flex: 1 0 4.5rem; max-inline-size: 7rem; display: grid; gap: .2rem; text-align: center; font-size: .85rem; cursor: pointer; }
  .paper-options input { position: absolute; opacity: 0; inset-block-start: 1rem; }
  .paper-swatch { display: grid; place-items: center; min-block-size: 41px; border: 1px solid var(--reader-rule); border-radius: 7px; font: 600 1.2rem Georgia, serif; }
  .paper-options input:checked + .paper-swatch, .paper-options input:focus-visible + .paper-swatch {
    outline: 2px solid var(--accent); outline-offset: 2px;
  }
  h3 { grid-column: 1 / -1; font-size: .88rem; color: var(--muted); margin: 0; border-bottom: 1px solid var(--line); padding-bottom: 5px; }
  .reader-display-fields { margin-block: 14px; }
  .reader-display-toggle { display: flex; align-items: center; gap: 8px; align-self: end; min-height: 38px; font-size: .88rem; }
</style>
