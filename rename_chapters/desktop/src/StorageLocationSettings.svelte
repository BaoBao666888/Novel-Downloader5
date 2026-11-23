<script lang="ts">
  import { toast } from './toasts';
  import Skeleton from './Skeleton.svelte';
  import { observeToast } from './toast-effect.svelte';
  import { onMount } from 'svelte';
  import { cancelStorageMove, chooseStorageLocation, restartForStorage, storageLocation, type StorageLocation } from './studio';

  let { onInventory }: { onInventory: () => void } = $props();
  let location = $state<StorageLocation | null>(null);
  let error = $state('');
  let busy = $state(false);

  onMount(() => { void refresh(); });

  async function refresh() {
    try {
      location = await storageLocation();
      if (location.notice) {
        const key = 'novel-studio-storage-notice';
        const previous = sessionStorage.getItem(key);
        if (previous !== location.notice) {
          sessionStorage.setItem(key, location.notice);
          toast(location.notice.startsWith('Chưa') ? 'warning' : 'success', location.notice);
        }
      }
    }
    catch (cause) { error = String(cause); }
  }

  async function change(action: () => Promise<StorageLocation | null>) {
    busy = true;
    error = '';
    try {
      const next = await action();
      if (next) location = next;
    } catch (cause) {
      error = String(cause);
    } finally { busy = false; }
  }

  async function restart() {
    busy = true;
    error = '';
    try { await restartForStorage(); }
    catch (cause) { error = String(cause); busy = false; }
  }

  function display(path: string) {
    return path.startsWith('\\\\?\\UNC\\') ? '\\\\' + path.slice(8)
      : path.startsWith('\\\\?\\') ? path.slice(4) : path;
  }
  observeToast("error", () => error);
</script>

<section class="settings-section">
  <h2>Nơi lưu trữ</h2>
  {#if !location && !error}
    <Skeleton count={3} />
  {:else if location}
    <dl class="locations">
      <div>
        <dt>Thư mục đang dùng</dt>
        <dd>{display(location.root)}</dd>
      </div>
      {#if location.pending}
        <div>
          <dt>Nơi chuyển đến</dt>
          <dd>{display(location.pending)}</dd>
        </div>
      {/if}
    </dl>
    {#if location.pending}
      <p>Dữ liệu sẽ được chuyển khi mở lại ứng dụng. Hãy đợi chuyển xong trước khi đóng app.</p>
    {/if}
    <div class="actions">
      {#if location.pending}
        <button class="button primary" type="button" onclick={restart} disabled={busy}>Mở lại để chuyển</button>
        <button class="button" type="button" onclick={() => change(cancelStorageMove)} disabled={busy}>Hủy chuyển</button>
      {:else}
        <button class="button primary" type="button" onclick={() => change(chooseStorageLocation)} disabled={busy}>Đổi thư mục…</button>
      {/if}
      <button class="button" type="button" onclick={onInventory} disabled={busy}>Quản lý dung lượng</button>
    </div>
      {/if}
  </section>

<style>
  .locations { display: grid; gap: 12px; margin: 0; }
  dt { font-weight: 650; }
  dd { margin: 4px 0 0; overflow-wrap: anywhere; color: var(--muted); }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
