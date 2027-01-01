// ==UserScript==
// @name        nd-download-manager
// @version     1.0.16
// @include     *
// ==/UserScript==
/* eslint-env browser */
/* global GM_getValue GM_setValue GM_deleteValue GM_listValues GM_addValueChangeListener */
(function (window, document) {
    'use strict';

    if (window.NDDownloadManager && window.NDDownloadManager.__installed) return;

    const UI_HOST_ID = 'novel-downloader-shadow-host';
    const STYLE_ID = 'ndDownloadManagerStyle';
    const OVERLAY_ID = 'nd-manager-overlay';
    const STATE_KEY = 'nd_manager_state';
    const RESUME_KEY_PREFIX = 'nd_manager_resume_';
    const RUNTIME_KEY_PREFIX = 'nd_manager_runtime_';
    const RESUME_REQUEST_KEY = 'nd_manager_resume_request';
    const RESUME_PART_SIZE = 20;
    const MAX_HISTORY = 50;
    // The state is rewritten after every chapter and sent to every open tab, so it has to stay small.
    const MAX_QUEUE_ERRORS = 100;
    const MAX_HISTORY_ERRORS = 20;
    const MAX_ERROR_LENGTH = 500;
    // The userscript manager may load all saved chapters into every web page, so suggest a cleanup early.
    const CLEANUP_SIZE = 30 * 1024 * 1024;
    const CLEANUP_COUNT = 20;
    const CLEANUP_SNOOZE_KEY = 'nd_manager_cleanup_snooze';
    const CLEANUP_SNOOZE_MS = 24 * 60 * 60 * 1000;
    const CLEANUP_KEEP_DAYS = [7, 3, 1, 0];
    const RENDER_INTERVAL_MS = 300;
    const TASK_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
    const RUNTIME_HEARTBEAT_TTL_MS = 90 * 1000;
    const runtimeActions = new Map();
    const resumeWriters = new Map();
    const resumeJobs = new Map();

    function getUiRoot(create = false) {
        if (typeof window.__novelDownloaderGetUIRoot === 'function') {
            return window.__novelDownloaderGetUIRoot(create);
        }
        let host = document.getElementById(UI_HOST_ID);
        if (!host && create) {
            host = document.createElement('div');
            host.id = UI_HOST_ID;
            (document.body || document.documentElement).appendChild(host);
        }
        if (!host) return null;
        if (!host.shadowRoot && create && typeof host.attachShadow === 'function') {
            host.attachShadow({ mode: 'open' });
        }
        return host.shadowRoot || host;
    }

    function ensureStyle(root) {
        window.NDUITheme?.ensure(root);
        let style = root.querySelector(`#${STYLE_ID}`);
        if (!style) {
            style = document.createElement('style');
            style.id = STYLE_ID;
            root.appendChild(style);
        }
        style.textContent = `
            .nd-manager-bar{position:sticky;top:-16px;z-index:1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;min-height:50px;margin:-16px 0 12px;padding:8px 0;border-bottom:1px solid var(--nd-ui-line);background:var(--nd-ui-bg);}
            .nd-manager-bar .nd-manager-actions{margin-left:auto;}
            .nd-manager-item:has([data-select-id]:checked){box-shadow:-18px 0 0 var(--nd-ui-accent-soft),18px 0 0 var(--nd-ui-accent-soft);background:var(--nd-ui-accent-soft);}
            .nd-manager-title input:disabled{cursor:not-allowed;opacity:.5;}
            .nd-manager-keep{display:grid;gap:2px;margin:0;padding:0;border:0;}
            .nd-manager-keep legend{margin-bottom:6px;padding:0;font-weight:700;}
            .nd-manager-keep label{align-items:center;min-height:36px;}
            .nd-manager-keep input{margin-top:0;}
            .nd-manager-keep .nd-muted{margin-left:auto;font-variant-numeric:tabular-nums;}
            #nd-manager-overlay{position:fixed;inset:0;z-index:var(--nd-ui-z-manager);display:flex;align-items:center;justify-content:center;padding:14px;background:var(--nd-ui-backdrop);pointer-events:auto;}
            #nd-manager-window{height:min(720px,100%);}
            #nd-manager-tabs{flex:none;display:flex;gap:4px;padding:0 14px;border-bottom:1px solid var(--nd-ui-line);}
            .nd-manager-tab{min-height:44px;margin-bottom:-1px;padding:0 12px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--nd-ui-muted);}
            .nd-manager-tab:hover{background:transparent;color:var(--nd-ui-text);}
            .nd-manager-tab.active{border-bottom-color:var(--nd-ui-accent);color:var(--nd-ui-accent);}
            .nd-manager-page{display:none;}
            .nd-manager-page.active{display:block;}
            .nd-manager-item{display:grid;gap:8px;}
            .nd-manager-item-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;}
            .nd-manager-title{min-width:0;font-size:14px;font-weight:700;overflow-wrap:anywhere;}
            .nd-manager-item-head .nd-tag{flex:none;}
            .nd-manager-progress{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;font-variant-numeric:tabular-nums;}
            .nd-manager-actions{display:flex;flex-wrap:wrap;gap:6px;}
            .nd-manager-errors{color:var(--nd-ui-danger);overflow-wrap:anywhere;}
            .nd-manager-setting-row{display:flex;align-items:center;justify-content:space-between;gap:16px;}
            .nd-manager-setting-title{font-weight:700;}
            .nd-manager-doc-actions{flex:none;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;}
            @media(max-width:640px){
                #nd-manager-overlay{padding:8px;}
                .nd-manager-bar{top:-14px;margin-top:-14px;}
                .nd-manager-setting-row:has(.nd-manager-doc-actions){flex-direction:column;align-items:flex-start;gap:8px;}
            }
        `;
    }

    function getMainUiApi() {
        return window.NDNovelDownloaderUI || null;
    }

    function t(text, ...args) {
        return getMainUiApi()?.ndText?.(text, ...args) ?? text.replace(/\{(\d+)\}/g, (_, i) => args[i]);
    }

    function notifyMainUiStateChanged() {
        const api = getMainUiApi();
        if (api && typeof api.updateLauncherVisibility === 'function') {
            api.updateLauncherVisibility();
        }
    }

    function isManagerVisible() {
        const root = getUiRoot(false);
        const overlay = root && root.querySelector(`#${OVERLAY_ID}`);
        if (!overlay) return false;
        const style = window.getComputedStyle(overlay);
        return style.display !== 'none' && style.visibility !== 'hidden';
    }

    function isLauncherEnabledFromMain() {
        const api = getMainUiApi();
        return !api || typeof api.isLauncherEnabled !== 'function' || api.isLauncherEnabled();
    }

    function syncSettingsUI(overlay) {
        const toggle = overlay && overlay.querySelector('#nd-manager-launcher-toggle');
        if (toggle) toggle.checked = isLauncherEnabledFromMain();
    }

    function normalizeState(state) {
        return {
            queue: Array.isArray(state && state.queue) ? state.queue : [],
            history: Array.isArray(state && state.history) ? state.history : []
        };
    }

    function getTaskTime(task = {}) {
        const value = task.finishedAt || task.updatedAt || task.startedAt || task.createdAt;
        const time = value ? new Date(value).getTime() : 0;
        return Number.isFinite(time) ? time : 0;
    }

    // Keeps only the newest errors. errorCount still counts all of them.
    function trimErrors(tasks, limit) {
        let trimmed = 0;
        for (const task of tasks) {
            const errors = task && task.errors;
            if (!Array.isArray(errors)) continue;
            if (errors.length > limit) {
                task.errorCount = errorCount(task);
                task.errors = errors.slice(-limit);
                trimmed++;
            }
            for (const error of task.errors) {
                if (!error || typeof error.message !== 'string' || error.message.length <= MAX_ERROR_LENGTH) continue;
                error.message = error.message.slice(0, MAX_ERROR_LENGTH);
                trimmed++;
            }
        }
        return trimmed;
    }

    function pruneExpiredState(state) {
        const normalized = normalizeState(state);
        const cutoff = Date.now() - TASK_RETENTION_MS;
        const removed = [];
        const keepTask = (task) => {
            const time = getTaskTime(task);
            const keep = !time || time >= cutoff;
            if (!keep) removed.push(task);
            return keep;
        };
        const trimmed = trimErrors(normalized.queue, MAX_QUEUE_ERRORS) + trimErrors(normalized.history, MAX_HISTORY_ERRORS);
        const nextState = {
            queue: normalized.queue.filter(keepTask),
            history: normalized.history.filter(keepTask)
        };
        return {
            state: nextState,
            removed,
            changed: trimmed > 0 || nextState.queue.length !== normalized.queue.length || nextState.history.length !== normalized.history.length
        };
    }

    function nowIso() {
        return new Date().toISOString();
    }

    function createTaskId() {
        return `nd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    function normalizeProgress(progress = {}) {
        return {
            completed: Number(progress.completed) || 0,
            total: Number(progress.total) || 0,
            failed: Number(progress.failed) || 0
        };
    }

    function normalizeError(error = {}) {
        return {
            time: error.time || nowIso(),
            title: error.title || '',
            url: error.url || '',
            type: error.type || 'unknown',
            status: error.status || '',
            message: error.message || ''
        };
    }

    function getResumeKey(id) {
        return `${RESUME_KEY_PREFIX}${id}`;
    }

    // Each writer (a tab downloading a task) has its own parts, so two tabs never mix their chapters.
    function getResumePartKey(id, writer, part) {
        return `${getResumeKey(id)}_${writer}_${part}`;
    }

    async function deleteStoredValue(key) {
        if (typeof GM_deleteValue === 'function') await GM_deleteValue(key);
        else await GM_setValue(key, null);
    }

    async function deleteResumeParts(id, head, from = 0) {
        if (!head || !head.writer) return;
        const keys = from ? [] : [getResumePartKey(id, head.writer, 'info')];
        for (let part = from; part < head.partCount; part++) keys.push(getResumePartKey(id, head.writer, part));
        await Promise.all(keys.map(deleteStoredValue));
    }

    // Saves and clears of one task must not overlap.
    function queueResumeJob(id, job) {
        const result = (resumeJobs.get(id) || Promise.resolve()).then(job);
        const settled = result.catch(() => {}).then(() => {
            if (resumeJobs.get(id) === settled) resumeJobs.delete(id);
        });
        resumeJobs.set(id, settled);
        return result;
    }

    // The raw and final content are the same text until the book is exported, so store it once.
    function packResumeChapter(chapter) {
        const packed = Object.assign({}, chapter);
        if (typeof packed.contentRaw === 'string' && packed.content === packed.contentRaw) delete packed.content;
        return packed;
    }

    function unpackResumeChapter(chapter) {
        return 'content' in chapter || !('contentRaw' in chapter)
            ? chapter
            : Object.assign({}, chapter, { content: chapter.contentRaw });
    }

    // Approximate memory size: two bytes per character.
    function measureChapters(chapters) {
        return chapters.reduce((sum, chapter) => sum + 2 * Object.keys(chapter).reduce((length, key) => (
            length + key.length + 6 + (typeof chapter[key] === 'string' ? chapter[key].length : 5)
        ), 2), 0);
    }

    function isSameChapter(a, b) {
        const keys = Object.keys(a);
        return keys.length === Object.keys(b).length && keys.every(key => a[key] === b[key]);
    }

    function getRuntimeKey(id) {
        return `${RUNTIME_KEY_PREFIX}${id}`;
    }

    function normalizeUrlForResume(url) {
        try {
            const parsed = new URL(url, window.location.href);
            parsed.hash = '';
            return parsed.href;
        } catch (error) {
            return String(url || '').split('#')[0];
        }
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[char]));
    }

    function formatDateTime(value) {
        if (!value) return '';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        return date.toLocaleString();
    }

    function formatStatus(status) {
        return {
            queued: 'Đang chờ',
            downloading: 'Đang tải',
            completed: 'Hoàn thành',
            completed_with_errors: 'Hoàn thành có lỗi',
            forced_saved: 'Đã buộc lưu',
            failed: 'Thất bại',
            cancelled: 'Đã hủy'
        }[status] || status || 'Không rõ';
    }

    function taskErrors(task) {
        return Array.isArray(task && task.errors) ? task.errors.map(normalizeError) : [];
    }

    function errorCount(task) {
        return Math.max(Number(task && task.errorCount) || 0, task && Array.isArray(task.errors) ? task.errors.length : 0);
    }

    function getResumeSize(task) {
        return Number(task && task.meta && task.meta.resumeSize) || 0;
    }

    function sumResumeSize(tasks) {
        return tasks.reduce((sum, task) => sum + getResumeSize(task), 0);
    }

    function formatSize(bytes) {
        const mb = bytes / 1024 / 1024;
        return `${mb < 10 ? Math.max(mb, 0.1).toFixed(1) : Math.round(mb)} MB`;
    }

    function formatCountAndSize(tasks) {
        const size = sumResumeSize(tasks);
        const count = t('{0} mục', tasks.length);
        return size ? `${count} · ${formatSize(size)}` : count;
    }

    function needsCleanup(tasks) {
        return tasks.length >= CLEANUP_COUNT || sumResumeSize(tasks) >= CLEANUP_SIZE;
    }

    function getTasksOlderThan(tasks, days) {
        const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
        return days ? tasks.filter(task => getTaskTime(task) < cutoff) : tasks.slice();
    }

    // Keeps as many days as possible, but never preselects deleting everything when older items exist.
    function getDefaultKeepDays(tasks) {
        const choices = CLEANUP_KEEP_DAYS.filter(days => days && getTasksOlderThan(tasks, days).length);
        return choices.find((days) => {
            const old = new Set(getTasksOlderThan(tasks, days));
            return !needsCleanup(tasks.filter(task => !old.has(task)));
        }) ?? choices[choices.length - 1] ?? 0;
    }

    function buildTaskSummary(task) {
        const progress = normalizeProgress(task && task.progress);
        return [
            t('Sách: {0}', task.bookTitle || ''),
            t('Trang: {0}', task.domain || ''),
            `URL: ${task.sourceUrl || ''}`,
            t('Định dạng: {0}', task.format || ''),
            t('Trạng thái: {0}', t(formatStatus(task.status))),
            t('Tiến độ: {0}/{1}', progress.completed, progress.total),
            t('Lỗi: {0}', errorCount(task)),
            t('Bắt đầu: {0}', formatDateTime(task.startedAt)),
            t('Kết thúc: {0}', formatDateTime(task.finishedAt))
        ].filter(line => !/[:：]\s*$/.test(line)).join('\n');
    }

    function buildTaskErrorText(task) {
        const errors = taskErrors(task);
        if (!errors.length) return t('Không có lỗi chương.');
        const skipped = errorCount(task) - errors.length;
        return errors.map((error, index) => [
            `#${skipped + index + 1}`,
            t('Thời gian: {0}', formatDateTime(error.time)),
            t('Loại: {0}', error.type),
            t('Tiêu đề: {0}', error.title),
            `URL: ${error.url}`,
            `Status: ${error.status}`,
            t('Lỗi: {0}', error.message)
        ].filter(line => !/[:：]\s*$/.test(line)).join('\n')).join('\n\n');
    }

    async function copyText(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            return;
        }
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
    }

    function flashButton(button, text, ok = true) {
        window.NDUITheme.flash(button, t(text), ok);
    }

    const TaskManager = {
        STATE_KEY,
        _listeners: [],
        _initialized: false,
        _hydrated: new Set(),
        _housekeeping: null,

        // Catches up with a tab that closed between saving chapters and updating its task. Once per task
        // is enough, and data saved before 1.0.14 holds the whole book in this key.
        async hydrateResumeProgress(state) {
            let changed = false;
            const queue = Array.isArray(state && state.queue) ? state.queue : [];
            for (const task of queue) {
                if (!task || !task.id || !task.meta || !task.meta.resumeAvailable || this._hydrated.has(task.id)) continue;
                const resumeData = await GM_getValue(getResumeKey(task.id));
                this._hydrated.add(task.id);
                if (!resumeData || !resumeData.progress) continue;
                const nextProgress = normalizeProgress(resumeData.progress);
                const currentProgress = normalizeProgress(task.progress);
                if (
                    nextProgress.completed !== currentProgress.completed ||
                    nextProgress.total !== currentProgress.total ||
                    nextProgress.failed !== currentProgress.failed
                ) {
                    task.progress = nextProgress;
                    if (resumeData.savedAt) task.updatedAt = resumeData.savedAt;
                    changed = true;
                }
            }
            return changed;
        },

        async getState() {
            const { state, removed, changed } = pruneExpiredState(await GM_getValue(this.STATE_KEY));
            const resumeChanged = await this.hydrateResumeProgress(state);
            if (changed || resumeChanged) {
                await GM_setValue(this.STATE_KEY, state);
                await Promise.all(removed.map(task => this.clearResumeData(task && task.id, { updateTask: false })).filter(Boolean));
            }
            return state;
        },

        async setState(updater) {
            const currentState = await this.getState();
            const { state: newState, removed } = pruneExpiredState(updater(currentState) || currentState);
            await GM_setValue(this.STATE_KEY, newState);
            await Promise.all(removed.map(task => this.clearResumeData(task && task.id, { updateTask: false })).filter(Boolean));
            this._emit(newState);
            return newState;
        },

        onStateChange(callback) {
            this._listeners.push(callback);
            return () => {
                const index = this._listeners.indexOf(callback);
                if (index >= 0) this._listeners.splice(index, 1);
            };
        },

        _emit(state) {
            this._listeners.forEach(callback => callback(normalizeState(state)));
        },

        async emitCurrentState() {
            this._emit(await this.getState());
        },

        init() {
            if (this._initialized) return;
            this._initialized = true;
            GM_addValueChangeListener(this.STATE_KEY, (name, oldValue, newValue, remote) => {
                if (remote) {
                    this._emit(newValue);
                }
            });
        },

        async createTask(task = {}) {
            const now = nowIso();
            const id = task.id || createTaskId();
            const newTask = {
                id,
                bookTitle: task.bookTitle || t('Chưa có tên sách'),
                domain: task.domain || window.location.hostname || '',
                sourceUrl: task.sourceUrl || window.location.href || '',
                format: task.format || '',
                status: task.status || 'queued',
                createdAt: task.createdAt || now,
                startedAt: task.startedAt || now,
                updatedAt: now,
                finishedAt: task.finishedAt || null,
                progress: normalizeProgress(task.progress),
                errors: Array.isArray(task.errors) ? task.errors.map(normalizeError) : [],
                meta: Object.assign({}, task.meta || {})
            };
            await this.setState((state) => {
                state.queue = state.queue.filter(item => item.id !== id);
                state.queue.unshift(newTask);
                return state;
            });
            return newTask;
        },

        async updateTask(id, patch = {}) {
            if (!id) return null;
            let updatedTask = null;
            await this.setState((state) => {
                const task = state.queue.find(item => item.id === id);
                if (!task) return state;
                if (patch.progress) {
                    task.progress = normalizeProgress(Object.assign({}, task.progress, patch.progress));
                }
                for (const [key, value] of Object.entries(patch)) {
                    if (key === 'progress' || key === 'errors') continue;
                    if (key === 'meta') {
                        task.meta = Object.assign({}, task.meta || {}, value || {});
                    } else {
                        task[key] = value;
                    }
                }
                task.updatedAt = nowIso();
                updatedTask = task;
                return state;
            });
            return updatedTask;
        },

        async recordError(id, error = {}) {
            if (!id) return null;
            let updatedTask = null;
            await this.setState((state) => {
                const task = state.queue.find(item => item.id === id);
                if (!task) return state;
                task.errors = Array.isArray(task.errors) ? task.errors : [];
                task.errorCount = errorCount(task) + 1;
                task.errors.push(normalizeError(error));
                task.progress = normalizeProgress(Object.assign({}, task.progress, {
                    failed: task.errorCount
                }));
                task.updatedAt = nowIso();
                updatedTask = task;
                return state;
            });
            return updatedTask;
        },

        async finishTask(id, status = 'completed', patch = {}) {
            if (!id) return null;
            let finishedTask = null;
            await this.setState((state) => {
                const index = state.queue.findIndex(item => item.id === id);
                if (index === -1) return state;
                const task = state.queue.splice(index, 1)[0];
                if (patch.progress) {
                    task.progress = normalizeProgress(Object.assign({}, task.progress, patch.progress));
                }
                for (const [key, value] of Object.entries(patch)) {
                    if (key === 'progress') continue;
                    task[key] = value;
                }
                task.status = status;
                task.finishedAt = nowIso();
                task.updatedAt = task.finishedAt;
                state.history.unshift(task);
                state.history = state.history.slice(0, MAX_HISTORY);
                finishedTask = task;
                return state;
            });
            await this.clearRuntimeState(id);
            await this.clearResumeData(id, { updateTask: false });
            return finishedTask;
        },

        async archiveTask(id, status = 'forced_saved', patch = {}) {
            if (!id) return null;
            let archivedTask = null;
            await this.setState((state) => {
                const task = state.queue.find(item => item.id === id);
                if (!task) return state;
                const now = nowIso();
                const copy = Object.assign({}, task, {
                    id: `${id}-archive-${Date.now()}`,
                    sourceTaskId: id,
                    status,
                    finishedAt: now,
                    updatedAt: now,
                    progress: normalizeProgress(task.progress),
                    errors: Array.isArray(task.errors) ? task.errors.map(normalizeError) : [],
                    meta: Object.assign({}, task.meta || {}, {
                        archivedFromQueue: true,
                        archivedStatus: status
                    })
                });
                if (patch.progress) {
                    copy.progress = normalizeProgress(Object.assign({}, task.progress, patch.progress));
                }
                for (const [key, value] of Object.entries(patch)) {
                    if (key === 'progress') continue;
                    if (key === 'meta') {
                        copy.meta = Object.assign({}, copy.meta || {}, value || {});
                    } else {
                        copy[key] = value;
                    }
                }
                state.history.unshift(copy);
                state.history = state.history.slice(0, MAX_HISTORY);
                archivedTask = copy;
                return state;
            });
            return archivedTask;
        },

        async removeTask(id) {
            return (await this.removeTasks([id]))[0] || null;
        },

        async removeTasks(ids) {
            const wanted = new Set(ids.filter(Boolean));
            if (!wanted.size) return [];
            let removedTasks = [];
            await this.setState((state) => {
                removedTasks = state.queue.concat(state.history).filter(item => wanted.has(item.id));
                state.queue = state.queue.filter(item => !wanted.has(item.id));
                state.history = state.history.filter(item => !wanted.has(item.id));
                return state;
            });
            await Promise.all(removedTasks.map(async ({ id }) => {
                runtimeActions.delete(id);
                await this.clearRuntimeState(id);
                await this.clearResumeData(id, { updateTask: false });
            }));
            return removedTasks;
        },

        // Unfinished downloads that no tab is working on.
        async getIdleTasks() {
            const { queue } = await this.getState();
            const runtimes = await Promise.all(queue.map(task => this.getRuntimeState(task.id)));
            return queue.filter((task, i) => !runtimes[i]);
        },

        housekeep() {
            this._housekeeping = this._housekeeping || this._housekeep()
                .catch(error => console.warn(t('[ND] Không thể dọn dữ liệu tải cũ:'), error));
            return this._housekeeping;
        },

        async _housekeep() {
            await this._deleteOrphans();
            await this._measureOldTasks();
        },

        // Data whose task is gone, for example when two tabs changed the queue at the same time.
        async _deleteOrphans() {
            if (typeof GM_listValues !== 'function') return;
            // List the keys before reading the queue: a task is always in the queue before its data is saved.
            const keysById = new Map();
            for (const key of await GM_listValues()) {
                const match = /^nd_manager_(?:resume|runtime)_(nd-\d+-[a-z0-9]+)(?:_|$)/.exec(key);
                if (!match) continue;
                if (!keysById.has(match[1])) keysById.set(match[1], []);
                keysById.get(match[1]).push(key);
            }
            (await this.getState()).queue.forEach(task => keysById.delete(task.id));
            for (const [id, keys] of keysById) {
                if (!await this.getRuntimeState(id)) await Promise.all(keys.map(deleteStoredValue));
            }
        },

        // Adds the size of downloads saved by older versions. Books stored before 1.0.14 are also
        // rewritten in parts, which drops the second copy of every chapter.
        async _measureOldTasks() {
            const sizes = new Map();
            for (const task of await this.getIdleTasks()) {
                if (!task.meta || !task.meta.resumeAvailable || task.meta.resumeSize != null) continue;
                sizes.set(task.id, await queueResumeJob(task.id, async () => {
                    const head = await GM_getValue(getResumeKey(task.id));
                    const data = await this.getResumeData(task.id);
                    if (!data) return 0;
                    if (!head.writer && Array.isArray(data.chapters)) {
                        await this._writeResumeData(task.id, data);
                        resumeWriters.delete(task.id);
                    }
                    return measureChapters((data.chapters || []).map(packResumeChapter));
                }));
            }
            if (!sizes.size) return;
            await this.setState((state) => {
                state.queue.forEach((task) => {
                    if (sizes.has(task.id)) task.meta = Object.assign({}, task.meta, { resumeSize: sizes.get(task.id) });
                });
                return state;
            });
        },

        async clearHistory() {
            const currentState = await this.getState();
            await Promise.all((currentState.history || []).map(task => this.clearResumeData(task && task.id, { updateTask: false })).filter(Boolean));
            await this.setState((state) => {
                state.history = [];
                return state;
            });
        },

        async saveResumeData(id, data = {}) {
            if (!id) return null;
            const key = getResumeKey(id);
            const payload = Object.assign({}, data, {
                taskId: id,
                savedAt: nowIso()
            });
            const resumeSize = await queueResumeJob(id, () => this._writeResumeData(id, payload));
            const patch = {
                meta: {
                    resumeAvailable: true,
                    resumeKey: key,
                    resumeUpdatedAt: payload.savedAt,
                    resumeSize,
                    resumeSourceUrl: payload.sourceUrl || '',
                    resumeFormat: payload.format || ''
                }
            };
            if (payload.progress) patch.progress = payload.progress;
            await this.updateTask(id, patch);
            return payload;
        },

        // The main key only holds the progress. Chapters are stored in parts and only changed parts
        // are written, because rewriting the whole book after each chapter is too slow for long books.
        async _writeResumeData(id, payload) {
            const { chapters: allChapters, progress, savedAt, ...info } = payload;
            const chapters = (Array.isArray(allChapters) ? allChapters : []).map(packResumeChapter);
            const partCount = Math.ceil(chapters.length / RESUME_PART_SIZE);
            const infoText = JSON.stringify(info);
            const oldHead = await GM_getValue(getResumeKey(id));
            let last = resumeWriters.get(id);
            if (!last || !oldHead || oldHead.writer !== last.writer) {
                last = { writer: Math.random().toString(36).slice(2, 10), infoText: null, chapters: [] };
            }

            // Forget what was saved until every write succeeds, so a failed save is written again in full.
            resumeWriters.delete(id);
            const writes = [];
            if (infoText !== last.infoText) writes.push(GM_setValue(getResumePartKey(id, last.writer, 'info'), info));
            for (let part = 0; part < partCount; part++) {
                const from = part * RESUME_PART_SIZE;
                const current = chapters.slice(from, from + RESUME_PART_SIZE);
                const saved = last.chapters.slice(from, from + RESUME_PART_SIZE);
                if (current.length === saved.length && current.every((chapter, i) => isSameChapter(chapter, saved[i]))) continue;
                writes.push(GM_setValue(getResumePartKey(id, last.writer, part), current));
            }
            await Promise.all(writes);
            await GM_setValue(getResumeKey(id), { taskId: id, writer: last.writer, partCount, progress, savedAt });
            resumeWriters.set(id, { writer: last.writer, infoText, chapters });
            await deleteResumeParts(id, oldHead, oldHead && oldHead.writer === last.writer ? partCount : 0);
            return measureChapters(chapters);
        },

        async getResumeData(id) {
            if (!id) return null;
            const head = await GM_getValue(getResumeKey(id));
            if (!head || typeof head !== 'object') return null;
            if (!head.writer) return head; // Saved before 1.0.14: the whole book in one key.
            const [info, ...parts] = await Promise.all([
                GM_getValue(getResumePartKey(id, head.writer, 'info')),
                ...Array.from({ length: head.partCount }, (_, part) => GM_getValue(getResumePartKey(id, head.writer, part)))
            ]);
            if (!info || parts.some(part => !Array.isArray(part))) return null;
            return Object.assign({}, info, {
                taskId: id,
                savedAt: head.savedAt,
                progress: head.progress,
                chapters: parts.flat().map(unpackResumeChapter)
            });
        },

        async clearResumeData(id, options = {}) {
            if (!id) return null;
            await queueResumeJob(id, async () => {
                const head = await GM_getValue(getResumeKey(id));
                resumeWriters.delete(id);
                await deleteStoredValue(getResumeKey(id));
                await deleteResumeParts(id, head);
            });
            if (options.updateTask !== false) {
                await this.updateTask(id, {
                    meta: {
                        resumeAvailable: false,
                        resumeClearedAt: nowIso()
                    }
                });
            }
            return true;
        },

        async setRuntimeState(id, runtime = {}) {
            if (!id) return null;
            const payload = Object.assign({}, runtime, {
                taskId: id,
                heartbeatAt: runtime.heartbeatAt || nowIso()
            });
            await GM_setValue(getRuntimeKey(id), payload);
            return payload;
        },

        async getRuntimeState(id) {
            if (!id) return null;
            const runtime = await GM_getValue(getRuntimeKey(id));
            if (!runtime || typeof runtime !== 'object') return null;
            const heartbeatTime = new Date(runtime.heartbeatAt || 0).getTime();
            if (!heartbeatTime || Date.now() - heartbeatTime > RUNTIME_HEARTBEAT_TTL_MS) return null;
            return runtime;
        },

        async clearRuntimeState(id) {
            if (!id) return null;
            await deleteStoredValue(getRuntimeKey(id));
            return true;
        },

        async requestResume(id) {
            if (!id) return null;
            const state = await this.getState();
            const task = state.queue.find(item => item.id === id);
            const resumeData = await this.getResumeData(id);
            if (!task || !resumeData) return null;
            const request = {
                taskId: id,
                sourceUrl: task.sourceUrl || resumeData.sourceUrl || window.location.href,
                requestedAt: nowIso()
            };
            await GM_setValue(RESUME_REQUEST_KEY, request);
            return Object.assign({}, task, { resumeData });
        },

        async peekResumeRequestForUrl(url) {
            const request = await GM_getValue(RESUME_REQUEST_KEY);
            if (!request || !request.taskId) return null;
            const requestedAt = new Date(request.requestedAt || 0).getTime();
            if (requestedAt && Date.now() - requestedAt > 10 * 60 * 1000) {
                await GM_setValue(RESUME_REQUEST_KEY, null);
                return null;
            }
            if (normalizeUrlForResume(request.sourceUrl) !== normalizeUrlForResume(url)) return null;
            const state = await this.getState();
            const task = state.queue.find(item => item.id === request.taskId);
            const data = await this.getResumeData(request.taskId);
            if (!task || !data) return null;
            return { request, task, data };
        },

        async consumeResumeRequest(id) {
            const request = await GM_getValue(RESUME_REQUEST_KEY);
            if (!request || (id && request.taskId !== id)) return false;
            await GM_setValue(RESUME_REQUEST_KEY, null);
            return true;
        },

        registerRuntimeActions(id, actions = {}) {
            if (!id) return () => {};
            runtimeActions.set(id, actions);
            this.emitCurrentState();
            return () => {
                if (runtimeActions.get(id) === actions) {
                    runtimeActions.delete(id);
                    this.emitCurrentState();
                }
            };
        },

        hasRuntimeAction(id, action) {
            const actions = runtimeActions.get(id);
            return Boolean(actions && typeof actions[action] === 'function');
        },

        async runRuntimeAction(id, action, task) {
            const actions = runtimeActions.get(id);
            const handler = actions && actions[action];
            if (typeof handler !== 'function') return false;
            await handler(task);
            await this.emitCurrentState();
            return true;
        }
    };

    const BROOM_ICON = '<svg class="nd-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 4.5L13 11M9.6 9.4l5 5M9.6 9.4C7.4 11.6 5.6 12 3.6 12.2c.6 3.8 4.4 7.6 8.2 8.2.2-2 .6-3.8 2.8-6M7 15.4l2-1.6M9.8 18l1.4-2"/></svg>';

    async function removeIdleTasks(tasks) {
        // A download may have been resumed while the dialog was open.
        const idle = new Set((await TaskManager.getIdleTasks()).map(task => task.id));
        const removed = await TaskManager.removeTasks(tasks.map(task => task.id).filter(id => idle.has(id)));
        window.ndShowToast?.(t('Đã xóa {0}.', formatCountAndSize(removed)), 'success', 3000);
    }

    async function showCleanupDialog({ suggested = false } = {}) {
        const uiRoot = getUiRoot(true) || document.body;
        if (uiRoot.querySelector('#nd-manager-cleanup')) return;
        ensureStyle(uiRoot);
        const modal = document.createElement('div');
        modal.id = 'nd-manager-cleanup';
        modal.className = 'nd-modal is-prompt is-visible';
        uiRoot.appendChild(modal);
        let tasks;
        try {
            await TaskManager.housekeep();
            tasks = await TaskManager.getIdleTasks();
        } catch (error) {
            modal.remove();
            throw error;
        }
        const selectedDays = getDefaultKeepDays(tasks);
        const keepLabel = days => (days ? t('{0} ngày gần đây', days) : t('Không giữ bản nào'));
        const choices = CLEANUP_KEEP_DAYS.map((days) => {
            const old = getTasksOlderThan(tasks, days);
            return `<label class="nd-check">
                <input type="radio" name="nd-manager-keep" value="${days}"${days === selectedDays ? ' checked' : ''}>
                <span>${escapeHtml(keepLabel(days))}</span>
                <span class="nd-muted">${old.length ? escapeHtml(t('xóa {0}', formatCountAndSize(old))) : '–'}</span>
            </label>`;
        }).join('');
        const title = escapeHtml(t(suggested ? 'Nên dọn hàng đợi tải' : 'Dọn nhanh hàng đợi'));
        const heavy = needsCleanup(tasks);
        modal.innerHTML = `
            <section class="nd-window is-small" role="dialog" aria-modal="true" aria-label="${title}">
                <header class="nd-window-head"><h2 class="nd-window-title">${title}</h2></header>
                <div class="nd-window-body is-stack">
                    <div class="nd-note" data-tone="${heavy ? 'warning' : 'success'}">${escapeHtml(t('Đang giữ {0} tải dở.', formatCountAndSize(tasks)))}${heavy ? ` ${escapeHtml(t('Để nhiều dễ làm web bị lag.'))}` : ''}</div>
                    <fieldset class="nd-manager-keep"><legend>${escapeHtml(t('Giữ lại bản tải dở'))}</legend>${choices}</fieldset>
                    <div class="nd-muted">${escapeHtml(t('Bản bị xóa sẽ phải tải lại từ đầu. Truyện đang tải không bị xóa.'))}</div>
                </div>
                <footer class="nd-window-foot">
                    <button type="button" data-cleanup="later">${escapeHtml(t(suggested ? 'Để sau' : 'Hủy'))}</button>
                    ${suggested ? `<button type="button" data-cleanup="pick">${escapeHtml(t('Tự chọn'))}</button>` : ''}
                    <button type="button" class="primary" data-cleanup="clean">${BROOM_ICON}<span></span></button>
                </footer>
            </section>`;
        const getChosen = () => getTasksOlderThan(tasks, Number(modal.querySelector('input:checked').value));
        const cleanButton = modal.querySelector('[data-cleanup="clean"]');
        const syncButton = () => {
            const count = getChosen().length;
            cleanButton.disabled = !count;
            cleanButton.querySelector('span').textContent = t('Dọn {0} mục', count);
        };
        syncButton();
        cleanButton.focus();
        modal.addEventListener('change', syncButton);
        modal.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') modal.querySelector('[data-cleanup="later"]').click();
        });
        modal.addEventListener('click', async (event) => {
            const button = event.target.closest('button[data-cleanup]');
            if (!button) return;
            const action = button.dataset.cleanup;
            try {
                if (action === 'clean') {
                    cleanButton.disabled = true;
                    cleanButton.classList.add('is-loading');
                    await removeIdleTasks(getChosen());
                }
                modal.remove();
                if (suggested && action !== 'clean') await GM_setValue(CLEANUP_SNOOZE_KEY, Date.now());
                if (action === 'pick' && !isManagerVisible()) await showManagerUI();
                if (action === 'pick') getUiRoot(false).querySelector('.nd-manager-tab[data-tab="queue"]').click();
            } catch (error) {
                console.error(t('[ND] Lỗi thao tác download manager:'), error);
                cleanButton.classList.remove('is-loading');
                flashButton(button, 'Lỗi', false);
                button.disabled = false;
            }
        });
    }

    async function suggestCleanup() {
        try {
            await TaskManager.housekeep();
            const snoozedAt = Number(await GM_getValue(CLEANUP_SNOOZE_KEY)) || 0;
            if (Date.now() - snoozedAt < CLEANUP_SNOOZE_MS) return;
            if (needsCleanup(await TaskManager.getIdleTasks())) await showCleanupDialog({ suggested: true });
        } catch (error) {
            console.warn(t('[ND] Không thể dọn dữ liệu tải cũ:'), error);
        }
    }

    async function showManagerUI() {
        const uiRoot = getUiRoot(true) || document.body;
        const existingUI = uiRoot.querySelector(`#${OVERLAY_ID}`);
        if (existingUI) {
            existingUI.style.display = existingUI.style.display === 'none' ? 'flex' : 'none';
            syncSettingsUI(existingUI);
            existingUI.dispatchEvent(new CustomEvent('nd-manager-show'));
            notifyMainUiStateChanged();
            return;
        }

        ensureStyle(uiRoot);

        const { icon } = window.NDUITheme;
        const renderBar = (location, extra) => `
            <div class="nd-manager-bar" data-bar="${location}" hidden>
                <label class="nd-check" title="Chọn tất cả"><input type="checkbox" data-select-all aria-label="Chọn tất cả"><span data-bar-count></span></label>
                <div class="nd-manager-actions">
                    <button type="button" class="danger" data-action="delete-selected" title="Xóa mục đã chọn" hidden>${icon('trash')}<span data-selected-count></span></button>
                    ${extra}
                </div>
            </div>`;
        const overlay = document.createElement('div');
        overlay.id = OVERLAY_ID;
        overlay.innerHTML = `
            <section id="nd-manager-window" class="nd-window is-large" role="dialog" aria-modal="true" aria-label="Trình Quản lý Tải xuống">
                <header class="nd-window-head">
                    <h2 class="nd-window-title">Trình Quản lý Tải xuống</h2>
                    <button type="button" id="nd-manager-close" class="nd-close" aria-label="Đóng">&times;</button>
                </header>
                <div id="nd-manager-tabs">
                    <button type="button" class="nd-manager-tab active" data-tab="queue">${icon('queue')}<span>Hàng đợi</span></button>
                    <button type="button" class="nd-manager-tab" data-tab="history">${icon('history')}<span>Lịch sử</span></button>
                    <button type="button" class="nd-manager-tab" data-tab="settings">${icon('sliders')}<span>Cài đặt</span></button>
                </div>
                <div id="nd-manager-content" class="nd-window-body">
                    <div class="nd-manager-page active" id="nd-manager-page-queue">
                        ${renderBar('queue', `<button type="button" data-action="quick-clean" title="Dọn nhanh">${BROOM_ICON}<span>Dọn nhanh</span></button>`)}
                        <div id="nd-queue-list" class="nd-list">Chưa có gì trong hàng đợi.</div>
                    </div>
                    <div class="nd-manager-page" id="nd-manager-page-history">
                        ${renderBar('history', `<button type="button" class="danger nd-icon-btn" data-action="clear-history" title="Xóa lịch sử" aria-label="Xóa lịch sử">${icon('trash')}</button>`)}
                        <div id="nd-history-list" class="nd-list">Chưa có lịch sử.</div>
                    </div>
                    <div class="nd-manager-page" id="nd-manager-page-settings">
                        <div class="nd-list">
                            <div class="nd-manager-setting-row">
                                <div>
                                    <div class="nd-manager-setting-title">Nút nổi Novel Downloader</div>
                                    <div class="nd-muted">Hiện nút kéo thả trên web để mở nhanh UI tải hoặc Quản lý tải xuống.</div>
                                </div>
                                <label class="nd-check">
                                    <input type="checkbox" id="nd-manager-launcher-toggle">
                                    Hiện
                                </label>
                            </div>
                            <div class="nd-manager-setting-row">
                                <div>
                                    <div class="nd-manager-setting-title">Tài liệu trong script</div>
                                    <div class="nd-muted">Mở hướng dẫn sử dụng hoặc changelog của phiên bản hiện tại.</div>
                                </div>
                                <div class="nd-manager-doc-actions">
                                    <button type="button" data-action="open-guide" title="Mở Hướng dẫn">${icon('book')}<span>Hướng dẫn</span></button>
                                    <button type="button" data-action="open-changelog" title="Mở Changelog">${icon('history')}<span>Changelog</span></button>
                                </div>
                            </div>
                            <div class="nd-manager-setting-row">
                                <div>
                                    <div class="nd-manager-setting-title">Danh sách web hỗ trợ</div>
                                    <div class="nd-muted">Tải danh sách rule từ repo và tìm nhanh theo domain hoặc tên rule.</div>
                                </div>
                                <div class="nd-manager-doc-actions">
                                    <button type="button" data-action="open-supported-sites" title="Mở danh sách">${icon('globe')}<span>Mở</span></button>
                                </div>
                            </div>
                            <div class="nd-manager-setting-row">
                                <div>
                                    <div class="nd-manager-setting-title">Debug Bridge</div>
                                    <div class="nd-muted">Kết nối dashboard local để chạy selector, rule và code debug trong môi trường userscript thật.</div>
                                </div>
                                <div class="nd-manager-doc-actions">
                                    <button type="button" data-action="open-debug-bridge" title="Mở Debug Bridge">${icon('terminal')}<span>Mở</span></button>
                                </div>
                            </div>
                            <div class="nd-manager-setting-row">
                                <div>
                                    <div class="nd-manager-setting-title">Rule Editor</div>
                                    <div class="nd-muted">Quản lý rule tùy chỉnh theo từng mục riêng, có tìm kiếm, template, kiểm tra cấu trúc và autosave draft.</div>
                                </div>
                                <div class="nd-manager-doc-actions">
                                    <button type="button" data-action="open-rule-editor" title="Mở Rule Editor">${icon('code')}<span>Mở</span></button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        `;
        getMainUiApi()?.localizeTemplate?.(overlay);
        uiRoot.appendChild(overlay);

        const findTask = async (id) => {
            const state = await TaskManager.getState();
            return state.queue.concat(state.history).find(task => task.id === id) || null;
        };

        const selected = { queue: new Set(), history: new Set() };
        const shown = { queue: [], history: [] };
        let lockedIds = new Set();
        const getSelectable = location => shown[location].filter(task => !lockedIds.has(task.id));
        const syncBar = (location) => {
            const bar = overlay.querySelector(`[data-bar="${location}"]`);
            const selectable = getSelectable(location);
            const selectableIds = new Set(selectable.map(task => task.id));
            selected[location].forEach((id) => { if (!selectableIds.has(id)) selected[location].delete(id); });
            const count = selected[location].size;
            bar.hidden = !shown[location].length;
            const all = bar.querySelector('[data-select-all]');
            all.disabled = !selectable.length;
            all.checked = count > 0 && count === selectable.length;
            all.indeterminate = count > 0 && count < selectable.length;
            bar.querySelector('[data-bar-count]').textContent = formatCountAndSize(shown[location]);
            bar.querySelector('[data-action="delete-selected"]').hidden = !count;
            bar.querySelector('[data-selected-count]').textContent = t('Xóa {0} mục', count);
            bar.querySelectorAll('[data-action="quick-clean"],[data-action="clear-history"]').forEach((button) => { button.hidden = count > 0; });
            overlay.querySelectorAll(`#nd-${location}-list [data-select-id]`).forEach((input) => {
                input.checked = selected[location].has(input.dataset.selectId);
            });
        };

        const renderActions = (task, location, runtime) => {
            const errors = errorCount(task);
            const button = (action, iconName, label, { text = '', className = '' } = {}) => {
                const name = escapeHtml(t(label));
                return `<button type="button" class="${text ? '' : 'nd-icon-btn'} ${className}" data-action="${action}" data-task-id="${escapeHtml(task.id)}" title="${name}" aria-label="${name}">${icon(iconName)}${escapeHtml(text)}</button>`;
            };
            const buttons = [];
            if (location === 'queue' && !TaskManager.hasRuntimeAction(task.id, 'cancel') && !runtime && task.meta && task.meta.resumeAvailable) {
                buttons.push(button('resume-task', 'play', 'Tiếp tục', { text: t('Tiếp tục'), className: 'primary' }));
            }
            if (TaskManager.hasRuntimeAction(task.id, 'retry')) buttons.push(button('retry-task', 'refresh', 'Retry'));
            buttons.push(button('copy-summary', 'copy', 'Copy summary'));
            if (errors) buttons.push(button('copy-errors', 'alert', 'Copy lỗi', { text: String(errors) }));
            if (location === 'queue' && TaskManager.hasRuntimeAction(task.id, 'cancel')) {
                buttons.push(button('cancel-task', 'x', 'Hủy', { className: 'danger' }));
            } else if (location === 'queue') {
                buttons.push(button('delete-task', 'trash', 'Xóa', { className: 'danger' }));
            }
            return `<div class="nd-manager-actions">${buttons.join('')}</div>`;
        };

        const renderTask = (task, location, runtime = null) => {
            const progress = normalizeProgress(task.progress);
            const lastError = Array.isArray(task.errors) && task.errors[task.errors.length - 1];
            const size = getResumeSize(task);
            const statusText = !runtime && task.status === 'downloading'
                ? 'Chờ tiếp tục'
                : formatStatus(task.status);
            const statusTone = {
                downloading: runtime ? 'info' : 'warning',
                completed: 'success',
                completed_with_errors: 'warning',
                forced_saved: 'warning',
                failed: 'error'
            }[task.status] || '';
            const progressText = `${progress.completed} / ${progress.total}${progress.failed ? `, ${t('lỗi')} ${progress.failed}` : ''}`;
            const timeText = location === 'history'
                ? `${t('Kết thúc:')} ${formatDateTime(task.finishedAt)}`
                : `${t('Cập nhật:')} ${formatDateTime(task.updatedAt)}`;
            return `
                <div class="nd-manager-item" data-task-id="${escapeHtml(task.id)}">
                    <div class="nd-manager-item-head">
                        <label class="nd-check nd-manager-title"><input type="checkbox" data-select-id="${escapeHtml(task.id)}"${runtime ? ` disabled title="${escapeHtml(t('Đang tải, không xóa được'))}"` : ''}><span>${escapeHtml(task.bookTitle)}</span></label>
                        <span class="nd-tag" data-tone="${statusTone}">${escapeHtml(t(statusText))}</span>
                    </div>
                    <div class="nd-manager-progress">
                        <progress value="${progress.completed}" max="${progress.total || 1}"></progress>
                        <span>${escapeHtml(progressText)}</span>
                    </div>
                    <div class="nd-muted">${t('Trang:')} ${escapeHtml(task.domain)}${task.format ? ` · ${escapeHtml(task.format.toUpperCase())}` : ''}${size ? ` · ${formatSize(size)}` : ''} · ${escapeHtml(timeText)}</div>
                    ${lastError ? `<div class="nd-manager-errors">${t('Lỗi gần nhất:')} ${escapeHtml(lastError.message || lastError.url)}</div>` : ''}
                    ${renderActions(task, location, runtime)}
                </div>
            `;
        };

        const runtimeListenerTaskIds = new Set();
        let renderSequence = 0;
        const setList = (location, tasks, html) => {
            const list = overlay.querySelector(`#nd-${location}-list`);
            // Rebuilding identical cards costs time and drops the keyboard focus.
            if (list.ndHtml !== html) list.innerHTML = list.ndHtml = html;
            shown[location] = tasks;
            syncBar(location);
        };
        // Downloads report several changes per chapter. Draw at most once per interval and not while hidden.
        let renderTimer = null;
        let renderPending = false;
        const scheduleRender = () => {
            renderPending = true;
            if (renderTimer || !isManagerVisible()) return;
            renderTimer = setTimeout(() => {
                renderTimer = null;
                if (!isManagerVisible()) return;
                renderPending = false;
                TaskManager.getState().then(renderUI)
                    .catch(error => console.error(t('[ND] Không thể render Download Manager:'), error));
            }, RENDER_INTERVAL_MS);
        };
        const renderUI = async (state) => {
            const sequence = ++renderSequence;
            if (!state.queue || state.queue.length === 0) {
                lockedIds = new Set();
                setList('queue', [], escapeHtml(t('Chưa có gì trong hàng đợi.')));
            } else {
                state.queue.forEach((task) => {
                    if (!task || !task.id || runtimeListenerTaskIds.has(task.id)) return;
                    runtimeListenerTaskIds.add(task.id);
                    GM_addValueChangeListener(getRuntimeKey(task.id), () => {
                        scheduleRender();
                    });
                });
                const runtimeEntries = await Promise.all(state.queue.map(async task => [task.id, await TaskManager.getRuntimeState(task.id)]));
                if (sequence !== renderSequence) return;
                const runtimeByTaskId = new Map(runtimeEntries);
                const orderedQueue = state.queue.slice().sort((a, b) => {
                    const rank = (task) => {
                        const runtime = runtimeByTaskId.get(task.id);
                        if (runtime && runtime.status === 'downloading') return 0;
                        if (runtime && runtime.status === 'queued') return 1;
                        if (task.status === 'queued') return 2;
                        return 3;
                    };
                    const rankDiff = rank(a) - rank(b);
                    if (rankDiff) return rankDiff;
                    if (a.status === 'queued' && b.status === 'queued') {
                        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
                    }
                    return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
                });
                lockedIds = new Set(runtimeEntries.filter(([, runtime]) => runtime).map(([id]) => id));
                setList('queue', orderedQueue, orderedQueue.map(task => renderTask(task, 'queue', runtimeByTaskId.get(task.id))).join(''));
            }

            if (!state.history || state.history.length === 0) {
                setList('history', [], escapeHtml(t('Chưa có lịch sử.')));
            } else {
                setList('history', state.history, state.history.map(task => renderTask(task, 'history')).join(''));
            }
            syncSettingsUI(overlay);
        };

        overlay.addEventListener('change', (event) => {
            const input = event.target;
            const page = input.closest('.nd-manager-page');
            if (!page || !input.matches('[data-select-id],[data-select-all]')) return;
            const location = page.id === 'nd-manager-page-history' ? 'history' : 'queue';
            const ids = input.dataset.selectId ? [input.dataset.selectId] : getSelectable(location).map(task => task.id);
            ids.forEach(id => selected[location][input.checked ? 'add' : 'delete'](id));
            syncBar(location);
        });
        overlay.addEventListener('nd-manager-show', () => {
            if (renderPending) scheduleRender();
        });

        overlay.addEventListener('click', async (event) => {
            const button = event.target.closest('button[data-action]');
            if (!button) return;
            const action = button.dataset.action;
            const taskId = button.dataset.taskId;
            const task = taskId ? await findTask(taskId) : null;
            try {
                if (action === 'quick-clean') {
                    await showCleanupDialog();
                    return;
                }
                if (action === 'delete-selected') {
                    const location = button.closest('[data-bar]').dataset.bar;
                    const tasks = getSelectable(location).filter(item => selected[location].has(item.id));
                    if (location === 'history') {
                        await TaskManager.removeTasks(tasks.map(item => item.id));
                        return;
                    }
                    if (!window.confirm(t('Xóa {0}? Phần đã tải dở sẽ mất.', formatCountAndSize(tasks)))) return;
                    await removeIdleTasks(tasks);
                    return;
                }
                if (action === 'clear-history') {
                    await TaskManager.clearHistory();
                    return;
                }
                if (action === 'open-guide' || action === 'open-changelog' || action === 'open-supported-sites' || action === 'open-debug-bridge' || action === 'open-rule-editor') {
                    const api = getMainUiApi();
                    const method = {
                        'open-guide': 'openGuide',
                        'open-changelog': 'openChangelog',
                        'open-supported-sites': 'openSupportedSites',
                        'open-debug-bridge': 'openDebugBridge',
                        'open-rule-editor': 'openRuleEditor'
                    }[action];
                    if (api && typeof api[method] === 'function') {
                        api[method]();
                    } else {
                        flashButton(button, 'Chưa sẵn sàng', false);
                    }
                    return;
                }
                if (!task) return;
                if (action === 'copy-summary') {
                    await copyText(buildTaskSummary(task));
                    flashButton(button, 'Đã copy');
                } else if (action === 'copy-errors') {
                    await copyText(buildTaskErrorText(task));
                    flashButton(button, 'Đã copy');
                } else if (action === 'cancel-task') {
                    const handled = await TaskManager.runRuntimeAction(task.id, 'cancel', task);
                    if (!handled) await TaskManager.finishTask(task.id, 'cancelled');
                } else if (action === 'delete-task') {
                    if (!window.confirm(t('Xóa task này khỏi Đang tải & Đang chờ?'))) return;
                    await TaskManager.removeTask(task.id);
                } else if (action === 'retry-task') {
                    const handled = await TaskManager.runRuntimeAction(task.id, 'retry', task);
                    if (!handled) flashButton(button, 'Không khả dụng', false);
                } else if (action === 'resume-task') {
                    const resumeTask = await TaskManager.requestResume(task.id);
                    if (!resumeTask) {
                        flashButton(button, 'Không có data', false);
                        return;
                    }
                    window.open(resumeTask.sourceUrl || task.sourceUrl, '_blank', 'noopener');
                    flashButton(button, 'Đã mở tab');
                }
            } catch (error) {
                console.error(t('[ND] Lỗi thao tác download manager:'), error);
                flashButton(button, 'Lỗi', false);
            }
        });

        overlay.querySelector('#nd-manager-close').addEventListener('click', () => {
            overlay.style.display = 'none';
            notifyMainUiStateChanged();
        });

        overlay.querySelectorAll('.nd-manager-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                overlay.querySelector('.nd-manager-tab.active').classList.remove('active');
                overlay.querySelector('.nd-manager-page.active').classList.remove('active');
                tab.classList.add('active');
                overlay.querySelector(`#nd-manager-page-${tab.dataset.tab}`).classList.add('active');
                if (tab.dataset.tab === 'settings') syncSettingsUI(overlay);
            });
        });

        overlay.querySelector('#nd-manager-launcher-toggle').addEventListener('change', (event) => {
            const api = getMainUiApi();
            if (api && typeof api.setLauncherEnabled === 'function') {
                api.setLauncherEnabled(event.target.checked);
            }
            syncSettingsUI(overlay);
        });

        overlay.addEventListener('nd-language-change', () => {
            scheduleRender();
        });
        const initialState = await TaskManager.getState();
        await renderUI(initialState);
        notifyMainUiStateChanged();

        TaskManager.onStateChange(scheduleRender);
        TaskManager.housekeep();
    }

    const api = {
        __installed: true,
        TaskManager,
        showManagerUI,
        suggestCleanup,
        isManagerVisible
    };

    window.NDDownloadManager = api;
})(window, document);
