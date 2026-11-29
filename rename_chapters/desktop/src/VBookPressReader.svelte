<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import BackButton from './BackButton.svelte';
  import ReaderLoading from './ReaderLoading.svelte';
  import ReaderTranslateButton from './ReaderTranslateButton.svelte';
  import StudioIcon from './StudioIcon.svelte';
  import VBookComments from './VBookComments.svelte';
  import { newsPrefs, forumPrefs } from './reader-preferences';
  import { listeningPosition, listeningRequest } from './reader-listening';
  import { observeReadingTime } from './reading-time.svelte';
  import type { OnlineVisit } from './reader-history';
  import { toast } from './toasts';
  import { pressContent, pressLink, pressSpeech, pressTime, pressTitle } from './vbook-press';
  import {
    vbookArticle, vbookForumPosts, vbookOpenWebsite, vbookWebviewPlayer,
    type InstalledExtension, type VBookArticle, type VBookForumPage, type VBookForumPost, type VBookListSource,
  } from './studio';

  let { extension, visit, active, onBack, onMetadata }: {
    extension: InstalledExtension;
    visit: OnlineVisit;
    active: boolean;
    onBack: () => void;
    onMetadata: (visit: OnlineVisit, extension: InstalledExtension) => void;
  } = $props();

  const forum = $derived(extension.ext_type === 'forum');
  let article = $state.raw<VBookArticle>();
  let page = $state.raw<VBookForumPage>();
  let token = $state('');
  let path = $state<string[]>([]);
  let targetPage = $state<number>();
  let failed = $state({ token: '', trail: [] as string[] });
  let pending = $state(true);
  let error = $state('');
  let comments = $state<VBookListSource>();
  let commentText = $state<string[]>([]);
  let translatingPress = $state(false);
  let translations = $state.raw(new Map<string, string>());
  let authorTranslations = $state.raw(new Map<string, string>());
  let heading: HTMLHeadingElement;
  let speechRoot = $state<HTMLDivElement>();
  let speech = $state.raw<ReturnType<typeof pressSpeech>>();
  let spokenRanges = $state.raw<Range[]>([]);
  let detached = $state(false);
  let awayFromSpeech = $state(false);
  const speechAnchor = $derived(JSON.stringify(['press', extension.id, visit.url, token]));
  let currentRequest = 0;
  const pages = new Map<string, VBookForumPage>();
  const rawTitle = $derived(article?.name ? pressTitle(article.name) : visit.title);
  const cover = $derived(pressLink(article?.cover || visit.cover, visit.url));
  const articleBody = $derived(pressContent(article?.content, article?.content_format, visit.url, undefined, true));
  const postBodies = $derived((page?.posts ?? []).map(post => ({
    post,
    body: pressContent(post.content, post.content_format, visit.url, undefined, true),
    signature: pressContent(post.signature, post.signature_format, visit.url),
  })));
  const inputs = $derived([
    ...articleBody.inputs, ...(article?.tags ?? []), ...commentText,
    ...postBodies.flatMap(({ body, signature }) => [...body.inputs, ...signature.inputs]),
  ]);
  const authors = $derived([article?.author ?? '', ...postBodies.map(({ post }) => post.user?.name ?? '')].filter(Boolean));
  const title = $derived(translations.get(rawTitle) ?? (translatingPress && /\p{Script=Han}/u.test(rawTitle) ? '…' : rawTitle));
  const position = $derived(page?.total_pages ? page.page ?? (Number(token) || 1) : undefined);
  const next = $derived(position && page?.total_pages
    ? position < page.total_pages ? String(position + 1) : null
    : page?.next && !path.includes(page.next) ? page.next : null);
  const previous = $derived(position ? (position > 1 ? String(position - 1) : undefined) : path.at(-1));

  onMount(() => {
    heading?.focus({ preventScroll: true });
    void load('');
    return () => { ++currentRequest; };
  });
  observeReadingTime(() => active && !pending && !error && (article || page?.posts.length) ? 'read' : undefined);

  function postId(post: VBookForumPost) {
    if (post.id != null && String(post.id).trim()) return 'id:' + String(post.id).trim();
    if (post.floor != null && String(post.floor).trim()) return 'floor:' + String(post.floor).trim();
    return '';
  }

  async function load(requested: string, trail = path) {
    const request = ++currentRequest;
    pending = true;
    error = '';
    failed = { token: requested, trail };
    try {
      if (forum) {
        const result = pages.get(requested) ?? await vbookForumPosts(extension.id, visit.url, requested);
        if (request !== currentRequest) return;
        const earlier = [...pages.entries()].filter(([key, value]) => key !== requested &&
          (result.total_pages && result.page && value.page ? value.page < result.page : trail.includes(key)));
        const seen = new Set(earlier.flatMap(([, value]) => value.posts.map(postId)).filter(Boolean));
        if (pages.size >= 12 && !pages.has(requested)) pages.delete(pages.keys().next().value!);
        pages.set(requested, result);
        page = { ...result, posts: result.posts.filter(post => !seen.has(postId(post))) };
        targetPage = result.page ?? (Number(requested) || 1);
        path = trail;
        token = requested;
      } else {
        const result = await vbookArticle(extension.id, visit.url);
        if (request !== currentRequest) return;
        article = result;
        onMetadata({ ...visit, title: result.name ? pressTitle(result.name) : visit.title,
          cover: pressLink(result.cover || visit.cover, visit.url) || '' }, extension);
      }
    } catch (cause) {
      if (request === currentRequest) error = String(cause);
    } finally {
      if (request === currentRequest) pending = false;
    }
  }

  async function move(requested: string, trail = path) {
    await load(position && requested === '1' ? '' : requested, trail);
    await tick();
    heading?.scrollIntoView({ block: 'start' });
  }

  function openWebsite(value = visit.url) {
    const page = pressLink(value, visit.url);
    if (!page) return;
    void vbookOpenWebsite(extension.id, undefined, page).catch(cause => toast('error', String(cause)));
  }

  function openContentLink(event: MouseEvent) {
    const link = (event.target as Element)?.closest<HTMLAnchorElement>('a[href]');
    if (!link) return;
    event.preventDefault();
    if (link.hasAttribute('data-press-embed')) {
      const frame = document.createElement('iframe');
      frame.src = link.href;
      frame.allow = 'autoplay; fullscreen';
      frame.setAttribute('allowfullscreen', '');
      frame.setAttribute('width', '100%');
      frame.setAttribute('height', '100%');
      frame.setAttribute('frameborder', '0');
      const page = '<html><body style="margin:0;height:100vh;overflow:hidden">' + frame.outerHTML + '</body></html>';
      void vbookWebviewPlayer(title, page, visit.url).catch(cause => toast('error', String(cause)));
    } else openWebsite(link.href);
  }

  async function copyPress(body?: HTMLElement | null) {
    const text = body?.innerText.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast('success', 'Đã sao chép văn bản.');
    } catch (cause) { toast('error', String(cause)); }
  }

  function visibleSpeechRect() {
    return spokenRanges.flatMap(range => Array.from(range.getClientRects())).find(rect => rect.width && rect.height);
  }

  function syncSpeechScroll() {
    const rect = visibleSpeechRect();
    if (!rect) return;
    const bottom = window.innerHeight - (window.matchMedia('(max-width: 760px)').matches ? 68 : 16);
    awayFromSpeech = rect.top < 16 || rect.bottom > bottom;
    if (!awayFromSpeech) detached = false;
  }

  function revealSpeech() {
    const rect = visibleSpeechRect();
    if (rect && awayFromSpeech) window.scrollBy({ top: rect.top - window.innerHeight * .3, behavior: 'instant' });
  }

  function onSpeechScroll() {
    if (!spokenRanges.length) return;
    syncSpeechScroll();
    detached = awayFromSpeech;
  }

  function detachSpeech() {
    if (spokenRanges.length) detached = true;
  }

  $effect(() => {
    // Refresh the node map after changes to the rendered page or its translation.
    const root = speechRoot;
    if (active && !pending && !error && !translatingPress && (article || page)) {
      void translations;
      void authorTranslations;
      speech = root && pressSpeech(root);
    } else {
      speech = undefined;
    }
  });

  $effect(() => {
    const position = $listeningPosition;
    const source = speech;
    const ranges = position && source && position.anchor === speechAnchor && position.text === source.text
      ? source.ranges(position.start, position.end) : [];
    spokenRanges = ranges;
    if (!ranges.length) {
      awayFromSpeech = false;
      return;
    }
    const registry = globalThis.CSS?.highlights;
    if (registry && typeof Highlight === 'function') registry.set('studio-press-listening', new Highlight(...ranges));
    untrack(() => {
      const pausedFollow = detached;
      syncSpeechScroll();
      if (!pausedFollow) revealSpeech();
    });
    return () => { registry?.delete('studio-press-listening'); };
  });

  function readAloud() {
    speech = speechRoot && pressSpeech(speechRoot);
    if (!speech?.text) return;
    detached = false;
    const current = { title, text: speech.text, anchor: speechAnchor };
    listeningRequest.set({ title, cover, bookKey: JSON.stringify([extension.id, visit.url]), index: 0, total: 1, current, load: async () => current });
  }
  const readerPrefs = $derived(forum ? forumPrefs : newsPrefs);
</script>

{#snippet richText(source: unknown, format: unknown, fallback: {html: string; inputs: string[]})}
  {#if translatingPress && fallback.inputs.some(text => /\p{Script=Han}/u.test(text) && !translations.has(text))}
    <ReaderLoading message="Đang dịch bài viết" />
  {:else}
    {@html translations.size ? pressContent(source, format, visit.url, translations, true).html : fallback.html}
  {/if}
{/snippet}

<svelte:window onscroll={onSpeechScroll} onwheel={detachSpeech} ontouchmove={detachSpeech} />

<section class="press-reader reader-paper" class:forum data-paper={$readerPrefs.paper}
  data-width={$readerPrefs.width} data-font={$readerPrefs.font}
  style:--reader-weight={$readerPrefs.weight} style:--reader-letter-spacing={$readerPrefs.letterSpacing + 'px'}
  style:--reader-gutter={$readerPrefs.gutter + 'px'}
  style:--reader-size={$readerPrefs.size + 'px'} style:--reader-spacing={$readerPrefs.line}
  style:--reader-align={$readerPrefs.align} style:--reader-paragraph-gap={$readerPrefs.paragraph + 'em'}>
  <header class="press-toolbar">
    <BackButton onclick={onBack} />
    <span>{forum ? 'Diễn đàn' : 'Tin tức'} <small>· {article?.source_name || extension.name}</small></span>
    {#if article || page?.posts.length}
      <ReaderTranslateButton {active} scopeBook={JSON.stringify([extension.id, visit.url])} extension={extension.id}
        sourceLanguage={extension.locale} chapterIdentity={forum ? token : visit.url} controlLabel="Dịch bài viết"
        kind="chapterContent" text={inputs} titles={[rawTitle]} {authors}
        onPending={waiting => { translatingPress = waiting; }}
        onResult={value => translations = value} onAuthors={value => authorTranslations = value} />
      <button type="button" class="studio-icon-btn" title="Nghe bài viết" aria-label="Nghe bài viết" disabled={!speech?.text} onclick={readAloud}>
        <StudioIcon name="headphones" size={19} />
      </button>
    {/if}
    {#if article}
      <button type="button" class="studio-icon-btn" title="Sao chép bài viết" aria-label="Sao chép bài viết"
        onclick={() => copyPress(speechRoot?.querySelector<HTMLElement>('[data-press-speech]'))}><StudioIcon name="copy" size={18} /></button>
    {/if}
    <button type="button" class="studio-icon-btn" title="Trang nguồn" aria-label="Trang nguồn" onclick={() => openWebsite()}>
      <StudioIcon name="external" size={18} />
    </button>
  </header>

  <div class="press-content" bind:this={speechRoot}>
    <h1 bind:this={heading} tabindex="-1">{title}</h1>
    {#if pending}
      <div class="press-placeholder"><ReaderLoading message="Đang tải bài viết" /></div>
    {:else if error}
      <div class="reader-source-empty press-placeholder" role="alert">
        <div><strong>Không mở được bài viết</strong><p>{error}</p></div>
        <div class="press-actions">
          <button type="button" class="button" onclick={() => load(failed.token, failed.trail)}>Thử lại</button>
          <button type="button" class="button icon-label" onclick={() => openWebsite()}><StudioIcon name="external" size={17} /> Trang nguồn</button>
        </div>
      </div>
    {:else if article}
      <article>
        {#if article.author || article.time || article.edited_time}
          <div class="press-byline">
            {#if article.author}<strong>{authorTranslations.get(article.author) ?? article.author}</strong>{/if}
            {#if article.time}<span>{pressTime(article.time)}</span>{/if}
            {#if article.edited_time}<span>Cập nhật {pressTime(article.edited_time)}</span>{/if}
          </div>
        {/if}
        {#if cover}<img class="press-hero" src={cover} alt="" loading="lazy" referrerpolicy="no-referrer" />{/if}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class="reader-prose press-prose" data-press-speech onclick={openContentLink}>
          {@render richText(article.content, article.content_format, articleBody)}
        </div>
        {#if article.tags.length}
          <ul class="press-tags" aria-label="Chủ đề">
            {#each article.tags as tag}<li>{translations.get(tag) ?? tag}</li>{/each}
          </ul>
        {/if}
        {#if article.comments.length}
          <section class="press-comments" aria-label="Bình luận">
            <h2>Bình luận</h2>
            {#if comments}
              {#key comments}
                <VBookComments extensionId={extension.id} source={comments} {translations}
                  onText={value => commentText = value} onClose={() => { comments = undefined; commentText = []; }} />
              {/key}
            {:else}
              <div class="press-actions">
                {#each article.comments as source}
                  <button type="button" class="button" onclick={() => comments = source}>{source.title || 'Xem bình luận'}</button>
                {/each}
              </div>
            {/if}
          </section>
        {/if}
      </article>
    {:else if page}
      {#if !postBodies.length}<p class="reader-source-empty">Trang này chưa có bài đăng.</p>{/if}
      <div class="forum-posts" aria-label="Bài đăng">
        {#each postBodies as {post, body, signature}}
          {@const avatar = pressLink(post.user?.avatar, visit.url)}
          {@const profile = pressLink(post.user?.link, visit.url)}
          {@const permalink = pressLink(post.url, visit.url)}
          {@const name = authorTranslations.get(post.user?.name ?? '') ?? post.user?.name ?? 'Thành viên'}
          <article class="forum-post">
            <header>
              {#if avatar}<img class="press-avatar" src={avatar} alt="" loading="lazy" referrerpolicy="no-referrer" />
              {:else}<span class="press-avatar" aria-hidden="true"><StudioIcon name="account" size={18} /></span>{/if}
              <div class="forum-author">
                {#if profile}<button type="button" class="press-text-link" data-press-author onclick={() => openWebsite(profile)}>{name}</button>
                {:else}<strong data-press-author>{name}</strong>{/if}
                <small>{[post.user?.role, post.user?.title, pressTime(post.time)].filter(Boolean).join(' · ')}</small>
              </div>
              <button class="studio-icon-btn" type="button" title="Sao chép bài đăng" aria-label="Sao chép bài đăng"
                onclick={event => copyPress(event.currentTarget.closest('article')?.querySelector<HTMLElement>('[data-press-speech]'))}>
                <StudioIcon name="copy" size={17} />
              </button>
              {#if post.is_op}<small class="press-badge">Chủ đề</small>{/if}
              {#if post.floor || permalink}
                {#if permalink}<button type="button" class="press-text-link" onclick={() => openWebsite(permalink)}>{post.floor || 'Liên kết'}</button>
                {:else}<small>{post.floor}</small>{/if}
              {/if}
            </header>
            {#if post.reply_to?.floor || post.reply_to?.user}<small class="press-reply">Trả lời {[post.reply_to.floor, post.reply_to.user].filter(Boolean).join(' · ')}</small>{/if}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <div class="reader-prose press-prose" data-press-speech onclick={openContentLink}>{@render richText(post.content, post.content_format, body)}</div>
            {#if Array.isArray(post.attachments) && post.attachments.length}
              <ul class="press-attachments" aria-label="Tệp đính kèm">
                {#each post.attachments as file}
                  {@const link = pressLink(file?.link, visit.url)}
                  {#if link}<li><button type="button" class="button icon-label" onclick={() => openWebsite(link)}><StudioIcon name="link" size={15} />{file.name || 'Tệp đính kèm'}{file.size ? ' · ' + file.size : ''}</button></li>{/if}
                {/each}
              </ul>
            {/if}
            {#if post.edited?.time}<small class="press-edit">Đã sửa {pressTime(post.edited.time)}{post.edited.by ? ' · ' + post.edited.by : ''}{post.edited.reason ? ' · ' + post.edited.reason : ''}</small>{/if}
            {#if post.likes || post.dislikes || Array.isArray(post.reactions) && post.reactions.length}
              <ul class="press-tags" aria-label="Cảm xúc">
                {#if post.likes}<li>👍 {post.likes}</li>{/if}
                {#if post.dislikes}<li>👎 {post.dislikes}</li>{/if}
                {#each Array.isArray(post.reactions) ? post.reactions : [] as reaction}
                  {#if reaction}<li title={Array.isArray(reaction.users) ? reaction.users.slice(0, 3).join(', ') : undefined}>{reaction.type} {reaction.count ?? ''}</li>{/if}
                {/each}
              </ul>
            {/if}
            {#if signature.html}
              <details class="press-signature">
                <summary>Chữ ký</summary>
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
                <div class="press-prose" onclick={openContentLink}>{@render richText(post.signature, post.signature_format, signature)}</div>
              </details>
            {/if}
          </article>
        {/each}
      </div>
      {#if previous !== undefined || next || position}
        <nav class="press-paging" aria-label="Trang bài đăng">
          <button type="button" class="button icon-label" disabled={previous === undefined} onclick={() => previous !== undefined && move(previous, path.slice(0, -1))}>
            <StudioIcon name="back" size={17} /> Trước
          </button>
          {#if position && page.total_pages}
            <form class="press-jump" onsubmit={event => {
              event.preventDefault();
              if (Number.isInteger(targetPage) && targetPage! >= 1 && targetPage! <= page!.total_pages! && targetPage !== position) void move(String(targetPage));
            }}>
              <input aria-label="Số trang" type="number" min="1" max={page.total_pages} required bind:value={targetPage} />
              <span>/ {page.total_pages}</span>
              <button class="button" type="submit" aria-label="Đến trang">Đến</button>
            </form>
          {/if}
          <button type="button" class="button icon-label" disabled={!next} onclick={() => next && move(next, [...path, token])}>
            Tiếp <StudioIcon name="forward_nav" size={17} />
          </button>
        </nav>
      {/if}
    {/if}
  </div>
  {#if spokenRanges.length && detached && awayFromSpeech}
    <button type="button" class="button icon-label press-resume" onclick={() => { detached = false; revealSpeech(); }}>
      <StudioIcon name="headphones" size={17} /> Về đoạn đang nghe
    </button>
  {/if}
</section>

<style>
  :global(.press-reader ::highlight(studio-press-listening)) {
    color: var(--reader-ink);
    background-color: color-mix(in srgb, var(--accent) 31%, var(--reader-page));
  }
  .press-resume {
    position: fixed; z-index: 12; left: 50%; bottom: calc(var(--studio-dock, 0px) + 58px);
    transform: translateX(-50%); white-space: nowrap; background: var(--sheet); box-shadow: 0 3px 18px #0003;
  }
  .press-reader { border: 1px solid var(--reader-rule); border-radius: 16px; min-inline-size: 0; margin-block-end: 16px; }
  .press-toolbar { display: flex; gap: clamp(2px, 1vw, 12px); align-items: center; padding: 8px clamp(8px, 2vw, 24px); border-block-end: 1px solid var(--reader-rule); }
  .press-toolbar > span { flex: 1; min-inline-size: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-weight: 620; }
  .press-toolbar small { opacity: .76; font-weight: 400; }
  .press-toolbar :global(button) { flex-shrink: 0; }
  .press-content { inline-size: min(100%, calc(var(--reader-width) + 44px)); margin-inline: auto; padding: 1.25rem min(var(--reader-gutter), 8vw); font-size: var(--reader-size); }
  .forum .press-content { inline-size: min(100%, calc(var(--reader-width) + 78px)); }
  h1 { font: 680 clamp(1.55rem, 3.5vw, 2.65rem)/1.14 var(--reader-font); color: inherit; margin: 0 0 .65em; overflow-wrap: anywhere; }
  .press-byline, .press-edit, .press-reply, .forum-author small, .forum-post header > small { font: 400 .82rem/1.5 system-ui, sans-serif; }
  .press-byline, .press-edit, .press-reply { display: flex; gap: 7px 14px; flex-wrap: wrap; margin: 0 0 12px; }
  .press-hero { display: block; inline-size: 100%; block-size: auto; max-block-size: 55vh; object-fit: contain; border-radius: 8px; margin-block: 16px; }
  .press-prose { overflow-wrap: anywhere; }
  .press-prose :global(p) { margin-block: 0 var(--reader-paragraph-gap); }
  .press-prose :global(img) { max-inline-size: 100%; block-size: auto; border-radius: 5px; vertical-align: middle; }
  .press-prose :global(blockquote) { margin-inline: 0; padding-inline-start: .85em; border-inline-start: 3px solid var(--reader-rule); }
  .press-prose :global(pre), .press-prose :global(table) { display: block; overflow-x: auto; max-inline-size: 100%; }
  .press-prose :global(td), .press-prose :global(th) { border: 1px solid var(--reader-rule); padding: .2em .5em; }
  .press-prose :global(a[href]), .press-text-link { color: inherit; text-decoration: underline; text-underline-offset: .22em; }
  .press-tags, .press-attachments, .press-actions { display: flex; flex-wrap: wrap; gap: 8px; padding: 0; list-style: none; font: 400 .83rem/1.5 system-ui, sans-serif; }
  .press-tags li, .press-badge { padding: 3px 9px; border: 1px solid var(--reader-rule); border-radius: 999px; }
  .press-comments { font-size: 1rem; margin-block-start: 24px; border-block-start: 1px solid var(--reader-rule); padding-block-start: 14px; }
  .press-comments h2 { color: inherit; }
  .press-prose :global(video) { display: block; width: 100%; max-height: min(65vh, 540px); margin-block: 12px; background: #101216; border-radius: 8px; }
  .forum-posts { display: grid; gap: 12px; }
  .forum-post { min-inline-size: 0; padding: clamp(12px, 2vw, 22px); border-block-end: 1px solid var(--reader-rule); }
  .forum-post > header { display: flex; gap: 10px; align-items: center; margin-block-end: 13px; }
  .press-avatar { flex: 0 0 38px; inline-size: 38px; block-size: 38px; border-radius: 50%; object-fit: cover; background: var(--reader-rule); display: grid; place-items: center; }
  .forum-author { flex: 1; min-inline-size: 0; overflow-wrap: anywhere; display: grid; line-height: 1.25; font-size: .9rem; }
  .forum-author small { opacity: .75; }
  .press-text-link { margin: 0; padding: 0; text-align: start; border: 0; background: none; font-size: inherit; }
  .press-signature { font-size: .82rem; opacity: .83; margin-block-start: 12px; }
  .press-signature summary { cursor: pointer; margin-block-end: 5px; }
  .press-paging, .press-jump { display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 7px; font-size: .86rem; }
  .press-paging { margin-block-start: 14px; }
  .press-jump input { inline-size: 64px; padding-inline: 8px; }
  .press-placeholder { min-block-size: 40vh; overflow-wrap: anywhere; }
  .press-placeholder > :first-child:last-child { display: grid; min-block-size: inherit; }
</style>
