<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import BookCover from './BookCover.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { offlineTtsStatus, offlineTtsSynthesize, vbookGetSnapshot, vbookTtsSynthesize, vbookTtsVoices, type InstalledExtension, type OfflineVoiceStatus, type VBookTtsVoice } from './studio';
  import {
    extensionSpeechLimits, extensionSpeechMode, listeningPosition, listeningPreferences, listeningRequest, listeningTextEdits, listeningWindow, mapSpeechOffset,
    maxSpeechRules, saveListeningPreferences, speechChunks, speechLimit, speechRuleLength,
    type ListenChapter, type ListeningPreferences, type ReaderListening, type SleepTimer, type SpeechChunk, type SpeechReplacement,
  } from './reader-listening';
  import type { VBookTtsAudio } from './studio';
  import { observeReadingTime } from './reading-time.svelte';

  let { inBrowser = false, onSourceSettings, onOfflineSettings }: {
    inBrowser?: boolean; onOfflineSettings: () => void; onSourceSettings: (id: string) => Promise<void> | void;
  } = $props();
  const segmentPause = 300;
  const aiEngine = 'offline-ai';
  let offline = $state<OfflineVoiceStatus>();
  const sample = 'Chào bạn. Đây là giọng đọc thử trong Novel Studio.';
  const sourceLabels = { offline: 'Ngoại tuyến', online: 'Trực tuyến' };
  let prefs = $state(listeningPreferences().common);
  const aiVoice = $derived(offline?.voices.find(model => model.id === prefs.voice)
    ?? offline?.voices.find(model => model.id === offline?.speaker));
  let scope = $state<'common' | 'book'>('common');
  let ruleDraft = $state<SpeechReplacement[]>([]);
  let usingBookPreferences = $state(false);
  let previewing = $state(false);
  let waiting = false;
  let timerDraft = $state<SleepTimer>({ ...listeningPreferences().common.timer });
  let quickPanel = $state<'rules' | 'timer'>();
  let deadline = $state<number>();
  let finishChapters = $state<number>();
  let timerNotice = $state('');
  let clock = $state(Date.now());
  let prepareVersion = 0;
  let lastSynthesis = 0;
  let synthQueue = Promise.resolve();
  let prepared: { key: string; result: Promise<VBookTtsAudio> } | undefined;
  let player: HTMLDialogElement;
  let audio: HTMLAudioElement;
  let mini = $state<HTMLButtonElement>();
  let browserTray = $state<HTMLDivElement>();
  let expanded = $state(false);
  let session = $state.raw<ReaderListening | null>(null);
  let chapter = $state.raw<ListenChapter>();
  let index = $state(0);
  let segments = $state.raw<SpeechChunk[]>([]);
  let position = $state(0);
  let playing = $state(false);
  let wanting = $state(false);
  let loading = $state(false);
  let issue = $state('');
  let configuration = $state(false);
  let engines = $state<InstalledExtension[]>([]);
  let voices = $state<VBookTtsVoice[]>([]);
  let systemVoices = $state.raw<SpeechSynthesisVoice[]>([]);
  let voiceLoading = $state(false);
  let jumping = $state(false);
  let started = $state(false);
  const engineVoices = new Map<string, Promise<VBookTtsVoice[]>>();
  let engineEpoch = 0;
  let speakEpoch = 0;
  let url = '';
  let utterance: SpeechSynthesisUtterance | undefined;
  let point = $state<{ x: number; y: number }>();
  let drag: { dx: number; dy: number; startX: number; startY: number } | undefined;
  let ignoreClick = false;

  onMount(() => {
    const synth = window.speechSynthesis;
    const refresh = () => { systemVoices = synth?.getVoices() ?? []; };
    synth?.addEventListener('voiceschanged', refresh);
    refresh();
    return () => { synth?.removeEventListener('voiceschanged', refresh); resetAudio(); };
  });

  $effect(() => {
    const changed = $listeningRequest;
    untrack(() => {
      if (changed) void begin(changed);
      else if (session) stop();
    });
  });
  $effect(() => {
    const edit = $listeningTextEdits;
    untrack(() => {
      if (edit && chapter?.anchor === edit.anchor && chapter.text !== edit.text) {
        refreshSpeech(edit.text);
      }
    });
  });
  $effect(() => {
    listeningWindow.set({ active: !!session, expanded });
  });
  $effect(() => {
    if (audio) {
      audio.volume = prefs.volume;
      audio.defaultPlaybackRate = prefs.speed;
      audio.playbackRate = prefs.speed;
    }
  });
  $effect(() => {
    const chunk = segments[position];
    listeningPosition.set(session && chapter && started && chunk && !previewing
      ? { anchor: chapter.anchor, text: chapter.text, start: chunk.start, end: chunk.end } : null);
  });
  observeReadingTime(() => playing && !previewing ? 'listen' : undefined);

  $effect(() => {
    const target = deadline;
    if (!target) return;
    const update = () => {
      clock = Date.now();
      if (clock >= target && deadline === target) finishTimer();
    };
    const timer = setInterval(update, 1000);
    const exact = setTimeout(update, Math.max(0, target - Date.now()));
    return () => { clearInterval(timer); clearTimeout(exact); };
  });

  const timerLabel = $derived(deadline ? formatRemaining(Math.max(0, Math.ceil((deadline - clock) / 1000)))
    : finishChapters ? `${finishChapters} chương còn lại` : timerNotice);

  function formatRemaining(seconds: number) {
    const minutes = Math.floor(seconds / 60);
    const remainder = String(seconds % 60).padStart(2, '0');
    return minutes < 60 ? `${minutes}:${remainder}`
      : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${remainder}`;
  }
  const selectedSource = $derived(engines.find(item => item.id === prefs.engine));
  const speechLimits = $derived(prefs.engine === aiEngine ? { max: 480, preload: true } : extensionSpeechLimits(selectedSource));

  function clearTimer() {
    deadline = undefined;
    finishChapters = undefined;
    timerNotice = '';
  }

  function startTimer(timer: SleepTimer) {
    clearTimer();
    if (timer.type === 'time') {
      clock = Date.now();
      deadline = clock + timer.minutes * 60_000;
    } else {
      finishChapters = timer.chapters;
    }
  }

  function saveTimer(automatic: boolean) {
    const timer: SleepTimer = {
      ...timerDraft,
      automatic,
      minutes: Math.min(240, Math.max(1, Math.round(timerDraft.minutes || 20))),
      chapters: Math.min(50, Math.max(1, Math.round(timerDraft.chapters || 1))),
    };
    timerDraft = timer;
    updatePref({ timer });
    return timer;
  }

  function armTimer() {
    startTimer(saveTimer(timerDraft.automatic));
  }

  function openQuickPanel(panel: typeof quickPanel) {
    configuration = false;
    quickPanel = quickPanel === panel ? undefined : panel;
    if (quickPanel === 'timer') timerDraft = { ...prefs.timer };
  }

  function finishTimer() {
    clearTimer();
    previewing = false;
    wanting = false;
    discardPrepared();
    resetAudio();
    timerNotice = 'Đã dừng theo hẹn giờ';
  }

  function discardPrepared() {
    prepareVersion++;
    prepared = undefined;
  }

  function requestedAudio(engine: string, voice: string, text: string) {
    const key = JSON.stringify([engine, voice, text]);
    if (prepared?.key === key) return prepared.result;
    const version = prepareVersion;
    const result = synthQueue.then(async () => {
      const wait = segmentPause - (performance.now() - lastSynthesis);
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      if (version !== prepareVersion) throw new Error('Lượt đọc đã thay đổi.');
      lastSynthesis = performance.now();
      return engine === aiEngine ? offlineTtsSynthesize(text, voice) : vbookTtsSynthesize(engine, text, voice);
    });
    synthQueue = result.then(() => {}, () => {});
    prepared = { key, result };
    void result.catch(() => { if (prepared?.result === result) prepared = undefined; });
    return result;
  }

  function applyScope(next: 'common' | 'book') {
    const settings = listeningPreferences(session?.bookKey);
    scope = next;
    usingBookPreferences = !!settings.book;
    const offset = segments[position]?.start ?? session?.startAt ?? 0;
    const wasPlaying = wanting && !previewing;
    resetAudio();
    previewing = false;
    discardPrepared();
    prefs = next === 'book' ? settings.book ?? settings.common : settings.common;
    ruleDraft = prefs.replacements.map(rule => ({ ...rule }));
    timerDraft = { ...prefs.timer };
    try { if (chapter) prepareChapter(chapter, offset); }
    catch (cause) { fail(cause); return; }
    void loadVoices();
    wanting = wasPlaying;
    if (wasPlaying) void speak();
  }

  function saveProfile() {
    const book = scope === 'book' ? session?.bookKey : undefined;
    saveListeningPreferences($state.snapshot(prefs), book);
    if (book) usingBookPreferences = true;
  }

  function updatePref(values: Partial<ListeningPreferences>, resplit = false, restart = false) {
    prefs = { ...prefs, ...values };
    saveProfile();
    if (!resplit && !restart) return;
    const offset = segments[position]?.start ?? 0;
    const wasPlaying = wanting && !previewing;
    resetAudio();
    discardPrepared();
    previewing = false;
    try { if (resplit && chapter) prepareChapter(chapter, offset); }
    catch (cause) { fail(cause); return; }
    wanting = wasPlaying;
    if (wasPlaying) void speak();
  }

  async function tryVoice() {
    if (previewing) {
      wanting = false;
      previewing = false;
      resetAudio();
      return;
    }
    discardPrepared();
    previewing = true;
    wanting = true;
    await speak();
  }

  async function openSourceSettings() {
    const engine = prefs.engine;
    engineVoices.delete(engine);
    discardPrepared();
    minimize();
    await onSourceSettings(engine);
  }

  function prepareChapter(next: ListenChapter, startAt = 0) {
    segments = speechChunks(next.text, prefs, speechLimits.max);
    const found = segments.findIndex(segment => segment.end > startAt);
    position = found >= 0 ? found : Math.max(0, segments.length - 1);
  }

  function refreshSpeech(text = chapter?.text) {
    if (!chapter || text === undefined) return;
    const active = segments[position];
    const old = chapter.text;
    const committed = active && !previewing && (started || loading) && !waiting;
    const offset = mapSpeechOffset(old, text, committed ? active.end : active?.start ?? 0);
    try {
      const tail = speechChunks(text.slice(offset), prefs, speechLimits.max).map(chunk => ({
        ...chunk, start: offset + chunk.start, end: offset + chunk.end,
      }));
      const start = committed ? Math.min(offset, mapSpeechOffset(old, text, active.start)) : offset;
      const previous = speechChunks(text.slice(0, start), prefs, speechLimits.max);
      position = previous.length;
      if (committed) previous.push({ ...active, start, end: offset });
      segments = [...previous, ...tail];
      chapter = { ...chapter, text };
      // Existing audio was captured for the current passage. Future audio is
      // keyed by its text and will be reused only if that text is still valid.
      const next = committed ? tail[0] : undefined;
      const engine = prefs.engine;
      if (next && started && wanting && prefs.prefetch && speechLimits.preload && engine !== 'system') {
        void availableVoices(engine).then(list => {
          const voice = list.find(item => item.id === prefs.voice) ?? (engine === aiEngine ? aiVoice : list[0]);
          if (voice && chapter?.text === text && prefs.engine === engine && segments[position + 1] === next) {
            return requestedAudio(engine, voice.id, next.text);
          }
        }).catch(() => {});
      }
    } catch (cause) { issue = String(cause); }
  }

  function resetAudio() {
    ++speakEpoch;
    waiting = false;
    if (utterance) {
      utterance = undefined;
      window.speechSynthesis?.cancel();
    }
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if (url) URL.revokeObjectURL(url);
    url = '';
    started = false;
    playing = false;
    loading = false;
    jumping = false;
    return speakEpoch;
  }

  function stop() {
    resetAudio();
    discardPrepared();
    clearTimer();
    previewing = false;
    wanting = false;
    expanded = false;
    configuration = false;
    quickPanel = undefined;
    if (player?.open) player.close();
    session = null;
  }

  async function begin(request: ReaderListening) {
    const continueTimer = session?.bookKey === request.bookKey;
    resetAudio();
    discardPrepared();
    if (!continueTimer) clearTimer();
    previewing = false;
    session = request;
    index = request.index;
    chapter = request.current;
    const settings = listeningPreferences(request.bookKey);
    usingBookPreferences = !!settings.book;
    scope = settings.book ? 'book' : 'common';
    prefs = settings.book ?? settings.common;
    ruleDraft = prefs.replacements.map(rule => ({ ...rule }));
    timerDraft = { ...prefs.timer };
    issue = '';
    wanting = true;
    configuration = false;
    quickPanel = undefined;
    if (prefs.timer.automatic && !deadline && !finishChapters) startTimer(prefs.timer);
    if (request.startAt === undefined) await expand();
    else if (expanded) minimize();
    if (prefs.engine !== 'system') {
      try { await loadEngines(); } catch { /* The voice lookup can report an unavailable extension. */ }
    }
    if (session !== request) return;
    try { prepareChapter(request.current, request.startAt); }
    catch (cause) { fail(cause); return; }
    await speak();
  }

  async function expand() {
    expanded = true;
    await tick();
    if (session && !player.open) player.showModal();
  }

  function minimize() {
    expanded = false;
    configuration = false;
    quickPanel = undefined;
    player.close();
  }

  function fail(message: unknown) {
    previewing = false;
    playing = false;
    wanting = false;
    loading = false;
    issue = String(message);
  }

  function availableVoices(engine: string) {
    if (engine === aiEngine) return Promise.resolve(offline?.configured ? offline.voices : []);
    const cached = engineVoices.get(engine);
    if (cached) return cached;
    const loaded = vbookTtsVoices(engine);
    engineVoices.set(engine, loaded);
    void loaded.catch(() => { engineVoices.delete(engine); });
    return loaded;
  }

  async function speak() {
    const text = previewing
      ? speechChunks(prefs.engine === aiEngine && aiVoice?.language.startsWith('en')
        ? 'Hello. This is the offline reading voice in Novel Studio.' : sample, { ...prefs, replacements: [] }, speechLimits.max)[0]?.text
      : segments[position]?.text;
    if (!session || !wanting) return;
    if (!text) {
      if (position > 0) { await ended(); return; }
      if (prefs.next && index + 1 < session.total) { await ended(); return; }
      fail('Chương này chưa có nội dung để đọc.');
      return;
    }
    const epoch = resetAudio();
    const engine = prefs.engine;
    issue = '';
    loading = true;
    if (prefs.engine === 'system') {
      const synth = window.speechSynthesis;
      if (!synth) { fail('Thiết bị chưa hỗ trợ giọng hệ thống. Hãy chọn công cụ đọc đã cài.'); return; }
      const reading = new SpeechSynthesisUtterance(text);
      const preferred = /\p{Script=Han}/u.test(text.slice(0, 150)) ? 'zh' : 'vi';
      reading.voice = systemVoices.find(item => item.voiceURI === prefs.voice)
        ?? systemVoices.find(item => item.lang.toLowerCase().startsWith(preferred)) ?? null;
      reading.lang = reading.voice?.lang ?? (preferred === 'zh' ? 'zh-CN' : 'vi-VN');
      reading.rate = prefs.speed;
      reading.volume = prefs.volume;
      reading.onstart = () => { if (epoch === speakEpoch) { loading = false; started = true; playing = wanting; } };
      reading.onend = () => { if (epoch === speakEpoch) void ended(); };
      reading.onerror = event => {
        if (epoch === speakEpoch) fail(event.error === 'language-unavailable' || event.error === 'voice-unavailable'
          ? 'Giọng hệ thống chưa có trên thiết bị. Hãy chọn giọng khác trong cài đặt.' : 'Giọng hệ thống không đọc được đoạn này.');
      };
      utterance = reading;
      synth.speak(reading);
      return;
    }
    try {
      const list = await availableVoices(engine);
      if (epoch !== speakEpoch) return;
      const voice = list.find(entry => entry.id === prefs.voice) ?? (engine === aiEngine ? aiVoice : list[0]);
      if (!voice) throw new Error('Công cụ này chưa có giọng đọc.');
      const result = await requestedAudio(engine, voice.id, text);
      if (epoch !== speakEpoch) return;
      const bytes = Uint8Array.from(atob(result.base64_data), char => char.charCodeAt(0));
      if (!bytes.length) throw new Error('Không có âm thanh cho đoạn này.');
      url = URL.createObjectURL(new Blob([bytes], { type: result.mime_type }));
      audio.src = url;
      if (wanting) await audio.play();
      if (epoch === speakEpoch) {
        loading = false;
        const nextText = segments[position + 1]?.text;
        if (wanting && prefs.prefetch && speechLimits.preload && !previewing && nextText) {
          void requestedAudio(engine, voice.id, nextText).catch(() => {});
        }
      }
    } catch (cause) {
      if (epoch === speakEpoch) fail(cause);
    }
  }

  async function toggle() {
    if (wanting) {
      wanting = false;
      playing = false;
      if (utterance) window.speechSynthesis?.pause();
      audio.pause();
      return;
    }
    wanting = true;
    if (utterance && window.speechSynthesis?.paused) {
      window.speechSynthesis.resume();
      playing = true;
    } else if (url && !audio.ended && !waiting) {
      try { await audio.play(); } catch (cause) { fail(cause); }
    } else if (!loading && !waiting) await speak();
  }

  async function pauseBetweenSegments() {
    const epoch = speakEpoch;
    waiting = true;
    await new Promise(resolve => setTimeout(resolve, segmentPause));
    if (epoch !== speakEpoch) return false;
    waiting = false;
    return wanting;
  }

  async function ended() {
    if (!session) return;
    if (previewing) {
      previewing = false;
      wanting = false;
      resetAudio();
      return;
    }
    playing = false;
    if (position + 1 < segments.length) {
      position += 1;
      if (wanting && await pauseBetweenSegments()) await speak();
      return;
    }
    if (finishChapters !== undefined && --finishChapters <= 0) {
      finishTimer();
    } else if (prefs.next && index + 1 < session.total && wanting) {
      if (await pauseBetweenSegments()) await jump(index + 1);
    } else {
      resetAudio();
      wanting = false;
      clearTimer();
    }
  }

  async function jump(next: number) {
    const book = session;
    if (!book || jumping || next < 0 || next >= book.total || next === index) return;
    previewing = false;
    discardPrepared();
    const epoch = resetAudio();
    loading = true;
    jumping = true;
    issue = '';
    try {
      const found = await book.load(next);
      if (epoch !== speakEpoch || book !== session) return;
      prepareChapter(found);
      index = next;
      chapter = found;
      jumping = false;
      loading = false;
      if (wanting) await speak();
    } catch (cause) {
      if (epoch === speakEpoch) fail(cause);
    } finally {
      if (epoch === speakEpoch) jumping = false;
    }
  }

  async function loadEngines() {
    await Promise.all([
      vbookGetSnapshot().then(snapshot => { engines = snapshot.installed.filter(item => item.ext_type === 'tts'); }),
      offlineTtsStatus().then(status => { offline = status; }),
    ]);
  }

  async function openSettings() {
    quickPanel = undefined;
    configuration = !configuration;
    if (!configuration) return;
    try {
      await loadEngines();
      await loadVoices();
    } catch (cause) { issue = String(cause); }
  }

  async function loadVoices() {
    const epoch = ++engineEpoch;
    voices = [];
    voiceLoading = prefs.engine !== 'system';
    try {
      if (voiceLoading) {
        const found = await availableVoices(prefs.engine);
        if (epoch === engineEpoch) voices = found;
      }
    } catch (cause) {
      if (epoch === engineEpoch) issue = String(cause);
    } finally {
      if (epoch === engineEpoch) voiceLoading = false;
    }
  }

  function engineChanged(event: Event) {
    updatePref({ engine: (event.currentTarget as HTMLSelectElement).value, voice: '' }, !jumping, !jumping);
    void loadVoices();
  }

  function moveMini(event: PointerEvent) {
    if (!drag || !mini) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5 && !ignoreClick) return;
    ignoreClick = true;
    const tray = inBrowser ? browserTray?.getBoundingClientRect() : undefined;
    const right = window.innerWidth - mini.offsetWidth - 8;
    const mobileDock = matchMedia('(max-width: 760px)').matches ? 68 : 0;
    const bottom = window.innerHeight - mini.offsetHeight - mobileDock - 8;
    point = {
      x: Math.max(8, Math.min(right, event.clientX - drag.dx)),
      y: tray ? tray.top + 2 : Math.max(8, Math.min(bottom, event.clientY - drag.dy)),
    };
  }
</script>

<audio bind:this={audio} onended={() => { if (url) void ended(); }} onplaying={() => { if (url) { started = true; playing = wanting; } }}
  onpause={() => { if (url) playing = false; }} onerror={() => { if (url && audio.error) fail('Không phát được âm thanh từ công cụ đọc.'); }}></audio>

{#if session && !expanded}
  {#if inBrowser}<div class="browser-listen-tray" bind:this={browserTray}></div>{/if}
  <button type="button" bind:this={mini} class="listen-mini" class:playing title="Mở trình nghe" aria-label="Mở trình nghe"
    style:left={point ? Math.max(8, Math.min(window.innerWidth - 62, point.x)) + 'px' : undefined}
    style:top={point && !inBrowser ? Math.max(8, Math.min(window.innerHeight - 65, point.y)) + 'px' : undefined}
    onpointerdown={event => {
      ignoreClick = false;
      const rect = event.currentTarget.getBoundingClientRect();
      drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top, startX: event.clientX, startY: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onpointermove={moveMini} onpointerup={() => { drag = undefined; }}
    onpointercancel={() => { drag = undefined; ignoreClick = false; }}
    onclick={() => { if (!ignoreClick) void expand(); ignoreClick = false; }}>
    <StudioIcon name="headphones" size={24} />
  </button>
{/if}

<dialog class="listen-player" bind:this={player} aria-label="Nghe truyện" oncancel={event => { event.preventDefault(); minimize(); }}>
  {#if session}
    <header>
      <span class="player-heading"><StudioIcon name="headphones" size={19} />Nghe truyện</span>
      <button type="button" class="studio-icon-btn" title="Hẹn giờ dừng" aria-label="Hẹn giờ dừng" aria-expanded={quickPanel === 'timer'}
        class:quick-active={!!deadline || !!finishChapters} onclick={() => openQuickPanel('timer')}><StudioIcon name="clock" size={19} /></button>
      <button type="button" class="studio-icon-btn" title="Từ thay thế" aria-label="Từ thay thế" aria-expanded={quickPanel === 'rules'}
        onclick={() => openQuickPanel('rules')}><StudioIcon name="swap" size={19} /></button>
      <button type="button" class="studio-icon-btn" title="Cài đặt giọng đọc" aria-label="Cài đặt giọng đọc" aria-expanded={configuration} onclick={openSettings}><StudioIcon name="settings" /></button>
      <button type="button" class="studio-icon-btn" title="Thu nhỏ" aria-label="Thu nhỏ" onclick={minimize}><StudioIcon name="minus" /></button>
      <button type="button" class="studio-icon-btn" title="Thoát trình nghe" aria-label="Thoát trình nghe" onclick={() => listeningRequest.set(null)}><StudioIcon name="close" /></button>
    </header>

    <div class="record" class:playing>
      <BookCover title={session.title} url={session.cover} id={session.libraryId} />
      <span><StudioIcon name="headphones" size={27} /></span>
    </div>
    <div class="listen-titles"><h2 title={chapter?.title ?? ''}>{chapter?.title ?? ''}</h2><p title={session.title}>{session.title}</p></div>
    {#if configuration}
      <div class="listen-settings">
        <div class="scope-tabs" role="group" aria-label="Phạm vi cài đặt giọng đọc">
          <button type="button" aria-pressed={scope === 'common'} onclick={() => applyScope('common')}>Cài đặt chung</button>
          <button type="button" aria-pressed={scope === 'book'} onclick={() => applyScope('book')}>Riêng truyện này</button>
        </div>
        {#if scope === 'book'}
          <p class="scope-note">{usingBookPreferences ? 'Đang dùng cấu hình riêng.' : 'Đang kế thừa cài đặt chung.'}
            {#if usingBookPreferences}<button type="button" class="button subtle" onclick={() => {
              saveListeningPreferences(null, session?.bookKey); applyScope('common');
            }}>Dùng cấu hình chung</button>{/if}
          </p>
        {/if}
        <div class="voice-settings">
          <label>Công cụ đọc
            <select value={prefs.engine} onchange={engineChanged}>
              <option value="system">Giọng hệ thống · Ngoại tuyến</option>
              {#if offline?.supported || prefs.engine === aiEngine}<option value={aiEngine}>Giọng AI · Ngoại tuyến</option>{/if}
              {#each engines as item (item.id)}<option value={item.id}>{item.name} · {sourceLabels[extensionSpeechMode(item)]}</option>{/each}
            </select>
          </label>
          <label>Giọng đọc
            <select value={prefs.voice} onchange={event => updatePref({ voice: event.currentTarget.value }, false, !jumping)} disabled={voiceLoading}>
              <option value="">Tự động</option>
              {#if prefs.engine === 'system'}
                {#each systemVoices as item (item.voiceURI)}
                  <option value={item.voiceURI}>{item.name} · {item.lang} · {item.localService ? 'Ngoại tuyến' : 'Trực tuyến'}</option>
                {/each}
              {:else}
                {#each voices as item (item.id)}<option value={item.id}>{item.name}</option>{/each}
              {/if}
            </select>
          </label>
          <div class="voice-actions">
            <button type="button" class="button icon-label" disabled={jumping || voiceLoading || (prefs.engine === aiEngine && !offline?.configured)} onclick={tryVoice}>
              <StudioIcon name={previewing ? 'pause' : 'volume'} size={16} /> {previewing ? 'Dừng nghe thử' : 'Nghe thử'}
            </button>
            {#if prefs.engine === aiEngine && offline?.supported}
              <button type="button" class="button icon-label" onclick={() => { minimize(); onOfflineSettings(); }}>
                <StudioIcon name="files" size={16} /> Quản lý giọng AI
              </button>
            {/if}
            {#if selectedSource}<button type="button" class="button icon-label" onclick={openSourceSettings}>
              <StudioIcon name="settings" size={16} /> Cài đặt nguồn
            </button>{/if}
          </div>
          {#if prefs.engine === aiEngine && !offline?.configured}
            <small class="scope-note ai-note">Bật giọng đọc trong Cài đặt để dùng ngoại tuyến.</small>
          {/if}
          <label>Tốc độ · {prefs.speed.toFixed(2)}×
            <input type="range" class="studio-range" min=".65" max="2" step=".05" bind:value={prefs.speed}
              onchange={() => updatePref({ speed: prefs.speed }, false, prefs.engine === 'system')} />
          </label>
          <label>Âm lượng
            <input type="range" class="studio-range" min="0" max="1" step=".05" bind:value={prefs.volume}
              onchange={() => updatePref({ volume: prefs.volume }, false, prefs.engine === 'system')} />
          </label>
          <label>Chia nội dung
            <select value={prefs.split} onchange={event => updatePref({ split: event.currentTarget.value as ListeningPreferences['split'] }, true)}>
              <option value="paragraph">Theo đoạn</option>
              <option value="sentence">Theo câu</option>
              <option value="length">Theo độ dài</option>
            </select>
          </label>
          {#if prefs.split === 'length'}<label>Ký tự tối đa
            <input type="number" min="40" max="1000" value={prefs.limit} onchange={event => {
              const limit = speechLimit(event.currentTarget.valueAsNumber);
              event.currentTarget.value = String(limit);
              updatePref({ limit }, true);
            }} />
          </label>
          {/if}
          <label class="auto-next"><input type="checkbox" class="preference-switch" role="switch" checked={prefs.next}
            onchange={event => updatePref({ next: event.currentTarget.checked })} />Tự nghe chương sau</label>
          <label class="auto-next"><input type="checkbox" class="preference-switch" role="switch" checked={prefs.prefetch}
            onchange={event => updatePref({ prefetch: event.currentTarget.checked })} />Chuẩn bị trước đoạn kế</label>
        </div>
      </div>
    {/if}
    {#if quickPanel === 'rules'}
      <section class="listen-details" aria-label="Từ thay thế">
          <h3>Từ thay thế</h3>
          <label class="auto-next"><input type="checkbox" class="preference-switch" role="switch" checked={prefs.removeDecorations}
            onchange={event => { updatePref({ removeDecorations: event.currentTarget.checked }); refreshSpeech(); }} />Bỏ dấu trang trí và ký tự ẩn</label>
          <p class="scope-note">Để trống ô thay thế để trình nghe bỏ qua từ đó.</p>
          <div class="rule-list">
            {#each ruleDraft as rule, i (rule)}
              <div class="speech-rule">
                <input aria-label={'Từ gốc ' + (i + 1)} placeholder="Từ gốc" maxlength={speechRuleLength} bind:value={rule.from} />
                <input aria-label={'Thay thế ' + (i + 1)} placeholder="Thay bằng" maxlength={speechRuleLength} bind:value={rule.to} />
                <button type="button" class="studio-icon-btn" aria-label={'Bỏ quy tắc ' + (i + 1)} title="Bỏ quy tắc"
                  onclick={() => { ruleDraft = ruleDraft.filter((_, j) => i !== j); }}><StudioIcon name="close" size={16} /></button>
              </div>
            {/each}
          </div>
          <div class="voice-actions">
            <button type="button" class="button icon-label" disabled={ruleDraft.length >= maxSpeechRules}
              onclick={() => { ruleDraft = [...ruleDraft, { from: '', to: '' }]; }}><StudioIcon name="plus" size={16} /> Thêm từ</button>
            <button type="button" class="button icon-label" onclick={() => {
              const replacements = ruleDraft.filter(rule => rule.from.trim()).map(rule => ({ ...rule }));
              ruleDraft = replacements.map(rule => ({ ...rule }));
              updatePref({ replacements });
              refreshSpeech();
            }}><StudioIcon name="save" size={16} /> Lưu từ thay thế</button>
          </div>
      </section>
    {:else if quickPanel === 'timer'}
      <section class="listen-details" aria-label="Hẹn giờ dừng">
          <h3>Hẹn giờ dừng</h3>
          <div class="timer-fields">
            <label>Cách hẹn
              <select aria-label="Cách hẹn giờ" bind:value={timerDraft.type}>
                <option value="time">Theo thời gian</option>
                <option value="chapter">Theo số chương</option>
              </select>
            </label>
            {#if timerDraft.type === 'time'}
              <label>Số phút
                <input type="number" inputmode="numeric" bind:value={timerDraft.minutes}
                  aria-label="Số phút" min="1" max="240" />
              </label>
            {:else}
              <label>Số chương
                <input type="number" inputmode="numeric" bind:value={timerDraft.chapters}
                  aria-label="Số chương" min="1" max="50" />
              </label>
            {/if}
          </div>
          <div class="timer-actions">
            <button class="button primary icon-label" type="button" onclick={armTimer}>
              <StudioIcon name="clock" size={16} /> Đặt hẹn
            </button>
            {#if deadline || finishChapters}<button class="button subtle" type="button" onclick={clearTimer}>Hủy hẹn</button>{/if}
          </div>
          <label class="auto-next timer-auto"><input type="checkbox" class="preference-switch" role="switch" checked={timerDraft.automatic}
            onchange={event => saveTimer(event.currentTarget.checked)} />Tự hẹn mỗi khi bắt đầu nghe</label>
      </section>
    {/if}
    {#if timerLabel}<p class="timer-label" role={timerNotice ? "status" : "timer"}>{timerLabel}</p>{/if}
    {#if issue}<p class="notice error" role="alert">{issue}</p>{/if}
    <div class="listen-progress">
      <input type="range" class="studio-range" min="0" max={Math.max(0, segments.length - 1)} bind:value={position}
        aria-label="Vị trí đoạn đọc" disabled={loading || segments.length <= 1}
        style:--range-fill={Math.round((position + 1) * 100 / Math.max(1, segments.length)) + '%'}
        onchange={() => { previewing = false; discardPrepared(); resetAudio(); if (wanting) void speak(); }} />
      <small>{segments.length ? position + 1 : 0} / {segments.length} đoạn</small>
    </div>
    <div class="listen-controls">
      <button type="button" class="studio-icon-btn" title="Chương trước" aria-label="Chương trước" disabled={jumping || index <= 0} onclick={() => jump(index - 1)}><StudioIcon name="skipback" size={22} /></button>
      <button type="button" class="button primary listen-toggle" aria-label={wanting ? 'Tạm dừng' : 'Tiếp tục'} title={wanting ? 'Tạm dừng' : 'Tiếp tục'} disabled={!segments.length} onclick={toggle}>
        {#if wanting && loading}<span class="reader-spinner" aria-label="Đang chuẩn bị âm thanh"></span>{:else}<StudioIcon name={wanting ? 'pause' : 'play'} size={24} />{/if}
      </button>
      <button type="button" class="studio-icon-btn" title="Chương sau" aria-label="Chương sau" disabled={jumping || index + 1 >= session.total} onclick={() => jump(index + 1)}><StudioIcon name="skipnext" size={22} /></button>
    </div>
  {/if}
</dialog>

<style>
  .listen-player { width: min(95vw, 410px); max-height: 91dvh; }
  .listen-player:has(.listen-settings) { width: min(95vw, 545px); }
  .listen-player:has(.listen-settings) .record { width: 64px; margin-block: 4px 6px; }
  .listen-player:has(.listen-settings) .record > span { display: none; }
  .scope-tabs, .voice-actions, .timer-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .scope-tabs { padding: 4px; background: var(--inset); border-radius: var(--radius-md); }
  .scope-tabs button { flex: 1; min-height: 38px; border-color: transparent; background: transparent; }
  .scope-tabs button[aria-pressed='true'] { background: var(--sheet); color: var(--accent); border-color: var(--line); }
  .scope-note, .timer-label { font-size: .84rem; color: var(--muted); margin: 6px 0; }
  .timer-label { text-align: center; color: var(--accent); }
  .voice-actions { grid-column: 1 / -1; }
  .ai-note { grid-column: 1 / -1; margin: 0; }
  .voice-actions .button { font-size: .84rem; }
  .listen-details { background: var(--inset); border-radius: var(--radius-md); padding: 10px; margin-block: 10px; }
  .listen-details h3 { font-size: .92rem; margin: 0 0 8px; }
  .timer-auto { margin-block-start: 10px; }
  .timer-label { font-variant-numeric: tabular-nums; }
  header button[aria-expanded='true'], .quick-active { color: var(--accent); background: var(--selection); }
  .rule-list { max-height: min(30vh, 230px); overflow-y: auto; }
  .speech-rule { display: grid; gap: 5px; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; margin-block-end: 5px; }
  .speech-rule input { min-width: 0; }
  .timer-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr)); gap: 8px; }
  .timer-fields label { display: grid; gap: 4px; min-width: 0; }
  .timer-fields :is(input, select) { box-sizing: border-box; min-width: 0; width: 100%; min-height: 42px; }
  .timer-fields input { font: inherit; font-variant-numeric: tabular-nums; }
  .timer-actions { margin-block-start: 8px; }

  header, .player-heading, .listen-progress, .listen-controls, .auto-next { display: flex; align-items: center; gap: 6px; }
  .player-heading { margin-inline-end: auto; color: var(--accent); font-weight: 650; }
  .record { display: grid; place-items: center; position: relative; width: 128px; aspect-ratio: 1; margin: 10px auto 12px; border-radius: 50%; overflow: hidden; border: 3px solid var(--line-strong); background: var(--inset); }
  .record :global(.reader-cover) { display: grid !important; width: 100%; aspect-ratio: 1; border-radius: 50%; }
  .record > span { position: absolute; inset: 37%; display: grid; place-items: center; border-radius: 50%; background: var(--sheet); color: var(--accent); }
  .record { animation: spin 18s linear infinite paused; }
  .record.playing { animation-play-state: running; }
  @keyframes spin { to { transform: rotate(1turn); } }
  :global([data-motion='none']) .record.playing { animation: none; }
  @media (prefers-reduced-motion: reduce) { .record.playing { animation: none; } }
  .listen-titles { text-align: center; }
  .listen-titles :is(h2,p) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .listen-titles p, .listen-progress small { color: var(--muted); }
  .voice-settings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; background: var(--inset); border-radius: var(--radius-md); padding: 9px; margin-block: 8px; }
  .voice-settings label:not(.auto-next) { display: grid; gap: 4px; min-width: 0; font-size: .9rem; }
  .voice-settings select { width: 100%; min-width: 0; }
  .auto-next { grid-column: 1 / -1; }
  .listen-progress { margin-block: 12px; }
  input[type='range'] { flex: 1; min-width: 0; width: 100%; }
  .listen-progress small { flex-shrink: 0; }
  .listen-controls { justify-content: center; gap: 15px; }
  .listen-toggle { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; padding: 0; }
  .listen-mini { position: fixed; z-index: 55; bottom: calc(var(--studio-dock, 0px) + 10px); right: 14px; width: 49px; height: 49px; display: grid; place-items: center; touch-action: none; border-radius: 50%; background: var(--sheet); color: var(--accent); border: 1px solid var(--line-strong); box-shadow: 0 4px 14px #0003; }
  .listen-mini.playing { background: var(--accent); color: var(--accent-ink); }
  .browser-listen-tray { position: fixed; z-index: 54; bottom: var(--studio-dock, 0px); inset-inline: 0; height: 62px; pointer-events: none; }
</style>
