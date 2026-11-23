<script lang="ts">
  import WikiWorkbench from './WikiWorkbench.svelte';
  import UploadWorkbench from './UploadWorkbench.svelte';
  import SettingsServices from './SettingsServices.svelte';

  let { active, parentBusy }: { active: boolean; parentBusy: boolean } = $props();
  const pages = [
    { id: 'works', title: 'Tác phẩm' },
    { id: 'upload', title: 'Đăng tải' },
    { id: 'account', title: 'Tài khoản' },
  ] as const;
  type Page = (typeof pages)[number]['id'];
  let page = $state<Page>('works');
  let shown = $state(new Set<Page>(['works']));

  function open(next: Page) {
    shown = new Set(shown).add(next);
    page = next;
    window.scrollTo(0, 0);
  }
</script>

<nav class="mode-switch" aria-label="Wikidich">
  {#each pages as item (item.id)}
    <button type="button" aria-pressed={page === item.id} disabled={parentBusy}
      onclick={() => open(item.id)}>{item.title}</button>
  {/each}
</nav>
{#if shown.has('works')}
  <div hidden={page !== 'works'}><WikiWorkbench onAccountSettings={() => open('account')} /></div>
{/if}
{#if shown.has('upload')}
  <div hidden={page !== 'upload'}><UploadWorkbench active={active && page === 'upload'}
    {parentBusy} onAccountSettings={() => open('account')} /></div>
{/if}
{#if shown.has('account')}
  <div hidden={page !== 'account'}><SettingsServices group="account" /></div>
{/if}
