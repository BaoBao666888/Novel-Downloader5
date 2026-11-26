<script lang="ts">
  import StudioIcon from "./StudioIcon.svelte";
  import SettingsServices from './SettingsServices.svelte';
  import UploadWorkbench from './UploadWorkbench.svelte';
  import WikiWorkbench from './WikiWorkbench.svelte';

  let { active, parentBusy, onRecover, recoveredWiki }: { active: boolean; parentBusy: boolean; onRecover: () => void; recoveredWiki?: { account: string } } = $props();
  const pages = [
    { id: 'works', title: 'Tác phẩm', icon: 'library' },
    { id: 'upload', title: 'Đăng tải', icon: 'upload' },
    { id: 'account', title: 'Tài khoản', icon: 'account' },
  ] as const;
  type Page = (typeof pages)[number]['id'];
  let page = $state<Page>('works');
  let shown = $state(new Set<Page>(['works']));
  let sessionRevision = $state(0);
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
      onclick={() => open(item.id)}><StudioIcon name={item.icon} size={17} />{item.title}</button>
  {/each}
</nav>
{#if shown.has('works')}
  <div hidden={page !== 'works'}>
    {#key sessionRevision}<WikiWorkbench
      active={active && page === 'works'}
      onAccountSettings={() => open('account')}
      {onRecover} {recoveredWiki}
      onUploadBook={handleUploadBook}
    />{/key}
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
{#if active && page === 'account'}
  <div hidden={page !== 'account'}><SettingsServices group="account" onSessionChange={() => { sessionRevision++; }} /></div>
{/if}
