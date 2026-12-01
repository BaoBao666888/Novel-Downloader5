<script lang="ts">
  import BookCover from './BookCover.svelte';
  import type Hls from 'hls.js';
  import { closeCompatibleMedia, embeddedMp4Playback } from './media-compat';
  import { ensureMediaRuntime, mediaRuntimeProgress } from './media-runtime';
  import { onDestroy, tick, untrack } from 'svelte';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { audioPrefs, videoPrefs, type Prefs, type CaptionSize } from './video-preferences';
  import { activeDanmaku, loadDanmaku, type DanmakuLine, type DanmakuSource } from './vbook-danmaku';
  import { translate as localize, type I18nKey } from './i18n';
  import type { AppLocale } from './ui-prefs';
  import VideoNarration from './VideoNarration.svelte';
  import { collectHlsCaptionAudio, type HlsCaptionAudio } from './hls-caption-audio';
  import VideoSpeechCaptions from './VideoSpeechCaptions.svelte';
  import VideoTranscript from './VideoTranscript.svelte';
  import { languageCode } from './reader-translation';
  import { captionWindow, subtitleCueId, type SubtitleCue } from './video-subtitles';
  import ReaderTranslateButton from './ReaderTranslateButton.svelte';
  import StudioIcon, { type IconName } from './StudioIcon.svelte';
  import {
    desktopHlsLoader,
    extractLyricSources,
    inferMediaFormatBadge,
    isDash,
    isHls,
    mediaTime,
    needsMediaProxy,
    parseDashMpd,
    parseLrcLyrics,
    parseTimeSkips,
    toWebVtt,
    unsupportedVvc,
    unsupportedVvcMime,
    vbookSubtitles,
    type LyricLine,
    type Playable,
  } from './vbook-playback';
  import {
    vbookFetchMediaResource,
    vbookFetchSubtitle, getVideoCaptionEdits, saveVideoCaptionEdits, type RecognizedSubtitleTrack, type SubtitleBookContext, type VideoCaptionEdits,
    vbookRegisterMedia,
    vbookReleaseMedia,
    type VBookTrackEntry,
  } from './studio';
  import { toast } from './toasts';

  let {
    source, active = true, locale = 'vi', onAiSettings, onVoiceSettings,
    kind,
    title,
    album,
    cover,
    subtitles = [],
    bulletSources = [],
    mediaBase = '',
    audios = [],
    lyrics = [],
    timeSkips = [],
    servers = [],
    selected = null,
    busy = false,
    error = '',
    webview = false,
    autoplay = false,
    initialRatio = 0,
    hasPrevious = false,
    hasNext = false,
    hasPlaylist = false,
    onServer,
    onWebview,
    onPrevious,
    onNext,
    onPlaylist,
    onEnded,
    onProgress,
    onPlayingChange, onMediaReady, onPipChange, onMinimizeAudio,
    sourceExtension = '',
    sourceLanguage = '',
    sourceBook = '',
    subtitleBook,
    shortMode = false,
    repeatShort = false,
    onDoubleTap,
    onError,
  }: {
    active?: boolean;
    locale?: AppLocale;
    onAiSettings?: () => void;
    onVoiceSettings?: () => void;
    source: Playable | null;
    kind: string;
    title: string;
    album?: string;
    cover?: string;
    subtitles?: unknown[];
    bulletSources?: DanmakuSource[];
    mediaBase?: string;
    audios?: { src: Playable; label: string }[];
    lyrics?: unknown[];
    timeSkips?: unknown[];
    servers: VBookTrackEntry[];
    selected: VBookTrackEntry | null;
    busy: boolean;
    error: string;
    webview: boolean;
    autoplay: boolean;
    initialRatio?: number;
    hasPrevious: boolean;
    hasNext: boolean;
    hasPlaylist: boolean;
    onServer: (track: VBookTrackEntry) => void;
    onWebview: () => void;
    onPrevious: () => void;
    onNext: () => void;
    onPlaylist: () => void;
    onEnded: (mode: 'next' | 'all' | 'shuffle' | 'shuffle_all') => void;
    onProgress?: (permille: number) => void;
    onMediaReady?: () => void;
    onPlayingChange?: (playing: boolean) => void;
    onPipChange?: (pip: boolean) => void;
    onMinimizeAudio?: () => void;
    sourceExtension?: string;
    sourceLanguage?: string;
    sourceBook?: string;
    subtitleBook?: SubtitleBookContext;
    shortMode?: boolean;
    repeatShort?: boolean;
    onDoubleTap?: () => void;
    onError: (message: string) => void;
  } = $props();

  const t = (key: I18nKey) => localize(locale, key);
  const PREF_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const id = $props.id();
  const audioOnly = $derived(kind === 'audio');
  const prefs = $derived(audioOnly ? audioPrefs : videoPrefs);
  let media = $state<HTMLMediaElement>();
  let dub = $state<HTMLAudioElement>();
  let expanded = $state(false);
  let pipOpen = $state(false);
  let nativeFullscreen = false;
  let changingFullscreen = false;
  let destroyed = false;
  let mainHls = $state<Hls>();
  let mainCaptionAudio = $state.raw<HlsCaptionAudio>();
  let dubCaptionAudio = $state.raw<HlsCaptionAudio>();
  let hlsCaptionTrack = $state(-1);
  let hlsLevels = $state<{ index: number; label: string }[]>([]);
  let selectedHlsLevel = $state(-1);
  let hlsAudio = $state<string[]>([]);
  let hlsCaptions = $state<string[]>([]);
  type CaptionTrack = { src: string; label: string; language: string };
  let sourceTracks = $state<CaptionTrack[]>([]);
  let importedCaption = $state<{ scope: string; track: CaptionTrack }>();
  let captionInput = $state<HTMLInputElement>();
  let importRequest = 0;
  const captionScope = $derived(subtitleBook?.chapter_url || source?.url || '');
  const tracks = $derived(importedCaption?.scope === captionScope && importedCaption
    ? [importedCaption.track, ...sourceTracks] : sourceTracks);
  let parsedLyrics = $state<LyricLine[]>([]);
  let audioMobileTab = $state<'disc' | 'lyrics'>('disc');
  let dashQualities = $state<{ label: string; url: string; mime: string }[]>([]);
  let dashAudio = $state<Playable | null>(null);
  let dashManifestUrl = $state('');
  const dashAudioFallback = $derived(source?.url === dashManifestUrl ? dashAudio : null);
  let activeDashUrl = $state<string | null>(null);

  let panel = $state<HTMLElement>();
  let settings = $state<HTMLDialogElement>();
  const settingGroups = [
    { id: 'play', label: 'media.settings_play', icon: 'play' },
    { id: 'captions', label: 'media.settings_captions', icon: 'captions' },
    { id: 'narration', label: 'media.settings_narration', icon: 'headphones' },
    { id: 'comments', label: 'media.settings_comments', icon: 'chat' },
  ] as const;
  let settingsGroup = $state<typeof settingGroups[number]['id']>('play');
  const availableSettings = $derived(settingGroups.filter(group =>
    group.id === 'play' || (!audioOnly && (group.id !== 'comments' || bulletSources.length))));
  const activeSettings = $derived(availableSettings.some(group => group.id === settingsGroup) ? settingsGroup : 'play');

  let lyricsBox = $state<HTMLElement>();
  let loading = $state(false);
  let preparingCompat = $state(false);
  let convertedMedia = $state<string>();
  let playing = $state(false);
  let current = $state(0);
  let duration = $state(0);
  let buffered = $state(0);
  let muted = $state(false);
  let audioChoice = $state('original');
  let dubAudible = $state(false);
  let explicitAudio = false;
  let failedDub = false;
  let observedAudio = false;
  let autoStartPending = false;
  let caption = $state('');
  let captionsShown = $state(true);
  let controlsVisible = $state(true);
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let lastDubSeek = 0;
  let captionLines = $state.raw<SubtitleCue[]>([]);
  let timedCaptions = $state.raw<SubtitleCue[]>([]);
  let recognizedTrack = $state.raw<RecognizedSubtitleTrack>();
  const transcriptTrack = $derived(caption === 'asr' && subtitleBook && recognizedTrack
    ? { book: subtitleBook, track: recognizedTrack } : undefined);
  let recognized = $state.raw<SubtitleCue[]>([]);
  let speechCaptionsEnabled = $state(false);
  const speechLines = $derived(caption === 'asr' ? captionWindow(recognized, current, 0) : []);
  const visibleCaptions = $derived(!captionsShown ? [] : caption === 'asr' ? speechLines : captionLines);
  const captionTimeWindow = $derived(Math.floor(current / 18) * 18);
  const timedCorpus = $derived(caption === 'asr' ? recognized : timedCaptions);
  // New OCR timestamps for identical words must not cancel the ongoing translation.
  const corpusIdentity = $derived(JSON.stringify([...new Set(captionWindow(timedCorpus,
    Math.max(0, captionTimeWindow - 2), 48).slice(0, 90).map(cue => cue.text))]));
  const subtitleCorpus = $derived(JSON.parse(corpusIdentity) as string[]);
  let subtitleTranslations = $state.raw(new Map<string, string>());
  let narrationActive = $state(false);
  let volumeFrame = 0;
  let duckGain = 1;
  let translatingSubtitles = $state(false);
  let subtitleProgress = $state({ count: 0, total: 0 });
  let subtitleTrackSettings = '';

  let bulletSource = $state(0);
  const bulletsOn = $derived($prefs.bullets);
  let bulletsLoaded = $state.raw<DanmakuLine[]>([]);
  let danmakuTranslations = $state.raw(new Map<string, string>());
  let bulletMessage = $state('');
  let progressed = $state(false);
  let bulletClock = $state(0);
  const activeBullets = $derived(bulletsOn ? activeDanmaku(bulletsLoaded, bulletClock) : []);
  const bulletLanguage = $derived(bulletSources[bulletSource]?.language || '');
  const captionLanguage = $derived(caption === 'asr' ? recognizedTrack?.language || '' : caption.startsWith('file:') ? tracks[Number(caption.slice(5))]?.language || '' : '');
  const chineseCaptions = $derived(languageCode(captionLanguage) === 'zh' || languageCode(sourceLanguage) === 'zh'
    || subtitleCorpus.some(text => /\p{Script=Han}/u.test(text) && !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)));
  const newEdits = (): VideoCaptionEdits => ({ overrides: {}, replacements: {} });
  let captionEdits = $state.raw<VideoCaptionEdits>(newEdits());
  const subtitleSelection = $derived($videoPrefs.subtitleTranslation ?? captionEdits.translation);
  let captionEditGeneration = $state<number>();
  let transcript: ReturnType<typeof VideoTranscript>;
  const captionAppearance = $derived({
    size: captionEdits.size ?? $prefs.captionSize, color: captionEdits.color === 'white' || captionEdits.color === 'gold' ? captionEdits.color : $prefs.captionColor,
    background: captionEdits.background ?? $prefs.captionBg,
  });

  $effect(() => {
    const book = subtitleBook;
    if (!book) return;
    let live = true;
    captionEditGeneration = undefined;
    captionEdits = newEdits();
    void getVideoCaptionEdits(book).then(([edits, generation]) => {
      if (live) { captionEdits = edits; captionEditGeneration = generation; }
    }).catch(() => {});
    return () => { live = false; };
  });

  function displayCue(cue: SubtitleCue) {
    const id = subtitleCueId(cue);
    if (Object.hasOwn(captionEdits.overrides, id)) return captionEdits.overrides[id];
    let text = subtitleTranslations.get(cue.text) ?? cue.text;
    for (const [from, to] of Object.entries(captionEdits.replacements)) text = text.replaceAll(from, to);
    return text;
  }

  async function storeCaptionEdits(value: VideoCaptionEdits) {
    const book = subtitleBook;
    if (!book || captionEditGeneration === undefined) throw Error('Không lưu được thay đổi cho video này.');
    await saveVideoCaptionEdits(book, value, captionEditGeneration);
    if (subtitleBook?.chapter_url === book.chapter_url && subtitleBook?.extension === book.extension) captionEdits = value;
  }

  function captionStyle(value: Partial<VideoCaptionEdits>) {
    if (subtitleBook && captionEditGeneration !== undefined) {
      void storeCaptionEdits({ ...captionEdits, ...value }).catch(cause => toast('error', String(cause)));
    } else {
      prefs.update(current => ({ ...current, captionSize: value.size ?? current.captionSize,
        captionColor: value.color ?? current.captionColor, captionBg: value.background ?? current.captionBg }));
    }
  }

  function openTranscript() {
    transcript.open();
  }
  const bulletWindow = $derived(Math.floor(current / 45) * 45);
  const bulletCorpus = $derived([...new Set(bulletsLoaded.filter(line => line.time >= bulletWindow - 7 &&
    line.time < bulletWindow + 52).map(line => line.text))].slice(0, 180));
  let seenCues = new WeakSet<TextTrackCue>();
  let cueText = new WeakMap<TextTrackCue, string>();
  let restoredPosition = false;
  let lastProgressReport = 0;

  const parsedSkips = $derived(parseTimeSkips(timeSkips));
  let skippedIndices = $state<number[]>([]);
  const activeSkip = $derived.by(() => {
    const pos = parsedSkips.findIndex(seg => current >= seg.start && current < seg.end - 0.5);
    return pos >= 0 ? { index: pos, ...parsedSkips[pos] } : null;
  });

  const effectiveSource = $derived.by(() => {
    if (!source) return null;
    if (source.url === dashManifestUrl && activeDashUrl) {
      const match = dashQualities.find(q => q.url === activeDashUrl);
      if (match) return { ...source, url: match.url, mimeType: match.mime, type: 'mp4' };
    }
    return source;
  });

  const external = $derived.by(() => {
    if (dashAudioFallback && audioChoice === 'original') return dashAudioFallback;
    if (audioChoice.startsWith('dub:')) return audios[Number(audioChoice.slice(4))]?.src;
    return undefined;
  });

  const dubSource = $derived(external ?? (!audioOnly && audioChoice === 'original' ? audios[0]?.src : undefined));

  const formatBadge = $derived.by(() => {
    if (!effectiveSource) return '';
    const base = inferMediaFormatBadge(effectiveSource.url, effectiveSource.mimeType, effectiveSource.type, !!effectiveSource.playlist);
    const qual = selected?.quality?.trim() || (selectedHlsLevel >= 0 ? hlsLevels.find(l => l.index === selectedHlsLevel)?.label : '') || '';
    return qual ? `${base} · ${qual}` : base;
  });

  const originalCaptions = $derived(!!(tracks.length || hlsCaptions.length));
  const anyCaptions = $derived(originalCaptions || speechCaptionsEnabled);
  const subtitleLabel = $derived(captionsShown ? 'Tắt phụ đề' : 'Bật phụ đề');

  const activeLyricIndex = $derived.by(() => {
    let active = -1;
    for (let i = 0; i < parsedLyrics.length; i += 1) {
      const t = parsedLyrics[i].time;
      if (t !== null && t <= current + 0.15) active = i;
      else if (t !== null && t > current + 0.15) break;
    }
    return active;
  });

  function showControlsTemporarily() {
    controlsVisible = true;
    clearTimeout(hideTimer);
    if (!audioOnly && playing) {
      hideTimer = setTimeout(() => {
        controlsVisible = false;
      }, 2800);
    }
  }

  function handleMediaError(reason?: string) {
    if (!source) return;
    loading = false;
    playing = false;
    onError(reason || 'Không phát được luồng này. Hãy thử chọn nguồn phát khác.');
  }

  function attach(
    element: HTMLMediaElement,
    input: Playable,
    failure: (reason?: string) => void,
    hlsReady?: (hls: Hls, events: typeof Hls.Events) => void,
  ) {
    let live = true;
    let player: Hls | undefined;
    let mediaKey = '';
    const hls = !!input.playlist || isHls(input.url, input.mimeType, input.type);
    const dash = !hls && isDash(input.url, input.mimeType, input.type);
    const proxy = needsMediaProxy(input.url, input.headers);

    if (dash) {
      void (async () => {
        try {
          const text = proxy
            ? await vbookFetchSubtitle(input.url, input.headers)
            : new TextDecoder().decode(await vbookFetchMediaResource(input.url, input.url, input.headers));
          if (!live) return;
          const parsed = parseDashMpd(text, input.url);
          if (!parsed) {
            failure();
            return;
          }
          if (element === media) {
            dashManifestUrl = input.url;
            dashQualities = parsed.qualities;
            dashAudio = parsed.audioUrl
              ? { url: parsed.audioUrl, mimeType: parsed.audioMime || 'audio/mp4', headers: input.headers, type: 'mp4' }
              : null;
            activeDashUrl = parsed.videoUrl;
          } else {
            const audioUrl = parsed.audioUrl || (parsed.videoMime.startsWith('audio/') ? parsed.videoUrl : '');
            if (!audioUrl) { failure(); return; }
            const endpoint = await vbookRegisterMedia(audioUrl, parsed.audioMime || parsed.videoMime, input.headers);
            if (!live) { void vbookReleaseMedia(endpoint[1]).catch(() => {}); return; }
            mediaKey = endpoint[1];
            element.src = endpoint[0];
          }
        } catch {
          if (live) failure();
        }
      })();
      return () => {
        live = false;
        element.pause();
        element.removeAttribute('src');
        element.load();
        if (mediaKey) void vbookReleaseMedia(mediaKey).catch(() => {});
      };
    }

    const candidate = hls ? embeddedMp4Playback(input) : undefined;
    const signal = new AbortController();
    let conversionKey = '';
    let converting = false;
    function convert() {
      if (!candidate || converting || !live) return false;
      converting = true;
      if (element === media) preparingCompat = true;
      player?.destroy();
      player = undefined;
      if (element === media) mainCaptionAudio = undefined;
      void ensureMediaRuntime(signal.signal).then(runtime => {
        signal.signal.throwIfAborted();
        if (!runtime) throw Error(t('runtime.ffmpeg_missing'));
        return candidate.prepare(signal.signal, key => { conversionKey = key; });
      }).then(url => {
        if (live) {
          if (element === media) convertedMedia = conversionKey;
          element.src = url;
        }
      }).catch(error => { if (live) failure(error instanceof Error ? error.message : String(error)); })
        .finally(() => { if (live && element === media) preparingCompat = false; });
      return true;
    }

    if (candidate?.vvc) {
      convert();
    } else if (!hls && unsupportedVvcMime(input.mimeType)) {
      failure(unsupportedVvc);
    } else if (hls && (proxy || input.playlist || !element.canPlayType('application/vnd.apple.mpegurl'))) {
      void import('hls.js')
        .then(({ default: Hls }) => {
          if (!live) return;
          if (!Hls.isSupported()) {
            if (!convert()) failure();
            return;
          }
          player = new Hls({
            enableWorker: false,
            maxBufferLength: untrack(() => $prefs.preload) ? 35 : 10,
            maxMaxBufferLength: 40,
            backBufferLength: 30,
            loader: desktopHlsLoader(input),
          });
          player.on(Hls.Events.ERROR, (_event, details) => {
            if (!live) return;
            if (details.response?.text?.includes(unsupportedVvc)) {
              player?.stopLoad();
              failure(unsupportedVvc);
            } else if (details.fatal && !convert()) failure();
          });
          hlsReady?.(player, Hls.Events);
          player.attachMedia(element);
          player.loadSource(input.url);
        })
        .catch(() => {
          if (live) failure();
        });
    } else if (proxy) {
      void vbookRegisterMedia(input.url, input.mimeType, input.headers)
        .then(([endpoint, key]) => {
          if (!live) {
            void vbookReleaseMedia(key).catch(() => {});
            return;
          }
          mediaKey = key;
          element.src = endpoint;
        })
        .catch(() => {
          if (live) failure();
        });
    } else {
      element.src = input.url;
    }

    return () => {
      live = false;
      signal.abort();
      if (element === media) {
        preparingCompat = false;
        convertedMedia = undefined;
      }
      if (conversionKey) void closeCompatibleMedia(conversionKey);
      player?.destroy();
      element.pause();
      element.removeAttribute('src');
      element.load();
      if (mediaKey) void vbookReleaseMedia(mediaKey).catch(() => {});
    };
  }

  $effect(() => {
    const element = media;
    const input = effectiveSource;
    if (!element || !input) return;
    loading = true;
    current = 0;
    duration = 0;
    buffered = 0;
    playing = false;
    restoredPosition = false;
    skippedIndices = [];
    audioChoice = 'original';
    explicitAudio = false;
    failedDub = false;
    observedAudio = false;
    autoStartPending = untrack(() => $prefs.autoplay || autoplay);
    hlsCaptions = [];
    hlsAudio = [];
    hlsLevels = [];
    selectedHlsLevel = -1;
    const dispose = attach(element, input, handleMediaError, (hls, events) => {
      mainHls = hls;
      mainCaptionAudio = collectHlsCaptionAudio(hls, events);
      hlsCaptionTrack = hls.audioTrack;
      hls.on(events.AUDIO_TRACK_SWITCHED, (_, track) => { hlsCaptionTrack = track.id; });
      const readTracks = () => {
        hlsAudio = hls.audioTracks.map(track => track.name);
        hlsCaptions = hls.subtitleTracks.map(track => track.name);
        hlsLevels = hls.levels.map((lvl, index) => ({
          index,
          label: lvl.height ? `${lvl.height}p` : lvl.bitrate ? `${Math.round(lvl.bitrate / 1000)}k` : `Luồng ${index + 1}`,
        }));
      };
      hls.on(events.AUDIO_TRACKS_UPDATED, readTracks);
      hls.on(events.SUBTITLE_TRACKS_UPDATED, readTracks);
      hls.on(events.MANIFEST_PARSED, readTracks);
    });
    return () => {
      mainHls = undefined;
      mainCaptionAudio = undefined;
      hlsCaptionTrack = -1;
      dispose?.();
    };
  });

  function resetDub() {
    if (audioChoice === 'original' && dashAudioFallback) dashAudio = null;
    audioChoice = 'original';
    dubAudible = false;
    failedDub = true;
    toast('warning', 'Không phát được bản âm thanh phụ.');
  }

  $effect(() => {
    const element = dub;
    const input = dubSource;
    dubAudible = false;
    lastDubSeek = 0;
    if (!element || !input) return;
    const dispose = attach(element, input, () => { if (external) resetDub(); },
      (hls, events) => { dubCaptionAudio = collectHlsCaptionAudio(hls, events); });
    return () => { dispose(); dubCaptionAudio = undefined; };
  });

  $effect(() => {
    const element = media;
    const audio = dub;
    const needsDub = !!external && dubAudible;
    const rate = $prefs.rate;
    const loop = repeatShort || audioOnly && $prefs.repeat === 'one';
    const isMuted = muted;
    if (element) {
      element.playbackRate = rate;
      element.muted = needsDub || isMuted;
      element.loop = loop;
    }
    if (audio) {
      audio.playbackRate = rate;
      audio.muted = isMuted;
    }
  });

  $effect(() => {
    const element = media;
    const audio = dub;
    const volume = $prefs.volume;
    const gain = narrationActive && $prefs.narrationVolume > 0 ? $prefs.narrationVideoGain : 1;
    const from = duckGain;
    const start = performance.now();
    const duration = gain < from ? 130 : 560;
    function step(now: number) {
      const progress = Math.min(1, (now - start) / duration);
      duckGain = from + (gain - from) * (progress * progress * (3 - 2 * progress));
      if (element) element.volume = volume * duckGain;
      if (audio) audio.volume = volume * duckGain;
      if (progress < 1) volumeFrame = requestAnimationFrame(step);
    }
    step(start);
    return () => cancelAnimationFrame(volumeFrame);
  });

  $effect(() => {
    const player = mainHls;
    if (player) {
      player.config.maxBufferLength = $prefs.preload ? 35 : 10;
      player.currentLevel = selectedHlsLevel;
    }
  });

  $effect(() => {
    const player = mainHls;
    const track = audioChoice;
    if (player && track.startsWith('hls:')) player.audioTrack = Number(track.slice(4));
    else if (player && track === 'original' && hlsAudio.length) {
      const preferred = player.audioTracks.findIndex(item => item.default);
      const index = Math.max(0, preferred);
      if (player.audioTrack !== index) player.audioTrack = index;
    }
  });

  $effect(() => {
    void source;
    void mediaBase;
    progressed = false;
  });

  $effect(() => {
    const currentSource = source;
    const feed = bulletSources[bulletSource] ?? bulletSources[0];
    const enabled = bulletsOn && progressed;
    const base = /^https?:/i.test(mediaBase) ? mediaBase : currentSource?.url ?? '';
    bulletsLoaded = [];
    danmakuTranslations = new Map();
    bulletMessage = '';
    if (!currentSource || !feed || !enabled || !base) return;
    let live = true;
    void loadDanmaku(feed, base, currentSource.headers).then(lines => {
      if (!live) return;
      bulletsLoaded = lines;
      if (!lines.length) bulletMessage = 'Nguồn chưa có bình luận.';
    }).catch(() => { if (live) bulletMessage = 'Không tải được bình luận.'; });
    return () => { live = false; };
  });

  $effect(() => {
    const video = media;
    const animate = playing && bulletsOn && bulletsLoaded.length;
    if (!video || !animate) return;
    let frame: number;
    const update = () => {
      bulletClock = video.currentTime;
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  });

  function subtitleValue(cue: TextTrackCue) {
    const known = cueText.get(cue);
    if (known !== undefined) return known;
    const text = cue instanceof VTTCue ? (cue.getCueAsHTML().textContent ?? '').trim() : '';
    cueText.set(cue, text);
    return text;
  }

  function showSubtitles(includeCorpus = false) {
    const element = media;
    if (!element || !caption || caption === 'asr') return;
    const choice = caption.startsWith('file:')
      ? element.querySelectorAll('track')[Number(caption.slice(5))]?.track
      : [...element.textTracks].find(track => (track.kind === 'subtitles' || track.kind === 'captions') && track.mode === 'hidden');
    const lines = Array.from(choice?.activeCues ?? [], cue => ({
      text: subtitleValue(cue), start: cue.startTime, end: cue.endTime,
    })).filter(cue => cue.text);
    if (lines.length !== captionLines.length || lines.some((cue, index) => subtitleCueId(cue) !== subtitleCueId(captionLines[index]))) {
      captionLines = lines;
    }
    const added: SubtitleCue[] = [];
    for (const cue of Array.from(includeCorpus ? choice?.cues ?? [] : choice?.activeCues ?? [])) {
      if (seenCues.has(cue)) continue;
      seenCues.add(cue);
      const text = subtitleValue(cue);
      if (text) {
        added.push({ text, start: cue.startTime, end: cue.endTime });
      }
    }
    if (added.length) timedCaptions = [...timedCaptions, ...added].sort((a, b) => a.start - b.start || a.end - b.end);
  }

  $effect(() => {
    const selectedCaption = caption;
    const element = media;
    const player = mainHls;
    void tracks;
    const listened = new Set<TextTrack>();
    const changed = () => showSubtitles(true);
    const subscribe = () => {
      for (const track of Array.from(element?.textTracks ?? [])) {
        if (!listened.has(track)) {
          track.addEventListener('cuechange', changed);
          listened.add(track);
        }
      }
    };
    captionLines = [];
    subtitleTranslations = new Map();
    subtitleTrackSettings = '';
    timedCaptions = [];
    translatingSubtitles = false;
    seenCues = new WeakSet();
    cueText = new WeakMap();
    let live = true;
    void tick().then(() => {
      if (!element || !live) return;
      if (player) {
        player.subtitleDisplay = false;
        player.subtitleTrack = selectedCaption.startsWith('hls:') ? Number(selectedCaption.slice(4)) : -1;
      }
      [...element.querySelectorAll('track')].forEach((tag, index) => {
        tag.track.mode = selectedCaption === 'file:' + index ? 'hidden' : 'disabled';
      });
      element.textTracks.addEventListener('addtrack', subscribe);
      subscribe();
      changed();
    });
    return () => {
      live = false;
      element?.textTracks.removeEventListener('addtrack', subscribe);
      for (const track of listened) track.removeEventListener('cuechange', changed);
    };
  });

  $effect(() => {
    void captionScope;
    untrack(() => speechCaptions(false));
  });

  $effect(() => { onPlayingChange?.(playing && !loading && !busy); });

  $effect(() => {
    const idx = activeLyricIndex;
    if (!audioOnly || idx < 0 || !lyricsBox) return;
    const activeEl = lyricsBox.querySelector(`[data-lyric-idx="${idx}"]`);
    activeEl?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });

  $effect(() => {
    const valid = caption === 'asr' && speechCaptionsEnabled
      || caption.startsWith('file:') && tracks[Number(caption.slice(5))]
      || caption.startsWith('hls:') && hlsCaptions[Number(caption.slice(4))];
    if (!valid) caption = tracks.length ? 'file:0' : hlsCaptions.length ? 'hls:0' : speechCaptionsEnabled ? 'asr' : '';
  });

  function toggleCaptions() {
    captionsShown = !captionsShown;
  }

  $effect(() => { if (external) untrack(() => syncDub(true)); else dub?.pause(); });

  function syncDub(force = false) {
    const audio = dub;
    const video = media;
    if (!external || !audio || !video || audio.readyState < 1) return;
    if (video.paused || video.seeking || video.readyState < 2) {
      audio.pause();
      return;
    }
    if (audio.seeking) return;
    const desired = video.currentTime;
    const drift = desired - audio.currentTime;
    const now = performance.now();
    if (Math.abs(drift) > (force ? .18 : .52) && (force || now - lastDubSeek > 2400)) {
      for (let i = 0; i < audio.seekable.length; i += 1) {
        if (desired < audio.seekable.start(i) || desired >= audio.seekable.end(i)) continue;
        lastDubSeek = now;
        audio.currentTime = desired;
        return;
      }
    }
    if (audio.playbackRate !== video.playbackRate) audio.playbackRate = video.playbackRate;
    if (audio.paused && audio.readyState >= 2) void audio.play().catch(() => {});
  }

  function detectMissingAudio() {
    const video = media as (HTMLVideoElement & {
      audioTracks?: { length: number };
      webkitAudioDecodedByteCount?: number;
    }) | undefined;
    if (!video || audioOnly || explicitAudio || failedDub || observedAudio || muted || video.paused
      || audioChoice !== 'original' || dashAudioFallback || !audios.length || hlsAudio.length) return;
    const evidence = video.webkitAudioDecodedByteCount;
    if ((video.audioTracks?.length ?? 0) > 0 || (typeof evidence === 'number' && evidence > 0)) {
      observedAudio = true;
      return;
    }
    if (video.readyState < 2) return;
    let played = 0;
    for (let i = 0; i < video.played.length; i += 1) played += video.played.end(i) - video.played.start(i);
    if (video.audioTracks?.length === 0 || played >= .28 && evidence === 0) audioChoice = 'dub:0';
  }

  function updateTimeline() {
    if (media) bulletClock = media.currentTime;
    if (!media) return;
    showSubtitles();
    detectMissingAudio();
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
    if ($prefs.autoSkip && activeSkip && !skippedIndices.includes(activeSkip.index)) {
      skippedIndices = [...skippedIndices, activeSkip.index];
      seek(activeSkip.end);
      toast('info', `Đã bỏ qua: ${activeSkip.label}`);
      return;
    }
    if (onProgress && progressed && restoredPosition && duration > 0 && performance.now() - lastProgressReport > 2500) {
      lastProgressReport = performance.now();
      onProgress(media.ended ? 1000 : Math.min(999, Math.round(Math.max(0,current / duration) * 1000)));
    }
    syncDub();
  }

  function ready() {
    if (error && source && !media?.error) onError('');
    loading = false;
    updateTimeline();
    if (!restoredPosition && duration > 0 && (audioOnly ? initialRatio > 10 && initialRatio < 980 && duration > 15 : $videoPrefs.resumeVideo && initialRatio > 0 && initialRatio < 1000)) {
      restoredPosition = true;
      media!.currentTime = (duration * initialRatio) / 1000;
      current = media!.currentTime;
    } else if (duration > 0) {
      restoredPosition = true;
    }
    if (autoStartPending && !playing && media?.paused) {
      autoStartPending = false;
      void media.play().catch(() => {});
    }
    syncDub();
  }

  function toggle() {
    if (!media || !source) return;
    autoStartPending = false;
    if (!media.paused) media.pause();
    else {
      void media.play().catch(() => {
        if (media?.error) handleMediaError();
      });
      if (external && dub && dub.readyState >= 2) {
        if (Math.abs(dub.currentTime - media.currentTime) > .12 && dub.seekable.length) dub.currentTime = media.currentTime;
        void dub.play().catch(() => {});
      }
    }
    showControlsTemporarily();
  }

  export function togglePlayback() { toggle(); }
  export function pausePlayback() { media?.pause(); }
  export function restartPlayback() { if (media) { seek(0); void media.play().catch(() => {}); } }
  export function reopenVideo() {
    if (!media || audioOnly || !media.paused) return;
    if (media.ended || !$videoPrefs.resumeVideo) seek(0);
    if ($videoPrefs.autoplay) void media.play().catch(() => {});
  }
  export function isPlaying() { return Boolean(media && !media.paused); }
  export function mediaRatio() { return duration > 0 ? Math.round(current * 1000 / duration) : 0; }

  function seek(position: number) {
    if (!media) return;
    const end = duration || (media.seekable.length ? media.seekable.end(media.seekable.length - 1) : 0);
    if (!end) return;
    media.currentTime = Math.min(end, Math.max(0, position));
    updateTimeline();
    syncDub(true);
  }

  function ended() {
    if (!audioOnly && progressed) onProgress?.(1000);
    playing = false;
    controlsVisible = true;
    if (audioOnly && $prefs.shuffle) onEnded($prefs.repeat === 'all' ? 'shuffle_all' : 'shuffle');
    else if (audioOnly && $prefs.repeat === 'all') onEnded('all');
    else if ((audioOnly || $prefs.next) && hasNext) onEnded('next');
  }

  async function expand() {
    if (changingFullscreen || !panel) return;
    changingFullscreen = true;
    const target = panel;
    try {
      if (nativeFullscreen) {
        await getCurrentWindow().setFullscreen(false);
        nativeFullscreen = false;
        expanded = false;
      } else if (document.fullscreenElement === target) {
        await document.exitFullscreen();
      } else if (expanded) {
        expanded = false;
      } else {
        try {
          await getCurrentWindow().setFullscreen(true);
          if (destroyed) {
            await getCurrentWindow().setFullscreen(false);
            return;
          }
          nativeFullscreen = true;
          expanded = true;
        } catch {
          try {
            await target.requestFullscreen();
          } catch {
            if (!destroyed) expanded = true;
          }
        }
      }
      showControlsTemporarily();
    } catch (cause) {
      toast('error', 'Không đổi được chế độ toàn màn hình: ' + String(cause));
    } finally {
      changingFullscreen = false;
    }
  }

  function speechCaptions(value: boolean) {
    speechCaptionsEnabled = value;
    if (value) caption = 'asr';
    else if (caption === 'asr') caption = '';
  }

  function removeImportedCaption() {
    if (!importedCaption) return;
    URL.revokeObjectURL(importedCaption.track.src);
    importedCaption = undefined;
    caption = '';
  }

  $effect(() => {
    void captionScope;
    if (importedCaption && captionScope !== importedCaption.scope) {
      untrack(removeImportedCaption);
    }
  });

  async function attachCaption(file?: File) {
    if (!file) return;
    const request = ++importRequest;
    const scope = captionScope;
    try {
      if (file.size > 4 * 1024 * 1024) throw Error(t('media.invalid_caption'));
      const vtt = toWebVtt(await file.text());
      if (!vtt) throw Error(t('media.invalid_caption'));
      if (destroyed || request !== importRequest || captionScope !== scope) return;
      removeImportedCaption();
      importedCaption = { scope, track: { label: file.name, language: '', src: URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' })) } };
      caption = 'file:0';
    } catch (cause) { toast('error', String(cause)); }
  }

  async function openVideoSettings(action?: () => void) {
    settings?.close();
    media?.pause();
    if (expanded) await expand();
    action?.();
  }

  function openVoiceSettings() {
    void openVideoSettings(onVoiceSettings ?? onAiSettings);
  }

  onDestroy(() => {
    if (importedCaption) URL.revokeObjectURL(importedCaption.track.src);
    destroyed = true;
    clearTimeout(hideTimer);
    if (nativeFullscreen && !changingFullscreen) {
      void getCurrentWindow().setFullscreen(false).catch(() => {});
    }
  });

  $effect(() => {
    const video = media;
    if (!(video instanceof HTMLVideoElement)) return;
    const enter = () => { pipOpen = true; onPipChange?.(true); };
    const leave = () => { pipOpen = false; onPipChange?.(false); };
    video.addEventListener('enterpictureinpicture', enter);
    video.addEventListener('leavepictureinpicture', leave);
    return () => {
      video.removeEventListener('enterpictureinpicture', enter);
      video.removeEventListener('leavepictureinpicture', leave);
    };
  });

  async function togglePip() {
    if (!(media instanceof HTMLVideoElement) || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement === media) await document.exitPictureInPicture();
      else {
        await media.requestPictureInPicture();
        if (nativeFullscreen || document.fullscreenElement === panel) await expand();
      }
    } catch (cause) {
      toast('warning', 'Trình duyệt không bật được Hình trong hình: ' + String(cause));
    }
  }

  function fullscreenChanged() {
    if (!nativeFullscreen) expanded = document.fullscreenElement === panel;
  }

  function keydown(event: KeyboardEvent) {
    if (!active || event.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (shortMode && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(event.key)) return;
    if (event.key === 'Escape' && expanded && document.fullscreenElement !== panel) {
      event.preventDefault();
      void expand();
      return;
    }
    if (expanded && event.key === 'Tab') showControlsTemporarily();
    if (event.target instanceof Element && event.target.closest('input,select,textarea')) return;
    if (!source) return;
    if (event.key === ' ' || event.key.toLowerCase() === 'k') {
      event.preventDefault();
      toggle();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      seek(current - 10);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      seek(current + 10);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      prefs.update(v => ({ ...v, volume: Math.min(1, Math.round((v.volume + 0.1) * 100) / 100) }));
      muted = false;
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      prefs.update(v => ({ ...v, volume: Math.max(0, Math.round((v.volume - 0.1) * 100) / 100) }));
    } else if (event.key.toLowerCase() === 'm') {
      muted = !muted;
    } else if (event.key.toLowerCase() === 'c' && !audioOnly && anyCaptions) {
      toggleCaptions();
    } else if ((event.key.toLowerCase() === 'f' || event.key === 'F11') && !audioOnly) {
      event.preventDefault();
      if (!event.repeat) void expand();
    }
  }

  function cycleRepeat() {
    prefs.update(value => ({
      ...value,
      repeat: value.repeat === 'off' ? 'one' : value.repeat === 'one' ? 'all' : 'off',
    }));
  }

  // Load VTT / SRT / ASS / SSA subtitles cleanly into local blob URLs
  $effect(() => {
    if (kind === 'audio') return;
    const available = source;
    const origin = /^https?:/i.test(mediaBase) ? mediaBase : available?.url;
    const inputs = available && origin ? vbookSubtitles(subtitles, origin, available.headers) : [];
    const controller = new AbortController();
    const urls = new Set<string>();
    sourceTracks = [];
    void Promise.allSettled(
      inputs.map(async input => {
        let text = input.text ?? '';
        if (input.url && (subtitleBook || Object.keys(input.headers).length || input.url.startsWith('http:'))) {
          text = await vbookFetchSubtitle(input.url, input.headers, subtitleBook);
        } else if (input.url) {
          const response = await fetch(input.url, { signal: controller.signal, credentials: 'omit' });
          if (!response.ok) throw Error('Phụ đề không phản hồi.');
          text = await response.text();
        }
        const vtt = toWebVtt(text);
        if (vtt === null) throw Error('Phụ đề sai định dạng.');
        if (controller.signal.aborted) return null;
        const src = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
        urls.add(src);
        return { src, label: input.label, language: input.language };
      }),
    ).then(results => {
      if (controller.signal.aborted) return;
      sourceTracks = results.flatMap(result => (result.status === 'fulfilled' && result.value ? [result.value] : []));
      if (results.some(result => result.status === 'rejected')) toast('warning', 'Không tải được một số phụ đề.');
    });
    return () => {
      controller.abort();
      urls.forEach(src => URL.revokeObjectURL(src));
    };
  });

  // Load synchronized LRC / plain lyrics for audio tracks
  $effect(() => {
    const available = source;
    const inputs = available ? extractLyricSources(lyrics, available.url, available.headers) : [];
    parsedLyrics = [];
    if (!inputs.length) return;
    let cancelled = false;
    void (async () => {
      const first = inputs[0];
      try {
        let text = first.text ?? '';
        if (first.url && (Object.keys(first.headers).length || first.url.startsWith('http:'))) {
          text = await vbookFetchSubtitle(first.url, first.headers);
        } else if (first.url) {
          const resp = await fetch(first.url, { credentials: 'omit' });
          if (resp.ok) text = await resp.text();
        }
        if (!cancelled && text) {
          parsedLyrics = parseLrcLyrics(text);
        }
      } catch {
        // Ignore non-fatal lyrics fetch failure
      }
    })();
    return () => {
      cancelled = true;
    };
  });
</script>

<svelte:document onfullscreenchange={fullscreenChanged} />
<svelte:window onkeydown={keydown} />

{#snippet control(name: IconName, label: string, click: () => void, disabled = false, pressed?: boolean)}
  <button
    class="media-icon"
    type="button"
    aria-label={label}
    title={label}
    onclick={click}
    {disabled}
    aria-pressed={pressed}
  >
    <StudioIcon {name} size={18} />
  </button>
{/snippet}

<section
  class="studio-player"
  class:audio-only={audioOnly}
  class:expanded
  class:short-mode={shortMode}
  class:controls-hidden={!audioOnly && playing && !controlsVisible && expanded}
  bind:this={panel}
  aria-label={audioOnly ? 'Trình phát âm thanh' : 'Trình phát video'}
  onpointermove={showControlsTemporarily}
>
  {#if audioOnly}
    <div class="audio-layout">
      <div class="audio-main-col" class:mobile-hidden={audioMobileTab === 'lyrics' && parsedLyrics.length > 0}>
        <div class="audio-stage" aria-busy={busy || (loading && !!source)}>
          <div class="album-art" class:spinning={playing}>
            {#if cover}
              <BookCover title={album || title} url={cover} referer={subtitleBook?.book_url} extensionId={sourceExtension} variant="album" />
            {:else}
              <StudioIcon name="music" size={52} />
            {/if}
          </div>
          <audio
            preload={$prefs.preload ? 'auto' : 'metadata'}
            bind:this={media}
            onerror={() => { if (media?.error && media.error.code !== 1) handleMediaError(); }}
            onloadedmetadata={updateTimeline}
            oncanplay={ready}
            onprogress={updateTimeline}
            ontimeupdate={updateTimeline}
            onplaying={() => onMediaReady?.()}
            onplay={() => {
              playing = true;
            }}
            onpause={() => {
              playing = false;
            }}
            onended={ended}
          ></audio>
        </div>

        <div class="audio-meta">
          <div class="audio-title-row">
            <div>
              <h2 title={title}>{title}</h2>
              {#if album}<small title={album}>{album}</small>{/if}
            </div>
            {#if formatBadge}<span class="format-pill">{formatBadge}</span>{/if}
          </div>
        </div>
      </div>

      {#if parsedLyrics.length > 0 || servers.length > 1}
        <aside class="audio-side-col" class:mobile-hidden={audioMobileTab === 'disc'}>
          <header class="side-head">
            <span class="icon-label">
              <StudioIcon name={parsedLyrics.length ? 'lyrics' : 'list'} size={16} />
              {parsedLyrics.length ? 'Lời bài hát' : 'Nguồn phát'}
            </span>
            {#if parsedLyrics.length && servers.length > 1}
              <button class="mini-pill" type="button" onclick={() => settings?.showModal()}>
                {selected?.title || 'Đổi nguồn'}
              </button>
            {/if}
          </header>
          {#if parsedLyrics.length}
            <div class="lyrics-scroll" bind:this={lyricsBox}>
              {#each parsedLyrics as line, idx}
                <button
                  type="button"
                  data-lyric-idx={idx}
                  class="lyric-line"
                  class:active={idx === activeLyricIndex}
                  disabled={line.time === null}
                  onclick={() => line.time !== null && seek(line.time)}
                >
                  {line.text}
                </button>
              {/each}
            </div>
          {:else}
            <div class="server-list">
              {#each servers as track (track.data)}
                <button
                  type="button"
                  class="server-chip"
                  class:active={selected?.data === track.data}
                  disabled={busy}
                  onclick={() => onServer(track)}
                >
                  <span>{track.title}</span>
                  {#if track.quality}<small>{track.quality}</small>{/if}
                </button>
              {/each}
            </div>
          {/if}
        </aside>
      {/if}
    </div>
  {:else}
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
    <div
      class="media-stage"
      aria-busy={busy || (loading && !!source)}
      ondblclick={event => {
        if (!(event.target as Element)?.closest('button, select, input, dialog')) onDoubleTap?.();
      }}
      onclick={event => {
        if ((event.target as Element).closest('button,input,select')) return;
        if (expanded && !controlsVisible) showControlsTemporarily();
        else toggle();
      }}
    >
      <!-- svelte-ignore a11y_media_has_caption (Subtitles are attached dynamically from resolved tracks.) -->
      <video
        playsinline
        preload={$prefs.preload ? 'auto' : 'metadata'}
        data-caption-size={$prefs.captionSize}
        data-caption-color={$prefs.captionColor}
        data-caption-bg={$prefs.captionBg}
        bind:this={media}
        onerror={() => { if (media?.error && media.error.code !== 1) handleMediaError(); }}
        onloadedmetadata={updateTimeline}
        oncanplay={ready}
        onprogress={updateTimeline}
        ontimeupdate={updateTimeline}
        onwaiting={() => {
          loading = true;
          dub?.pause();
        }}
        onplaying={() => {
          onMediaReady?.();
          progressed = true;
          if (error && source && !media?.error) onError('');
          playing = true;
          loading = false;
          syncDub();
        }}
        onseeked={() => syncDub(true)}
        onplay={() => {
          playing = true;
          syncDub(true);
          showControlsTemporarily();
        }}
        onpause={() => {
          if (!audioOnly && progressed && restoredPosition && media && duration > 0 && !media.ended)
            onProgress?.(Math.min(999,Math.round(1000 * media.currentTime / duration)));
          playing = false;
          dub?.pause();
          controlsVisible = true;
        }}
        onended={ended}
      >
        {#each tracks as track (track.src)}
          <track kind="subtitles" src={track.src} label={track.label} srclang={track.language} onload={() => showSubtitles(true)} />
        {/each}
      </video>

      {#if external || audios.length}
        <audio bind:this={dub} preload="auto" oncanplay={() => syncDub(true)} onseeked={() => syncDub()} onplaying={() => { dubAudible = true; }} onerror={() => { if (external && dub?.error && dub.error.code !== 1) resetDub(); }}></audio>
      {/if}

      {#if activeBullets.length && !audioOnly}
        <div class="bullet-overlay" aria-hidden="true">
          {#each activeBullets as { line, id, lane, progress } (id)}
            <span class:fixed-bullet={line.mode !== 'scroll'}
              style:--bullet-color={line.color}
              style:--bullet-row={(line.mode === 'bottom' ? 68 : line.mode === 'top' ? 3 : 15) + 6 * lane + '%'}
              style:--bullet-x={(100 - progress * 100) + 'cqw'}
              style:--bullet-travel={(-100 * progress) + '%'}>{danmakuTranslations.get(line.text) ?? line.text}</span>
          {/each}
        </div>
      {/if}
      {#if visibleCaptions.length}
        <div class="captions-overlay" aria-hidden="true" data-caption-size={captionAppearance.size}
          data-caption-color={captionAppearance.color} data-caption-bg={captionAppearance.background}>
          {#each visibleCaptions as cue}
            {@const line = displayCue(cue)}
            {#if line && (!translatingSubtitles || subtitleTranslations.has(cue.text) || Object.hasOwn(captionEdits.overrides, subtitleCueId(cue)))}
              <span>{line}</span>
            {/if}
          {/each}
        </div>
      {/if}

      <div class="stage-top-bar" inert={expanded && playing && !controlsVisible}>
        <div class="stage-meta">
          <strong title={title}>{title}</strong>
          {#if formatBadge}<span class="format-pill">{formatBadge}</span>{/if}
        </div>
        <div class="stage-top-actions">
          {#if webview}
            <button class="stage-chip icon-label" type="button" onclick={onWebview} title="Mở trình phát WebView">
              <StudioIcon name="external" size={15} /> WebView
            </button>
          {/if}
          {#if document.pictureInPictureEnabled && source}
            {@render control('pip', 'Hình trong hình (PiP)', () => void togglePip(), busy, pipOpen)}
          {/if}
          {@render control(expanded ? 'shrink' : 'fullscreen', expanded ? 'Thoát toàn màn hình (Esc)' : 'Toàn màn hình (F)', () => void expand())}
        </div>
      </div>

      {#if busy || (loading && source && !error)}
        <span class="media-wait" role="status" aria-label="Đang tải nguồn phát">
          <span class="reader-spinner"></span>
          {#if preparingCompat && $mediaRuntimeProgress}
            <small>{t('runtime.ffmpeg_loading')}</small>
            <progress aria-label={t('runtime.ffmpeg_loading')} max={$mediaRuntimeProgress.total} value={$mediaRuntimeProgress.bytes}></progress>
          {:else if preparingCompat}<small>{t('media.preparing_bytevc2')}</small>{/if}
        </span>
      {:else if error}
        <div class="media-message" role="alert">
          <StudioIcon name="warning" size={26} />
          <span>{error}</span>
          <div class="message-actions">
            {#if servers.length}<button class="button" type="button" onclick={() => settings?.showModal()}>Đổi nguồn phát</button>{/if}
            {#if webview}<button class="button primary" type="button" onclick={onWebview}>Thử WebView</button>{/if}
          </div>
        </div>
      {:else if webview && !source}
        <div class="media-message">
          <button class="button primary icon-label" type="button" onclick={onWebview}>
            <StudioIcon name="external" size={18} /> Phát trong WebView
          </button>
        </div>
      {:else if !playing && source}
        <button class="media-start" type="button" aria-label="Phát video" onclick={toggle}>
          <StudioIcon name="play" size={30} />
        </button>
      {/if}

      {#if activeSkip && !$prefs.autoSkip && playing}
        <button
          type="button"
          class="skip-segment-pill"
          onclick={() => seek(activeSkip.end)}
        >
          <span>{activeSkip.label}</span>
          <StudioIcon name="skipnext" size={16} />
        </button>
      {/if}
    </div>
  {/if}

  <div class="media-deck" inert={expanded && playing && !controlsVisible}>
    <div class="media-timeline">
      <span class="num">{mediaTime(current)}</span>
      <div class="scrubber-wrap">
        <progress class="scrubber-buffer" value={buffered} max={duration || 1} aria-hidden="true"></progress>
        <progress class="scrubber-played" value={current} max={duration || 1} aria-hidden="true"></progress>
        <input
          type="range"
          class="studio-range seek-range"
          aria-label="Vị trí phát"
          min="0"
          max={duration || 1}
          value={current}
          step=".1"
          disabled={!duration}
          oninput={event => seek(Number(event.currentTarget.value))}
        />
      </div>
      <span class="num">{duration ? mediaTime(duration) : '—'}</span>
    </div>

    <div class="media-control-row">
      <div class="media-actions">
        {@render control('skipback', audioOnly ? 'Bài trước' : 'Tập trước', onPrevious, !hasPrevious || busy)}
        {@render control('rewind', 'Lùi 10 giây', () => seek(current - 10), !source)}
        <button
          class="media-icon play-toggle"
          type="button"
          aria-label={playing ? 'Tạm dừng' : 'Phát'}
          title={playing ? 'Tạm dừng (Space)' : 'Phát (Space)'}
          disabled={!source || busy}
          onclick={toggle}
        >
          <StudioIcon name={playing ? 'pause' : 'play'} size={20} />
        </button>
        {@render control('forward', 'Tiến 10 giây', () => seek(current + 10), !source)}
        {@render control('skipnext', audioOnly ? 'Bài sau' : 'Tập sau', onNext, !hasNext || busy)}
      </div>

      <div class="media-actions">
        {#if audioOnly && parsedLyrics.length > 0}
          <button
            class="media-icon mobile-lyric-toggle"
            type="button"
            aria-label={audioMobileTab === 'lyrics' ? 'Xem đĩa nhạc' : 'Xem lời bài hát'}
            title="Lời bài hát"
            aria-pressed={audioMobileTab === 'lyrics'}
            onclick={() => {
              audioMobileTab = audioMobileTab === 'lyrics' ? 'disc' : 'lyrics';
            }}
          >
            <StudioIcon name="lyrics" size={18} />
          </button>
        {/if}
        {#if audioOnly}
          {@render control('shuffle', 'Ngẫu nhiên', () => prefs.update(value => ({ ...value, shuffle: !value.shuffle })), false, $prefs.shuffle)}
          {@render control('repeat', 'Lặp lại', cycleRepeat, false, $prefs.repeat !== 'off')}
        {:else if anyCaptions}
          {@render control('captions', subtitleLabel, toggleCaptions, false, captionsShown)}
        {/if}
        {#if activeSkip && audioOnly}
          <button class="stage-chip" type="button" onclick={() => seek(activeSkip.end)}>{activeSkip.label}</button>
        {/if}
        {#if hasPlaylist}
          {@render control('list', audioOnly ? 'Danh sách phát' : 'Danh sách tập', onPlaylist)}
        {/if}
        {@render control(muted ? 'mute' : 'volume', muted ? 'Bật tiếng' : 'Tắt tiếng', () => (muted = !muted))}
        <input
          class="media-volume studio-range"
          style:--range-fill={($prefs.volume * 100) + '%'}
          type="range"
          min="0"
          max="1"
          step=".02"
          aria-label="Âm lượng"
          bind:value={$prefs.volume}
          oninput={() => (muted = false)}
        />
        {#if servers.length > 1}
          <select class="media-source-picker" aria-label="Nguồn phát" title="Nguồn phát"
            value={Math.max(0, servers.findIndex(track => track.data === selected?.data))} disabled={busy}
            onchange={event => { const track = servers[Number(event.currentTarget.value)]; if (track) onServer(track); }}>
            {#each servers as track, index}
              <option value={index}>{track.title}{track.quality ? ' · ' + track.quality : ''}</option>
            {/each}
          </select>
        {/if}
        {#if audioOnly && onMinimizeAudio}
          {@render control('minus', 'Thu nhỏ trình phát âm thanh', onMinimizeAudio, !source)}
        {/if}
        {@render control('settings', 'Cài đặt phát', () => settings?.showModal())}
      </div>
    </div>
  </div>

  <dialog class="media-settings" aria-labelledby={id} bind:this={settings}>
    <header class="media-heading">
      <h2 {id}>Cài đặt phát</h2>
      {@render control('close', 'Đóng', () => settings?.close())}
    </header>
    <nav class="mode-switch media-settings-switch" aria-label={t('media.settings_groups')}>
      {#each availableSettings as group (group.id)}
        <button type="button" aria-pressed={activeSettings === group.id} onclick={() => { settingsGroup = group.id; }}>
          <StudioIcon name={group.icon} size={16} /> {t(group.label)}
        </button>
      {/each}
    </nav>
    <div class="media-settings-body">
      <section class="media-options" aria-label={t('media.settings_play')} hidden={activeSettings !== 'play'}>
        <div class="media-settings-grid">
          <h3>Hình và tiếng</h3>
          {#if hlsLevels.length > 1}
            <label>
              Chất lượng (HLS)
              <select bind:value={selectedHlsLevel}>
                <option value={-1}>Tự động</option>
                {#each hlsLevels as lvl (lvl.index)}
                  <option value={lvl.index}>{lvl.label}</option>
                {/each}
              </select>
            </label>
          {:else if dashQualities.length > 1}
            <label>
              Chất lượng (DASH)
              <select bind:value={activeDashUrl}>
                {#each dashQualities as q (q.url)}
                  <option value={q.url}>{q.label}</option>
                {/each}
              </select>
            </label>
          {/if}
          <label>
            Tốc độ
            <select bind:value={$prefs.rate}>
              {#each PREF_SPEEDS as rate}<option value={rate}>{rate}×</option>{/each}
            </select>
          </label>
          <label>
            Âm lượng
            <input
              type="range"
              min="0"
              max="1"
              step=".02"
              aria-label="Âm lượng trong cài đặt"
              class="studio-range" style:--range-fill={($prefs.volume * 100) + '%'}
              bind:value={$prefs.volume}
              oninput={() => (muted = false)}
            />
          </label>
          {#if !audioOnly && (hlsAudio.length || audios.length || dashAudioFallback)}
            <label>
              Âm thanh
              <select bind:value={audioChoice} onchange={() => { explicitAudio = true; dubAudible = false; }}>
                <option value="original">Âm thanh gốc</option>
                {#each hlsAudio as name, index}<option value={'hls:' + index}>{name}</option>{/each}
                {#each audios as audio, index}<option value={'dub:' + index}>{audio.label}</option>{/each}
              </select>
            </label>
          {/if}
        </div>
        <div class="media-settings-grid">
          <h3>Tự động</h3>
          {#if !audioOnly}<label class="speech-toggle"><input type="checkbox" class="preference-switch" role="switch" bind:checked={$videoPrefs.resumeVideo} /> Phát tiếp từ lần xem trước</label>{/if}
          <label class="media-checkbox">
            <input type="checkbox" role="switch" class="preference-switch" bind:checked={$prefs.autoplay} /> Phát ngay khi mở
          </label>
          <label class="media-checkbox">
            <input type="checkbox" role="switch" class="preference-switch" bind:checked={$prefs.preload} /> Đệm trước dữ liệu
          </label>
          {#if !audioOnly}
            <label class="media-checkbox">
              <input type="checkbox" role="switch" class="preference-switch" bind:checked={$prefs.next} /> Tự phát tập sau
            </label>
          {/if}
          {#if parsedSkips.length}
            <label class="media-checkbox">
              <input type="checkbox" role="switch" class="preference-switch" bind:checked={$prefs.autoSkip} /> Tự bỏ qua đoạn dạo/kết thúc
            </label>
          {/if}
          {#if audioOnly}
            <label>
              Lặp lại
              <select bind:value={$prefs.repeat}>
                <option value="off">Tắt</option>
                <option value="one">Bài đang phát</option>
                <option value="all">Cả danh sách</option>
              </select>
            </label>
          {/if}
        </div>
      </section>
      {#if !audioOnly}
        <section class="media-options" aria-label={t('media.settings_captions')} hidden={activeSettings !== 'captions'}>
          {#if effectiveSource}
            <div class="media-settings-grid">
              {#key captionScope}
                <VideoSpeechCaptions savedArea={captionEdits.ocr_area} savedFps={captionEdits.ocr_fps}
                  onArea={(region, fps)=>captionStyle({ocr_area:[region.x,region.y,region.w,region.h],ocr_fps:fps})} source={external ?? effectiveSource} book={subtitleBook} {media} videoSource={effectiveSource} filmLanguage={sourceLanguage} hasEmbedded={originalCaptions} onEmbedded={() => {
                    speechCaptions(false); caption = tracks.length ? 'file:0' : 'hls:0'; captionsShown = true;
                  }} videoIdentity={selected?.title ?? effectiveSource.type}
                  active={active && (Boolean(external) || !preparingCompat)}
                  conversionKey={external ? undefined : convertedMedia} trackIdentity={selected?.title}
                  hlsTrack={external ? -1 : hlsCaptionTrack} captionAudio={external ? dubCaptionAudio : mainCaptionAudio}
                  bind:cache={$prefs.cacheCaptionData} {locale} onEnable={speechCaptions} onCues={(cues, track) => { recognized = cues; recognizedTrack = track; }} />
              {/key}
            </div>
          {/if}
          <div class="media-settings-grid">
            <h3>Luồng và bản dịch</h3>
            <div class="caption-tools">
              <button type="button" class="button subtle icon-label" onclick={() => captionInput?.click()}>
                <StudioIcon name="plus" size={17} /> {t('media.attach_caption')}
              </button>
              <input type="file" hidden accept=".vtt,.srt,.ass,.ssa" bind:this={captionInput} onchange={event => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                input.value = '';
                void attachCaption(file);
              }} />
              {#if importedCaption}
                <button type="button" class="studio-icon-btn" title={t('media.remove_caption')}
                  aria-label={t('media.remove_caption')} onclick={removeImportedCaption}><StudioIcon name="close" size={17} /></button>
              {/if}
              {#if !anyCaptions}<small>{t('media.no_captions')}</small>{/if}
            </div>
            {#if anyCaptions}
              <label>
                Luồng phụ đề
                <select bind:value={caption}>
                  {#each tracks as track, index}<option value={'file:' + index}>{track.label}</option>{/each}
                  {#each hlsCaptions as name, index}<option value={'hls:' + index}>{name}</option>{/each}
                  {#if speechCaptionsEnabled}<option value="asr">{t('media.asr_track')}</option>{/if}
                </select>
              </label>
              <div class="media-translation">
                <span>Dịch phụ đề</span>
                <ReaderTranslateButton {active} extension={sourceExtension} scopeBook={sourceBook + ':subtitles'}
                  sourceLanguage={chineseCaptions ? 'zh' : captionLanguage} allowSubtitleBuiltins={chineseCaptions} chapterIdentity={caption} text={subtitleCorpus}
                  kind="subtitles" stickyOnce controlLabel="Dịch phụ đề" mediaSelection={subtitleSelection}
                  onApply={selection => {
                    videoPrefs.update(prefs => ({ ...prefs, subtitleTranslation: selection }));
                    if (subtitleBook && captionEditGeneration !== undefined) void storeCaptionEdits({ ...captionEdits, translation: selection }).catch(cause => toast('error', String(cause)));
                  }}
                  onProgress={(count, total) => { subtitleProgress = { count, total }; }}
                  onPending={pending => { translatingSubtitles = pending; }} onResult={(values, _, selection) => {
                    const key = JSON.stringify(selection ?? null);
                    if (!selection || key !== subtitleTrackSettings || subtitleTranslations.size > 5000) {
                      subtitleTrackSettings = key;
                      subtitleTranslations = values;
                    } else {
                      subtitleTranslations = new Map([...subtitleTranslations, ...values]);
                    }
                  }} />
                {#if translatingSubtitles && subtitleProgress.total}
                  <small aria-live="polite">Đang dịch {subtitleProgress.count}/{subtitleProgress.total} câu</small>
                {/if}
              </div>
              {#if caption}
                <button type="button" class="button subtle icon-label transcript-open" disabled={!timedCorpus.length && !transcriptTrack} onclick={openTranscript}>
                  <StudioIcon name="reader" size={17} /> Lời phụ đề
                </button>
              {/if}
            {/if}
          </div>
          {#if anyCaptions}
            <div class="media-settings-grid">
              <h3>Hiển thị</h3>
              <label class="media-checkbox wide">
                <input type="checkbox" class="preference-switch" role="switch" bind:checked={captionsShown} />
                Hiện phụ đề trên video
              </label>
              <label>
                Cỡ phụ đề
                <select value={captionAppearance.size} onchange={event => captionStyle({ size: event.currentTarget.value as CaptionSize })}>
                  <option value="sm">Nhỏ</option>
                  <option value="md">Vừa</option>
                  <option value="lg">Lớn</option>
                  <option value="xl">Rất lớn</option>
                </select>
              </label>
              <label>
                Màu phụ đề
                <select value={captionAppearance.color} onchange={event => captionStyle({ color: event.currentTarget.value as Prefs['captionColor'] })}>
                  <option value="white">Trắng</option>
                  <option value="gold">Vàng nhạt</option>
                </select>
              </label>
              <label>
                Nền phụ đề
                <select value={captionAppearance.background} onchange={event => captionStyle({ background: event.currentTarget.value as Prefs['captionBg'] })}>
                  <option value="blur">Mờ tối</option>
                  <option value="solid">Đen đặc</option>
                  <option value="none">Trong suốt</option>
                </select>
              </label>
            </div>
          {/if}
        </section>
        <section class="media-options" aria-label={t('media.settings_narration')} hidden={activeSettings !== 'narration'}>
          <div class="media-settings-grid narration-mix">
            <label>
              {t('media.narration_volume')} · {Math.round($prefs.narrationVolume * 100)}%
              <input type="range" min="0" max="1" step=".01" class="studio-range"
                style:--range-fill={($prefs.narrationVolume * 100) + '%'} bind:value={$prefs.narrationVolume} />
            </label>
            <label>
              {t('media.narration_video_volume')} · {Math.round($prefs.narrationVideoGain * 100)}%
              <input type="range" min="0" max="1" step=".01" class="studio-range"
                style:--range-fill={($prefs.narrationVideoGain * 100) + '%'} bind:value={$prefs.narrationVideoGain} />
            </label>
            <small class="field-help">{t('media.narration_video_help')}</small>
          </div>
          {#if anyCaptions && caption}
            <VideoNarration {media} cues={timedCorpus} translations={subtitleTranslations} translationPending={translatingSubtitles}
              volume={muted ? 0 : $prefs.narrationVolume} {locale} onActive={value => { narrationActive = value; }} />
          {:else}
            <p class="field-help">Chọn hoặc tạo phụ đề để bật thuyết minh.</p>
          {/if}
          <button type="button" class="button subtle icon-label" onclick={openVoiceSettings}>
            <StudioIcon name="settings" size={17} /> {t('media.voice_settings')}
          </button>
        </section>
        {#if bulletSources.length}
          <section class="media-options" aria-label={t('media.settings_comments')} hidden={activeSettings !== 'comments'}>
            <div class="media-settings-grid">
              <h3>Bình luận chạy</h3>
              <label class="media-checkbox">
                <input type="checkbox" role="switch" class="preference-switch" bind:checked={$prefs.bullets} /> Hiện bình luận
              </label>
              <label>Nguồn bình luận
                <select bind:value={bulletSource}>
                  {#each bulletSources as feed, index}<option value={index}>{feed.label}</option>{/each}
                </select>
              </label>
              <div class="media-translation">
                <span>Dịch bình luận chạy</span>
                <ReaderTranslateButton extension={sourceExtension} scopeBook={sourceBook + ':danmaku'}
                  sourceLanguage={bulletLanguage} text={bulletCorpus} kind="danmaku" stickyOnce controlLabel="Dịch bình luận chạy"
                  onResult={values => { danmakuTranslations = new Map([...danmakuTranslations, ...values]); }}
                  onOriginal={() => { danmakuTranslations = new Map(); }} />
              </div>
              {#if bulletMessage}<p role="status">{bulletMessage}</p>{/if}
            </div>
          </section>
        {/if}
      {/if}
    </div>
  </dialog>
</section>

<VideoTranscript scopeBook={sourceBook + ':subtitles'} bind:this={transcript} cues={timedCorpus} {current} display={displayCue} edits={{...captionEdits,translation:subtitleSelection}} book={subtitleBook} recognized={transcriptTrack}
  onClose={() => settings?.querySelector<HTMLButtonElement>('.transcript-open')?.focus()} onSave={storeCaptionEdits} onSeek={position => { if (media) media.currentTime = position; }} />

<style>
  .caption-tools { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .caption-tools input[hidden] { display: none; }
  .narration-mix small { grid-column: 1 / -1; margin: 0; }
  .caption-tools small { color: var(--muted); inline-size: 100%; }
  .studio-player {
    position: relative;
    --player-bg: #0c121b;
    --player-surface: #141d2b;
    --player-ink: #f1f5fc;
    --player-muted: #98abc4;
    --player-accent: #7cb7ff;
    --range-accent: var(--player-accent);
    --range-idle: rgba(255, 255, 255, .19);
    --player-border: rgba(255, 255, 255, 0.1);
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--player-bg);
    color: var(--player-ink);
    border-radius: var(--radius-md);
    overflow: hidden;
  }
  .studio-player.audio-only {
    height: auto;
    min-height: min(460px, 68dvh);
    background: radial-gradient(circle at 20% 20%, #1b2b42 0%, #0d141f 68%);
  }
  .studio-player.expanded,
  .studio-player:fullscreen {
    position: fixed;
    z-index: 110;
    inset: 0;
    border-radius: 0;
    width: 100%;
    height: 100%;
  }

  /* Video Cinema Stage */
  .media-stage {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    place-items: center;
    background: #06090f;
    overflow: hidden;
  }
  video {
    display: block;
    width: 100%;
    height: 100%;
    min-height: 0;
    object-fit: contain;
  }
  .expanded .media-stage { min-height: 0; height: 100%; }
  .expanded video { position: absolute; inset: 0; max-height: 100%; }
  .studio-player:not(.audio-only) .media-deck {
    position: absolute; inset: auto 0 0; z-index: 2;
    background: linear-gradient(transparent, rgba(6, 9, 15, .62) 58%);
    border: 0; padding-block-start: 18px;
    transition: opacity 200ms ease, transform 200ms ease;
  }
  .controls-hidden .media-deck { opacity: 0; transform: translateY(12px); pointer-events: none; }
  .bullet-overlay { position: absolute; inset: 0; overflow: hidden; pointer-events: none; container-type: inline-size; }
  .bullet-overlay span { position: absolute; inset-block-start: var(--bullet-row); inset-inline-start: var(--bullet-x);
    transform: translateX(var(--bullet-travel)); color: var(--bullet-color); white-space: nowrap;
    text-shadow: 0 1px 3px #000, 0 0 5px #000; font-size: clamp(.78rem, 2.4cqw, 1.16rem); font-weight: 650; }
  .bullet-overlay .fixed-bullet { inset-inline-start: 50%; transform: translateX(-50%); }
  .media-translation { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; min-block-size: 42px; }
  .media-translation small { flex-basis: 100%; }
  .captions-overlay {
    position: absolute; inset-inline: 5%; inset-block-end: 7%; z-index: 1; display: grid;
    justify-items: center; gap: 3px; text-align: center; pointer-events: none; white-space: pre-wrap;
    font: clamp(1rem, 1.9vw, 1.22rem)/1.38 var(--studio-reading-font, system-ui, sans-serif); color: #fff;
  }
  .captions-overlay span { width: fit-content; max-width: 100%; padding: 1px 7px; border-radius: 4px; background: rgba(0, 0, 0, .72); overflow-wrap: anywhere; }
  .captions-overlay[data-caption-size='sm'] { font-size: .93rem; }
  .captions-overlay[data-caption-size='lg'] { font-size: clamp(1.12rem, 2.2vw, 1.48rem); }
  .captions-overlay[data-caption-size='xl'] { font-size: clamp(1.25rem, 2.5vw, 1.8rem); }
  .captions-overlay[data-caption-color='gold'] { color: #fce58a; }
  .captions-overlay[data-caption-bg='solid'] span { background: #000; }
  .captions-overlay[data-caption-bg='none'] span { background: transparent; text-shadow: 0 2px 5px #000; }
  .studio-player:not(.audio-only) .captions-overlay { inset-block-end: max(7%, 126px); }
  .studio-player.expanded.controls-hidden .captions-overlay { inset-block-end: 7%; }
  .media-source-picker { max-width: clamp(93px, 22vw, 170px); min-height: 34px; font-size: .82rem; padding: 3px 7px; background: var(--player-surface); color: var(--player-ink); border-color: var(--player-border); }
  .short-mode { border-radius: 0; background: #06090f; }
  .short-mode .media-stage { height: 100%; min-height: 0; }
  .short-mode video { position: absolute; inset: 0; max-height: 100%; }
  .short-mode:not(.expanded) .media-deck { position: absolute; inset: auto 0 0; z-index: 2; background: linear-gradient(transparent, #06090fa6); border: 0; }

  .stage-top-bar {
    position: absolute;
    inset: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 14px;
    background: linear-gradient(180deg, rgba(6, 9, 15, 0.55) 0%, transparent 100%);
    transition: opacity 220ms ease;
    pointer-events: auto;
  }
  .controls-hidden .stage-top-bar {
    opacity: 0;
    pointer-events: none;
  }
  .stage-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .stage-meta strong {
    font-size: 0.92rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .stage-top-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .format-pill,
  .stage-chip,
  .mini-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 0.8214rem;
    font-weight: 650;
    border: 1px solid var(--player-border);
    background: rgba(255, 255, 255, 0.08);
    color: var(--player-ink);
  }
  .stage-chip:hover,
  .mini-pill:hover {
    background: rgba(124, 183, 255, 0.22);
    border-color: var(--player-accent);
  }
  .skip-segment-pill {
    position: absolute;
    inset-inline-end: 16px;
    inset-block-end: 16px;
    z-index: 4;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 8px 14px;
    border-radius: 999px;
    border: 1px solid rgba(124, 183, 255, 0.45);
    background: rgba(14, 22, 34, 0.9);
    color: #fff;
    font-weight: 650;
    font-size: 0.9286rem;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
  }
  .skip-segment-pill:hover {
    background: var(--player-accent);
    color: #0c1626;
  }

  /* Audio Studio Stage */
  .audio-layout {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(240px, 0.9fr);
    gap: 18px;
    padding: clamp(16px, 3vw, 28px);
    align-items: center;
  }
  .audio-layout:not(:has(.audio-side-col)) {
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
  }
  .audio-main-col {
    display: grid;
    justify-items: center;
    gap: 16px;
    min-width: 0;
    width: 100%;
  }
  .audio-stage {
    display: grid;
    place-items: center;
  }
  .album-art {
    width: clamp(150px, 24vw, 240px);
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    border-radius: 18px;
    overflow: hidden;
    background: linear-gradient(135deg, #1d314d, #111c2d);
    color: var(--player-accent);
    border: 1px solid var(--player-border);
    box-shadow: 0 18px 42px rgba(0, 0, 0, 0.45);
  }
  .audio-meta {
    width: 100%;
    max-width: 440px;
    text-align: center;
  }
  .audio-title-row {
    display: grid;
    gap: 6px;
    justify-items: center;
  }
  .audio-title-row h2 {
    margin: 0;
    font-size: clamp(1.05rem, 2.2vw, 1.35rem);
    line-height: 1.3;
  }
  .audio-title-row small {
    color: var(--player-muted);
    font-size: 0.85rem;
  }

  .audio-side-col {
    height: min(320px, 48dvh);
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 10px;
    padding: 14px;
    border-radius: var(--radius-md);
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid var(--player-border);
    min-width: 0;
  }
  .side-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.8929rem;
    font-weight: 650;
    color: var(--player-muted);
  }
  .lyrics-scroll {
    overflow: auto;
    display: grid;
    gap: 4px;
    align-content: start;
    padding-inline-end: 4px;
  }
  .lyric-line {
    width: 100%;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--player-muted);
    text-align: start;
    padding: 6px 8px;
    font-size: 0.92rem;
    line-height: 1.45;
    transition: color 140ms ease, background-color 140ms ease;
  }
  .lyric-line:hover:not(:disabled) {
    color: var(--player-ink);
    background: rgba(255, 255, 255, 0.06);
  }
  .lyric-line.active {
    color: #fff;
    background: rgba(124, 183, 255, 0.16);
    font-weight: 650;
  }
  .server-list {
    display: grid;
    gap: 6px;
    align-content: start;
    overflow: auto;
  }
  .server-chip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 8px;
    border: 1px solid var(--player-border);
    background: transparent;
    color: var(--player-ink);
    font-size: 0.88rem;
  }
  .server-chip.active {
    border-color: var(--player-accent);
    background: rgba(124, 183, 255, 0.16);
  }

  /* Control Deck */
  .media-deck {
    flex: none;
    padding: 10px clamp(10px, 2vw, 20px) 12px;
    background: var(--player-surface);
    border-top: 1px solid var(--player-border);
    display: grid;
    gap: 8px;
  }
  .media-timeline {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--player-muted);
    font-size: 0.78rem;
  }
  .media-timeline > span {
    min-width: 3rem;
  }
  .media-timeline > span:last-child {
    text-align: end;
  }
  .scrubber-wrap {
    position: relative;
    flex: 1;
    height: 28px;
    min-width: 0;
    display: grid;
    align-items: center;
  }
  .scrubber-buffer,
  .scrubber-played {
    position: absolute;
    inset-inline: 0;
    width: 100%;
    height: 5px;
    border-radius: 999px;
    border: 0;
    appearance: none;
    background: rgba(255, 255, 255, 0.14);
    pointer-events: none;
    overflow: hidden;
  }
  .scrubber-played {
    background: transparent;
  }
  .scrubber-buffer::-webkit-progress-bar {
    background: rgba(255, 255, 255, 0.14);
  }
  .scrubber-buffer::-webkit-progress-value {
    background: rgba(255, 255, 255, 0.28);
  }
  .scrubber-played::-webkit-progress-bar {
    background: transparent;
  }
  .scrubber-played::-webkit-progress-value {
    background: var(--player-accent);
  }
  .seek-range { position: relative; --range-idle: transparent; --range-track: transparent; }
  .media-control-row,
  .media-actions {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .media-control-row {
    justify-content: space-between;
    flex-wrap: wrap;
  }
  .media-volume { --range-width: clamp(44px, 8vw, 96px); }
  @media (max-width: 480px) {
    .media-control-row { gap: 1px 4px; }
    .media-actions { gap: 2px; }
    .media-volume { --range-display: none; }
  }
  .media-icon,
  .media-start {
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 9px;
    background: transparent;
    color: inherit;
    line-height: 1;
  }
  .media-icon:hover:not(:disabled),
  .media-icon[aria-pressed='true'] {
    background: rgba(124, 183, 255, 0.16);
    color: var(--player-accent);
  }
  .media-icon:disabled {
    opacity: 0.34;
    cursor: default;
  }
  .play-toggle,
  .media-start {
    background: var(--player-accent);
    color: #0d1a2c;
  }
  .play-toggle:hover:not(:disabled),
  .media-start:hover:not(:disabled) {
    background: #a5d0ff;
    color: #0d1a2c;
  }
  .media-start {
    position: absolute;
    width: 62px;
    height: 62px;
    border-radius: 50%;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  }
  .media-message, .media-wait { position: absolute; }
  .media-wait {
    display: grid;
    align-content: center;
    justify-items: center;
    inset: 0;
    gap: 12px;
    color: #fff;
  }
  .media-message {
    width: min(92%, 30rem);
    display: grid;
    justify-items: center;
    gap: 10px;
    padding: 16px;
    text-align: center;
    border-radius: var(--radius-md);
    background: rgba(12, 18, 27, 0.88);
    border: 1px solid var(--player-border);
  }
  .message-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .mobile-lyric-toggle {
    display: none;
  }
  .media-settings {
    width: min(620px, calc(100% - 24px));
    max-height: min(82dvh, 720px);
    color: var(--ink);
  }
  .media-settings[open] { display: flex; flex-direction: column; overflow: hidden; }
  .media-heading h2 { margin: 0; }
  .media-settings-switch { align-self: start; margin-block: 12px; flex-wrap: wrap; }
  .media-settings-body { min-height: 0; overflow: auto; }
  .media-options { display: grid; gap: 16px; }
  .media-options[hidden] { display: none; }
  .media-options > button { justify-self: start; }
  .media-options p { margin: 0; }
  .media-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .media-settings-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
    gap: 12px;
    align-items: start;
  }
  .media-settings-grid .wide { grid-column: 1 / -1; }
  .media-settings-grid h3 { grid-column: 1 / -1; margin: 0; padding-bottom: 5px; border-bottom: 1px solid var(--line); font-size: .9rem; color: var(--muted); }
  .media-settings-grid label {
    display: grid;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: 0.86rem;
  }
  .media-settings-grid label > select { min-block-size: 40px; width: 100%; }
  .media-settings-grid .media-checkbox {
    display: flex;
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 720px) {
    .audio-layout {
      grid-template-columns: 1fr;
      padding: 14px;
    }
    .mobile-hidden {
      display: none;
    }
    .mobile-lyric-toggle {
      display: inline-grid;
    }
    .media-volume {
      display: none;
    }
  }
</style>
