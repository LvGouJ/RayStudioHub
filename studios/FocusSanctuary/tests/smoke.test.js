'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../src/ui/canvasUtils');
require('../src/audio/soundscape');
require('../src/core/timer');
const tracker = require('../src/core/tracker');
require('../src/labs/soundLab');
require('../src/labs/trackerLab');
require('../src/labs/timerLab');
const app = require('../src/app');

class MockNode {
  constructor(tag, doc) {
    this.tag = tag;
    this.doc = doc;
    this.attributes = new Map();
    this.listeners = new Map();
    this.dataset = {};
    this.style = { setProperty(name, value) { this[name] = value; } };
    this.children = [];
    this.value = '';
    this.hidden = false;
    this.disabled = false;
    this.classList = {
      contains: (name) => this.className.split(/\s+/).includes(name),
      toggle: (name, force = !this.classList.contains(name)) => {
        const classes = new Set(this.className.split(/\s+/).filter(Boolean));
        if (force) classes.add(name);
        else classes.delete(name);
        this.className = [...classes].join(' ');
        return force;
      }
    };
  }

  get className() { return this.getAttribute('class') || ''; }
  set className(value) { this.setAttribute('class', value); }
  get id() { return this.getAttribute('id') || ''; }
  set id(value) { this.setAttribute('id', value); }
  get type() { return this.getAttribute('type') || ''; }
  set type(value) { this.setAttribute('type', value); }
  get textContent() { return this.children.map((child) => child instanceof MockNode ? child.textContent : child).join(''); }
  set textContent(value) { this.replaceChildren(String(value)); }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[key] = String(value);
    }
    if (name === 'hidden') this.hidden = true;
    if (name === 'value') this.value = value;
  }

  getAttribute(name) { return this.attributes.get(name) ?? null; }

  matches(selector) {
    const tag = selector.match(/^[a-z]+/i)?.[0];
    if (tag && tag !== this.tag) return false;
    for (const [, type, name] of selector.matchAll(/([.#])([\w-]+)/g)) {
      if (type === '.' ? !this.classList.contains(name) : this.id !== name) return false;
    }
    for (const [, name, expected] of selector.matchAll(/\[([\w-]+)(?:="([^"]+)")?\]/g)) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      const actual = name.startsWith('data-') ? (this.dataset[key] ?? null) : this.getAttribute(name);
      if (actual === null || (expected !== undefined && expected !== actual)) return false;
    }
    return true;
  }

  closest(selectors) {
    const parts = selectors.split(',').map((selector) => selector.trim());
    for (let node = this; node; node = node.parentElement) {
      if (parts.some((part) => node.matches(part))) return node;
    }
    return null;
  }

  querySelectorAll(selectors) {
    const parts = selectors.split(',').map((selector) => selector.trim());
    return this.children.flatMap((node) => {
      if (!(node instanceof MockNode)) return [];
      return [...(parts.some((part) => node.matches(part)) ? [node] : []), ...node.querySelectorAll(selectors)];
    });
  }

  contains(node) {
    for (let current = node; current; current = current.parentElement) {
      if (current === this) return true;
    }
    return false;
  }

  append(...children) {
    for (const child of children) {
      if (child instanceof MockNode) child.parentElement = this;
      this.children.push(child);
    }
  }

  replaceChildren(...children) {
    this.children.forEach((child) => { if (child instanceof MockNode) child.parentElement = null; });
    this.children = [];
    this.append(...children);
  }

  remove() {
    const parent = this.parentElement;
    if (parent) parent.children.splice(parent.children.indexOf(this), 1);
    this.parentElement = null;
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(listener);
  }

  removeEventListener(type, listener) { this.listeners.get(type)?.delete(listener); }

  emit(type, properties) {
    const event = {
      target: this,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      ...properties
    };
    const results = [];
    for (let node = this; node; node = node.parentElement) {
      for (const listener of node.listeners.get(type) || []) results.push(listener(event));
    }
    return { event, done: Promise.all(results) };
  }

  focus() { this.doc.activeElement = this; }
  select() { this.doc.selected = this; }
  click() {
    if (this.tag === 'a' && this.download) this.doc.download = { name: this.download, url: this.href };
    if (!this.disabled) return this.emit('click');
  }

  getBoundingClientRect() {
    assert.equal(this.tag, 'canvas');
    for (let node = this; node; node = node.parentElement) {
      if (node.hidden) return { width: 0, height: 0 };
    }
    return this.id === 'timer-canvas' ? { width: 280, height: 280 } : { width: 700, height: 195 };
  }

  getContext(type) {
    assert.equal(this.tag, 'canvas');
    assert.equal(type, '2d');
    if (!this.context) {
      this.context = { calls: [] };
      for (const name of ['clearRect', 'fillRect', 'setTransform', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'arc', 'fillText']) {
        this.context[name] = (...args) => {
          assert.ok(args.filter((arg) => typeof arg === 'number').every(Number.isFinite), name);
          this.context.calls.push(name);
        };
      }
    }
    return this.context;
  }
}

function loadDocument() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const doc = new MockNode('#document');
  doc.createElement = (tag) => new MockNode(tag, doc);
  doc.getElementById = (id) => doc.querySelectorAll('#' + id)[0] || null;
  doc.execCommand = (command) => {
    assert.equal(command, 'copy');
    doc.clipboard = doc.selected.value;
    return true;
  };
  const stack = [doc];
  for (const [token] of html.matchAll(/<[^>]+>|[^<]+/g)) {
    if (token.startsWith('<!')) continue;
    if (token.startsWith('</')) {
      assert.equal(stack.pop().tag, token.slice(2, -1).toLowerCase());
    } else if (token.startsWith('<')) {
      const [, tag, attributes] = token.match(/^<([\w-]+)(.*?)\/?[>]$/s);
      const node = doc.createElement(tag.toLowerCase());
      for (const [, name, value] of attributes.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) node.setAttribute(name, value ?? '');
      stack.at(-1).append(node);
      if (!token.endsWith('/>') && !['meta', 'link', 'input', 'br'].includes(tag)) stack.push(node);
    } else {
      stack.at(-1).append(token);
    }
  }
  assert.deepEqual(stack, [doc]);
  doc.body = doc.querySelectorAll('body')[0];
  doc.activeElement = doc.body;
  return doc;
}

function createMixerMock() {
  const gains = { rain: 0.65, fireplace: 0, wind: 0.18, binaural: 0 };
  const state = { isSupported: true, gains, playing: false, muted: false, binauralMode: 'gamma' };
  return {
    chimes: 0,
    getSnapshot: () => ({ ...state, gains: { ...gains } }),
    getFrequencyData: () => Uint8Array.of(0, 50, 200),
    async start() { state.playing = true; return true; },
    setMuted(value) { state.muted = value; },
    setChannelGain(key, value) { gains[key] = value; },
    setBinauralMode(mode) { state.binauralMode = mode; },
    playChime() { if (!state.muted) this.chimes += 1; },
    destroy() { state.playing = false; }
  };
}

test('mounting the supplied DOM connects tabs, timers, sound, tasks, persistence and Obsidian export', async (t) => {
  const doc = loadDocument();
  const byId = (id) => doc.getElementById(id);
  const find = (selector) => doc.querySelectorAll(selector)[0];
  const mixer = createMixerMock();
  const initial = new Map();
  const storage = { getItem: (key) => initial.get(key), setItem: (key, value) => initial.set(key, value) };
  let at = new Date(2026, 11, 8, 12).getTime();
  const instance = app.mount(doc, { mixer, now: () => at, storage, autoTick: false });
  t.after(() => instance.destroy());
  assert.equal(app.mount(doc), instance);
  const key = (value, target = doc.body, extra = {}) => target.emit('keydown', { key: value, ...extra });
  const advance = (seconds) => { at += seconds * 1000; instance.tick(); };
  const activeTab = (expected) => {
    for (let i = 1; i <= 3; i += 1) {
      assert.equal(byId('lab-' + i).hidden, i !== expected);
      assert.equal(byId('tab-' + i).getAttribute('aria-selected'), String(i === expected));
      assert.equal(byId('tab-' + i).tabIndex, i === expected ? 0 : -1);
    }
  };

  activeTab(1);
  assert.equal(byId('timer-clock').textContent, '25:00');
  assert.ok(byId('timer-canvas').context.calls.includes('arc'));
  key('2');
  activeTab(2);
  assert.equal(doc.querySelectorAll('.channel-card').length, 4);
  assert.ok(byId('sound-canvas').context.calls.includes('fillRect'));
  await find('[data-preset-name="alpha"]').click().done;
  assert.equal(mixer.getSnapshot().binauralMode, 'alpha');
  assert.equal(mixer.getSnapshot().playing, true);
  const rain = byId('volume-rain');
  rain.value = '42';
  rain.emit('input');
  assert.equal(mixer.getSnapshot().gains.rain, 0.42);
  const rainToggle = find('[data-channel="rain"]').querySelectorAll('.channel-toggle')[0];
  rainToggle.click();
  assert.equal(mixer.getSnapshot().gains.rain, 0);
  rainToggle.click();
  assert.equal(mixer.getSnapshot().gains.rain, 0.42);
  await key('M').done;
  assert.equal(mixer.getSnapshot().muted, true);
  assert.equal(byId('mute-label').textContent, '取消静音');
  await key('m').done;
  assert.equal(mixer.getSnapshot().muted, false);
  const beat = find('.beat-select');
  beat.value = 'gamma';
  beat.emit('change');
  assert.equal(mixer.getSnapshot().binauralMode, 'gamma');

  key('3');
  activeTab(3);
  assert.ok(byId('heatmap-canvas').context.calls.includes('fillRect'));
  const input = byId('task-input');
  input.focus();
  assert.equal(key(' ', input, { code: 'Space' }).event.defaultPrevented, false);
  assert.equal(key('1', input).event.defaultPrevented, false);
  activeTab(3);
  input.value = '整理 [本周] 笔记';
  byId('task-form').emit('submit');
  assert.match(byId('task-list').textContent, /整理 \[本周\] 笔记/);
  byId('clear-demo').click();
  assert.equal(byId('demo-notice').hidden, true);
  assert.equal(byId('task-count').textContent, '0 / 1');
  const taskId = tracker.loadState(storage).tasks[0].id;
  key('1');
  activeTab(1);
  const select = byId('active-task');
  select.value = taskId;
  select.emit('change');
  find('[data-preset="custom"]').click();
  byId('custom-focus').value = '1';
  byId('custom-break').value = '1';
  byId('apply-custom').click();
  assert.equal(byId('timer-clock').textContent, '01:00');
  assert.equal(key(' ', byId('timer-start')).event.defaultPrevented, false);
  assert.equal(byId('start-label').textContent, '开始专注');
  assert.equal(key(' ').event.defaultPrevented, true);
  advance(12);
  assert.equal(byId('timer-clock').textContent, '00:48');
  key(' ');
  advance(30);
  assert.equal(byId('timer-clock').textContent, '00:48');
  key(' ');
  advance(48);
  assert.equal(byId('interval-count').textContent, '1');
  assert.equal(byId('timer-phase').textContent, '休息时间');
  assert.equal(byId('timer-clock').textContent, '01:00');
  assert.equal(mixer.chimes, 1);
  assert.equal(byId('toast').textContent, '本轮专注已记录');
  advance(60);
  key('r');
  assert.equal(byId('timer-status').textContent, '准备就绪');
  const persisted = tracker.loadState(storage);
  assert.equal(persisted.sessions.length, 1);
  assert.equal(persisted.sessions[0].taskId, taskId);
  assert.equal(persisted.sessions[0].minutes, 1);
  assert.equal(persisted.sessions[0].completed, true);

  byId('open-tracker').click();
  activeTab(3);
  assert.equal(doc.activeElement, byId('tab-3'));
  const checkbox = find('input[type="checkbox"][data-task-id]');
  checkbox.checked = true;
  checkbox.emit('change');
  assert.equal(byId('task-count').textContent, '1 / 1');
  const markdown = byId('markdown-preview').textContent;
  assert.ok(markdown.includes('- [x] 整理 \\[本周\\] 笔记'));
  assert.ok(markdown.includes('| 考研数学 | 1 | 番茄钟 | 完成 |'));
  await byId('copy-markdown').click().done;
  assert.equal(doc.clipboard, markdown);
  byId('download-markdown').click();
  assert.equal(doc.download.name, '2026-12-08.md');
  const response = await fetch(doc.download.url);
  assert.equal(await response.text(), markdown);
  assert.equal(tracker.loadState(storage).tasks[0].completed, true);

  key('1');
  byId('mode-flowtime').click();
  at = new Date(2026, 11, 8, 23, 59, 40).getTime();
  key(' ');
  advance(10);
  key(' ');
  advance(30);
  key(' ');
  advance(10);
  byId('timer-finish').click();
  assert.equal(byId('timer-clock').textContent, '00:04');
  assert.equal(byId('interval-count').textContent, '2');
  const flow = tracker.loadState(storage).sessions.at(-1);
  assert.equal(flow.date, '2026-12-09');
  assert.equal(flow.durationSec, 20);
  assert.equal(flow.endedAt, new Date(at).toISOString());
  assert.ok(byId('markdown-preview').textContent.includes('| 考研数学 | 0.3 | 心流计时 | 完成 |'));

  instance.destroy();
  assert.equal(byId('channel-grid').children.length, 0);
  assert.equal(key('1').event.defaultPrevented, false);
});

test('v2.0: Zen mode, daily goal progress, 7-day canvas, and JSON backup import/export', async (t) => {
  const doc = loadDocument();
  const byId = (id) => doc.getElementById(id);
  const mixer = createMixerMock();
  const initial = new Map();
  const storage = { getItem: (key) => initial.get(key), setItem: (key, value) => initial.set(key, value) };
  const at = new Date(2026, 11, 8, 12).getTime();
  const instance = app.mount(doc, { mixer, now: () => at, storage, autoTick: false });
  t.after(() => instance.destroy());
  const key = (value, target = doc.body) => target.emit('keydown', { key: value });

  assert.match(doc.querySelectorAll('a.portal-link')[0].getAttribute('href'), /\.\.\/RayStudioHub\/index\.html/);
  key('3');
  key('z');
  assert.equal(doc.body.classList.contains('zen-mode'), true);
  assert.equal(byId('zen-toggle').getAttribute('aria-pressed'), 'true');
  assert.equal(byId('lab-1').hidden, false);
  byId('zen-toggle').click();
  assert.equal(doc.body.classList.contains('zen-mode'), false);

  const goalInput = byId('goal-input');
  goalInput.value = '150';
  goalInput.emit('change');
  assert.match(byId('goal-progress-text').textContent, /150 分钟/);
  assert.equal(tracker.loadState(storage).dailyGoalMinutes, 150);

  key('3');
  assert.ok(byId('weekly-canvas').context.calls.includes('fillRect'));
  byId('export-json').click();
  assert.equal(doc.download.name, 'focus-sanctuary-backup-2026-12-08.json');
  const downloaded = await (await fetch(doc.download.url)).text();
  assert.equal(instance.importBackupJson('{bad'), false);
  assert.match(byId('toast').textContent, /格式无效/);
  const payload = JSON.parse(downloaded);
  payload.dailyGoalMinutes = 90;
  payload.tasks = [tracker.createTask('导入后新任务', '算法训练')];
  assert.equal(instance.importBackupJson(JSON.stringify(payload)), true);
  assert.equal(tracker.loadState(storage).dailyGoalMinutes, 90);
  assert.match(byId('task-list').textContent, /导入后新任务/);
});
