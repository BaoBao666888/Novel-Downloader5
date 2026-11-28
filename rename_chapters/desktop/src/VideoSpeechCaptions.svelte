<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import { translate, type I18nKey } from './i18n';
  import type { AppLocale } from './ui-prefs';
  import StudioIcon from './StudioIcon.svelte';
  import { offlineAsrCached, offlineAsrDecode, offlineAsrInstall, offlineAsrStatus, offlineAsrStart, offlineAsrStop, offlineAsrWindow,
    type OfflineAsrStatus, type SubtitleBookContext } from './studio';
  import { isDash, isHls, type Playable } from './vbook-playback';
  import type { SubtitleCue } from './video-subtitles';
  import type { HlsCaptionAudio } from './hls-caption-audio';

  let { source, book, media, hlsAudio, hlsTrack = -1, active = true, cache = false, locale, manager = false, onEnable, onCues }: {
    source?: Playable | null;
    book?: SubtitleBookContext;
    media?: HTMLMediaElement;
    hlsAudio?: HlsCaptionAudio;
    hlsTrack?: number;
    active?: boolean;
    cache?: boolean;
    manager?: boolean;
    locale: AppLocale;
    onEnable?: (value: boolean) => void;
    onCues?: (cues: SubtitleCue[]) => void;
  } = $props();

  const t = (key: I18nKey, params?: Record<string, number>) => translate(locale, key, params);
  const span = 18;
  const direct = $derived(source && !source.playlist && /^https?:/i.test(source.url)
    && !isDash(source.url, source.mimeType, source.type) && !isHls(source.url, source.mimeType, source.type));
  const available = $derived(!!direct || !!hlsAudio);
  let waitingForAudio = $state(false);
  let status = $state<OfflineAsrStatus>();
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
    void offlineAsrStatus().then(found => { if (live) status = found; }).catch(cause => { if (live) issue = String(cause); });
    const subscription = listen<{ id: string; bytes: number; total: number }>('offline-tts-progress', ({ payload }) => {
      if (live && installing && ['sherpa-1.12.40', 'whisper-tiny-int8'].includes(payload.id)) download = payload;
    });
    return () => { live = false; void subscription.then(stop => stop()).catch(() => {}); };
  });

  async function install() {
    installing = true;
    issue = '';
    download = undefined;
    try { status = await offlineAsrInstall(); }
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
    const stream = hlsAudio;
    const audioTrack = hlsTrack;
    if (!active || !enabled || !cache || !video || !available || !track || !context || !status?.ready) return;
    let live = true;
    let generation: number | undefined;
    let running = false;
    let failed = false;
    let session: string | undefined;
    const parsed = new URL(track.url);
    const identity = [parsed.origin + parsed.pathname, parsed.searchParams.get('itag') || '', track.mimeType].join('|');
    const trackKey = stream ? `${identity}|hls:${audioTrack}` : identity;
    const windows = new Map<number, SubtitleCue[]>();
    const completed = new Set<number>();

    async function prepare() {
      if (!video || !track || !context || !session || !live || !Number.isFinite(video.duration) || video.duration <= 0 || running || failed) return;
      const current = Math.floor(video.currentTime / span);
      const totalWindows = Math.min(Math.ceil(video.duration / span), 65536);
      const maximum = Math.min(totalWindows - 1, current + 3);
      total = totalWindows;
      const window = Array.from({ length: Math.max(0, maximum - current + 1) }, (_, index) => index + current)
        .find(index => !windows.has(index));
      if (window === undefined) return;
      running = true;
      preparing = true;
      currentWindow = window + 1;
      const clip = { track: trackKey, language: from, window };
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
          const pcm = await stream.read(start, Math.min(video.duration, start + span), audioTrack, () => live);
          if (!live) return;
          waitingForAudio = !pcm;
          if (!pcm) return;
          cues = await offlineAsrDecode(context, clip, generation, pcm, session);
        } else if (!cues) {
          cues = await offlineAsrWindow(context, clip, track.url, session, generation, track.headers);
        }
        if (!live) return;
        waitingForAudio = false;
        if (!cached.cues) {
          const took = performance.now() - begin;
          typical = typical ? typical * .65 + took * .35 : took;
        }
        windows.set(window, cues.map(cue => ({ ...cue, start: start + cue.start, end: start + cue.end })));
        completed.add(window);
        finished = completed.size;
        const now = Math.floor(video.currentTime / span);
        for (const index of windows.keys()) if (index < now - 2 || index > now + 4) windows.delete(index);
        onCues?.([...windows.values()].flat().sort((a, b) => a.start - b.start));
      } catch (cause) {
        if (live) {
          failed = true;
          issue = t('media.asr_failed') + ' ' + String(cause);
        }
      } finally {
        if (live) { running = false; preparing = false; startedAt = 0; }
      }
      if (live && !failed) void prepare();
    }

    untrack(() => {
      issue = '';
      waitingForAudio = false;
      finished = total = typical = 0;
      void offlineAsrStart().then(id => {
        if (!live) { void offlineAsrStop(id).catch(() => {}); return; }
        session = id;
        void prepare();
      }).catch(cause => { if (live) issue = String(cause); });
    });
    const interval = setInterval(() => { seconds = performance.now(); void prepare(); }, 350);
    video.addEventListener('seeked', prepare);
    return () => {
      live = false;
      if (session) void offlineAsrStop(session).catch(() => {});
      clearInterval(interval);
      video.removeEventListener('seeked', prepare);
      preparing = false;
      onCues?.([]);
    };
  });

  $effect(() => {
    if (enabled && (!cache || !available)) untrack(() => switchOn(false));
  });
</script>

<section class="speech-captions" aria-label={t('media.asr_title')}>
  <h3>{t('media.asr_title')}</h3>
  {#if !manager && (!available || !book)}
    <small>{t('media.asr_direct_only')}</small>
  {:else if status?.supported}
    {#if !manager}<label class="speech-toggle">
      <input type="checkbox" class="preference-switch" role="switch" checked={enabled} disabled={!cache || !status.ready}
        onchange={event => switchOn(event.currentTarget.checked)} /> {t('media.asr_enable')}
    </label>{/if}
    {#if !manager && !cache}
      <small>{t('media.asr_needs_cache')}</small>
    {:else if !status.ready}
      <button class="button subtle icon-label" type="button" disabled={installing} onclick={install}>
        <StudioIcon name="download" size={17} />
        {installing ? t('media.asr_installing') : t('media.asr_download', { size: Math.ceil(status.bytes / 1e6) })}
      </button>
      {#if installing && download}
        <label class="progress-row">
          {megabytes(download.bytes)} / {megabytes(download.total)} MB
          <progress value={download.bytes} max={download.total}></progress>
        </label>
      {/if}
    {:else if status.ready && manager}
      <small>{t('media.asr_ready')}</small>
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
      {#if preparing && !waitingForAudio}
        <small role="status">{estimated ? t('media.asr_eta', { window: currentWindow, seconds: estimated }) : t('media.asr_preparing')}</small>
      {:else if waitingForAudio}
        <small role="status">{t('media.asr_waiting_audio')}</small>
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
  label { display: grid; gap: 5px; }
  .speech-toggle { display: flex; gap: 8px; align-items: center; }
  button { justify-self: start; }
  .progress-row { display: grid; gap: 5px; font-variant-numeric: tabular-nums; }
  progress { width: 100%; height: 7px; accent-color: var(--accent); }
  small { color: var(--muted); }
</style>
