'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
function environment(withObserver = false) {
  const elements = new Map(), targets = [], observers = [], frames = new Map(); let nextFrame = 0;
  class Target {
    constructor(tag = 'DIV') { this.tagName = tag.toUpperCase(); this.listeners = new Map(); this.attributes = {}; this.value = ''; this.textContent = ''; this.hidden = false; this.checked = false; this.isContentEditable = false; this.classList = { toggle() {} }; targets.push(this); }
    addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(fn); }
    removeEventListener(type, fn) { if (this.listeners.has(type)) this.listeners.get(type).delete(fn); }
    emit(type, data = {}) { const e = { target: this, key: '', preventDefault() { this.defaultPrevented = true; }, ...data }; for (const fn of this.listeners.get(type) || []) fn(e); return e; }
    setAttribute(key, value) { this.attributes[key] = value; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 600, height: 300 }; }
    setPointerCapture() {} focus() {} click() {} remove() {} append() {} closest() { return null; }
    toDataURL() { return 'data:image/png;base64,AA=='; }
    getContext() { return new Proxy({}, { get(obj, key) { if (!(key in obj)) obj[key] = () => {}; return obj[key]; } }); }
  }
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  for (const match of html.matchAll(/<(\w+)\b([^>]*\bid="([^"]+)"[^>]*)>/g)) {
    const el = new Target(match[1]); el.value = (match[2].match(/\bvalue="([^"]*)"/) || [null, ''])[1]; el.checked = /\bchecked\b/.test(match[2]); el.hidden = /\bhidden\b/.test(match[2]); elements.set(match[3], el);
  }
  for (const match of html.matchAll(/<select\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const options = Array.from(match[2].matchAll(/<option\b([^>]*)>/g)); const selected = options.find(m => /\bselected\b/.test(m[1])) || options[0]; elements.get(match[1]).value = selected[1].match(/value="([^"]*)"/)[1];
  }
  const doc = new Target(); doc.readyState = 'complete'; doc.body = new Target('BODY'); doc.createElement = tag => new Target(tag); doc.getElementById = id => { assert.ok(elements.has(id), '缺失 DOM #' + id); return elements.get(id); }; doc.querySelectorAll = selector => [0, 1, 2, 3].map(i => elements.get((selector === '[data-tab]' ? 'tab-' : 'panel-') + i));
  const win = new Target(); Object.assign(win, { document: doc, console, devicePixelRatio: 4, requestAnimationFrame(fn) { const id = ++nextFrame; frames.set(id, fn); return id; }, cancelAnimationFrame(id) { frames.delete(id); }, setTimeout() { throw new Error('原生 RAF 存在时不应创建计时器'); }, clearTimeout() {} });
  if (withObserver) win.ResizeObserver = class { constructor(fn) { this.fn = fn; this.disconnected = false; observers.push(this); } observe() {} disconnect() { this.disconnected = true; } };
  const context = vm.createContext(win);
  for (const match of html.matchAll(/<script defer src="([^"]+)"/g)) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', match[1]), 'utf8'), context, { filename: match[1] });
  return { app: win.SignalForge.app, win, doc, elements, frames, targets, observers, tick(time) { const pending = Array.from(frames.values()); frames.clear(); pending.forEach(fn => fn(time)); }, input(id, value) { const el = elements.get(id); el.value = String(value); el.emit('input'); }, key(key, target = doc, extra = {}) { return doc.emit('keydown', { key, code: key === ' ' ? 'Space' : '', target, ...extra }); } };
}
test('完整经典脚本挂载、四舱切换、键盘播放重置与焦点保护', () => {
  const e = environment(), app = e.app;
  assert.equal(app.labs.length, 4); assert.equal(app.active, 0); assert.equal(e.frames.size, 1);
  e.tick(10); e.tick(26); assert.equal(e.frames.size, 1);
  for (let i = 0; i < 4; i++) { e.elements.get('tab-' + i).emit('click'); assert.equal(app.active, i); assert.equal(e.elements.get('panel-' + i).hidden, false); assert.equal(e.elements.get('tab-' + i).attributes['aria-selected'], 'true'); for (let j = 0; j < 4; j++) if (j !== i) assert.equal(e.elements.get('panel-' + j).hidden, true); }
  for (let i = 1; i <= 4; i++) { e.key(String(i)); assert.equal(app.active, i - 1); }
  e.key('1'); const playing = app.playing; e.key(' '); assert.equal(app.playing, !playing); assert.equal(e.frames.size, 0); e.key(' '); assert.equal(e.frames.size, 1);
  e.input('harmonics', 3); e.key('R'); assert.equal(e.elements.get('harmonics').value, '32');
  for (const tag of ['input', 'select', 'textarea']) { const target = { tagName: tag.toUpperCase() }; e.key('4', target); assert.equal(app.active, 0); e.key(' ', target); assert.equal(app.playing, true); e.input('harmonics', 5); e.key('r', target); assert.equal(e.elements.get('harmonics').value, '5'); }
  for (const tag of ['button', 'a']) { const event = e.key(' ', { tagName: tag.toUpperCase() }); assert.equal(event.defaultPrevented, undefined); assert.equal(app.playing, true); }
  e.key('4', { tagName: 'DIV', isContentEditable: true }); assert.equal(app.active, 0);
  e.key('4', { tagName: 'SPAN', closest: () => ({}) }); assert.equal(app.active, 0);
  e.key('4', e.doc, { ctrlKey: true }); assert.equal(app.active, 0);
  e.elements.get('tab-0').emit('keydown', { key: 'ArrowRight' }); assert.equal(app.active, 1);
  app.destroy(); assert.equal(e.frames.size, 0);
});
test('手绘重算、全部参数更新、无 AudioContext 降级及彻底销毁', () => {
  const e = environment(true), app = e.app;
  const canvas = e.elements.get('epicycle-canvas'), previous = app.labs[0].revision;
  canvas.emit('pointerdown', { pointerId: 1, clientX: 140, clientY: 110, button: 0 });
  canvas.emit('pointermove', { pointerId: 1, clientX: 280, clientY: 220 }); canvas.emit('pointermove', { pointerId: 1, clientX: 400, clientY: 90 }); canvas.emit('pointerup', { pointerId: 1 }); assert.equal(app.labs[0].revision, previous + 1);
  e.input('contour', 'heart'); assert.equal(app.labs[0].revision, previous + 2);
  e.key('2'); const s = app.labs[1].revision; e.input('window', 'blackman'); e.input('f1', 85.5); e.input('snr', 20); assert.equal(app.labs[1].revision, s + 3); assert.match(e.elements.get('window-info').textContent, /−58 dB/); assert.match(e.elements.get('f1-value').textContent, /85.5/);
  e.elements.get('audio-toggle').emit('click'); assert.match(e.elements.get('audio-status').textContent, /不支持 Web Audio/);
  e.key('3'); const f = app.labs[2].revision; e.input('filter-type', 'notch'); e.input('fc', 240); e.input('q', 5); assert.equal(app.labs[2].revision, f + 3); assert.match(e.elements.get('stability').textContent, /系统稳定/);
  e.key('4'); const a = app.labs[3].revision; e.input('signal-f', 5); e.input('sample-fs', 24); assert.equal(app.labs[3].revision, a + 2); assert.equal(e.elements.get('alias-freq').textContent, '5.0 Hz'); assert.match(e.elements.get('alias-warning').textContent, /满足采样/);
  e.elements.get('alias-preset').emit('click'); assert.equal(e.elements.get('alias-freq').textContent, '6.0 Hz'); assert.match(e.elements.get('alias-warning').textContent, /混叠发生/);
  e.key('1'); e.elements.get('export-png').emit('click'); assert.match(e.elements.get('export-status').textContent, /signalforge-lab-1\.png/);
  e.doc.hidden = true; e.doc.emit('visibilitychange'); assert.equal(e.frames.size, 0); e.doc.hidden = false; e.doc.emit('visibilitychange'); assert.equal(e.frames.size, 1);
  assert.equal(e.elements.get('epicycle-canvas').width, 1800, 'DPR 上限 3');
  app.destroy(); app.destroy(); assert.equal(e.frames.size, 0); assert.ok(e.observers.every(o => o.disconnected));
  for (const t of e.targets) for (const listeners of t.listeners.values()) assert.equal(listeners.size, 0, '所有注册监听器均应移除');
  const active = app.active; e.key('4'); e.elements.get('tab-2').emit('click'); assert.equal(app.active, active);
});
