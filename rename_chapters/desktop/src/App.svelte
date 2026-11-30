<script lang="ts">
  import OcrWorkbench from './OcrWorkbench.svelte';
  import StudioFontSettings from './StudioFontSettings.svelte';
  import { ensureMediaRuntime, mediaRuntimeConsent, mediaRuntimeProgress, respondMediaRuntimeConsent } from './media-runtime';
  import { checkAppUpdate, installAppUpdate, type AppUpdateStatus } from './studio';
  import ReaderAccessDialog from './ReaderAccessDialog.svelte';
  import ReaderAccessSettings from './ReaderAccessSettings.svelte';
  import ReaderBehaviorSettings from './ReaderBehaviorSettings.svelte';
  import StudioIcon, { type IconName } from './StudioIcon.svelte';
  import Skeleton from './Skeleton.svelte';
  import { observeToast } from './toast-effect.svelte';
  import ToastHost from './ToastHost.svelte';
  import ReaderAppearance from './ReaderAppearance.svelte';
  import { migrateVBookHistory, refreshVBookReading, type OnlineVisit } from './reader-history';
  import { toast } from './toasts';
  import { onMount, tick } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import ArchiveWorkbench from './ArchiveWorkbench.svelte';
  import LibraryWorkbench from './LibraryWorkbench.svelte';
  import type { ShelfAction } from './LibraryBookActions.svelte';
  import MergeWorkbench from './MergeWorkbench.svelte';
  import ReaderStorageWorkbench from './ReaderStorageWorkbench.svelte';
  import AiToolSettings from './AiToolSettings.svelte';
  import ReaderAiChat from './ReaderAiChat.svelte';
  import OfflineVoiceSettings from "./OfflineVoiceSettings.svelte";
  import VideoSpeechCaptions from "./VideoSpeechCaptions.svelte";
  import ReaderListeningPlayer from "./ReaderListeningPlayer.svelte";
  import MediaDock from "./MediaDock.svelte";
  import { forgetListeningBook } from "./reader-listening";
  import SharedBrowserPanel from './SharedBrowserPanel.svelte';
  import StorageLocationSettings from './StorageLocationSettings.svelte';
  import ReaderWebSettings from './ReaderWebSettings.svelte';
  import SettingsServices from './SettingsServices.svelte';
  import type { LibraryItem } from './studio';
  import SplitWorkbench from './SplitWorkbench.svelte';
  import type { ImportSplitDraft } from './split-preferences';
  import TextToolsWorkbench from './TextToolsWorkbench.svelte';
  import TranslateWorkbench from './TranslateWorkbench.svelte';
  import VBookDownloadQueue from './VBookDownloadQueue.svelte';
  import VBookExtensionsWorkbench from './VBookExtensionsWorkbench.svelte';
  import LegacyRecoveryDialog from "./LegacyRecoveryDialog.svelte";
  import WikiWorkspace from './WikiWorkspace.svelte';
  import {
    applyFirstLine, applyRename, applyRenameWithFirstLine, chooseFolder, choosePython, previewFirstLine, previewRename, rowStatus,
    mediaRuntimeChoose, mediaRuntimeReset, mediaRuntimeStatus, type MediaRuntimeStatus,
    studioWebviewVersion, undoFirstLine, vbookRunnerStatus, releaseIntegrityStatus, type ReleaseIntegrityStatus,
    type LinePreview, type LineResult, type Outcome, type Preview, type Row, type VBookRunnerStatus,
  } from './studio';
  import {
    applyUiPrefs, DEFAULT_UI_PREFS, UI_TEXT_SIZES, type UiTextSize, loadUiPrefs,
    type AccentPreset, type AppLocale, type DensityMode, type MotionMode, type SurfaceStyle, type ThemeMode, type UiPrefs,
  } from './ui-prefs';
  import { SUPPORTED_LOCALES, translate, type I18nKey } from './i18n';

  const defaultFormat = '第{num}章 {title}.txt';
  const areas = [
    { id: 'library', labelKey: 'nav.library' as I18nKey },
    { id: 'chat', labelKey: 'nav.chat' as I18nKey },
    { id: 'edit', labelKey: 'nav.edit' as I18nKey },
    { id: 'files', labelKey: 'nav.files' as I18nKey },
    { id: 'browser', labelKey: 'nav.browser' as I18nKey },
    { id: 'wikidich', labelKey: 'nav.wikidich' as I18nKey },
    { id: 'settings', labelKey: 'topbar.settings' as I18nKey },
  ] as const;
  const editTools = [
    { id: 'rename', labelKey: 'subnav.rename' as I18nKey },
    { id: 'split', labelKey: 'subnav.split' as I18nKey },
    { id: 'ocr', labelKey: 'subnav.ocr' as I18nKey },
    { id: 'text', labelKey: 'subnav.text' as I18nKey },
    { id: 'translate', labelKey: 'subnav.translate' as I18nKey },
  ] as const;
  const fileTools = [
    { id: 'archive', labelKey: 'subnav.archive' as I18nKey },
    { id: 'merge', labelKey: 'subnav.merge' as I18nKey },
  ] as const;
  type Area = typeof areas[number]['id'];
  type EditTool = typeof editTools[number]['id'];
  type FileTool = typeof fileTools[number]['id'];
  type LibraryTool = 'library' | 'vbook' | 'storage';
  type Mode = EditTool | FileTool | LibraryTool | 'chat' | 'browser' | 'wikidich' | 'settings';
  let folder = $state('');
  let area = $state<Area>('library');
  let editTool = $state<EditTool>('rename');
  let fileTool = $state<FileTool>('archive');
  let libraryTool = $state<LibraryTool>('library');
  let storageBack: { area: Area; tool: LibraryTool } = { area: 'library', tool: 'library' };
  let recovery: ReturnType<typeof LegacyRecoveryDialog>;
  let library = $state<ReturnType<typeof LibraryWorkbench>>();
  let splitWorkbench = $state<ReturnType<typeof SplitWorkbench>>();
  let recoveredWiki = $state<{ account: string }>();
  let online = $state<ReturnType<typeof VBookExtensionsWorkbench>>();

  let appUpdate = $state<AppUpdateStatus>();
  let updateChecking = $state(false);
  let updateInstalling = $state(false);
  let updateNotice = $state('');

  async function checkUpdate(manual = false) {
    if (updateChecking || updateInstalling) return;
    updateChecking = true;
    updateNotice = '';
    try {
      appUpdate = await checkAppUpdate();
      if (manual && appUpdate.enabled && !appUpdate.ready) updateNotice = 'Bạn đang dùng bản mới nhất.';
    } catch (cause) {
      if (manual) updateNotice = String(cause);
    } finally {
      updateChecking = false;
    }
  }

  async function applyUpdate() {
    if (!appUpdate?.ready || updateChecking || updateInstalling || busy) return;
    updateInstalling = true;
    try { await installAppUpdate(); }
    catch (cause) { toast('error', String(cause)); }
    finally { updateInstalling = false; }
  }

  onMount(() => {
    const checkOnStart = setTimeout(() => { void checkUpdate(); }, 1200);
    void migrateVBookHistory().catch(cause => toast('error', String(cause)));
    const expiry = setInterval(() => { void refreshVBookReading().catch(() => {}); }, 60 * 60 * 1000);
    const unlisten = listen('shared-browser-show', () => changeArea('browser'));
    const forget = listen<string>('novel-studio-book-purged', ({ payload }) => forgetListeningBook(payload));
    return () => {
      clearInterval(expiry);
      clearTimeout(checkOnStart);
      void unlisten.then(stop => stop());
      void forget.then(stop => stop());
    };
  });

  async function resumeReading(visit: OnlineVisit, action?: ShelfAction) {
    changeLibraryTool('vbook');
    await tick();
    await online?.resumeOnline(visit, action, true);
  }

  let mode: Mode = $derived(
    area === 'edit' ? editTool : area === 'files' ? fileTool : area === 'library' ? libraryTool : area,
  );
  let visited = $state(new Set<Mode>(['library']));
  let python = $state('');
  let editFirstLine = $state(false);
  let forceEditFirstLine = $state(false);
  let nameFormat = $state(defaultFormat);
  let strategy = $state('content_first');
  let sortBy = $state('content');
  let filenameRegexes = $state('');
  let contentRegexes = $state('');
  let customTitles = $state('');
  let rulesOpen = $state(false);
  let renameOptionsOpen = $state(false);
  let query = $state('');
  let preview = $state<Preview | null>(null);
  let selected = $state(new Set<string>());
  let outcome = $state<Outcome | null>(null);
  let drafts = $state(new Map<string, string>());
  let lineReview = $state<LinePreview | null>(null);
  let confirmedRenameTargets = $state<string[]>([]);
  let lineOutcome = $state<{ result: LineResult; undone: boolean } | null>(null);
  let undoRevision = $state<number | null>(null);
  let textWorkbench = $state<ReturnType<typeof TextToolsWorkbench>>();
  let busy = $state<'folder' | 'python' | 'preview' | 'apply' | 'review' | 'save' | 'undo' | null>(null);
  let error = $state('');
  let needsPreview = $state(false);
  let uiPrefs = $state<UiPrefs>(loadUiPrefs());
  let readerFullscreen = $state(false);
  let railHidden = $state(localStorage.getItem('novel-studio-rail-hidden') === 'true');
  let formatInput = $state<HTMLInputElement | undefined>(undefined);
  let confirmation = $state<HTMLDialogElement | undefined>(undefined);
  let lineConfirmation = $state<HTMLDialogElement | undefined>(undefined);
  const settingsGroups = ['general', 'appearance', 'ai', 'translation', 'downloads', 'reader', 'storage', 'web', 'runtime'] as const;
  type SettingsGroup = typeof settingsGroups[number];
  const settingsIcons: Record<SettingsGroup, IconName> = {
    general: 'sliders', appearance: 'sun', ai: 'chat', translation: 'translate', downloads: 'download',
    reader: 'reader', storage: 'storage', web: 'browser', runtime: 'runtime',
  };
  let settingsGroup = $state<SettingsGroup>('general');
  let aiSection = $state<'chat' | 'voice' | 'captions'>('chat');
  const aiSections = [
    { id: 'chat', icon: 'chat', key: 'settings.ai_chat' },
    { id: 'voice', icon: 'headphones', key: 'settings.group_voice' },
    { id: 'captions', icon: 'captions', key: 'media.asr_title' },
  ] as const;
  function showVoiceSettings() { aiSection = 'voice'; showSettings('ai'); }
  function showChatSettings() { aiSection = 'chat'; showSettings('ai'); }
  let settingsMenuOpen = $state(false);
  let runtimeStatus = $state<VBookRunnerStatus | null>(null);
  let integrity = $state<ReleaseIntegrityStatus>();
  let settingsError = $state('');
  let settingsBusy = $state(false);

  const t = (key: I18nKey, params?: Record<string, string | number>) =>
    translate(uiPrefs.locale, key, params);

  const renameEligibleSet = $derived(new Set(preview?.eligible ?? []));
  const eligible = $derived.by(() => {
    if (!editFirstLine) return renameEligibleSet;
    const set = new Set<string>(preview?.eligible ?? []);
    for (const row of preview?.rows ?? []) {
      if (!row.error && (row.first_line !== undefined || forceEditFirstLine || drafts.has(row.filename))) {
        set.add(row.filename);
      }
    }
    return set;
  });
  const search = $derived(query.trim().toLowerCase());
  const visible = $derived((preview?.rows ?? []).filter((row) =>
    row.filename.toLowerCase().includes(search) || Boolean(row.proposed_name?.toLowerCase().includes(search))
  ));
  const eligibleVisible = $derived(visible.filter((row) => eligible.has(row.filename)));
  const checkedVisible = $derived(eligibleVisible.length > 0 && eligibleVisible.every((row) => selected.has(row.filename)));
  const selectedRows = $derived((preview?.rows ?? []).filter((row) => selected.has(row.filename)));
  const reviewedChanges = $derived(lineReview?.rows.filter((row) => row.current_line !== row.replacement) ?? []);
  const warnings = $derived((preview?.rows ?? []).filter((row) =>
    row.issues.length > 0 || row.status === 'missing_number' || (row.status === 'proposed' && !renameEligibleSet.has(row.filename))
  ).length);

  $effect(() => {
    applyUiPrefs(uiPrefs);
  });

  function toggleRail() {
    railHidden = !railHidden;
    localStorage.setItem('novel-studio-rail-hidden', String(railHidden));
  }

  let webviewVersion = $state<string | null>(null);
  let mediaRuntime = $state<MediaRuntimeStatus>();
  let mediaRuntimeBusy = $state(false);
  let mediaRuntimeDialog = $state<HTMLDialogElement>();

  $effect(() => {
    const dialog = mediaRuntimeDialog;
    if (!dialog) return;
    if ($mediaRuntimeConsent && !dialog.open) dialog.showModal();
    else if (!$mediaRuntimeConsent && dialog.open) dialog.close();
  });

  async function updateMediaRuntime(action: 'choose' | 'reset' | 'download' = 'choose') {
    mediaRuntimeBusy = true;
    settingsError = '';
    try {
      if (action === 'download') mediaRuntime = await ensureMediaRuntime() ?? mediaRuntime;
      else mediaRuntime = await (action === 'reset' ? mediaRuntimeReset() : mediaRuntimeChoose());
    } catch (cause) {
      settingsError = String(cause);
    } finally {
      mediaRuntimeBusy = false;
    }
  }

  async function loadRuntimeSettings() {
    settingsError = '';
    settingsBusy = true;
    try {
      const [status, webview, video] = await Promise.all([vbookRunnerStatus(), studioWebviewVersion(), mediaRuntimeStatus()]);
      mediaRuntime = video;
      webviewVersion = webview;
      runtimeStatus = status;
      integrity = await releaseIntegrityStatus();
    } catch (cause) {
      settingsError = String(cause);
    } finally {
      settingsBusy = false;
    }
  }

  function chooseSettingsGroup(group: SettingsGroup) {
    settingsMenuOpen = false;
    settingsGroup = group;
    if (group === 'runtime' && !settingsBusy) void loadRuntimeSettings();
  }

  function showSettings(group: SettingsGroup) {
    changeArea('settings');
    if (area === 'settings') chooseSettingsGroup(group);
  }

  function clearPreview() {
    preview = null;
    selected = new Set();
    drafts = new Map();
    lineReview = null;
    confirmedRenameTargets = [];
    query = '';
  }

  function changeArea(next: Area) {
    if (area === next || busy) return;
    area = next;
    if (next !== 'edit') visited = new Set(visited).add(next === 'files' ? fileTool : next === 'library' ? libraryTool : next);
    window.scrollTo(0, 0);

  }

  function showReaderStorage() {
    if (area === 'library' && libraryTool === 'storage') return;
    storageBack = { area, tool: libraryTool };
    changeArea('library');
    changeLibraryTool('storage');
  }

  function backFromStorage() {
    changeLibraryTool(storageBack.tool);
    changeArea(storageBack.area);
  }

  function changeLibraryTool(next: LibraryTool) {
    if (libraryTool === next || busy) return;
    libraryTool = next;
    visited = new Set(visited).add(next);
    window.scrollTo(0, 0);
  }

  function changeFileTool(next: FileTool) {
    if (fileTool === next || busy) return;
    fileTool = next;
    visited = new Set(visited).add(next);
    window.scrollTo(0, 0);
  }

  function changeEditTool(next: EditTool) {
    if (editTool === next || busy) return;
    editTool = next;
    if (next === 'text' || next === 'split' || next === 'translate') {
      visited = new Set(visited).add(next);
    }
    window.scrollTo(0, 0);
  }

  async function splitImportedBook(book: LibraryItem) {
    if (busy) return;
    changeArea('edit');
    changeEditTool('split');
    await tick();
    await splitWorkbench?.openBook(book);
  }

  async function splitImportDraft(draft: ImportSplitDraft, finish: (replaced: boolean) => boolean, cancel: () => void) {
    changeArea('edit');
    changeEditTool('split');
    await tick();
    await splitWorkbench?.openDraft(draft, finish, async () => {
      changeArea('library');
      changeLibraryTool('library');
      await tick();
      await library?.reload();
      cancel();
    });
  }

  async function readSplitBook(id: number) {
    changeArea('library');
    changeLibraryTool('library');
    await tick();
    await library?.readNewBook(id);
  }

  function changedRules() {
    if (preview) needsPreview = true;
    clearPreview();
    error = '';
  }

  function useOnlineTitles(titles: string[]) {
    if (busy || !titles.length) return false;
    if (customTitles.trim() && !window.confirm('Thay danh sách tiêu đề đang nhập?')) return false;
    changeArea('edit');
    changeEditTool('rename');
    customTitles = titles.join('\n');
    renameOptionsOpen = true;
    changedRules();
    void tick().then(() => document.getElementById('custom-titles')?.focus());
    return true;
  }

  function sendOnlineTitlesToTextOps(titles: string[]) {
    if (busy || !titles.length) return false;
    changeArea('edit');
    changeEditTool('text');
    void tick().then(() => textWorkbench?.openQuickToc(titles));
    return true;
  }

  function joinFolderFile(dir: string, filename: string): string {
    const sep = dir.includes('\\') ? '\\' : '/';
    return dir.endsWith('\\') || dir.endsWith('/') ? `${dir}${filename}` : `${dir}${sep}${filename}`;
  }

  async function openFileInTextOps(filename: string) {
    if (!folder || busy) return;
    const fullPath = joinFolderFile(folder, filename);
    changeArea('edit');
    changeEditTool('text');
    await tick();
    await textWorkbench?.openFile(fullPath);
  }

  function insertToken(token: string) {
    if (!formatInput) return;
    const start = formatInput.selectionStart ?? nameFormat.length;
    const end = formatInput.selectionEnd ?? start;
    nameFormat = nameFormat.slice(0, start) + token + nameFormat.slice(end);
    changedRules();
    requestAnimationFrame(() => {
      formatInput?.focus();
      formatInput?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function pickFolder() {
    if (busy) return;
    busy = 'folder';
    error = '';
    try {
      const path = await chooseFolder();
      if (path) {
        folder = path;
        clearPreview();
        outcome = null;
        lineOutcome = null;
        undoRevision = null;
        needsPreview = false;
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function pickPython() {
    if (busy) return;
    busy = 'python';
    error = '';
    try {
      const executable = await choosePython();
      if (executable) {
        python = executable;
        changedRules();
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function scan() {
    if (!folder || busy) return;
    busy = 'preview';
    error = '';
    outcome = null;
    clearPreview();
    try {
      preview = await previewRename({
        name_format: nameFormat,
        strategy,
        sort_by: sortBy,
        filename_regexes: filenameRegexes.split('\n').filter((item) => item.trim()),
        content_regexes: contentRegexes.split('\n').filter((item) => item.trim()),
        custom_titles: customTitles.trim() ? customTitles.trim().split('\n') : null,
        include_first_line: editFirstLine,
      });
      if (editFirstLine) {
        const next = new Set<string>(preview.eligible);
        for (const row of preview.rows) {
          if (!row.error && (row.first_line !== undefined || forceEditFirstLine)) {
            next.add(row.filename);
          }
        }
        selected = next;
      } else {
        selected = new Set(preview.eligible);
      }
      needsPreview = false;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  function draftFor(row: Row) {
    const existing = drafts.get(row.filename);
    if (existing !== undefined) return existing;
    if (row.first_line !== undefined) return row.first_line;
    if (forceEditFirstLine && row.proposed_name) {
      return row.proposed_name.replace(/\.txt$/i, '');
    }
    return '';
  }

  function editDraft(file: string, replacement: string) {
    drafts = new Map(drafts).set(file, replacement);
  }

  function rowHasFirstLineTarget(row: Row): boolean {
    if (row.error) return false;
    if (row.first_line !== undefined) return true;
    if (drafts.has(row.filename)) return true;
    return forceEditFirstLine && Boolean(row.proposed_name);
  }

  function toggleEditFirstLine(checked: boolean) {
    editFirstLine = checked;
    if (!checked) forceEditFirstLine = false;
    if (folder) void scan();
  }

  function toggleForceFirstLine(checked: boolean) {
    forceEditFirstLine = checked;
    if (!preview) return;
    const next = new Set(selected);
    if (checked) {
      for (const row of preview.rows) {
        if (rowHasFirstLineTarget(row)) next.add(row.filename);
      }
    } else {
      for (const row of preview.rows) {
        if (row.first_line === undefined && !drafts.has(row.filename) && !renameEligibleSet.has(row.filename)) {
          next.delete(row.filename);
        }
      }
    }
    selected = next;
  }

  async function reviewLinesOrRename() {
    if (!preview || !selectedRows.length || busy) return;
    const renameTargets = selectedRows
      .filter((row) => renameEligibleSet.has(row.filename))
      .map((row) => row.filename);

    if (!editFirstLine) {
      confirmedRenameTargets = renameTargets;
      confirmation?.showModal();
      return;
    }

    const lineCandidates = selectedRows.filter(rowHasFirstLineTarget);
    if (!lineCandidates.length && renameTargets.length > 0) {
      confirmedRenameTargets = renameTargets;
      confirmation?.showModal();
      return;
    }

    error = '';
    busy = 'review';
    try {
      confirmedRenameTargets = renameTargets;
      lineReview = await previewFirstLine(
        preview.revision,
        lineCandidates.map((row) => ({
          file: row.filename,
          replacement: draftFor(row),
        })),
      );
      await tick();
      lineConfirmation?.showModal();
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function applyCombined(applyLine: boolean, applyRenameFlag: boolean) {
    if (!preview || busy) return;
    const scanRevision = preview.revision;
    const lineRev = applyLine && reviewedChanges.length ? (lineReview?.revision ?? null) : null;
    const renameTargets = applyRenameFlag ? [...confirmedRenameTargets] : [];
    lineConfirmation?.close();
    if (!lineRev && !renameTargets.length) return;

    busy = 'save';
    error = '';
    outcome = null;
    try {
      if (lineRev !== null) {
        const res = await applyRenameWithFirstLine(scanRevision, renameTargets, lineRev);
        if (res.rename) outcome = res.rename;
        if (res.first_line) {
          lineOutcome = { result: res.first_line, undone: false };
          undoRevision = res.first_line.undo_revision;
        }
      } else if (renameTargets.length > 0) {
        outcome = await applyRename(scanRevision, renameTargets);
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      clearPreview();
      needsPreview = true;
      busy = null;
    }
  }

  async function writeLines(action: 'undo', revision: number) {
    if (busy) return;
    busy = action;
    error = '';
    try {
      const result = await undoFirstLine(revision);
      lineOutcome = { result, undone: true };
      undoRevision = result.undo_revision;
    } catch (cause) {
      error = String(cause);
    } finally {
      clearPreview();
      needsPreview = true;
      busy = null;
    }
  }

  function check(names: string[], checked: boolean) {
    const next = new Set(selected);
    for (const name of names) {
      if (checked) next.add(name);
      else next.delete(name);
    }
    selected = next;
  }

  async function confirmApply() {
    confirmation?.close();
    if (!preview || !selected.size || busy) return;
    const revision = preview.revision;
    const selection = confirmedRenameTargets.length ? confirmedRenameTargets : Array.from(selected);
    busy = 'apply';
    error = '';
    outcome = null;
    try {
      outcome = await applyRename(revision, selection);
    } catch (cause) {
      error = String(cause);
    } finally {
      clearPreview();
      needsPreview = true;
      busy = null;
    }
  }
  observeToast("error", () => error);
  observeToast("progress", () => settingsBusy && runtimeStatus ? 'Đang cập nhật môi trường chạy…' : '');
  observeToast("error", () => settingsError);
  observeToast(() => outcome?.failure ? 'error' : 'success', () => outcome ? `Đã đổi tên ${outcome.renamed.length} tệp.${outcome.failure ? '\nDừng tại ' + outcome.failure.operation.source + ': ' + outcome.failure.error : ''}` : null);
  observeToast(() => lineOutcome?.result.failure ? 'error' : 'success', () => lineOutcome ? `${lineOutcome.undone ? 'Đã hoàn tác' : 'Đã lưu dòng đầu của'} ${lineOutcome.result.changed.length} tệp.${lineOutcome.result.failure ? '\nDừng tại ' + lineOutcome.result.failure.file + ': ' + lineOutcome.result.failure.error : ''}${lineOutcome.result.failure?.recovery_dir ? '\nThư mục phục hồi: ' + lineOutcome.result.failure.recovery_dir : ''}` : null);
</script>

<header class="masthead" class:rail-hidden={railHidden} hidden={readerFullscreen} inert={readerFullscreen}>
  <div class="brand" aria-label={t('app.name')}>
    <span class="book-mark" aria-hidden="true"></span>
    <span class="rail-label">{t('app.name')}</span>
  </div>
  <nav class="area-nav" aria-label={t('nav.aria')}>
    {#each areas as item (item.id)}
      <button type="button" aria-current={area === item.id ? 'page' : undefined} aria-label={t(item.labelKey)}
        disabled={busy !== null} onclick={() => changeArea(item.id)}>
        <span class="rail-glyph"><StudioIcon name={item.id} /></span><span class="rail-label">{t(item.labelKey)}</span>
      </button>
    {/each}
    {#if appUpdate?.ready}
      <button type="button" aria-label="Khởi động lại để cập nhật" title={`Cập nhật ${appUpdate.ready}`}
        disabled={busy !== null || updateInstalling || updateChecking} onclick={applyUpdate}>
        <span class="rail-glyph"><StudioIcon name="download" /></span><span class="rail-label">Cập nhật</span>
      </button>
    {/if}
  </nav>
  <button type="button" class="rail-theme" aria-label={railHidden ? 'Ghim thanh điều hướng' : 'Thu gọn thanh điều hướng'} title={railHidden ? 'Ghim thanh điều hướng' : 'Thu gọn thanh điều hướng'} onclick={toggleRail}>
    <span class="rail-glyph"><StudioIcon name={railHidden ? 'pin' : 'panel'} /></span>
  </button>
</header>

<ReaderListeningPlayer onOfflineSettings={showVoiceSettings} inBrowser={mode === 'browser'} onSourceSettings={async (id) => {
  changeArea('library');
  changeLibraryTool('vbook');
  await tick();
  online?.openListeningExtensionSettings(id);
}} />

<MediaDock inBrowser={mode === 'browser'} />

<LegacyRecoveryDialog bind:this={recovery} onRestored={result => {
  if (result.reader) void library?.reload();
  if (result.wikidich) recoveredWiki = { account: result.wikidich.account };
}} />

<svelte:window oncontextmenu={event => event.preventDefault()} />

<main class:reader-main={area === 'library'} class:browser-main={area === 'browser'} class:chat-main={area === 'chat'}>
  {#if area === 'library' && !readerFullscreen}
    <nav class="mode-switch" aria-label={t('subnav.library_aria')}>
      <button type="button" aria-pressed={libraryTool === 'library'} disabled={busy !== null}
        onclick={() => changeLibraryTool('library')}><StudioIcon name="library" size={17} />{t('subnav.library')}</button>
      <button type="button" aria-pressed={libraryTool === 'vbook'} disabled={busy !== null}
        onclick={() => changeLibraryTool('vbook')}><StudioIcon name="reader" size={17} />{t('subnav.vbook')}</button>
      <VBookDownloadQueue />
    </nav>
  {:else if area === 'edit'}
    <nav class="mode-switch edit-mode-nav" aria-label={t('subnav.edit_aria')}>
      {#each editTools as tool (tool.id)}
        <button type="button" aria-pressed={editTool === tool.id} disabled={busy !== null}
          aria-label={t(tool.labelKey)} title={t(tool.labelKey)} onclick={() => changeEditTool(tool.id)}>
          <StudioIcon name={tool.id} size={18} /><span>{t(tool.labelKey)}</span>
        </button>
      {/each}
    </nav>
  {:else if area === 'files'}
    <nav class="mode-switch" aria-label={t('subnav.files_aria')}>
      {#each fileTools as tool (tool.id)}
        <button type="button" aria-pressed={fileTool === tool.id} disabled={busy !== null}
          onclick={() => changeFileTool(tool.id)}><StudioIcon name={tool.id} size={17} />{t(tool.labelKey)}</button>
      {/each}
    </nav>
  {/if}
  {#if visited.has('library')}
    <div hidden={mode !== 'library'}><LibraryWorkbench onSplit={splitImportedBook} onSplitDraft={splitImportDraft} bind:this={library} onRecover={() => recovery.open()} onOpenOnline={resumeReading} onStorage={showReaderStorage} locale={uiPrefs.locale} active={mode === 'library'}
      onFullscreenChange={(enabled) => (readerFullscreen = enabled)} onTranslationSettings={() => showSettings('translation')} /></div>
  {/if}
  {#if visited.has('vbook')}
    <div hidden={mode !== 'vbook'}>
      <VBookExtensionsWorkbench locale={uiPrefs.locale} onAiSettings={showChatSettings} onVoiceSettings={showVoiceSettings} active={mode === 'vbook'} onRestoreMedia={() => { changeArea('library'); changeLibraryTool('vbook'); }} onFullscreenChange={(enabled) => (readerFullscreen = enabled)} bind:this={online} onStorage={showReaderStorage} onBackToLibrary={() => changeLibraryTool('library')} parentBusy={busy !== null} onUseTitles={useOnlineTitles} onSendTitlesToTextOps={sendOnlineTitlesToTextOps} />
    </div>
  {/if}
  {#if mode === 'storage'}
    <ReaderStorageWorkbench onBack={backFromStorage} />
  {/if}
  {#if visited.has('split')}
    <div hidden={mode !== 'split'}><SplitWorkbench bind:this={splitWorkbench} onReadBook={readSplitBook} parentBusy={busy !== null} /></div>
  {/if}
  {#if mode === 'ocr'}<OcrWorkbench />{/if}
  {#if visited.has('text')}
    <div hidden={mode !== 'text'}><TextToolsWorkbench bind:this={textWorkbench} active={mode === 'text'} {python} onPickPython={pickPython} parentBusy={busy !== null} /></div>
  {/if}
  {#if visited.has('translate')}
    <div hidden={mode !== 'translate'}>
      <TranslateWorkbench
        active={mode === 'translate'}
        parentBusy={busy !== null}
        onTranslationSettings={() => showSettings('translation')}
      />
    </div>
  {/if}
  {#if visited.has('archive')}
    <div hidden={mode !== 'archive'}><ArchiveWorkbench parentBusy={busy !== null} /></div>
  {/if}
  {#if visited.has('merge')}
    <div hidden={mode !== 'merge'}><MergeWorkbench parentBusy={busy !== null} /></div>
  {/if}
  {#if visited.has('browser')}
    <div hidden={mode !== 'browser'}><SharedBrowserPanel active={mode === 'browser'} onOpenSource={async (url, source) => {
      changeArea('library');
      changeLibraryTool('vbook');
      await tick();
      await online?.openMatchedUrl(source, url);
    }} /></div>
  {/if}
  {#if visited.has('wikidich')}
    <div hidden={mode !== 'wikidich'}><WikiWorkspace onRecover={() => recovery.open()} {recoveredWiki} active={mode === 'wikidich'} parentBusy={busy !== null} /></div>
  {/if}
  {#if visited.has('chat')}
    <div hidden={mode !== 'chat'}><ReaderAiChat embedded active={mode === 'chat'} onSettings={showChatSettings} /></div>
  {/if}
  {#if mode === 'settings'}
<section class="settings-page" aria-labelledby="studio-settings-title">
  <header class="heading">
    <h1 id="studio-settings-title">{t('settings.title')}</h1>
  </header>
  <div class="settings-layout">
    <div class="settings-sidebar">
      <button type="button" class="settings-tab settings-menu-trigger" aria-expanded={settingsMenuOpen} aria-controls="settings-navigation"
        onclick={() => { settingsMenuOpen = !settingsMenuOpen; }}>
        <StudioIcon name={settingsIcons[settingsGroup]} size={18} /><span>{t(`settings.group_${settingsGroup}`)}</span>
        <StudioIcon name="more" size={19} />
      </button>
      <nav id="settings-navigation" class="settings-navigation" class:settings-menu-open={settingsMenuOpen} aria-label={t('settings.title')}>
        {#each settingsGroups as group (group)}
          <button type="button" class="settings-tab" aria-current={settingsGroup === group ? 'page' : undefined}
            onclick={() => chooseSettingsGroup(group)}><StudioIcon name={settingsIcons[group]} size={18} /><span>{t(`settings.group_${group}`)}</span></button>
        {/each}
      </nav>
    </div>
    <div class="settings-content">
      {#key settingsGroup}
      <div class="settings-panel">
  {#if settingsGroup === 'general'}
  <section class="settings-section">
    <h2>{t('settings.group_general')}</h2>
    <div class="settings-field">
      <label for="studio-locale-select">{t('settings.language_label')}</label>
      <select
        id="studio-locale-select"
        value={uiPrefs.locale}
        onchange={(e) => {
          uiPrefs = { ...uiPrefs, locale: e.currentTarget.value as AppLocale };
        }}
      >
        {#each SUPPORTED_LOCALES as item (item.code)}
          <option value={item.code}>{item.nativeLabel} ({item.label})</option>
        {/each}
      </select>
      <p class="field-help">{t('settings.language_hint')}</p>
    </div>

  </section>

  <ReaderAccessSettings />
  {#if appUpdate?.enabled}
    <section class="settings-section" aria-labelledby="app-update-heading">
      <h2 id="app-update-heading">Cập nhật ứng dụng</h2>
      <p class="field-help">Phiên bản {appUpdate.current}{appUpdate.ready ? ` · ${appUpdate.ready} đã sẵn sàng` : ''}</p>
      {#if updateNotice}<p class="field-help" role="status">{updateNotice}</p>{/if}
      {#if appUpdate.ready}
        <button type="button" class="button primary icon-label" disabled={updateInstalling || updateChecking || !!busy} onclick={applyUpdate}>
          <StudioIcon name="refresh" size={17} /> Khởi động lại để cập nhật
        </button>
      {:else}
        <button type="button" class="button icon-label" disabled={updateChecking} onclick={() => checkUpdate(true)}>
          <StudioIcon name="download" size={17} /> {updateChecking ? 'Đang kiểm tra…' : 'Kiểm tra cập nhật'}
        </button>
      {/if}
    </section>
  {/if}

  {:else if settingsGroup === 'appearance'}
  <StudioFontSettings />
  <section class="settings-section">
    <h2>{t('settings.section_appearance')}</h2>
    <div class="settings-grid">
      <label class="settings-field">
        <span>{t('settings.ui_text_size')}</span>
        <select value={uiPrefs.textSize} onchange={event => {
          uiPrefs = { ...uiPrefs, textSize: event.currentTarget.value as UiTextSize };
        }}>
          {#each UI_TEXT_SIZES as size (size)}
            <option value={size}>{size === '100' ? t('settings.ui_text_auto') : size + '%'}</option>
          {/each}
        </select>
      </label>
      <label class="settings-field">
        <span>{t('settings.theme_label')}</span>
        <select
          value={uiPrefs.theme}
          onchange={(e) => {
            uiPrefs = { ...uiPrefs, theme: e.currentTarget.value as ThemeMode };
          }}
        >
          <option value="system">{t('settings.theme_system')}</option>
          <option value="light">{t('settings.theme_light')}</option>
          <option value="dark">{t('settings.theme_dark')}</option>
        </select>
      </label>
      <label class="settings-field">
        <span>{t('settings.accent_label')}</span>
        <select
          value={uiPrefs.accent}
          onchange={(e) => {
            uiPrefs = { ...uiPrefs, accent: e.currentTarget.value as AccentPreset };
          }}
        >
          <option value="ocean">Ocean Blue</option>
          <option value="forest">Forest</option>
          <option value="indigo">Indigo</option>
          <option value="amber">Amber</option>
          <option value="rose">Rose</option>
        </select>
      </label>
      <label class="settings-field">
        <span>{t('settings.surface_label')}</span>
        <select
          value={uiPrefs.surface}
          onchange={(e) => {
            uiPrefs = { ...uiPrefs, surface: e.currentTarget.value as SurfaceStyle };
          }}
        >
          <option value="editorial">Editorial</option>
          <option value="glass">Glass</option>
          <option value="crisp">Crisp</option>
        </select>
      </label>
      <label class="settings-field">
        <span>{t('settings.density_label')}</span>
        <select
          value={uiPrefs.density}
          onchange={(e) => {
            uiPrefs = { ...uiPrefs, density: e.currentTarget.value as DensityMode };
          }}
        >
          <option value="comfortable">Comfortable</option>
          <option value="compact">Compact</option>
        </select>
      </label>
      <label class="settings-field">
        <span>{t('settings.motion_label')}</span>
        <select
          value={uiPrefs.motion}
          onchange={(e) => {
            uiPrefs = { ...uiPrefs, motion: e.currentTarget.value as MotionMode };
          }}
        >
          <option value="full">Full</option>
          <option value="reduced">Reduced</option>
          <option value="none">None</option>
        </select>
      </label>
    </div>
    <div><button class="button" type="button" onclick={() => {
      const { locale } = uiPrefs;
      uiPrefs = { ...DEFAULT_UI_PREFS, locale };
    }}>{t('settings.appearance_reset')}</button></div>
  </section>

  <ReaderAppearance posterScale={uiPrefs.posterScale} changeScale={posterScale => (uiPrefs = { ...uiPrefs, posterScale })} value={uiPrefs.readerLayout} change={(readerLayout) => (uiPrefs = { ...uiPrefs, readerLayout })} />

  {:else if settingsGroup === 'runtime'}
  <section class="settings-section">
    <h2>{t('settings.group_runtime')}</h2>
    <div class="settings-field">
      <span>Python</span>
      <div class="settings-path-row">
        <input type="text" aria-label="Python" readonly value={python || t('settings.python_default')} />
        <button class="button icon-label" type="button" onclick={pickPython} disabled={busy !== null}><StudioIcon name="files" size={17} />{t('settings.python_pick')}</button>
      </div>
    </div>

        {#if settingsBusy && !runtimeStatus}<Skeleton />{/if}
    <div class="settings-runtime-head">
      <h3>{t('settings.section_runtime')}</h3>
      {#if runtimeStatus}
        <span
          class="runtime-status-pill"
          class:is-ready={runtimeStatus.ready}
          class:is-mock={runtimeStatus.mock_mode}
        >
          {runtimeStatus.mock_mode
            ? t('settings.runtime_mock')
            : runtimeStatus.ready
              ? t('settings.runtime_ready')
              : t('settings.runtime_missing')}
        </span>
      {/if}
    </div>
    {#if runtimeStatus}
      <div class="stat-box">
        <div>
          <span>vBook</span>
          <strong>{runtimeStatus.ready ? 'Rust' : runtimeStatus.message}</strong>
        </div>
        <div>
          <span>WebView</span>
          <strong>{webviewVersion ?? '—'}</strong>
        </div>
        {#if integrity}
          <div>
            <span>{t('runtime.integrity')}</span>
            <strong>{t(integrity.state === 'verified' ? 'runtime.verified' : integrity.state === 'failed' ? 'runtime.failed' : 'runtime.dev')}</strong>
          </div>
        {/if}
      </div>
    {/if}
    <div class="settings-field">
      <span>FFmpeg</span>
      <div class="settings-path-row">
        <input type="text" aria-label="FFmpeg" readonly value={mediaRuntime?.path ?? t('settings.runtime_missing')} />
        <button class="button icon-label" type="button" onclick={() => updateMediaRuntime()}
          disabled={mediaRuntimeBusy || settingsBusy}><StudioIcon name="files" size={17} /> {t('runtime.ffmpeg_pick')}</button>
        {#if mediaRuntime?.download_bytes && !mediaRuntime.ready}
          <button class="button icon-label" type="button" onclick={() => updateMediaRuntime('download')}
            disabled={mediaRuntimeBusy || settingsBusy}><StudioIcon name="download" size={17} /> {t('runtime.ffmpeg_download')}</button>
        {/if}
        {#if mediaRuntime?.source === 'custom'}
          <button class="button subtle" type="button" onclick={() => updateMediaRuntime('reset')}
            disabled={mediaRuntimeBusy || settingsBusy}>{t('settings.runtime_default')}</button>
        {/if}
      </div>
      {#if $mediaRuntimeProgress}
        <small>{t('runtime.ffmpeg_loading')}</small>
        <progress aria-label={t('runtime.ffmpeg_loading')} max={$mediaRuntimeProgress.total} value={$mediaRuntimeProgress.bytes}></progress>
      {:else if mediaRuntime}
        <small>{t(!mediaRuntime.ready ? 'runtime.ffmpeg_missing' : mediaRuntime.source === 'downloaded'
          ? 'runtime.ffmpeg_downloaded' : mediaRuntime.source === 'custom' ? 'runtime.ffmpeg_custom' : 'runtime.ffmpeg_system')}</small>
      {/if}
    </div>
    {#if integrity?.detail}<p class="notice error" role="status">{integrity.detail}</p>{/if}
  </section>
  {:else if settingsGroup === 'ai'}
    <nav class="mode-switch ai-settings-switch" aria-label={t('settings.group_ai')}>
      {#each aiSections as section (section.id)}
        <button type="button" aria-pressed={aiSection === section.id} onclick={() => { aiSection = section.id; }}>
          <StudioIcon name={section.icon} size={17} /> {t(section.key)}
        </button>
      {/each}
    </nav>
    {#if aiSection === 'voice'}
      <OfflineVoiceSettings locale={uiPrefs.locale} />
    {:else if aiSection === 'captions'}
      <section class="panel settings-panel"><VideoSpeechCaptions manager locale={uiPrefs.locale} /></section>
    {:else}
      <AiToolSettings locale={uiPrefs.locale} onInstall={async () => {
      changeArea('library');
      changeLibraryTool('vbook');
      await tick();
      await online?.openAiCatalog();
    }} onConfigure={async id => {
      changeArea('library');
      changeLibraryTool('vbook');
      await tick();
      await online?.openListeningExtensionSettings(id);
    }} />
    {/if}
  {:else if settingsGroup === 'downloads' || settingsGroup === 'reader'}
    <ReaderBehaviorSettings section={settingsGroup} />
  {:else if settingsGroup === 'storage'}
    <StorageLocationSettings onInventory={showReaderStorage} />
  {:else if settingsGroup === 'web'}
    <ReaderWebSettings />
  {:else}
    <SettingsServices group="translation" />
  {/if}
      </div>
      {/key}
    </div>
  </div>
</section>
  {/if}
  {#if mode === 'rename'}
  <section class="heading rename-heading">
    <div>
      <h1>Đổi tên chương</h1>
    </div>
    <button class="button primary icon-label" type="button" onclick={pickFolder} disabled={busy !== null}>
      <StudioIcon name="files" size={18} />{busy === 'folder' ? 'Đang mở…' : folder ? 'Đổi thư mục' : 'Chọn thư mục'}
    </button>
  </section>

  <div class="rename-toolbar">
    <div class="folder-line">
      <StudioIcon name="files" size={17} />
      <span class="folder-path" title={folder}>{folder || 'Chưa chọn thư mục'}</span>
    </div>
    <button class="studio-icon-btn" type="button" aria-label="Quy tắc đặt tên"
      title="Quy tắc đặt tên" aria-expanded={rulesOpen} aria-controls="rename-rules"
      onclick={() => { rulesOpen = !rulesOpen; }}>
      <StudioIcon name="sliders" />
    </button>
    <button class="button icon-label" type="button" onclick={scan} disabled={!folder || busy !== null}>
      <StudioIcon name="eye" size={18} />{busy === 'preview' ? 'Đang xem trước…' : 'Xem trước'}
    </button>
  </div>

  <div class="rename-line-bar">
    <label>
      <input
        id="rename-edit-first-line"
        type="checkbox"
        checked={editFirstLine}
        disabled={busy !== null}
        onchange={(e) => toggleEditFirstLine(e.currentTarget.checked)}
      />
      <span>Sửa dòng đầu của file</span>
    </label>
    {#if editFirstLine}
      <label>
        <input
          id="rename-force-first-line"
          type="checkbox"
          checked={forceEditFirstLine}
          disabled={busy !== null}
          onchange={(e) => toggleForceFirstLine(e.currentTarget.checked)}
        />
        <span>Bắt buộc sửa (kể cả khi lỗi)</span>
      </label>
    {/if}
  </div>

  <div class="workspace" class:rules-open={rulesOpen}>
    <aside id="rename-rules" hidden={!rulesOpen} aria-label="Quy tắc đặt tên">
      <div class="rules-heading">
        <h2>Quy tắc đặt tên</h2>
        <button class="studio-icon-btn" type="button" aria-label="Ẩn quy tắc" title="Ẩn quy tắc" onclick={() => { rulesOpen = false; }}>
          <StudioIcon name="close" size={16} />
        </button>
      </div>
      <fieldset disabled={busy !== null}>
        <label for="name-format">{editFirstLine ? 'Mẫu tên mới & dòng đầu' : 'Mẫu tên mới'}</label>
        <input id="name-format" class="format" bind:this={formatInput} bind:value={nameFormat} oninput={changedRules} />
        <div class="tokens" aria-label="Chèn biến vào mẫu tên">
          <button type="button" onclick={() => insertToken('{num}')}>{'{num}'}</button>
          <button type="button" onclick={() => insertToken('{title}')}>{'{title}'}</button>
        </div>

        <label for="strategy">Ưu tiên lấy số và tiêu đề từ</label>
        <select id="strategy" bind:value={strategy} onchange={changedRules}>
          <option value="content_first">Dòng đầu nội dung</option>
          <option value="filename_first">Tên file</option>
        </select>

        <label for="sort">Sắp xếp theo số trong</label>
        <select id="sort" bind:value={sortBy} onchange={changedRules}>
          <option value="content">Nội dung</option>
          <option value="filename">Tên file</option>
        </select>

        <details bind:open={renameOptionsOpen}>
          <summary><StudioIcon name="chevron" size={15} />Tuỳ chọn nâng cao</summary>
          <label for="regex-filename">Regex tên file</label>
          <textarea id="regex-filename" rows="2" bind:value={filenameRegexes} oninput={changedRules}
            placeholder="Mỗi dòng một biểu thức"></textarea>
          <label for="regex-content">Regex dòng đầu</label>
          <textarea id="regex-content" rows="2" bind:value={contentRegexes} oninput={changedRules}
            placeholder="Mỗi dòng một biểu thức"></textarea>
          <label for="custom-titles">Tiêu đề tùy chỉnh</label>
          <textarea id="custom-titles" rows="3" bind:value={customTitles} oninput={changedRules}
            placeholder="Mỗi dòng một tiêu đề, theo thứ tự sắp xếp"></textarea>
        </details>
      </fieldset>
      <div class="runtime">
        <span>Python · {python || 'Mặc định'}</span>
        <button type="button" class="runtime-button" onclick={pickPython} disabled={busy !== null}>
          {busy === 'python' ? 'Đang mở…' : 'Chọn Python…'}
        </button>
      </div>
    </aside>

    <section class="proof" aria-label="Bản xem trước" aria-busy={busy !== null}>
      <div class="proof-head">
        <div>
          <h2>Bản xem trước</h2>
          {#if preview}
            <p class="summary">{preview.rows.length} file · {preview.eligible.length} có thể đổi{warnings ? ` · ${warnings} cần xem lại` : ''}</p>
          {/if}
        </div>
        {#if preview?.rows.length}
          <input class="search" type="search" aria-label="Tìm tên chương" placeholder="Tìm tên chương…" bind:value={query} />
        {/if}
      </div>

      {#if lineOutcome}
        {@const { result, undone } = lineOutcome}
        <div>
          {#if result.changed.length}
            <details class="backups">
              <summary>Bản sao dòng đầu trước khi {undone ? 'hoàn tác' : 'lưu'}</summary>
              <ul>
                {#each result.changed as change (change.file)}
                  <li>{change.file} · {change.backup}</li>
                {/each}
              </ul>
            </details>
          {/if}
        </div>
      {/if}

      <div class="proof-body">
        {#if preview?.rows.length && visible.length}
          <table>
            <thead>
              <tr>
                <th class="check-cell" scope="col">
                  <input type="checkbox" aria-label="Chọn tất cả file hợp lệ đang hiển thị" checked={checkedVisible}
                    disabled={!eligibleVisible.length || busy !== null}
                    onchange={(event) => check(eligibleVisible.map((row) => row.filename), event.currentTarget.checked)} />
                </th>
                <th scope="col">Tên hiện tại</th>
                <th class="direction" scope="col" aria-label="Đổi thành">→</th>
                <th scope="col">Tên sau khi đổi</th>
                {#if editFirstLine}
                  <th scope="col">Dòng đầu thay thế</th>
                {/if}
              </tr>
            </thead>
            <tbody>
              {#each visible as row (row.filename)}
                {@const available = eligible.has(row.filename)}
                <tr class:chosen={selected.has(row.filename)}>
                  <td class="check-cell">
                    <input type="checkbox" aria-label={`Chọn ${row.filename}`} checked={selected.has(row.filename)}
                      disabled={!available || busy !== null}
                      onchange={(event) => check([row.filename], event.currentTarget.checked)} />
                  </td>
                  <td>
                    <span class="filename">{row.filename}</span>
                    {#if row.error}<small class="row-error" title={row.error}>Không đọc được nội dung</small>{/if}
                    <div>
                      <button type="button" class="mini-btn row-open-btn" disabled={busy !== null}
                        onclick={() => void openFileInTextOps(row.filename)}>Mở sửa</button>
                    </div>
                  </td>
                  <td class="direction" aria-hidden="true">→</td>
                  <td>
                    <span class="filename next-name">{row.proposed_name ?? '—'}</span>
                    <small class:row-error={row.issues.length > 0}>{rowStatus(row, renameEligibleSet.has(row.filename))}</small>
                  </td>
                  {#if editFirstLine}
                    <td>
                      <input type="text" aria-label={`Dòng đầu thay thế cho ${row.filename}`} value={draftFor(row)}
                        placeholder={row.first_line === undefined ? 'Nhập dòng thay thế' : undefined} disabled={busy !== null}
                        oninput={(event) => editDraft(row.filename, event.currentTarget.value)} />
                    </td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <div class="empty">
            <div class="paper" aria-hidden="true"><span></span><span></span><span></span></div>
            {#if busy === 'preview' || busy === 'apply' || busy === 'save' || busy === 'undo'}
              <Skeleton />
            {:else if !folder}
              <h3>Chọn thư mục chứa chương</h3>
              <p>Các file .txt sẽ xuất hiện tại đây sau khi xem trước.</p>
            {:else if preview && !preview.rows.length}
              <h3>Thư mục chưa có file .txt</h3>
            {:else if preview}
              <h3>Không tìm thấy tên phù hợp</h3>
            {:else}
              <h3>{needsPreview ? 'Xem trước lại để tiếp tục' : 'Sẵn sàng xem trước'}</h3>
              <p>Chỉnh mẫu tên bên trái rồi bấm Xem trước.</p>
            {/if}
          </div>
        {/if}
      </div>

      <footer class="proof-footer">
        <span aria-live="polite">{selected.size ? `${selected.size} file đã chọn` : 'Chưa chọn file'}</span>
        <div class="proof-actions">
          {#if undoRevision !== null}
            <button class="button" type="button" disabled={busy !== null}
              onclick={() => undoRevision !== null && writeLines('undo', undoRevision)}>Hoàn tác dòng đầu</button>
          {/if}
          <button class="button primary" type="button" disabled={busy !== null || !selected.size}
            onclick={reviewLinesOrRename}>
            {busy === 'review'
              ? 'Đang đối chiếu…'
              : editFirstLine
                ? 'Đối chiếu & áp dụng'
                : `Đổi tên${selected.size ? ` ${selected.size} file` : ''}`}
          </button>
        </div>
      </footer>
    </section>
  </div>
  {/if}
</main>

<ReaderAccessDialog />
<ToastHost />

<dialog bind:this={mediaRuntimeDialog} aria-labelledby="ffmpeg-consent-title"
  oncancel={event => { event.preventDefault(); respondMediaRuntimeConsent(false); }}>
  <h2 id="ffmpeg-consent-title">FFmpeg</h2>
  {#if $mediaRuntimeConsent}
    <p>{t('runtime.ffmpeg_confirm', { size: Math.ceil($mediaRuntimeConsent / 1e6) })}</p>
  {/if}
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => respondMediaRuntimeConsent(false)}>{t('runtime.ffmpeg_later')}</button>
    <button type="button" class="button primary icon-label" onclick={() => respondMediaRuntimeConsent(true)}>
      <StudioIcon name="download" size={17} /> {t('runtime.ffmpeg_download')}
    </button>
  </div>
</dialog>

<dialog bind:this={confirmation} aria-labelledby="confirm-title">
  <h2 id="confirm-title">Đổi tên {confirmedRenameTargets.length || selected.size} file?</h2>
  <p title={folder}>{folder}</p>
  <ul>
    {#each selectedRows.filter((r) => renameEligibleSet.has(r.filename)).slice(0, 5) as row (row.filename)}
      <li><span>{row.filename}</span><strong>{row.proposed_name}</strong></li>
    {/each}
  </ul>
  {#if confirmedRenameTargets.length > 5}<p>Và {confirmedRenameTargets.length - 5} file khác trong danh sách đã chọn.</p>{/if}
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => confirmation?.close()}>Hủy</button>
    <button type="button" class="button primary" onclick={confirmApply}>Xác nhận đổi tên</button>
  </div>
</dialog>

<dialog class="line-confirmation" bind:this={lineConfirmation} aria-labelledby="line-confirm-title">
  <h2 id="line-confirm-title">Đối chiếu dòng đầu &amp; đổi tên</h2>
  {#if reviewedChanges.length}
    <p>{reviewedChanges.length} file sẽ đổi dòng đầu. Bản gốc được lưu sao lưu cạnh từng file.</p>
    <ul>
      {#each reviewedChanges as row (row.file)}
        <li>
          <strong>{row.file}</strong>
          <dl class="line-comparison">
            <div><dt>Hiện tại</dt><dd>{row.current_line || '(dòng trống)'}</dd></div>
            <div><dt>Thay bằng</dt><dd>{row.replacement || '(dòng trống)'}</dd></div>
          </dl>
        </li>
      {/each}
    </ul>
    {#if lineReview && lineReview.rows.length > reviewedChanges.length}
      <p>{lineReview.rows.length - reviewedChanges.length} file có dòng đầu đã khớp.</p>
    {/if}
  {:else}
    <p>Dòng đầu của các file đã chọn đều khớp.</p>
  {/if}
  {#if confirmedRenameTargets.length > 0}
    <h3 class="line-section-title">Tên tệp sẽ đổi ({confirmedRenameTargets.length} file)</h3>
    <ul>
      {#each selectedRows.filter((r) => confirmedRenameTargets.includes(r.filename)).slice(0, 5) as row (row.filename)}
        <li><span>{row.filename}</span><strong>{row.proposed_name}</strong></li>
      {/each}
    </ul>
    {#if confirmedRenameTargets.length > 5}
      <p>Và {confirmedRenameTargets.length - 5} tệp khác.</p>
    {/if}
  {/if}
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => lineConfirmation?.close()}>
      {reviewedChanges.length || confirmedRenameTargets.length ? 'Hủy' : 'Đóng'}
    </button>
    {#if reviewedChanges.length && confirmedRenameTargets.length}
      <button type="button" class="button" onclick={() => void applyCombined(true, false)}>Chỉ sửa dòng đầu</button>
      <button type="button" class="button primary" onclick={() => void applyCombined(true, true)}>Sửa dòng đầu &amp; Đổi tên</button>
    {:else if reviewedChanges.length}
      <button type="button" class="button primary" onclick={() => void applyCombined(true, false)}>Lưu dòng đầu</button>
    {:else if confirmedRenameTargets.length}
      <button type="button" class="button primary" onclick={() => void applyCombined(false, true)}>Đổi tên {confirmedRenameTargets.length} file</button>
    {/if}
  </div>
</dialog>
