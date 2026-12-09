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
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    scale: noop,
    translate: noop,
    setTransform: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    strokeText: noop,
    setLineDash: noop,
    measureText: (text) => ({ width: String(text).length * 7 })
  };
}

function createMockElement(tagName, doc) {
  const attrs = new Map();
  const listeners = new Map();
  const classSet = new Set();
  const element = {
    tagName: tagName.toUpperCase(),
    ownerDocument: doc,
    children: [],
    dataset: {},
    style: {},
    hidden: false,
    disabled: false,
    checked: false,
    tabIndex: 0,
    width: 640,
    height: 440,
    toDataURL: () => 'data:image/png;base64,MOCK',
    click() { this.dispatchEvent({ type: 'click', bubbles: true }); },
    remove() {},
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
        const opt = this.querySelector('option');
        return opt ? opt.value : '';
      }
      return this._value;
    },
    set value(v) { this._value = String(v); },
    get valueAsNumber() { return this._value === '' ? NaN : Number(this._value); },
    get textContent() { return this._text; },
    set textContent(v) { this._text = String(v); },
    get innerHTML() { return this._innerHTML; },
    set innerHTML(html) {
      this._innerHTML = String(html);
      this.children = parseSimpleHtml(this._innerHTML, doc, this);
    },
    setAttribute(name, val) {
      const key = String(name);
      const value = String(val);
      attrs.set(key, value);
      if (key.startsWith('data-')) {
        const prop = key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[prop] = value;
      }
      if (key === 'name') this.name = value;
      if (key === 'value') this._value = value;
      if (key === 'hidden') this.hidden = true;
    },
    getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
    hasAttribute(name) { return attrs.has(name); },
    append(...nodes) {
      for (const node of nodes) {
        node.parentElement = this;
        this.children.push(node);
      }
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (list) listeners.set(type, list.filter((f) => f !== fn));
    },
    dispatchEvent(event) {
      event.target = event.target || this;
      event.currentTarget = this;
      event.preventDefault = event.preventDefault || (() => { event.defaultPrevented = true; });
      for (const fn of listeners.get(event.type) || []) fn(event);
      if (this.parentElement && event.bubbles !== false) {
        this.parentElement.dispatchEvent(event);
      }
    },
    focus() { doc.activeElement = this; },
    setPointerCapture() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: 440, right: 640, bottom: 440 }; },
    getContext(kind) { return kind === '2d' ? createMockContext2D() : null; },
    matches(selector) { return matchSelector(this, selector); },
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
  return element;
}

function matchSingle(el, sel) {
  const s = sel.trim();
  if (!s) return false;
  if (s.startsWith('#')) return el.id === s.slice(1);
  if (s.startsWith('.')) return el.classList.contains(s.slice(1));
  const attrMatch = s.match(/^([a-zA-Z0-9_-]*)\[([^\]=]+)(?:="([^"]*)")?\]$/);
  if (attrMatch) {
    const [, tag, attr, val] = attrMatch;
    if (tag && el.tagName !== tag.toUpperCase()) return false;
    if (!el.hasAttribute(attr)) return false;
    return val === undefined || el.getAttribute(attr) === val;
  }
  return el.tagName === s.toUpperCase();
}

function matchSelector(el, selector) {
  return selector.split(',').some((part) => matchSingle(el, part));
}

function parseSimpleHtml(html, doc, parent) {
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

test('全应用在模拟 DOM 与 HiDPI Canvas 下挂载、切换五个实验室并响应快捷键', () => {
  const base = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  const scripts = Array.from(html.matchAll(/<script defer src="(src\/[^"]+)"/g), (m) => m[1]);

  const docListeners = new Map();
  const doc = {
    readyState: 'complete',
    hidden: false,
    activeElement: null,
    createElement: (tag) => createMockElement(tag, doc),
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchEvent: (event) => {
      event.preventDefault = event.preventDefault || (() => { event.defaultPrevented = true; });
      for (const fn of docListeners.get(event.type) || []) fn(event);
    },
    querySelectorAll: (sel) => doc.body.querySelectorAll(sel),
    getElementById: (id) => doc.body.querySelector('#' + id)
  };
  doc.body = createMockElement('body', doc);
  doc.body.innerHTML = `
    <div class="lab-tabs">
      <button id="tab-linalg" class="lab-tab" type="button" role="tab" aria-selected="true" data-lab="linalg"></button>
      <button id="tab-calculus" class="lab-tab" type="button" role="tab" aria-selected="false" data-lab="calculus"></button>
      <button id="tab-probability" class="lab-tab" type="button" role="tab" aria-selected="false" data-lab="probability"></button>
      <button id="tab-fourier" class="lab-tab" type="button" role="tab" aria-selected="false" data-lab="fourier"></button>
      <button id="tab-ode" class="lab-tab" type="button" role="tab" aria-selected="false" data-lab="ode"></button>
      <button id="tab-quiz" class="lab-tab" type="button" role="tab" aria-selected="false" data-lab="quiz"></button>
    </div>
    <button id="export-canvas" type="button"></button><span id="export-status"></span>
    <div id="laboratories"></div>`;

  const frames = [];
  const storeMap = new Map();
  const sandbox = {
    Math, Number, Array, Object, String, Boolean, Set, Map, JSON, RangeError, TypeError, Error,
    localStorage: { getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null), setItem: (k, v) => storeMap.set(k, String(v)) },
    devicePixelRatio: 2,
    matchMedia: () => ({ matches: false }),
    ResizeObserver: class { observe() {} disconnect() {} },
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (fn) => frames.push(fn),
    document: doc
  };
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  for (const script of scripts) {
    const filename = path.join(base, script);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), ctx, { filename });
  }

  assert.equal(doc.getElementById('laboratories').children.length, 6);
  assert.ok(frames.length >= 1);

  const tabs = doc.querySelectorAll('.lab-tab');
  for (let i = 0; i < tabs.length; i += 1) {
    tabs[i].dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(tabs[i].getAttribute('aria-selected'), 'true');
    frames[frames.length - 1]((i + 1) * 1000);
    frames[frames.length - 1]((i + 1) * 1000 + 16);
  }

  // Test keyboard switching (1-5), Space play/pause (not on button), and R reset
  for (const key of ['1', '2', '3', '4', '5']) {
    doc.dispatchEvent({ type: 'keydown', key, target: doc.body });
    assert.equal(tabs[Number(key) - 1].getAttribute('aria-selected'), 'true');
    frames[frames.length - 1](5000 + Number(key) * 20);
  }
  doc.dispatchEvent({ type: 'keydown', code: 'Space', key: ' ', target: doc.body });
  doc.dispatchEvent({ type: 'keydown', key: 'r', target: doc.body });

  // Verify Space on a focused button does NOT trigger global play/pause shortcut
  const focusedButton = createMockElement('button', doc);
  const spaceEvent = { type: 'keydown', code: 'Space', key: ' ', target: focusedButton, defaultPrevented: false };
  doc.dispatchEvent(spaceEvent);
  assert.equal(spaceEvent.defaultPrevented, false);

  // Verify ResizeObserver / resize works cleanly on all panels including Fourier
  const fourierPanel = doc.getElementById('panel-fourier');
  fourierPanel.querySelector('[data-mode="freehand"]').dispatchEvent({ type: 'click', bubbles: true });
  fourierPanel.querySelector('[data-shape="star"]').dispatchEvent({ type: 'click', bubbles: true });
  frames[frames.length - 1](6000);
  frames[frames.length - 1](6032);

  const odePanel = doc.getElementById('panel-ode');
  const system = odePanel.querySelector('#ode-system');
  const phase = odePanel.querySelector('.ode-phase');
  const diagram = odePanel.querySelector('.ode-diagram');
  const bifurcation = odePanel.querySelector('.ode-bifurcation');
  const metric = (name) => odePanel.querySelector(`[data-metric="${name}"]`).textContent;
  let milliseconds = 7000;
  function tick(count = 1) {
    for (let i = 0; i < count; i++) { milliseconds += 20; frames[frames.length - 1](milliseconds); }
  }
  function change(selector, value, type = 'change') {
    const input = odePanel.querySelector(selector);
    input.value = value; input.dispatchEvent({ type });
  }
  function click(selector) { odePanel.querySelector(selector).dispatchEvent({ type: 'click' }); }
  function drop() { phase.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, clientX: 500, clientY: 150 }); }
  function keyboard(key, code) { doc.dispatchEvent({ type: 'keydown', key, code, target: doc.body }); }

  keyboard('5'); tick();
  assert.equal(phase.width, 1280); assert.equal(phase.height, 880);
  assert.equal(diagram.width, 1280);
  assert.equal(bifurcation.hidden, false);
  assert.match(metric('type'), /稳定螺旋/);
  // The earlier Space shortcut paused the ODE lab; a dropped particle must stay
  // fixed until playback resumes, then its state must actually change.
  drop();
  const pausedState = metric('state');
  assert.match(metric('particles'), /9 \/ 9/);
  tick(3); assert.equal(metric('state'), pausedState);
  keyboard(' ', 'Space'); tick(10);
  assert.notEqual(metric('state'), pausedState);
  assert.match(metric('phase'), /运行/);
  keyboard(' ', 'Space');
  const frozen = metric('state'); tick(3); assert.equal(metric('state'), frozen);

  // Slider and diagram edits cross real classification boundaries and stay in sync.
  change('[data-param="linear-tr"]', 0, 'input');
  assert.match(metric('type'), /中心/);
  diagram.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 8, clientX: 100, clientY: 100 });
  diagram.dispatchEvent({ type: 'pointermove', pointerId: 8, clientX: 477, clientY: 315 });
  diagram.dispatchEvent({ type: 'pointerup', pointerId: 8 });
  assert.equal(odePanel.querySelector('[data-param="linear-tr"]').value, '2');
  assert.equal(odePanel.querySelector('[data-param="linear-det"]').value, '-1');
  assert.match(metric('type'), /鞍点/); tick();
  diagram.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 9, clientX: -100, clientY: -100 });
  diagram.dispatchEvent({ type: 'pointercancel', pointerId: 9 });
  diagram.dispatchEvent({ type: 'pointermove', pointerId: 9, clientX: 500, clientY: 400 });
  assert.equal(odePanel.querySelector('[data-param="linear-tr"]').value, '-4');
  assert.equal(odePanel.querySelector('[data-param="linear-det"]').value, '5');

  keyboard(' ', 'Space');
  for (const [mode, parameter, value] of [['pendulum', 'gamma', '0'], ['vanDerPol', 'mu', '4'], ['lotkaVolterra', 'alpha', '2'], ['linear', 'det', '0']]) {
    change('#ode-system', mode);
    assert.equal(bifurcation.hidden, mode !== 'linear');
    assert.equal(odePanel.querySelector(`[data-parameters="${mode}"]`).hidden, false);
    change(`[data-param="${mode}-${parameter}"]`, value, 'input');
    const seedCount = mode === 'lotkaVolterra' ? 6 : 8;
    assert.equal(metric('particles'), `${seedCount} / ${seedCount}`);
    drop();
    assert.equal(metric('particles'), `${seedCount + 1} / ${seedCount + 1}`);
    const start = metric('state'); tick(25);
    assert.notEqual(metric('state'), start);
    assert.doesNotMatch(metric('state'), /NaN|Infinity/);
    assert.ok(metric('eigen').length > 0);
  }
  assert.match(metric('type'), /退化/);
  change('#ode-trail', 'solid'); change('#ode-direction', '-1');
  tick(30); assert.match(metric('phase'), /反向/);
  for (const name of ['dx', 'dy']) {
    const checkbox = odePanel.querySelector(`.ode-null-${name}`);
    checkbox.checked = false; checkbox.dispatchEvent({ type: 'change' }); tick();
    checkbox.checked = true; checkbox.dispatchEvent({ type: 'change' }); tick();
  }
  change('[data-param="linear-tr"]', '0', 'input'); tick(); // dy/dt = 0 across the entire plane
  click('.ode-clear'); assert.equal(metric('particles'), '0 / 0');
  assert.equal(metric('state'), '—');
  for (let i = 0; i < 60; i++) drop();
  assert.equal(metric('particles'), '48 / 48'); tick(4);
  click('.ode-reset'); assert.equal(metric('particles'), '8 / 8');
  assert.match(metric('phase'), /t = 0$/);
  click('.ode-seed'); assert.equal(metric('particles'), '16 / 16');
  keyboard('r'); assert.equal(metric('particles'), '8 / 8');
  const trInput = odePanel.querySelector('[data-param="linear-tr"]');
  doc.dispatchEvent({ type: 'keydown', key: '1', target: trInput });
  assert.equal(tabs[4].getAttribute('aria-selected'), 'true');
  doc.dispatchEvent({ type: 'keydown', key: 'ArrowRight', target: tabs[4] });
  assert.equal(tabs[5].getAttribute('aria-selected'), 'true');
  doc.dispatchEvent({ type: 'keydown', key: 'ArrowRight', target: tabs[5] });
  assert.equal(tabs[0].getAttribute('aria-selected'), 'true');
  doc.dispatchEvent({ type: 'keydown', key: 'End', target: tabs[0] });
  assert.equal(tabs[5].getAttribute('aria-selected'), 'true'); tick();
  const quizPanel = doc.getElementById('panel-quiz');
  quizPanel.querySelector('.quiz-choice').dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(quizPanel.querySelector('[data-feedback]').hidden, false);
  const savedQuiz = JSON.parse(storeMap.get('math-atelier-quiz-v1'));
  assert.equal(savedQuiz.total, 1);
  doc.getElementById('export-canvas').dispatchEvent({ type: 'click', bubbles: true });
  assert.match(doc.getElementById('export-status').textContent, /mathatelier-quiz\.png/);
});
