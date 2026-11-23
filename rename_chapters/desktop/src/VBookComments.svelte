<script lang="ts">
  import Skeleton from './Skeleton.svelte';
  import ToastNotice from './ToastNotice.svelte';
  import { onMount } from 'svelte';
  import { vbookSourceScreen, type VBookComment, type VBookListSource } from './studio';

  let { extensionId, source, onClose }: {
    extensionId: string;
    source: VBookListSource;
    onClose: () => void;
  } = $props();

  type Page = { source: VBookListSource; rows: VBookComment[]; next: string | null };
  let current = $state<Page>({ source: { title: "", input: "", script: "" }, rows: [], next: null });
  let history = $state<Page[]>([]);
  let busy = $state(false);
  let error = $state('');
  let epoch = 0;

  onMount(() => {
    current = { source, rows: [], next: null };
    void load('');
    return () => { epoch += 1; };
  });

  async function load(page: string) {
    const request = ++epoch;
    busy = true;
    error = '';
    try {
      const result = await vbookSourceScreen(extensionId, { kind: 'comments', source: current.source, page });
      if (request !== epoch || result.kind !== 'comments') return;
      current = {
        source: current.source,
        rows: page ? [...current.rows, ...result.comments] : result.comments,
        next: result.next === page ? null : result.next,
      };
    } catch (cause) {
      if (request === epoch) error = String(cause);
    } finally {
      if (request === epoch) busy = false;
    }
  }

  function showReplies(row: VBookComment) {
    history = [...history, current];
    current = { source: row.reply ?? { title: '', input: '', script: '' }, rows: row.replies, next: null };
    if (row.reply) void load('');
  }

  function back() {
    epoch += 1;
    busy = false;
    error = '';
    const previous = history.at(-1);
    if (previous) {
      current = previous;
      history = history.slice(0, -1);
    } else onClose();
  }
</script>

<section class="comments-pane" aria-label="Bình luận">
  <div class="comment-heading">
    <h4>{history.length ? 'Phản hồi' : source.title || 'Bình luận'}</h4>
    <button class="mini-btn" type="button" onclick={back}>{history.length ? 'Quay lại' : 'Đóng'}</button>
  </div>
  {#if error}
    <ToastNotice kind="error" text={error} />
    <button class="mini-btn" type="button" onclick={() => load(current.next || '')} disabled={busy}>Thử lại</button>
  {:else if !current.rows.length && !busy}
    <p>Chưa có bình luận.</p>
  {/if}
  {#if busy}<Skeleton />{/if}
  {#each current.rows as row}
    <article class="comment">
      <strong>{row.name || 'Ẩn danh'}</strong>
      {#if row.description}<small>{row.description}</small>{/if}
      <p>{row.content}</p>
      {#if row.reply || row.replies.length}
        <button class="mini-btn" type="button" onclick={() => showReplies(row)} disabled={busy}>
          {Math.max(row.reply_count, row.replies.length) || ''} phản hồi
        </button>
      {/if}
    </article>
  {/each}
  {#if current.next && !error}
    <button class="mini-btn" type="button" onclick={() => current.next && load(current.next)} disabled={busy}>Tải thêm</button>
  {/if}
</section>

<style>
  .comments-pane { display: grid; gap: 8px; margin-block: 12px; }
  .comment-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .comment { border-block-start: 1px solid var(--line); padding-block: 8px; }
  .comment small { color: var(--muted); margin-inline-start: 8px; }
  .comment p { white-space: pre-wrap; margin-block: 4px 8px; overflow-wrap: anywhere; }
  .comment-heading h4, .comments-pane > p { margin: 0; }
</style>
