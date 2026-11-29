<script lang="ts">
  import { onMount } from 'svelte';
  import StudioIcon from './StudioIcon.svelte';
  import { readerAccessLogin, readerAccessStatus, type ReaderAccessStatus } from './studio';

  let status = $state<ReaderAccessStatus>();
  let busy = $state(false);
  let error = $state('');

  async function read(refresh = false) {
    busy = true;
    error = '';
    try { status = await readerAccessStatus(refresh); }
    catch (cause) { error = String(cause); }
    finally { busy = false; }
  }

  onMount(() => { void read(); });
  async function signIn() {
    busy = true;
    error = '';
    try { await readerAccessLogin(); }
    catch (cause) { error = String(cause); }
    finally { busy = false; }
  }
</script>

<section class="settings-section access" aria-labelledby="reader-access-title">
  <header>
    <h2 id="reader-access-title">Tài khoản Novel Studio</h2>
    {#if status}<span class="membership" class:vip={status.vip}>{status.vip ? 'VIP' : 'Miễn phí'}</span>{/if}
  </header>
  {#if status?.username}<p>{status.username}</p>{/if}
  {#if status && !status.vip}
    <dl>
      <div><dt>Truyện tải hôm nay</dt><dd>{status.downloads} / {status.limit}</dd></div>
      <div><dt>Video đã xuất phụ đề</dt><dd>{status.subtitles} / {status.limit}</dd></div>
    </dl>
    <p class="field-help">Xuất truyện cần VIP. Hạn mức đặt lại lúc 0 giờ Việt Nam.</p>
  {/if}
  {#if !status || status.available}
    <div class="actions">
      <button type="button" class="button icon-label" onclick={signIn} disabled={busy}>
        <StudioIcon name="account" size={17} /> {status?.username ? 'Mở tài khoản' : 'Đăng nhập'}
      </button>
      <button type="button" class="button subtle icon-label" onclick={() => read(true)} disabled={busy}>
        <StudioIcon name="refresh" size={17} /> Kiểm tra tài khoản
      </button>
    </div>
  {/if}
  {#if error}<p class="notice error" role="alert">{error}</p>{/if}
</section>

<style>
  .access { display: grid; gap: 10px; }
  header, .actions, dl { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
  h2, p, dl, dd { margin: 0; }
  dt { color: var(--muted); font-size: .88rem; }
  dl > div { flex: 1 1 12rem; border-radius: var(--radius-sm); padding: 8px 12px; background: var(--inset); }
  dd { font-size: 1.14rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  .membership { border-radius: 999px; background: var(--inset); color: var(--muted); padding: 3px 8px; font-size: .83rem; }
  .membership.vip { background: var(--accent-soft); color: var(--accent); font-weight: 700; }
</style>
