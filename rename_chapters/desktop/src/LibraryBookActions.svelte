<script lang="ts" module>
  import type { LibraryItem } from './studio';
  import type { OnlineVisit } from './reader-history';
  export type ShelfBook = { type: 'file'; entry: LibraryItem } | { type: 'online'; entry: OnlineVisit };
  export type ShelfTransfer = 'download' | 'export';
  export type ShelfAction = ShelfTransfer | 'detail';
</script>

<script lang="ts">
  import ExtensionAvatar from './ExtensionAvatar.svelte';
  import { readTime, type Visit } from './chapter-visits';
  import BookLanguageField from './BookLanguageField.svelte';
  import ReaderExportDialog from './ReaderExportDialog.svelte';
  import BookCover from './BookCover.svelte';
  import { tick } from 'svelte';
  import { authorDisplay, readerTranslations, storedTranslation, translateReaderAuthors, translateReaderValues } from './reader-translation';
  import { readerBehavior } from './reader-behavior';
  import { editSavedVBook, removeVBookReading, readSavedManifest } from './reader-history';
  import {
    EMPTY_BOOK_PROFILE, chooseLibraryCover, getReaderWebStatus, libraryDeleteBook,
    libraryExportFile, librarySaveProfile, libraryCover, listLibraryChapters, libraryBookLanguage, type BookProfile,
  } from './studio';
  import { toast } from './toasts';

  let { active, onUpdate, onCover, onOnline, onSplit, onRead, displayTitle, displayAuthor, sourceLanguage, chapterLabel, iconFor, visitFor }: {
    active: boolean;
    chapterLabel: (book: ShelfBook) => string;
    iconFor: (id: string) => string;
    visitFor: (book: ShelfBook) => Visit | undefined;
    displayTitle: (value: string, book: ShelfBook) => string;
    displayAuthor: (value: string, book: ShelfBook) => string;
    sourceLanguage: (book: ShelfBook) => string;
    onUpdate: (books: LibraryItem[]) => void;
    onCover: () => void;
    onSplit: (book: LibraryItem) => void;
    onRead: (id: number) => void;
    onOnline: (visit: OnlineVisit, action: ShelfAction) => void;
  } = $props();
  let menu = $state<HTMLDivElement>();
  let dialog: HTMLDialogElement;
  let exportDialog: ReaderExportDialog;
  let trigger: HTMLElement | null = null;
  let selected = $state<ShelfBook | null>(null);
  let scopedDisplay = $state<{ title?: string; author?: string }>();
  const bookName = $derived(selected ? scopedDisplay?.title ?? displayTitle(selected.entry.title, selected) : '');
  let previousPosition = $state<{ position: number; total: number; title: string }>();
  const visit = $derived(selected ? visitFor(selected) : undefined);
  const fraction = $derived(selected?.type === 'online' ? (selected.entry.scrollPermille ?? 0) / 1000 : selected?.entry.last_read_ratio ?? 0);
  const position = $derived(visit ?? previousPosition);
  const percent = $derived(position?.total ? (100 * (position.position + Math.min(1, Math.max(0, fraction))) / position.total).toFixed(2) : '');
  const authorName = $derived(selected ? scopedDisplay?.author ?? displayAuthor(selected.entry.profile?.author ?? '', selected) : '');
  $effect(() => {
    const book = selected;
    const options = book && storedTranslation($readerTranslations,
      book.type === 'file' ? 'local:' + book.entry.id : JSON.stringify([book.entry.extension, book.entry.url]),
      book.type === 'online' ? book.entry.extension : '')?.options;
    const trust = $readerBehavior.trustSourceLanguage;
    scopedDisplay = undefined;
    if (!book || !options || options.enabled === false || options.engine === 'raw') return;
    const source = sourceLanguage(book);
    let current = true;
    const author = book.entry.profile?.author ?? '';
    const sourceTitle = book.entry.title;
    const active = () => current;
    void Promise.all([
      displayTitle(sourceTitle, book) === sourceTitle ? translateReaderValues([sourceTitle], options, 'detail', source, trust, active)
        : Promise.resolve(new Map<string, string>()),
      author && displayAuthor(author, book) === authorDisplay(author) ? translateReaderAuthors([author], options, source, trust, active)
        : Promise.resolve(new Map<string, string>()),
    ]).then(([titles, authors]) => {
      if (current) scopedDisplay = { title: titles.get(sourceTitle), author: authors.get(author) };
    }).catch(() => {});
    return () => { current = false; };
  });
  let folder = $state<'edit' | 'categories' | 'delete'>('edit');
  let title = $state('');
  let author = $state('');
  let language = $state('');
  let description = $state('');
  let categories = $state('');
  let busy = $state(false);

  $effect(() => {
    if (!active && menu?.matches(':popover-open')) menu.hidePopover();
  });

  export async function open(event: MouseEvent, book: ShelfBook) {
    event.preventDefault();
    if (busy || !menu) return;
    selected = book;
    previousPosition = undefined;
    if (!visitFor(book)) {
      if (book.type === 'file' && book.entry.last_chapter != null) {
        const index = book.entry.last_chapter;
        void listLibraryChapters(book.entry.id).then(({ chapters }) => {
          if (selected === book && chapters[index]) previousPosition = { position: index, total: chapters.length, title: chapters[index].title };
        }).catch(() => {});
      } else if (book.type === 'online' && book.entry.chapterUrl) {
        void readSavedManifest(book.entry).then(manifest => {
          const items = manifest?.toc?.filter(item => item.url && item.item_type !== 'section') ?? [];
          const index = items.findIndex(item => item.url === book.entry.chapterUrl);
          if (selected === book && index >= 0) previousPosition = { position: index, total: items.length, title: book.entry.chapter || items[index].name };
        }).catch(() => {});
      }
    }
    trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    const rect = trigger?.getBoundingClientRect();
    const horizontal = event.type === 'contextmenu' ? event.clientX : rect?.right ?? event.clientX;
    const vertical = event.type === 'contextmenu' ? event.clientY : rect?.bottom ?? event.clientY;
    if (menu?.matches(':popover-open')) menu.hidePopover();
    await tick();
    if (!menu || !active) return;
    menu.showPopover();
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(horizontal, innerWidth - width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(vertical, innerHeight - height - 8)) + 'px';
    menu.querySelector('button')?.focus();
  }

  function moveFocus(event: KeyboardEvent) {
    const order = [...(menu?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const previous = order.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Escape') trigger?.focus();
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const offset = event.key === 'ArrowDown' ? 1 : -1;
    order[(previous + offset + order.length) % order.length]?.focus();
  }

  async function withBook(action: (book: ShelfBook) => Promise<void>) {
    const book = selected;
    if (!book || busy) return;
    if (menu?.matches(':popover-open')) menu.hidePopover();
    busy = true;
    try { await action(book); }
    catch (cause) { toast('error', String(cause)); }
    finally { busy = false; }
  }

  function openDialog(mode: typeof folder) {
    if (!selected) return;
    const profile = selected.entry.profile ?? EMPTY_BOOK_PROFILE;
    title = selected.entry.title;
    author = profile.author;
    language = profile.language ?? '';
    description = profile.description;
    categories = profile.categories.join(', ');
    folder = mode;
    menu?.hidePopover();
    dialog.showModal();
  }

  async function save(book: ShelfBook, title: string, profile: BookProfile) {
    if (book.type === 'file') onUpdate(await librarySaveProfile(book.entry.id, title, profile));
    else await editSavedVBook(book.entry, title, profile);
  }

  async function apply(event: SubmitEvent) {
    event.preventDefault();
    await withBook(async book => {
      if (folder === 'delete') {
        if (book.type === 'file') onUpdate(await libraryDeleteBook(book.entry.id));
        else await removeVBookReading(book.entry, true);
        toast('success', 'Đã xóa truyện và dữ liệu đã lưu.');
      } else {
        await save(book, title, { language: folder === 'edit' ? language : book.entry.profile?.language, author, description, categories: categories.split(/[,\n]+/u), shortcut: book.entry.profile?.shortcut ?? false });
        toast('success', 'Đã lưu thay đổi.');
      }
      dialog.close();
    });
  }

  function shortcut() {
    return withBook(async book => {
      const profile = book.entry.profile ?? EMPTY_BOOK_PROFILE;
      await save(book, book.entry.title, { ...profile, shortcut: !profile.shortcut });
      toast('success', profile.shortcut ? 'Đã bỏ lối tắt.' : 'Đã thêm lối tắt trên kệ.');
    });
  }

  function transfer(action: ShelfTransfer) {
    return withBook(async book => {
      if (book.type === 'online') {
        onOnline(book.entry, action);
      } else if (action === 'export') {
        const id = book.entry.id;
        const [list, image, declared] = await Promise.all([
          listLibraryChapters(id),
          libraryCover(id).catch(() => null),
          libraryBookLanguage(id).catch(() => book.entry.profile?.language ?? ''),
        ]);
        await exportDialog.open({
          title: book.entry.title, author: book.entry.profile?.author ?? '',
          description: book.entry.profile?.description ?? '', language: declared || 'und',
          cover: { type: image ? 'local' : 'none' }, coverPreview: image ?? undefined,
          chapters: list.kind === 'txt' && !list.chapters.length
            ? [{ index: 0, title: book.entry.title }] : list.chapters,
          current: book.entry.last_chapter,
          source: indices => ({ type: 'local', bookId: id, indices }),
        });
      } else if (await libraryExportFile(book.entry.id, false)) {
        toast('success', 'Đã lưu tệp truyện.');
      }
    });
  }

  function cover() {
    return withBook(async book => {
      if (book.type === 'file' && await chooseLibraryCover(book.entry.id)) {
        onCover();
        toast('success', 'Đã đổi ảnh bìa.');
      }
    });
  }

  function share() {
    return withBook(async book => {
      if (book.type === 'online') {
        await navigator.clipboard.writeText(book.entry.url);
      } else {
        const service = await getReaderWebStatus();
        if (!service.url || !service.lan) {
          toast('info', 'Bật Dịch vụ web cho mạng nội bộ trong Cài đặt để chia sẻ truyện.');
          return;
        }
        const link = new URL(service.url);
        link.searchParams.set('book', String(book.entry.id));
        await navigator.clipboard.writeText(link.href);
      }
      toast('success', 'Đã sao chép link truyện.');
    });
  }
</script>

<ReaderExportDialog bind:this={exportDialog} />

<div class="book-menu" popover="auto" role="menu" tabindex="-1" aria-label="Thao tác truyện" bind:this={menu} onkeydown={moveFocus}>
  {#if selected}
    <div class="menu-book">
      <div class="menu-cover"><BookCover title={selected.entry.title}
        id={selected.type === 'file' ? selected.entry.id : undefined}
        url={selected.type === 'file' ? selected.entry.cover_url : selected.entry.cover}
        referer={selected.type === 'online' ? selected.entry.url : undefined}
        extensionId={selected.type === 'online' ? selected.entry.extension : undefined} /></div>
      <div class="book-identity"><strong>{bookName}</strong>
        {#if selected.entry.profile?.author}<span>{authorName}</span>{/if}
      </div>
    </div>
    {#if selected.type === 'online'}
      <div class="menu-source"><ExtensionAvatar url={iconFor(selected.entry.extension)} initials={selected.entry.source.slice(0, 1)} />{selected.entry.source}</div>
    {/if}
    <div class="menu-progress">{selected.type === 'file' && previousPosition && !visit ? previousPosition.title : chapterLabel(selected)}{percent ? ' · ' + percent + '%' : ''}{visit ? ' · ' + readTime(visit.time) : ''}</div>
  {/if}
  {#if selected?.type === 'online'}
    <button role="menuitem" type="button" onclick={() => withBook(async book => {
      if (book.type === 'online') onOnline(book.entry, 'detail');
    })}>Thông tin chi tiết</button>
  {/if}
  <button role="menuitem" type="button" onclick={() => openDialog('categories')}>Thiết lập danh mục</button>
  <button role="menuitem" type="button" onclick={() => openDialog('edit')}>Chỉnh sửa thông tin</button>
  {#if selected?.type === 'file'}
    {#if selected.entry.edit_on_open}
      <button role="menuitem" type="button" onclick={() => withBook(async book => {
        if (book.type === 'file') onRead(book.entry.id);
      })}>Đọc tệp gốc</button>
    {/if}
    <button role="menuitem" type="button" onclick={() => withBook(async book => {
      if (book.type === 'file') onSplit(book.entry);
    })}>Chia chương</button>
    <button role="menuitem" type="button" onclick={cover}>Đổi ảnh bìa</button>
  {/if}
  <button role="menuitem" type="button" onclick={shortcut}>{selected?.entry.profile?.shortcut ? 'Bỏ lối tắt' : 'Thêm lối tắt'}</button>
  {#if selected?.type === 'file' || !['audio', 'video'].includes(selected?.entry.contentType ?? '')}
    <button role="menuitem" type="button" onclick={() => transfer('download')}>Tải xuống</button>
    <button role="menuitem" type="button" onclick={() => transfer('export')}>Xuất…</button>
  {/if}
  <button role="menuitem" type="button" onclick={share}>Chia sẻ</button>
  <button role="menuitem" class="danger" type="button" onclick={() => openDialog('delete')}>Xóa…</button>
</div>

<dialog bind:this={dialog} aria-labelledby="shelf-action-title">
  <h2 id="shelf-action-title">{folder === 'delete' ? 'Xóa truyện khỏi máy?' : folder === 'categories' ? 'Thiết lập danh mục' : 'Chỉnh sửa thông tin'}</h2>
  <form onsubmit={apply}>
    {#if folder === 'delete'}
      <p>{selected?.entry.title}</p>
      {#if selected?.type === 'file'}
        <p>Ảnh bìa, bộ nhớ tạm và tệp do app tải sẽ bị xóa. Tệp đang liên kết bên ngoài thư viện được giữ tại vị trí gốc.</p>
      {:else}
        <p>Mục lục, chương đã tải và ảnh đã lưu của truyện sẽ bị xóa.</p>
      {/if}
    {:else if folder === 'categories'}
      <label>Danh mục <input bind:value={categories} placeholder="Ví dụ Tiên hiệp, Đang đọc" /></label>
      <p>Mỗi danh mục cách nhau bằng dấu phẩy.</p>
    {:else}
      <label>Tên truyện <input bind:value={title} required maxlength="500" /></label>
      <BookLanguageField bind:value={language} />
      <label>Tác giả <input bind:value={author} maxlength="300" /></label>
      <label>Giới thiệu <textarea bind:value={description} rows="5" maxlength="40000"></textarea></label>
    {/if}
    <div class="dialog-actions">
      <button class="button" type="button" disabled={busy} onclick={() => dialog.close()}>Hủy</button>
      <button class="button primary" type="submit" disabled={busy}>{folder === 'delete' ? 'Xác nhận xóa' : 'Lưu'}</button>
    </div>
  </form>
</dialog>

<style>
  .menu-source, .menu-progress { margin: 4px 8px; color: var(--muted); font-size: .85em; overflow-wrap: anywhere; }
  .menu-source { display: flex; align-items: center; gap: 6px; }
  .menu-source :global(.ext-avatar) { width: 20px; height: 20px; flex-basis: 20px; }

  .menu-book { display: grid; grid-template-columns: 35px minmax(0,1fr); gap: 9px; align-items: start;
    padding: 7px 6px 10px; margin-bottom: 3px; border-bottom: 1px solid var(--line); }
  .book-identity { display: grid; gap: 3px; overflow-wrap: anywhere; line-height: 1.3; max-height: 7.5em; overflow: auto; }
  .book-identity span { color: var(--muted); font-size: .85em; }
  .menu-cover { width: 35px; }

  .book-menu { position: fixed; inset: auto; margin: 0; width: min(325px, calc(100vw - 16px)); max-height: calc(100dvh - 16px); overflow: auto; padding: 5px; color: var(--ink); background: var(--sheet-elevated); box-shadow: var(--shadow-md); border: 1px solid var(--line); border-radius: var(--radius-md); }
  .book-menu:popover-open { display: grid; }
  .book-menu button { border: 0; border-radius: var(--radius-sm); background: transparent; text-align: start; min-height: 37px; padding-inline: 10px; }
  .book-menu button:hover, .book-menu button:focus-visible { background: var(--selection); }
  .book-menu .danger { color: var(--warning); border-block-start: 1px solid var(--line); border-radius: 0 0 var(--radius-sm) var(--radius-sm); }
  form, label { display: grid; gap: 6px; }
  form { gap: 12px; }
</style>
