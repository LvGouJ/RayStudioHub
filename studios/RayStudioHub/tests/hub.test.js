'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const catalog = require('../src/catalog.js');
const backup = require('../src/backup.js');
const auditor = require('../scripts/auditAll.js');
const rootDir = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

class Element {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.dataset = {};
    this.style = { setProperty: function () {} };
    this.value = '';
    this.textContent = '';
    this.hidden = false;
    this.open = false;
    this.width = 0;
    this.height = 0;
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(key, value) { this.attributes[key] = value; }
  getAttribute(key) { return this.attributes[key]; }
  addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
  removeEventListener(name, fn) { this.listeners[name] = (this.listeners[name] || []).filter(function (f) { return f !== fn; }); }
  dispatch(name, event = {}) { event.target ||= this; for (const fn of this.listeners[name] || []) fn(event); }
  focus() { this.ownerDocument.activeElement = this; }
  blur() { this.ownerDocument.activeElement = null; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  getBoundingClientRect() { return { width: 360, height: 205, left: 0, top: 0, right: 360, bottom: 205 }; }
  getContext() { return this.ownerDocument.context; }
}

function environment(reducedMotion = false, initialStorage = null, protocol = 'http:') {
  const doc = new Element('document');
  doc.ownerDocument = doc;
  doc.readyState = 'loading';
  doc.hidden = false;
  doc.documentElement = new Element('html', doc);
  const draws = { clear: 0, transform: null };
  const frames = new Map();
  const rootListeners = {};
  let nextFrame = 0;
  doc.context = {};
  ['beginPath', 'stroke', 'moveTo', 'lineTo', 'save', 'restore', 'translate', 'scale', 'rotate', 'fillRect', 'arc', 'fill'].forEach(function (method) { doc.context[method] = function () {}; });
  doc.context.clearRect = function () { draws.clear++; };
  doc.context.setTransform = function (...args) { draws.transform = args; };
  const ids = {};
  Array.from(html.matchAll(/\bid="([^"]+)"/g)).forEach(function (m) {
    ids[m[1]] = new Element(m[1] === 'studio-search' ? 'input' : (m[1].includes('textarea') || m[1].includes('preview') || m[1] === 'digest-markdown-text' ? 'textarea' : 'div'), doc);
  });
  doc.getElementById = function (id) { return ids[id] || null; };
  doc.createElement = function (tag) { return new Element(tag, doc); };
  doc.defaultView = { location: { href: '', protocol: protocol } };
  const media = new Element('media', doc);
  media.matches = reducedMotion;
  const storeMap = initialStorage instanceof Map ? initialStorage : new Map();
  const localStorage = {
    getItem: function (k) { return storeMap.has(k) ? storeMap.get(k) : null; },
    setItem: function (k, v) { storeMap.set(k, String(v)); }
  };
  const sandbox = {
    document: doc,
    localStorage: localStorage,
    location: doc.defaultView.location,
    devicePixelRatio: 2,
    matchMedia: function () { return media; },
    requestAnimationFrame: function (callback) { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: function (id) { frames.delete(id); },
    addEventListener: function (name, fn) { (rootListeners[name] ||= []).push(fn); },
    removeEventListener: function (name, fn) { rootListeners[name] = (rootListeners[name] || []).filter(function (f) { return f !== fn; }); },
    dispatchRoot: function (name, event = {}) { for (const fn of rootListeners[name] || []) fn(event); }
  };
  vm.createContext(sandbox);
  ['catalog.js', 'backup.js', 'emblems.js', 'hub.js'].forEach(function (file) {
    vm.runInContext(fs.readFileSync(path.join(rootDir, 'src', file), 'utf8'), sandbox, { filename: file });
  });
  return { doc, ids, sandbox, draws, frames, media, storeMap };
}

test('index uses ordered local classic scripts and offline styles', function () {
  const scripts = Array.from(html.matchAll(/<script\b([^>]*)>/gi));
  assert.equal(scripts.length, 4);
  assert.deepEqual(scripts.map(function (s) {
    assert.match(s[1], /\bdefer\b/);
    assert.doesNotMatch(s[1], /type\s*=\s*["']?module/i);
    return /src="([^"]+)"/.exec(s[1])[1];
  }), ['src/catalog.js', 'src/backup.js', 'src/emblems.js', 'src/hub.js']);
  for (const file of ['index.html', 'styles.css']) {
    assert.doesNotMatch(fs.readFileSync(path.join(rootDir, file), 'utf8'), /https?:\/\/|@import\b|type\s*=\s*["']module/i);
  }
  for (const file of ['catalog.js', 'backup.js', 'emblems.js', 'hub.js']) assert.ok(require('../src/' + file));
});

test('eight exact studio paths exist, checked exclusively through auditAll.js', function () {
  const expected = ['MathAtelier', 'ProsodyStudio', 'SciFigLab', 'AlgoTheater', 'FocusSanctuary', 'StatLab', 'SignalForge', 'PaperCraft'].map(function (name) { return '../' + name + '/index.html'; });
  assert.deepEqual(catalog.studios.map(function (s) { return s.path; }), expected);
  const check = spawnSync(process.execPath, ['scripts/auditAll.js', '--links-only'], { cwd: rootDir, encoding: 'utf8', windowsHide: true });
  assert.equal(check.status, 0, check.stderr);
  const links = JSON.parse(check.stdout);
  assert.deepEqual(links.map(function (r) { return r.path; }), expected);
  for (const link of links) assert.equal(link.exists, true, '缺失工坊入口：' + link.path);
});

test('filter handles names, Chinese modules, aliases, multi-term queries, tags, and immutability', function () {
  assert.equal(catalog.filterStudios().length, 8);
  assert.equal(catalog.filterStudios('   ').length, 8);
  assert.equal(catalog.filterStudios(' mAtHaTeLiEr ')[0].id, 'math');
  assert.equal(catalog.filterStudios('微积分')[0].id, 'math');
  assert.equal(catalog.filterStudios('番茄钟')[0].id, 'focus');
  assert.equal(catalog.filterStudios('去AI 润色')[0].id, 'papercraft');
  assert.equal(catalog.filterStudios('心流', '沉浸专注')[0].id, 'focus');
  assert.equal(catalog.filterStudios('', '科研作图')[0].id, 'scifig');
  assert.equal(catalog.filterStudios('贝叶斯')[0].id, 'statlab');
  assert.equal(catalog.filterStudios('傅里叶', '信号与频谱')[0].id, 'signalforge');
  assert.equal(catalog.filterStudios('模板词', '学术写作')[0].id, 'papercraft');
  assert.equal(catalog.filterStudios('Math', '科研作图').length, 0);
  assert.equal(catalog.filterStudios('不存在').length, 0);
  assert.equal(catalog.filterStudios('', '未知标签').length, 0);
  const filtered = catalog.filterStudios('', '全部');
  filtered.pop();
  assert.equal(catalog.studios.length, 8);
  assert.ok(Object.isFrozen(catalog.studios[0].modules));
  assert.ok(Object.isFrozen(catalog.studios[0].aliases));
});

test('DOMContentLoaded mounts cards, HiDPI canvas and tags; repeated mounting stays idempotent', function () {
  const e = environment();
  assert.equal(e.ids['studio-grid'].children.length, 0);
  e.doc.dispatch('DOMContentLoaded');
  assert.equal(e.ids['studio-grid'].children.length, 8);
  assert.equal(e.ids['tag-filters'].children.length, 9);
  assert.equal(e.draws.clear, 8);
  assert.equal(e.frames.size, 8);
  const firstCanvas = e.ids['studio-grid'].children[0].children[0].children[0].children[1];
  assert.equal(firstCanvas.width, 720);
  assert.equal(firstCanvas.height, 410);
  assert.deepEqual(e.draws.transform, [2, 0, 0, 2, 0, 0]);
  e.sandbox.RayStudioHub.hub.mount(e.doc);
  assert.equal(e.frames.size, 8);
  assert.equal(e.ids['shortcut-list'].children.length, 24);
  const controller = e.sandbox.RayStudioHub.hub.mount(e.doc);
  controller.destroy();
  assert.equal(e.frames.size, 0);
  assert.equal(e.ids['tag-filters'].children.length, 0);
});

test('search, filters, empty state and reset update gallery and cancel old animations', function () {
  const e = environment();
  e.doc.dispatch('DOMContentLoaded');
  e.ids['studio-search'].value = '微积分';
  e.ids['studio-search'].dispatch('input');
  assert.equal(e.ids['studio-grid'].children.length, 1);
  assert.equal(e.frames.size, 1);
  e.ids['tag-filters'].children[3].dispatch('click');
  assert.equal(e.ids['studio-grid'].children.length, 0);
  assert.equal(e.ids['empty-state'].hidden, false);
  assert.equal(e.frames.size, 0);
  assert.equal(e.ids['tag-filters'].children[3].getAttribute('aria-pressed'), 'true');
  e.ids['clear-filters'].dispatch('click');
  assert.equal(e.ids['studio-grid'].children.length, 8);
  assert.equal(e.ids['empty-state'].hidden, true);
  assert.equal(e.doc.activeElement, e.ids['studio-search']);
  assert.match(e.ids['result-status'].textContent, /8/);
});

test('keyboard drawer, search and numeric navigation respect editing, modifiers and modal state', function () {
  const e = environment();
  e.doc.dispatch('DOMContentLoaded');
  function key(value, target, extras = {}) { e.doc.dispatch('keydown', { key: value, target: target || e.doc, preventDefault: function () {}, ...extras }); }
  key('/'); assert.equal(e.doc.activeElement, e.ids['studio-search']);
  key('1', e.ids['studio-search']); assert.equal(e.doc.defaultView.location.href, '');
  key('1', e.doc, { ctrlKey: true }); assert.equal(e.doc.defaultView.location.href, '');
  key('?'); assert.equal(e.ids['shortcut-drawer'].open, true);
  key('1'); assert.equal(e.doc.defaultView.location.href, '');
  key('Escape'); assert.equal(e.ids['shortcut-drawer'].open, false);
  key('3'); assert.equal(e.doc.defaultView.location.href, '../SciFigLab/index.html');
  key('6'); assert.equal(e.doc.defaultView.location.href, '../StatLab/index.html');
  key('7'); assert.equal(e.doc.defaultView.location.href, '../SignalForge/index.html');
  key('8'); assert.equal(e.doc.defaultView.location.href, '../PaperCraft/index.html');
  e.ids['studio-search'].value = 'absent';
  key('Escape', e.ids['studio-search']);
  assert.equal(e.ids['studio-search'].value, '');
});

test('reduced motion renders static emblems and hidden documents stop animation', function () {
  const e = environment(true);
  e.doc.dispatch('DOMContentLoaded');
  assert.equal(e.draws.clear, 8);
  assert.equal(e.frames.size, 0);
  e.media.matches = false; e.media.dispatch('change'); assert.equal(e.frames.size, 8);
  e.doc.hidden = true; e.doc.dispatch('visibilitychange'); assert.equal(e.frames.size, 0);
  e.doc.hidden = false; e.doc.dispatch('visibilitychange'); assert.equal(e.frames.size, 8);
});

test('auditor parses TAP counts and rejects broken, remote and module assets', function () {
  assert.deepEqual(auditor.parseTestCounts('# tests 8\n# pass 6\n# fail 1\n# skipped 1\n# cancelled 0\n# todo 0\n'), { tests: 8, pass: 6, fail: 1, skipped: 1, cancelled: 0, todo: 0 });
  assert.equal(auditor.parseTestCounts('not tap').pass, null);
  const temp = fs.mkdtempSync(path.join(__dirname, '.audit-fixture-'));
  try {
    fs.writeFileSync(path.join(temp, 'index.html'), '<script type="module" src="missing.js"></script><a href="https://example.invalid">x</a>', 'utf8');
    fs.writeFileSync(path.join(temp, 'styles.css'), '@import "bad.css";div{background:url(missing.png)}', 'utf8');
    const errors = auditor.checkAssets(temp).join('\n');
    assert.match(errors, /module/);
    assert.match(errors, /外部 URL/);
    assert.match(errors, /@import/);
    assert.match(errors, /missing.js/);
    assert.match(errors, /missing.png/);
    fs.writeFileSync(path.join(temp, 'index.html'), '<a href="#local">local</a><link href="styles.css" rel="stylesheet">', 'utf8');
    fs.writeFileSync(path.join(temp, 'styles.css'), 'body{color:black}', 'utf8');
    assert.deepEqual(auditor.checkAssets(temp), []);
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
});

test('v2.0+: theme toggle, backup v3/v4 validation, preflight rejection, and local summary refresh', function () {
  const e1 = environment();
  e1.doc.dispatch('DOMContentLoaded');
  assert.equal(e1.doc.documentElement.dataset.theme, 'light');
  assert.equal(e1.ids['local-summary'].textContent, '本地离线 · 独立运行');
  assert.match(e1.ids['env-mode-badge'].textContent, /同源模式/);
  e1.doc.dispatch('keydown', { key: 't', target: e1.doc, preventDefault: function () {} });
  assert.equal(e1.doc.documentElement.dataset.theme, 'dark');
  assert.equal(e1.storeMap.get('ray-hub-theme'), 'dark');
  e1.ids['toggle-theme'].dispatch('click');
  assert.equal(e1.doc.documentElement.dataset.theme, 'light');

  const now = new Date();
  const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  const seeded = new Map([
    ['ray-hub-theme', 'dark'],
    ['focus-sanctuary-v1', JSON.stringify({ sessions: [{ date: today, minutes: 45 }, { date: '2020-01-01', minutes: 90 }] })],
    ['prosody-studio-deck-v1', JSON.stringify([{ target: 'ship / sheep', dueAt: new Date(now.getTime() - 1000).toISOString() }, { target: 'future', dueAt: new Date(now.getTime() + 86400000).toISOString() }])]
  ]);
  const e2 = environment(false, seeded);
  e2.doc.dispatch('DOMContentLoaded');
  assert.equal(e2.doc.documentElement.dataset.theme, 'dark');
  assert.equal(e2.ids['local-summary'].textContent, '今日专注 45 分钟 · 待复习 1 张卡片');

  const hubMod = e2.sandbox.RayStudioHub.hub;
  const ctrl2 = hubMod.mount(e2.doc);
  const fullSeed = JSON.stringify({
    app: 'RayStudioHub',
    version: 3,
    entries: {
      'ray-hub-theme': 'light',
      'math-atelier-quiz-v1': JSON.stringify({ total: 10, correct: 8, streak: 3 }),
      'papercraft-drafts-v1': JSON.stringify({ before: 'a', output: 'b' }),
      'unlisted-evil-key': 'nope'
    }
  });
  const imported = ctrl2.importBackup(fullSeed);
  assert.equal(imported.ok, true);
  assert.equal(imported.count, 3);
  assert.equal(e2.storeMap.has('unlisted-evil-key'), false);
  assert.equal(e2.doc.documentElement.dataset.theme, 'light');
  assert.match(e2.ids['local-summary'].textContent, /刷题答对 8\/10/);
  assert.match(e2.ids['local-summary'].textContent, /已存精修草稿/);
  assert.equal(ctrl2.importBackup('bad json').ok, false);

  // Corrupted entry or unsupported version must reject before writing anything
  const rejectedBadEntry = ctrl2.importBackup(JSON.stringify({
    app: 'RayStudioHub',
    version: 4,
    entries: {
      'ray-hub-theme': 'dark',
      'math-atelier-quiz-v1': '{not valid json'
    }
  }));
  assert.equal(rejectedBadEntry.ok, false);
  assert.equal(e2.storeMap.get('ray-hub-theme'), 'light');
  assert.equal(ctrl2.importBackup(JSON.stringify({ app: 'RayStudioHub', version: 99, entries: {} })).ok, false);

  const dumped = JSON.parse(ctrl2.exportBackupFile());
  assert.equal(dumped.app, 'RayStudioHub');
  assert.equal(dumped.version, 4);
  assert.ok(dumped.entries['math-atelier-quiz-v1']);
});

test('favorites keep 1-8 shortcuts intact, quick dock updates, pageshow refreshes, and digest reports unavailable honestly', function () {
  const e = environment(false, null, 'file:');
  e.doc.dispatch('DOMContentLoaded');
  assert.match(e.ids['env-mode-badge'].textContent, /文件模式/);
  assert.equal(e.ids['quick-dock'].hidden, true);

  // Favorite 3rd card (SciFigLab) and verify 1-8 numeric shortcut still goes to MathAtelier
  const sciFavBtn = e.ids['studio-grid'].children[2].children[1];
  sciFavBtn.dispatch('click');
  assert.equal(e.ids['quick-dock'].hidden, false);
  assert.match(e.ids['studio-grid'].children[0].children[0].getAttribute('aria-label'), /SciFigLab/);
  e.doc.dispatch('keydown', { key: '1', target: e.doc, preventDefault: function () {} });
  assert.equal(e.doc.defaultView.location.href, '../MathAtelier/index.html');

  // pageshow refreshes summary after another studio writes storage
  const now = new Date();
  const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  e.storeMap.set('focus-sanctuary-v1', JSON.stringify({ sessions: [{ date: today, minutes: 25 }] }));
  e.sandbox.dispatchRoot('pageshow');
  assert.match(e.ids['local-summary'].textContent, /今日专注 25 分钟/);

  // Digest marks missing studios as unavailable instead of 0
  const md = e.sandbox.RayStudioHub.hub.mount(e.doc).openDigestDialog();
  assert.match(md, /今日专注 25 分钟/);
  assert.match(md, /不可用 \/ 暂无卡片记录/);
  assert.match(md, /不可用 \/ 暂无刷题记录/);

  // Partial write failure reported honestly
  const partialStorage = {
    getItem: function () { return null; },
    setItem: function (k) { if (k === 'math-atelier-quiz-v1') throw new Error('QuotaExceeded'); }
  };
  const partialRes = backup.importSuiteBackup(JSON.stringify({
    app: 'RayStudioHub',
    version: 4,
    entries: {
      'ray-hub-theme': 'dark',
      'math-atelier-quiz-v1': JSON.stringify({ total: 5, correct: 4 })
    }
  }), partialStorage);
  assert.equal(partialRes.ok, false);
  assert.equal(partialRes.partial, true);
  assert.equal(partialRes.count, 1);
});
