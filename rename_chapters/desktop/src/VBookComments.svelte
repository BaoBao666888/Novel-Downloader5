<script lang="ts">
  import BackButton from './BackButton.svelte';
  import Skeleton from './Skeleton.svelte';
  import { observeToast } from './toast-effect.svelte';
  import { onMount } from 'svelte';
  import { vbookSourceScreen, type VBookComment, type VBookListSource } from './studio';

  let { extensionId, source, onClose, translations = new Map(), onText }: {
    extensionId: string;
    source: VBookListSource;
    onClose: () => void;
    translations?: Map<string, string>;
    onText?: (text: string[]) => void;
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
  function avatarUrl(raw: string) {
    try {
      const parsed = new URL(raw);
      return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : undefined;
    } catch {
      return undefined;
    }
  }

  $effect(() => {
    const text = current.rows.flatMap(row => [row.name, row.description, row.content]).filter(Boolean);
    onText?.(text);
    return () => { onText?.([]); };
  });
  const displayed = (text: string) => translations.get(text) ?? text;

  observeToast("error", () => error);
</script>

<section class="comments-pane" aria-label="Bình luận">
  <div class="comment-heading">
    <h4>{history.length ? 'Phản hồi' : source.title || 'Bình luận'}</h4>
    <BackButton onclick={back} />
  </div>
  {#if error}

    <button class="mini-btn" type="button" onclick={() => load(current.next || '')} disabled={busy}>Thử lại</button>
  {:else if !current.rows.length && !busy}
    <p>Chưa có bình luận.</p>
  {/if}
  {#if busy}<Skeleton />{/if}
  {#each current.rows as row}
    <article class="comment">
      <div class="comment-avatar" aria-hidden="true">
        <span>{row.name.trim().slice(0, 1).toLocaleUpperCase('vi') || '?'}</span>
        {#if avatarUrl(row.avatar)}
          {#key row.avatar}
            <img src={avatarUrl(row.avatar)} alt="" loading="lazy" referrerpolicy="no-referrer"
              onerror={event => { event.currentTarget.setAttribute("hidden", ""); }} />
          {/key}
        {/if}
      </div>
      <div class="comment-body">
      <strong>{displayed(row.name) || 'Ẩn danh'}</strong>
      {#if row.description}<small>{displayed(row.description)}</small>{/if}
      <p>{displayed(row.content)}</p>
      {#if row.reply || row.replies.length}
        <button class="mini-btn" type="button" onclick={() => showReplies(row)} disabled={busy}>
          {Math.max(row.reply_count, row.replies.length) || ''} phản hồi
        </button>
      {/if}
      </div>
    </article>
  {/each}
  {#if current.next && !error}
    <button class="mini-btn" type="button" onclick={() => current.next && load(current.next)} disabled={busy}>Tải thêm</button>
  {/if}
</section>

<style>
  .comments-pane { display: grid; gap: 8px; margin-block: 12px; }
  .comment-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .comment { display: flex; gap: 10px; align-items: start; border-block-start: 1px solid var(--line); padding-block: 10px; }
  .comment-body { min-width: 0; overflow-wrap: anywhere; }
  .comment-avatar {
    position: relative; display: grid; place-items: center; flex: none; width: 38px; aspect-ratio: 1;
    border-radius: 50%; overflow: hidden; background: var(--sheet-elevated); color: var(--muted);
    font-weight: 650;
  }
  .comment-avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .comment small { color: var(--muted); margin-inline-start: 8px; }
  .comment p { white-space: pre-wrap; margin-block: 4px 8px; overflow-wrap: anywhere; }
  .comment-heading h4, .comments-pane > p { margin: 0; }
</style>
