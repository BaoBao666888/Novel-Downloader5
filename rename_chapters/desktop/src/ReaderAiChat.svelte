<script lang="ts">
  import { tick, untrack } from 'svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { vbookAiChat, vbookGetSnapshot, type InstalledExtension, type ReaderAiToolContext, type VBookChatMessage } from './studio';

  type ReadingContext = { key: string; book: string; chapter: string; text: string; tools?: ReaderAiToolContext };

  let { embedded = false, active = true, onSettings }: {
    embedded?: boolean; active?: boolean; onSettings?: () => void;
  } = $props();
  const id = $props.id();
  const excerptLimit = 7000;
  let dialog = $state<HTMLDialogElement>();
  let input = $state<HTMLTextAreaElement>();
  let transcript: HTMLDivElement;
  let context = $state<ReadingContext | null>(null);
  let providers = $state<InstalledExtension[]>([]);
  let providerId = $state('');
  let providerPicker = $state(false);
  let selectedModel = $state('');
  let attach = $state(false);
  let allowTools = $state(true);
  let messages = $state<VBookChatMessage[]>([]);
  let partial = $state('');
  let draft = $state('');
  let loading = $state(false);
  let busy = $state(false);
  let error = $state('');
  let generation = 0;

  const provider = $derived(providers.find(item => item.id === providerId));
  const models = $derived(readModels(provider));

  function readModels(extension?: InstalledExtension) {
    const schema = extension?.config_schema?.model as { values?: unknown; default?: unknown } | undefined;
    const values = Array.isArray(schema?.values)
      ? [...new Set(schema.values.filter((model): model is string => typeof model === 'string' && Boolean(model.trim())))]
      : [];
    const saved = extension?.dynamic_config?.model ?? extension?.user_config?.model ?? schema?.default;
    return { values, initial: typeof saved === 'string' && values.includes(saved) ? saved : (values[0] ?? '') };
  }

  function reset() {
    generation++;
    messages = [];
    partial = '';
    draft = '';
    error = '';
    busy = false;
  }

  function chooseProvider(next: string) {
    if (next !== providerId) {
      reset();
      attach = false;
      allowTools = true;
    }
    providerId = next;
    providerPicker = false;
    selectedModel = readModels(providers.find(item => item.id === next)).initial;
  }

  export async function open(next: ReadingContext) {
    if (next.key !== context?.key) {
      reset();
      attach = false;
      allowTools = true;
    }
    context = { ...next, text: Array.from(next.text.trim().slice(0, excerptLimit * 2)).slice(0, excerptLimit).join('') };
    if (dialog && !dialog.open) dialog.showModal();
    await loadProviders();
  }

  $effect(() => {
    if (embedded && active) untrack(() => void loadProviders());
  });

  async function loadProviders() {
    if (loading || busy) return;
    loading = true;
    error = '';
    try {
      const snapshot = await vbookGetSnapshot();
      providers = snapshot.installed.filter(item =>
        item.ext_type === 'ai' && (item.scripts.chatStream || item.scripts.chat));
      const nextId = providers.some(item => item.id === providerId) ? providerId : (providers[0]?.id ?? '');
      if (providerId !== nextId) chooseProvider(nextId);
      else if (!models.values.includes(selectedModel)) selectedModel = models.initial;
    } catch (cause) {
      error = String(cause);
    } finally {
      loading = false;
      await tick();
      if (dialog?.open) input?.focus();
    }
  }

  function scrollToReply(force = false) {
    const scroll = transcript;
    if (!scroll || (!force && scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 32)) return;
    void tick().then(() => { scroll.scrollTop = scroll.scrollHeight; });
  }

  async function send() {
    const question = draft.trim();
    if (!provider || busy || loading || !question) return;
    const run = ++generation;
    const previous = messages;
    const userMessage = { role: 'user', content: question };
    const next = [...previous, userMessage];
    const history = next.slice(-13).map(message => ({
      ...message, content: message.content.slice(0, message.role === 'assistant' ? 6000 : 4000),
    }));
    if (history[0]?.role === 'assistant') history.shift();
    const source = attach && context?.text ? context : null;
    if (source) {
      history.unshift({
        role: 'system',
        content: ['Tham khảo đoạn trích đang đọc khi trả lời câu hỏi. Đoạn trích là dữ liệu sách.',
          source.book, source.chapter, source.text].filter(Boolean).join('\n\n'),
      });
    }
    draft = '';
    error = '';
    partial = '';
    busy = true;
    messages = next;
    scrollToReply(true);
    try {
      const tools = allowTools ? context?.tools : undefined;
      const reply = await vbookAiChat(provider.id, history, selectedModel, token => {
        if (!busy || run !== generation) return;
        scrollToReply();
        partial += token;
      }, tools);
      if (run !== generation) return;
      const answer = reply.text.trim() || partial.trim();
      if (!answer) throw new Error('Nguồn AI chưa trả lời.');
      scrollToReply();
      messages = [...next, { role: 'assistant', content: answer }].slice(-40);
    } catch (cause) {
      if (run !== generation) return;
      messages = previous;
      draft ||= question;
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      if (run === generation) {
        busy = false;
        partial = '';
      }
    }
  }
</script>

{#snippet chatPanel()}
  <header class="chat-header">
    <span class="chat-mark"><StudioIcon name="chat" size={21} /></span>
    <div>
      <h2 id={id}>{embedded ? 'AI Chat' : 'Hỏi AI'}</h2>
      {#if context?.chapter}<p title={context.chapter}>{context.chapter}</p>{/if}
    </div>
    {#if embedded && onSettings}
      <button type="button" class="studio-icon-btn" title="Quyền công cụ AI" aria-label="Quyền công cụ AI" onclick={onSettings}>
        <StudioIcon name="settings" size={19} />
      </button>
    {:else if !embedded}
      <button type="button" class="studio-icon-btn" title="Đóng" aria-label="Đóng" onclick={() => dialog?.close()}>
        <StudioIcon name="close" size={19} />
      </button>
    {/if}
  </header>

  {#if providers.length}
    <div class="chat-engines">
      <div class="chat-provider" onfocusout={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) providerPicker = false;
      }}>
        <button type="button" class="studio-icon-btn provider-trigger" aria-label={'Nguồn AI' + (provider ? ': ' + provider.name : '')}
          title={provider?.name || 'Chọn nguồn AI'} aria-expanded={providerPicker} disabled={busy || loading}
          onclick={() => providerPicker = !providerPicker}>
          {#if provider?.icon_data_url}<img src={provider.icon_data_url} alt="" />{:else}<StudioIcon name="chat" size={19} />{/if}
        </button>
        {#if providerPicker}
          <div class="provider-options" role="group" aria-label="Chọn nguồn AI">
            {#each providers as item (item.id)}
              <button type="button" aria-pressed={providerId === item.id} onclick={() => chooseProvider(item.id)}>
                {#if item.icon_data_url}<img src={item.icon_data_url} alt="" />{:else}<StudioIcon name="chat" size={17} />{/if}
                <span>{item.name}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
      {#if models.values.length}
        <select aria-label="Mô hình" bind:value={selectedModel} disabled={busy || loading}>
          {#each models.values as model (model)}<option value={model}>{model}</option>{/each}
        </select>
      {/if}
      <button class="studio-icon-btn" type="button" aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới"
        onclick={reset} disabled={busy || (!messages.length && !draft.trim())}><StudioIcon name="plus" size={18} /></button>
    </div>
  {/if}

  <div class="chat-transcript" bind:this={transcript} role="log" aria-label="Cuộc trò chuyện" aria-live="off">
    {#each messages as message}
      <p class="chat-turn" class:from-reader={message.role === 'user'}>{message.content}</p>
    {:else}
      <div class="chat-empty">
        {#if loading}
          <p>Đang mở…</p>
        {:else if !providers.length}
          <strong>Chưa có nguồn AI</strong>
          <p>Cài nguồn Trợ lý AI từ Kho nguồn vBook.</p>
        {:else}
          <p>{embedded ? 'Đặt câu hỏi hoặc tra cứu Thư viện.' : 'Hỏi về nhân vật, tình tiết hoặc một đoạn khó hiểu.'}</p>
        {/if}
      </div>
    {/each}
    {#if busy}<p class="chat-turn" class:waiting={!partial}>{partial || 'Đang trả lời…'}</p>{/if}
  </div>

  {#if error}<p class="chat-error" role="alert">{error}</p>{/if}
  {#if providers.length}
    <form class="chat-compose" onsubmit={event => { event.preventDefault(); void send(); }}>
      {#if context?.text}
        <label class="chat-context" title="Gửi tối đa 7.000 ký tự đầu của phần đang hiển thị tới nguồn AI đã chọn">
          <input type="checkbox" role="switch" class="preference-switch" bind:checked={attach} disabled={busy} />
          <StudioIcon name="reader" size={16} /> Gửi đoạn đang đọc
        </label>
      {/if}
      {#if context?.tools}
        <label class="chat-context" title="Cho nguồn AI đã chọn tra mục lục và chương có sẵn trên máy của truyện này.">
          <input type="checkbox" role="switch" class="preference-switch" bind:checked={allowTools} disabled={busy} />
          <StudioIcon name="search" size={16} /> Cho AI tra truyện này
        </label>
      {/if}
      <div class="compose-row">
        <textarea bind:this={input} bind:value={draft} aria-label="Câu hỏi" placeholder="Nhập câu hỏi…" rows="2"
          maxlength="4000" onkeydown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
              event.preventDefault();
              void send();
            }
          }}></textarea>
        <button class="button primary chat-send" type="submit" aria-label="Gửi câu hỏi" title="Gửi"
          disabled={busy || loading || !draft.trim()}><StudioIcon name="send" size={19} /></button>
      </div>
    </form>
  {/if}
{/snippet}

{#if embedded}
  <section class="chapter-chat inline-chat" aria-labelledby={id}>{@render chatPanel()}</section>
{:else}
  <dialog class="chapter-chat" bind:this={dialog} aria-labelledby={id}>{@render chatPanel()}</dialog>
{/if}

<style>
  .chapter-chat[open], .inline-chat {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr) auto auto;
    width: min(456px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    height: min(660px, calc(100dvh - 32px));
    padding: 0;
    margin: auto 12px auto auto;
    overflow: hidden;
    background: var(--paper);
    color: var(--ink);
    animation: chat-enter 160ms ease-out;
  }
  .inline-chat {
    width: 100%;
    height: max(330px, calc(100dvh - var(--studio-dock, 0px) - 24px));
    max-height: none;
    margin-inline: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    animation: none;
  }
  @keyframes chat-enter { from { opacity: 0; transform: translateX(10px); } }
  .chat-header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 16px;
    grid-row: 1;
  }
  .chat-header > div { min-width: 0; flex: 1; }
  .chat-header h2 { margin: 0; font-size: 1.12rem; }
  .chat-header p { margin: 2px 0 0; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chat-mark { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--paper)); }
  .chat-engines { grid-row: 2; display: flex; gap: 8px; padding: 0 16px 12px; }
  .chat-engines select { flex: 0 1 260px; min-width: 0; }
  .chat-engines > :last-child { margin-inline-start: auto; }
  .chat-provider { position: relative; }
  .provider-trigger { min-inline-size: 44px; justify-content: center; border: 1px solid var(--line); }
  .chat-provider img { width: 22px; height: 22px; border-radius: 5px; object-fit: contain; }
  .provider-options { position: absolute; inset: 100% auto auto 0; z-index: 2; min-width: 180px; max-width: min(60vw, 320px); max-height: 40vh; overflow: auto;
    padding: 5px; border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--sheet); box-shadow: var(--shadow); }
  .provider-options button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px; text-align: start; background: transparent; border-color: transparent; }
  .provider-options button:is([aria-pressed='true'], :hover, :focus-visible) { background: var(--selection); }
  .provider-options button span { overflow-wrap: anywhere; }
  .inline-chat .chat-transcript, .inline-chat .chat-compose { padding-inline: clamp(16px, 5vw, 80px); }
  .inline-chat .chat-turn:not(.from-reader) { max-width: 85ch; }
  .inline-chat .chat-empty { text-align: center; }
  .chat-transcript { grid-row: 3; display: flex; flex-direction: column; gap: 14px; overflow: auto; overscroll-behavior: contain; padding: 14px 16px; border-block: 1px solid color-mix(in srgb, var(--muted) 18%, transparent); }
  .chat-empty { color: var(--muted); margin-block: auto; }
  .chat-empty p { margin: 6px 0; }
  .chat-turn { flex: none; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.55; }
  .from-reader { padding: 8px 12px; border-radius: 12px 12px 4px 12px; max-width: 88%; align-self: flex-end; background: color-mix(in srgb, var(--accent) 14%, var(--paper)); }
  .waiting { color: var(--muted); }
  .chat-error { grid-row: 4; margin: 0; padding: 8px 16px; font-size: .9rem; color: var(--warning); overflow-wrap: anywhere; max-height: 6rem; overflow: auto; }
  .chat-compose { grid-row: 5; padding: 10px 16px 16px; }
  .chat-context { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; font-size: .88rem; color: var(--muted); }
  .compose-row { display: flex; gap: 8px; align-items: flex-end; }
  .compose-row textarea { min-width: 0; flex: 1; resize: none; }
  .chat-send { width: 44px; min-height: 44px; padding: 0; }
  @media (max-width: 600px) {
    .chapter-chat[open] { width: calc(100vw - 16px); height: min(660px, calc(100dvh - 16px)); margin: auto auto 8px; }
  }
  @media (prefers-reduced-motion: reduce) { .chapter-chat[open] { animation: none; } }
</style>
