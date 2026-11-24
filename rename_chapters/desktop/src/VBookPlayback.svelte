<script lang="ts">
  import type Hls from 'hls.js';
  import { tick, untrack } from 'svelte';
  import { writable } from 'svelte/store';
  import StudioIcon, { type IconName } from './StudioIcon.svelte';
  import { desktopHlsLoader, isHls, mediaTime, toWebVtt, vbookSubtitles, type Playable } from './vbook-playback';
  import { vbookRegisterMedia, vbookReleaseMedia, vbookFetchSubtitle, type VBookTrackEntry } from './studio';
  import { toast } from './toasts';

  type Mode = 'off' | 'one' | 'all';
  type Prefs = { volume: number; rate: number; preload: boolean; next: boolean; shuffle: boolean; repeat: Mode;
    captionSize: string; captionColor: string; captionBackground: string };
  const defaults: Prefs = { volume: .8, rate: 1, preload: true, next: false, shuffle: false, repeat: 'off',
    captionSize: '1.15rem', captionColor: '#ffffff', captionBackground: '#000000b8' };
  function loadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem('novel-studio-playback') ?? '{}');
      return { ...defaults, ...raw } as Prefs;
    } catch { return defaults; }
  }

  let { source, kind, title, album, cover, subtitles, audios, servers, selected, busy, error, webview,
    autoplay, hasPrevious, hasNext, hasPlaylist, onServer, onWebview, onPrevious, onNext, onPlaylist, onEnded, onError }: {
    source: Playable | null; kind: string; title: string; album?: string; cover?: string;
    subtitles: unknown[]; audios: { src: Playable; label: string }[]; servers: VBookTrackEntry[];
    selected: VBookTrackEntry | null; busy: boolean; error: string; webview: boolean; autoplay: boolean;
    hasPrevious: boolean; hasNext: boolean; hasPlaylist: boolean;
    onServer: (track: VBookTrackEntry) => void; onWebview: () => void;
    onPrevious: () => void; onNext: () => void; onPlaylist: () => void;
    onEnded: (mode: 'next' | 'all' | 'shuffle' | 'shuffle_all') => void; onError: (message: string) => void;
  } = $props();

  const prefs = writable(loadPrefs());
  $effect(() => {
    const value = $prefs;
    try { localStorage.setItem('novel-studio-playback', JSON.stringify(value)); }
    catch { /* Playback remains available if settings cannot be persisted. */ }
  });

  const PREF_SPEEDS = [.5, .75, 1, 1.25, 1.5, 1.75, 2];
  const id = $props.id();
  const audioOnly = $derived(kind === 'audio');
  let media = $state<HTMLMediaElement>();
  let dub = $state<HTMLAudioElement>();
  let expanded = $state(false);
  let mainHls = $state<Hls>();
  let hlsAudio = $state<string[]>([]);
  let hlsCaptions = $state<string[]>([]);
  let tracks = $state<Array<{ src: string; label: string; language: string }>>([]);
  let panel: HTMLElement;
  let settings: HTMLDialogElement;
  let loading = $state(false);
  let playing = $state(false);
  let current = $state(0);
  let duration = $state(0);
  let buffered = $state(0);
  let muted = $state(false);
  let audioChoice = $state('original');
  let caption = $state('off');
  let previousCaption = 'file:0';
  let lastSynced = 0;
  const external = $derived(audioChoice.startsWith('dub:') ? audios[Number(audioChoice.slice(4))]?.src : undefined);
  const anyCaptions = $derived(!!(tracks.length || hlsCaptions.length));
  const subtitleLabel = $derived(caption === 'off' ? 'Bật phụ đề' : 'Tắt phụ đề');

  function handleMediaError() {
    if (!source) return;
    loading = false;
    playing = false;
    onError('Không phát được luồng này. Hãy thử chọn nguồn phát khác.');
  }

  function attach(element: HTMLMediaElement, input: Playable, failure: () => void, hlsReady?: (hls: Hls, events: typeof Hls.Events) => void) {
    let live = true;
    let player: Hls | undefined;
    let mediaKey = '';
    const hls = !!input.playlist || isHls(input.url, input.mimeType, input.type);
    const useNative = Object.keys(input.headers).length > 0 || input.url.startsWith('http://');
    if (hls && (useNative || input.playlist || !element.canPlayType('application/vnd.apple.mpegurl'))) {
      void import('hls.js').then(({ default: Hls }) => {
        if (!live) return;
        if (!Hls.isSupported()) { failure(); return; }
        player = new Hls({ enableWorker: false, maxBufferLength: untrack(() => $prefs.preload) ? 35 : 10, loader: desktopHlsLoader(input) });
        player.on(Hls.Events.ERROR, (_event, details) => { if (live && details.fatal) failure(); });
        hlsReady?.(player, Hls.Events);
        player.attachMedia(element);
        player.loadSource(input.url);
      }).catch(() => { if (live) failure(); });
    } else if (useNative) {
      void vbookRegisterMedia(input.url, input.mimeType, input.headers).then(([endpoint, key]) => {
        if (!live) { void vbookReleaseMedia(key).catch(() => {}); return; }
        mediaKey = key;
        element.src = endpoint;
      }).catch(() => { if (live) failure(); });
    } else {
      element.src = input.url;
    }
    return () => {
      live = false;
      player?.destroy();
      element.pause();
      element.removeAttribute('src');
      element.load();
      if (mediaKey) void vbookReleaseMedia(mediaKey).catch(() => {});
    };
  }

  $effect(() => {
    const element = media;
    const input = source;
    if (!element || !input) return;
    loading = true;
    current = 0;
    duration = 0;
    buffered = 0;
    playing = false;
    audioChoice = 'original';
    caption = 'off';
    hlsCaptions = [];
    hlsAudio = [];
    const dispose = attach(element, input, handleMediaError, (hls, events) => {
      mainHls = hls;
      const readTracks = () => {
        hlsAudio = hls.audioTracks.map(track => track.name);
        hlsCaptions = hls.subtitleTracks.map(track => track.name);
      };
      hls.on(events.AUDIO_TRACKS_UPDATED, readTracks);
      hls.on(events.SUBTITLE_TRACKS_UPDATED, readTracks);
      hls.on(events.MANIFEST_PARSED, readTracks);
    });
    return () => { mainHls = undefined; dispose(); };
  });

  function resetDub() {
    audioChoice = 'original';
    toast('warning', 'Không phát được bản âm thanh này.');
  }

  $effect(() => {
    const element = dub;
    const input = external;
    if (!element || !input) return;
    return attach(element, input, resetDub);
  });

  $effect(() => {
    const element = media;
    const audio = dub;
    const needsDub = !!external;
    const volume = $prefs.volume;
    const rate = $prefs.rate;
    const loop = audioOnly && $prefs.repeat === 'one';
    const isMuted = muted;
    if (element) {
      element.volume = volume;
      element.playbackRate = rate;
      element.muted = needsDub || isMuted;
      element.loop = loop;
    }
    if (audio) {
      audio.volume = volume;
      audio.playbackRate = rate;
      audio.muted = isMuted;
    }
  });

  $effect(() => {
    const player = mainHls;
    if (player) player.config.maxBufferLength = $prefs.preload ? 35 : 10;
    const track = audioChoice;
    if (player && track.startsWith('hls:')) player.audioTrack = Number(track.slice(4));
    else if (player && track === 'original' && hlsAudio.length && player.audioTrack > 0) player.audioTrack = 0;
  });

  $effect(() => {
    const selectedCaption = caption;
    const element = media;
    const player = mainHls;
    void tracks;
    void tick().then(() => {
      if (!element) return;
      if (player) {
        const embedded = selectedCaption.startsWith('hls:');
        player.subtitleTrack = embedded ? Number(selectedCaption.slice(4)) : -1;
        player.subtitleDisplay = embedded;
      }
      // hls.js resets native text tracks when switching its own subtitles.
      [...element.querySelectorAll('track')].forEach((tag, index) => {
        tag.track.mode = selectedCaption === 'file:' + index ? 'showing' : 'disabled';
      });
    });
  });

  function toggleCaptions() {
    if (caption !== 'off') { previousCaption = caption; caption = 'off'; return; }
    caption = previousCaption.startsWith('file:') && tracks[Number(previousCaption.slice(5))]
      || previousCaption.startsWith('hls:') && hlsCaptions[Number(previousCaption.slice(4))]
      ? previousCaption : tracks.length ? 'file:0' : 'hls:0';
  }

  function syncDub(force = false) {
    const audio = dub;
    const video = media;
    if (!audio || !video || audio.readyState === 0) return;
    const now = performance.now();
    if (force || now - lastSynced > 500) {
      lastSynced = now;
      if (Math.abs(audio.currentTime - video.currentTime) > .18 || force) {
        if (Number.isFinite(video.currentTime)) {
          try { audio.currentTime = video.currentTime; } catch { /* No seek range yet. */ }
        }
      }
    }
    if (video.paused || video.seeking || video.readyState < 3) audio.pause();
    else if (audio.paused) void audio.play().catch(() => {});
  }

  function updateTimeline() {
    if (!media) return;
    current = media.currentTime;
    duration = Number.isFinite(media.duration) ? media.duration : 0;
    const ranges = media.buffered;
    buffered = 0;
    for (let index = 0; index < ranges.length; index += 1) {
      if (current >= ranges.start(index) && current <= ranges.end(index)) {
        buffered = ranges.end(index);
        break;
      }
    }
    syncDub();
  }

  function ready() {
    loading = false;
    updateTimeline();
    if (autoplay && current === 0 && !playing) void media?.play().catch(() => {});
    syncDub();
  }

  function toggle() {
    if (!media || !source) return;
    if (!media.paused) media.pause();
    else void media.play().catch(() => { if (media?.error) handleMediaError(); });
  }

  function seek(position: number) {
    if (!media) return;
    const end = duration || media.seekable.length && media.seekable.end(media.seekable.length - 1);
    if (!end) return;
    media.currentTime = Math.min(end, Math.max(0, position));
    updateTimeline();
    syncDub(true);
  }

  function ended() {
    playing = false;
    if (audioOnly && $prefs.shuffle) onEnded($prefs.repeat === 'all' ? 'shuffle_all' : 'shuffle');
    else if (audioOnly && $prefs.repeat === 'all') onEnded('all');
    else if ((audioOnly || $prefs.next) && hasNext) onEnded('next');
  }

  async function expand() {
    if (document.fullscreenElement === panel) { await document.exitFullscreen(); return; }
    if (expanded) { expanded = false; return; }
    try { await panel.requestFullscreen(); }
    catch { expanded = true; }
  }

  function fullscreenChanged() { expanded = document.fullscreenElement === panel; }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && expanded && !settings?.open && document.fullscreenElement !== panel) expanded = false;
  }

  function cycleRepeat() {
    prefs.update(value => ({ ...value, repeat: value.repeat === 'off' ? 'one' : value.repeat === 'one' ? 'all' : 'off' }));
  }
  $effect(() => {
    // Use local blob tracks so subtitles do not change how the media element fetches video.
    if (kind === 'audio') return;
    const available = source;
    const inputs = available ? vbookSubtitles(subtitles, available.url, available.headers) : [];
    const controller = new AbortController();
    const urls = new Set<string>();
    tracks = [];
    void Promise.allSettled(inputs.map(async input => {
      let text = input.text ?? '';
      if (input.url && (Object.keys(input.headers).length || input.url.startsWith('http:'))) {
        text = await vbookFetchSubtitle(input.url, input.headers);
      } else if (input.url) {
        const response = await fetch(input.url, { signal: controller.signal, credentials: 'omit' });
        if (!response.ok || !response.body) throw Error('Phụ đề không phản hồi.');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        text = '';
        let bytes = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > 4_000_000) {
            await reader.cancel();
            throw Error('Phụ đề quá lớn.');
          }
          text += decoder.decode(value, { stream: true });
        }
        text += decoder.decode();
      }
      const vtt = toWebVtt(text);
      if (vtt === null) throw Error('Phụ đề sai định dạng.');
      if (controller.signal.aborted) return null;
      const src = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
      urls.add(src);
      return { src, label: input.label, language: input.language };
    })).then(results => {
      if (controller.signal.aborted) return;
      tracks = results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
      if (results.some(result => result.status === 'rejected')) toast('warning', 'Không tải được một số phụ đề.');
    });
    return () => {
      controller.abort();
      urls.forEach(src => URL.revokeObjectURL(src));
    };
  });
</script>

<svelte:document onfullscreenchange={fullscreenChanged} />
<svelte:window onkeydown={keydown} />

{#snippet control(name: IconName, label: string, click: () => void, disabled = false, pressed?: boolean)}
  <button class="media-icon" type="button" aria-label={label} title={label}
    onclick={click} {disabled} aria-pressed={pressed}><StudioIcon {name} size={19} /></button>
{/snippet}

<section class="studio-player" class:audio-only={audioOnly} class:expanded bind:this={panel} aria-label={audioOnly ? 'Trình phát nhạc' : 'Trình phát video'}>
  <div class="media-stage" aria-busy={busy || loading && !!source}>
    {#if audioOnly}
      <div class="album-art">
        {#if cover}<img src={cover} alt="" referrerpolicy="no-referrer" />{:else}<StudioIcon name="music" size={48} />{/if}
      </div>
      <audio preload={$prefs.preload ? 'auto' : 'metadata'} bind:this={media} onerror={handleMediaError}
        onloadedmetadata={updateTimeline} oncanplay={ready} onprogress={updateTimeline} ontimeupdate={updateTimeline}
        onplay={() => { playing = true; }} onpause={() => { playing = false; }} onended={ended}></audio>
    {:else}
      <!-- svelte-ignore a11y_media_has_caption (Track choices are populated from the selected vBook source.) -->
      <video playsinline preload={$prefs.preload ? 'auto' : 'metadata'} bind:this={media} onerror={handleMediaError}
        onloadedmetadata={updateTimeline} oncanplay={ready} onprogress={updateTimeline} ontimeupdate={updateTimeline}
        onwaiting={() => { loading = true; dub?.pause(); }} onplaying={() => { loading = false; syncDub(); }} onseeked={() => syncDub(true)}
        onplay={() => { playing = true; syncDub(true); }} onpause={() => { playing = false; dub?.pause(); }} onended={ended}
        style:--caption-size={$prefs.captionSize} style:--caption-color={$prefs.captionColor} style:--caption-background={$prefs.captionBackground}>
        {#each tracks as track (track.src)}<track kind="subtitles" src={track.src} label={track.label} srclang={track.language} />{/each}
      </video>
      {#if external}
        <audio bind:this={dub} preload="auto" oncanplay={() => syncDub(true)} onerror={resetDub}></audio>
      {/if}
    {/if}
    {#if busy || loading && source && !error}
      <span class="reader-spinner media-wait" role="status" aria-label="Đang tải nguồn phát"></span>
    {:else if error}
      <div class="media-message" role="alert">
        <StudioIcon name="warning" size={25} />
        <span>{error}</span>
        {#if servers.length}<button class="button" type="button" onclick={() => settings.showModal()}>Chọn nguồn phát</button>{/if}
      </div>
    {:else if webview}
      <div class="media-message">
        <button class="button icon-label" type="button" onclick={onWebview}><StudioIcon name="external" size={18} /> Phát trong WebView</button>
      </div>
    {:else if !audioOnly && !playing && source}
      <button class="media-start" type="button" aria-label="Phát video" onclick={toggle}><StudioIcon name="play" size={32} /></button>
    {/if}
  </div>

  <div class="media-deck">
    <header class="media-heading">
      <div><h2 title={title}>{title}</h2>{#if album}<small title={album}>{album}</small>{/if}</div>
      <div class="media-actions">
        {#if hasPlaylist}{@render control('text', audioOnly ? 'Danh sách phát' : 'Danh sách tập', onPlaylist)}{/if}
        {@render control('settings', 'Cài đặt phát', () => settings.showModal())}
        {#if !audioOnly}{@render control(expanded ? 'shrink' : 'fullscreen', expanded ? 'Thu nhỏ' : 'Phóng to', () => void expand())}{/if}
      </div>
    </header>
    <div class="media-timeline">
      <span>{mediaTime(current)}</span>
      <input type="range" aria-label="Vị trí phát" min="0" max={duration || 1} value={current} step=".1"
        disabled={!duration} oninput={event => seek(Number(event.currentTarget.value))}
        style:--media-played={duration ? 100 * current / duration + '%' : '0%'}
        style:--media-buffered={duration ? 100 * buffered / duration + '%' : '0%'} />
      <span>{duration ? mediaTime(duration) : '—'}</span>
    </div>
    <div class="media-control-row">
      <div class="media-actions">
        {@render control('skipback', audioOnly ? 'Bài trước' : 'Tập trước', onPrevious, !hasPrevious || busy)}
        {@render control('rewind', 'Lùi 10 giây', () => seek(current - 10), !source)}
        <button class="media-icon play-toggle" type="button" aria-label={playing ? 'Tạm dừng' : 'Phát'} title={playing ? 'Tạm dừng' : 'Phát'}
          disabled={!source || busy} onclick={toggle}><StudioIcon name={playing ? 'pause' : 'play'} size={22} /></button>
        {@render control('forward', 'Tiến 10 giây', () => seek(current + 10), !source)}
        {@render control('skipnext', audioOnly ? 'Bài sau' : 'Tập sau', onNext, !hasNext || busy)}
      </div>
      <div class="media-actions">
        {#if audioOnly}
          {@render control('shuffle', 'Phát ngẫu nhiên', () => prefs.update(value => ({ ...value, shuffle: !value.shuffle })), false, $prefs.shuffle)}
          {@render control('repeat', 'Lặp lại · ' + ({ off: 'Tắt', one: 'Bài này', all: 'Cả danh sách' })[$prefs.repeat],
            cycleRepeat, false, $prefs.repeat !== 'off')}
        {:else if anyCaptions}
          {@render control('captions', subtitleLabel, toggleCaptions, false, caption !== 'off')}
        {/if}
        {@render control(muted ? 'mute' : 'volume', muted ? 'Bật tiếng' : 'Tắt tiếng', () => muted = !muted)}
        <input class="media-volume" type="range" min="0" max="1" step=".02" aria-label="Âm lượng"
          bind:value={$prefs.volume} oninput={() => muted = false} />
      </div>
    </div>
  </div>

  <dialog class="media-settings" aria-labelledby={id} bind:this={settings}>
    <header class="media-heading"><h2 {id}>Cài đặt phát</h2>
      {@render control('close', 'Đóng', () => settings.close())}
    </header>
    <div class="media-settings-grid">
      {#if servers.length}
        <label>Nguồn phát
          <select value={Math.max(0, servers.findIndex(track => track.data === selected?.data))} disabled={busy}
            onchange={event => { onServer(servers[Number(event.currentTarget.value)]); settings.close(); }}>
            {#each servers as track, index}<option value={index}>{track.title}{track.quality ? ' · ' + track.quality : ''}</option>{/each}
          </select>
        </label>
      {/if}
      <label>Tốc độ
        <select bind:value={$prefs.rate}>{#each PREF_SPEEDS as rate}<option value={rate}>{rate}×</option>{/each}</select>
      </label>
      <label>Âm lượng <input type="range" min="0" max="1" step=".02" aria-label="Âm lượng trong cài đặt" bind:value={$prefs.volume} oninput={() => muted = false} /></label>
      {#if anyCaptions}
        <label>Phụ đề
          <select bind:value={caption}>
            <option value="off">Tắt</option>
            {#each tracks as track, index}<option value={'file:' + index}>{track.label}</option>{/each}
            {#each hlsCaptions as name, index}<option value={'hls:' + index}>{name}</option>{/each}
          </select>
        </label>
        <label>Cỡ phụ đề
          <select bind:value={$prefs.captionSize}><option value=".95rem">Nhỏ</option><option value="1.15rem">Vừa</option><option value="1.45rem">Lớn</option><option value="1.8rem">Rất lớn</option></select>
        </label>
        <label>Màu phụ đề
          <select bind:value={$prefs.captionColor}><option value="#ffffff">Trắng</option><option value="#fce58a">Vàng nhạt</option></select>
        </label>
        <label>Nền phụ đề
          <select bind:value={$prefs.captionBackground}><option value="#000000b8">Mờ</option><option value="#000">Đen</option><option value="transparent">Trong suốt</option></select>
        </label>
      {/if}
      {#if !audioOnly && (hlsAudio.length || audios.length)}
        <label>Âm thanh
          <select bind:value={audioChoice}>
            <option value="original">Âm thanh gốc</option>
            {#each hlsAudio as name, index}<option value={'hls:' + index}>{name}</option>{/each}
            {#each audios as audio, index}<option value={'dub:' + index}>{audio.label}</option>{/each}
          </select>
        </label>
      {/if}
      <label class="media-checkbox"><input type="checkbox" bind:checked={$prefs.preload} /> Đệm thêm dữ liệu khi phát</label>
      {#if !audioOnly}<label class="media-checkbox"><input type="checkbox" bind:checked={$prefs.next} /> Tự phát tập tiếp theo</label>{/if}
      {#if audioOnly}
        <label>Lặp lại
          <select bind:value={$prefs.repeat}><option value="off">Tắt</option><option value="one">Bài đang phát</option><option value="all">Cả danh sách</option></select>
        </label>
      {/if}
    </div>
  </dialog>
</section>

<style>
  .studio-player { --player-bg: #111923; --player-ink: #f2f6ff; --player-muted: #aab9cc; --player-accent: #85bafa;
    width: min(100%, 1100px); margin-inline: auto; background: var(--player-bg); color: var(--player-ink);
    border-radius: var(--radius-md); overflow: hidden; }
  .studio-player.expanded, .studio-player:fullscreen {
    position: fixed; z-index: 42; inset: 0; border-radius: 0; width: 100%; height: 100%; display: flex; flex-direction: column;
  }
  .media-stage { position: relative; display: grid; place-items: center; min-height: 135px; background: #0b1018; }
  video { display: block; width: 100%; min-height: 155px; max-height: min(62dvh, 700px); aspect-ratio: 16 / 9; }
  video::cue { font-size: var(--caption-size); color: var(--caption-color); background: var(--caption-background); }
  .expanded .media-stage { flex: 1; min-height: 0; }
  .expanded video { max-height: 100%; height: 100%; min-height: 0; aspect-ratio: auto; }
  .audio-only .media-stage { min-height: 0; padding: clamp(14px, 4vw, 36px); }
  .album-art { aspect-ratio: 1; width: clamp(126px, 28vw, 235px); display: grid; place-items: center;
    color: var(--player-accent); background: #22364e; overflow: hidden; border-radius: var(--radius-md); }
  .album-art img { width: 100%; height: 100%; object-fit: cover; }
  .media-deck { padding: clamp(10px, 2vw, 24px); display: grid; gap: 8px; }
  .media-heading, .media-control-row, .media-actions, .media-timeline { display: flex; align-items: center; gap: 6px; }
  .media-heading, .media-control-row { justify-content: space-between; }
  .media-heading > div:first-child { min-width: 0; }
  .media-heading h2, .media-heading small { margin: 0; display: block; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
  .media-heading h2 { font-size: clamp(.96rem, 1.9vw, 1.15rem); }
  .media-heading small, .media-timeline { color: var(--player-muted); font-size: .79rem; }
  .media-actions { flex: none; }
  .media-timeline span { min-width: 2.65rem; font-variant-numeric: tabular-nums; }
  .media-timeline span:last-child { text-align: end; }
  .media-timeline input { flex: 1; min-width: 0; padding: 0; }
  .media-timeline input::-webkit-slider-runnable-track { border-radius: 6px; height: 7px; background:
    linear-gradient(90deg, var(--player-accent) var(--media-played), #51647a var(--media-played) var(--media-buffered), #2b3748 var(--media-buffered)); }
  .media-timeline input::-webkit-slider-thumb { margin-top: -4px; }
  .media-volume { width: clamp(46px, 8vw, 110px); }
  input[type='range'] { accent-color: var(--player-accent); }
  .media-icon, .media-start { display: inline-grid; place-items: center; flex-shrink: 0; width: 39px; height: 39px; padding: 0;
    border: 1px solid transparent; border-radius: 10px; background: transparent; color: inherit; cursor: pointer; }
  .media-icon:hover:not(:disabled), .media-icon[aria-pressed='true'] { background: #8cb6eb20; color: var(--player-accent); }
  .media-icon:disabled { opacity: .34; cursor: default; }
  .play-toggle, .media-start { background: var(--player-accent); color: #102034; }
  .play-toggle:hover:not(:disabled) { background: #b6d8ff; color: #102034; }
  .media-start { position: absolute; width: 60px; height: 60px; border-radius: 50%; }
  .media-message, .media-wait { position: absolute; inset: auto; }
  .media-message { width: min(95%, 34rem); display: grid; justify-items: center; gap: 11px; padding: 12px;
    text-align: center; overflow-wrap: anywhere; }
  .media-settings { width: min(500px, calc(100% - 24px)); color: var(--ink); }
  .media-settings .media-icon { color: var(--ink); }
  .media-settings-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 165px),1fr)); gap: 12px; margin-block-start: 14px; }
  .media-settings-grid label { display: grid; align-items: center; gap: 6px; font-size: .88rem; }
  .media-settings-grid .media-checkbox { display: flex; }
  .media-settings-grid input[type='range'] { width: 100%; }
  @media (max-width: 590px) {
    .media-control-row { flex-wrap: wrap; gap: 4px; }
    .media-actions { gap: 2px; }
    .media-icon { width: 36px; height: 39px; }
  }
</style>
