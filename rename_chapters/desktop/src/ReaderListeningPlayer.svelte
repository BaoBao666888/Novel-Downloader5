<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import BookCover from './BookCover.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { vbookGetSnapshot, vbookTtsSynthesize, vbookTtsVoices, type InstalledExtension, type VBookTtsVoice } from './studio';
  import { listeningPosition, listeningRequest, listeningWindow, speechChunks, type ListenChapter, type ReaderListening, type SpeechChunk } from './reader-listening';
  import { observeReadingTime } from './reading-time.svelte';

  let { inBrowser = false }: { inBrowser?: boolean } = $props();
  const defaultPrefs = { engine: 'system', voice: '', speed: 1, volume: .85, next: true };
  const prefsKey = 'novel-studio-reading-audio';
  function loadPrefs(): typeof defaultPrefs {
    try {
      const data = JSON.parse(localStorage.getItem(prefsKey) ?? '{}');
      return {
        engine: typeof data.engine === 'string' ? data.engine : 'system',
        voice: typeof data.voice === 'string' ? data.voice : '',
        speed: Math.min(2, Math.max(.65, Number(data.speed) || 1)),
        volume: Number.isFinite(data.volume) ? Math.min(1, Math.max(0, data.volume)) : .85,
        next: data.next !== false,
      };
    } catch { return { ...defaultPrefs }; }
  }
  let prefs = $state(loadPrefs());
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
    listeningWindow.set({ active: !!session, expanded });
  });
  $effect(() => {
    try { localStorage.setItem(prefsKey, JSON.stringify(prefs)); } catch { /* Keep current settings. */ }
    if (audio) {
      audio.volume = prefs.volume;
      audio.defaultPlaybackRate = prefs.speed;
      audio.playbackRate = prefs.speed;
    }
  });
  $effect(() => {
    const chunk = segments[position];
    listeningPosition.set(session && chapter && started && chunk
      ? { anchor: chapter.anchor, text: chapter.text, start: chunk.start, end: chunk.end } : null);
  });
  observeReadingTime(() => playing ? 'listen' : undefined);

  function resetAudio() {
    ++speakEpoch;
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
    wanting = false;
    expanded = false;
    configuration = false;
    if (player?.open) player.close();
    session = null;
  }

  async function begin(request: ReaderListening) {
    resetAudio();
    session = request;
    index = request.index;
    chapter = request.current;
    segments = speechChunks(request.current.text);
    const startAt = request.startAt ?? 0;
    position = Math.max(0, segments.findIndex(segment => segment.end > startAt));
    issue = '';
    wanting = true;
    configuration = false;
    if (request.startAt === undefined) await expand();
    else if (expanded) minimize();
    if (session === request) await speak();
  }

  async function expand() {
    expanded = true;
    await tick();
    if (session && !player.open) player.showModal();
  }

  function minimize() {
    expanded = false;
    configuration = false;
    player.close();
  }

  function fail(message: unknown) {
    playing = false;
    wanting = false;
    loading = false;
    issue = String(message);
  }

  function availableVoices(engine: string) {
    const cached = engineVoices.get(engine);
    if (cached) return cached;
    const loaded = vbookTtsVoices(engine);
    engineVoices.set(engine, loaded);
    void loaded.catch(() => { engineVoices.delete(engine); });
    return loaded;
  }

  async function speak() {
    const text = segments[position]?.text;
    if (!session || !wanting) return;
    if (!text) { fail('Chương này chưa có nội dung để đọc.'); return; }
    const epoch = resetAudio();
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
      const list = await availableVoices(prefs.engine);
      if (epoch !== speakEpoch) return;
      const voice = list.find(entry => entry.id === prefs.voice) ?? list[0];
      if (!voice) throw new Error('Công cụ này chưa có giọng đọc.');
      const result = await vbookTtsSynthesize(prefs.engine, text, voice.id);
      if (epoch !== speakEpoch) return;
      const bytes = Uint8Array.from(atob(result.base64_data), char => char.charCodeAt(0));
      if (!bytes.length) throw new Error('Không có âm thanh cho đoạn này.');
      url = URL.createObjectURL(new Blob([bytes], { type: result.mime_type }));
      audio.src = url;
      if (wanting) await audio.play();
      if (epoch === speakEpoch) loading = false;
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
    } else if (url && !audio.ended) {
      try { await audio.play(); } catch (cause) { fail(cause); }
    } else if (!loading) await speak();
  }

  async function ended() {
    if (!session) return;
    if (position + 1 < segments.length) {
      position += 1;
      if (wanting) await speak();
    } else if (prefs.next && index + 1 < session.total && wanting) {
      await jump(index + 1);
    } else {
      resetAudio();
      wanting = false;
    }
  }

  async function jump(next: number) {
    const book = session;
    if (!book || jumping || next < 0 || next >= book.total || next === index) return;
    const epoch = resetAudio();
    loading = true;
    jumping = true;
    issue = '';
    try {
      const found = await book.load(next);
      if (epoch !== speakEpoch || book !== session) return;
      const chunks = speechChunks(found.text);
      if (!chunks.length) throw new Error('Chương này chưa có nội dung để đọc.');
      index = next;
      chapter = found;
      segments = chunks;
      position = 0;
      loading = false;
      if (wanting) await speak();
    } catch (cause) {
      if (epoch === speakEpoch) fail(cause);
    } finally {
      if (epoch === speakEpoch) jumping = false;
    }
  }

  async function openSettings() {
    configuration = !configuration;
    if (!configuration) return;
    try {
      engines = (await vbookGetSnapshot()).installed.filter(item => item.ext_type === 'tts');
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
    prefs.engine = (event.currentTarget as HTMLSelectElement).value;
    prefs.voice = '';
    void loadVoices();
    if (jumping) return;
    if (wanting) void speak();
    else resetAudio();
  }

  function voiceChanged() {
    if (jumping) return;
    if (wanting) void speak();
    else resetAudio();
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
      <div class="voice-settings">
        <label>Công cụ đọc
          <select value={prefs.engine} onchange={engineChanged}>
            <option value="system">Giọng hệ thống</option>
            {#each engines as item (item.id)}<option value={item.id}>{item.name}</option>{/each}
          </select>
        </label>
        <label>Giọng đọc
          <select value={prefs.voice} onchange={event => { prefs.voice = event.currentTarget.value; voiceChanged(); }} disabled={voiceLoading}>
            <option value="">Tự động</option>
            {#if prefs.engine === 'system'}
              {#each systemVoices as item (item.voiceURI)}<option value={item.voiceURI}>{item.name} · {item.lang}</option>{/each}
            {:else}
              {#each voices as item (item.id)}<option value={item.id}>{item.name}</option>{/each}
            {/if}
          </select>
        </label>
        <label>Tốc độ · {prefs.speed.toFixed(2)}×
          <input type="range" class="studio-range" min=".65" max="2" step=".05" bind:value={prefs.speed} onchange={() => { if (prefs.engine === 'system') void tick().then(voiceChanged); }} />
        </label>
        <label>Âm lượng
          <input type="range" class="studio-range" min="0" max="1" step=".05" bind:value={prefs.volume} onchange={() => { if (prefs.engine === 'system') void tick().then(voiceChanged); }} />
        </label>
        <label class="auto-next"><input type="checkbox" class="preference-switch" role="switch" bind:checked={prefs.next} />Tự nghe chương sau</label>
      </div>
    {/if}
    {#if issue}<p class="notice error" role="alert">{issue}</p>{/if}
    <div class="listen-progress">
      <input type="range" class="studio-range" min="0" max={Math.max(0, segments.length - 1)} bind:value={position}
        aria-label="Vị trí đoạn đọc" disabled={loading || segments.length <= 1}
        style:--range-fill={Math.round((position + 1) * 100 / Math.max(1, segments.length)) + '%'}
        onchange={() => { resetAudio(); if (wanting) void speak(); }} />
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
  .listen-player { width: min(95vw, 410px); max-height: 90dvh; }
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
