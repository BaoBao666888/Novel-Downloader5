<script lang="ts">
  import { onMount } from 'svelte';
  import { getAiToolPermissions, setAiToolPermission } from './studio';

  const groups = [
    { title: 'Toàn Thư viện', items: [
      ['get_library', 'Liệt kê sách đã lưu'],
      ['search_library', 'Tìm sách và tác giả'],
      ['get_categories', 'Xem danh mục'],
      ['get_reading_history', 'Xem lịch sử vBook'],
      ['get_reading_stats', 'Đếm sách trong Thư viện'],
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
  <h2>Công cụ AI</h2>
  <p class="field-help">Cần bộ chạy Rust. Quyền Toàn Thư viện áp dụng cho chat ở tab Chính và Reader. Quyền của truyện đang đọc cần bật thêm trong chat.</p>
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
  .ai-settings { max-width: 680px; }
  fieldset { border: 0; margin: 16px 0 22px; padding: 0; }
  legend { font-weight: 650; padding: 0 0 7px; }
  label { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 0; min-height: 44px; border-block-end: 1px solid var(--line); }
  input { flex-shrink: 0; }
</style>
