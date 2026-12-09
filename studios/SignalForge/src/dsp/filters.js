(function (root) {
  'use strict';
  function designBiquad({ type, fs, fc, q }) {
    if (!['lowpass', 'highpass', 'bandpass', 'notch'].includes(type) || ![fs, fc, q].every(Number.isFinite) || fs <= 0 || fc <= 0 || fc >= fs / 2 || q <= 0) throw new RangeError('滤波器参数超出范围');
    const w = 2 * Math.PI * fc / fs, c = Math.cos(w), alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha;
    let b;
    if (type === 'lowpass') b = [(1 - c) / 2, 1 - c, (1 - c) / 2];
    if (type === 'highpass') b = [(1 + c) / 2, -(1 + c), (1 + c) / 2];
    if (type === 'bandpass') b = [alpha, 0, -alpha];
    if (type === 'notch') b = [1, -2 * c, 1];
    return { b0: b[0] / a0, b1: b[1] / a0, b2: b[2] / a0, a1: -2 * c / a0, a2: (1 - alpha) / a0 };
  }
  function frequencyResponse(c, fs, numPoints = 512, scale = 'log') {
    if (!(fs > 0) || !Number.isInteger(numPoints) || numPoints < 2) throw new RangeError('无效响应参数');
    let previous = 0;
    return Array.from({ length: numPoints }, (_, i) => {
      const freq = scale === 'linear' ? fs / 2 * i / (numPoints - 1) : Math.exp(Math.log(Math.max(0.001, fs / 100000)) + i / (numPoints - 1) * Math.log(50000));
      const w = 2 * Math.PI * freq / fs;
      const nr = c.b0 + c.b1 * Math.cos(w) + c.b2 * Math.cos(2 * w), ni = -c.b1 * Math.sin(w) - c.b2 * Math.sin(2 * w);
      const dr = 1 + c.a1 * Math.cos(w) + c.a2 * Math.cos(2 * w), di = -c.a1 * Math.sin(w) - c.a2 * Math.sin(2 * w);
      let phaseRad = Math.atan2(ni, nr) - Math.atan2(di, dr);
      while (phaseRad - previous > Math.PI) phaseRad -= 2 * Math.PI;
      while (phaseRad - previous < -Math.PI) phaseRad += 2 * Math.PI;
      previous = phaseRad;
      return { freq, db: Math.max(-120, 20 * Math.log10(Math.max(1e-6, Math.hypot(nr, ni) / Math.hypot(dr, di)))), phaseRad };
    });
  }
  function roots(a, b, c) {
    if (Math.abs(a) < 1e-15) return Math.abs(b) < 1e-15 ? [] : [{ re: -c / b, im: 0 }];
    const d = b * b - 4 * a * c;
    return d >= 0 ? [{ re: (-b + Math.sqrt(d)) / (2 * a), im: 0 }, { re: (-b - Math.sqrt(d)) / (2 * a), im: 0 }] : [{ re: -b / (2 * a), im: Math.sqrt(-d) / (2 * a) }, { re: -b / (2 * a), im: -Math.sqrt(-d) / (2 * a) }];
  }
  function polesAndZeros(c) {
    const poles = roots(1, c.a1, c.a2), zeros = roots(c.b0, c.b1, c.b2);
    return { poles, zeros, stable: poles.every(v => Math.hypot(v.re, v.im) < 1) };
  }
  function applyBiquad(signal, c) {
    let s1 = 0, s2 = 0;
    return Array.from(signal, x => { const y = c.b0 * x + s1; s1 = c.b1 * x - c.a1 * y + s2; s2 = c.b2 * x - c.a2 * y; return y; });
  }
  const api = { designBiquad, frequencyResponse, polesAndZeros, applyBiquad };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
