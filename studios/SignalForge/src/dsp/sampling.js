(function (root) {
  'use strict';
  function aliasedFrequency(fSignal, fs) {
    if (!Number.isFinite(fSignal) || !Number.isFinite(fs) || fSignal < 0 || fs <= 0) throw new RangeError('无效采样参数');
    return { aliasedFreq: Math.abs(fSignal - Math.round(fSignal / fs) * fs), isAliased: fSignal > fs / 2, nyquistRate: fs / 2 };
  }
  function sampleSine({ fSignal = 18, fs = 24, duration = 1, amp = 1 } = {}) {
    aliasedFrequency(fSignal, fs);
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(amp)) throw new RangeError('无效时长或幅值');
    const value = t => amp * Math.sin(2 * Math.PI * fSignal * t);
    return { samples: Array.from({ length: Math.floor(duration * fs) + 1 }, (_, i) => ({ t: i / fs, value: value(i / fs) })), reference: Array.from({ length: 1001 }, (_, i) => ({ t: duration * i / 1000, value: value(duration * i / 1000) })) };
  }
  function sincReconstruct(samples, fs, evalTimes) {
    if (!Number.isFinite(fs) || fs <= 0) throw new RangeError('采样率必须为正');
    return Array.from(evalTimes, t => samples.reduce((sum, p) => { const x = (t - p.t) * fs; return sum + p.value * (Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)); }, 0));
  }
  const api = { aliasedFrequency, sampleSine, sincReconstruct };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
