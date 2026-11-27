<script lang="ts">
  import { tick } from 'svelte';
  import StudioIcon from './StudioIcon.svelte';
  import Skeleton from './Skeleton.svelte';
  import { loadWikiChapterEdit, saveWikiChapterEdit, type WikiChapterDraft, type WikiChapterEdit, type WikiChapterLink, type WikiWork } from './studio';
  import { toast } from './toasts';

  let { onDraft, onSaved }: {
    onDraft: (draft: WikiChapterDraft) => Promise<void>;
    onSaved: (chapterUrl: string, removedDraft: boolean) => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let titleInput = $state<HTMLInputElement>();
  let target = $state.raw<{ account: string; book: WikiWork; chapter: WikiChapterLink }>();
  let original = $state.raw<WikiChapterEdit>();
  let title = $state('');
  let content = $state('');
  let pending = $state(false);
  let error = $state('');
  let staged = $state<WikiChapterDraft>();
  let serverCopy = $state.raw<WikiChapterEdit>();
  let confirm = $state<'save' | 'discard'>();
  const dirty = $derived(!!original && (original.title !== title || original.content !== content));
  const canSave = $derived(!serverCopy && dirty && !!title.trim() && !!content.trim() && !pending);

  export function open(account: string, book: WikiWork, chapter: WikiChapterLink, draft?: WikiChapterDraft) {
    target = { account, book, chapter };
    staged = draft;
    original = draft?.original;
    serverCopy = undefined;
    title = draft?.title ?? '';
    content = draft?.content ?? '';
    confirm = undefined;
    error = '';
    dialog.showModal();
    if (!draft) void load();
  }

  async function queueDraft() {
    if (!target || !original || !canSave) return;
    pending = true;
    error = '';
    try {
      await onDraft({ chapter: target.chapter, original, title, content });
      dialog.close();
    } catch (cause) {
      error = String(cause);
    } finally {
      pending = false;
    }
  }

  async function load() {
    if (!target || pending) return;
    pending = true;
    error = '';
    try {
      original = await loadWikiChapterEdit(target.account, target.book.id, target.chapter.url);
      title = original.title;
      content = original.content;
    } catch (cause) {
      error = String(cause);
    } finally {
      pending = false;
    }
    await tick();
    titleInput?.focus();
  }

  async function compareWithServer() {
    if (!target || pending) return;
    pending = true;
    error = '';
    try {
      serverCopy = await loadWikiChapterEdit(target.account, target.book.id, target.chapter.url);
    } catch (cause) {
      error = String(cause);
    } finally {
      pending = false;
    }
  }

  function acceptServerCopy(keepDraft: boolean) {
    if (!serverCopy) return;
    original = serverCopy;
    if (!keepDraft) {
      title = serverCopy.title;
      content = serverCopy.content;
    }
    serverCopy = undefined;
  }

  function close() {
    if (pending) return;
    if (confirm) confirm = undefined;
    else if (staged ? staged.title !== title || staged.content !== content : dirty) confirm = 'discard';
    else dialog.close();
  }

  async function save() {
    if (!target || !original || !canSave || confirm !== 'save') return;
    pending = true;
    confirm = undefined;
    error = '';
    try {
      const warning = await saveWikiChapterEdit({
        account: target.account, book_id: target.book.id, chapter_url: target.chapter.url,
        revision: original.revision, title, content,
      });
      dialog.close();
      if (warning) toast('warning', warning);
      else toast('success', 'Đã lưu chương trên Wikidich.');
      onSaved(target.chapter.url, !warning);
    } catch (cause) {
      error = String(cause);
    } finally {
      pending = false;
    }
  }
</script>

<dialog class="wiki-chapter-editor" bind:this={dialog} aria-labelledby="edit-wiki-chapter-title"
  oncancel={event => { event.preventDefault(); close(); }}>
  {#if target}
    <div class="editor-sheet">
      <header>
        <div>
          <h2 id="edit-wiki-chapter-title">Sửa chương {target.chapter.number}</h2>
          <p title={target.book.title}>{target.book.title}</p>
        </div>
        <button type="button" class="studio-icon-btn" title="Đóng" aria-label="Đóng" disabled={pending}
          onclick={close}><StudioIcon name="close" size={18} /></button>
      </header>

      <div class="editor-form" aria-busy={pending}>
        {#if original}
          <label for="wiki-chapter-name">Tên chương</label>
          <input id="wiki-chapter-name" bind:this={titleInput} bind:value={title} readonly={pending || !!confirm} />
          <label for="wiki-chapter-raw">Nội dung gốc</label>
          <textarea id="wiki-chapter-raw" class="reader-scrollbar" bind:value={content} readonly={pending || !!confirm} spellcheck="false"></textarea>
        {:else if pending}
          <Skeleton variant="lines" count={9} />
        {/if}
        {#if error}
          <p role="alert" class="notice error">{error}</p>
        {/if}
        {#if original && (staged || error) && !serverCopy}
          <div><button type="button" class="button icon-label" disabled={pending || !!confirm} onclick={compareWithServer}>
            <StudioIcon name="refresh" size={16} /> Đối chiếu với Wikidich
          </button></div>
        {/if}
        {#if serverCopy}
          <section class="server-copy" aria-label="Bản hiện tại trên Wikidich">
            <strong>Bản hiện tại trên Wikidich</strong>
            <p>{serverCopy.title}</p>
            <pre class="reader-scrollbar">{serverCopy.content}</pre>
            <div class="edit-actions">
              <button type="button" class="button" onclick={() => acceptServerCopy(false)}>Dùng bản trên Wikidich</button>
              <button type="button" class="button" onclick={() => acceptServerCopy(true)}>Giữ bản đang sửa</button>
            </div>
          </section>
        {/if}
      </div>

      {#if confirm}
        <div class="edit-confirm" role="group" aria-label="Xác nhận">
          <div>
            <strong>{confirm === 'save' ? 'Lưu lên Wikidich?' : 'Bỏ bản đang sửa?'}</strong>
            <small>{confirm === 'save' ? 'Tên và nội dung gốc của chương sẽ được cập nhật.' : 'Các thay đổi trong cửa sổ này sẽ mất.'}</small>
          </div>
          <div class="edit-actions">
            <button type="button" class="button" onclick={() => { confirm = undefined; }}>Quay lại</button>
            {#if confirm === 'save'}
              <button type="button" class="button primary icon-label" onclick={save}><StudioIcon name="check" size={17} /> Lưu lên Wikidich</button>
            {:else}
              <button type="button" class="button" onclick={() => dialog.close()}>Bỏ bản sửa</button>
            {/if}
          </div>
        </div>
      {:else}
        <footer class="edit-actions">
          {#if original}
            <button type="button" class="button icon-label" disabled={!canSave} onclick={queueDraft}>
              <StudioIcon name="layers" size={17} /> {staged ? 'Cập nhật bản nháp' : 'Đưa vào đợt lưu'}
            </button>
            <button type="button" class="button icon-label primary" disabled={!canSave}
              onclick={() => { confirm = 'save'; }}><StudioIcon name="save" size={17} /> Lưu</button>
          {:else if error}
            <button type="button" class="button icon-label" onclick={load}><StudioIcon name="refresh" size={17} /> Tải lại</button>
          {/if}
        </footer>
      {/if}
    </div>
  {/if}
</dialog>

<style>
  .wiki-chapter-editor { width: min(94vw, 780px); }
  .editor-sheet { display: grid; gap: 14px; grid-template-rows: auto minmax(0, 1fr) auto; }
  header { display: flex; align-items: start; justify-content: space-between; gap: 12px; min-width: 0; }
  header div { min-width: 0; }
  h2 { margin: 0; }
  header p { margin: 3px 0 0; color: var(--muted); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .editor-form { display: grid; gap: 7px; overflow: auto; align-content: start; }
  label { font-size: .84rem; font-weight: 600; }
  input, textarea { width: 100%; }
  textarea { resize: vertical; height: clamp(180px, 48dvh, 520px); line-height: 1.6; }
  .notice { margin: 0; }
  .server-copy { display: grid; gap: 5px; padding: 10px; border: 1px solid var(--line); border-radius: var(--radius-md); }
  .server-copy p { margin: 0; }
  .server-copy pre { margin: 0; max-height: 180px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
  .edit-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: flex-end; }
  .edit-confirm { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding: 10px; border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--inset); }
  .edit-confirm small { display: block; color: var(--muted); }
  @media (max-width: 520px) {
    textarea { height: 42dvh; }
    .edit-confirm .edit-actions { width: 100%; }
  }
</style>
