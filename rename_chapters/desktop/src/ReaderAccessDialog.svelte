<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import StudioIcon from './StudioIcon.svelte';
  import { readerAccessLogin } from './studio';

  type AccessBlock = { message: string; action: 'login' | 'upgrade' | 'unavailable' };
  let dialog: HTMLDialogElement;
  let details = $state<AccessBlock>();
  let busy = $state(false);
  let error = $state('');
  let previousModals: HTMLDialogElement[] = [];

  onMount(() => {
    const subscription = listen<AccessBlock>('reader-access-blocked', ({ payload }) => {
      if (!dialog.open) previousModals = [...document.querySelectorAll<HTMLDialogElement>('dialog:modal')];
      details = payload;
      error = '';
      void tick().then(() => { if (dialog?.isConnected && !dialog.open) dialog.showModal(); });
    });
    return () => { void subscription.then(unlisten => unlisten()).catch(() => {}); };
  });

  async function openAccount() {
    if (busy) return;
    busy = true;
    error = '';
    dialog.close();
    for (const modal of previousModals.reverse()) {
      if (modal.open) modal.close();
    }
    previousModals = [];
    try {
      await tick();
      await readerAccessLogin();
    } catch (cause) {
      error = String(cause);
      if (dialog.isConnected && !dialog.open) dialog.showModal();
    } finally { busy = false; }
  }
</script>

<dialog class="reader-access-dialog" bind:this={dialog} aria-label="Tài khoản Novel Studio"
  oncancel={event => { if (busy) event.preventDefault(); }}>
  {#if details}
    <header>
      <span class="account-icon"><StudioIcon name="account" size={22} /></span>
      <h2>{details.action === 'login' ? 'Đăng nhập để tiếp tục'
        : details.action === 'upgrade' ? 'Cần tài khoản VIP' : 'Tài khoản Novel Studio'}</h2>
    </header>
    <p>{details.message}</p>
    {#if details.action === 'upgrade'}<p class="muted">Nâng cấp VIP để tiếp tục.</p>{/if}
    {#if error}<p role="alert">{error}</p>{/if}
    <div class="dialog-actions">
      <button type="button" class="button subtle" onclick={() => dialog.close()} disabled={busy}>Đóng</button>
      {#if details.action !== 'unavailable'}
        <button type="button" class="button primary icon-label" onclick={openAccount} disabled={busy}>
          <StudioIcon name="account" size={16} /> {details.action === 'login' ? 'Đăng nhập' : 'Mở tài khoản'}
        </button>
      {/if}
    </div>
  {/if}
</dialog>

<style>
  .reader-access-dialog { width: min(27rem, calc(100vw - 1.5rem)); }
  header { display: flex; align-items: center; gap: .65rem; }
  h2 { margin: 0; }
  p { margin-block: .65rem; }
  .account-icon { width: 2.5rem; height: 2.5rem; flex: none; display: grid; place-items: center; border-radius: 10px; color: var(--accent); background: var(--accent-soft); }
  .muted { color: var(--muted); }
</style>
