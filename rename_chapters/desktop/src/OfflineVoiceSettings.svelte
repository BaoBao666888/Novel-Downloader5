<script lang="ts">
  import { translate as localize, type I18nKey } from './i18n';
  import type { AppLocale } from './ui-prefs';
  import { onMount } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import StudioIcon from './StudioIcon.svelte';
  import { changeOfflineTts, offlineTtsStatus, type OfflineVoiceStatus, type VoicePerformance } from './studio';

  let { locale = 'vi' }: { locale?: AppLocale } = $props();
  const t = (key: I18nKey, params?: Record<string, string | number>) => localize(locale, key, params);
  const voiceName = (pack: OfflineVoiceStatus['models'][number]) =>
    pack.id === 'vais1000-light' ? t('voice.vi_light') : pack.id === 'vais1000-medium' ? t('voice.vi_full') : pack.name;
  let status = $state<OfflineVoiceStatus>();
  let model = $state('');
  let performance = $state<VoicePerformance>('auto');
  let busy = $state(false);
  let error = $state('');
  let progress = $state<{ id: string; bytes: number; total: number }>();
  const selected = $derived(status?.models.find(item => item.id === model));
  const downloadBytes = $derived((selected && !selected.installed ? selected.bytes : 0)
    + (status && !status.runtime_ready ? status.runtime_bytes : 0));
  const changed = $derived(status?.selected !== model || status.performance !== performance);
  const mb = (bytes: number) => (bytes / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 }) + ' MB';

  onMount(() => {
    let live = true;
    const subscription = listen<NonNullable<typeof progress>>('offline-tts-progress', event => {
      if (live && busy) progress = event.payload;
    });
    void subscription.catch(() => {});
    void offlineTtsStatus().then(value => {
      if (!live) return;
      status = value;
      model = value.selected ?? value.recommended;
      performance = value.performance;
    }).catch(cause => { if (live) error = String(cause); });
    return () => { live = false; void subscription.then(unlisten => unlisten()).catch(() => {}); };
  });

  async function apply(enabled: boolean) {
    if (busy || !status) return;
    busy = true;
    progress = undefined;
    error = '';
    try {
      status = await changeOfflineTts(model, enabled, performance, enabled && downloadBytes > 0);
      if (status.selected) model = status.selected;
    } catch (cause) { error = String(cause); }
    finally { busy = false; progress = undefined; }
  }
</script>

<section class="panel settings-panel voice-config" aria-labelledby="local-voice-title">
  <div class="voice-title">
    <span class="voice-mark"><StudioIcon name="headphones" size={22} /></span>
    <div><h2 id="local-voice-title">{t('voice.title')}</h2><p>{t('voice.description')}</p></div>
    {#if status?.configured}<small class="voice-ready"><StudioIcon name="check" size={14} /> {t('voice.active')}</small>{/if}
  </div>

  {#if error}<p class="notice error" role="alert">{error}</p>{/if}
  {#if status?.supported}
    <div class="voice-fields">
      <label>{t('voice.name')}
        <select bind:value={model} disabled={busy}>
          {#each status.models as pack (pack.id)}
            <option value={pack.id}>{voiceName(pack)} · {mb(pack.bytes)}{pack.installed ? ' · ' + t('voice.installed') : ''}</option>
          {/each}
        </select>
      </label>
      <label>{t('voice.performance')}
        <select bind:value={performance} disabled={busy}>
          <option value="auto">{t('voice.auto')}</option>
          <option value="light">{t('voice.light')}</option>
          <option value="balanced">{t('voice.balanced')}</option>
        </select>
      </label>
    </div>
    {#if busy}
      {#if progress}
        <label class="voice-progress">
          {progress.id === model ? t('voice.model_progress') : t('voice.runtime_progress')} · {mb(progress.bytes)} / {mb(progress.total)}
          <progress max={progress.total} value={progress.bytes}></progress>
        </label>
      {:else}
        <p role="status">{t('voice.preparing')}</p>
      {/if}
    {:else if downloadBytes}
      <p>{t('voice.download_bytes', { size: mb(downloadBytes) })} {status.runtime_ready ? '' : t('voice.includes_runtime')}</p>
    {:else if status.configured}
      <p>{t('voice.threads', { threads: status.threads })}</p>
    {/if}
    <div class="voice-actions">
      {#if !status.configured || changed}
        <button type="button" class="button primary icon-label" disabled={busy || !model} onclick={() => apply(true)}>
          <StudioIcon name={downloadBytes ? 'download' : 'check'} size={17} /> {downloadBytes ? t('voice.download') : status.configured ? t('voice.apply') : t('voice.enable')}
        </button>
      {/if}
      {#if status.configured}
        <button type="button" class="button subtle" disabled={busy} onclick={() => apply(false)}>{t('voice.disable')}</button>
      {/if}
    </div>
  {:else if status}
    <p>{t('voice.support')}</p>
  {:else if !error}
    <p role="status">{t('voice.checking')}</p>
  {/if}
</section>

<style>
  .voice-config { display: grid; gap: 16px; }
  .voice-config h2, .voice-config p { margin: 0; }
  .voice-config p { color: var(--muted); font-size: .9rem; }
  .voice-title { display: flex; align-items: center; gap: 12px; }
  .voice-mark { display: grid; place-items: center; width: 42px; height: 42px; border-radius: var(--radius-md); background: var(--selection); color: var(--accent); flex: none; }
  .voice-ready { margin-inline-start: auto; display: inline-flex; align-items: center; gap: 4px; color: var(--accent); white-space: nowrap; }
  .voice-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 12px; }
  .voice-fields label, .voice-progress { display: grid; gap: 6px; }
  .voice-fields select, progress { width: 100%; }
  progress { accent-color: var(--accent); height: 8px; }
  .voice-actions { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
