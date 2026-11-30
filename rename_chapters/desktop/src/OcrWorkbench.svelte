<script lang="ts">
  import { onMount } from 'svelte';
  import { ocrLanguage, translateComicText, type ComicSettings } from './comic-translation';
  import { listen } from '@tauri-apps/api/event';
  import { recognizeImages, changeOcrModel, listOcrModels, clearPaddleWorker, type OcrModel } from './ocr-runtime';
  import { pagePatches, type ComicPatch, type OcrRegion } from './ocr-layout';
  import { defaultTranslation, sourceLocale, type ReaderTranslation } from './reader-translation';
  import ReaderTranslateButton from './ReaderTranslateButton.svelte';
  import StudioIcon from './StudioIcon.svelte';

  type ComicContext = {
    anchor: number; locale: string; book: string;
    readContext: (page: number, signal: AbortSignal) => Promise<{ page: number; image: HTMLImageElement }[]>;
    overlay: (patches: ComicPatch[], translation: ReaderTranslation, model: OcrModel) => void;
    settings?: ComicSettings;
    saveSettings: (settings: ComicSettings) => void;
  };
  let { comic }: { comic?: ComicContext } = $props();
  let models = $state<OcrModel[]>([]);
  let selected = $state('');
  let model = $derived(models.find(item => item.id === selected));
  let family = $derived(models.filter(item => item.language === model?.language));
  let file = $state<File>();
  let fileInput = $state<HTMLInputElement>();
  let preview = $state('');
  let highlight = $state(true);
  let auto = $state(false);
  const settingsOnly = $derived(comic?.anchor === 0);
  let raw = $state<Awaited<ReturnType<typeof recognizeImages>>>();
  let regions = $state<(OcrRegion & { translation: string; include: boolean })[]>([]);
  let result = $state('');
  let message = $state('');
  let busy = $state<'' | 'model' | 'read' | 'translate'>('');
  let downloadId = $state('');
  let bytes = $state(0);
  let percent = $state(0);
  let controller: AbortController | undefined;
  let modelOpen = $state(false);
  let merge = $state(true);
  let translation = $state<ReaderTranslation>({ ...defaultTranslation });

  const storageKey = $derived(comic ? 'novel-studio-comic-ocr-language' : 'novel-studio-ocr-language');
  const mergeKey = $derived(comic ? 'novel-studio-comic-ocr-merge' : 'novel-studio-ocr-merge');
  const languageLabels = $derived(Array.from(new Map(models.map(item => [item.language, item.label]))));
  const source = $derived(ocrLanguage(model));

  function initialModel(items: OcrModel[]) {
    const prior = comic?.settings?.model.id ?? localStorage.getItem(storageKey);
    if (prior && items.some(item => item.id === prior)) return prior;
    const locale = sourceLocale(comic?.locale).toLowerCase();
    const languages: Record<string, string> = {
      zh: 'chi_sim', ja: 'jpn', ko: 'kor', en: 'eng', vi: 'vie', th: 'tha', el: 'ell',
      ru: 'eslav', be: 'eslav', uk: 'eslav', bg: 'cyrillic', sr: 'cyrillic',
      ar: 'ara', hi: 'hin', ta: 'tam', te: 'tel',
      fr: 'latin', de: 'latin', es: 'latin', it: 'latin', pt: 'latin',
    };
    const suggested = locale.startsWith('zh-hant') ? 'chi_tra' : languages[locale.split('-')[0]] ?? 'chi_sim';
    return preferredModel(items, suggested)?.id ?? items[0]?.id ?? '';
  }

  function preferredModel(items: OcrModel[], language: string) {
    const family = items.filter(item => item.language === language);
    const id = language === 'eng' ? 'paddle-en' : 'paddle-' + language;
    return family.find(item => item.id === id) ?? family.find(item => item.quality === 'paddle') ?? family[0];
  }

  onMount(() => {
    merge = comic?.settings?.merge ?? (localStorage.getItem(mergeKey) !== 'false');
    auto = !!comic?.settings?.auto;
    if (comic?.settings?.translation) translation = { ...comic.settings.translation };
    void listOcrModels().then(items => { models = items; selected = initialModel(items); })
      .catch(err => message = String(err));
    const stop = listen<[string, number]>('ocr-model-progress', ({ payload }) => {
      if (payload[0] === downloadId) bytes = payload[1];
    });
    return () => { if (preview) URL.revokeObjectURL(preview); controller?.abort(); void stop.then(done => done()).catch(() => {}); };
  });

  function resetResult() {
    raw = undefined;
    regions = [];
    message = result = '';
  }

  function selectModel(id: string) {
    selected = id;
    localStorage.setItem(storageKey, id);
    resetResult();
  }

  async function update(id: string, install: boolean) {
    if (busy) return;
    busy = 'model';
    downloadId = install ? id : '';
    bytes = 0;
    message = '';
    try {
      if (!install && id.startsWith("paddle-")) clearPaddleWorker();
      await changeOcrModel(id, install);
      models = await listOcrModels();
    } catch (err) { message = String(err); }
    finally { busy = ''; downloadId = ''; }
  }

  function setFile(chosen?: File) {
    if (preview) URL.revokeObjectURL(preview);
    file = chosen;
    preview = chosen && chosen.size <= 24 * 1024 * 1024 ? URL.createObjectURL(chosen) : '';
    resetResult();
    if (chosen && !preview) message = 'Ảnh vượt 24 MB. Hãy cắt ảnh rồi thử lại.';
  }

  function saveSettings() {
    if (comic && model) comic.saveSettings({ model: { ...model }, translation: { ...translation }, merge, auto });
  }

  async function read() {
    if (busy || !model?.installed || !(comic || file)) return;
    const chosenModel = model;
    resetResult();
    busy = 'read';
    percent = 0;
    const job = new AbortController();
    controller = job;
    let address = '';
    try {
      let context;
      const anchor = comic?.anchor ?? 1;
      if (comic) context = await comic.readContext(anchor, job.signal);
      else {
        if (!file) return;
        if (file.size > 24 * 1024 * 1024) throw Error('Ảnh vượt 24 MB. Hãy cắt ảnh rồi thử lại.');
        const image = new Image();
        address = URL.createObjectURL(file);
        image.src = address;
        await image.decode();
        context = [{ page: 1, image }];
      }
      job.signal.throwIfAborted();
      const output = await recognizeImages(context, anchor, chosenModel, !!comic, merge, job.signal,
        fraction => { percent = Math.floor(fraction * 100); });
      raw = output;
      if (comic) {
        regions = output.regions.map(region => ({ ...region, translation: '', include: true }));
      } else result = output.text;
      if (!output.text) message = 'Không tìm thấy chữ trong ảnh.';
    } catch (err) { if (!job.signal.aborted) message = String(err); }
    finally {
      if (address) URL.revokeObjectURL(address);
      busy = '';
      controller = undefined;
    }
  }

  async function translate() {
    if (!comic || busy || translation.enabled === false) return;
    const inputs = regions.filter(region => region.include && region.text.trim());
    if (!inputs.length) return;
    const job = new AbortController();
    controller = job;
    busy = 'translate';
    percent = 0;
    message = '';
    try {
      const output = await translateComicText(inputs, translation, source, comic.book, () => !job.signal.aborted,
        count => { percent = Math.min(100, Math.floor(count * 100 / inputs.length)); });
      job.signal.throwIfAborted();
      for (const region of inputs) region.translation = output.get(region.text) ?? '';
      if (!output.size) message = 'Không có bản dịch mới. Kiểm tra ngôn ngữ và công cụ dịch.';
    } catch (err) { if (!job.signal.aborted) message = String(err); }
    finally { busy = ''; controller = undefined; }
  }

  function apply() {
    if (!comic || !raw || !model) return;
    const { pages, width } = raw;
    comic.overlay(regions.flatMap(region => region.include && region.translation.trim()
      ? pagePatches(region, region.translation.trim(), pages, width) : []), { ...translation }, { ...model });
  }

  const size = (value: number) => (value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' MB';
  const packageLabel = (item: OcrModel) => item.name + ' · ' + size(item.bytes);
</script>

<section class="ocr-tool" aria-label={comic ? 'Dịch ảnh truyện tranh' : 'Nhận chữ từ ảnh'}>
  <header>
    <h2>{settingsOnly ? 'Dịch ảnh truyện tranh' : comic ? 'Dịch ảnh · Trang ' + comic.anchor : 'Nhận chữ từ ảnh'}</h2>
    <button type="button" class="studio-icon-btn" aria-expanded={modelOpen} title="Quản lý model OCR"
      aria-label="Quản lý model OCR" onclick={() => modelOpen = !modelOpen}><StudioIcon name="settings" /></button>
  </header>

  {#if !comic}
    <div class="ocr-file">
      <input type="file" hidden bind:this={fileInput} accept="image/png,image/jpeg,image/webp,image/bmp" onchange={e => setFile(e.currentTarget.files?.[0])} />
      <button type="button" class="button icon-label" disabled={!!busy} onclick={() => fileInput?.click()}>
        <StudioIcon name="files" size={17} />{file ? 'Đổi ảnh' : 'Chọn ảnh'}
      </button>
      {#if file}<span title={file.name}>{file.name}</span>{/if}
    </div>
  {/if}
  <div class="ocr-options">
    <label>Ngôn ngữ trong ảnh
      <select value={model?.language ?? ''} disabled={!!busy || !models.length} onchange={event => {
        const next = preferredModel(models, event.currentTarget.value);
        if (next) selectModel(next.id);
      }}>
        {#each languageLabels as [code, label] (code)}<option value={code}>{label}</option>{/each}
      </select>
    </label>
    <label>Model
      <select value={selected} disabled={!!busy || !family.length} onchange={event => selectModel(event.currentTarget.value)}>
        {#each family as item (item.id)}<option value={item.id}>{packageLabel(item)}</option>{/each}
      </select>
    </label>
  </div>
  {#if modelOpen}
    <ul aria-label="Model OCR cho ngôn ngữ đã chọn">
      {#each family as item (item.id)}
        <li><span>{packageLabel(item)}</span>
          <button class="button subtle" disabled={!!busy} onclick={() => update(item.id, !item.installed)}>
            {item.installed ? 'Gỡ' : 'Tải'}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if !model?.language.endsWith('_vert')}
    <label class="merge">
      <span>{comic ? 'Gộp các dòng cùng bóng thoại' : 'Gộp dòng và đoạn'}</span>
      <input type="checkbox" role="switch" class="preference-switch" bind:checked={merge} disabled={!!busy}
        onchange={event => { localStorage.setItem(mergeKey, String(event.currentTarget.checked)); resetResult(); }} />
    </label>
  {/if}
  <div class="actions">
    {#if model && !model.installed}
      <button class="button primary icon-label" disabled={!!busy} onclick={() => update(selected, true)}>
        <StudioIcon name="download" size={16} />Tải model · {size(model.download_bytes || model.bytes)}
      </button>
    {:else if settingsOnly}
      <button class="button primary icon-label" disabled={!!busy || !model} onclick={saveSettings}>
        <StudioIcon name="save" size={17} />Lưu cài đặt
      </button>
    {:else}
      <button class="button primary icon-label" disabled={!!busy || !model || !(comic || file)} onclick={read}>
        <StudioIcon name="ocr" size={17} />{comic ? 'Nhận diện vùng chữ' : 'Nhận chữ'}
      </button>
    {/if}
    {#if downloadId}
      <progress max={models.find(item => item.id === downloadId)?.download_bytes || models.find(item => item.id === downloadId)?.bytes || 1} value={bytes} aria-label="Tiến độ tải model"></progress>
      <small>{size(bytes)} đã tải</small>
    {:else if busy === 'read' || busy === 'translate'}
      <progress max="100" value={percent} aria-label={busy === 'read' ? 'Tiến độ nhận chữ' : 'Tiến độ dịch ảnh'}></progress>
      <button class="button subtle" onclick={() => controller?.abort()}>Dừng</button>
    {/if}
  </div>
  {#if message}<p role="status">{message}</p>{/if}
  {#if settingsOnly}
    <div class="merge">
      <label class="auto-label"><span>Tự dịch khi cuộn</span>
        <input type="checkbox" role="switch" class="preference-switch" bind:checked={auto} />
      </label>
      <ReaderTranslateButton kind="chapterContent" scopeBook={comic?.book} sourceLanguage={source} configureOnly
        controlLabel="Công cụ dịch ảnh" mediaSelection={translation} active={!busy} onApply={choice => translation = choice} />
    </div>
  {/if}
  {#if regions.length}
    <div class="actions">
      <ReaderTranslateButton kind="chapterContent" scopeBook={comic?.book} sourceLanguage={source} configureOnly
        controlLabel="Công cụ dịch ảnh" mediaSelection={translation} active={!busy} onApply={choice => translation = choice} />
      <button type="button" class="button subtle" disabled={!!busy || translation.enabled === false} onclick={translate}>Dịch các vùng đã chọn</button>
      <button type="button" class="button primary" disabled={!!busy || !regions.some(region => region.include && region.translation.trim())} onclick={apply}>Chèn lên ảnh</button>
    </div>
    <ol class="regions">
      {#each regions as region, index}
        {@const seam = raw?.pages.some(page => page.top > region.y && page.top < region.y + region.height)}
        <li>
          <label class="region-title">
            <input type="checkbox" bind:checked={region.include} disabled={!!busy} />
            Vùng {index + 1}{seam ? ' · Nối hai trang' : ''}
          </label>
          <textarea rows="2" aria-label={'Chữ gốc vùng ' + (index + 1)} bind:value={region.text}
            disabled={!!busy} oninput={() => { region.translation = ''; }}></textarea>
          <textarea rows="2" aria-label={'Bản dịch vùng ' + (index + 1)} placeholder="Bản dịch"
            bind:value={region.translation} disabled={!!busy}></textarea>
        </li>
      {/each}
    </ol>
  {/if}
  {#if !comic && preview}
    <div class="comparison">
      <div class="preview-panel">
        <div class="merge">
          <strong>Ảnh gốc</strong>
          {#if raw?.lines.length}
            <label class="auto-label"><span>Vùng chữ</span><input class="preference-switch" type="checkbox" role="switch" bind:checked={highlight} /></label>
          {/if}
        </div>
        <div class="preview-scroll">
          <div class="ocr-preview">
            <img src={preview} alt="Ảnh chọn để nhận dạng" />
            {#if highlight && raw}
              {#each raw.lines as region}
                <span class="recognized-box" aria-hidden="true" style:left={(100 * region.x / raw.width) + '%'}
                  style:top={(100 * region.y / raw.pages[0].height) + '%'} style:width={(100 * region.width / raw.width) + '%'}
                  style:height={(100 * region.height / raw.pages[0].height) + '%'}></span>
              {/each}
            {/if}
          </div>
        </div>
      </div>
      <div class="preview-panel">
        <label class="result-label"><strong>Văn bản</strong>
          <textarea rows="16" bind:value={result} placeholder="Chữ nhận diện được sẽ hiện ở đây"></textarea>
        </label>
        {#if result}<button type="button" class="button subtle icon-label" onclick={async () => {
          try { await navigator.clipboard.writeText(result); message = 'Đã sao chép.'; }
          catch { message = 'Hãy chọn văn bản rồi sao chép.'; }
        }}><StudioIcon name="copy" size={16} />Sao chép</button>{/if}
      </div>
    </div>
  {/if}
</section>

<style>
  .ocr-tool { display: grid; gap: 14px; }
  .ocr-tool:not(:has(.comparison)) { max-width: 42rem; }
  .comparison { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr)); gap: 14px; }
  .ocr-file { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .ocr-file button { flex: none; }
  .ocr-file span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  .preview-panel { display: grid; align-content: start; gap: 7px; min-width: 0; }
  .preview-scroll { max-height: 63vh; overflow: auto; background: var(--inset); border-radius: var(--radius-sm); }
  .ocr-preview { position: relative; color: var(--accent); }
  .ocr-preview img { width: 100%; height: auto; display: block; }
  .recognized-box { position: absolute; border: 1px solid currentColor; background: color-mix(in srgb, currentColor 11%, transparent); pointer-events: none; }
  .auto-label { display: flex; align-items: center; gap: 8px; }
  .result-label textarea { resize: vertical; }
  header, ul li, .merge, .actions { display: flex; gap: 8px; align-items: center; }
  header, ul li, .merge { justify-content: space-between; }
  .actions { flex-wrap: wrap; }
  h2, p { margin: 0; }
  ul, ol { display: grid; gap: 8px; list-style: none; margin: 0; padding: 8px 12px; background: var(--inset); border-radius: var(--radius-md); }
  label { display: grid; gap: 5px; }
  .ocr-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 10px; }
  .ocr-options label, select, textarea { min-width: 0; }
  .regions li { display: grid; gap: 5px; }
  .region-title { display: flex; align-items: center; min-height: 34px; }
  small { color: var(--muted); }
  button { justify-self: start; }
  progress { max-width: 7rem; }
</style>
