<script lang="ts">
  import { translate, type I18nKey } from './i18n';
  import { extensionSpeechLimits } from './reader-listening';
  import { offlineTtsStatus, offlineTtsSynthesize, vbookGetSnapshot, vbookTtsSynthesize, vbookTtsVoices,
    type InstalledExtension, type OfflineVoiceStatus, type VBookTtsVoice } from './studio';
  import StudioIcon from './StudioIcon.svelte';
  import type { AppLocale } from './ui-prefs';
  import { captionWindow, type SubtitleCue } from './video-subtitles';

  let { media, cues, translations, translationPending, volume, locale, onActive, onVoiceSettings }: {
    media?: HTMLMediaElement;
    cues: SubtitleCue[];
    translations: Map<string, string>;
    translationPending: boolean;
    volume: number;
    locale: AppLocale;
    onActive: (active: boolean) => void;
    onVoiceSettings: () => void;
  } = $props();

  const t = (key: I18nKey) => translate(locale, key);
  const local = 'offline-ai';
  let enabled = $state(false);
  let sources = $state<InstalledExtension[]>();
  let offline = $state<OfflineVoiceStatus>();
  let engine = $state('');
  let voices = $state<VBookTtsVoice[]>([]);
  let voice = $state('');
  let issue = $state('');
  let loading = $state(false);
  let available = $derived(sources?.length || offline?.configured);
  let request = 0;
  let synthQueue = Promise.resolve();
  let output: HTMLAudioElement;

  async function refresh() {
    const id = ++request;
    issue = '';
    loading = true;
    try {
      const [snapshot, status] = await Promise.all([vbookGetSnapshot(), offlineTtsStatus()]);
      if (id !== request) return;
      sources = snapshot.installed.filter(item => item.ext_type === 'tts');
      offline = status;
      const selected = sources.find(item => item.id === engine)?.id
        || (status.configured && engine === local ? local : sources[0]?.id || (status.configured ? local : ''));
      await select(selected);
    } catch (cause) { if (id === request) issue = String(cause); }
    finally { if (id === request) loading = false; }
  }

  async function select(id: string) {
    const epoch = ++request;
    const previous = engine === id ? voice : '';
    engine = id;
    voice = '';
    issue = '';
    voices = [];
    loading = !!id;
    try {
      const result = !id ? [] : id === local
        ? offline?.voices ?? []
        : await vbookTtsVoices(id);
      if (epoch !== request) return;
      voices = result;
      voice = result.find(item => item.id === previous)?.id ?? (id === local ? offline?.speaker : undefined) ?? result[0]?.id ?? '';
    } catch (cause) { if (epoch === request) issue = String(cause); }
    finally { if (epoch === request) loading = false; }
  }

  function toggle(checked: boolean) {
    enabled = checked;
    if (enabled) void refresh();
    else { request++; loading = false; }
  }

  $effect(() => { if (output) output.volume = volume; });

  $effect(() => {
    const video = media;
    const selected = engine;
    const selectedVoice = voice;
    const limits = extensionSpeechLimits(sources?.find(item => item.id === selected));
    if (!video || !enabled || !selectedVoice || !selected || !output) return;
    const audio = output;
    const cache = new Map<string, { url?: string }>();
    const preload = limits.preload ? 5 : 1;
    let live = true;
    let frame = 0;
    let at = -1;
    let attempted: SubtitleCue | undefined;
    let active: SubtitleCue | undefined;
    let ducking = false;
    let release: ReturnType<typeof setTimeout> | undefined;

    function quieter(value: boolean) {
      clearTimeout(release);
      if (ducking === value) return;
      ducking = value;
      onActive(value);
    }

    function stop() {
      if (!active) return;
      active = undefined;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      clearTimeout(release);
      release = setTimeout(() => quieter(false), 700);
    }

    function prepare(text: string) {
      if (cache.has(text)) return;
      const record: { url?: string } = {};
      cache.set(text, record);
      const job = synthQueue.then(async () => {
        if (!live || cache.get(text) !== record) return;
        if (text.length > (selected === local ? 480 : limits.max)) {
          throw Error(t('media.narration_length'));
        }
        const result = selected === local ? await offlineTtsSynthesize(text, selectedVoice)
          : await vbookTtsSynthesize(selected, text, selectedVoice);
        if (!live || cache.get(text) !== record) return;
        const bytes = Uint8Array.from(atob(result.base64_data), char => char.charCodeAt(0));
        if (!bytes.length) throw Error(t('media.narration_empty'));
        record.url = URL.createObjectURL(new Blob([bytes], { type: result.mime_type }));
      });
      synthQueue = job.catch(cause => { if (live && cache.get(text) === record) issue = String(cause); });
    }

    function update() {
      if (!video || !live) return;
      const time = video.currentTime;
      const nearby = captionWindow(cues, time, limits.preload ? 35 : 1).slice(0, preload);
      const queue = nearby.map(cue => ({
        cue,
        text: translations.get(cue.text) ?? (translationPending ? '' : cue.text),
      })).filter(item => item.text.trim());
      const keep = new Set(queue.map(item => item.text));
      if (active && audio.src) {
        for (const [text, record] of cache) if (record.url === audio.src) keep.add(text);
      }
      for (const [text, record] of cache) {
        if (!keep.has(text)) {
          if (record.url) URL.revokeObjectURL(record.url);
          cache.delete(text);
        }
      }
      for (const { text } of queue) prepare(text);
      if (video.paused || video.seeking || video.ended || video.readyState < 2) { pause(); return; }
      if (active && time >= active.end) stop();
      if (active) { if (audio.paused) play(active); return; }
      const ready = queue.find(({ cue, text }) => cue !== attempted && time >= cue.start && time < cue.end
        && time - cue.start <= .36 && cache.get(text)?.url);
      if (!ready) return;
      active = attempted = ready.cue;
      audio.src = cache.get(ready.text)!.url!;
      audio.playbackRate = video.playbackRate;
      play(ready.cue);
    }

    let starting = false;
    function play(cue: SubtitleCue) {
      if (starting) return;
      starting = true;
      void audio.play().then(() => {
        if (active === cue && !audio.paused) quieter(true);
      }).catch(cause => {
        if (active === cue && live && !video?.paused && !video?.seeking && cause?.name !== 'AbortError') {
          stop();
          issue = String(cause);
        }
      }).finally(() => { starting = false; });
    }
    function pause() {
      if (active && !audio.paused) audio.pause();
      quieter(false);
    }

    function tick(now: number) {
      if (now - at >= 24) { at = now; update(); }
      frame = requestAnimationFrame(tick);
    }
    function seek() { stop(); quieter(false); attempted = undefined; }
    function rateChanged() { if (video && active) { audio.playbackRate = video.playbackRate; fit(); } }
    function fit() {
      if (!active || !video || !Number.isFinite(audio.duration)) return;
      const remaining = (active.end - video.currentTime) / video.playbackRate;
      if (remaining > 0) audio.playbackRate = Math.min(3.5, Math.max(video.playbackRate, (audio.duration - audio.currentTime) / remaining));
    }
    video.addEventListener('seeking', seek);
    video.addEventListener('pause', pause);
    video.addEventListener('waiting', pause);
    video.addEventListener('ratechange', rateChanged);
    audio.addEventListener('loadedmetadata', fit);
    audio.addEventListener('ended', stop);
    frame = requestAnimationFrame(tick);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      stop();
      quieter(false);
      for (const record of cache.values()) if (record.url) URL.revokeObjectURL(record.url);
      video.removeEventListener('seeking', seek);
      video.removeEventListener('pause', pause);
      video.removeEventListener('waiting', pause);
      video.removeEventListener('ratechange', rateChanged);
      audio.removeEventListener('loadedmetadata', fit);
      audio.removeEventListener('ended', stop);
    };
  });
</script>

<!-- The controls live in the player settings while the audio follows the video clock. -->
<!-- svelte-ignore a11y_media_has_caption -->
<audio bind:this={output} preload="auto" hidden></audio>
<section class="narration" aria-label={t('media.narration')}>
  <label class="narration-toggle">
    <input type="checkbox" role="switch" class="preference-switch" checked={enabled}
      onchange={event => toggle(event.currentTarget.checked)} /> {t('media.narration')}
  </label>
  {#if enabled}
    {#if available}
      <div class="narration-fields">
        <label>{t('media.narration_engine')}
          <select value={engine} onchange={event => select(event.currentTarget.value)}>
            {#if offline?.configured}<option value={local}>{t('media.local_voice')}</option>{/if}
            {#each sources ?? [] as source (source.id)}<option value={source.id}>{source.name}</option>{/each}
          </select>
        </label>
        {#if voices.length > 1}
          <label>{t('media.narration_voice')}
            <select bind:value={voice}>
              {#each voices as item (item.id)}<option value={item.id}>{item.name}</option>{/each}
            </select>
          </label>
        {/if}
      </div>
    {:else if !loading && !issue}
      <small>{t('media.no_voice')}</small>
    {/if}
    {#if loading}<small role="status">{t('media.loading_voice')}</small>{/if}
    {#if issue}<small role="alert">{issue}</small>{/if}
    <button class="button subtle icon-label" type="button" onclick={onVoiceSettings}>
      <StudioIcon name="settings" size={17} /> {t('media.voice_settings')}
    </button>
  {/if}
</section>

<style>
  .narration { grid-column: 1 / -1; display: grid; gap: 9px; padding-block: 9px; }
  .narration-toggle { display: flex; gap: 8px; align-items: center; font-weight: 650; }
  .narration-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); gap: 9px; }
  .narration-fields label { display: grid; gap: 5px; }
  .narration-fields select { min-width: 0; }
  .narration button { justify-self: start; }
  small { color: var(--muted); }
</style>
