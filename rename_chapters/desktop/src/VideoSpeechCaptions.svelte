<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import { translate, type I18nKey } from './i18n';
  import type { AppLocale } from './ui-prefs';
  import StudioIcon from './StudioIcon.svelte';
  import { offlineAsrCached, offlineAsrDecode, offlineAsrInstall, offlineAsrStatus, offlineAsrStart, offlineAsrStop, offlineAsrWindow,
    type OfflineAsrModel, type OfflineAsrStatus, type RecognizedSubtitleTrack, type SubtitleBookContext } from './studio';
  import { isDash, isHls, type Playable } from './vbook-playback';
  import type { SubtitleCue } from './video-subtitles';
  import { readHlsCaptionWindow } from './hls-caption-audio';

  let { source, book, media, conversionKey, trackIdentity = '', hlsTrack = -1, active = true, cache = $bindable(false), locale, manager = false, onEnable, onCues }: {
    source?: Playable | null;
    book?: SubtitleBookContext;
    media?: HTMLMediaElement;
    hlsTrack?: number;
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
  const span = 18;
  const direct = $derived(source && !source.playlist && /^https?:/i.test(source.url)
    && !isDash(source.url, source.mimeType, source.type) && !isHls(source.url, source.mimeType, source.type));
  const hls = $derived(!!source && (!!source.playlist || isHls(source.url, source.mimeType, source.type)));
  const available = $derived(!!direct || hls);
  let fetchingAudio = $state(false);
  let status = $state<OfflineAsrStatus>();
  let chosen = $state<OfflineAsrModel>();
  const activeModel = $derived(status?.models.find(model => model.id === status?.selected));
  const selectedModel = $derived(status?.models.find(model => model.id === (chosen ?? status?.selected)));
  const tiers = { tiny: 'media.asr_fast', base: 'media.asr_balanced', small: 'media.asr_accurate' } as const;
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
  let language = $state('');
  const languages = [
    ['vi', 'Tiếng Việt'], ['en', 'English'], ['zh', '中文'], ['ja', '日本語'],
    ['ko', '한국어'], ['fr', 'Français'], ['es', 'Español'], ['de', 'Deutsch'],
    ['th', 'ไทย'], ['id', 'Bahasa Indonesia'],
  ];

  onMount(() => {
    let live = true;
    const refresh = () => void offlineAsrStatus().then(found => { if (live) status = found; })
      .catch(cause => { if (live) issue = String(cause); });
    refresh();
    const changes = listen('offline-asr-changed', refresh);
    const progress = listen<{ id: string; bytes: number; total: number }>('offline-tts-progress', ({ payload }) => {
      if (live && installing && (payload.id === 'sherpa-1.12.40' || payload.id === `whisper-${selectedModel?.id}-int8`)) {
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
    enabled = checked;
    onEnable?.(checked);
  }

  $effect(() => {
    const video = media;
    const track = source;
    const context = book;
    const from = language;
    const selected = activeModel;
    const converted = conversionKey;
    const stream = hls && !converted;
    const identityHint = trackIdentity;
    const audioTrack = hlsTrack;
    if (!active || !enabled || !cache || !video || !available || !track || !context || !selected?.ready) return;
    const model = selected.id;
    let live = true;
    const fetches = new AbortController();
    let forward = 0;
    let generation: number | undefined;
    let running = false;
    let failed = false;
    let session: string | undefined;
    const parsed = new URL(track.url);
    const address = track.playlist ? [parsed.origin, identityHint].join('|') : parsed.origin + parsed.pathname;
    const identity = [address, parsed.searchParams.get('itag') || '', track.mimeType].join('|');
    const trackKey = converted ? `${identity}|converted` : stream ? `${identity}|hls:${audioTrack}` : identity;
    const windows = new Map<number, SubtitleCue[]>();
    const completed = new Set<number>();

    async function prepare() {
      if (!video || !track || !context || !session || !live || !Number.isFinite(video.duration) || video.duration <= 0 || running || failed) return;
      const totalWindows = Math.min(Math.ceil(video.duration / span), 65536);
      const current = Math.min(totalWindows - 1, Math.floor(video.currentTime / span));
      const maximum = Math.min(totalWindows - 1, current + 3);
      total = totalWindows;
      const nearby = Array.from({ length: maximum - current + 1 }, (_, index) => index + current)
        .find(index => !windows.has(index));
      forward = Math.max(current, forward);
      while (completed.has(forward)) forward++;
      const window = nearby ?? forward;
      if (window >= totalWindows) return;
      running = true;
      preparing = true;
      currentWindow = window + 1;
      const clip = { track: trackKey, language: from, window, model };
      const start = span * window;
      startedAt = seconds = performance.now();
      const begin = startedAt;
      try {
        const cached = await offlineAsrCached(context, clip);
        if (!live) return;
        generation ??= cached.generation;
        if (generation !== cached.generation) throw Error(t('media.asr_cache_changed'));
        let cues = cached.cues;
        if (!cues && stream) {
          fetchingAudio = true;
          const pcm = await readHlsCaptionWindow(track, start, Math.min(video.duration, start + span), audioTrack, fetches.signal);
          if (!live) return;
          fetchingAudio = false;
          cues = await offlineAsrDecode(context, clip, generation, pcm, session);
        } else if (!cues) {
          cues = await offlineAsrWindow(context, clip, track.url, session, generation, track.headers, converted);
        }
        if (!live) return;
        if (!cached.cues) {
          const took = performance.now() - begin;
          typical = typical ? typical * .65 + took * .35 : took;
        }
        completed.add(window);
        finished = completed.size;
        const now = Math.min(totalWindows - 1, Math.floor(video.currentTime / span));
        if (window >= now - 2 && window <= now + 4) {
          windows.set(window, cues.map(cue => ({ ...cue, start: start + cue.start, end: start + cue.end })));
          for (const index of windows.keys()) if (index < now - 2 || index > now + 4) windows.delete(index);
          onCues?.([...windows.values()].flat().sort((a, b) => a.start - b.start),
            { track: trackKey, language: from, windows: totalWindows, model });
        }
      } catch (cause) {
        if (live) {
          failed = true;
          issue = t('media.asr_failed') + ' ' + String(cause);
        }
      } finally {
        if (live) { running = false; preparing = false; fetchingAudio = false; startedAt = 0; }
      }
      if (live && !failed) void prepare();
    }

    untrack(() => {
      issue = '';
      fetchingAudio = false;
      finished = total = typical = 0;
      void offlineAsrStart().then(id => {
        if (!live) { void offlineAsrStop(id).catch(() => {}); return; }
        session = id;
        void prepare();
      }).catch(cause => { if (live) issue = String(cause); });
    });
    const interval = setInterval(() => { seconds = performance.now(); void prepare(); }, 350);
    function seeked() { forward = Math.floor(video!.currentTime / span); void prepare(); }
    video.addEventListener('seeked', seeked);
    return () => {
      live = false;
      fetches.abort();
      if (session) void offlineAsrStop(session).catch(() => {});
      clearInterval(interval);
      video.removeEventListener('seeked', seeked);
      preparing = false;
      onCues?.([]);
    };
  });

  $effect(() => {
    if (enabled && (!cache || !available || !activeModel?.ready)) untrack(() => switchOn(false));
  });
</script>

<section class="speech-captions" aria-label={t('media.asr_title')}>
  <h3>{t('media.asr_title')}</h3>
  {#if !manager && (!available || !book)}
    <small>{t('media.asr_direct_only')}</small>
  {:else if status?.supported}
    {#if manager && selectedModel}
      <div class="model-fields">
        <label>{t('media.asr_model')}
          <select value={selectedModel.id} disabled={installing} onchange={event => { chosen = event.currentTarget.value as OfflineAsrModel; issue = ''; }}>
            {#each status.models as model (model.id)}
              <option value={model.id}>{model.name} · {t(tiers[model.id])}{model.id === status.recommended ? ' · ' + t('media.asr_recommended') : ''}</option>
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
    {#if !manager}
      <label class="speech-toggle"><input type="checkbox" class="preference-switch" role="switch" bind:checked={cache} /> {t('media.asr_cache')}</label>
      <label class="speech-toggle">
        <input type="checkbox" class="preference-switch" role="switch" checked={enabled} disabled={!cache || !activeModel?.ready}
          onchange={event => switchOn(event.currentTarget.checked)} /> {t('media.asr_enable')}
      </label>
      {#if activeModel?.ready}<small>{activeModel.name} · {t(tiers[activeModel.id])}</small>{/if}
    {/if}
    {#if !manager && !cache}
      <small>{t('media.asr_needs_cache')}</small>
    {:else if selectedModel && (!selectedModel.ready || selectedModel.id !== status.selected)}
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
    {:else if enabled}
      <label>{t('media.source_lang')}
        <select bind:value={language}>
          <option value="">{t('media.lang_auto')}</option>
          {#each languages as [code, name]}<option value={code}>{name}</option>{/each}
        </select>
      </label>
      {#if total}
        <div class="progress-row">
          <small>{t('media.asr_segments', { count: finished, total })}</small>
          <progress value={finished} max={total} aria-label={t('media.asr_title')}></progress>
        </div>
      {/if}
      {#if preparing && !fetchingAudio}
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
