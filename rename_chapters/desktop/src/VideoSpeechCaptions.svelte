<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import { translate, type I18nKey } from './i18n';
  import type { AppLocale } from './ui-prefs';
  import { listOcrModels, changeOcrModel, type OcrModel } from './ocr-runtime';
  import CaptionRegion from './CaptionRegion.svelte';
  import { alignCaptions, stitchFrameCaptions } from './caption-alignment';
  import { type FrameRegion, defaultRegion, captionModels, readVideoFrames } from './video-frame-captions';
  import { languageCode } from './reader-translation';
  import StudioIcon from './StudioIcon.svelte';
  import { offlineAsrCached, offlineAsrDecode, offlineAsrInstall, offlineAsrStatus, offlineAsrStart, offlineAsrStop, offlineAsrWindow,
    type OfflineAsrModel, type OfflineAsrStatus, type RecognizedSubtitleTrack, type SubtitleBookContext } from './studio';
  import { isDash, isHls, type Playable } from './vbook-playback';
  import type { SubtitleCue } from './video-subtitles';
  import { readHlsCaptionWindow, type HlsCaptionAudio } from './hls-caption-audio';

  let { savedArea, savedFps, onArea, source, book, media, conversionKey, captionAudio, filmLanguage = '', hasEmbedded = false, onEmbedded, videoSource, videoIdentity = '', trackIdentity = '', hlsTrack = -1, active = true, cache = $bindable(false), locale, manager = false, onEnable, onCues }: {
    savedArea?: [number,number,number,number] | null;
    savedFps?: number | null;
    onArea?: (region: FrameRegion, fps:number)=>void;
    filmLanguage?: string;
    hasEmbedded?: boolean;
    onEmbedded?: () => void;
    videoIdentity?: string;
    videoSource?: Playable;
    source?: Playable | null;
    book?: SubtitleBookContext;
    media?: HTMLMediaElement;
    hlsTrack?: number;
    captionAudio?: HlsCaptionAudio;
    conversionKey?: string;
    trackIdentity?: string;
    active?: boolean;
    cache?: boolean;
    manager?: boolean;
    locale: AppLocale;
    onEnable?: (value: boolean) => void;
    onCues?: (cues: SubtitleCue[], track?: RecognizedSubtitleTrack) => void;
  } = $props();

  const t = (key: I18nKey, params?: Record<string, string | number>) => translate(locale, key, params);
  const direct = $derived(source && !source.playlist && /^https?:/i.test(source.url)
    && !isDash(source.url, source.mimeType, source.type) && !isHls(source.url, source.mimeType, source.type));
  const hls = $derived(!!source && (!!source.playlist || isHls(source.url, source.mimeType, source.type)));
  const available = $derived(!!direct || hls);
  let fetchingAudio = $state(false);
  let waitingAudio = $state(false);
  let startMode = $state<'beginning' | 'current'>('current');
  let requestedStart = $state(0);
  let status = $state<OfflineAsrStatus>();
  let chosen = $state<OfflineAsrModel>();
  const activeModel = $derived(status?.models.find(model => model.id === status?.selected));
  const speechModels = $derived(status?.models.filter(m => manager || m.id !== 'sense_voice' || !speechLanguage || ['zh','en','ja','ko','yue'].includes(speechLanguage)) ?? []);
  const selectedModel = $derived(speechModels.find(m => m.id === chosen) ?? speechModels.find(m => m.id === status?.selected) ?? speechModels.find(m => m.id === recommendedSpeech) ?? speechModels[0]);
  const tiers = { tiny: 'media.asr_fast', base: 'media.asr_balanced', small: 'media.asr_accurate', sense_voice: 'media.sense_languages' } as const;
  let enabled = $state(false);
  let installing = $state(false);
  let preparing = $state(false);
  let download = $state<{ bytes: number; total: number }>();
  let total = $state(0);
  let finished = $state(0);
  let currentWindow = $state(0);
  let typical = $state(0);
  let startedAt = $state(0);
  let seconds = $state(0);
  const elapsed = $derived(startedAt ? Math.max(0, seconds - startedAt) : 0);
  const estimated = $derived(typical ? Math.max(1, Math.ceil((typical - elapsed) / 1000)) : 0);
  const megabytes = (bytes: number) => (bytes / 1e6).toLocaleString(locale, { maximumFractionDigits: 1 });
  let issue = $state('');
  let language = $state(untrack(() => {
    if (/hant|zh[-_](tw|hk)/i.test(filmLanguage)) return 'zh-hant';
    const code = languageCode(filmLanguage);
    return ['vi','en','zh','ja','ko','fr','es','de','th','id'].includes(code) ? code : '';
  }));
  const speechLanguage = $derived(language.split('-')[0]);
  let method = $state<'auto' | 'speech' | 'frame' | 'embedded'>('auto');
  let models = $state.raw<OcrModel[]>([]);
  let modelId = $state('');
  let installingOcr = $state(false);
  let fallback = $state(false);
  let frameStatus = $state('');
  let region = $state({...defaultRegion});
  let fps = $state(2);
  $effect(()=>{
    const a=savedArea, rate=savedFps;
    if (a && untrack(()=>region.x!==a[0] || region.y!==a[1] || region.w!==a[2] || region.h!==a[3])) region={x:a[0],y:a[1],w:a[2],h:a[3]};
    if (rate) fps=rate;
  });
  let preview = $state<ReturnType<typeof CaptionRegion>>();
  let frameCount = $state(0);
  let frameTime = $state(0);
  let frameCached = $state(false);
  const pictureWindows = new Map<number, SubtitleCue[]>();
  let voiceCues: SubtitleCue[] = [];
  let voiceTrack: RecognizedSubtitleTrack | undefined;
  let pictureTrack: RecognizedSubtitleTrack | undefined;
  function publish() {
    const pictures = [...pictureWindows.values()].flat();
    onCues?.(alignCaptions(stitchFrameCaptions(pictures, 1 / fps), voiceCues), pictureTrack ?? voiceTrack);
  }
  const modelList = $derived(captionModels(models, language || 'zh', status?.models.some(m => m.id === 'small' && m.fits)));
  const frameModel = $derived(modelList.find(m => m.id === modelId) ?? modelList[0]);
  const frameCapable = $derived(media instanceof HTMLVideoElement);
  const useEmbedded = $derived(hasEmbedded && (method === 'auto' || method === 'embedded'));
  const useFrames = $derived(method === 'frame' || method === 'auto' && !fallback && frameCapable && frameModel?.installed);
  const ready = $derived(useFrames ? frameCapable && frameModel?.installed : available && activeModel?.ready && selectedModel?.id === activeModel.id);
  const recommendedSpeech = $derived(['zh','yue','ja','ko'].includes(speechLanguage) && status?.models.some(m => m.id === 'sense_voice' && m.fits) ? 'sense_voice' : status?.recommended);
  async function installFrameModel() {
    if (!frameModel || installingOcr) return;
    const model = frameModel;
    installingOcr = true;
    issue = '';
    try { await changeOcrModel(model.id, true); models = await listOcrModels(); }
    catch (cause) { issue = String(cause); }
    finally { installingOcr = false; }
  }
  $effect(() => {
    const video = media;
    const model = frameModel;
    if (!enabled || useEmbedded || !cache || !active || !useFrames || !(video instanceof HTMLVideoElement) || !model?.installed || !book) return;
    const controller = new AbortController();
    const automatic = method === 'auto';
    const canUseSpeech = activeModel?.ready && selectedModel?.id === activeModel.id && available;
    const sourceId = videoIdentity || trackIdentity;
    void readVideoFrames({ video, model, book, language: speechLanguage, identity: sourceId, mediaSource: videoSource,
      region: {...region}, fps, preview: frame=>preview?.showFrame(frame),
      progress: (at, count, cached) => {frameTime = at; frameCount = count; frameCached = cached;},
      live: captionAudio?.live === true || video.duration === Infinity, auto: automatic, signal: controller.signal,
      publish: (cues, track) => {
        const index = Math.floor(frameTime / (track.live ? 6 : 18));
        pictureWindows.set(index,cues);
        for (const k of pictureWindows.keys()) if (Math.abs(k-index)>3) pictureWindows.delete(k);
        pictureTrack = track;
        publish();
      }, status: value => { frameStatus = value; } }).catch(cause => {
        if (controller.signal.aborted) return;
        if (automatic && canUseSpeech) { fallback = true; frameStatus = 'Đã chuyển sang nhận giọng nói'; }
        else { switchOn(false); issue = String(cause); }
      });
    return () => { controller.abort(); pictureWindows.clear(); pictureTrack = undefined; publish(); };
  });
  const languages = [
    ['vi', 'Tiếng Việt'], ['en', 'English'], ['zh', '中文 · 简体'], ['zh-hant', '中文 · 繁體'], ['yue', '粵語 · Quảng Đông'], ['ja', '日本語'],
    ['ko', '한국어'], ['fr', 'Français'], ['es', 'Español'], ['de', 'Deutsch'],
    ['th', 'ไทย'], ['id', 'Bahasa Indonesia'],
  ];

  onMount(() => {
    let live = true;
    const refresh = () => void offlineAsrStatus().then(found => { if (live) status = found; })
      .catch(cause => { if (live) issue = String(cause); });
    refresh();
    if (!manager) void listOcrModels().then(found => { if (live) models = found; }).catch(cause => { if (live) issue = String(cause); });
    const changes = listen('offline-asr-changed', refresh);
    const progress = listen<{ id: string; bytes: number; total: number }>('offline-tts-progress', ({ payload }) => {
      if (live && installing && (payload.id === 'sherpa-1.12.40' || payload.id === (selectedModel?.id === 'sense_voice' ? 'sensevoice-int8' : `whisper-${selectedModel?.id}-int8`))) {
        download = payload;
      }
    });
    return () => {
      live = false;
      for (const subscription of [changes, progress]) void subscription.then(stop => stop()).catch(() => {});
    };
  });

  async function install() {
    if (!selectedModel || installing) return;
    installing = true;
    issue = '';
    download = undefined;
    try {
      status = await offlineAsrInstall(selectedModel.id);
      chosen = undefined;
    }
    catch (cause) { issue = String(cause); }
    finally { installing = false; }
  }

  function switchOn(checked: boolean) {
    if (checked) requestedStart = startMode === 'current' ? Math.max(0, media?.currentTime || 0) : 0;
    if (checked && method !== 'speech') onArea?.({...region},fps);
    if (checked) { fallback = false; issue = ''; frameStatus = ''; frameCount = 0; }
    enabled = checked;
    onEnable?.(checked);
  }

  $effect(() => {
    const video = media;
    const track = source;
    const context = book;
    const from = speechLanguage;
    const selected = activeModel;
    const converted = conversionKey;
    const stream = hls && !converted;
    const identityHint = trackIdentity;
    const audioTrack = hlsTrack;
    const tapped = captionAudio;
    const chosenStart = requestedStart;
    if (useEmbedded || method === 'frame' || !active || !enabled || !cache || !video || !available || !track || !context || !selected?.ready || selectedModel?.id !== selected.id) return;
    const model = selected.id;
    let open = true;
    const fetches = new AbortController();
    let next = 0;
    let origin: number | undefined;
    let streaming = false;
    let trackKey = '';
    let generation: number | undefined;
    let running = false;
    let failed = false;
    let session: string | undefined;
    const parsed = new URL(track.url);
    const address = track.playlist ? [parsed.origin, identityHint].join('|') : parsed.origin + parsed.pathname;
    const identity = [address, parsed.searchParams.get('itag') || '', track.mimeType].join('|');
    const streamKey = converted ? `${identity}|converted` : stream ? `${identity}|hls:${audioTrack}` : identity;
    const windows = new Map<number, SubtitleCue[]>();
    const completed = new Set<number>();

    async function prepare() {
      if (!video || !track || !context || !session || !open || running || failed) return;
      if (origin === undefined) {
        if (stream && tapped && tapped.live === undefined) return;
        const liveManifest = stream && tapped?.live === true;
        if (!liveManifest && (!Number.isFinite(video.duration) || video.duration <= 0)) {
          waitingAudio = stream;
          return;
        }
        streaming = liveManifest;
        const availableStart = liveManifest ? tapped?.earliest : 0;
        if (availableStart === undefined) { waitingAudio = true; return; }
        const start = Math.max(availableStart, chosenStart);
        origin = streaming ? Math.min(4_294_967_295, Math.round(start * 1000)) : 0;
        if (!streaming) next = Math.floor(start / 18);
        trackKey = streaming ? `${streamKey}|live:${session}` : streamKey;
      }
      const span = streaming ? 6 : 18;
      const base = origin / 1000;
      const count = streaming ? 65536 : Math.min(Math.ceil((video.duration - base) / span), 65536);
      if (count <= 0 || !Number.isFinite(count)) return;
      total = streaming ? 0 : count;
      const current = Math.min(count - 1, Math.floor((video.currentTime - base) / span));
      // Seeking back can restore a cached window without moving the recognition cursor.
      const revisit = current >= 0 && completed.has(current) && !windows.has(current) ? current : undefined;
      if (streaming && revisit === undefined && tapped?.earliest !== undefined) {
        next = Math.max(next, Math.ceil((tapped.earliest - base - .20) / span));
      }
      const window = revisit ?? next;
      if (window >= count) return;
      const start = base + span * window;
      const end = streaming ? start + span : Math.min(video.duration, start + span);
      let pcm: Promise<string> | undefined;
      if (streaming && revisit === undefined) {
        if (window > current + 3) { waitingAudio = true; return; }
        pcm = tapped?.read(start, end, fetches.signal);
        if (!pcm) { waitingAudio = true; return; }
      }
      waitingAudio = false;
      running = true;
      preparing = true;
      currentWindow = window + 1;
      const clip = { track: trackKey, language: from, window, model, origin_ms: origin, live: streaming };
      startedAt = seconds = performance.now();
      const begin = startedAt;
      try {
        // A live window reserves captured audio before touching the cache. Always observe its promise.
        if (pcm) void pcm.catch(() => {});
        const cached = await offlineAsrCached(context, clip);
        if (!open) return;
        generation ??= cached.generation;
        if (generation !== cached.generation) throw Error(t('media.asr_cache_changed'));
        let cues = cached.cues;
        if (!cues && revisit !== undefined) {
          windows.set(window, []);
          return;
        }
        if (!cues && stream) {
          fetchingAudio = true;
          const audio = await (pcm ?? tapped?.read(start, end, fetches.signal)
            ?? readHlsCaptionWindow(track, start, end, audioTrack, fetches.signal));
          if (!open) return;
          fetchingAudio = false;
          cues = await offlineAsrDecode(context, clip, generation, audio, session);
        } else if (!cues) {
          cues = await offlineAsrWindow(context, clip, track.url, session, generation, track.headers, converted);
        }
        if (!open) return;
        if (!cached.cues) {
          const took = performance.now() - begin;
          typical = typical ? typical * .65 + took * .35 : took;
        }
        if (revisit === undefined) next = window + 1;
        completed.add(window);
        finished = completed.size;
        const now = Math.floor((video.currentTime - base) / span);
        if (window >= now - 3 && window <= now + 4) {
          windows.set(window, cues.map(cue => ({ ...cue, start: start + cue.start, end: start + cue.end })));
          for (const index of windows.keys()) if (index < now - 3 || index > now + 4) windows.delete(index);
        }
        voiceCues = [...windows.values()].flat().sort((a,b)=>a.start-b.start);
        voiceTrack = { track: trackKey, language: from, windows: next, model, origin_ms: origin, live: streaming };
        publish();
      } catch (cause) {
        if (open) {
          failed = true;
          issue = t('media.asr_failed') + ' ' + String(cause);
        }
      } finally {
        if (open) { running = false; preparing = false; fetchingAudio = false; startedAt = 0; }
      }
      if (open && !failed) void prepare();
    }

    untrack(() => {
      issue = '';
      fetchingAudio = waitingAudio = false;
      finished = total = typical = 0;
      void offlineAsrStart().then(id => {
        if (!open) { void offlineAsrStop(id).catch(() => {}); return; }
        session = id;
        void prepare();
      }).catch(cause => { if (open) issue = String(cause); });
    });
    const interval = setInterval(() => { seconds = performance.now(); void prepare(); }, 350);
    const refresh = () => { void prepare(); };
    video.addEventListener('seeked', refresh);
    video.addEventListener('progress', refresh);
    return () => {
      open = false;
      fetches.abort();
      if (session) void offlineAsrStop(session).catch(() => {});
      clearInterval(interval);
      video.removeEventListener('seeked', refresh);
      video.removeEventListener('progress', refresh);
      preparing = waitingAudio = false;
      voiceCues = []; voiceTrack = undefined; publish();
    };
  });

  $effect(() => {
    if (useEmbedded && enabled) { untrack(() => { switchOn(false); onEmbedded?.(); }); return; }
    if (!hasEmbedded && method === 'embedded') method = 'auto';
    if (enabled && (!cache || !ready)) untrack(() => switchOn(false));
  });
</script>

<section class="speech-captions" aria-label={t('media.asr_title')}>
  <h3>{t('media.asr_title')}</h3>
  {#if !manager && ((!available && !frameCapable) || !book)}
    <small>{t('media.asr_direct_only')}</small>
  {:else if status?.supported}
    {#if !manager}
      <div class="model-fields">
        <label>Ngôn ngữ phim
          <select bind:value={language} disabled={enabled || installingOcr}>
            <option value="">{t('media.lang_auto')}</option>
            {#each languages as [code, name]}<option value={code}>{name}</option>{/each}
          </select>
        </label>
        <label>Nhận phụ đề từ
          <select bind:value={method} disabled={enabled || installingOcr}>
            <option value="auto">Tự động</option>{#if hasEmbedded}<option value="embedded">Phụ đề có sẵn</option>{/if}<option value="frame">Chữ trên video</option><option value="speech">Giọng nói</option>
          </select>
        </label>
      </div>
      {#if !useEmbedded && method !== 'speech' && modelList.length}
        <label>Model đọc chữ
          <select value={frameModel?.id} disabled={enabled || installingOcr} onchange={e => modelId = e.currentTarget.value}>
            {#each modelList as m}<option value={m.id}>{m.name} · {m.label}{m.installed ? ' ✓' : ''}</option>{/each}
          </select>
        </label>
        {#if media instanceof HTMLVideoElement}
          <CaptionRegion bind:this={preview} video={media} bind:region locked={enabled}/>
          <label>Khung hình mỗi giây
            <select bind:value={fps} disabled={enabled}>{#each [1,2,4,6] as rate}<option value={rate}>{rate} fps</option>{/each}</select>
          </label>
          {#if enabled && useFrames}<small>{frameCount} khung · {Math.floor(frameTime/60)}:{String(Math.floor(frameTime)%60).padStart(2,'0')}{frameCached ? ' · Từ bộ nhớ' : ''}</small>{/if}
        {/if}
        {#if frameModel && !frameModel.installed}
          <button class="button subtle icon-label" disabled={enabled || installingOcr} onclick={installFrameModel}>
            <StudioIcon name="download" size={16}/>{installingOcr ? 'Đang tải…' : 'Tải ' + frameModel.name + ' · ' + megabytes(frameModel.download_bytes || frameModel.bytes) + ' MB'}
          </button>
        {/if}
      {/if}
    {/if}
    {#if selectedModel && (manager || !useEmbedded && method !== 'frame')}
      <div class="model-fields">
        <label>{t('media.asr_model')}
          <select value={selectedModel.id} disabled={installing || enabled} onchange={event => { chosen = event.currentTarget.value as OfflineAsrModel; issue = ''; }}>
            {#each speechModels as model (model.id)}
              <option value={model.id}>{model.name} · {t(tiers[model.id])}{model.id === recommendedSpeech ? ' · ' + t('media.asr_recommended') : ''}</option>
            {/each}
          </select>
        </label>
        <div class="model-facts">
          <small>{t('media.asr_hardware', { ram: selectedModel.ram_gb, cpu: selectedModel.logical_cores })}</small>
          {#if !selectedModel.ready}<small>{t('media.asr_disk', { size: selectedModel.disk_mb })}</small>{/if}
          {#if !selectedModel.fits}<small>{t('media.asr_slow')}</small>{/if}
        </div>
      </div>
    {/if}
    {#if useEmbedded}
      <button class="button subtle icon-label" onclick={() => onEmbedded?.()}><StudioIcon name="check" size={16}/> Dùng phụ đề có sẵn</button>
    {:else if !manager}
      <label>{t('media.asr_start')}
        <select value={method === 'frame' ? 'current' : startMode} onchange={e => startMode = e.currentTarget.value as typeof startMode} disabled={enabled || method === 'frame'}>
          <option value="current">{t('media.asr_start_current')}</option>
          <option value="beginning">{t('media.asr_start_beginning')}</option>
        </select>
      </label>
      <label class="speech-toggle"><input type="checkbox" class="preference-switch" role="switch" bind:checked={cache} /> {t('media.asr_cache')}</label>
      <label class="speech-toggle">
        <input type="checkbox" class="preference-switch" role="switch" checked={enabled} disabled={!cache || !ready || installing || installingOcr}
          onchange={event => switchOn(event.currentTarget.checked)} /> {t('media.asr_enable')}
      </label>
      <small class="job-status" aria-live="polite">{enabled ? frameStatus || activeModel?.name || '' : ''}</small>
    {/if}
    {#if !useEmbedded && !manager && !cache}
      <small>{t('media.asr_needs_cache')}</small>
    {/if}
    {#if !useEmbedded && method !== 'frame' && selectedModel && (!selectedModel.ready || selectedModel.id !== status.selected)}
      <button class="button subtle icon-label" type="button" disabled={installing} onclick={install}>
        <StudioIcon name={selectedModel.bytes ? 'download' : 'check'} size={17} />
        {installing ? t('media.asr_installing') : selectedModel.bytes ? t('media.asr_download', { name: selectedModel.name, size: megabytes(selectedModel.bytes) }) : t('media.asr_apply')}
      </button>
      {#if installing && download}
        <label class="progress-row">
          {megabytes(download.bytes)} / {megabytes(download.total)} MB
          <progress value={download.bytes} max={download.total}></progress>
        </label>
      {/if}
    {:else if manager && activeModel?.ready}
      <small>{t('media.asr_ready', { name: activeModel.name })}</small>
    {:else if enabled && method !== 'frame'}
      {#if total}
        <div class="progress-row">
          <small>{t('media.asr_segments', { count: finished, total })}</small>
          <progress value={finished} max={total} aria-label={t('media.asr_title')}></progress>
        </div>
      {/if}
      {#if waitingAudio}
        <small role="status">{t('media.asr_waiting_buffer')}</small>
      {:else if preparing && !fetchingAudio}
        <small role="status">{estimated ? t('media.asr_eta', { window: currentWindow, seconds: estimated }) : t('media.asr_preparing')}</small>
      {:else if fetchingAudio}
        <small role="status">{t('media.asr_fetching_audio')}</small>
      {/if}
    {/if}
  {:else if status}
    <small>{t('media.asr_windows')}</small>
  {/if}
  {#if issue}<small role="alert">{issue}</small>{/if}
</section>

<style>
  .speech-captions { display: grid; grid-column: 1 / -1; gap: 8px; }
  .job-status { min-height: 1.3em; }
  .speech-captions h3 { margin: 4px 0; }
  .model-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 8px 14px; }
  .model-fields label, .model-facts { display: grid; align-content: center; gap: 5px; }
  .model-fields select { width: 100%; }
  label { display: grid; gap: 5px; }
  .speech-toggle { display: flex; gap: 8px; align-items: center; }
  button { justify-self: start; }
  .progress-row { display: grid; gap: 5px; font-variant-numeric: tabular-nums; }
  progress { width: 100%; height: 7px; accent-color: var(--accent); }
  small { color: var(--muted); }
</style>
