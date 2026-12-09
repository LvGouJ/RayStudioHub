(function (root) {
  'use strict';
  const instances = new WeakMap();
  const THEME_KEY = 'ray-hub-theme';
  const PREFS_KEY = 'ray-hub-prefs-v1';
  const backupApi = root.RayStudioHub && root.RayStudioHub.backup ? root.RayStudioHub.backup : null;
  const SUITE_KEYS = backupApi ? backupApi.SUITE_KEYS : Object.freeze([
    THEME_KEY,
    PREFS_KEY,
    'focus-sanctuary-v1',
    'prosody-studio-deck-v1',
    'prosody-studio-saved-sentences-v1',
    'math-atelier-quiz-v1',
    'papercraft-drafts-v1',
    'papercraft-rules-v1'
  ]);

  function exportSuiteBackup(storage) {
    if (backupApi) return backupApi.exportSuiteBackup(storage);
    const entries = {};
    if (storage && typeof storage.getItem === 'function') {
      SUITE_KEYS.forEach(function (k) {
        try {
          const val = storage.getItem(k);
          if (typeof val === 'string') entries[k] = val;
        } catch (_) {}
      });
    }
    return JSON.stringify({ app: 'RayStudioHub', version: 4, exportedAt: new Date().toISOString(), entries: entries }, null, 2);
  }

  function importSuiteBackup(raw, storage) {
    if (backupApi) return backupApi.importSuiteBackup(raw, storage);
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!parsed || typeof parsed !== 'object' || parsed.app !== 'RayStudioHub' || !parsed.entries || typeof parsed.entries !== 'object' || Array.isArray(parsed.entries)) {
        return { ok: false, count: 0 };
      }
      let count = 0;
      SUITE_KEYS.forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(parsed.entries, k) && typeof parsed.entries[k] === 'string') {
          if (storage && typeof storage.setItem === 'function') storage.setItem(k, parsed.entries[k]);
          count += 1;
        }
      });
      return { ok: true, count: count };
    } catch (_) {
      return { ok: false, count: 0 };
    }
  }

  function mount(doc) {
    doc = doc || root.document;
    if (!doc || !doc.getElementById('studio-grid')) return null;
    if (instances.has(doc)) return instances.get(doc);

    const catalog = root.RayStudioHub.catalog;
    const emblems = root.RayStudioHub.emblems;
    const backup = root.RayStudioHub.backup;
    const grid = doc.getElementById('studio-grid');
    const search = doc.getElementById('studio-search');
    const filters = doc.getElementById('tag-filters');
    const drawer = doc.getElementById('shortcut-drawer');
    const themeBtn = doc.getElementById('toggle-theme');
    const summaryEl = doc.getElementById('local-summary');
    const envBadge = doc.getElementById('env-mode-badge');
    const refreshSummaryBtn = doc.getElementById('refresh-summary');
    const quickDock = doc.getElementById('quick-dock');
    const rootEl = doc.documentElement || doc.body;

    let tag = '';
    let animations = [];
    let listeners = [];
    let theme = 'light';
    let prefs = { favorites: [], recent: [] };
    let pendingInspection = null;
    let backupDialogMode = 'export';

    function listen(el, name, handler) {
      if (!el || typeof el.addEventListener !== 'function') return;
      el.addEventListener(name, handler);
      listeners.push(function () { el.removeEventListener(name, handler); });
    }
    function element(name, className, text) {
      const el = doc.createElement(name);
      if (className) el.className = className;
      if (text !== undefined) el.textContent = text;
      return el;
    }
    function getStorage() {
      try { return root.localStorage || null; } catch (_) { return null; }
    }
    function loadPrefs() {
      const store = getStorage();
      const empty = { favorites: [], recent: [] };
      if (!store) return empty;
      try {
        const raw = store.getItem(PREFS_KEY);
        if (!raw) return empty;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return empty;
        const favorites = Array.isArray(parsed.favorites) ? parsed.favorites.filter(function (id) { return typeof id === 'string'; }) : [];
        const recent = Array.isArray(parsed.recent) ? parsed.recent.filter(function (item) { return item && typeof item.id === 'string'; }).slice(0, 4) : [];
        return { favorites: favorites, recent: recent };
      } catch (_) {
        return empty;
      }
    }
    function savePrefs() {
      const store = getStorage();
      if (!store) return false;
      try {
        store.setItem(PREFS_KEY, JSON.stringify(prefs));
        return true;
      } catch (_) {
        return false;
      }
    }
    function toggleFavorite(studioId) {
      const idx = prefs.favorites.indexOf(studioId);
      if (idx >= 0) prefs.favorites.splice(idx, 1);
      else prefs.favorites.unshift(studioId);
      savePrefs();
      renderQuickDock();
      render();
    }
    function recordRecent(studioId) {
      prefs.recent = [{ id: studioId, at: new Date().toISOString() }].concat(
        prefs.recent.filter(function (item) { return item.id !== studioId; })
      ).slice(0, 4);
      savePrefs();
    }
    function renderEnvMode() {
      if (!envBadge) return;
      const loc = (doc.defaultView && doc.defaultView.location) || root.location || null;
      const proto = loc && typeof loc.protocol === 'string' ? loc.protocol : '';
      if (proto === 'file:') {
        envBadge.textContent = '文件模式 · 跨工坊汇总建议运行 serve-local.js';
      } else if (proto === 'http:' || proto === 'https:') {
        envBadge.textContent = '同源模式 · 跨工坊进度互通';
      } else {
        envBadge.textContent = '离线模式';
      }
    }
    function applyTheme(next) {
      theme = next === 'dark' ? 'dark' : 'light';
      if (rootEl && rootEl.dataset) rootEl.dataset.theme = theme;
      if (themeBtn) {
        themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
        themeBtn.replaceChildren(theme === 'dark' ? '日间画廊 ' : '夜间画廊 ', element('kbd', '', 'T'));
      }
    }
    function toggleTheme() {
      applyTheme(theme === 'dark' ? 'light' : 'dark');
      const store = getStorage();
      if (store) { try { store.setItem(THEME_KEY, theme); } catch (_) {} }
    }
    function renderLocalSummary() {
      if (!summaryEl) return;
      const store = getStorage();
      if (!store) { summaryEl.textContent = '本地离线 · 独立运行'; return; }
      const progress = backup ? backup.readStudioProgress(store) : null;
      const parts = [];
      if (progress) {
        if (progress.todayFocusMinutes !== null) parts.push('今日专注 ' + progress.todayFocusMinutes + ' 分钟');
        if (progress.dueCards !== null) parts.push('待复习 ' + progress.dueCards + ' 张卡片');
        if (progress.quizTotal !== null) parts.push('刷题答对 ' + progress.quizCorrect + '/' + progress.quizTotal);
        if (progress.hasPaperDraft) parts.push('已存精修草稿');
      }
      if (!parts.length) {
        const loc = (doc.defaultView && doc.defaultView.location) || root.location || null;
        if (loc && loc.protocol === 'file:') {
          summaryEl.textContent = '文件模式下各工坊独立存储 · 可用本机同源服务汇总进度';
          return;
        }
      }
      summaryEl.textContent = parts.length ? parts.join(' · ') : '本地离线 · 独立运行';
    }
    function renderQuickDock() {
      if (!quickDock) return;
      quickDock.replaceChildren();
      const byId = Object.create(null);
      catalog.studios.forEach(function (s) { byId[s.id] = s; });
      const items = [];
      const seen = new Set();
      prefs.favorites.forEach(function (id) {
        if (byId[id] && !seen.has(id)) {
          seen.add(id);
          items.push({ studio: byId[id], kind: '★ 收藏' });
        }
      });
      prefs.recent.forEach(function (entry) {
        if (byId[entry.id] && !seen.has(entry.id)) {
          seen.add(entry.id);
          items.push({ studio: byId[entry.id], kind: '最近' });
        }
      });
      if (!items.length) {
        quickDock.hidden = true;
        return;
      }
      quickDock.hidden = false;
      quickDock.append(element('span', 'quick-dock-label', '继续上次工作'));
      items.slice(0, 6).forEach(function (entry) {
        const chip = element('a', 'quick-chip');
        chip.href = entry.studio.path;
        chip.append(element('small', '', entry.kind), element('span', '', entry.studio.name));
        listen(chip, 'click', function () { recordRecent(entry.studio.id); });
        quickDock.append(chip);
      });
    }
    function render() {
      animations.forEach(function (a) { a.destroy(); });
      animations = [];
      grid.replaceChildren();
      const found = catalog.filterStudios(search.value, tag);
      const sorted = found.slice().sort(function (a, b) {
        const aFav = prefs.favorites.indexOf(a.id) >= 0 ? 1 : 0;
        const bFav = prefs.favorites.indexOf(b.id) >= 0 ? 1 : 0;
        return bFav - aFav;
      });
      sorted.forEach(function (studio) {
        const isFav = prefs.favorites.indexOf(studio.id) >= 0;
        const card = element('article', 'studio-card');
        card.style.setProperty('--accent', studio.accent);
        card.style.setProperty('--tint', studio.tint);
        const link = element('a', 'card-link');
        link.href = studio.path;
        link.setAttribute('aria-label', '进入 ' + studio.name + ' · ' + studio.tag);
        listen(link, 'click', function () { recordRecent(studio.id); });
        const art = element('div', 'card-art');
        const canvas = element('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        const artTop = element('div', 'art-top');
        artTop.append(element('span', 'card-tag', studio.tag), element('span', 'card-key', studio.shortcut));
        art.append(artTop, canvas, element('span', 'motif-label', studio.motif));
        const content = element('div', 'card-content');
        const title = element('h3', '', studio.name);
        const icon = element('span', 'enter-icon', '+');
        icon.setAttribute('aria-hidden', 'true');
        title.append(icon);
        content.append(title, element('p', 'card-subtitle', studio.title), element('p', 'card-description', studio.description));
        const modules = element('ul', 'module-list');
        studio.modules.forEach(function (m) { modules.append(element('li', '', m)); });
        content.append(modules);
        link.append(art, content);

        const favBtn = element('button', 'fav-toggle' + (isFav ? ' is-fav' : ''), isFav ? '★ 已收藏' : '☆ 收藏');
        favBtn.type = 'button';
        favBtn.setAttribute('aria-pressed', String(isFav));
        favBtn.setAttribute('aria-label', (isFav ? '取消收藏 ' : '收藏 ') + studio.name);
        listen(favBtn, 'click', function (event) {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
          toggleFavorite(studio.id);
        });

        card.append(link, favBtn);
        grid.append(card);
        animations.push(emblems.mount(canvas, studio));
      });
      doc.getElementById('empty-state').hidden = sorted.length !== 0;
      doc.getElementById('result-status').textContent = '显示 ' + sorted.length + ' 间工坊，共 ' + catalog.studios.length + ' 间';
      Array.from(filters.children).forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.tag === tag)); });
    }

    [''].concat(catalog.studios.map(function (s) { return s.tag; })).forEach(function (value) {
      const button = element('button', 'filter-pill', value || '全部工坊');
      button.type = 'button';
      button.dataset.tag = value;
      listen(button, 'click', function () { tag = value; render(); });
      filters.append(button);
    });
    listen(search, 'input', render);
    listen(doc.getElementById('clear-filters'), 'click', function () { search.value = ''; tag = ''; render(); search.focus(); });
    if (refreshSummaryBtn) {
      listen(refreshSummaryBtn, 'click', function () {
        prefs = loadPrefs();
        renderLocalSummary();
        renderQuickDock();
      });
    }

    const shortcutList = doc.getElementById('shortcut-list');
    [['/', '搜索工坊'], ['T', '切换明暗画廊主题'], ['?', '打开快捷键'], ['Esc', '关闭面板 / 清空搜索']].concat(catalog.studios.map(function (s) { return [s.shortcut, '进入 ' + s.name]; })).forEach(function (entry) {
      const term = element('dt');
      term.append(element('kbd', '', entry[0]));
      shortcutList.append(term, element('dd', '', entry[1]));
    });

    function openDrawer() { if (drawer && !drawer.open) drawer.showModal(); }
    function closeOnBackdrop(dialogEl) {
      if (!dialogEl) return;
      listen(dialogEl, 'click', function (event) {
        if (event.target === dialogEl) {
          const r = dialogEl.getBoundingClientRect();
          if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialogEl.close();
        }
      });
    }
    if (themeBtn) listen(themeBtn, 'click', toggleTheme);
    listen(doc.getElementById('open-shortcuts'), 'click', openDrawer);
    listen(doc.getElementById('close-shortcuts'), 'click', function () { if (drawer) drawer.close(); });
    closeOnBackdrop(drawer);

    listen(doc, 'keydown', function (event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.key === 'Escape') {
        if (drawer && drawer.open) drawer.close();
        else if (backupDialog && backupDialog.open) backupDialog.close();
        else if (digestDialog && digestDialog.open) digestDialog.close();
        else if (doc.activeElement === search) { search.value = ''; render(); search.blur(); }
        return;
      }
      const target = event.target;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if ((drawer && drawer.open) || (backupDialog && backupDialog.open) || (digestDialog && digestDialog.open)) return;
      if (event.key === '/') { event.preventDefault(); search.focus(); }
      else if (event.key === 't' || event.key === 'T') { event.preventDefault(); toggleTheme(); }
      else if (event.key === '?') { event.preventDefault(); openDrawer(); }
      else {
        const studio = catalog.studios.find(function (s) { return s.shortcut === event.key; });
        if (studio) {
          event.preventDefault();
          recordRecent(studio.id);
          if (doc.defaultView) doc.defaultView.location.href = studio.path;
        }
      }
    });

    listen(doc.getElementById('copy-command'), 'click', async function () {
      const status = doc.getElementById('copy-status');
      const command = 'node scripts/auditAll.js';
      try {
        if (!root.navigator || !root.navigator.clipboard) throw new Error('Clipboard unavailable');
        await root.navigator.clipboard.writeText(command);
        status.textContent = '已复制。在 RayStudioHub 目录的终端中粘贴运行。';
      } catch (_) {
        const range = doc.createRange();
        range.selectNodeContents(doc.getElementById('audit-command'));
        const selection = doc.defaultView && doc.defaultView.getSelection();
        if (selection) { selection.removeAllRanges(); selection.addRange(range); }
        status.textContent = '请选中命令并按 Ctrl+C（Mac：⌘C）复制。';
      }
    });

    const backupStatus = doc.getElementById('backup-status');
    const exportSuiteBtn = doc.getElementById('export-suite-backup');
    const importSuiteBtn = doc.getElementById('import-suite-backup');
    const importSuiteFile = doc.getElementById('import-suite-file');
    const backupDialog = doc.getElementById('backup-dialog');
    const backupDialogTitle = doc.getElementById('backup-dialog-title');
    const backupDialogDesc = doc.getElementById('backup-dialog-desc');
    const backupDialogList = doc.getElementById('backup-dialog-list');
    const backupJsonPreview = doc.getElementById('backup-json-preview');
    const confirmBackupBtn = doc.getElementById('confirm-backup-action');
    const cancelBackupBtn = doc.getElementById('cancel-backup-action');
    const closeBackupDialogBtn = doc.getElementById('close-backup-dialog');

    closeOnBackdrop(backupDialog);
    if (closeBackupDialogBtn) listen(closeBackupDialogBtn, 'click', function () { backupDialog.close(); });
    if (cancelBackupBtn) listen(cancelBackupBtn, 'click', function () { pendingInspection = null; backupDialog.close(); });

    function triggerDownload(text, filename, mimeType) {
      if (typeof root.Blob === 'function' && root.URL && typeof root.URL.createObjectURL === 'function') {
        const url = root.URL.createObjectURL(new root.Blob([text], { type: mimeType }));
        const a = element('a');
        a.href = url;
        a.download = filename;
        if (doc.body && doc.body.append) doc.body.append(a);
        if (a.click) a.click();
        if (a.remove) a.remove();
        if (root.setTimeout) root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 1000);
        return true;
      }
      return false;
    }

    function openExportFallbackDialog(snap) {
      if (!backupDialog || typeof backupDialog.showModal !== 'function') return;
      backupDialogMode = 'export';
      pendingInspection = null;
      if (backupDialogTitle) backupDialogTitle.textContent = '全站档案 JSON 预览与复制';
      if (backupDialogDesc) {
        backupDialogDesc.textContent = snap.count > 0
          ? '已包含 ' + snap.count + ' 项本地记录。若当前环境拦截文件下载（如鸿蒙壳），可直接复制下方 JSON 文本保存。'
          : '当前浏览器尚未读到任何工坊本地记录（文件模式下各工坊独立保存，请先在对应工坊内使用或切换本机同源模式）。';
      }
      if (backupDialogList) {
        backupDialogList.replaceChildren();
        snap.items.forEach(function (item) {
          backupDialogList.append(element('li', '', item.studio + ' · ' + item.label));
        });
      }
      if (backupJsonPreview) {
        backupJsonPreview.hidden = false;
        backupJsonPreview.value = snap.json;
      }
      if (confirmBackupBtn) confirmBackupBtn.textContent = '复制 JSON 文本';
      if (cancelBackupBtn) cancelBackupBtn.textContent = '关闭';
      if (!backupDialog.open) backupDialog.showModal();
    }

    function openImportConfirmDialog(inspection) {
      if (!backupDialog || typeof backupDialog.showModal !== 'function') return false;
      backupDialogMode = 'import';
      pendingInspection = inspection;
      if (backupDialogTitle) backupDialogTitle.textContent = '确认恢复全站档案';
      if (backupDialogDesc) {
        const ignoredNote = inspection.ignoredKeys.length ? '（已忽略 ' + inspection.ignoredKeys.length + ' 项非工坊键）' : '';
        backupDialogDesc.textContent = '即将写入 ' + inspection.items.length + ' 项工坊记录' + ignoredNote + '，标有“覆盖”的项目会替换当前浏览器中的现有数据：';
      }
      if (backupDialogList) {
        backupDialogList.replaceChildren();
        inspection.items.forEach(function (item) {
          const text = item.studio + ' · ' + item.label + (item.willOverwrite ? '（将覆盖当前数据）' : '（新增）');
          backupDialogList.append(element('li', '', text));
        });
      }
      if (backupJsonPreview) {
        backupJsonPreview.hidden = true;
        backupJsonPreview.value = '';
      }
      if (confirmBackupBtn) confirmBackupBtn.textContent = '确认写入 ' + inspection.items.length + ' 项';
      if (cancelBackupBtn) cancelBackupBtn.textContent = '取消';
      if (!backupDialog.open) backupDialog.showModal();
      return true;
    }

    function applyInspectedBackup(inspection) {
      const store = getStorage();
      const applied = backup ? backup.applyBackup(inspection, store) : importSuiteBackup({ app: 'RayStudioHub', version: 4, entries: inspection.entries }, store);
      try { applyTheme(store && store.getItem(THEME_KEY)); } catch (_) {}
      prefs = loadPrefs();
      renderLocalSummary();
      renderQuickDock();
      render();
      if (backupStatus) {
        backupStatus.textContent = applied.ok
          ? '已恢复全站档案（' + applied.count + ' 项）'
          : (applied.reason || '恢复失败，未写入全部条目');
      }
      return applied;
    }

    if (confirmBackupBtn) {
      listen(confirmBackupBtn, 'click', async function () {
        if (backupDialogMode === 'export' && backupJsonPreview) {
          try {
            if (!root.navigator || !root.navigator.clipboard) throw new Error('Clipboard unavailable');
            await root.navigator.clipboard.writeText(backupJsonPreview.value);
            if (backupStatus) backupStatus.textContent = '已复制全站档案 JSON 文本。';
          } catch (_) {
            if (backupJsonPreview.select) backupJsonPreview.select();
            if (backupStatus) backupStatus.textContent = '请全选弹窗内 JSON 文本手动复制。';
          }
          return;
        }
        if (backupDialogMode === 'import' && pendingInspection) {
          const target = pendingInspection;
          pendingInspection = null;
          if (backupDialog && backupDialog.open) backupDialog.close();
          applyInspectedBackup(target);
        }
      });
    }

    function exportBackupFile() {
      const store = getStorage();
      const snap = backup ? backup.createBackupSnapshot(store) : { json: exportSuiteBackup(store), count: 0, available: Boolean(store), unreadableKeys: [], items: [] };
      const today = new Date().toISOString().slice(0, 10);
      if (!snap.available) {
        if (backupStatus) backupStatus.textContent = '当前环境禁止读取本地存储，无法导出档案。';
        return snap.json;
      }
      if (snap.count === 0) {
        if (backupStatus) backupStatus.textContent = '当前无可导出记录（如刚切换入口，请先进入工坊产生记录或用原入口导出）。';
        openExportFallbackDialog(snap);
        return snap.json;
      }
      const triggered = triggerDownload(snap.json, 'ray-studio-suite-backup-' + today + '.json', 'application/json;charset=utf-8');
      if (backupStatus) {
        backupStatus.textContent = triggered
          ? '已触发档案下载（' + snap.count + ' 项，请在保存弹窗或下载目录确认）'
          : '已生成全站档案（' + snap.count + ' 项），可从弹窗复制 JSON 保存';
      }
      return snap.json;
    }

    function importBackup(raw, options) {
      const store = getStorage();
      const preview = Boolean(options && options.preview);
      if (backup) {
        const inspection = backup.inspectBackup(raw, store);
        if (!inspection.ok) {
          if (backupStatus) backupStatus.textContent = inspection.reason;
          return { ok: false, count: 0, reason: inspection.reason };
        }
        if (preview && openImportConfirmDialog(inspection)) {
          if (backupStatus) backupStatus.textContent = '预检通过（' + inspection.items.length + ' 项），请在弹窗确认写入。';
          return { ok: true, pending: true, count: inspection.items.length };
        }
        return applyInspectedBackup(inspection);
      }
      const res = importSuiteBackup(raw, store);
      if (!res.ok) {
        if (backupStatus) backupStatus.textContent = '档案格式无效，请确认来自 RayStudioHub';
        return res;
      }
      try { applyTheme(store && store.getItem(THEME_KEY)); } catch (_) {}
      renderLocalSummary();
      if (backupStatus) backupStatus.textContent = '已恢复全站档案（' + res.count + ' 项）';
      return res;
    }

    if (exportSuiteBtn) listen(exportSuiteBtn, 'click', exportBackupFile);
    if (importSuiteBtn && importSuiteFile) {
      listen(importSuiteBtn, 'click', function () { if (importSuiteFile.click) importSuiteFile.click(); });
      listen(importSuiteFile, 'change', async function () {
        const file = importSuiteFile.files && importSuiteFile.files[0];
        if (!file) return;
        importBackup(await file.text(), { preview: true });
        importSuiteFile.value = '';
      });
    }

    const openDigestBtn = doc.getElementById('open-digest');
    const digestDialog = doc.getElementById('digest-dialog');
    const closeDigestDialogBtn = doc.getElementById('close-digest-dialog');
    const digestMarkdownText = doc.getElementById('digest-markdown-text');
    const digestDialogStatus = doc.getElementById('digest-dialog-status');
    const copyDigestBtn = doc.getElementById('copy-digest-md');
    const downloadDigestBtn = doc.getElementById('download-digest-md');

    closeOnBackdrop(digestDialog);
    if (closeDigestDialogBtn) listen(closeDigestDialogBtn, 'click', function () { digestDialog.close(); });
    function openDigestDialog() {
      const store = getStorage();
      const md = backup ? backup.buildStudyDigestMarkdown(store) : '# RayStudioHub 学习进度摘要\n\n- 当前环境不可用';
      if (digestMarkdownText) digestMarkdownText.value = md;
      if (digestDialogStatus) digestDialogStatus.textContent = '';
      if (digestDialog && typeof digestDialog.showModal === 'function' && !digestDialog.open) digestDialog.showModal();
      return md;
    }
    if (openDigestBtn) listen(openDigestBtn, 'click', openDigestDialog);
    if (copyDigestBtn) {
      listen(copyDigestBtn, 'click', async function () {
        const md = digestMarkdownText ? digestMarkdownText.value : '';
        try {
          if (!root.navigator || !root.navigator.clipboard) throw new Error('Clipboard unavailable');
          await root.navigator.clipboard.writeText(md);
          if (digestDialogStatus) digestDialogStatus.textContent = '已复制 Markdown，可直接前往 PaperCraft 粘贴整理。';
        } catch (_) {
          if (digestMarkdownText && digestMarkdownText.select) digestMarkdownText.select();
          if (digestDialogStatus) digestDialogStatus.textContent = '请选中摘要文本手动复制。';
        }
      });
    }
    if (downloadDigestBtn) {
      listen(downloadDigestBtn, 'click', function () {
        const md = digestMarkdownText ? digestMarkdownText.value : '';
        const today = new Date().toISOString().slice(0, 10);
        triggerDownload(md, 'ray-studio-study-digest-' + today + '.md', 'text/markdown;charset=utf-8');
        if (digestDialogStatus) digestDialogStatus.textContent = '已触发 Markdown 下载。';
      });
    }

    if (root.addEventListener) {
      listen(root, 'pageshow', function () {
        prefs = loadPrefs();
        renderLocalSummary();
        renderQuickDock();
      });
      listen(root, 'storage', function () {
        const store = getStorage();
        try { applyTheme(store && store.getItem(THEME_KEY)); } catch (_) {}
        prefs = loadPrefs();
        renderLocalSummary();
        renderQuickDock();
      });
    }

    const initialStore = getStorage();
    try { applyTheme(initialStore && initialStore.getItem(THEME_KEY)); } catch (_) { applyTheme('light'); }
    prefs = loadPrefs();
    renderEnvMode();
    renderLocalSummary();
    renderQuickDock();
    render();

    const api = {
      render: render,
      toggleTheme: toggleTheme,
      renderLocalSummary: renderLocalSummary,
      renderQuickDock: renderQuickDock,
      exportBackupFile: exportBackupFile,
      importBackup: importBackup,
      openDigestDialog: openDigestDialog,
      destroy: function () {
        animations.forEach(function (a) { a.destroy(); });
        listeners.forEach(function (off) { off(); });
        filters.replaceChildren();
        shortcutList.replaceChildren();
        grid.replaceChildren();
        if (quickDock) quickDock.replaceChildren();
        instances.delete(doc);
      }
    };
    instances.set(doc, api);
    return api;
  }

  const api = { mount: mount, SUITE_KEYS: SUITE_KEYS, exportSuiteBackup: exportSuiteBackup, importSuiteBackup: importSuiteBackup };
  globalThis.RayStudioHub = globalThis.RayStudioHub || {};
  globalThis.RayStudioHub.hub = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (root.document) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { mount(); }, { once: true });
    else mount();
  }
})(globalThis);
