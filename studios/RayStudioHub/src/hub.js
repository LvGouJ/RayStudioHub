(function (root) {
  'use strict';
  const instances = new WeakMap();
  const THEME_KEY = 'ray-hub-theme';
  const FOCUS_KEY = 'focus-sanctuary-v1';
  const DECK_KEY = 'prosody-studio-deck-v1';
  const QUIZ_KEY = 'math-atelier-quiz-v1';
  const DRAFT_KEY = 'papercraft-drafts-v1';
  const SUITE_KEYS = Object.freeze([
    THEME_KEY,
    FOCUS_KEY,
    DECK_KEY,
    'prosody-studio-saved-sentences-v1',
    QUIZ_KEY,
    DRAFT_KEY,
    'papercraft-rules-v1'
  ]);
  function exportSuiteBackup(storage) {
    const entries = {};
    if (storage && typeof storage.getItem === 'function') {
      SUITE_KEYS.forEach(function (k) {
        try {
          const val = storage.getItem(k);
          if (typeof val === 'string') entries[k] = val;
        } catch (_) {}
      });
    }
    return JSON.stringify({
      app: 'RayStudioHub',
      version: 3,
      exportedAt: new Date().toISOString(),
      entries: entries
    }, null, 2);
  }
  function importSuiteBackup(raw, storage) {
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
    const catalog = root.RayStudioHub.catalog, emblems = root.RayStudioHub.emblems;
    const grid = doc.getElementById('studio-grid'), search = doc.getElementById('studio-search');
    const filters = doc.getElementById('tag-filters'), drawer = doc.getElementById('shortcut-drawer');
    const themeBtn = doc.getElementById('toggle-theme'), summaryEl = doc.getElementById('local-summary');
    const rootEl = doc.documentElement || doc.body;
    let tag = '', animations = [], listeners = [], theme = 'light';
    function listen(el, name, handler) { el.addEventListener(name, handler); listeners.push(function () { el.removeEventListener(name, handler); }); }
    function element(name, className, text) { const el = doc.createElement(name); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; }
    function getStorage() { try { return root.localStorage || null; } catch (_) { return null; } }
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
      const now = new Date();
      const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      const parts = [];
      try {
        const focusRaw = store.getItem(FOCUS_KEY);
        if (focusRaw) {
          const focusData = JSON.parse(focusRaw);
          if (focusData && Array.isArray(focusData.sessions)) {
            let todayMinutes = 0;
            focusData.sessions.forEach(function (s) {
              if (!s) return;
              const d = typeof s.date === 'string' && s.date ? s.date.slice(0, 10) : String(s.endedAt || s.startedAt || '').slice(0, 10);
              const mins = Number(s.minutes === undefined ? Number(s.durationSec) / 60 : s.minutes);
              if (d === today && Number.isFinite(mins) && mins > 0) todayMinutes += mins;
            });
            parts.push('今日专注 ' + Math.round(todayMinutes) + ' 分钟');
          }
        }
      } catch (_) {}
      try {
        const deckRaw = store.getItem(DECK_KEY);
        if (deckRaw) {
          const deckData = JSON.parse(deckRaw);
          const cards = Array.isArray(deckData) ? deckData : (deckData && Array.isArray(deckData.cards) ? deckData.cards : null);
          if (cards) {
            const dueCount = cards.filter(function (c) {
              if (!c) return false;
              const ts = Date.parse(c.dueAt || c.nextReview || '');
              return !Number.isFinite(ts) || ts <= now.getTime();
            }).length;
            parts.push('待复习 ' + dueCount + ' 张卡片');
          }
        }
      } catch (_) {}
      try {
        const quizRaw = store.getItem(QUIZ_KEY);
        if (quizRaw) {
          const q = JSON.parse(quizRaw);
          if (q && Number.isInteger(q.total) && q.total > 0) {
            parts.push('刷题答对 ' + (q.correct || 0) + '/' + q.total);
          }
        }
      } catch (_) {}
      try {
        const draftRaw = store.getItem(DRAFT_KEY);
        if (draftRaw) {
          const d = JSON.parse(draftRaw);
          if (d && typeof d.output === 'string' && d.output.trim()) parts.push('已存精修草稿');
        }
      } catch (_) {}
      summaryEl.textContent = parts.length ? parts.join(' · ') : '本地离线 · 独立运行';
    }
    function render() {
      animations.forEach(function (a) { a.destroy(); }); animations = []; grid.replaceChildren();
      const found = catalog.filterStudios(search.value, tag);
      found.forEach(function (studio) {
        const card = element('article', 'studio-card'); card.style.setProperty('--accent', studio.accent); card.style.setProperty('--tint', studio.tint);
        const link = element('a', 'card-link'); link.href = studio.path; link.setAttribute('aria-label', '进入 ' + studio.name + ' · ' + studio.tag);
        const art = element('div', 'card-art'); const canvas = element('canvas'); canvas.setAttribute('aria-hidden', 'true');
        const artTop = element('div', 'art-top'); artTop.append(element('span', 'card-tag', studio.tag), element('span', 'card-key', studio.shortcut));
        art.append(artTop, canvas, element('span', 'motif-label', studio.motif));
        const content = element('div', 'card-content'); const title = element('h3', '', studio.name); const icon = element('span', 'enter-icon', '+'); icon.setAttribute('aria-hidden', 'true'); title.append(icon);
        content.append(title, element('p', 'card-subtitle', studio.title), element('p', 'card-description', studio.description));
        const modules = element('ul', 'module-list'); studio.modules.forEach(function (m) { modules.append(element('li', '', m)); });
        content.append(modules); link.append(art, content); card.append(link); grid.append(card); animations.push(emblems.mount(canvas, studio));
      });
      doc.getElementById('empty-state').hidden = found.length !== 0;
      doc.getElementById('result-status').textContent = '显示 ' + found.length + ' 间工坊，共 ' + catalog.studios.length + ' 间';
      Array.from(filters.children).forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.tag === tag)); });
    }
    [''].concat(catalog.studios.map(function (s) { return s.tag; })).forEach(function (value) { const button = element('button', 'filter-pill', value || '全部工坊'); button.type = 'button'; button.dataset.tag = value; listen(button, 'click', function () { tag = value; render(); }); filters.append(button); });
    listen(search, 'input', render);
    listen(doc.getElementById('clear-filters'), 'click', function () { search.value = ''; tag = ''; render(); search.focus(); });
    const shortcutList = doc.getElementById('shortcut-list');
    [['/', '搜索工坊'], ['T', '切换明暗画廊主题'], ['?', '打开快捷键'], ['Esc', '关闭面板 / 清空搜索']].concat(catalog.studios.map(function (s) { return [s.shortcut, '进入 ' + s.name]; })).forEach(function (entry) { const term = element('dt'); term.append(element('kbd', '', entry[0])); shortcutList.append(term, element('dd', '', entry[1])); });
    function openDrawer() { if (!drawer.open) drawer.showModal(); }
    if (themeBtn) listen(themeBtn, 'click', toggleTheme);
    listen(doc.getElementById('open-shortcuts'), 'click', openDrawer);
    listen(doc.getElementById('close-shortcuts'), 'click', function () { drawer.close(); });
    listen(drawer, 'click', function (event) { if (event.target === drawer) { const r = drawer.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) drawer.close(); } });
    listen(doc, 'keydown', function (event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.key === 'Escape') { if (drawer.open) drawer.close(); else if (doc.activeElement === search) { search.value = ''; render(); search.blur(); } return; }
      const target = event.target; if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (drawer.open) return;
      if (event.key === '/') { event.preventDefault(); search.focus(); }
      else if (event.key === 't' || event.key === 'T') { event.preventDefault(); toggleTheme(); }
      else if (event.key === '?') { event.preventDefault(); openDrawer(); }
      else { const studio = catalog.studios.find(function (s) { return s.shortcut === event.key; }); if (studio) { event.preventDefault(); if (doc.defaultView) doc.defaultView.location.href = studio.path; } }
    });
    listen(doc.getElementById('copy-command'), 'click', async function () {
      const status = doc.getElementById('copy-status'), command = 'node scripts/auditAll.js';
      try { if (!root.navigator || !root.navigator.clipboard) throw new Error('Clipboard unavailable'); await root.navigator.clipboard.writeText(command); status.textContent = '已复制。在 RayStudioHub 目录的终端中粘贴运行。'; }
      catch (_) { const range = doc.createRange(); range.selectNodeContents(doc.getElementById('audit-command')); const selection = doc.defaultView && doc.defaultView.getSelection(); if (selection) { selection.removeAllRanges(); selection.addRange(range); } status.textContent = '请选中命令并按 Ctrl+C（Mac：⌘C）复制。'; }
    });
    const backupStatus = doc.getElementById('backup-status');
    const exportSuiteBtn = doc.getElementById('export-suite-backup');
    const importSuiteBtn = doc.getElementById('import-suite-backup');
    const importSuiteFile = doc.getElementById('import-suite-file');
    function exportBackupFile() {
      const store = getStorage();
      const json = exportSuiteBackup(store);
      const count = Object.keys(JSON.parse(json).entries).length;
      const today = new Date().toISOString().slice(0, 10);
      if (typeof root.Blob === 'function' && root.URL && typeof root.URL.createObjectURL === 'function') {
        const url = root.URL.createObjectURL(new root.Blob([json], { type: 'application/json;charset=utf-8' }));
        const a = element('a');
        a.href = url;
        a.download = 'ray-studio-suite-backup-' + today + '.json';
        if (doc.body && doc.body.append) doc.body.append(a);
        if (a.click) a.click();
        if (a.remove) a.remove();
        if (root.setTimeout) root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 1000);
      }
      if (backupStatus) backupStatus.textContent = '已导出全站档案（' + count + ' 项）';
      return json;
    }
    function importBackup(raw) {
      const store = getStorage();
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
        importBackup(await file.text());
        importSuiteFile.value = '';
      });
    }
    const initialStore = getStorage();
    try { applyTheme(initialStore && initialStore.getItem(THEME_KEY)); } catch (_) { applyTheme('light'); }
    renderLocalSummary();
    render();
    const api = { render: render, toggleTheme: toggleTheme, renderLocalSummary: renderLocalSummary, exportBackupFile: exportBackupFile, importBackup: importBackup, destroy: function () { animations.forEach(function (a) { a.destroy(); }); listeners.forEach(function (off) { off(); }); filters.replaceChildren(); shortcutList.replaceChildren(); grid.replaceChildren(); instances.delete(doc); } };
    instances.set(doc, api); return api;
  }
  const api = { mount: mount, SUITE_KEYS: SUITE_KEYS, exportSuiteBackup: exportSuiteBackup, importSuiteBackup: importSuiteBackup };
  globalThis.RayStudioHub = globalThis.RayStudioHub || {};
  globalThis.RayStudioHub.hub = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (root.document) { if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { mount(); }, { once: true }); else mount(); }
})(globalThis);
