// ==UserScript==
// @name        download
// @version     1.3.9
// @include     *
// ==/UserScript==
// TODO: 支持fetch,xhr
/* global GM_xmlhttpRequest */
(function (window) {
  const storageInit = {
    default: {
      debug: false,
      mode: 'gm_xhr', // one of gm_xhr,fetch,xhr
      retry: 5,
      css: [
        // Biến --nd-ui-* lấy từ nd-ui-theme.js, giá trị sau dấu phẩy dùng khi thư viện chạy riêng.
        '#gmDownloadDialog{position:fixed;right:16px;bottom:16px;z-index:var(--nd-ui-z-dock,999999);display:none;width:min(360px,max(280px,calc(50vw - 342px)),calc(100vw - 32px));border-radius:var(--nd-ui-radius-lg,12px);background:var(--nd-ui-bg,#fff);color:var(--nd-ui-text,#20253a);box-shadow:var(--nd-ui-shadow,0 18px 48px rgba(32,37,58,.26));overflow:hidden;pointer-events:auto;font:13px/1.5 var(--nd-ui-font,Arial,sans-serif);}',

        '#gmDownloadDialog>.nav-bar{display:grid;grid-template-columns:32px minmax(0,1fr) auto 32px;align-items:center;gap:8px;padding:8px;border-bottom:1px solid var(--nd-ui-line,#dcdfea);}',
        '#gmDownloadDialog>.nav-bar>button{width:32px;height:32px;min-height:0;margin:0;padding:0;border:1px solid transparent;border-radius:var(--nd-ui-radius,6px);background:transparent;color:var(--nd-ui-accent,#4b5a94);font-size:14px;line-height:1;cursor:pointer;}',
        '#gmDownloadDialog>.nav-bar>button:hover{background:var(--nd-ui-accent-soft,#e9ecf6);}',
        '#gmDownloadDialog>.nav-bar>[name="pause"][value="pause"]::before{width:10px;height:12px;border:solid currentColor;border-width:0 3px;content:"";}',
        '#gmDownloadDialog>.nav-bar>[name="pause"][value="resume"]::before{border:solid transparent;border-width:6px 0 6px 10px;border-left-color:currentColor;content:"";}',
        '#gmDownloadDialog>.nav-bar>[name="hide"]{color:var(--nd-ui-muted,#5c647f);font-size:20px;}',
        '#gmDownloadDialog>.nav-bar>[name="hide"]::before{content:"×";}',
        '#gmDownloadDialog>.nav-bar>[name="total-progress"]{width:100%;cursor:pointer;}',
        '#gmDownloadDialog>.nav-bar>[name="total-text"]{font-weight:700;font-variant-numeric:tabular-nums;}',

        '#gmDownloadDialog>.task{max-height:34vh;overflow:hidden auto;}',
        '#gmDownloadDialog>.task>div{display:flex;align-items:center;gap:8px;padding:6px 14px;border-bottom:1px solid var(--nd-ui-line,#dcdfea);white-space:nowrap;}',
        '#gmDownloadDialog>.task>div:last-child{border-bottom:0;}',
        '#gmDownloadDialog>.task>div>span:first-child{min-width:22px;color:var(--nd-ui-muted,#5c647f);font-variant-numeric:tabular-nums;}',

        '#gmDownloadDialog>.task>div>a[name="title"]{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;color:inherit;text-decoration:none;}',
        '#gmDownloadDialog>.task>div>a[name="title"]:hover{text-decoration:underline;}',
        '#gmDownloadDialog>.task>div>a[name="title"]:empty::before{content:attr(href)}',

        '#gmDownloadDialog>.task>div>progress{flex:none;width:56px;}',
        '#gmDownloadDialog>.task>div[status="downloading"]>progress{display:block!important;}',

        '#gmDownloadDialog>.task>div>[name="status"]{flex:none;font-size:12px;font-weight:600;color:var(--nd-ui-danger,#b3323a);}',
        '#gmDownloadDialog>.task>div[status="downloading"]>[name="status"]{color:var(--nd-ui-accent,#4b5a94);}',
        '#gmDownloadDialog>.task>div[status="load"]>[name="status"]{color:var(--nd-ui-ok,#1f7047);}',
        // i18n-ignore-start: fallback labels, translateStatus() sets the variables.
        '#gmDownloadDialog>.task>div[status="downloading"]>[name="status"]::before{content:var(--nd-downloading, "Đang tải");}',
        '#gmDownloadDialog>.task>div[status="error"]>[name="status"]::before{content:var(--nd-error, "Lỗi");}',
        '#gmDownloadDialog>.task>div[status="timeout"]>[name="status"]::before{content:var(--nd-timeout, "Quá giờ");}',
        '#gmDownloadDialog>.task>div[status="abort"]>[name="status"]::before{content:var(--nd-abort, "Bị hủy");}',
        '#gmDownloadDialog>.task>div[status="load"]>[name="status"]::before{content:var(--nd-load, "Hoàn thành");}',

        '#gmDownloadDialog>.task>div[status="waiting"]>[name="status"]{color:var(--nd-ui-muted,#5c647f);}',
        '#gmDownloadDialog>.task>div>[name="status"][label]::before{content:attr(label)!important;font-variant-numeric:tabular-nums;}',

        '#gmDownloadDialog>.task>div[status="downloading"]>[name="abort"]{flex:none;font-size:12px;font-weight:600;color:var(--nd-ui-danger,#b3323a);cursor:pointer;}',
        '#gmDownloadDialog>.task>div[status="downloading"]>[name="abort"]:hover{text-decoration:underline;}',
        '#gmDownloadDialog>.task>div[status="downloading"]>[name="abort"]::before{content:var(--nd-cancel, "Hủy");}',
        // i18n-ignore-end
        '@media(max-width:640px){#gmDownloadDialog{bottom:200px;}}'
      ].join(''),
      loadLabel: '', // Thay chữ "Hoàn thành" khi tải xong request mà việc chưa xong
      progress: '{order}{title}{progress}{status}{abort}',
      thread: 5,
      onComplete (list) { }, // 当list任务全部完成时(不管是否有下载错误)
      onfailed (res, request) { }, // 当某次请求失败(error/timeout)超过重复次数(之后不再尝试请求)
      onfailedEvery (res, request, type) { }, // 当某次请求失败(error/timeout)
      async checkLoad (res) {}, // 返回布尔，当false时，执行onerror并再次请求

      method: 'GET',
      user: null,
      password: null,
      overrideMimeType: null,
      headers: {
        // 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'
      },
      responseType: 'text',
      timeout: null,
      anonymous: false,
      onabort (res, request) { },
      onerror (res, request) { },
      onload (res, request) { },
      onprogress (res, request) { },
      onreadystatechange (res, request) { },
      ontimeout (res, request) { }
    },
    list: [
      // request 请求信息
      // status 状态 undefined,downloading,error,timeout,abort,load
      // retry 重复请求次数
      // abort 终止请求
      // response
    ],
    pause: false,
    downloading: false,
    element: {},
    cache: []
  };

  let storage = Object.assign({}, JSON.parse(JSON.stringify(storageInit)));

  const UI_HOST_ID = 'novel-downloader-shadow-host';
  const SHADOW_BASE_CSS = [
    ':host{all:initial;display:block;position:fixed;inset:0;z-index:2147483647;pointer-events:none;}',
    '*,*:before,*:after{box-sizing:border-box;}'
  ].join('');
  // The settings here include custom rule code, so the page must not reach them:
  // keep the root closed and never adopt a host element that the page created.
  let uiHost = null;
  let uiRoot = null;
  const getUiRoot = (create = false) => {
    if (!uiHost && create) {
      uiHost = document.createElement('div');
      uiHost.id = UI_HOST_ID;
      uiRoot = uiHost.attachShadow({ mode: 'closed' });
    }
    if (!uiHost) return null;
    if (!uiHost.isConnected) {
      if (!create) return null;
      (document.body || document.documentElement).appendChild(uiHost);
    }
    return uiRoot;
  };
  const getMountedDialog = () => {
    const root = storage.element.root || getUiRoot(false);
    return root ? root.querySelector('#gmDownloadDialog') : document.getElementById('gmDownloadDialog');
  };
  window.__novelDownloaderGetUIRoot = getUiRoot;

  const setTotalProgress = (attr, value) => {
    const progress = storage.element.dialog.querySelector('[name="total-progress"]');
    progress.setAttribute(attr, value);
    storage.element.dialog.querySelector('[name="total-text"]').textContent = `${progress.getAttribute('value')} / ${progress.getAttribute('max')}`;
  };

  const updateProgress = (task, res = {}) => {
    let elem;
    let max = res.lengthComputable ? res.total : 1;
    let value = res.statusText === 'OK' ? max : res.lengthComputable ? res.loaded : 0;
    if (max !== 1 && value !== 0) {
      value = Math.floor(value / max * 100);
      max = 100;
    }
    if (storage.element.dialog.querySelector(`.task>[index="${task.request.index}"]`)) {
      elem = storage.element.dialog.querySelector(`.task>[index="${task.request.index}"]`);
      if (res.lengthComputable) {
        elem.querySelector('progress').setAttribute('value', value);
        elem.querySelector('progress').setAttribute('max', max);
      }
      if (task.request.title) {
        elem.querySelector('[name="title"]').textContent = task.request.title;
      } else if (res.statusText === 'OK' && !elem.querySelector('[name="title"]').textContent) {
        let dom;
        if (typeof res.response === 'string') {
          dom = new window.DOMParser().parseFromString(res.response, 'text/html');
        } else if (res.response instanceof window.Document) {
          dom = res.response;
        }
        if (dom instanceof window.Document) elem.querySelector('[name="title"]').textContent = dom.title;
      }
    } else {
      elem = document.createElement('div');
      elem.setAttribute('index', task.request.index);
      elem.innerHTML = storage.config.progress.replace(/\{(.*?)\}/g, (all, $1) => {
        if ($1 === 'order') {
          return `<span>${task.request.index + 1}</span>`;
        } else if ($1 === 'title') {
          return '<a name="title" target="_blank"></a>';
        } else if ($1 === 'progress') {
          return `<progress value="${value}" max="${max}" style="display:none;"></progress>`;
        } else if ($1 === 'status') {
          return '<span name="status"></span>';
        } else if ($1 === 'abort' && !task.manual) {
          return '<a name="abort"></a>';
        } else {
          return '';
        }
      });
      const link = elem.querySelector('[name="title"]');
      if (link) {
        link.setAttribute('href', task.request.url);
        link.textContent = task.request.title || '';
      }
      storage.element.dialog.querySelector('.task').appendChild(elem);
    }
    const statusElement = elem.querySelector('[name="status"]');
    if (task.label) statusElement?.setAttribute('label', task.label);
    else statusElement?.removeAttribute('label');
    const statusChanged = elem.getAttribute('status') !== task.status;
    elem.setAttribute('status', task.status);
    if (!task.manual || statusChanged) elem.scrollIntoView({ behavior: 'smooth', block: 'end', inline: 'nearest' });
    setTotalProgress('value', storage.list.filter(i => i.status && !['downloading', 'waiting'].includes(i.status)).length);
  };

  const main = xhr;
  main.sync = xhrSync;
  main.init = (option) => {
    main.stop();
    for (const elem of Object.values(storage.element)) if (elem.parentNode) elem.parentNode.removeChild(elem);
    storage = Object.assign({}, JSON.parse(JSON.stringify(storageInit)));
    storage.config = Object.assign(storage.default, option);
    storage.element.root = getUiRoot(true) || document.body;
    window.NDUITheme?.ensure(storage.element.root);
    for (const listener of ['onComplete', 'onfailed', 'onfailedEvery', 'checkLoad',
      'onabort', 'onerror', 'onload', 'onprogress', 'onreadystatechange', 'ontimeout']) {
      if (typeof storage.config[listener] !== 'function') storage.config[listener] = function () {};
    }

    const style = document.createElement('style');
    style.id = 'gmDownloadStyle';
    style.textContent = `${window.NDUITheme ? '' : SHADOW_BASE_CSS}\n${storage.config.css}`;
    storage.element.root.querySelector('#gmDownloadStyle')?.remove();
    storage.element.root.appendChild(style);
    storage.element.style = style;

    const oldDialog = getMountedDialog();
    if (oldDialog) oldDialog.parentElement.removeChild(oldDialog);
    const dialog = document.createElement('div');
    dialog.id = 'gmDownloadDialog';
    dialog.innerHTML = [
      '<div class="nav-bar">',
      '  <button name="pause" value="pause"></button>',
      '  <progress name="total-progress" value="0" max="1" title="Nhấp để xóa mục đã hoàn thành"></progress>',
      '  <span name="total-text"></span>',
      '  <button name="hide"></button>',
      '</div>',
      '<div class="task"></div>',
      '<div class="bottom-bar"></div>'
    ].join('');
    const ui = window.NDNovelDownloaderUI;
    if (ui?.ndText) {
      ui.localizeTemplate?.(dialog);
      const translateStatus = () => {
        const statuses = { downloading: 'Đang tải', error: 'Lỗi', timeout: 'Quá giờ', abort: 'Bị hủy', load: storage.config.loadLabel || 'Hoàn thành', cancel: 'Hủy' };
        for (const [key, text] of Object.entries(statuses)) {
          dialog.style.setProperty('--nd-' + key, JSON.stringify(ui.ndText(text)));
        }
      };
      dialog.addEventListener('nd-language-change', translateStatus);
      translateStatus();
    }
    dialog.addEventListener('click', (e) => {
      // TODO
      const name = e.target.getAttribute('name');
      if (name === 'pause') {
        let value = e.target.getAttribute('value');
        if (value === 'pause') {
          main.pause();
          value = 'resume';
        } else {
          main.resume();
          value = 'pause';
        }
        e.target.setAttribute('value', value);
      } else if (name === 'hide') {
        main.hideDialog();
      } else if (name === 'total-progress') {
        for (const i of storage.element.dialog.querySelectorAll('.task>[status="load"]')) {
          i.style.display = 'none';
        }
      } else if (name === 'abort') {
        const index = e.target.parentNode.getAttribute('index') * 1;
        const task = storage.list.find(i => i.request.index === index);
        if (task && task.abort && typeof task.abort === 'function') task.abort();
      } else {
        // console.log(e.target, name);
      }
    });
    storage.element.dialog = dialog;
  };

  main.list = (urls, option, index = false, start = false) => {
    // urls: string[], option: object
    // urls: object[], option: undefined
    for (const url of urls) {
      const optionThis = Object.assign({}, option);
      let request = typeof url === 'string' ? { url: url } : Object.assign({}, url);
      if (!request.url) {
        console.error(window.NDNovelDownloaderUI?.ndText?.('[ND] Thiếu URL cần tải.') ?? '[ND] Thiếu URL cần tải.');
        continue;
      }
      request = Object.assign(optionThis, request);
      request.raw = url;
      request.index = storage.list.length;
      if (typeof index === 'number') {
        storage.list.splice(index, 0, { request });
        index++;
      } else {
        storage.list.push({ request });
      }
    }
    setTotalProgress('max', storage.list.length);
    if (start && !storage.downloading) main.start();
  };
  main.add = (url, option, index, start) => main.list([url], option, index, start);
  main.start = () => {
    const startTask = (task) => {
      task.status = 'downloading';
      updateProgress(task);

      const request = Object.assign({}, task.request);
      const safeAwaitHandler = async (fn, ...args) => {
        if (typeof fn !== 'function') return;
        return await fn(...args);
      };
      const tryCallFailed = (res, type) => {
        delete task.abort;
        if (!navigator.onLine) {
          main.pause();
          storage.element.dialog.querySelector('.nav-bar>[name="pause"]').value = 'resume';
        }
        task.retry = typeof task.retry === 'number' && !isNaN(task.retry) ? task.retry + 1 : 1;

        if (typeof task.request.onfailedEvery === 'function') {
          task.request.onfailedEvery(res, task.request, type);
        } else if (typeof storage.config.onfailedEvery === 'function') {
          storage.config.onfailedEvery(res, task.request, type);
        }
        if (task.retry >= storage.config.retry) {
          if (typeof task.request.onfailed === 'function') {
            task.request.onfailed(res, task.request);
          } else if (typeof storage.config.onfailed === 'function') {
            storage.config.onfailed(res, task.request);
          }
        }
      };
      request.onabort = (res) => {
        task.status = 'abort';
        try {
          // no await here: event callback origin doesn't await Promises
          safeAwaitHandler(typeof task.request.onabort === 'function' ? task.request.onabort : storage.config.onabort, res, task.request).catch(() => {});
        } catch (e) {}
        tryCallFailed(res, 'abort');
        updateProgress(task, res);
      };
      request.onerror = (res) => {
        task.status = 'error';
        try {
          safeAwaitHandler(typeof task.request.onerror === 'function' ? task.request.onerror : storage.config.onerror, res, task.request).catch(() => {});
        } catch (e) {}
        tryCallFailed(res, 'error');
        updateProgress(task, res);
      };
      request.onload = async (res) => {
        let success;
        if (typeof task.request.checkLoad === 'function') {
          success = await task.request.checkLoad(res);
        } else if (typeof storage.config.checkLoad === 'function') {
          success = await storage.config.checkLoad(res);
        }
        if (success === false) {
          request.onerror(res);
          return;
        }

        const resNew = Object.assign({}, res); // FIX Violentmonkey
        for (const i of ['response', 'responseText', 'responseXML']) { // FIX Tamermonkey
          try {
            resNew[i] = Object.getOwnPropertyDescriptor(res, i).value || Object.getOwnPropertyDescriptor(res, i).get();
          } catch (error) {
            console.log(error);
          }
        }
        res = resNew;
        if (!request.responseType || request.responseType === 'text') {
          res.response = res.responseText = res.responseText || res.response;
        } else if (request.responseType === 'document') {
          res.response = res.responseXML = res.responseXML || res.response;
        } else if (request.responseType === 'json') {
          try {
            res.response = res.json;
          } catch (error) {}
        }
        // Update UI early to show progress reached 100% even if onload handler is slow.
        updateProgress(task, res);

        try {
          await safeAwaitHandler(typeof task.request.onload === 'function' ? task.request.onload : storage.config.onload, res, task.request);
        } catch (error) {
          res.error = error;
          request.onerror(res);
          return;
        }

        task.status = 'load';
        task.response = res;
        delete task.abort;
        delete task.retry;
        updateProgress(task, res);
      };
      request.onprogress = (res) => {
        if (typeof task.request.onprogress === 'function') {
          task.request.onprogress(res, task.request);
        } else if (typeof storage.config.onprogress === 'function') {
          storage.config.onprogress(res, task.request);
        }
        updateProgress(task, res);
      };
      request.onreadystatechange = (res) => {
        if (typeof task.request.onreadystatechange === 'function') {
          task.request.onreadystatechange(res, task.request);
        } else if (typeof storage.config.onreadystatechange === 'function') {
          storage.config.onreadystatechange(res, task.request);
        }
        updateProgress(task, res);
      };
      request.ontimeout = (res) => {
        task.status = 'timeout';
        try {
          safeAwaitHandler(typeof task.request.ontimeout === 'function' ? task.request.ontimeout : storage.config.ontimeout, res, task.request).catch(() => {});
        } catch (e) {}
        tryCallFailed(res, 'timeout');
        updateProgress(task, res);
      };
      task.abort = xhr(request).abort;
    };
    const checkDownload = () => {
      if (storage.pause) {
        storage.downloading = false;
        return;
      }
      while (storage.list.filter(i => i.status === 'downloading').length < storage.config.thread && storage.list.findIndex(i => i.status === undefined) >= 0) {
        startTask(storage.list.find(i => i.status === undefined));
      }
      if (storage.list.findIndex(i => i.status === undefined) === -1) {
        while (storage.list.filter(i => i.status === 'downloading').length < storage.config.thread && storage.list.findIndex(i => (i.retry || 0) < storage.config.retry && !(['downloading', 'load'].includes(i.status))) >= 0) {
          startTask(storage.list.find(i => (i.retry || 0) < storage.config.retry && !(['downloading', 'load'].includes(i.status))));
        }
        if (storage.list.findIndex(i => i.status !== 'load' && (i.retry || 0) < storage.config.retry) === -1) {
          storage.config.onComplete(storage.list);
          storage.downloading = false;
        } else {
          setTimeout(checkDownload, 200);
        }
      } else {
        setTimeout(checkDownload, 200);
      }
    };
    storage.downloading = true;
    checkDownload();

    if (!getMountedDialog()) {
        (storage.element.root || getUiRoot(true) || document.body).appendChild(storage.element.dialog);
    }
  };
  main.stop = () => {
    storage.pause = true;
    for (let i = 0; i < storage.list.length; i++) {
      storage.list.retry = Infinity;
      if (storage.list.abort) storage.list.abort();
    }
    storage.list = [];
    storage.pause = false;
  };

  main.pause = () => {
    storage.pause = true;
    for (const i of storage.list.filter(i => 'abort' in i)) i.abort();
  };
  main.resume = () => {
    storage.pause = false;
    if (!storage.downloading) main.start();
  };
  main.retry = () => {
    for (const i of storage.list.filter(i => 'retry' in i)) storage.list[storage.list.indexOf(i)].retry = 0;
    if (!storage.downloading) main.start();
  };
  main.showDialog = () => {
    ensureDialogMounted();
  };
  main.hideDialog = () => {
    const dialog = getMountedDialog();
    if (dialog) dialog.style.display = 'none';
  };
  main.emptyDialog = () => {
    storage.element.dialog.querySelectorAll('.task').innerHTML = '';
  };
  main.console = () => console.log(storage);
  main.storage = {
    get: (name, value) => name in storage ? storage[name] : value,
    set: (name, value) => (storage[name] = value),
    config: {
      get: (name, value) => name in storage.config ? storage.config[name] : value,
      set: (name, value) => (storage.config[name] = value)
    },
    getSelf: () => storage
  };

  // Pause helper for external async workflows (deal/iframe/popup).
  // Note: cannot abort arbitrary async tasks; it only prevents starting next tasks and pauses delays.
  main.waitWhilePaused = async () => {
    // eslint-disable-next-line no-unmodified-loop-condition
    while (storage.pause) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  };

  const ensureDialogMounted = () => {
    try {
      if (!storage.element || !storage.element.dialog) return;
      if (!getMountedDialog()) {
        (storage.element.root || getUiRoot(true) || document.body).appendChild(storage.element.dialog);
      }
      storage.element.dialog.style.display = 'block';
    } catch (e) {}
  };

  // Manual/virtual tasks (for rule.deal/iframe/popup flows)
  // Lets the UI show per-chapter status even without XHR downloads.
  main.manual = {
    add (request = {}) {
      ensureDialogMounted();
      const req = Object.assign({ url: '', title: '' }, request);
      req.index = storage.list.length;
      const task = { request: req, status: 'downloading', manual: true };
      storage.list.push(task);
      try {
        setTotalProgress('max', storage.list.length);
      } catch (e) {}
      updateProgress(task, { lengthComputable: true, total: 100, loaded: 0, statusText: '' });
      return req.index;
    },
    set (index, patch = {}, res = null) {
      ensureDialogMounted();
      const task = storage.list.find(i => i && i.request && i.request.index === index);
      if (!task) return;
      task.request = Object.assign(task.request, patch);
      if (patch.status) task.status = patch.status;
      if (!res) {
        if (task.status === 'load') res = { lengthComputable: true, total: 100, loaded: 100, statusText: 'OK' };
        else if (task.status === 'downloading') res = { lengthComputable: true, total: 100, loaded: 0, statusText: '' };
        else res = { lengthComputable: true, total: 100, loaded: 0, statusText: 'ERROR' };
      }
      updateProgress(task, res);
    },
    // Cập nhật việc nhiều bước, không mở lại bảng khi người dùng đã ẩn. label thay cho chữ trạng thái.
    track (index, { status, label = '', loaded = 0, total = 0 }) {
      const task = storage.list.find(i => i.request.index === index);
      if (!task) return;
      Object.assign(task, { status, label });
      updateProgress(task, { lengthComputable: total > 0, total, loaded, statusText: '' });
    },
    done (index, patch = {}) {
      this.set(index, Object.assign({ status: 'load' }, patch), { lengthComputable: true, total: 100, loaded: 100, statusText: 'OK' });
    },
    fail (index, patch = {}) {
      this.set(index, Object.assign({ status: 'error' }, patch), { lengthComputable: true, total: 100, loaded: 0, statusText: 'ERROR' });
    }
  };

  function xhr (url, onload, data = null, opt = {}) {
    if (storage.config.debug) console.log({ url, data });
    if (typeof url === 'object') {
      opt = url;
      url = opt.url;
      data = opt.data;
    }
    opt.onload = onload || opt.onload;
    if (opt.cache) {
      const str = JSON.stringify({ url, data, opt });
      const find = storage.cache.find(i => i[0] === str);
      if (find) return find[1];
    }
    if ((storage.config.mode === 'gm_xhr' || !['gm_xhr', 'fetch', 'xhr'].includes(storage.config.mode)) && typeof GM_xmlhttpRequest === 'function') { // eslint-disable-line camelcase
      return GM_xmlhttpRequest({
        url: url,
        data: data,

        method: opt.method || (data ? 'POST' : storage.config.method || 'GET'),
        user: opt.user || storage.config.user,
        password: opt.password || storage.config.password,
        overrideMimeType: opt.overrideMimeType || storage.config.overrideMimeType || `text/html; charset=${document.characterSet}`,
        headers: opt.headers || storage.config.headers,
        responseType: ['text', 'json', 'blob', 'arraybuffer', 'document'].includes(opt.responseType) ? opt.responseType : storage.config.responseType,
        timeout: opt.timeout || storage.config.timeout,
        anonymous: opt.anonymous || storage.config.anonymous,
        onabort (res) {
          (opt.onabort || storage.config.onabort)(res);
        },
        onerror (res) {
          (opt.onerror || storage.config.onerror)(res);
        },
        onload (res) {
          if (opt.cache) {
            const str = JSON.stringify({ url, data, opt });
            storage.cache.push([str, res]);
          }
          (opt.onload || storage.config.onload)(res);
        },
        onprogress (res) {
          (opt.onprogress || storage.config.onprogress)(res);
        },
        onreadystatechange (res) {
          (opt.onreadystatechange || storage.config.onreadystatechange)(res);
        },
        ontimeout (res) {
          (opt.ontimeout || storage.config.ontimeout)(res);
        }
      });
    }
    if ((storage.config.mode === 'fetch' || !['gm_xhr', 'fetch', 'xhr'].includes(storage.config.mode)) && typeof window.fetch === 'function') { // TODO
      // https://developer.mozilla.org/zh-CN/docs/Web/API/WindowOrWorkerGlobalScope/fetch
      const controller = new window.AbortController();
      const signal = controller.signal;
      window.fetch(url, {
        body: data,

        method: opt.method || (data ? 'POST' : storage.config.method || 'GET'),
        // user: opt.user || storage.config.user,
        // password: opt.password || storage.config.password,
        // overrideMimeType: opt.overrideMimeType || storage.config.overrideMimeType || `text/html; charset=${document.characterSet}`,
        // headers: opt.headers || storage.config.headers,
        // responseType: ['text', 'json', 'blob', 'arraybuffer', 'document'].includes(opt.responseType) ? opt.responseType : storage.config.responseType,
        // timeout: opt.timeout || storage.config.timeout,
        // anonymous: opt.anonymous || storage.config.anonymous,

        signal
      }).then(function (res) {
        if (opt.cache) {
          const str = JSON.stringify({ url, data, opt });
          storage.cache.push([str, res]);
        }
        (opt.onload || storage.config.onload)(res);
      }).catch(function (res) {
        (opt.onerror || storage.config.onerror)(res);
      });
      return controller;
    }
    if ((storage.config.mode === 'xhr' || !['gm_xhr', 'fetch', 'xhr'].includes(storage.config.mode)) && typeof window.fetch === 'function') { // TODO
      // https://developer.mozilla.org/zh-CN/docs/Web/API/XMLHttpRequest
    }
  }
  function xhrSync (url, data = null, opt = {}) {
    return new Promise((resolve, reject) => {
      const optRaw = Object.assign({}, opt);
      opt.onload = (res) => {
        (optRaw.onload || storage.config.onload)(res);
        resolve(res);
      };
      for (const event of ['onload', 'onabort', 'onerror', 'ontimeout']) {
        opt[event] = (res) => {
          (optRaw[event] && typeof optRaw[event] === 'function' ? optRaw[event] : storage.config[event])(res);
          if (['onload'].includes(event)) {
            resolve(res);
          } else {
            reject(res);
          }
        };
      }
      xhr(url, opt.onload, data, opt);
    });
  }
  window.xhr = main;
  main.init();
})(typeof window !== 'undefined' ? window : document);
