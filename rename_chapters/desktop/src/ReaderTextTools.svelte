<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import { getReaderCleanup, updateReaderCleanup, type ReaderCleanupRule } from './studio';

  type Tool = 'search' | 'replace' | 'junk';
  const pages = [
    { id: 'search', name: 'Tìm nguyên văn', icon: 'search' },
    { id: 'replace', name: 'Sửa từ', icon: 'edit' },
    { id: 'junk', name: 'Xóa rác', icon: 'trash' },
  ] as const;
  const id = $props.id();
  let dialog: HTMLDialogElement;
  let book = $state('');
  let title = $state('');
  let raw = $state('');
  let rules = $state<ReaderCleanupRule[]>([]);
  let tool = $state<Tool>('search');
  let query = $state('');
  let form = $state(empty());
  let busy = $state(false);
  let issue = $state('');
  let onChanged: (() => Promise<void> | void) | undefined;

  const rows = $derived(rules.filter(row => (row.whole_line || !row.replacement) === (tool === 'junk')));
  const hits = $derived.by(() => {
    const value = query.trim().slice(0, 360);
    if (!value) return [];
    const pattern = new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
    const results: { offset: number; before: string; text: string; after: string }[] = [];
    for (const match of raw.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      results.push({ offset: start, before: raw.slice(Math.max(0, start - 42), start), text: match[0], after: raw.slice(end, end + 58) });
      if (results.length >= 100) break;
    }
    return results;
  });

  function empty(text = ''): ReaderCleanupRule {
    return { id: 0, source: text, replacement: '', whole_line: false };
  }

  export async function open(options: {
    book: string; title: string; raw: string; tool?: Tool; guess?: () => Promise<string>;
    changed: () => Promise<void> | void;
  }) {
    if (dialog.open) return;
    book = options.book;
    title = options.title;
    raw = options.raw;
    tool = options.tool ?? 'search';
    onChanged = options.changed;
    query = '';
    issue = '';
    form = empty();
    rules = [];
    dialog.showModal();
    busy = true;
    try {
      const [existing, guess] = await Promise.all([getReaderCleanup(book), options.guess?.() ?? '']);
      rules = existing;
      if (guess) {
        if (tool === 'search') query = guess;
        else form = empty(guess);
      }
    } catch (cause) {
      issue = String(cause);
    } finally {
      busy = false;
    }
  }

  function go(next: Tool) {
    tool = next;
    form = empty();
    issue = '';
  }

  async function change(rule: ReaderCleanupRule, remove = false) {
    if (busy) return;
    busy = true;
    issue = '';
    try {
      rules = await updateReaderCleanup(book, rule, remove);
      form = empty();
      await onChanged?.();
    } catch (cause) {
      issue = String(cause);
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} class="reader-text-tools" aria-labelledby={id} oncancel={event => { if (busy) event.preventDefault(); }}>
  <header>
    <div><h2 {id}>Văn bản truyện</h2><small title={title}>{title}</small></div>
    <button class="studio-icon-btn" type="button" aria-label="Đóng" disabled={busy} onclick={() => dialog.close()}><StudioIcon name="close" /></button>
  </header>
  <nav class="mode-switch" aria-label="Công cụ văn bản">
    {#each pages as page (page.id)}
      <button type="button" aria-pressed={tool === page.id} onclick={() => go(page.id)} disabled={busy}>
        <StudioIcon name={page.icon} size={16} />{page.name}
      </button>
    {/each}
  </nav>
  {#if tool === 'search'}
    <input type="search" bind:value={query} maxlength="360" placeholder="Tìm trong chương gốc…" aria-label="Tìm trong chương gốc" />
    {#if query.trim()}
      <ul class="hits" aria-label="Kết quả tìm kiếm">
        {#each hits as hit (hit.offset)}
          <li><p>{hit.before}<mark>{hit.text}</mark>{hit.after}</p></li>
        {:else}<li>Không tìm thấy trong chương.</li>{/each}
      </ul>
    {/if}
  {:else}
    <form onsubmit={event => {
      event.preventDefault();
      void change({ ...form, replacement: tool === 'junk' ? '' : form.replacement, whole_line: tool === 'junk' && form.whole_line });
    }}>
      <label>{tool === 'junk' ? 'Đoạn cần bỏ' : 'Cụm gốc'}<textarea rows="2" bind:value={form.source} maxlength="2000" required disabled={busy}></textarea></label>
      {#if tool === 'replace'}
        <label>Thay bằng <input bind:value={form.replacement} maxlength="2000" required disabled={busy} /></label>
      {:else}
        <label class="line-toggle"><input type="checkbox" class="preference-switch" role="switch" bind:checked={form.whole_line} disabled={busy} />Chỉ xóa dòng trùng khớp</label>
      {/if}
      <div class="form-actions">
        {#if form.id}<button type="button" class="button subtle" onclick={() => { form = empty(); }} disabled={busy}>Bỏ chỉnh sửa</button>{/if}
        <button type="submit" class="button primary icon-label" disabled={busy || !form.source.trim() || (tool === 'replace' && !form.replacement.trim())}><StudioIcon name="save" size={16} />Lưu</button>
      </div>
    </form>
    <ul class="rules" aria-label="Quy tắc đã lưu">
      {#each rows as row (row.id)}
        <li>
          <button type="button" class="rule" title={row.source} onclick={() => { form = { ...row }; }} disabled={busy}>
            <strong>{row.source}</strong><small>{row.whole_line ? 'Cả dòng' : row.replacement || 'Xóa đoạn'}</small>
          </button>
          <button type="button" class="studio-icon-btn" title="Gỡ quy tắc" aria-label={'Gỡ quy tắc ' + row.source} onclick={() => change(row, true)} disabled={busy}><StudioIcon name="trash" size={17} /></button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if issue}<p class="notice error" role="alert">{issue}</p>{/if}
</dialog>

<style>
  .reader-text-tools { width: min(95vw, 540px); max-height: min(89dvh, 690px); }
  header, .form-actions, .line-toggle { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  header div { min-width: 0; }
  header small, .rules small { display: block; color: var(--muted); }
  header small, .rule > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  nav { margin-block: 10px; }
  form, label { display: grid; gap: 8px; }
  textarea, input[type='search'] { width: 100%; min-width: 0; }
  .line-toggle { justify-content: start; }
  .form-actions { justify-content: flex-end; }
  .hits, .rules { padding: 0; margin-block: 8px; list-style: none; overflow: auto; max-height: min(270px, 34dvh); }
  li { border-block-end: 1px solid var(--line); padding: 6px; }
  .hits p { white-space: pre-wrap; overflow-wrap: anywhere; }
  mark { color: var(--accent-ink); background: var(--accent); padding-inline: 2px; border-radius: 3px; }
  .rules li { display: flex; align-items: center; }
  .rule { background: transparent; border: 0; color: var(--ink); min-width: 0; flex: 1; display: grid; text-align: start; padding: 6px; }
</style>
