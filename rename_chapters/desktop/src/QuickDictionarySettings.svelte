<script lang="ts">
  import { onMount } from 'svelte';
  import { notifyQuickDictionaryChanged } from './reader-translation';
  import StudioIcon from './StudioIcon.svelte';
  import {
    chooseQuickTranslateFile, clearQuickTranslateFile, editQuickTranslateEntry, restoreDefaultQuickTranslate, exportQuickTranslate,
    quickTranslateConfig, quickTranslateEntries, saveQuickTranslateOptions,
    type QuickConfig, type QuickEntry, type QuickOptions,
  } from './studio';
  import { toast } from './toasts';

  const dictionaries = [
    ['hanviet', 'Hán Việt'], ['phrases', 'Việt Phrase'], ['names', 'Tên riêng'],
    ['pronouns', 'Xưng hô'], ['rules', 'Rule · Luật nhân'],
  ] as const;
  let config = $state<QuickConfig>();
  let dialog: HTMLDialogElement;
  let importDialog: HTMLDialogElement;
  let confirmDialog: HTMLDialogElement;
  let pending = $state<{ key: string; name: string; restore: boolean }>();
  let importKind = $state('');
  let importLabel = $state('');
  let kind = $state('phrases');
  let query = $state('');
  let term = $state('');
  let target = $state('');
  let hideMeaning = $state(false);
  let entries = $state<QuickEntry[]>([]);
  let busy = $state(false);
  let chosen = $state('');
  const id = $props.id();
  const currentLabel = $derived(dictionaries.find(row => row[0] === kind)?.[1]);

  onMount(() => {
    void quickTranslateConfig().then(value => { config = value; })
      .catch(error => toast('error', String(error)));
  });

  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    try { await action(); }
    catch (error) { toast('error', String(error)); }
    finally { busy = false; }
  }

  function importFile(key: string, name: string) {
    importKind = key;
    importLabel = name;
    if (config?.files[key]?.length || config?.counts[key]) importDialog.showModal();
    else pickImport(false);
  }

  function pickImport(merge: boolean) {
    const key = importKind;
    if (importDialog?.open) importDialog.close();
    void run(async () => {
      const imported = await chooseQuickTranslateFile(key, merge);
      if (!imported) return;
      config = imported;
      notifyQuickDictionaryChanged();
      toast('success', 'Đã xử lý ' + (config.counts[key] ?? 0).toLocaleString('vi') + ' từ khóa.');
    });
  }

  function setOptions(patch: Partial<QuickOptions>) {
    if (!config) return;
    const options = { ...config.options, ...patch };
    void run(async () => { config = await saveQuickTranslateOptions(options); notifyQuickDictionaryChanged(); });
  }

  function startEditing(key: string) {
    kind = key;
    entries = [];
    query = '';
    chosen = '';
    term = '';
    target = '';
    hideMeaning = false;
    dialog.showModal();
    void run(async () => { entries = await quickTranslateEntries(kind, ''); });
  }

  function hiddenMeaning(value: string) {
    return !value.split(/[/|¦\\]/, 1)[0]?.trim();
  }

  function saveEntry(remove = false) {
    if (!term.trim() || (!remove && !hideMeaning && !target.trim())) return;
    void run(async () => {
      const meaning = hideMeaning ? '' : target;
      config = await editQuickTranslateEntry(kind, term, remove ? null : meaning);
      notifyQuickDictionaryChanged();
      chosen = '';
      term = '';
      target = '';
      hideMeaning = false;
      entries = await quickTranslateEntries(kind, query);
      toast('success', remove ? 'Đã xóa từ khóa.' : 'Đã lưu từ khóa.');
    });
  }

  function confirmChange(key: string, name: string, restore: boolean) {
    pending = { key, name, restore };
    confirmDialog.showModal();
  }

  function applyChange() {
    const change = pending;
    if (!change) return;
    confirmDialog.close();
    void run(async () => {
      config = change.restore ? await restoreDefaultQuickTranslate(change.key) : await clearQuickTranslateFile(change.key);
      notifyQuickDictionaryChanged();
    });
  }

  function fileName(path: string) {
    return path.split(/[\\/]/).at(-1) || path;
  }
</script>

<section class="quick-dictionaries" aria-labelledby={id}>
  <h3 {id}>Từ điển QT</h3>
  <div class="dictionaries" aria-busy={!config || busy}>
    {#each dictionaries as [key, name]}
      {@const paths = config?.files[key] ?? []}
      <div class="dictionary">
        <div class="kind-label">
          <strong>{name} <small class="dictionary-count num">{(config?.counts[key] ?? 0).toLocaleString('vi')} từ khóa</small></strong>
          <small title={paths.join('\n')}>{paths.map(fileName).join(', ') || (config?.using_defaults.includes(key) ? 'Bộ mặc định' : 'Chưa có dữ liệu')}</small>
        </div>
        <button class="studio-icon-btn" type="button" title={'Chọn tệp ' + name} aria-label={'Chọn tệp ' + name}
          disabled={busy || !config} onclick={() => importFile(key, name)}>
          <StudioIcon name="files" size={18} />
        </button>
        <button class="studio-icon-btn" type="button" title={'Sửa từ khóa ' + name} aria-label={'Sửa từ khóa ' + name}
          disabled={busy || !config} onclick={() => startEditing(key)}>
          <StudioIcon name="edit" size={18} />
        </button>
        <button class="studio-icon-btn" type="button" title={'Xuất ' + name} aria-label={'Xuất ' + name}
          disabled={busy || !config?.counts[key]} onclick={() => run(async () => { if (await exportQuickTranslate(key)) toast('success', 'Đã xuất từ điển.'); })}>
          <StudioIcon name="download" size={18} />
        </button>
        {#if config?.available_defaults.includes(key)}
          <button class="studio-icon-btn" type="button" title={'Tải lại bộ mặc định ' + name} aria-label={'Tải lại bộ mặc định ' + name}
            disabled={busy} onclick={() => confirmChange(key, name, true)}><StudioIcon name="refresh" size={18} /></button>
        {/if}
        {#if config?.counts[key] || paths.length}
          <button class="studio-icon-btn" type="button" title={'Xóa dữ liệu ' + name} aria-label={'Xóa dữ liệu ' + name}
            disabled={busy} onclick={() => confirmChange(key, name, false)}><StudioIcon name="trash" size={18} /></button>
        {/if}
      </div>
    {/each}
  </div>
  {#if config}
    <fieldset disabled={busy}>
      <legend>Cách dịch QT</legend>
      <div class="policy">
        <label>Ưu tiên Name và Việt Phrase
          <select value={String(config.options.names_first)} onchange={event => setOptions({ names_first: event.currentTarget.value === 'true' })}>
            <option value="true">Name trước Việt Phrase</option>
            <option value="false">Việt Phrase trước Name</option>
          </select>
        </label>
        <label>Ưu tiên từ điển riêng và chung
          <select value={String(config.options.personal_first)} onchange={event => setOptions({ personal_first: event.currentTarget.value === 'true' })}>
            <option value="true">Riêng trước chung</option>
            <option value="false">Chung trước riêng</option>
          </select>
        </label>
        <label>Phân đoạn dịch
          <select value={String(config.options.by_sentence)} onchange={event => setOptions({ by_sentence: event.currentTarget.value === 'true' })}>
            <option value="false">Theo đoạn</option>
            <option value="true">Theo câu</option>
          </select>
        </label>
      </div>
      <label><input type="checkbox" role="switch" class="preference-switch" checked={config.options.simplify} onchange={event => setOptions({ simplify: event.currentTarget.checked })} /> Chuyển phồn thể sang giản thể</label>
      <label><input type="checkbox" role="switch" class="preference-switch" checked={config.options.short} onchange={event => setOptions({ short: event.currentTarget.checked })} /> Dùng nghĩa đầu tiên</label>
      <label><input type="checkbox" role="switch" class="preference-switch" checked={config.options.use_pronouns} onchange={event => setOptions({ use_pronouns: event.currentTarget.checked })} /> Dùng xưng hô</label>
      <label><input type="checkbox" role="switch" class="preference-switch" checked={config.options.use_rules} onchange={event => setOptions({ use_rules: event.currentTarget.checked })} /> Dùng quy tắc <small>Ngày tháng, số, tiền và đơn vị</small></label>
      <label>Độ dài tối đa
        <input type="number" min="1" max="80" value={config.options.max_phrase}
          onchange={event => { if (event.currentTarget.validity.valid && Number.isFinite(event.currentTarget.valueAsNumber)) setOptions({ max_phrase: event.currentTarget.valueAsNumber }); }} />
      </label>
    </fieldset>
  {/if}
</section>

<dialog bind:this={confirmDialog} class="dictionary-dialog" aria-labelledby={id + '-confirm'}>
  <h3 id={id + '-confirm'}>{pending?.restore ? 'Tải lại bộ mặc định' : 'Xóa dữ liệu'} · {pending?.name}</h3>
  <p>Thao tác này sẽ thay đổi dữ liệu từ điển chung của nhóm này.</p>
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => confirmDialog.close()}>Hủy</button>
    <button type="button" class="button primary" onclick={applyChange}>Xác nhận</button>
  </div>
</dialog>

<dialog bind:this={importDialog} class="dictionary-dialog" aria-labelledby={id + '-import'}>
  <h3 id={id + '-import'}>{importLabel}</h3>
  <p>Gộp tệp TXT vào bộ hiện tại hay thay bộ TXT? Khi gộp, nghĩa từ tệp mới được dùng nếu trùng từ khóa.</p>
  <div class="dialog-actions">
    <button class="button" type="button" onclick={() => importDialog.close()}>Hủy</button>
    <button class="button" type="button" onclick={() => pickImport(false)}>Thay thế</button>
    <button class="button primary" type="button" onclick={() => pickImport(true)}>Gộp</button>
  </div>
</dialog>

<dialog bind:this={dialog} class="dictionary-dialog" aria-labelledby={id + '-edit'}>
  <header>
    <h3 id={id + '-edit'}>{currentLabel}</h3>
    <button class="studio-icon-btn" type="button" title="Đóng" aria-label="Đóng" onclick={() => dialog.close()}><StudioIcon name="close" /></button>
  </header>
  <form onsubmit={event => { event.preventDefault(); void run(async () => { entries = await quickTranslateEntries(kind, query); }); }}>
    <input type="search" placeholder="Tìm từ khóa…" aria-label="Tìm từ khóa" bind:value={query} />
    <button class="studio-icon-btn" type="submit" disabled={busy} title="Tìm" aria-label="Tìm"><StudioIcon name="search" /></button>
  </form>
  <div class="entries" aria-busy={busy}>
    {#each entries as entry (entry.source)}
      <button type="button" class="entry" aria-pressed={chosen === entry.source}
        onclick={() => { chosen = term = entry.source; hideMeaning = hiddenMeaning(entry.target); target = hideMeaning ? '' : entry.target; }}>
        <strong>{entry.source}</strong><span>{hiddenMeaning(entry.target) ? 'Ẩn khi dịch' : entry.target}</span>
      </button>
    {:else}
      <p>{busy ? 'Đang tìm…' : 'Chưa có kết quả.'}</p>
    {/each}
  </div>
  <form class="entry-editor" onsubmit={event => { event.preventDefault(); saveEntry(); }}>
    {#if kind === 'rules'}
      <p>Dùng <code>{'{num}'}</code> cho số và <code>{'{year}'}</code> cho năm. Ví dụ <code>{'第{num}章=Chương {0}'}</code>.</p>
    {:else}
      <label class="hide-meaning"><input type="checkbox" role="switch" class="preference-switch" bind:checked={hideMeaning} /> Ẩn cụm này khi dịch</label>
    {/if}
    <label>Từ khóa <input bind:value={term} required maxlength="80" readonly={!!chosen} /></label>
    <label>Nghĩa dịch <input bind:value={target} required={!hideMeaning} disabled={hideMeaning} maxlength="1024" /></label>
    <div class="dialog-actions">
      {#if chosen}
        <button class="button icon-label" type="button" disabled={busy} onclick={() => saveEntry(true)}><StudioIcon name="trash" size={16} /> Xóa</button>
        <button class="button" type="button" disabled={busy} onclick={() => { chosen = term = target = ''; hideMeaning = false; }}>Mục mới</button>
      {/if}
      <button class="button primary icon-label" type="submit" disabled={busy}><StudioIcon name="save" size={16} /> Lưu</button>
    </div>
  </form>
</dialog>

<style>
  .quick-dictionaries { display: grid; gap: 12px; padding: 20px; margin-block-start: 12px; background: var(--sheet); border: 1px solid var(--line); border-radius: var(--radius); }
  h3, p { margin: 0; }
  .dictionary-dialog > p { margin: 10px 0; }
  .dictionary-count { font-weight: 500; margin-inline-start: 6px; }
  p, small { color: var(--muted); }
  .dictionary { display: flex; align-items: center; gap: 4px; padding-block: 4px; border-block-end: 1px solid var(--line); }
  .kind-label { display: grid; flex: 1; min-width: 0; gap: 3px; }
  .kind-label small, .entry > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  fieldset { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; border: 0; padding: 0; }
  legend { margin-block-end: 8px; font-weight: 650; }
  .policy { display: grid; flex: 1 0 100%; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); gap: 10px; }
  .policy label { display: grid; gap: 4px; min-width: 0; }
  .policy select { min-width: 0; width: 100%; }
  .entry-editor .hide-meaning { display: flex; align-items: center; gap: 8px; }
  fieldset input[type='number'] { width: 72px; }
  .dictionary-dialog { width: min(620px, calc(100% - 20px)); }
  .dictionary-dialog header, .dictionary-dialog form:first-of-type { display: flex; align-items: center; gap: 8px; margin-block-end: 8px; }
  .dictionary-dialog h3, .dictionary-dialog input[type='search'] { flex: 1; min-width: 0; }
  .entries { display: grid; max-block-size: 30dvh; overflow: auto; padding: 4px; gap: 3px; }
  .entry { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 8px; padding: 8px; text-align: start; }
  .entry[aria-pressed='true'] { background: var(--accent-soft); }
  .entry-editor { display: grid; gap: 8px; margin-block-start: 10px; }
  .entry-editor label { display: grid; gap: 4px; }
  .dialog-actions { flex-wrap: wrap; }
</style>
