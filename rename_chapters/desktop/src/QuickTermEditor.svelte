<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import { notifyQuickDictionaryChanged } from './reader-translation';
  import { editQuickTranslateEntry, quickTranslateAuthors, quickTranslateText } from './studio';

  let dialog: HTMLDialogElement;
  const id = $props.id();
  let book = $state('');
  let onSaved: (() => void) | undefined;
  let source = $state('');
  let meaning = $state('');
  let kind = $state('names');
  let scope = $state('book');
  let suggestions = $state<string[]>([]);
  let busy = $state(false);
  let error = $state('');

  export function open(bookKey: string, selected: string, saved: () => void) {
    book = bookKey;
    onSaved = saved;
    const text = selected.trim();
    const original = /\p{Script=Han}/u.test(text);
    source = original ? text.slice(0, 80) : '';
    meaning = original ? '' : text.slice(0, 400);
    kind = 'names';
    scope = book ? 'book' : 'all';
    suggestions = [];
    error = '';
    dialog.showModal();
    if (source) void lookup();
  }

  async function lookup() {
    const text = source.trim();
    if (!text || busy) return;
    busy = true;
    error = '';
    try {
      const [qt, [hanviet]] = await Promise.all([
        quickTranslateText(text, book).catch(() => ''),
        quickTranslateAuthors([text]),
      ]);
      if (source.trim() === text && dialog.open) {
        suggestions = [...new Set([qt, hanviet].filter(value => value?.trim() && value !== text))];
        if (!meaning) meaning = suggestions[0] ?? '';
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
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
    if (busy || !source.trim() || !meaning.trim()) return;
    busy = true;
    error = '';
    try {
      await editQuickTranslateEntry(kind, source, meaning, scope === 'book' ? book : undefined);
      notifyQuickDictionaryChanged();
      dialog.close();
      onSaved?.();
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} class="term-editor" aria-labelledby={id}>
  <header>
    <h2 {id}>Sửa tên và từ khóa QT</h2>
    <button class="studio-icon-btn" type="button" aria-label="Đóng" title="Đóng" onclick={() => dialog.close()}><StudioIcon name="close" /></button>
  </header>
  <form onsubmit={save}>
    <div class="source-field">
      <label>Nguyên văn <input required maxlength="80" bind:value={source} oninput={() => { suggestions = []; }} /></label>
      <button class="button icon-label" type="button" disabled={!source.trim() || busy} onclick={lookup}><StudioIcon name="search" size={16} /> Tra nghĩa</button>
    </div>
    {#if suggestions.length}
      <div class="choices" aria-label="Nghĩa gợi ý">
        {#each suggestions as suggestion}
          <button class="button subtle" type="button" onclick={() => { meaning = suggestion; }}>{suggestion}</button>
        {/each}
      </div>
    {/if}
    <label>Nghĩa <input required maxlength="400" bind:value={meaning} /></label>
    <div class="choices" aria-label="Kiểu viết hoa">
      {#each [['aa', 'Viết thường'], ['Aa', 'Viết hoa đầu câu'], ['Aa Aa', 'Viết hoa đầu từng từ'], ['AA', 'Viết hoa toàn bộ']] as [style, name]}
        <button class="button subtle" type="button" title={name} aria-label={name} onclick={() => setCase(style)}>{style}</button>
      {/each}
    </div>
    <div class="options">
      <label>Nhóm
        <select bind:value={kind}><option value="names">Tên riêng</option><option value="phrases">Việt Phrase</option><option value="rules">Rule · Luật nhân</option></select>
      </label>
      <label>Áp dụng
        <select bind:value={scope}>{#if book}<option value="book">Truyện này</option>{/if}<option value="all">Mọi truyện</option></select>
      </label>
    </div>
    {#if kind === 'rules'}<small>Dùng <code>{'{0}'}</code> cho phần thay đổi trong mẫu và nghĩa.</small>{/if}
    {#if error}<p class="notice error" role="alert">{error}</p>{/if}
    <footer class="dialog-actions">
      <button class="button" type="button" onclick={() => dialog.close()}>Hủy</button>
      <button class="button primary" type="submit" disabled={busy || !source.trim() || !meaning.trim()}>Lưu</button>
    </footer>
  </form>
</dialog>

<style>
  .term-editor { width: min(94vw, 470px); max-height: min(88dvh, 620px); }
  header { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-block-end: 9px; }
  h2 { font-size: 1.12rem; margin: 0; }
  form, label { display: grid; gap: 6px; min-width: 0; }
  form { gap: 13px; }
  input, select { min-width: 0; width: 100%; }
  .source-field { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: end; }
  .choices { display: flex; flex-wrap: wrap; gap: 5px; }
  .choices button { min-height: 36px; overflow-wrap: anywhere; }
  .options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
  small { color: var(--muted); }
  .notice { margin: 0; overflow-wrap: anywhere; }
</style>
