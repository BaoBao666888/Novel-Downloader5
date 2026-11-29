<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import { dichNgayNamesChanged, notifyQuickDictionaryChanged } from './reader-translation';
  import { dichNgayNameSuggestions, editQuickTranslateEntry, editReaderDichNgayName, type QuickSelectionMatch, quickTranslateAuthors, quickTermMeanings } from './studio';

  import { matchReaderSelection, type ReaderSelection } from './selection';

  let dialog: HTMLDialogElement;
  const id = $props.id();
  let book = $state('');
  let onSaved: (() => void) | undefined;
  let source = $state('');
  let engine = $state<'qt' | 'dichngay'>('qt');
  let paragraph = $state('');
  let picked = $state<QuickSelectionMatch | null>(null);
  let displayed = $state('');
  let translatedView = $state(false);
  let marked = $state<{ start: number; end: number }>();
  let meaning = $state('');
  let kind = $state('names');
  let scope = $state('book');
  let suggestions = $state<string[]>([]);
  let busy = $state(false);
  let updatingMeaning = $state(false);
  let lookupVersion = 0;
  let lookupTimer: ReturnType<typeof setTimeout> | undefined;
  let error = $state('');

  export function open(bookKey: string, selection: ReaderSelection | null, saved: () => void, raw: string, shown: string, mode: 'qt' | 'dichngay' = 'qt') {
    if (busy) return;
    clearTimeout(lookupTimer);
    lookupVersion += 1;
    updatingMeaning = false;
    const within = selection?.within;
    const translated = raw !== shown;
    book = bookKey;
    onSaved = saved;
    const text = selection?.text.trim() ?? '';
    engine = mode;
    translatedView = translated;
    paragraph = '';
    picked = null;
    displayed = within?.shown ?? '';
    marked = within;
    const original = !translated && /\p{Script=Han}/u.test(text);
    source = original ? text.slice(0, 80) : '';
    meaning = original ? '' : text.slice(0, 400);
    kind = 'names';
    scope = book ? 'book' : 'all';
    suggestions = [];
    error = '';
    dialog.showModal();
    if (source) void lookup();
    else if (translated && selection) void matchSelection(selection, raw, shown);
  }

  function clip(value: string, start: number, end?: number) {
    return [...value].slice(start, end).join('');
  }

  async function matchSelection(selection: ReaderSelection, raw: string, shown: string) {
    busy = true;
    try {
      const { context, match } = await matchReaderSelection(selection, raw, shown, book, engine);
      if (!dialog.open) return;
      if (context) {
        paragraph = context.source;
        displayed = context.displayed;
        marked = context.range;
      }
      picked = match;
      if (picked) {
        source = clip(paragraph, picked.source_start, picked.source_end);
        meaning = clip(displayed, picked.target_start, picked.target_end);
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
    }
    if (picked && source) void lookup();
  }

  function adjustSource(edge: 'start' | 'end', delta: number) {
    if (!picked) return;
    const size = [...paragraph].length;
    const start = edge === 'start' ? picked.source_start + delta : picked.source_start;
    const end = edge === 'end' ? picked.source_end + delta : picked.source_end;
    if (start < 0 || end > size || end <= start || end - start > 80) return;
    picked = { ...picked, source_start: start, source_end: end };
    source = clip(paragraph, start, end).trim();
    suggestions = [];
    scheduleLookup();
  }

  function scheduleLookup() {
    clearTimeout(lookupTimer);
    lookupVersion += 1;
    suggestions = [];
    if (!source.trim()) { meaning = ''; updatingMeaning = false; return; }
    const draft = meaning;
    updatingMeaning = true;
    lookupTimer = setTimeout(() => void lookup(true, draft), 180);
  }

  async function lookup(updateMeaning = false, initialMeaning = meaning) {
    const text = source.trim();
    if (!text || busy) return;
    const revision = ++lookupVersion;
    error = '';
    try {
      const [terms, readings] = await Promise.all([
        engine === 'qt' ? quickTermMeanings(text, book) : Promise.resolve([]),
        engine === 'qt' ? quickTranslateAuthors([text]) : dichNgayNameSuggestions(text),
      ]);
      if (lookupVersion !== revision || source.trim() !== text || !dialog.open) return;
      suggestions = [...new Set([...terms, ...readings].filter(value => value?.trim() && value !== text))];
      if (meaning === initialMeaning && (updateMeaning || !meaning)) {
        meaning = engine === 'qt' ? terms[0] ?? '' : suggestions[0] ?? '';
      }
    } catch (cause) {
      if (lookupVersion === revision && dialog.open) error = String(cause);
    } finally {
      if (lookupVersion === revision) updatingMeaning = false;
    }
  }

  function setCase(style: string) {
    const lower = meaning.toLocaleLowerCase('vi');
    if (style === 'aa') meaning = lower;
    if (style === 'Aa') meaning = lower.replace(/\p{L}/u, char => char.toLocaleUpperCase('vi'));
    if (style === 'Aa Aa') meaning = lower.replace(/(^|[^\p{L}])(\p{L})/gu, (_, prefix, char) => prefix + char.toLocaleUpperCase('vi'));
    if (style === 'AA') meaning = meaning.toLocaleUpperCase('vi');
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (busy || updatingMeaning || !source.trim() || (engine === 'dichngay' || kind === 'rules') && !meaning.trim()) return;
    busy = true;
    error = '';
    try {
      const key = scope === 'book' ? book : undefined;
      if (engine === 'qt') {
        await editQuickTranslateEntry(kind, source, meaning, key);
        notifyQuickDictionaryChanged();
      } else {
        await editReaderDichNgayName(source, meaning, key);
        dichNgayNamesChanged.update(value => value + 1);
      }
      dialog.close();
      onSaved?.();
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} class="term-editor" aria-labelledby={id} oncancel={event => { if (busy) event.preventDefault(); }}>
  <header>
    <h2 {id}>Sửa tên · {engine === 'qt' ? 'QT' : 'Dịch Ngay'}</h2>
    <button class="studio-icon-btn" type="button" aria-label="Đóng" title="Đóng" disabled={busy} onclick={() => dialog.close()}><StudioIcon name="close" /></button>
  </header>
  <form onsubmit={save}>
    {#if paragraph || displayed}
      <div class="selection-preview">
        {#if paragraph}<div class="passage"><span class="lang-mark">原</span>
          <p class="original-paragraph" title="Đoạn gốc">{#if picked}{@render highlight(paragraph, picked.source_start, picked.source_end)}{:else}{paragraph}{/if}</p>
        </div>{/if}
        {#if displayed}<div class="passage"><span class="lang-mark">{translatedView ? 'VI' : '原'}</span>
          <p title={translatedView ? 'Đoạn dịch' : 'Đoạn gốc'}>{@render highlight(displayed, picked?.target_start ?? marked?.start ?? 0, picked?.target_end ?? marked?.end ?? 0)}</p>
        </div>{/if}
      </div>
      {#if picked}
        <div class="range-actions" aria-label="Điều chỉnh cụm gốc">
          <button class="button subtle" type="button" title="Mở rộng bên trái" aria-label="Mở rộng cụm gốc bên trái" onclick={() => adjustSource('start', -1)}>＋ ‹</button>
          <button class="button subtle" type="button" title="Thu gọn bên trái" aria-label="Thu gọn cụm gốc bên trái" onclick={() => adjustSource('start', 1)}>− ‹</button>
          <button class="button subtle" type="button" title="Thu gọn bên phải" aria-label="Thu gọn cụm gốc bên phải" onclick={() => adjustSource('end', -1)}>› −</button>
          <button class="button subtle" type="button" title="Mở rộng bên phải" aria-label="Mở rộng cụm gốc bên phải" onclick={() => adjustSource('end', 1)}>› ＋</button>
        </div>
      {:else if paragraph}
        <button class="button subtle use-selection" type="button" onpointerdown={event => event.preventDefault()} onclick={() => {
          const selection = window.getSelection();
          const node = selection?.anchorNode?.parentElement?.closest('.original-paragraph');
          if (node && selection?.focusNode && node.contains(selection.focusNode)) {
            source = clip(selection.toString().trim(), 0, 80);
            scheduleLookup();
          }
        }}>Dùng cụm gốc đã tô</button>
      {/if}
    {/if}
    <div class="source-field">
      <label>Nguyên văn <input required maxlength="80" bind:value={source} oninput={event => { source = event.currentTarget.value; picked = null; scheduleLookup(); }} /></label>
      <button class="studio-icon-btn lookup" type="button" title="Tra nghĩa" aria-label="Tra nghĩa" disabled={!source.trim() || busy || updatingMeaning} onclick={() => void lookup()}><StudioIcon name="search" size={18} /></button>
    </div>
    {#if suggestions.length}
      <div class="choices" aria-label="Nghĩa gợi ý">
        {#each suggestions as suggestion}
          <button class="button subtle" type="button" onclick={() => { meaning = suggestion; }}>{suggestion}</button>
        {/each}
      </div>
    {/if}
    <label>{engine === 'qt' ? 'Nghĩa mới' : 'Tên dịch'} <input required={engine === 'dichngay' || kind === 'rules'} maxlength="400" bind:value={meaning} /></label>
    <div class="choices" aria-label="Kiểu viết hoa">
      {#each [['aa', 'Viết thường'], ['Aa', 'Viết hoa đầu câu'], ['Aa Aa', 'Viết hoa đầu từng từ'], ['AA', 'Viết hoa toàn bộ']] as [style, name]}
        <button class="button subtle" type="button" title={name} aria-label={name} onclick={() => setCase(style)}>{style}</button>
      {/each}
    </div>
    <div class="options">
      {#if engine === 'qt'}<label>Nhóm
        <select bind:value={kind}><option value="names">Tên riêng</option><option value="phrases">Việt Phrase</option><option value="rules">Rule · Luật nhân</option></select>
      </label>{/if}
      <label>Áp dụng
        <select bind:value={scope}>{#if book}<option value="book">Truyện này</option>{/if}<option value="all">Mọi truyện</option></select>
      </label>
    </div>
    {#if engine === 'qt' && kind !== 'rules' && !meaning.trim()}<small>Để trống để ẩn từ này khi dịch.</small>{/if}
    {#if kind === 'rules'}<small>Dùng <code>{'{0}'}</code> cho phần thay đổi trong mẫu và nghĩa.</small>{/if}
    {#if error}<p class="notice error" role="alert">{error}</p>
    {:else if translatedView && !busy && !source}<small>Chưa ghép được cụm gốc. Bạn có thể tô lại hoặc nhập nguyên văn.</small>{/if}
    <footer class="dialog-actions">
      <button class="button" type="button" disabled={busy} onclick={() => dialog.close()}>Hủy</button>
      <button class="button primary icon-label" type="submit" disabled={busy || updatingMeaning || !source.trim() || (engine === 'dichngay' || kind === 'rules') && !meaning.trim()}><StudioIcon name="save" size={17} /> Lưu</button>
    </footer>
  </form>
</dialog>

{#snippet highlight(value: string, start: number, end: number)}
  {clip(value, Math.max(0, start - 38), start)}<mark>{clip(value, start, end)}</mark>{clip(value, end, end + 38)}
{/snippet}

<style>
  .term-editor { width: min(94vw, 500px); max-height: min(88dvh, 620px); }
  header { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-block-end: 9px; }
  h2 { font-size: 1.12rem; margin: 0; }
  form, label { display: grid; gap: 6px; min-width: 0; }
  form { gap: 10px; }
  label { margin: 0; margin-block-start: 0; font-size: .86rem; }
  .dialog-actions { margin-top: 4px; }
  .range-actions button { border-radius: 7px; }
  input, select { min-width: 0; width: 100%; }
  .source-field { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: end; }
  .choices { display: flex; flex-wrap: wrap; gap: 5px; }
  .choices button { min-height: 36px; overflow-wrap: anywhere; }
  .options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
  small { color: var(--muted); }
  .selection-preview { background: var(--inset); border-radius: var(--radius-md); border: 1px solid var(--line); }
  .passage { display: grid; grid-template-columns: 29px minmax(0, 1fr); align-items: start; gap: 8px; padding: 10px; }
  .passage + .passage { border-top: 1px solid var(--line); }
  .passage p { min-width: 0; line-height: 1.65; max-height: 5em; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
  .lang-mark { display: grid; place-items: center; min-height: 26px; border-radius: 6px; font-size: .8rem; color: var(--muted); background: var(--sheet); }
  mark { padding: 2px 3px; border-radius: 4px; color: var(--accent-ink); background: var(--accent); font-weight: 650; }
  .range-actions { display: flex; gap: 4px; justify-content: flex-end; margin-top: -4px; }
  .range-actions button { min-height: 32px; padding-inline: 8px; }
  .use-selection { justify-self: start; }
  .lookup { border: 1px solid var(--line); }
  .notice { margin: 0; overflow-wrap: anywhere; }
</style>
