(function (root) {
  'use strict';
  function transform(re, im, inverse) {
    const n = re.length;
    if (!n || (n & (n - 1)) || !im || im.length !== n) throw new RangeError('FFT 长度必须相等且为 2 的幂');
    if (!Array.from(re).concat(Array.from(im)).every(Number.isFinite)) throw new TypeError('FFT 需要有限数值');
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let size = 2; size <= n; size *= 2) {
      const angle = (inverse ? 2 : -2) * Math.PI / size;
      for (let start = 0; start < n; start += size) {
        for (let j = 0; j < size / 2; j++) {
          const c = Math.cos(angle * j), s = Math.sin(angle * j), a = start + j, b = a + size / 2;
          const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
    if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
    return { re, im };
  }
  function fft(re, im) { return transform(re, im, false); }
  function ifft(re, im) { return transform(re, im, true); }
  function magnitudeDb(re, im, normalize = true) {
    if (re.length !== im.length || !re.length) throw new RangeError('频谱长度不匹配');
    return Array.from({ length: re.length / 2 + 1 }, (_, k) => Math.max(-120, 20 * Math.log10(Math.max(1e-6, Math.hypot(re[k], im[k]) * (normalize ? ((k === 0 || k === re.length / 2) ? 1 : 2) / re.length : 1)))));
  }
  function prepareContour(points, count = 256) {
    if (!Array.isArray(points) || points.length < 2 || !points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) throw new RangeError('轮廓至少需要两个有限点');
    const p = points.slice();
    if (p[0].x !== p[p.length - 1].x || p[0].y !== p[p.length - 1].y) p.push(p[0]);
    const lengths = [0];
    for (let i = 1; i < p.length; i++) lengths.push(lengths[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y));
    const total = lengths[lengths.length - 1]; let j = 1;
    const sampled = Array.from({ length: count }, (_, k) => {
      const d = total * k / count;
      while (j < p.length - 1 && lengths[j] < d) j++;
      const t = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
      return { x: p[j - 1].x + t * (p[j].x - p[j - 1].x), y: p[j - 1].y + t * (p[j].y - p[j - 1].y) };
    });
    const mx = sampled.reduce((s, v) => s + v.x, 0) / count, my = sampled.reduce((s, v) => s + v.y, 0) / count;
    return sampled.map(v => ({ x: v.x - mx, y: v.y - my }));
  }
  function computeEpicycles(points) {
    const p = prepareContour(points), n = p.length;
    const { re, im } = fft(p.map(v => v.x), p.map(v => v.y));
    return re.map((v, k) => ({ freq: k > n / 2 ? k - n : k, amp: Math.hypot(v, im[k]) / n, phase: Math.atan2(im[k], v), re: v / n, im: im[k] / n })).sort((a, b) => b.amp - a.amp);
  }
  function closed(p) { return p.concat([{ ...p[0] }]); }
  const presetContours = {
    square: closed([{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 100, y: 100 }, { x: -100, y: 100 }]),
    star: closed(Array.from({ length: 10 }, (_, i) => ({ x: Math.cos(i * Math.PI / 5 - Math.PI / 2) * (i % 2 ? 48 : 120), y: Math.sin(i * Math.PI / 5 - Math.PI / 2) * (i % 2 ? 48 : 120) }))),
    heart: closed(Array.from({ length: 160 }, (_, i) => { const t = i * Math.PI / 80; return { x: 7 * Math.sin(t) ** 3 * 16, y: -7 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) }; })),
    ecg: closed([[-140, 35], [-90, 35], [-70, 10], [-50, 35], [-25, 35], [-12, 65], [0, -120], [18, 95], [33, 35], [65, 35], [90, 0], [115, 35], [140, 35], [140, 60], [-140, 60]].map(([x, y]) => ({ x, y }))),
    treble: closed([[-120, -90], [-40, -90], [-40, -20], [40, -90], [120, -90], [120, 90], [40, 90], [40, 20], [-40, 90], [-120, 90]].map(([x, y]) => ({ x, y })))
  };
  const api = { fft, ifft, magnitudeDb, prepareContour, computeEpicycles, presetContours };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
