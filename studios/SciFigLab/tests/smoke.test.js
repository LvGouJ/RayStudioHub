'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMockContext2D() {
  const noop = () => {};
  const calls = { fillRect: [], drawImage: [] };
  return {
    calls,
    fillStyle: '#fff',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    save: noop,
    restore: noop,
    clearRect() { calls.fillRect = []; calls.drawImage = []; },
    fillRect(...args) { calls.fillRect.push({ args, color: this.fillStyle }); },
    strokeRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    rect: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    setTransform: noop,
    drawImage(...args) { calls.drawImage.push(args); },
    getImageData: (_x, _y, w, h) => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = i % 8 === 0 ? 15 : 255;
        data[i + 1] = i % 8 === 0 ? 98 : 255;
        data[i + 2] = i % 8 === 0 ? 254 : 255;
        data[i + 3] = 255;
      }
      return { data, width: w, height: h };
    },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: noop
  };
}

function createMockElement(tagName, doc) {
  const attrs = new Map();
  const listeners = new Map();
  const classSet = new Set();
  const context = createMockContext2D();
  const captured = new Set();
  const el = {
    tagName: tagName.toUpperCase(),
    ownerDocument: doc,
    children: [],
    options: [],
    dataset: {},
    style: {},
    hidden: false,
    disabled: false,
    checked: true,
    tabIndex: 0,
    width: 640,
    height: 360,
    _value: '',
    _text: '',
    _innerHTML: '',
    parentElement: null,
    get id() { return attrs.get('id') || ''; },
    set id(v) { attrs.set('id', String(v)); },
    get className() { return Array.from(classSet).join(' '); },
    set className(v) {
      classSet.clear();
      String(v).split(/\s+/).filter(Boolean).forEach((c) => classSet.add(c));
    },
    classList: {
      add: (...names) => names.forEach((n) => classSet.add(n)),
      remove: (...names) => names.forEach((n) => classSet.delete(n)),
      toggle: (n, force) => (force === undefined ? (classSet.has(n) ? (classSet.delete(n), false) : (classSet.add(n), true)) : (force ? (classSet.add(n), true) : (classSet.delete(n), false))),
      contains: (n) => classSet.has(n)
    },
    get value() {
      if (this.tagName === 'SELECT' && !this._value) {
        const opt = this.options[0] || this.querySelector('option');
        return opt ? opt.value : '';
      }
      return this._value;
    },
    set value(v) { this._value = String(v); },
    get textContent() { return this._text; },
    set textContent(v) { this._text = String(v); },
    get innerHTML() { return this._innerHTML; },
    set innerHTML(html) {
      this._innerHTML = String(html);
      this.children = parseHtml(this._innerHTML, doc, this);
    },
    setAttribute(name, val) {
      const k = String(name);
      const v = String(val);
      attrs.set(k, v);
      if (k.startsWith('data-')) {
        const prop = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[prop] = v;
      }
      if (k === 'value') this._value = v;
      if (k === 'hidden') this.hidden = true;
    },
    getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
    hasAttribute(name) { return attrs.has(name); },
    add(opt) { opt.parentElement = this; this.options.push(opt); this.children.push(opt); },
    append(...nodes) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } },
    replaceChildren(...nodes) {
      this.children = [];
      this.options = [];
      for (const n of nodes) {
        if (this.tagName === 'SELECT' && n.tagName === 'OPTION') this.options.push(n);
        this.append(n);
      }
    },
    remove() {},
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      event.target = event.target || this;
      event.currentTarget = this;
      event.preventDefault = event.preventDefault || (() => { event.defaultPrevented = true; });
      for (const fn of listeners.get(event.type) || []) fn(event);
      if (this.parentElement && event.bubbles !== false) this.parentElement.dispatchEvent(event);
    },
    click() { this.dispatchEvent({ type: 'click', bubbles: true }); },
    focus() {},
    setPointerCapture(id) { captured.add(id); },
    hasPointerCapture(id) { return captured.has(id); },
    releasePointerCapture(id) { captured.delete(id); },
    toDataURL: () => 'data:image/png;base64,MOCK',
    getBoundingClientRect() {
      let cur = this;
      while (cur) { if (cur.hidden) return { left: 0, top: 0, width: 0, height: 0 }; cur = cur.parentElement; }
      return this._rect || { left: 0, top: 0, width: 640, height: 360, right: 640, bottom: 360 };
    },
    getContext(kind) { return kind === '2d' ? context : null; },
    closest(selector) {
      let cur = this;
      while (cur) {
        if (matchSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (matchSelector(child, selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    }
  };
  return el;
}

function matchSingle(el, sel) {
  const s = sel.trim();
  if (!s) return false;
  if (s.startsWith('#')) return el.id === s.slice(1);
  if (s.startsWith('.')) return el.classList.contains(s.slice(1));
  const m = s.match(/^([a-zA-Z0-9_-]*)\[([^\]=]+)(?:="([^"]*)")?\]$/);
  if (m) {
    const [, tag, attr, val] = m;
    if (tag && el.tagName !== tag.toUpperCase()) return false;
    if (!el.hasAttribute(attr)) return false;
    return val === undefined || el.getAttribute(attr) === val;
  }
  return el.tagName === s.toUpperCase();
}

function matchSelector(el, selector) {
  return selector.split(',').some((part) => matchSingle(el, part));
}

function parseHtml(html, doc, parent) {
  const roots = [];
  const stack = [{ children: roots, el: parent }];
  const tagRe = /<\/?([a-zA-Z0-9]+)([^>]*)>/g;
  const voidTags = new Set(['input', 'br', 'hr', 'img', 'meta', 'link']);
  let match;
  while ((match = tagRe.exec(html)) !== null) {
    const full = match[0];
    const tag = match[1].toLowerCase();
    const rawAttrs = match[2];
    if (full.startsWith('</')) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const el = createMockElement(tag, doc);
    const attrRe = /([a-zA-Z0-9:-]+)(?:="([^"]*)")?/g;
    let am;
    while ((am = attrRe.exec(rawAttrs)) !== null) {
      const [, name, value] = am;
      if (name === 'class') el.className = value || '';
      else if (name === 'id') el.id = value || '';
      else el.setAttribute(name, value === undefined ? '' : value);
    }
    const top = stack[stack.length - 1];
    el.parentElement = top.el;
    top.children.push(el);
    if (!voidTags.has(tag) && !rawAttrs.endsWith('/')) {
      stack.push({ children: el.children, el });
    }
  }
  return roots;
}

test('HTML 按序加载所有 10 个经典脚本并完成 4 个工坊的全流程交互', () => {
  const base = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /<script[^>]*type=["']module/);
  const scripts = Array.from(html.matchAll(/<script defer src="(src\/[^"]+)"/g), (m) => m[1]);
  assert.equal(scripts.length, 10);

  const docListeners = new Map();
  const doc = {
    readyState: 'complete',
    createElement: (tag) => createMockElement(tag, doc),
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchEvent: (event) => {
      event.preventDefault = event.preventDefault || (() => { event.defaultPrevented = true; });
      for (const fn of docListeners.get(event.type) || []) fn(event);
    },
    getElementById: (id) => doc.body.querySelector('#' + id),
    querySelectorAll: (sel) => doc.body.querySelectorAll(sel)
  };
  doc.body = createMockElement('body', doc);
  doc.body.innerHTML = `
    <nav role="tablist">
      <button id="tab-1" role="tab"></button>
      <button id="tab-2" role="tab"></button>
      <button id="tab-3" role="tab"></button>
      <button id="tab-4" role="tab"></button>
    </nav>
    <section id="lab-1"></section>
    <section id="lab-2" hidden></section>
    <section id="lab-3" hidden></section>
    <section id="lab-4" hidden></section>
    <div id="toast" hidden></div>`;

  const sandbox = {
    Math, Number, Array, Object, String, Boolean, Set, Map, Uint8ClampedArray,
    RangeError, TypeError, Error,
    Option: function Option(text, value) {
      const opt = createMockElement('option', doc);
      opt.textContent = text;
      opt.value = value;
      return opt;
    },
    devicePixelRatio: 2,
    ResizeObserver: class { observe() {} disconnect() {} },
    addEventListener() {},
    removeEventListener() {},
    setTimeout: () => 1,
    clearTimeout() {},
    document: doc
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  for (const script of scripts) {
    const filename = path.join(base, script);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), ctx, { filename });
  }

  // Lab 1: switch code mode to Typst
  const lab1 = doc.getElementById('lab-1');
  lab1.querySelector('[data-code-tab="typst"]').click();
  assert.match(lab1.querySelector('[data-code]').textContent, /#figure\(/);

  // Lab 2: sync palette & check audit metrics
  doc.dispatchEvent({ type: 'keydown', key: '2', target: doc.body });
  const lab2 = doc.getElementById('lab-2');
  lab2.querySelector('[data-sync]').click();
  assert.equal(doc.getElementById('toast').hidden, false);

  // Lab 3: switch through all 4 audit cases
  doc.dispatchEvent({ type: 'keydown', key: '3', target: doc.body });
  const lab3 = doc.getElementById('lab-3');
  lab3.querySelector('[data-case="dynamiteVsBimodal"]').click();
  assert.match(lab3.querySelector('[data-case-title]').textContent, /炸药柱状图/);
  lab3.querySelector('[data-case="jetVsCividis"]').click();
  const auditCtx = lab3.querySelector('canvas').getContext('2d');
  const heatmapCells = () => auditCtx.calls.fillRect.filter(({ args }) => args[2] > 0 && args[2] < 4 && args[3] > 0 && args[3] < 4);
  const colored = heatmapCells();
  assert.equal(colored.length, 2 * 96 * 64);
  assert.ok(new Set(colored.map((c) => c.args[1])).size > 20, '必须采样二维网格');
  assert.ok(new Set(colored.map((c) => c.color)).size > 100);
  assert.notEqual(colored[0].color, colored[96 * 32].color, '同一 x 不同 y 应有变化');
  const grayToggle = lab3.querySelector('[data-controls]').querySelector('input');
  grayToggle.checked = true;
  grayToggle.dispatchEvent({ type: 'change' });
  const grayCells = heatmapCells();
  assert.equal(grayCells.length, colored.length);
  assert.ok(grayCells.every(({ color }) => color.slice(1, 3) === color.slice(3, 5) && color.slice(3, 5) === color.slice(5, 7)));
  assert.notDeepEqual(grayCells.map((c) => c.color), colored.map((c) => c.color));
  lab3.querySelector('[data-case="dualAxis"]').click();

  // Lab 4: inspector sample + mode switch + export
  doc.dispatchEvent({ type: 'keydown', key: '4', target: doc.body });
  const lab4 = doc.getElementById('lab-4');
  assert.ok(lab4.querySelector('[data-dom-swatches]').children.length >= 1);
  const inspectorCanvas = lab4.querySelector('canvas');
  const inspectorCtx = inspectorCanvas.getContext('2d');
  const slider = lab4.querySelector('[data-split]');
  const thumbnail = lab4.querySelector('[data-thumbnail]');
  const pointer = (type, x, id = 1, y = 180) => inspectorCanvas.dispatchEvent({ type, pointerId: id, clientX: x, clientY: y, button: 0 });
  assert.equal(thumbnail.checked, false);
  pointer('pointerdown', 320);
  assert.equal(inspectorCanvas.hasPointerCapture(1), true);
  pointer('pointermove', 450, 2);
  assert.equal(slider.value, '50', '忽略其他指针');
  pointer('pointermove', 450);
  assert.ok(Number(slider.value) > 70);
  assert.equal(lab4.querySelector('[data-split-out]').textContent, `${slider.value}%`);
  pointer('pointermove', 999);
  assert.equal(slider.value, '100');
  pointer('pointerup', -100);
  assert.equal(slider.value, '0');
  assert.equal(inspectorCanvas.hasPointerCapture(1), false);
  pointer('pointermove', 320);
  assert.equal(slider.value, '0');
  slider.value = '50';
  slider.dispatchEvent({ type: 'input' });
  const fullImageWidth = inspectorCtx.calls.drawImage[0][3];
  thumbnail.checked = true;
  thumbnail.dispatchEvent({ type: 'change' });
  const smallImage = inspectorCtx.calls.drawImage[0];
  assert.ok(Math.abs(smallImage[3] / fullImageWidth - 0.4) < 1e-9);
  assert.equal(smallImage[0].width, Math.round(smallImage[3]), '缩印必须先降低栅格分辨率');
  pointer('pointerdown', 320);
  pointer('pointermove', 350);
  assert.ok(Number(slider.value) > 60, '缩印模式仍按图像区域定位');
  pointer('pointercancel', 350);
  assert.equal(inspectorCanvas.hasPointerCapture(1), false);
  slider.value = '50';
  slider.dispatchEvent({ type: 'input' });
  pointer('pointerdown', 320);
  inspectorCanvas.releasePointerCapture(1);
  pointer('lostpointercapture', 320);
  pointer('pointermove', 500);
  assert.equal(slider.value, '50');
  pointer('pointerdown', 320);
  doc.dispatchEvent({ type: 'keydown', key: '1', target: doc.body });
  assert.equal(inspectorCanvas.hasPointerCapture(1), false, '离开标签释放指针');
  doc.dispatchEvent({ type: 'keydown', key: '4', target: doc.body });
  doc.dispatchEvent({ type: 'keydown', key: 'r', target: doc.body });
  assert.equal(thumbnail.checked, false);
  assert.equal(slider.value, '50');
  const mode = lab4.querySelector('[data-mode]');
  mode.value = 'grayscale';
  mode.dispatchEvent({ type: 'change' });
  lab4.querySelector('[data-export]').click();

  // All labs mount while hidden and resize correctly on reactivation at DPR=2.
  for (let i = 1; i <= 4; i += 1) {
    const panel = doc.getElementById(`lab-${i}`);
    const canvas = panel.querySelector('canvas');
    canvas._rect = { left: 40, top: 20, width: 800, height: 420 };
    doc.dispatchEvent({ type: 'keydown', key: String(i), target: doc.body });
    assert.equal(canvas.width, 1600);
    assert.equal(canvas.height, 840);
    const calls = canvas.getContext('2d').calls;
    assert.ok(calls.fillRect.length + calls.drawImage.length > 0, `工坊 ${i} 应重新绘制`);
  }
  // Offset canvas coordinates after resizing still map to the divider.
  pointer('pointerdown', 440, 1, 230);
  assert.equal(inspectorCanvas.hasPointerCapture(1), true);
  pointer('pointerup', 600, 1, 230);
  assert.ok(Number(slider.value) > 70);

  // Space on focused button should not trigger global toggle
  const btn = createMockElement('button', doc);
  const spaceEvent = { type: 'keydown', code: 'Space', key: ' ', target: btn, defaultPrevented: false };
  doc.dispatchEvent(spaceEvent);
  assert.equal(spaceEvent.defaultPrevented, false);

  // Test Layout PNG export, Palette auto-fix button, and Inspector 2x2 four-vision grid mode
  doc.dispatchEvent({ type: 'keydown', key: '1', target: doc.body });
  doc.getElementById('lab-1').querySelector('[data-export]').click();
  doc.dispatchEvent({ type: 'keydown', key: '2', target: doc.body });
  const presetSel = lab2.querySelector('[data-preset]');
  presetSel.value = 'jetBad';
  presetSel.dispatchEvent({ type: 'change' });
  lab2.querySelector('[data-fix]').click();
  doc.dispatchEvent({ type: 'keydown', key: '4', target: doc.body });
  lab4.querySelector('[data-view="quad"]').click();
  assert.ok(inspectorCanvas.getContext('2d').calls.drawImage.length > 0);
});
