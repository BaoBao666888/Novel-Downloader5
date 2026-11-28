<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import { mediaTime } from './vbook-playback';
  import { cuesToWebVtt, subtitleCueId, type SubtitleCue } from './video-subtitles';
  import { exportVideoSubtitles, type VideoCaptionEdits } from './studio';
  import { toast } from './toasts';

  let { cues, current, display, edits, onSave, onSeek }: {
    cues: SubtitleCue[];
    current: number;
    display: (cue: SubtitleCue) => string;
    edits: VideoCaptionEdits;
    onSave: (value: VideoCaptionEdits) => Promise<void>;
    onSeek: (position: number) => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let editing = $state<SubtitleCue>();
  let draft = $state('');
  let search = $state('');
  let replacement = $state(false);
  let from = $state('');
  let to = $state('');
  let busy = $state(false);
  let exporting = $state(false);
  let error = $state('');
  let page = $state(0);
  const pageSize = 100;
  const filtered = $derived(search.trim() ? cues.filter(cue => (cue.text + '\n' + display(cue)).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())) : cues);
  const last = $derived(Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
  const pageItems = $derived(filtered.slice(Math.min(last, page) * pageSize, (Math.min(last, page) + 1) * pageSize));


  export function open() {
    search = '';
    editing = undefined;
    replacement = false;
    error = '';
    const index = cues.findIndex(cue => cue.end > current);
    page = Math.floor(Math.max(0, index) / pageSize);
    dialog.showModal();
  }

  async function save(next: VideoCaptionEdits) {
    busy = true;
    error = '';
    try {
      await onSave(next);
      editing = undefined;
    } catch (issue) { error = String(issue); }
    finally { busy = false; }
  }

  async function exportCues() {
    const text = cuesToWebVtt(cues, display);
    if (text === 'WEBVTT\n') return;
    exporting = true;
    try {
      if (await exportVideoSubtitles(text)) toast('success', 'Đã xuất phụ đề.');
    } catch (issue) { error = String(issue); }
    finally { exporting = false; }
  }

  function applyCue(remove: boolean) {
    if (!editing) return;
    const key = subtitleCueId(editing);
    const overrides = { ...edits.overrides };
    if (remove) delete overrides[key];
    else overrides[key] = draft;
    void save({ ...edits, overrides });
  }

  function applyReplacement(source: string, target?: string) {
    source = source.trim();
    if (!source) return;
    const replacements = { ...edits.replacements };
    if (target === undefined) delete replacements[source];
    else replacements[source] = target;
    void save({ ...edits, replacements });
    from = to = '';
  }
</script>

<dialog bind:this={dialog} class="transcript" aria-label="Lời phụ đề">
  <header>
    <h2>Lời phụ đề</h2>
    <button type="button" class="studio-icon-btn" aria-label="Xuất phụ đề hiện có" title="Xuất phụ đề hiện có (WebVTT)"
      disabled={!cues.length || exporting} onclick={exportCues}><StudioIcon name="download" size={18} /></button>
    <button type="button" class="studio-icon-btn" aria-label="Sửa từ" title="Sửa tên hoặc từ trong cả video" aria-pressed={replacement}
      onclick={() => { replacement = !replacement; editing = undefined; }}><StudioIcon name="edit" size={18} /></button>
    <button type="button" class="studio-icon-btn" aria-label="Đóng" onclick={() => dialog.close()}><StudioIcon name="close" /></button>
  </header>
  <input type="search" placeholder="Tìm lời phụ đề…" aria-label="Tìm lời phụ đề" bind:value={search} oninput={() => { page = 0; }} />
  {#if error}<p role="alert" class="notice error">{error}</p>{/if}
  {#if replacement}
    <form onsubmit={event => { event.preventDefault(); applyReplacement(from, to); }} class="replacement">
      <label>Tên hoặc cụm đang hiện <input maxlength="120" bind:value={from} required /></label>
      <label>Đổi thành <input maxlength="300" bind:value={to} /></label>
      <button type="submit" class="button primary" disabled={busy || !from.trim()}>Lưu từ</button>
    </form>
    <ul class="replacement-list">
      {#each Object.entries(edits.replacements) as [source, target] (source)}
        <li>
          <button type="button" class="button subtle" onclick={() => { from = source; to = target; }}>{source} → {target || 'Xóa'}</button>
          <button type="button" class="studio-icon-btn" aria-label={'Xóa quy tắc ' + source} disabled={busy}
            onclick={() => applyReplacement(source)}><StudioIcon name="trash" size={16} /></button>
        </li>
      {/each}
    </ul>
  {/if}
  <div class="transcript-lines">
    {#each pageItems as cue (subtitleCueId(cue))}
      {@const label = display(cue)}
      <div class="line" class:current={cue.start <= current && current < cue.end}>
        <button type="button" class="button time" title="Tua đến đây" onclick={() => onSeek(cue.start)}>{mediaTime(cue.start)}</button>
        {#if editing && subtitleCueId(editing) === subtitleCueId(cue)}
          <form class="line-editor" onsubmit={event => { event.preventDefault(); applyCue(false); }}>
            <textarea rows="2" aria-label="Lời phụ đề" maxlength="2000" bind:value={draft}></textarea>
            <div>
              <button type="button" class="button subtle" onclick={() => { editing = undefined; }}>Hủy</button>
              {#if subtitleCueId(cue) in edits.overrides}<button type="button" class="button subtle" disabled={busy} onclick={() => applyCue(true)}>Khôi phục</button>{/if}
              <button type="submit" class="button primary" disabled={busy}>Lưu câu</button>
            </div>
          </form>
        {:else}
          <div><p>{label}</p>{#if label !== cue.text}<small lang="">{cue.text}</small>{/if}</div>
          <button type="button" class="studio-icon-btn" aria-label={'Sửa câu lúc ' + mediaTime(cue.start)}
            onclick={() => { editing = cue; draft = label; replacement = false; }}><StudioIcon name="edit" size={17} /></button>
        {/if}
      </div>
    {:else}
      <p class="empty">Chưa có lời phụ đề ở đoạn này.</p>
    {/each}
  </div>
  {#if last > 0}
    <footer>
      <button type="button" class="button subtle" disabled={page === 0} onclick={() => { page = Math.max(0, page - 1); }}>Trước</button>
      <span>{Math.min(last, page) + 1} / {last + 1}</span>
      <button type="button" class="button subtle" disabled={page >= last} onclick={() => { page += 1; }}>Sau</button>
    </footer>
  {/if}
</dialog>

<style>
  .transcript { width: min(92vw, 700px); max-height: min(86dvh, 650px); }
  .transcript[open], .transcript-lines, .line-editor, label { display: grid; gap: 8px; }
  header, footer, li, .line-editor > div, .replacement { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  h2 { margin: 0; flex: 1; font-size: 1.12rem; }
  footer { justify-content: center; }
  .transcript-lines { overflow: auto; min-height: 0; gap: 0; }
  .line { display: grid; grid-template-columns: 4.4rem minmax(0, 1fr) auto; align-items: start; gap: 10px; padding: 8px 2px; border-block-end: 1px solid var(--line); }
  .line.current { background: var(--selection); }
  .line .time { font-variant-numeric: tabular-nums; padding-inline: 4px; }
  p, ul { margin: 0; }
  small { color: var(--muted); }
  .line p, small { overflow-wrap: anywhere; white-space: pre-wrap; }
  .line-editor { grid-column: 2/-1; }
  .replacement-list { max-height: 18dvh; overflow: auto; padding: 0; }
  .replacement label { flex: 1; min-width: min(100%, 140px); }
</style>
