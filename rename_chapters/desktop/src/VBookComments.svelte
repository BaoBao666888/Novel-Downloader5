<script lang="ts">
  import BackButton from './BackButton.svelte';
  import Skeleton from './Skeleton.svelte';
  import { onMount } from 'svelte';
  import { vbookSourceScreen, type VBookComment, type VBookListSource } from './studio';

  let { extensionId, source, onClose, translations = new Map(), onText }: {
    extensionId: string;
    source: VBookListSource;
    onClose: () => void;
    translations?: Map<string, string>;
    onText?: (text: string[]) => void;
  } = $props();

  type Thread = {
    source: VBookListSource | null;
    rows: VBookComment[];
    next: string | null;
    requested?: string;
    open: boolean;
    busy: boolean;
    failed: boolean;
  };
  let threads = $state<Record<string, Thread>>({});
  let expanded = $state<Record<string, boolean>>({});
  let mounted = true;
  const loadingThread = (source: VBookListSource | null, rows: VBookComment[] = []): Thread =>
    ({ source, rows, next: null, open: true, busy: false, failed: false });

  onMount(() => {
    threads.root = loadingThread(source);
    void load('root', '');
    return () => { mounted = false; onText?.([]); };
  });

  async function load(key: string, page: string) {
    const thread = threads[key];
    if (!thread?.source || thread.busy) return;
    thread.busy = true;
    thread.failed = false;
    thread.requested = page;
    try {
      const result = await vbookSourceScreen(extensionId, { kind: 'comments', source: thread.source, page });
      if (!mounted || threads[key] !== thread || result.kind !== 'comments') return;
      const seen = new Set(thread.rows.map(row => JSON.stringify([row.name, row.content, row.description])));
      const unique = result.comments.filter(row => {
        const identity = JSON.stringify([row.name, row.content, row.description]);
        if (seen.has(identity)) return false;
        seen.add(identity);
        return true;
      });
      thread.rows.push(...unique);
      thread.next = result.next === page ? null : result.next;
    } catch {
      if (mounted) thread.failed = true;
    } finally {
      if (mounted) thread.busy = false;
    }
  }

  function toggleReplies(key: string, row: VBookComment) {
    const thread = threads[key];
    if (thread) {
      thread.open = !thread.open;
      return;
    }
    threads[key] = loadingThread(row.reply, [...row.replies]);
    if (row.reply) void load(key, '');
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
    const text = Object.values(threads).flatMap(thread =>
      thread.rows.flatMap(row => [row.name, row.description, row.content])).filter(Boolean);
    onText?.(text);
  });
  const displayed = (text: string) => translations.get(text) ?? text;
</script>

{#snippet threadRows(thread: Thread, key: string)}
  {#each thread.rows as row, index}
    {@const child = key + '/' + index}
    {@const text = displayed(row.content)}
    {@const long = text.length > 280 || text.split('\n').length > 4}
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
        <p class:short-comment={long && !expanded[child]}>{text}</p>
        <div class="comment-actions">
          {#if long}
            <button class="mini-btn" type="button" aria-expanded={!!expanded[child]}
              onclick={() => { expanded[child] = !expanded[child]; }}>
              {expanded[child] ? 'Thu gọn' : 'Xem thêm'}
            </button>
          {/if}
          {#if row.reply || row.replies.length}
            <button class="mini-btn" type="button" aria-expanded={threads[child]?.open ?? false}
              onclick={() => toggleReplies(child, row)}>
              {threads[child]?.open ? 'Ẩn phản hồi' : (Math.max(row.reply_count, row.replies.length) + ' phản hồi').replace(/^0 /, '')}
            </button>
          {/if}
        </div>
        {#if threads[child]?.open}
          <div class="comment-replies" role="group" aria-label="Phản hồi">
            {@render threadRows(threads[child], child)}
          </div>
        {/if}
      </div>
    </article>
  {/each}
  {#if thread.busy}
    <Skeleton />
  {:else if thread.failed}
    <button class="mini-btn" type="button" onclick={() => load(key, thread.requested ?? '')}>Tải lại</button>
  {:else if thread.next}
    <button class="mini-btn" type="button" onclick={() => load(key, thread.next ?? '')}>Tải thêm</button>
  {:else if !thread.rows.length}
    <p class="empty-comments">{key === 'root' ? 'Chưa có bình luận.' : 'Chưa có phản hồi.'}</p>
  {/if}
{/snippet}

<section class="comments-pane" aria-label="Bình luận">
  <div class="comment-heading">
    <h4>{displayed(source.title) || 'Bình luận'}</h4>
    <BackButton onclick={onClose} />
  </div>
  {#if threads.root}{@render threadRows(threads.root, 'root')}{/if}
</section>

<style>
  .comments-pane { display: grid; gap: 8px; margin-block: 12px; }
  .comment-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .comment { display: flex; gap: 10px; align-items: start; border-block-start: 1px solid var(--line); padding-block: 10px; }
  .comment-body { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .comment-avatar {
    position: relative; display: grid; place-items: center; flex: none; width: 34px; aspect-ratio: 1;
    border-radius: 50%; overflow: hidden; background: var(--sheet-elevated); color: var(--muted);
    font-weight: 650;
  }
  .comment-avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .comment small { color: var(--muted); margin-inline-start: 8px; }
  .comment p { white-space: pre-wrap; margin-block: 4px 8px; overflow-wrap: anywhere; }
  .short-comment { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; overflow: hidden; }
  .comment-replies { border-inline-start: 2px solid var(--line); padding-inline-start: clamp(5px, 1.2vw, 12px); margin-block-start: 8px; }
  .comment-replies .comment-avatar { width: 26px; }
  .comment-actions { display: flex; flex-wrap: wrap; gap: 4px; }
  .comment-heading h4, .empty-comments { margin: 0; }
</style>
