<script lang="ts">
  import { onMount } from 'svelte';
  import { getAiToolPermissions, setAiToolPermission, vbookGetSnapshot, type InstalledExtension } from './studio';

  import { translate as localize, type I18nKey } from './i18n';
  import type { AppLocale } from './ui-prefs';
  import StudioIcon from './StudioIcon.svelte';

  let { locale = 'vi', onInstall, onConfigure }: {
    locale?: AppLocale;
    onInstall: () => void;
    onConfigure: (id: string) => void;
  } = $props();
  const t = (key: I18nKey) => localize(locale, key);
  let providers = $state<InstalledExtension[]>();

  const groups = [
    { title: 'Toàn Thư viện', items: [
      ['get_library', 'Liệt kê sách đã lưu'],
      ['search_library', 'Tìm sách và tác giả'],
      ['get_categories', 'Xem danh mục'],
      ['get_reading_history', 'Xem lịch sử vBook'],
      ['get_reading_stats', 'Đếm sách trong thư viện'],
    ] },
    { title: 'Dịch thuật', items: [
      ['qt_translate', 'Dịch QT, VietPhrase và Hán Việt'],
      ['get_qt_names', 'Đọc tên riêng của truyện'],
      ['get_qt_viet_phrases', 'Đọc VietPhrase của truyện'],
    ] },
    { title: 'Truyện đang đọc', items: [
      ['get_book_info', 'Xem thông tin truyện'],
      ['get_reading_position', 'Xem vị trí đọc'],
      ['get_table_of_content', 'Xem mục lục'],
      ['get_chapter_content', 'Đọc một chương'],
      ['get_chapters_content', 'Đọc nhiều chương'],
      ['search_in_book', 'Tìm trong nguyên văn'],
    ] },
  ];
  let enabled = $state<string[]>([]);
  let loading = $state(true);
  let saving = $state('');
  let error = $state('');
  onMount(() => {
    void vbookGetSnapshot().then(value => providers = value.installed.filter(item => item.ext_type === 'ai'))
      .catch(cause => error = String(cause));
    void getAiToolPermissions().then(result => enabled = result)
      .catch(cause => error = String(cause)).finally(() => loading = false);
  });

  async function toggle(tool: string, checked: boolean) {
    saving = tool;
    error = '';
    try {
      enabled = await setAiToolPermission(tool, checked);
    } catch (cause) {
      error = String(cause);
    } finally {
      saving = '';
    }
  }
</script>

<section class="ai-settings settings-content">
  <section class="provider-settings" aria-labelledby="installed-ai-heading">
    <header>
      <h2 id="installed-ai-heading">{t('media.provider_list')}</h2>
      <button type="button" class="button icon-label" onclick={onInstall}>
        <StudioIcon name="plus" size={17} /> {t('media.install_provider')}
      </button>
    </header>
    <div class="provider-actions">
      {#each providers ?? [] as provider (provider.id)}
        <button type="button" class="button subtle icon-label" onclick={() => onConfigure(provider.id)}>
          <StudioIcon name="settings" size={17} /> {provider.name}
        </button>
      {:else}
        <p class="field-help">{t(providers ? 'media.no_provider' : 'media.loading_providers')}</p>
      {/each}
    </div>
  </section>
  <h2 class="permissions-heading"><StudioIcon name="shield" size={18} /> {t('media.permissions_heading')}</h2>
  <p class="field-help">Quyền Toàn Thư viện áp dụng cho AI Chat và Reader. Quyền của truyện đang đọc cần bật thêm trong chat.</p>
  {#if error}<p role="alert" class="notice error">{error}</p>{/if}
  {#if loading}
    <p class="field-help">Đang đọc cài đặt…</p>
  {:else}
    {#each groups as group (group.title)}
      <fieldset disabled={Boolean(saving)}>
        <legend>{group.title}</legend>
        {#each group.items as [tool, title] (tool)}
          <label>
            <span>{title}</span>
            <input class="preference-switch" type="checkbox" role="switch" checked={enabled.includes(tool)}
              onchange={event => {
                const checked = event.currentTarget.checked;
                event.currentTarget.checked = enabled.includes(tool);
                void toggle(tool, checked);
              }} />
          </label>
        {/each}
      </fieldset>
    {/each}
  {/if}
</section>

<style>
  .provider-settings header, .permissions-heading { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .provider-settings header { justify-content: space-between; margin-bottom: 10px; }
  .provider-settings h2, .permissions-heading { margin: 0; font-size: 1rem; }
  .permissions-heading { margin-top: 20px; }
  .provider-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .provider-actions p { margin: 0; }
  .ai-settings { max-width: 680px; }
  fieldset { border: 0; margin: 16px 0 22px; padding: 0; }
  legend { font-weight: 650; padding: 0 0 7px; }
  label { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 0; min-height: 44px; border-block-end: 1px solid var(--line); }
  input { flex-shrink: 0; }
</style>
