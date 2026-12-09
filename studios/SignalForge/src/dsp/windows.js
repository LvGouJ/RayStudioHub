(function (root) {
  'use strict';
  function createWindow(type, length) {
    if (!['rect', 'hann', 'hamming', 'blackman'].includes(type) || !Number.isInteger(length) || length < 1) throw new RangeError('无效窗类型或长度');
    return Array.from({ length }, (_, i) => {
      if (length === 1 || type === 'rect') return 1;
      const t = 2 * Math.PI * i / (length - 1);
      if (type === 'hann') return (1 - Math.cos(t)) / 2;
      if (type === 'hamming') return 0.54 - 0.46 * Math.cos(t);
      return 0.42 - 0.5 * Math.cos(t) + 0.08 * Math.cos(2 * t);
    });
  }
  function applyWindow(signal, window) {
    if (signal.length !== window.length) throw new RangeError('窗与信号长度不匹配');
    return Array.from(signal, (v, i) => v * window[i]);
  }
  function coherentGain(window) { return window.length ? window.reduce((s, v) => s + v, 0) / window.length : 0; }
  function synthesizeSignal({ length = 1024, sampleRate = 1024, f1 = 64, a1 = 1, f2 = 96, a2 = 0.5, noise = 0, seed = 42 } = {}) {
    if (!Number.isInteger(length) || length < 1 || !(sampleRate > 0) || ![f1, a1, f2, a2, noise, seed].every(Number.isFinite) || noise < 0) throw new RangeError('无效合成参数');
    let state = seed >>> 0;
    function random() { state = (1664525 * state + 1013904223) >>> 0; return (state + 1) / 4294967297; }
    return Array.from({ length }, (_, i) => a1 * Math.sin(2 * Math.PI * f1 * i / sampleRate) + a2 * Math.sin(2 * Math.PI * f2 * i / sampleRate) + noise * Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random()));
  }
  const api = { createWindow, applyWindow, coherentGain, synthesizeSignal };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
