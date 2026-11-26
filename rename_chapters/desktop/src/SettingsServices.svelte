<script lang="ts">
  import StudioIcon from "./StudioIcon.svelte";
  import Skeleton from './Skeleton.svelte';
  import { observeToast } from './toast-effect.svelte';
  import { onMount } from 'svelte';
  import {
    checkUploadSession, clearUploadSessionCookie, getTranslateServerConfig, getUploadRuntimeStatus,
    getUploadSessionStatus, importWikiCookieFromBrowser, saveTranslateServerConfig, saveUploadSessionCookie,
    setUploadAutoSchedule, sharedBrowserOpen,
    type SessionSecretStatus, type TranslateBatchConfig, type UploadRuntimeStatus,
  } from './studio';

  let { group, onSessionChange }: { group: 'account' | 'translation'; onSessionChange?: () => void } = $props();
  let busy = $state(true);
  let error = $state('');
  let notice = $state('');
  let session = $state<SessionSecretStatus | null>(null);
  let runtime = $state<UploadRuntimeStatus | null>(null);
  let config = $state<TranslateBatchConfig | null>(null);
  let cookie = $state('');
  let clearDialog: HTMLDialogElement;

  async function run(action: () => Promise<void>) {
    busy = true;
    error = '';
    notice = '';
    try { await action(); }
    catch (cause) { error = String(cause); }
    finally { busy = false; }
  }

  onMount(() => {
    void run(async () => {
      if (group === 'translation') config = await getTranslateServerConfig();
      else [session, runtime] = await Promise.all([getUploadSessionStatus(), getUploadRuntimeStatus()]);
    });
  });

  function save() {
    return run(async () => {
      session = await saveUploadSessionCookie(cookie);
      cookie = '';
      onSessionChange?.();
      await verifySession();
    });
  }

  function check() {
    return run(verifySession);
  }

  async function verifySession() {
    const outcome = await checkUploadSession();
    runtime = await getUploadRuntimeStatus();
    if (outcome.authenticated) notice = outcome.message;
    else error = outcome.message;
  }

  function clear() {
    clearDialog.close();
    return run(async () => {
      session = await clearUploadSessionCookie();
      cookie = '';
      runtime = await getUploadRuntimeStatus();
      onSessionChange?.();
      notice = 'Đã xóa phiên đã lưu trên máy.';
    });
  }

  function openLoginBrowser() {
    return run(async () => {
      await sharedBrowserOpen('https://wikicv.org/', 'Wikidich', true, true);
      notice = 'Đã mở Wikidich trong Trình duyệt để đăng nhập.';
    });
  }

  function borrowCookieFromBrowser() {
    return run(async () => {
      session = await importWikiCookieFromBrowser();
      onSessionChange?.();
      await verifySession();
    });
  }

  function saveTranslation(event: SubmitEvent) {
    event.preventDefault();
    const draft = config;
    if (draft) return run(async () => {
      config = await saveTranslateServerConfig(draft);
      notice = 'Đã lưu cấu hình dịch thuật.';
    });
  }
  observeToast("error", () => error);
  observeToast("success", () => notice);
</script>

<section class="settings-section" aria-busy={busy}>
  <h2>{group === 'account' ? 'Tài khoản Wikidich' : 'Dịch thuật'}</h2>
      {#if busy && !session && !config}
    <Skeleton />
  {:else if group === 'account'}
    <div class="account-card">
      <span class="account-mark"><StudioIcon name="account" size={25} /></span>
      <div><strong>{runtime?.verifiedAccount || 'Phiên Wikidich'}</strong>
        <small>{session?.configured ? (session.readable ? 'Đã lưu trên máy' : 'Không đọc được phiên') : 'Chưa đăng nhập'}</small></div>
      <button class="studio-icon-btn" type="button" title="Kiểm tra phiên" aria-label="Kiểm tra phiên" disabled={busy || !session?.readable} onclick={check}><StudioIcon name="refresh" /></button>
      {#if session?.configured}<button class="studio-icon-btn" type="button" title="Xóa phiên" aria-label="Xóa phiên" disabled={busy} onclick={() => clearDialog.showModal()}><StudioIcon name="trash" /></button>{/if}
    </div>
    <div class="settings-path-actions">
      <button id="wiki-open-login-browser-btn" class="button icon-label" type="button" disabled={busy} onclick={openLoginBrowser}><StudioIcon name="browser" size={17} />Mở Wikidich</button>
      <button id="wiki-borrow-cookie-btn" class="button icon-label" type="button" disabled={busy} onclick={borrowCookieFromBrowser}><StudioIcon name="link" size={17} />Dùng phiên trình duyệt</button>
    </div>
    <form class="session-input" onsubmit={event => { event.preventDefault(); void save(); }}>
      <label class="settings-field"><span>Cookie phiên khác</span>
        <input type="password" autocomplete="off" spellcheck="false" bind:value={cookie} disabled={busy} /></label>
      <button class="button primary icon-label" type="submit" disabled={busy || !cookie.trim()}><StudioIcon name="save" size={16} />Lưu</button>
    </form>
    {#if runtime}
      <label class="settings-toggle">
        <input type="checkbox" role="switch" class="preference-switch" checked={runtime.autoScheduleEnabled} disabled={busy} onchange={(event) => {
          const checked = event.currentTarget.checked;
          void run(async () => { runtime = await setUploadAutoSchedule(checked); })
            .finally(() => { if (event.target instanceof HTMLInputElement) event.target.checked = Boolean(runtime?.autoScheduleEnabled); });
        }} />
        Tự chạy lịch hẹn và đối chiếu nền
      </label>
    {/if}
  {:else if config}
    <form class="settings-section" onsubmit={saveTranslation}>
      <label class="settings-field">
        <span>Địa chỉ DichNgay Server</span>
        <input type="url" required bind:value={config.serverUrl} disabled={busy} />
      </label>
      <label class="settings-field">
        <span>Số ký tự tối đa mỗi lượt (500–9000)</span>
        <input type="number" min="500" max="9000" required bind:value={config.maxChars} disabled={busy} />
      </label>
      <div><button type="submit" class="button primary" disabled={busy}>Lưu cấu hình</button></div>
    </form>
  {/if}
</section>
<dialog bind:this={clearDialog} aria-labelledby="clear-wiki-session-title">
  <h2 id="clear-wiki-session-title">Xóa phiên Wikidich trên máy?</h2>
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => clearDialog.close()}>Hủy</button>
    <button class="button primary" type="button" onclick={clear}>Xóa phiên</button>
  </div>
</dialog>

<style>
  .account-card, .session-input { display: flex; align-items: center; gap: 8px; max-width: 40rem; }
  .account-card { background: var(--sheet); border: 1px solid var(--line); border-radius: var(--radius-md); padding: 12px; }
  .account-mark { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; background: var(--selection); color: var(--accent); }
  .account-card div, .session-input label { flex: 1; min-width: 0; }
  .account-card small { display: block; color: var(--muted); }
  .session-input { align-items: end; }
</style>
