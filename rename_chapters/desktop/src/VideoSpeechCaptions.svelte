<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { translate, type I18nKey } from './i18n';
  import type { AppLocale } from './ui-prefs';
  import StudioIcon from './StudioIcon.svelte';
  import { offlineAsrCached, offlineAsrDecode, offlineAsrInstall, offlineAsrStatus, vbookFetchMediaResource,
    type OfflineAsrStatus, type SubtitleBookContext } from './studio';
  import { isDash, isHls, type Playable } from './vbook-playback';
  import type { SubtitleCue } from './video-subtitles';

  let { source, book, media, cache, locale, onEnable, onCues }: {
    source?: Playable | null;
    book?: SubtitleBookContext;
    media?: HTMLMediaElement;
    cache: boolean;
    locale: AppLocale;
    onEnable: (value: boolean) => void;
    onCues: (cues: SubtitleCue[]) => void;
  } = $props();

  const t = (key: I18nKey, params?: Record<string, number>) => translate(locale, key, params);
  const span = 18;
  const direct = $derived(source && !source.playlist && /^https?:/i.test(source.url)
    && !isDash(source.url, source.mimeType, source.type) && !isHls(source.url, source.mimeType, source.type));
  let status = $state<OfflineAsrStatus>();
  let enabled = $state(false);
  let installing = $state(false);
  let preparing = $state(false);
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
    return () => { live = false; };
  });

  async function install() {
    installing = true;
    issue = '';
    try { status = await offlineAsrInstall(); }
    catch (cause) { issue = String(cause); }
    finally { installing = false; }
  }

  function switchOn(checked: boolean) {
    enabled = checked;
    onEnable(checked);
  }

  $effect(() => {
    const video = media;
    const track = source;
    const context = book;
    const from = language;
    if (!enabled || !cache || !video || !direct || !track || !context || !status?.ready) return;
    let live = true;
    let generation: number | undefined;
    let audio: Promise<AudioBuffer> | undefined;
    let running = false;
    let failed = false;
    const windows = new Map<number, SubtitleCue[]>();

    async function loadPcm() {
      if (!track) throw Error(t('media.asr_direct_only'));
      const bytes = await vbookFetchMediaResource(track.url, track.url, track.headers);
      if (!live) throw Error('Cancelled');
      const decoder = new OfflineAudioContext(1, 1, 16_000);
      return decoder.decodeAudioData(bytes);
    }

    async function prepare() {
      if (!video || !track || !context || !live || !Number.isFinite(video.duration) || video.duration <= 0 || running || failed) return;
      const current = Math.floor(video.currentTime / span);
      const maximum = Math.min(Math.ceil(video.duration / span) - 1, current + 3, 65535);
      const window = Array.from({ length: Math.max(0, maximum - current + 1) }, (_, index) => index + current)
        .find(index => !windows.has(index));
      if (window === undefined) return;
      running = true;
      preparing = true;
      const clip = { track: track.url, language: from, window };
      const start = span * window;
      try {
        const cached = await offlineAsrCached(context, clip);
        if (!live) return;
        generation ??= cached.generation;
        if (generation !== cached.generation) throw Error(t('media.asr_cache_changed'));
        let cues = cached.cues;
        if (!cues) {
          audio ??= loadPcm();
          const data = await audio;
          if (!live) return;
          const offset = Math.round(start * data.sampleRate);
          const count = Math.min(span * data.sampleRate, data.length - offset);
          if (count <= 0) cues = [];
          else {
            const mono = new Float32Array(count);
            for (let channel = 0; channel < data.numberOfChannels; channel++) {
              const samples = data.getChannelData(channel);
              for (let index = 0; index < count; index++) mono[index] += samples[offset + index] / data.numberOfChannels;
            }
            const pcm = new Uint8Array(count * 2);
            const view = new DataView(pcm.buffer);
            for (let index = 0; index < count; index++) view.setInt16(index * 2, Math.round(Math.max(-1, Math.min(1, mono[index])) * 32767), true);
            let binary = '';
            for (let index = 0; index < pcm.length; index += 16384) binary += String.fromCharCode(...pcm.subarray(index, index + 16384));
            cues = await offlineAsrDecode(context, clip, generation, btoa(binary));
          }
        }
        if (!live) return;
        windows.set(window, cues.map(cue => ({ ...cue, start: start + cue.start, end: start + cue.end })));
        // Keep a small live window. Recognized text for other times is on disk.
        for (const index of windows.keys()) if (index < current - 1 || index > maximum) windows.delete(index);
        onCues([...windows.values()].flat().sort((a, b) => a.start - b.start));
      } catch (cause) {
        if (live) {
          failed = true;
          issue = t('media.asr_failed') + ' ' + String(cause);
        }
      } finally {
        if (live) { running = false; preparing = false; }
      }
      if (live && !failed) void prepare();
    }

    untrack(() => { issue = ''; void prepare(); });
    const interval = setInterval(prepare, 350);
    video.addEventListener('seeked', prepare);
    return () => {
      live = false;
      clearInterval(interval);
      video.removeEventListener('seeked', prepare);
      preparing = false;
      onCues([]);
    };
  });

  $effect(() => {
    if (enabled && (!cache || !direct)) untrack(() => switchOn(false));
  });
</script>

<section class="speech-captions" aria-label={t('media.asr_title')}>
  <h3>{t('media.asr_title')}</h3>
  {#if !direct || !book}
    <small>{t('media.asr_direct_only')}</small>
  {:else if status?.supported}
    <label class="speech-toggle">
      <input type="checkbox" class="preference-switch" role="switch" checked={enabled} disabled={!cache || !status.ready}
        onchange={event => switchOn(event.currentTarget.checked)} /> {t('media.asr_enable')}
    </label>
    {#if !cache}
      <small>{t('media.asr_needs_cache')}</small>
    {:else if !status.ready}
      <button class="button subtle icon-label" type="button" disabled={installing} onclick={install}>
        <StudioIcon name="download" size={17} />
        {installing ? t('media.asr_installing') : t('media.asr_download', { size: Math.ceil(status.bytes / 1e6) })}
      </button>
    {:else if enabled}
      <label>{t('media.source_lang')}
        <select bind:value={language}>
          <option value="">{t('media.lang_auto')}</option>
          {#each languages as [code, name]}<option value={code}>{name}</option>{/each}
        </select>
      </label>
      {#if preparing}<small role="status">{t('media.asr_preparing')}</small>{/if}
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
  small { color: var(--muted); }
</style>
