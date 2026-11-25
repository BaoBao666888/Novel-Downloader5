<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { observeToast } from './toast-effect.svelte';
  import {
    textOpsAddHistory,
    textOpsApplyTocInContent,
    textOpsChooseFiles,
    textOpsChooseSingleTextFile,
    textOpsChooseSplitDir,
    textOpsExecuteSplitChunks,
    textOpsFindInContent,
    textOpsGetState,
    textOpsOpenFile,
    textOpsPreviewEncoding,
    textOpsRemoveAutosave,
    textOpsRemoveHistoryFiles,
    textOpsRenumberInContent,
    textOpsReplaceInContent,
    textOpsSaveAutosave,
    textOpsSaveFile,
    textOpsSaveFileAs,
    textOpsSearchSplitChunks,
    textOpsSplitInContent,
    textOpsTogglePin,
    textOpsUpdatePrefs,
    type ChunkSearchHit,
    type ContentChange,
    type EditorSplitChunk,
    type EncodingOption,
    type TextOpsState,
    type TocMode,
  } from './studio';

  type Props = {
    active?: boolean;
    parentBusy?: boolean;
  };

  let { active = true, parentBusy = false }: Props = $props();

  const DEFAULT_SPLIT_REGEX = '第.*?章';
  const DEFAULT_QUICK_REGEX = '^(第\\d+章)';
  const DEFAULT_FONT_SIZES = [12, 13, 14, 15, 16, 18, 20, 22, 24] as const;

  type EditorTab = {
    id: string;
    autosaveId: string;
    path: string;
    title: string;
    content: string;
    baselineContent: string;
    encoding: string;
    saveEncoding: string;
    modified: boolean;
    undoStack: string[];
    redoStack: string[];
    lastSnapshotAt: number;
    selectionStart: number;
    selectionEnd: number;
  };

  let tabs = $state<EditorTab[]>([]);
  let activeTabId = $state('');
  let stateSnapshot = $state<TextOpsState | null>(null);
  let readEncodings = $state<EncodingOption[]>([]);
  let saveEncodings = $state<EncodingOption[]>([]);

  let toolbarVisible = $state(true);
  let wordWrap = $state(true);
  let fontMode = $state<'auto' | 'vi' | 'zh' | 'mixed' | 'mono'>('auto');
  let fontSize = $state(14);
  let fontBold = $state(false);

  let busy = $state<string | null>(null);
  let error = $state('');
  let notice = $state('');
  let editorEl = $state<HTMLTextAreaElement | undefined>(undefined);

  // Dialog refs
  let encodingDialog = $state<HTMLDialogElement>();
  let saveEncodingDialog = $state<HTMLDialogElement>();
  let historyDialog = $state<HTMLDialogElement>();
  let findReplaceDialog = $state<HTMLDialogElement>();
  let replacePreviewDialog = $state<HTMLDialogElement>();
  let splitDialog = $state<HTMLDialogElement>();
  let rawEditorDialog = $state<HTMLDialogElement>();
  let quickToolsDialog = $state<HTMLDialogElement>();
  let guideDialog = $state<HTMLDialogElement>();
  let closeConfirmDialog = $state<HTMLDialogElement>();

  // Close confirmation state
  let pendingCloseTabIds = $state<string[]>([]);
  let closeTargetTabId = $state<string | null>(null);

  // Encoding picker state
  let encTargetTabId = $state<string | null>(null);
  let encTargetPath = $state('');
  let encSelected = $state('utf-8');
  let encPreviewText = $state('');
  let encPreviewError = $state('');
  let encOpeningPendingPath = $state(false);

  // Save encoding dialog state
  let saveEncDraft = $state('utf-8');

  // File history dialog state
  let historyFilter = $state('');
  let historySelected = $state(new Set<string>());

  // Find / Replace state
  let frTab = $state<'find' | 'replace'>('find');
  let frSearch = $state('');
  let frReplace = $state('');
  let frMatchCase = $state(false);
  let frWholeWord = $state(false);
  let frUseRegex = $state(false);

  // Replace preview modal state
  let rpChanges = $state<ContentChange[]>([]);
  let rpTotal = $state(0);
  let rpTruncated = $state(false);
  let rpShowAll = $state(false);

  // Split dialog state
  let spRegex = $state(DEFAULT_SPLIT_REGEX);
  let spFormat = $state('part_{num}.txt');
  let spPosition = $state<'before' | 'after'>('before');
  let spEditSource = $state(true);
  let spOutputDir = $state('');
  let spChunks = $state<EditorSplitChunk[]>([]);
  let spSelectedChunk = $state<number | null>(null);
  let spSourceSnapshot = $state('');
  let spStatus = $state('');
  let spSearchQuery = $state('');
  let spSearchRegex = $state(true);
  let spSearchHits = $state<ChunkSearchHit[]>([]);
  let spSearchTotal = $state(0);
  let spSearchStatus = $state('Chưa tìm.');

  // Raw chunk editor modal state
  let rawChunkIndex = $state<number | null>(null);
  let rawChunkTitle = $state('');
  let rawChunkContent = $state('');
  let rawChunkDirty = $state(false);

  // Quick tools state
  let qtRegex = $state(DEFAULT_QUICK_REGEX);
  let qtReplace = $state('第{num}章');
  let qtStartNum = $state(1);
  let qtTarget = $state<'current' | 'toc'>('current');
  let qtTocText = $state('');
  let qtTocRegex = $state('^(第\\d+章)');
  let qtMainRegex = $state('^(第\\d+章)$');
  let qtMode = $state<TocMode>('append');
  let qtStatus = $state('');

  let autosaveTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const isBusy = $derived(parentBusy || busy !== null);
  const currentTab = $derived(tabs.find((t) => t.id === activeTabId) ?? null);

  const detectedFontFamily = $derived.by(() => {
    if (fontMode !== 'auto') return fontMode;
    const sample = (currentTab?.content ?? '').slice(0, 12000);
    const hasZh = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(sample);
    const hasVi = /[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(sample);
    if (hasZh && hasVi) return 'mixed';
    if (hasZh) return 'zh';
    if (hasVi) return 'vi';
    return 'vi';
  });

  const statsInfo = $derived.by(() => {
    const text = currentTab?.content ?? '';
    const chars = text.length;
    const lines = text ? text.split('\n').length : 1;
    return { chars, lines };
  });

  const encodingLabels = $derived.by(() => {
    const map = new Map<string, string>();
    for (const opt of readEncodings) map.set(opt.id, opt.label);
    return map;
  });

  function labelForEncoding(id: string): string {
    return encodingLabels.get(id.toLowerCase()) ?? id;
  }

  function nextTabId(): string {
    return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function newBlankTab(title = 'Chưa lưu'): EditorTab {
    const id = nextTabId();
    return {
      id,
      autosaveId: `draft-${id}`,
      path: '',
      title,
      content: '',
      baselineContent: '',
      encoding: 'utf-8',
      saveEncoding: 'utf-8',
      modified: false,
      undoStack: [],
      redoStack: [],
      lastSnapshotAt: 0,
      selectionStart: 0,
      selectionEnd: 0,
    };
  }

  function combinedComboValues(pinned: string[], history: string[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const v of [...pinned, ...history]) {
      const clean = v.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
    return out;
  }

  const findComboValues = $derived(
    combinedComboValues(stateSnapshot?.pins.find ?? [], stateSnapshot?.find_history ?? []),
  );
  const replaceFindComboValues = $derived(
    combinedComboValues(
      stateSnapshot?.pins.replace ?? [],
      stateSnapshot?.replace_find_history ?? [],
    ),
  );
  const splitComboValues = $derived(
    combinedComboValues(
      stateSnapshot?.pins.split ?? [],
      stateSnapshot?.split_regex_history ?? [],
    ),
  );
  const quickComboValues = $derived(
    combinedComboValues(
      stateSnapshot?.pins.quick_regex ?? [],
      stateSnapshot?.quick_regex_history ?? [],
    ),
  );

  const filteredHistoryEntries = $derived.by(() => {
    const q = historyFilter.trim().toLowerCase();
    const list = stateSnapshot?.history_files ?? [];
    if (!q) return list;
    return list.filter((e) => e.path.toLowerCase().includes(q));
  });

  onMount(() => {
    void loadInitialState();
    return () => {
      for (const timer of autosaveTimers.values()) clearTimeout(timer);
      autosaveTimers.clear();
    };
  });

  async function loadInitialState() {
    try {
      const snap = await textOpsGetState();
      stateSnapshot = snap.state;
      readEncodings = snap.read_encodings;
      saveEncodings = snap.save_encodings;
      toolbarVisible = snap.state.toolbar_visible;
      wordWrap = snap.state.word_wrap;
      fontSize = snap.state.font.size || 14;
      fontBold = snap.state.font.weight === 'bold';
      if (
        snap.state.font.family === 'vi' ||
        snap.state.font.family === 'zh' ||
        snap.state.font.family === 'mixed' ||
        snap.state.font.family === 'mono'
      ) {
        fontMode = snap.state.font.family;
      } else {
        fontMode = 'auto';
      }

      if (snap.state.split_regex_history.length > 0 || snap.state.pins.split.length > 0) {
        spRegex = splitComboValues[0] ?? DEFAULT_SPLIT_REGEX;
      }
      if (snap.state.split_format_history.length > 0) {
        spFormat = snap.state.split_format_history[0] ?? 'part_{num}.txt';
      }
      if (snap.state.quick_regex_history.length > 0 || snap.state.pins.quick_regex.length > 0) {
        qtRegex = quickComboValues[0] ?? DEFAULT_QUICK_REGEX;
      }

      if (snap.autosave_docs.length > 0) {
        const restored: EditorTab[] = [];
        for (const item of [...snap.autosave_docs].reverse()) {
          const id = nextTabId();
          restored.push({
            id,
            autosaveId: item.id,
            path: item.path,
            title: item.path ? fileNameFromPath(item.path) : item.title || 'Chưa lưu',
            content: item.content,
            baselineContent: '',
            encoding: item.encoding || 'utf-8',
            saveEncoding: item.save_encoding || 'utf-8',
            modified: true,
            undoStack: [],
            redoStack: [],
            lastSnapshotAt: 0,
            selectionStart: 0,
            selectionEnd: 0,
          });
        }
        tabs = restored;
        activeTabId = restored[restored.length - 1]?.id ?? '';
        notice = `Đã khôi phục ${restored.length} bản lưu tạm.`;
      } else if (tabs.length === 0) {
        const blank = newBlankTab();
        tabs = [blank];
        activeTabId = blank.id;
      }
    } catch (cause) {
      if (tabs.length === 0) {
        const blank = newBlankTab();
        tabs = [blank];
        activeTabId = blank.id;
      }
      error = String(cause);
    }
  }

  function fileNameFromPath(path: string): string {
    const parts = path.split(/[\\/]/);
    return parts[parts.length - 1] || path;
  }

  function scheduleAutosave(tab: EditorTab) {
    const prev = autosaveTimers.get(tab.id);
    if (prev) clearTimeout(prev);
    if (!tab.modified) {
      autosaveTimers.delete(tab.id);
      void textOpsRemoveAutosave(tab.autosaveId).catch(() => {});
      return;
    }
    const tabId = tab.id;
    const timer = setTimeout(() => {
      autosaveTimers.delete(tabId);
      const live = tabs.find((t) => t.id === tabId);
      if (!live || !live.modified) return;
      if (!live.content && !live.path) return;
      void textOpsSaveAutosave({
        id: live.autosaveId,
        path: live.path,
        title: live.title,
        encoding: live.encoding,
        saveEncoding: live.saveEncoding,
        content: live.content,
        modified: true,
      }).catch(() => {});
    }, 700);
    autosaveTimers.set(tab.id, timer);
  }

  function updateTabContent(tabId: string, nextContent: string, pushUndo: boolean) {
    const idx = tabs.findIndex((t) => t.id === tabId);
    if (idx < 0) return;
    const tab = tabs[idx];
    const normalized = nextContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    if (normalized === tab.content) return;

    const now = Date.now();
    let undoStack = tab.undoStack;
    let lastSnapshotAt = tab.lastSnapshotAt;
    if (pushUndo || now - lastSnapshotAt > 1200) {
      undoStack = [...undoStack.slice(-99), tab.content];
      lastSnapshotAt = now;
    }
    const modified = tab.path ? normalized !== tab.baselineContent : normalized.length > 0;
    const updated: EditorTab = {
      ...tab,
      content: normalized,
      modified,
      undoStack,
      redoStack: [],
      lastSnapshotAt,
    };
    tabs = tabs.map((t, i) => (i === idx ? updated : t));
    scheduleAutosave(updated);
  }

  function handleTextareaInput(event: Event) {
    if (!currentTab) return;
    const target = event.currentTarget as HTMLTextAreaElement;
    updateTabContent(currentTab.id, target.value, false);
  }

  function syncSelectionFromEl() {
    if (!currentTab || !editorEl) return;
    currentTab.selectionStart = editorEl.selectionStart ?? 0;
    currentTab.selectionEnd = editorEl.selectionEnd ?? 0;
  }

  export function createNewTab() {
    if (tabs.length === 1 && !tabs[0].path && !tabs[0].modified && !tabs[0].content) {
      void tick().then(() => editorEl?.focus());
      return;
    }
    const blank = newBlankTab();
    tabs = [...tabs, blank];
    activeTabId = blank.id;
    void tick().then(() => editorEl?.focus());
  }

  export async function openFile(path: string) {
    const clean = path.trim();
    if (!clean) return;
    const existing = tabs.find(
      (t) => t.path && t.path.replace(/\//g, '\\').toLowerCase() === clean.replace(/\//g, '\\').toLowerCase(),
    );
    if (existing) {
      activeTabId = existing.id;
      void tick().then(() => editorEl?.focus());
      return;
    }
    busy = 'open';
    error = '';
    try {
      const opened = await textOpsOpenFile(clean, null);
      stateSnapshot = opened.state;
      const newTab: EditorTab = {
        id: nextTabId(),
        autosaveId: opened.autosave_id,
        path: opened.path,
        title: opened.title,
        content: opened.content,
        baselineContent: opened.baseline_content,
        encoding: opened.encoding,
        saveEncoding: opened.save_encoding,
        modified: opened.restored_autosave && opened.content !== opened.baseline_content,
        undoStack: [],
        redoStack: [],
        lastSnapshotAt: 0,
        selectionStart: 0,
        selectionEnd: 0,
      };
      if (
        tabs.length === 1 &&
        !tabs[0].path &&
        !tabs[0].modified &&
        !tabs[0].content
      ) {
        tabs = [newTab];
      } else {
        tabs = [...tabs, newTab];
      }
      activeTabId = newTab.id;
      if (opened.restored_autosave) {
        notice = `Đã khôi phục bản lưu tạm của '${opened.title}'.`;
      } else {
        notice = `Đã mở '${opened.title}' (${labelForEncoding(opened.encoding)}).`;
      }
      if (opened.needs_picker) {
        await openEncodingPickerForTab(newTab, opened.encoding, false);
      }
      void tick().then(() => editorEl?.focus());
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function chooseAndOpenFiles() {
    if (isBusy) return;
    busy = 'choose';
    error = '';
    try {
      const paths = await textOpsChooseFiles();
      for (const p of paths) {
        await openFile(p);
      }
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function openEncodingPickerForTab(
    tab: EditorTab,
    initialEncoding: string,
    forReopen: boolean,
  ) {
    if (!tab.path) {
      notice = 'Tài liệu hiện tại chưa có tệp trên đĩa.';
      return;
    }
    encTargetTabId = tab.id;
    encTargetPath = tab.path;
    encSelected = initialEncoding || tab.encoding || 'utf-8';
    encOpeningPendingPath = forReopen;
    await refreshEncodingPreview(encSelected);
    encodingDialog?.showModal();
  }

  async function refreshEncodingPreview(encoding: string) {
    if (!encTargetPath) return;
    encSelected = encoding;
    encPreviewError = '';
    try {
      const res = await textOpsPreviewEncoding(encTargetPath, encoding);
      encPreviewText = res.preview;
      encPreviewError = res.error ?? '';
    } catch (cause) {
      encPreviewText = '';
      encPreviewError = String(cause);
    }
  }

  async function applyEncodingPicker() {
    if (!encTargetTabId || !encTargetPath) return;
    busy = 'reopen';
    error = '';
    try {
      const opened = await textOpsOpenFile(encTargetPath, encSelected);
      stateSnapshot = opened.state;
      tabs = tabs.map((t) =>
        t.id === encTargetTabId
          ? {
              ...t,
              content: opened.content,
              baselineContent: opened.baseline_content,
              encoding: opened.encoding,
              saveEncoding: 'utf-8',
              modified: false,
              undoStack: [],
              redoStack: [],
            }
          : t,
      );
      encodingDialog?.close();
      notice = `Đã nạp '${opened.title}' theo mã ${labelForEncoding(opened.encoding)}.`;
    } catch (cause) {
      error = String(cause);
    } finally {
      busy = null;
    }
  }

  async function reopenCurrentWithEncoding() {
    if (!currentTab || !currentTab.path) {
      notice = 'Tài liệu hiện tại chưa lưu trên đĩa.';
      return;
    }
    if (currentTab.modified) {
      const saveFirst = window.confirm(
        'Tài liệu đang có thay đổi chưa lưu. Bạn vẫn muốn mở lại từ đĩa và bỏ các sửa đổi chưa lưu?',
      );
      if (!saveFirst) return;
    }
    await openEncodingPickerForTab(currentTab, currentTab.encoding, true);
  }

  export async function saveTab(tab: EditorTab | null = currentTab): Promise<boolean> {
    if (!tab) return false;
    if (!tab.path) {
      return await saveTabAs(tab);
    }
    busy = 'save';
    error = '';
    try {
      const res = await textOpsSaveFile(
        tab.path,
        tab.content,
        tab.saveEncoding || 'utf-8',
        false,
        tab.autosaveId,
      );
      stateSnapshot = res.state;
      tabs = tabs.map((t) =>
        t.id === tab.id
          ? {
              ...t,
              path: res.path,
              title: res.title,
              encoding: res.encoding,
              baselineContent: t.content,
              modified: false,
            }
          : t,
      );
      const timer = autosaveTimers.get(tab.id);
      if (timer) {
        clearTimeout(timer);
        autosaveTimers.delete(tab.id);
      }
      notice = `Đã lưu '${res.title}' (${labelForEncoding(res.encoding)}).`;
      return true;
    } catch (cause) {
      error = String(cause);
      return false;
    } finally {
      busy = null;
    }
  }

  export async function saveTabAs(tab: EditorTab | null = currentTab): Promise<boolean> {
    if (!tab) return false;
    busy = 'save_as';
    error = '';
    try {
      const defaultName = tab.path ? fileNameFromPath(tab.path) : 'untitled.txt';
      const res = await textOpsSaveFileAs(
        defaultName,
        tab.content,
        tab.saveEncoding || 'utf-8',
        tab.autosaveId,
      );
      if (!res) return false;
      stateSnapshot = res.state;
      tabs = tabs.map((t) =>
        t.id === tab.id
          ? {
              ...t,
              path: res.path,
              title: res.title,
              encoding: res.encoding,
              baselineContent: t.content,
              modified: false,
            }
          : t,
      );
      const timer = autosaveTimers.get(tab.id);
      if (timer) {
        clearTimeout(timer);
        autosaveTimers.delete(tab.id);
      }
      notice = `Đã lưu thành '${res.title}'.`;
      return true;
    } catch (cause) {
      error = String(cause);
      return false;
    } finally {
      busy = null;
    }
  }

  function openSaveEncodingPicker() {
    if (!currentTab) return;
    saveEncDraft = currentTab.saveEncoding || 'utf-8';
    saveEncodingDialog?.showModal();
  }

  function applySaveEncoding() {
    if (!currentTab) return;
    tabs = tabs.map((t) =>
      t.id === currentTab.id ? { ...t, saveEncoding: saveEncDraft } : t,
    );
    saveEncodingDialog?.close();
    notice = `Đặt mã lưu: ${labelForEncoding(saveEncDraft)}.`;
  }

  function requestCloseTabs(ids: string[]) {
    const queue = ids.filter((id) => tabs.some((t) => t.id === id));
    if (!queue.length) return;
    processCloseQueue(queue);
  }

  function processCloseQueue(queue: string[]) {
    if (!queue.length) return;
    const [head, ...rest] = queue;
    const target = tabs.find((t) => t.id === head);
    if (!target) {
      processCloseQueue(rest);
      return;
    }
    if (target.modified) {
      closeTargetTabId = head;
      pendingCloseTabIds = rest;
      closeConfirmDialog?.showModal();
      return;
    }
    finalizeCloseTab(head);
    processCloseQueue(rest);
  }

  function finalizeCloseTab(id: string) {
    const tab = tabs.find((t) => t.id === id);
    if (tab) {
      const timer = autosaveTimers.get(id);
      if (timer) {
        clearTimeout(timer);
        autosaveTimers.delete(id);
      }
      void textOpsRemoveAutosave(tab.autosaveId).catch(() => {});
    }
    const idx = tabs.findIndex((t) => t.id === id);
    const remaining = tabs.filter((t) => t.id !== id);
    if (remaining.length === 0) {
      const blank = newBlankTab();
      tabs = [blank];
      activeTabId = blank.id;
    } else {
      tabs = remaining;
      if (activeTabId === id) {
        const nextIdx = Math.min(Math.max(0, idx - 1), remaining.length - 1);
        activeTabId = remaining[nextIdx].id;
      }
    }
  }

  async function confirmCloseChoice(action: 'save' | 'discard' | 'cancel') {
    closeConfirmDialog?.close();
    const targetId = closeTargetTabId;
    const rest = pendingCloseTabIds;
    closeTargetTabId = null;
    pendingCloseTabIds = [];
    if (action === 'cancel' || !targetId) return;
    const tab = tabs.find((t) => t.id === targetId) ?? null;
    if (action === 'save') {
      const saved = await saveTab(tab);
      if (!saved) return;
    }
    finalizeCloseTab(targetId);
    processCloseQueue(rest);
  }

  function undoCurrent() {
    if (!currentTab || currentTab.undoStack.length === 0) return;
    const prevContent = currentTab.undoStack[currentTab.undoStack.length - 1];
    const nextUndo = currentTab.undoStack.slice(0, -1);
    const nextRedo = [...currentTab.redoStack.slice(-99), currentTab.content];
    const modified = currentTab.path
      ? prevContent !== currentTab.baselineContent
      : prevContent.length > 0;
    const updated: EditorTab = {
      ...currentTab,
      content: prevContent,
      modified,
      undoStack: nextUndo,
      redoStack: nextRedo,
    };
    tabs = tabs.map((t) => (t.id === currentTab.id ? updated : t));
    scheduleAutosave(updated);
  }

  function redoCurrent() {
    if (!currentTab || currentTab.redoStack.length === 0) return;
    const nextContent = currentTab.redoStack[currentTab.redoStack.length - 1];
    const nextRedo = currentTab.redoStack.slice(0, -1);
    const nextUndo = [...currentTab.undoStack.slice(-99), currentTab.content];
    const modified = currentTab.path
      ? nextContent !== currentTab.baselineContent
      : nextContent.length > 0;
    const updated: EditorTab = {
      ...currentTab,
      content: nextContent,
      modified,
      undoStack: nextUndo,
      redoStack: nextRedo,
    };
    tabs = tabs.map((t) => (t.id === currentTab.id ? updated : t));
    scheduleAutosave(updated);
  }

  async function persistPrefs(next?: {
    toolbar?: boolean;
    wrap?: boolean;
    mode?: typeof fontMode;
    size?: number;
    bold?: boolean;
  }) {
    if (next?.toolbar !== undefined) toolbarVisible = next.toolbar;
    if (next?.wrap !== undefined) wordWrap = next.wrap;
    if (next?.mode !== undefined) fontMode = next.mode;
    if (next?.size !== undefined) fontSize = next.size;
    if (next?.bold !== undefined) fontBold = next.bold;
    try {
      stateSnapshot = await textOpsUpdatePrefs({
        font: {
          family: fontMode,
          size: fontSize,
          weight: fontBold ? 'bold' : 'normal',
        },
        toolbarVisible,
        wordWrap,
      });
    } catch {
      // ignore pref write failures
    }
  }

  async function recordHistoryValue(key: string, value: string) {
    const clean = value.trim();
    if (!clean) return;
    try {
      stateSnapshot = await textOpsAddHistory(key, clean);
    } catch {
      // ignore
    }
  }

  async function togglePinValue(pinKey: string, value: string) {
    const clean = value.trim();
    if (!clean) return;
    try {
      stateSnapshot = await textOpsTogglePin(pinKey, clean);
    } catch (cause) {
      error = String(cause);
    }
  }

  function isPinned(pinKey: 'find' | 'replace' | 'split' | 'quick_regex', value: string): boolean {
    const clean = value.trim();
    if (!clean || !stateSnapshot) return false;
    return stateSnapshot.pins[pinKey].includes(clean);
  }

  function openFindReplace(tabMode: 'find' | 'replace') {
    frTab = tabMode;
    if (editorEl) {
      const s = editorEl.selectionStart ?? 0;
      const e = editorEl.selectionEnd ?? 0;
      if (e > s && currentTab) {
        const selected = currentTab.content.slice(s, e);
        if (!selected.includes('\n') && selected.length <= 200) {
          frSearch = selected;
        }
      }
    }
    findReplaceDialog?.showModal();
  }

  async function runFind(searchUp: boolean) {
    if (!currentTab || !frSearch) return;
    const historyKey = frTab === 'find' ? 'find_history' : 'replace_find_history';
    await recordHistoryValue(historyKey, frSearch);
    const selStart = editorEl?.selectionStart ?? currentTab.selectionStart;
    const selEnd = editorEl?.selectionEnd ?? currentTab.selectionEnd;
    try {
      const hit = await textOpsFindInContent(currentTab.content, {
        search: frSearch,
        use_regex: frUseRegex,
        whole_word: frWholeWord,
        match_case: frMatchCase,
        search_up: searchUp,
        cursor_utf16: searchUp ? selStart : selEnd,
        selection_start_utf16: selEnd > selStart ? selStart : null,
        selection_end_utf16: selEnd > selStart ? selEnd : null,
      });
      if (!hit.found) {
        notice = `Không tìm thấy '${frSearch}'.`;
        return;
      }
      currentTab.selectionStart = hit.start_utf16;
      currentTab.selectionEnd = hit.end_utf16;
      await tick();
      if (editorEl) {
        editorEl.focus();
        editorEl.setSelectionRange(hit.start_utf16, hit.end_utf16);
        // Scroll textarea near matched line
        const lineHeight = fontSize * 1.65;
        editorEl.scrollTop = Math.max(0, (hit.line_number - 4) * lineHeight);
      }
      notice = hit.wrapped
        ? `Quay vòng · tìm thấy tại dòng ${hit.line_number}.`
        : `Tìm thấy tại dòng ${hit.line_number}.`;
    } catch (cause) {
      error = String(cause);
    }
  }

  async function runReplaceSingle() {
    if (!currentTab || !frSearch) return;
    await recordHistoryValue('replace_find_history', frSearch);
    await recordHistoryValue('replace_history', frReplace);
    const selStart = editorEl?.selectionStart ?? currentTab.selectionStart;
    const selEnd = editorEl?.selectionEnd ?? currentTab.selectionEnd;
    if (selEnd <= selStart) {
      await runFind(false);
      return;
    }
    const selectedText = currentTab.content.slice(selStart, selEnd);
    try {
      const res = await textOpsReplaceInContent(
        selectedText,
        {
          search: frSearch,
          replacement: frReplace,
          use_regex: frUseRegex,
          whole_word: false,
          match_case: frMatchCase,
        },
        1,
      );
      if (res.changed_count > 0 && res.new_content !== selectedText) {
        const updated =
          currentTab.content.slice(0, selStart) +
          res.new_content +
          currentTab.content.slice(selEnd);
        updateTabContent(currentTab.id, updated, true);
        const nextCursor = selStart + res.new_content.length;
        currentTab.selectionStart = nextCursor;
        currentTab.selectionEnd = nextCursor;
        await tick();
        editorEl?.setSelectionRange(nextCursor, nextCursor);
      }
      await runFind(false);
    } catch (cause) {
      error = String(cause);
    }
  }

  async function openReplaceAllPreview(showAll: boolean) {
    if (!currentTab || !frSearch) return;
    await recordHistoryValue('replace_find_history', frSearch);
    await recordHistoryValue('replace_history', frReplace);
    rpShowAll = showAll;
    try {
      const res = await textOpsReplaceInContent(
        currentTab.content,
        {
          search: frSearch,
          replacement: frReplace,
          use_regex: frUseRegex,
          whole_word: frWholeWord,
          match_case: frMatchCase,
        },
        showAll ? null : 200,
      );
      rpChanges = res.changes;
      rpTotal = res.changed_count;
      rpTruncated = res.truncated;
      if (!replacePreviewDialog?.open) {
        replacePreviewDialog?.showModal();
      }
    } catch (cause) {
      error = String(cause);
    }
  }

  async function executeReplaceAll() {
    if (!currentTab || !frSearch) return;
    await recordHistoryValue('replace_find_history', frSearch);
    await recordHistoryValue('replace_history', frReplace);
    try {
      const res = await textOpsReplaceInContent(
        currentTab.content,
        {
          search: frSearch,
          replacement: frReplace,
          use_regex: frUseRegex,
          whole_word: frWholeWord,
          match_case: frMatchCase,
        },
        1,
      );
      if (res.changed_count > 0) {
        updateTabContent(currentTab.id, res.new_content, true);
      }
      replacePreviewDialog?.close();
      notice = `Đã thay thế ${res.changed_count} kết quả.`;
    } catch (cause) {
      error = String(cause);
    }
  }

  function openSplitDialog() {
    if (!currentTab) return;
    spChunks = [];
    spSelectedChunk = null;
    spSearchHits = [];
    spSearchTotal = 0;
    spSearchStatus = 'Chưa tìm.';
    spStatus = '';
    if (currentTab.path) {
      const dot = currentTab.path.lastIndexOf('.');
      const stem = dot > 0 ? currentTab.path.slice(0, dot) : currentTab.path;
      spOutputDir = `${stem}_split`;
    } else {
      spOutputDir = '';
    }
    splitDialog?.showModal();
  }

  async function buildSplitPreview() {
    if (!currentTab) return;
    await recordHistoryValue('split_regex_history', spRegex);
    await recordHistoryValue('split_format_history', spFormat);
    try {
      const res = await textOpsSplitInContent(
        currentTab.content,
        spRegex,
        spPosition,
        spFormat,
      );
      spChunks = res.chunks;
      spSourceSnapshot = currentTab.content;
      spSelectedChunk = res.chunks.length ? 0 : null;
      spSearchHits = [];
      spSearchTotal = 0;
      spSearchStatus = 'Chưa tìm.';
      spStatus = `${res.chunks.length} phần. Sửa raw sẽ cập nhật ${spEditSource ? 'văn bản gốc + preview/output' : 'preview/output'}.`;
    } catch (cause) {
      spStatus = String(cause);
      error = String(cause);
    }
  }

  async function searchInsideSplitChunks() {
    if (!spSearchQuery.trim()) {
      spSearchStatus = 'Nhập nội dung cần tìm.';
      return;
    }
    if (!spChunks.length) {
      await buildSplitPreview();
      if (!spChunks.length) return;
    }
    try {
      const res = await textOpsSearchSplitChunks(
        spChunks.map((c) => c.content),
        spSearchQuery,
        spSearchRegex,
      );
      spSearchHits = res.hits;
      spSearchTotal = res.total;
      spSearchStatus =
        res.total > 1000
          ? `Tìm thấy ${res.total} kết quả, đang hiển thị 1000 kết quả đầu.`
          : `Tìm thấy ${res.total} kết quả.`;
    } catch (cause) {
      spSearchStatus = String(cause);
    }
  }

  function openRawChunkModal(idx: number | null = spSelectedChunk) {
    if (idx === null || idx < 0 || idx >= spChunks.length) {
      notice = 'Hãy chọn một phần trong bảng xem trước trước.';
      return;
    }
    const chunk = spChunks[idx];
    rawChunkIndex = idx;
    rawChunkTitle = chunk.name;
    rawChunkContent = chunk.content;
    rawChunkDirty = false;
    rawEditorDialog?.showModal();
  }

  function saveRawChunkEdit() {
    if (rawChunkIndex === null || !currentTab) return;
    const idx = rawChunkIndex;
    const chunk = spChunks[idx];
    if (!chunk) return;
    const nextChunk = rawChunkContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    if (spEditSource) {
      if (spSourceSnapshot !== currentTab.content) {
        error =
          'Văn bản gốc đã thay đổi sau lần xem trước gần nhất. Hãy bấm Xem trước lại để tránh ghi nhầm đoạn.';
        return;
      }
      const nextDoc =
        currentTab.content.slice(0, chunk.start_utf16) +
        nextChunk +
        currentTab.content.slice(chunk.end_utf16);
      updateTabContent(currentTab.id, nextDoc, true);
      spSourceSnapshot = nextDoc;
    }

    const oldLen = chunk.end_utf16 - chunk.start_utf16;
    const delta = nextChunk.length - oldLen;
    const cleanedPreview = nextChunk.trim().replace(/\s+/g, ' ');
    const preview =
      cleanedPreview.length > 180
        ? `${cleanedPreview.slice(0, 180)}...`
        : cleanedPreview;

    spChunks = spChunks.map((item, i) => {
      if (i < idx) return item;
      if (i === idx) {
        return {
          ...item,
          content: nextChunk,
          char_len: nextChunk.length,
          end_utf16: item.start_utf16 + nextChunk.length,
          preview,
        };
      }
      return {
        ...item,
        start_utf16: item.start_utf16 + delta,
        end_utf16: item.end_utf16 + delta,
      };
    });
    rawChunkDirty = false;
    rawEditorDialog?.close();
    spStatus = `Đã cập nhật raw cho ${chunk.name}.`;
    if (spSearchQuery.trim()) {
      void searchInsideSplitChunks();
    }
  }

  async function pickSplitFolder() {
    try {
      const picked = await textOpsChooseSplitDir();
      if (picked) spOutputDir = picked;
    } catch (cause) {
      error = String(cause);
    }
  }

  async function executeSplitToDisk() {
    if (!currentTab) return;
    if (!spChunks.length) {
      await buildSplitPreview();
      if (!spChunks.length) return;
    }
    if (!spOutputDir) {
      await pickSplitFolder();
      if (!spOutputDir) return;
    }
    if (
      !window.confirm(
        `Ghi ${spChunks.filter((c) => c.content.trim()).length} phần vào thư mục:\n${spOutputDir}?`,
      )
    ) {
      return;
    }
    try {
      const pairs: Array<[string, string]> = spChunks.map((c) => [c.name, c.content]);
      const res = await textOpsExecuteSplitChunks(
        currentTab.path || null,
        spOutputDir || null,
        pairs,
        true,
      );
      notice = `Đã chia thành ${res.count} tệp tại ${res.output_dir}.`;
      spStatus = `Đã ghi ${res.count} tệp.`;
    } catch (cause) {
      error = String(cause);
    }
  }

  export function openQuickTools(initialToc = '') {
    if (initialToc) qtTocText = initialToc;
    qtStatus = '';
    quickToolsDialog?.showModal();
  }

  async function loadQuickTocFromFile() {
    try {
      const picked = await textOpsChooseSingleTextFile('Chọn tệp mục lục');
      if (picked) {
        qtTocText = picked[1];
        qtStatus = `Đã nạp mục lục từ ${fileNameFromPath(picked[0])}.`;
      }
    } catch (cause) {
      error = String(cause);
    }
  }

  async function runQuickRenumber() {
    if (!currentTab) return;
    await recordHistoryValue('quick_regex_history', qtRegex);
    const source = qtTarget === 'current' ? currentTab.content : qtTocText;
    try {
      const res = await textOpsRenumberInContent(
        source,
        qtRegex,
        qtReplace,
        qtStartNum,
      );
      if (qtTarget === 'current') {
        if (res.changed_count > 0) {
          updateTabContent(currentTab.id, res.new_content, true);
        }
      } else {
        qtTocText = res.new_content;
      }
      qtStatus = `Đã đánh lại ${res.changed_count} mục.`;
      notice = qtStatus;
    } catch (cause) {
      error = String(cause);
    }
  }

  async function runQuickApplyToc() {
    if (!currentTab) return;
    const toc = qtTocText.trim();
    if (!toc) {
      qtStatus = 'Hãy dán hoặc tải nội dung mục lục trước.';
      return;
    }
    try {
      const res = await textOpsApplyTocInContent(
        currentTab.content,
        toc,
        qtTocRegex,
        qtMainRegex,
        qtMode,
      );
      if (res.changed_count > 0) {
        updateTabContent(currentTab.id, res.new_content, true);
      }
      qtStatus = `Đã áp dụng mục lục cho ${res.changed_count} chương.`;
      notice = qtStatus;
    } catch (cause) {
      error = String(cause);
    }
  }

  async function deleteSelectedHistoryFiles() {
    if (!historySelected.size) return;
    try {
      stateSnapshot = await textOpsRemoveHistoryFiles(Array.from(historySelected));
      historySelected = new Set();
      notice = 'Đã xóa các mục khỏi lịch sử tệp.';
    } catch (cause) {
      error = String(cause);
    }
  }

  function handleGlobalKeydown(event: KeyboardEvent) {
    if (!active || !currentTab) return;
    const anyDialogOpen =
      encodingDialog?.open ||
      saveEncodingDialog?.open ||
      historyDialog?.open ||
      findReplaceDialog?.open ||
      replacePreviewDialog?.open ||
      splitDialog?.open ||
      rawEditorDialog?.open ||
      quickToolsDialog?.open ||
      guideDialog?.open ||
      closeConfirmDialog?.open;
    if (anyDialogOpen) return;

    if (!event.ctrlKey && !event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === 'n') {
      event.preventDefault();
      createNewTab();
    } else if (key === 'o') {
      event.preventDefault();
      void chooseAndOpenFiles();
    } else if (key === 's') {
      event.preventDefault();
      if (event.shiftKey) void saveTabAs(currentTab);
      else void saveTab(currentTab);
    } else if (key === 'w') {
      event.preventDefault();
      requestCloseTabs([currentTab.id]);
    } else if (key === 'f') {
      event.preventDefault();
      openFindReplace('find');
    } else if (key === 'h') {
      event.preventDefault();
      openFindReplace('replace');
    } else if (key === 'y') {
      event.preventDefault();
      redoCurrent();
    } else if (key === 'z' && document.activeElement !== editorEl) {
      event.preventDefault();
      undoCurrent();
    }
  }

  observeToast('error', () => error);
  observeToast('success', () => notice);
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<section class="editor-shell" aria-label="Trình soạn thảo văn bản">
  <div class="editor-topbar">
    <div class="editor-tabs" role="tablist" aria-label="Danh sách tài liệu đang mở">
      {#each tabs as tab (tab.id)}
        <div
          class="doc-tab"
          class:active={tab.id === activeTabId}
          role="tab"
          aria-selected={tab.id === activeTabId}
        >
          <button
            type="button"
            class="doc-tab-btn"
            title={tab.path || tab.title}
            onclick={() => (activeTabId = tab.id)}
          >
            {#if tab.modified}<span class="dirty-dot" aria-hidden="true">*</span>{/if}
            <span>{tab.title}</span>
          </button>
          <button
            type="button"
            class="doc-tab-close"
            aria-label={`Đóng ${tab.title}`}
            onclick={() => requestCloseTabs([tab.id])}
          >
            ×
          </button>
        </div>
      {/each}
      <button type="button" class="mini-btn" title="Tab mới (Ctrl+N)" onclick={createNewTab}>+</button>
    </div>

    <div class="editor-top-actions">
      {#if tabs.length > 1 && currentTab}
        <button
          type="button"
          class="mini-btn"
          onclick={() => requestCloseTabs(tabs.filter((t) => t.id !== currentTab.id).map((t) => t.id))}
        >
          Đóng tab khác
        </button>
        <button type="button" class="mini-btn" onclick={() => requestCloseTabs(tabs.map((t) => t.id))}>
          Đóng tất cả
        </button>
      {/if}
      <button
        type="button"
        class="mini-btn"
        onclick={() => void persistPrefs({ toolbar: !toolbarVisible })}
      >
        {toolbarVisible ? 'Thu gọn thanh công cụ' : 'Hiện thanh công cụ'}
      </button>
    </div>
  </div>

  {#if toolbarVisible}
    <div class="editor-toolbar" role="toolbar" aria-label="Công cụ soạn thảo">
      <div class="toolbar-group">
        <button type="button" class="mini-btn" disabled={isBusy} onclick={createNewTab}>Mới</button>
        <button type="button" class="mini-btn" disabled={isBusy} onclick={chooseAndOpenFiles}>Mở…</button>
        <button type="button" class="mini-btn primary-mini" disabled={isBusy || !currentTab} onclick={() => void saveTab(currentTab)}>Lưu</button>
        <button type="button" class="mini-btn" disabled={isBusy || !currentTab} onclick={() => void saveTabAs(currentTab)}>Lưu như…</button>
        <button type="button" class="mini-btn" disabled={isBusy || !currentTab?.path} onclick={reopenCurrentWithEncoding}>Mở lại với mã…</button>
        <button type="button" class="mini-btn" disabled={isBusy || !currentTab} onclick={openSaveEncodingPicker}>Chọn mã lưu…</button>
        <button type="button" class="mini-btn" disabled={isBusy} onclick={() => historyDialog?.showModal()}>Lịch sử tệp</button>
      </div>

      <div class="toolbar-group">
        <button type="button" class="mini-btn" disabled={!currentTab?.undoStack.length} onclick={undoCurrent}>Hoàn tác</button>
        <button type="button" class="mini-btn" disabled={!currentTab?.redoStack.length} onclick={redoCurrent}>Làm lại</button>
        <button type="button" class="mini-btn" disabled={!currentTab} onclick={() => openFindReplace('find')}>Tìm</button>
        <button type="button" class="mini-btn" disabled={!currentTab} onclick={() => openFindReplace('replace')}>Tìm &amp; Thay</button>
        <button type="button" class="mini-btn" disabled={!currentTab} onclick={openSplitDialog}>Chia file</button>
        <button type="button" class="mini-btn" disabled={!currentTab} onclick={() => openQuickTools()}>Công cụ nhanh</button>
        <button type="button" class="mini-btn" onclick={() => guideDialog?.showModal()}>Hướng dẫn</button>
      </div>

      <div class="toolbar-group font-controls">
        <label class="inline-select">
          <span>Font</span>
          <select
            aria-label="Kiểu chữ trình soạn thảo"
            value={fontMode}
            onchange={(e) =>
              void persistPrefs({
                mode: e.currentTarget.value as typeof fontMode,
              })}
          >
            <option value="auto">Tự động (Hán/Việt)</option>
            <option value="vi">Tiếng Việt</option>
            <option value="zh">Tiếng Trung</option>
            <option value="mixed">Hỗn hợp (Cơ bản)</option>
            <option value="mono">Monospace</option>
          </select>
        </label>
        <label class="inline-select">
          <span>Cỡ</span>
          <select
            aria-label="Cỡ chữ"
            value={fontSize}
            onchange={(e) => void persistPrefs({ size: Number(e.currentTarget.value) })}
          >
            {#each DEFAULT_FONT_SIZES as sz (sz)}
              <option value={sz}>{sz}px</option>
            {/each}
          </select>
        </label>
        <button
          type="button"
          class="mini-btn"
          aria-pressed={fontBold}
          onclick={() => void persistPrefs({ bold: !fontBold })}
        >
          Đậm
        </button>
        <button
          type="button"
          class="mini-btn"
          aria-pressed={wordWrap}
          onclick={() => void persistPrefs({ wrap: !wordWrap })}
        >
          Xuống dòng
        </button>
      </div>
    </div>
  {/if}

  {#if (stateSnapshot?.recent_files.length ?? 0) > 0 && currentTab && !currentTab.path && !currentTab.content}
    <div class="recent-strip">
      <span>Mở gần đây:</span>
      {#each (stateSnapshot?.recent_files ?? []).slice(0, 6) as recentPath (recentPath)}
        <button type="button" class="mini-btn" title={recentPath} onclick={() => void openFile(recentPath)}>
          {fileNameFromPath(recentPath)}
        </button>
      {/each}
    </div>
  {/if}

  <div class="editor-surface">
    <textarea
      id="text-ops-main-editor"
      bind:this={editorEl}
      value={currentTab?.content ?? ''}
      data-font-family={detectedFontFamily}
      data-font-size={fontSize}
      data-font-bold={fontBold ? 'true' : 'false'}
      data-wrap={wordWrap ? 'true' : 'false'}
      spellcheck={false}
      placeholder="Nhập hoặc mở tệp văn bản (.txt) để chỉnh sửa trực tiếp, đổi bảng mã, tìm thay thế, đánh số chương, áp mục lục hoặc chia tệp…"
      oninput={handleTextareaInput}
      onclick={syncSelectionFromEl}
      onkeyup={syncSelectionFromEl}
      onselect={syncSelectionFromEl}
    ></textarea>
  </div>

  <footer class="editor-status">
    <span class="status-path" title={currentTab?.path || 'Chưa lưu'}>
      {currentTab?.path || 'Chưa lưu'}
    </span>
    <span class="status-meta">
      Đọc: {labelForEncoding(currentTab?.encoding ?? 'utf-8')} [{currentTab?.encoding ?? 'utf-8'}]
      · Lưu: {labelForEncoding(currentTab?.saveEncoding ?? 'utf-8')} [{currentTab?.saveEncoding ?? 'utf-8'}]
      · {currentTab?.modified ? 'Đã sửa (có lưu tạm)' : 'Đã lưu'}
      · {statsInfo.lines} dòng · {statsInfo.chars.toLocaleString('vi-VN')} ký tự
    </span>
  </footer>
</section>

<!-- Encoding Picker Modal -->
<dialog class="wide-dialog" bind:this={encodingDialog} aria-labelledby="enc-picker-title">
  <h2 id="enc-picker-title">Chọn bảng mã văn bản</h2>
  <p>Chọn bảng mã để nội dung hiển thị đọc được chính xác. Khi lưu mặc định sẽ dùng UTF-8 (trừ khi bạn đổi trong Chọn mã lưu).</p>
  <div class="enc-layout">
    <div class="enc-list" role="listbox" aria-label="Danh sách bảng mã">
      {#each readEncodings as enc (enc.id)}
        <button
          type="button"
          role="option"
          class="enc-option"
          aria-selected={encSelected === enc.id}
          onclick={() => void refreshEncodingPreview(enc.id)}
        >
          <strong>{enc.label}</strong>
          <code>[{enc.id}]</code>
        </button>
      {/each}
    </div>
    <div class="enc-preview-box">
      {#if encPreviewError}
        <p class="notice error">{encPreviewError}</p>
      {:else}
        <pre class="archive-preview-body">{encPreviewText || '(Tệp trống)'}</pre>
      {/if}
    </div>
  </div>
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => encodingDialog?.close()}>
      {encOpeningPendingPath ? 'Hủy' : 'Giữ bản vừa dò'}
    </button>
    <button
      type="button"
      class="button primary"
      disabled={Boolean(encPreviewError) || isBusy}
      onclick={applyEncodingPicker}
    >
      Áp dụng bảng mã
    </button>
  </div>
</dialog>

<!-- Save Encoding Modal -->
<dialog bind:this={saveEncodingDialog} aria-labelledby="save-enc-title">
  <h2 id="save-enc-title">Chọn bảng mã khi lưu</h2>
  <p>Mặc định nên dùng UTF-8 để giữ đủ ký tự Unicode tiếng Việt và tiếng Trung.</p>
  <label for="save-enc-select">Mã lưu tệp</label>
  <select id="save-enc-select" bind:value={saveEncDraft}>
    {#each saveEncodings as enc (enc.id)}
      <option value={enc.id}>{enc.label} [{enc.id}]</option>
    {/each}
  </select>
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => saveEncodingDialog?.close()}>Đóng</button>
    <button type="button" class="button primary" onclick={applySaveEncoding}>Áp dụng</button>
  </div>
</dialog>

<!-- File History Modal -->
<dialog class="wide-dialog" bind:this={historyDialog} aria-labelledby="history-dialog-title">
  <h2 id="history-dialog-title">Tệp gần đây &amp; Lịch sử mở tệp</h2>
  <div class="search-row">
    <input type="search" placeholder="Lọc theo đường dẫn…" bind:value={historyFilter} />
    {#if historySelected.size > 0}
      <button type="button" class="button" onclick={deleteSelectedHistoryFiles}>
        Xóa ({historySelected.size})
      </button>
    {/if}
  </div>
  {#if filteredHistoryEntries.length > 0}
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th class="check-cell" scope="col">
              <input
                type="checkbox"
                aria-label="Chọn tất cả lịch sử"
                checked={filteredHistoryEntries.length > 0 &&
                  filteredHistoryEntries.every((item) => historySelected.has(item.path))}
                onchange={(e) => {
                  const next = new Set(historySelected);
                  for (const item of filteredHistoryEntries) {
                    if (e.currentTarget.checked) next.add(item.path);
                    else next.delete(item.path);
                  }
                  historySelected = next;
                }}
              />
            </th>
            <th scope="col">Tệp</th>
            <th scope="col">Lần mở gần nhất</th>
            <th scope="col">Lượt mở</th>
            <th scope="col" class="action-col">Mở</th>
          </tr>
        </thead>
        <tbody>
          {#each filteredHistoryEntries as entry (entry.path)}
            <tr>
              <td class="check-cell">
                <input
                  type="checkbox"
                  aria-label={`Chọn ${entry.path}`}
                  checked={historySelected.has(entry.path)}
                  onchange={(e) => {
                    const next = new Set(historySelected);
                    if (e.currentTarget.checked) next.add(entry.path);
                    else next.delete(entry.path);
                    historySelected = next;
                  }}
                />
              </td>
              <td>
                <strong class="filename">{fileNameFromPath(entry.path)}</strong>
                <small class="filename">{entry.path}</small>
              </td>
              <td>{entry.last_opened_at}</td>
              <td>{entry.open_count}</td>
              <td class="action-col">
                <button
                  type="button"
                  class="mini-btn"
                  onclick={() => {
                    historyDialog?.close();
                    void openFile(entry.path);
                  }}
                >
                  Mở
                </button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p>Chưa có lịch sử mở tệp nào.</p>
  {/if}
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => historyDialog?.close()}>Đóng</button>
  </div>
</dialog>

<!-- Find & Replace Modal -->
<dialog class="wide-dialog" bind:this={findReplaceDialog} aria-labelledby="fr-dialog-title">
  <h2 id="fr-dialog-title">Tìm &amp; Thay thế</h2>
  <div class="subtool-bar" role="tablist">
    <button
      type="button"
      class="subtool-pill"
      aria-pressed={frTab === 'find'}
      onclick={() => (frTab = 'find')}
    >
      Tìm
    </button>
    <button
      type="button"
      class="subtool-pill"
      aria-pressed={frTab === 'replace'}
      onclick={() => (frTab = 'replace')}
    >
      Thay thế
    </button>
  </div>

  <div class="fr-row">
    <label for="fr-search-input">Tìm</label>
    <div class="combo-row">
      <input
        id="fr-search-input"
        class:format={frUseRegex}
        bind:value={frSearch}
        placeholder="Nhập từ khóa hoặc biểu thức…"
      />
      <button
        type="button"
        class="mini-btn"
        onclick={() =>
          void togglePinValue(frTab === 'find' ? 'find' : 'replace', frSearch)}
      >
        {isPinned(frTab === 'find' ? 'find' : 'replace', frSearch) ? 'Bỏ ghim' : 'Ghim'}
      </button>
    </div>
    {#if (frTab === 'find' ? findComboValues : replaceFindComboValues).length > 0}
      <div class="history-chips">
        {#each (frTab === 'find' ? findComboValues : replaceFindComboValues).slice(0, 8) as val (val)}
          <button type="button" class="mini-btn" onclick={() => (frSearch = val)}>
            {isPinned(frTab === 'find' ? 'find' : 'replace', val) ? '★ ' : ''}{val}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  {#if frTab === 'replace'}
    <div class="fr-row">
      <label for="fr-replace-input">Thay bằng</label>
      <input
        id="fr-replace-input"
        class:format={frUseRegex}
        bind:value={frReplace}
        placeholder="Để trống để xóa; dùng $1, $2 cho regex group…"
      />
      {#if (stateSnapshot?.replace_history.length ?? 0) > 0}
        <div class="history-chips">
          {#each (stateSnapshot?.replace_history ?? []).slice(0, 6) as val (val)}
            <button type="button" class="mini-btn" onclick={() => (frReplace = val)}>{val}</button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}

  <div class="replace-options-row">
    <label><input type="checkbox" bind:checked={frMatchCase} /> Khớp hoa/thường</label>
    <label><input type="checkbox" bind:checked={frWholeWord} /> Toàn bộ từ</label>
    <label><input type="checkbox" bind:checked={frUseRegex} /> Regex</label>
  </div>

  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => void runFind(true)} disabled={!frSearch}>Tìm ngược</button>
    <button type="button" class="button primary" onclick={() => void runFind(false)} disabled={!frSearch}>Tìm tiếp</button>
    {#if frTab === 'replace'}
      <button type="button" class="button" onclick={runReplaceSingle} disabled={!frSearch}>Thay thế</button>
      <button type="button" class="button" onclick={() => void openReplaceAllPreview(false)} disabled={!frSearch}>Xem trước thay tất cả…</button>
      <button type="button" class="button primary" onclick={executeReplaceAll} disabled={!frSearch}>Thay tất cả</button>
    {/if}
    <button type="button" class="button" onclick={() => findReplaceDialog?.close()}>Đóng</button>
  </div>
</dialog>

<!-- Replace Preview Modal -->
<dialog class="xl-dialog" bind:this={replacePreviewDialog} aria-labelledby="rp-dialog-title">
  <h2 id="rp-dialog-title">Xem trước thay thế ({rpTotal} kết quả)</h2>
  {#if rpTruncated && !rpShowAll}
    <p>Đang hiển thị {rpChanges.length}/{rpTotal} kết quả đầu. Bấm "Hiện tất cả" nếu cần xem toàn bộ.</p>
  {:else}
    <p>Đang hiển thị {rpChanges.length} kết quả.</p>
  {/if}
  <div class="table-scroll">
    <table>
      <thead>
        <tr>
          <th class="line-col" scope="col">#</th>
          <th class="line-col" scope="col">Dòng</th>
          <th scope="col">Khớp</th>
          <th scope="col">Trước</th>
          <th scope="col">Sau</th>
        </tr>
      </thead>
      <tbody>
        {#each rpChanges as ch (ch.index)}
          <tr>
            <td>{ch.index}</td>
            <td>{ch.line_number}</td>
            <td><code>{ch.matched}</code></td>
            <td><span class="diff-before">{ch.before}</span></td>
            <td><span class="diff-after">{ch.after}</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <div class="dialog-actions">
    {#if rpTruncated && !rpShowAll}
      <button type="button" class="button" onclick={() => void openReplaceAllPreview(true)}>Hiện tất cả</button>
    {/if}
    <button type="button" class="button" onclick={() => replacePreviewDialog?.close()}>Đóng</button>
    <button type="button" class="button primary" onclick={executeReplaceAll}>Thay tất cả ({rpTotal})</button>
  </div>
</dialog>

<!-- Split Dialog -->
<dialog class="xl-dialog" bind:this={splitDialog} aria-labelledby="split-dialog-title">
  <h2 id="split-dialog-title">Chia file từ tài liệu đang mở</h2>
  <div class="quick-grid">
    <div>
      <label for="sp-regex-input">Regex chia</label>
      <div class="combo-row">
        <input id="sp-regex-input" class="format" bind:value={spRegex} />
        <button type="button" class="mini-btn" onclick={() => void togglePinValue('split', spRegex)}>
          {isPinned('split', spRegex) ? 'Bỏ ghim' : 'Ghim'}
        </button>
      </div>
      {#if splitComboValues.length > 0}
        <div class="history-chips">
          {#each splitComboValues.slice(0, 6) as val (val)}
            <button type="button" class="mini-btn" onclick={() => (spRegex = val)}>
              {isPinned('split', val) ? '★ ' : ''}{val}
            </button>
          {/each}
        </div>
      {/if}
    </div>
    <div>
      <label for="sp-format-input">Tên file xuất</label>
      <input id="sp-format-input" class="format" bind:value={spFormat} />
      <label for="sp-dir-input">Thư mục xuất</label>
      <div class="combo-row">
        <input id="sp-dir-input" bind:value={spOutputDir} placeholder="Tự đặt <tên>_split hoặc bấm Chọn…" />
        <button type="button" class="mini-btn" onclick={pickSplitFolder}>Chọn…</button>
      </div>
    </div>
  </div>
  <div class="replace-options-row">
    <label><input type="radio" name="sp-pos" value="before" bind:group={spPosition} /> Chia trước regex</label>
    <label><input type="radio" name="sp-pos" value="after" bind:group={spPosition} /> Chia sau regex</label>
    <label><input type="checkbox" bind:checked={spEditSource} /> Sửa file gốc khi lưu raw</label>
  </div>
  {#if spStatus}<p class="field-help">{spStatus}</p>{/if}

  {#if spChunks.length > 0}
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th class="line-col" scope="col">#</th>
            <th scope="col">Tên file</th>
            <th scope="col">Bắt đầu</th>
            <th class="size-col" scope="col">Ký tự</th>
            <th class="action-col" scope="col">Raw</th>
          </tr>
        </thead>
        <tbody>
          {#each spChunks as chunk, idx (chunk.index)}
            <tr class:chosen={spSelectedChunk === idx} onclick={() => (spSelectedChunk = idx)}>
              <td>{chunk.index}</td>
              <td><code>{chunk.name}</code></td>
              <td>{chunk.preview}</td>
              <td class="size-col">{chunk.char_len}</td>
              <td class="action-col">
                <button type="button" class="mini-btn" onclick={() => openRawChunkModal(idx)}>Sửa raw</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}

  <details>
    <summary>Tìm trong kết quả chia</summary>
    <div class="search-row">
      <input type="text" placeholder="Nhập nội dung cần tìm trong các phần…" bind:value={spSearchQuery} />
      <label class="inline-check"><input type="checkbox" bind:checked={spSearchRegex} /> Regex</label>
      <button type="button" class="button" onclick={searchInsideSplitChunks}>Tìm</button>
    </div>
    <p class="field-help">{spSearchStatus}</p>
    {#if spSearchHits.length > 0}
      <div class="table-scroll small-scroll">
        <table>
          <thead>
            <tr>
              <th class="line-col" scope="col">#</th>
              <th class="line-col" scope="col">Phần</th>
              <th class="line-col" scope="col">Dòng</th>
              <th scope="col">Khớp</th>
            </tr>
          </thead>
          <tbody>
            {#each spSearchHits as hit (hit.index)}
              <tr onclick={() => openRawChunkModal(hit.chunk_index)}>
                <td>{hit.index}</td>
                <td>Phần {hit.chunk_index + 1}</td>
                <td>{hit.line_number}</td>
                <td>{hit.snippet}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </details>

  <div class="dialog-actions">
    <button type="button" class="button" onclick={buildSplitPreview}>Xem trước</button>
    <button type="button" class="button" disabled={spSelectedChunk === null} onclick={() => openRawChunkModal()}>Sửa raw…</button>
    <button type="button" class="button primary" onclick={executeSplitToDisk}>Bắt đầu chia</button>
    <button type="button" class="button" onclick={() => splitDialog?.close()}>Đóng</button>
  </div>
</dialog>

<!-- Raw Chunk Editor Modal -->
<dialog class="xl-dialog" bind:this={rawEditorDialog} aria-labelledby="raw-editor-title">
  <h2 id="raw-editor-title">{rawChunkDirty ? '* ' : ''}{rawChunkTitle}</h2>
  <textarea
    class="raw-chunk-textarea"
    rows="16"
    bind:value={rawChunkContent}
    oninput={() => (rawChunkDirty = true)}
  ></textarea>
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => rawEditorDialog?.close()}>Đóng</button>
    <button type="button" class="button primary" onclick={saveRawChunkEdit}>Lưu phần này</button>
  </div>
</dialog>

<!-- Quick Tools Modal -->
<dialog class="xl-dialog" bind:this={quickToolsDialog} aria-labelledby="quick-tools-title">
  <h2 id="quick-tools-title">Công cụ nhanh</h2>

  <div class="quick-box">
    <h3>Đánh lại số chương</h3>
    <div class="quick-grid">
      <div>
        <label for="qt-regex-input">Regex tìm kiếm</label>
        <div class="combo-row">
          <input id="qt-regex-input" class="format" bind:value={qtRegex} />
          <button type="button" class="mini-btn" onclick={() => void togglePinValue('quick_regex', qtRegex)}>
            {isPinned('quick_regex', qtRegex) ? 'Bỏ ghim' : 'Ghim'}
          </button>
        </div>
        {#if quickComboValues.length > 0}
          <div class="history-chips">
            {#each quickComboValues.slice(0, 6) as val (val)}
              <button type="button" class="mini-btn" onclick={() => (qtRegex = val)}>
                {isPinned('quick_regex', val) ? '★ ' : ''}{val}
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <div>
        <label for="qt-replace-input">Thay bằng (cần {'{num}'})</label>
        <input id="qt-replace-input" class="format" bind:value={qtReplace} />
        <label for="qt-start-input">Số bắt đầu</label>
        <input id="qt-start-input" type="number" bind:value={qtStartNum} />
      </div>
    </div>
    <div class="replace-options-row">
      <label><input type="radio" name="qt-target" value="current" bind:group={qtTarget} /> Tài liệu hiện tại</label>
      <label><input type="radio" name="qt-target" value="toc" bind:group={qtTarget} /> Mục lục bên dưới</label>
    </div>
  </div>

  <div class="quick-box">
    <div class="quick-box-head">
      <h3>Áp dụng mục lục</h3>
      <button type="button" class="mini-btn" onclick={loadQuickTocFromFile}>Tải tệp mục lục…</button>
    </div>
    <textarea
      rows="6"
      placeholder="Dán nội dung mục lục tại đây (mỗi chương một dòng)…"
      bind:value={qtTocText}
    ></textarea>
    <div class="quick-grid">
      <div>
        <label for="qt-toc-regex">Regex mục lục (cần nhóm (...))</label>
        <input id="qt-toc-regex" class="format" bind:value={qtTocRegex} />
      </div>
      <div>
        <label for="qt-main-regex">Regex truyện chính</label>
        <input id="qt-main-regex" class="format" bind:value={qtMainRegex} />
      </div>
    </div>
    <div class="replace-options-row">
      <label><input type="radio" name="qt-mode" value="append" bind:group={qtMode} /> Bổ sung tiêu đề</label>
      <label><input type="radio" name="qt-mode" value="replace" bind:group={qtMode} /> Thay thế toàn bộ</label>
    </div>
  </div>

  {#if qtStatus}<p class="notice">{qtStatus}</p>{/if}

  <div class="dialog-actions">
    <button type="button" class="button" onclick={runQuickRenumber}>Đánh số lại</button>
    <button type="button" class="button primary" onclick={runQuickApplyToc}>Áp dụng mục lục</button>
    <button type="button" class="button" onclick={() => quickToolsDialog?.close()}>Đóng</button>
  </div>
</dialog>

<!-- Guide Modal -->
<dialog class="wide-dialog" bind:this={guideDialog} aria-labelledby="guide-dialog-title">
  <h2 id="guide-dialog-title">Hướng dẫn Xử lý văn bản</h2>
  <div class="guide-body">
    <p><strong>Phím tắt nhanh:</strong></p>
    <ul>
      <li><code>Ctrl+N</code> tạo tab mới · <code>Ctrl+O</code> mở tệp · <code>Ctrl+W</code> đóng tab</li>
      <li><code>Ctrl+S</code> lưu · <code>Ctrl+Shift+S</code> lưu như</li>
      <li><code>Ctrl+F</code> tìm · <code>Ctrl+H</code> tìm &amp; thay thế</li>
      <li><code>Ctrl+Z</code> / <code>Ctrl+Y</code> hoàn tác / làm lại</li>
    </ul>
    <p><strong>Tính năng chính:</strong></p>
    <ul>
      <li>Tự dò bảng mã thông minh (UTF-8, UTF-8 BOM, UTF-16 LE/BE, GB18030/GBK, Big5). Khi gặp tệp nghi ngờ vỡ chữ sẽ mở bảng chọn mã có xem trước 20.000 ký tự.</li>
      <li>Tự động lưu tạm tài liệu đang sửa sau 700ms để khôi phục nếu đóng ứng dụng đột ngột.</li>
      <li>Tìm &amp; Thay thế hỗ trợ regex nhóm <code>$1, $2...</code>, ghim mẫu hay dùng, và xem trước 200 hoặc toàn bộ kết quả trước khi thay.</li>
      <li>Chia file trực tiếp từ văn bản đang mở, hỗ trợ sửa raw từng phần và đồng bộ ngược vào văn bản gốc.</li>
      <li>Công cụ nhanh nhận danh sách tiêu đề trực tiếp từ vBook hoặc tệp mục lục rời để đánh số và áp vào truyện.</li>
    </ul>
  </div>
  <div class="dialog-actions">
    <button type="button" class="button primary" onclick={() => guideDialog?.close()}>Đóng</button>
  </div>
</dialog>

<!-- Confirm Close Modified Tab Modal -->
<dialog bind:this={closeConfirmDialog} aria-labelledby="close-confirm-title">
  <h2 id="close-confirm-title">Lưu thay đổi trước khi đóng?</h2>
  <p>Tài liệu đang có thay đổi chưa lưu vào tệp gốc. Bạn có muốn lưu lại không?</p>
  <div class="dialog-actions">
    <button type="button" class="button" onclick={() => void confirmCloseChoice('cancel')}>Hủy</button>
    <button type="button" class="button" onclick={() => void confirmCloseChoice('discard')}>Không lưu</button>
    <button type="button" class="button primary" onclick={() => void confirmCloseChoice('save')}>Lưu &amp; Đóng</button>
  </div>
</dialog>

<style>
  .editor-shell {
    display: grid;
    gap: 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--sheet);
    box-shadow: var(--shadow-sm);
    padding: 12px;
  }
  .editor-topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    border-bottom: 1px solid var(--line);
    padding-bottom: 8px;
  }
  .editor-tabs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 0;
  }
  .doc-tab {
    display: inline-flex;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--inset);
    max-width: 240px;
  }
  .doc-tab.active {
    background: var(--sheet-elevated);
    border-color: var(--accent);
  }
  .doc-tab-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    background: transparent;
    color: var(--ink);
    padding: 5px 8px;
    font-size: 12.5px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dirty-dot {
    color: var(--accent);
    font-weight: 700;
  }
  .doc-tab-close {
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 4px 7px 4px 2px;
    font-size: 14px;
    line-height: 1;
  }
  .doc-tab-close:hover {
    color: var(--warning);
  }
  .editor-top-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .editor-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: var(--radius-md);
    background: var(--inset);
    border: 1px solid var(--line);
  }
  .toolbar-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
  }
  .primary-mini {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-ink);
  }
  .mini-btn[aria-pressed='true'] {
    background: var(--selection);
    border-color: var(--accent);
    color: var(--accent);
  }
  .inline-select {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin: 0;
    font-size: 12px;
    color: var(--muted);
  }
  .inline-select select {
    width: auto;
    min-height: 28px;
    padding: 2px 6px;
    font-size: 12px;
  }
  .recent-strip {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--muted);
  }
  .editor-surface textarea {
    width: 100%;
    min-height: 460px;
    height: min(62vh, 680px);
    padding: 12px;
    line-height: 1.65;
    resize: vertical;
    background: var(--sheet-elevated);
    color: var(--ink);
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
  }
  .editor-surface textarea[data-font-family='vi'] {
    font-family: Arial, "Segoe UI", system-ui, sans-serif;
  }
  .editor-surface textarea[data-font-family='zh'] {
    font-family: "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  }
  .editor-surface textarea[data-font-family='mixed'] {
    font-family: "Arial Unicode MS", "Microsoft JhengHei UI", "Microsoft YaHei", Arial, sans-serif;
  }
  .editor-surface textarea[data-font-family='mono'] {
    font-family: "Cascadia Mono", Consolas, monospace;
  }
  .editor-surface textarea[data-font-bold='true'] { font-weight: 700; }
  .editor-surface textarea[data-wrap='false'] { white-space: pre; overflow-x: auto; }
  .editor-surface textarea[data-font-size='12'] { font-size: 12px; }
  .editor-surface textarea[data-font-size='13'] { font-size: 13px; }
  .editor-surface textarea[data-font-size='14'] { font-size: 14px; }
  .editor-surface textarea[data-font-size='15'] { font-size: 15px; }
  .editor-surface textarea[data-font-size='16'] { font-size: 16px; }
  .editor-surface textarea[data-font-size='18'] { font-size: 18px; }
  .editor-surface textarea[data-font-size='20'] { font-size: 20px; }
  .editor-surface textarea[data-font-size='22'] { font-size: 22px; }
  .editor-surface textarea[data-font-size='24'] { font-size: 24px; }

  .editor-status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    color: var(--muted);
    border-top: 1px solid var(--line);
    padding-top: 8px;
  }
  .status-path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 55ch;
  }
  .wide-dialog {
    width: min(760px, calc(100vw - 24px));
  }
  .xl-dialog {
    width: min(980px, calc(100vw - 24px));
  }
  .enc-layout {
    display: grid;
    grid-template-columns: minmax(190px, 240px) minmax(0, 1fr);
    gap: 12px;
    margin-top: 12px;
  }
  .enc-list {
    display: grid;
    gap: 4px;
    align-content: start;
    max-height: 360px;
    overflow: auto;
  }
  .enc-option {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    text-align: start;
    padding: 6px 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--inset);
    color: var(--ink);
    font-size: 12px;
  }
  .enc-option[aria-selected='true'] {
    border-color: var(--accent);
    background: var(--selection);
    color: var(--accent);
  }
  .enc-preview-box {
    min-width: 0;
  }
  .combo-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px;
    align-items: center;
  }
  .history-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 6px;
  }
  .replace-options-row {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    margin-top: 10px;
  }
  .replace-options-row label,
  .inline-check {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--ink);
    cursor: pointer;
  }
  .replace-options-row input,
  .inline-check input {
    width: auto;
    min-height: 0;
    accent-color: var(--accent);
  }
  .table-scroll {
    margin-top: 10px;
    max-height: 320px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
  }
  .small-scroll {
    max-height: 180px;
  }
  .quick-box {
    margin-top: 12px;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--inset);
  }
  .quick-box h3 {
    font-size: 14px;
    margin: 0 0 6px;
  }
  .quick-box-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 6px;
  }
  .quick-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .raw-chunk-textarea {
    margin-top: 10px;
    font-family: "Cascadia Mono", Consolas, monospace;
    font-size: 13px;
  }
  .guide-body {
    margin-top: 10px;
    font-size: 13px;
    line-height: 1.55;
  }
  .guide-body ul {
    max-height: none;
    list-style: disc;
    padding-left: 18px;
  }
  .guide-body li {
    display: list-item;
    border: 0;
    padding: 3px 0;
  }
  @media (max-width: 700px) {
    .enc-layout,
    .quick-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
