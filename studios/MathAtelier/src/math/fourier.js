(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};
  const TAU = 2 * Math.PI;

  function waveformTerms(waveform, count) {
    if (!['square', 'sawtooth', 'triangle'].includes(waveform)) {
      throw new RangeError('未知的傅里叶波形。');
    }
    if (!Number.isInteger(count) || count < 1) throw new RangeError('谐波数应为正整数。');

    // N counts the lowest nonzero harmonics, so the odd-only families use 1, 3, 5…
    return Array.from({ length: count }, (_, index) => {
      const odd = 2 * index + 1;
      const sign = index % 2 === 0 ? 1 : -1;
      if (waveform === 'square') return { frequency: odd, coefficient: 4 / (Math.PI * odd) };
      if (waveform === 'sawtooth') return { frequency: index + 1, coefficient: 2 * sign / (Math.PI * (index + 1)) };
      return { frequency: odd, coefficient: 8 * sign / (Math.PI ** 2 * odd ** 2) };
    });
  }

  function evaluateWaveform(terms, phase) {
    return terms.reduce((sum, term) => sum + term.coefficient * Math.sin(term.frequency * phase), 0);
  }

  function resampleClosedPath(points, count) {
    if (!Number.isInteger(count) || count < 1) throw new RangeError('重采样点数应为正整数。');
    if (!points.length) return [];
    if (points.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) {
      throw new TypeError('路径坐标应为有限数。');
    }
    const segments = [];
    let distance = 0;
    for (let i = 0; i < points.length; i++) {
      const from = points[i];
      const to = points[(i + 1) % points.length];
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length > 0) {
        distance += length;
        segments.push({ from, to, length, end: distance });
      }
    }
    if (distance === 0) return Array.from({ length: count }, () => ({ ...points[0] }));
    let index = 0;
    return Array.from({ length: count }, (_, i) => {
      const target = distance * (i / count);
      while (index < segments.length - 1 && target >= segments[index].end) index++;
      const { from, to, length, end } = segments[index];
      const fraction = 1 - (end - target) / length;
      return { x: from.x + fraction * (to.x - from.x), y: from.y + fraction * (to.y - from.y) };
    });
  }

  function dft(points) {
    const count = points.length;
    return points.map((_, k) => {
      const frequency = k > Math.floor(count / 2) ? k - count : k;
      let x = 0;
      let y = 0;
      for (let j = 0; j < count; j++) {
        const angle = TAU * frequency * j / count;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        x += points[j].x * cos + points[j].y * sin;
        y += points[j].y * cos - points[j].x * sin;
      }
      x /= count;
      y /= count;
      return { frequency, x, y, amplitude: Math.hypot(x, y), phase: Math.atan2(y, x) };
    });
  }

  function sortByAmplitude(terms) {
    return [...terms].sort((a, b) => b.amplitude - a.amplitude);
  }

  function reconstruct(terms, phase, count = terms.length) {
    let x = 0;
    let y = 0;
    for (let i = 0; i < Math.min(count, terms.length); i++) {
      const term = terms[i];
      const angle = term.frequency * phase;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      x += term.x * cos - term.y * sin;
      y += term.x * sin + term.y * cos;
    }
    return { x, y };
  }

  const api = { TAU, waveformTerms, evaluateWaveform, resampleClosedPath, dft, sortByAmplitude, reconstruct };
  namespace.fourier = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
