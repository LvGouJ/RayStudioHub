'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createMockContext2D() {
  const noop = () => {};
  return {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    clearRect: noop,
    fillRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    setTransform: noop,
    dashCalls: [],
    setLineDash(values) { this.dashCalls.push([...values]); }
  };
}

function createMockElement(tagName, doc) {
  const attrs = new Map();
  const listeners = new Map();
  const classSet = new Set();
  const el = {
    tagName: tagName.toUpperCase(),
    ownerDocument: doc,
    children: [],
    options: [],
    dataset: {},
    style: {},
    hidden: false,
    disabled: false,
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
    add(opt) {
      opt.parentElement = this;
      this.options.push(opt);
      this.children.push(opt);
    },
    append(...nodes) {
      for (const n of nodes) {
        n.parentElement = this;
        this.children.push(n);
      }
    },
    replaceChildren(...nodes) {
      this.children = [];
      this.options = [];
      for (const n of nodes) {
        if (this.tagName === 'SELECT' && n.tagName === 'OPTION') this.options.push(n);
        this.append(n);
      }
    },
    remove() {},
    reset() {},
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (list) listeners.set(type, list.filter((f) => f !== fn));
    },
    set onclick(fn) { this._onclick = fn; },
    get onclick() { return this._onclick; },
    dispatchEvent(event) {
      event.target = event.target || this;
      event.currentTarget = this;
      event.preventDefault = event.preventDefault || (() => { event.defaultPrevented = true; });
      if (event.type === 'click' && this._onclick) this._onclick(event);
      for (const fn of listeners.get(event.type) || []) fn(event);
      if (this.parentElement && event.bubbles !== false) this.parentElement.dispatchEvent(event);
    },
    click() { this.dispatchEvent({ type: 'click', bubbles: true }); },
    focus() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: 360, right: 640, bottom: 360 }; },
    getContext(kind) { return kind === '2d' ? (this._ctx ||= createMockContext2D()) : null; },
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

test('全应用在模拟 DOM 与 Canvas 下挂载、切换四实验、解析自定义句并导出 Obsidian 笔记', () => {
  const base = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  const scripts = Array.from(html.matchAll(/<script defer src="(src\/[^"]+)"/g), (m) => m[1]);

  const docListeners = new Map();
  const doc = {
    readyState: 'complete',
    hidden: false,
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
    Math, Number, Array, Object, String, Boolean, Set, Map, Float32Array, Float64Array, Date, JSON,
    RangeError, TypeError, Error, Promise,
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
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    document: doc
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  for (const script of scripts) {
    const filename = path.join(base, script);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), ctx, { filename });
  }

  for (const key of ['1', '2', '3', '4']) {
    doc.dispatchEvent({ type: 'keydown', key, target: doc.body });
  }

  // Lab 2: custom sentence analysis + add card to deck
  const lab2 = doc.getElementById('lab-2');
  lab2.querySelector('[data-custom]').value = 'Could you send it over for a better look?';
  lab2.querySelector('[data-analyze]').click();
  assert.match(lab2.querySelector('[data-conn]').textContent, /识别到/);
  lab2.querySelector('[data-add]').click();
  assert.equal(doc.getElementById('toast').hidden, false);

  // Lab 3: offline demo contour
  doc.dispatchEvent({ type: 'keydown', key: '3', target: doc.body });
  const lab3 = doc.getElementById('lab-3');
  lab3.querySelector('[data-run-demo]').click();
  assert.match(lab3.querySelector('[data-median]').textContent, /Hz/);
  const target = lab3.querySelector('[data-target]');
  assert.ok(target);
  const context = lab3.querySelector('canvas').getContext('2d');
  for (const value of ['statement', 'question', 'steady']) {
    context.dashCalls.length = 0;
    target.value = value;
    target.dispatchEvent({ type: 'change' });
    assert.deepEqual(context.dashCalls[0], [6, 5]);
    assert.deepEqual(context.dashCalls.at(-1), []);
  }
  context.dashCalls.length = 0;
  target.value = 'none';
  target.dispatchEvent({ type: 'change' });
  assert.equal(context.dashCalls.length, 0);

  // Lab 4: flip & review card + verify Obsidian preview
  doc.dispatchEvent({ type: 'keydown', key: '4', target: doc.body });
  const lab4 = doc.getElementById('lab-4');
  lab4.querySelector('[data-flip]').click();
  assert.equal(lab4.querySelector('[data-card-back]').hidden, false);
  const ratingBtn = lab4.querySelector('[data-ratings]').children[2];
  ratingBtn.click();
  assert.match(lab4.querySelector('[data-md-preview]').textContent, /本次复习记录/);

  // Space on focused button should NOT trigger global play/pause
  const btn = createMockElement('button', doc);
  const spaceEvent = { type: 'keydown', code: 'Space', key: ' ', target: btn, defaultPrevented: false };
  doc.dispatchEvent(spaceEvent);
  assert.equal(spaceEvent.defaultPrevented, false);
});
