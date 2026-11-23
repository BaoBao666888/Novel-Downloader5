<script lang="ts">
  import SharedBrowserPanel from './SharedBrowserPanel.svelte';
  import SettingsServices from './SettingsServices.svelte';
  import UploadWorkbench from './UploadWorkbench.svelte';
  import WikiWorkbench from './WikiWorkbench.svelte';

  let { active, parentBusy }: { active: boolean; parentBusy: boolean } = $props();
  const pages = [
    { id: 'works', title: 'Tác phẩm' },
    { id: 'upload', title: 'Đăng tải' },
    { id: 'browser', title: 'Trình duyệt' },
    { id: 'account', title: 'Tài khoản' },
  ] as const;
  type Page = (typeof pages)[number]['id'];
  let page = $state<Page>('works');
  let shown = $state(new Set<Page>(['works']));
  let prefillNonce = 0;
  let uploadPrefill = $state<{
    account: string;
    title: string;
    url: string;
    nonce: number;
  } | null>(null);

  function open(next: Page) {
    shown = new Set(shown).add(next);
    page = next;
    window.scrollTo(0, 0);
  }

  function handleUploadBook(book: { account: string; title: string; url: string }) {
    prefillNonce += 1;
    uploadPrefill = { ...book, nonce: prefillNonce };
    open('upload');
  }
</script>

<nav class="mode-switch" aria-label="Wikidich">
  {#each pages as item (item.id)}
    <button type="button" aria-pressed={page === item.id} disabled={parentBusy}
      onclick={() => open(item.id)}>{item.title}</button>
  {/each}
</nav>
{#if shown.has('works')}
  <div hidden={page !== 'works'}>
    <WikiWorkbench
      active={active && page === 'works'}
      onAccountSettings={() => open('account')}
      onUploadBook={handleUploadBook}
    />
  </div>
{/if}
{#if shown.has('upload')}
  <div hidden={page !== 'upload'}>
    <UploadWorkbench
      active={active && page === 'upload'}
      {parentBusy}
      prefillBook={uploadPrefill}
      onAccountSettings={() => open('account')}
    />
  </div>
{/if}
{#if shown.has('browser')}
  <div hidden={page !== 'browser'}>
    <SharedBrowserPanel
      active={active && page === 'browser'}
      onAccountSettings={() => open('account')}
    />
  </div>
{/if}
{#if shown.has('account')}
  <div hidden={page !== 'account'}><SettingsServices group="account" /></div>
{/if}
