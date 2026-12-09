'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = path.join(__dirname, '..');
const F = require('../src/dsp/fft');
const W = require('../src/dsp/windows');
const B = require('../src/dsp/filters');
const A = require('../src/dsp/sampling');
const scripts = ['dsp/fft', 'dsp/windows', 'dsp/filters', 'dsp/sampling', 'ui/canvasUtils', 'labs/epicycleLab', 'labs/spectrumLab', 'labs/filterLab', 'labs/aliasingLab', 'app'].map(s => 'src/' + s + '.js');
test('离线资源、经典脚本依赖顺序与 UMD 导出审计', () => {
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  for (const name of ['index.html', 'styles.css']) assert.doesNotMatch(fs.readFileSync(path.join(base, name), 'utf8'), /https?:\/\/|@import|type\s*=\s*["']module["']/i);
  assert.deepEqual(Array.from(html.matchAll(/<script defer src="([^"]+)"/g), m => m[1]), scripts);
  assert.doesNotMatch(html, /<script(?! defer src=)/);
  assert.match(html, /class="portal-link" href="\.\.\/RayStudioHub\/index.html"/);
  assert.match(html, /rel="icon" type="image\/svg\+xml" href="favicon.svg"/);
  scripts.forEach(file => { const source = fs.readFileSync(path.join(base, file), 'utf8'); assert.match(source, /root\.SignalForge/); assert.match(source, /globalThis/); assert.match(source, /if \(typeof module !== 'undefined' && module.exports\) module.exports = api;/); assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest|\bimport\s*\(/); });
});
test('复数 FFT/IFFT 往返与 Parseval 能量守恒', () => {
  for (const n of [1, 2, 8, 256, 1024]) {
    const re = Array.from({ length: n }, (_, i) => Math.sin(i * 0.37) + Math.cos(i * 0.13)), im = re.map((_, i) => Math.sin(i * 0.29));
    const energy = re.reduce((s, v, i) => s + v * v + im[i] * im[i], 0);
    const result = F.fft(re.slice(), im.slice());
    const spectralEnergy = result.re.reduce((s, v, i) => s + v * v + result.im[i] * result.im[i], 0) / n;
    assert.ok(Math.abs(spectralEnergy - energy) < 1e-10);
    const restored = F.ifft(result.re, result.im);
    assert.ok(Math.max(...re.map((v, i) => Math.hypot(v - restored.re[i], im[i] - restored.im[i]))) < 1e-10);
  }
  assert.throws(() => F.fft([1, 2, 3], [0, 0, 0]), RangeError);
  assert.throws(() => F.fft([], []), RangeError);
  assert.throws(() => F.fft([1, 2], [0]), RangeError);
  assert.throws(() => F.fft([Infinity], [0]), TypeError);
  assert.ok(F.magnitudeDb(Array(8).fill(0), Array(8).fill(0)).every(v => v === -120));
  const tone = F.fft(Array.from({ length: 128 }, (_, i) => Math.sin(2 * Math.PI * 8 * i / 128)), Array(128).fill(0));
  assert.ok(Math.abs(F.magnitudeDb(tone.re, tone.im)[8]) < 1e-10);
});
test('五种闭合轮廓：全部本轮重建 RMSE < 1e-8', () => {
  Object.values(F.presetContours).forEach(points => {
    assert.deepEqual(points[0], points[points.length - 1]);
    const prepared = F.prepareContour(points), terms = F.computeEpicycles(points);
    assert.equal(terms.length, 256); assert.ok(terms.every((v, i) => i === 0 || terms[i - 1].amp >= v.amp));
    let error = 0;
    prepared.forEach((p, i) => { const t = 2 * Math.PI * i / prepared.length; const z = terms.reduce((s, c) => ({ x: s.x + c.amp * Math.cos(c.freq * t + c.phase), y: s.y + c.amp * Math.sin(c.freq * t + c.phase) }), { x: 0, y: 0 }); error += (p.x - z.x) ** 2 + (p.y - z.y) ** 2; });
    assert.ok(Math.sqrt(error / prepared.length) < 1e-8);
  });
  assert.throws(() => F.computeEpicycles([]));
});
test('对称窗定义、相干增益与 Blackman 旁瓣抑制', () => {
  for (const type of ['rect', 'hann', 'hamming', 'blackman']) {
    for (const n of [1, 2, 17, 256]) { const w = W.createWindow(type, n); assert.ok(w.every((v, i) => Number.isFinite(v) && Math.abs(v - w[n - i - 1]) < 1e-12)); }
  }
  const hann = W.createWindow('hann', 256); assert.equal(hann[0], 0); assert.equal(hann[255], 0);
  assert.ok(Math.abs(W.coherentGain(hann) - 255 / 512) < 1e-14);
  const raw = W.synthesizeSignal({ length: 1024, f1: 64.5, a1: 1, f2: 0, a2: 0 });
  function leakage(type) { const w = W.createWindow(type, 1024), signal = W.applyWindow(raw, w).map(v => v / W.coherentGain(w)), out = F.fft(signal, Array(1024).fill(0)); return Math.max(...F.magnitudeDb(out.re, out.im).slice(74, 180)); }
  assert.ok(leakage('blackman') < leakage('rect') - 30);
  assert.deepEqual(W.synthesizeSignal({ noise: 0.1, seed: 99 }), W.synthesizeSignal({ noise: 0.1, seed: 99 }));
  assert.notDeepEqual(W.synthesizeSignal({ noise: 0.1, seed: 99 }), W.synthesizeSignal({ noise: 0.1, seed: 98 }));
  assert.throws(() => W.createWindow('bad', 10)); assert.throws(() => W.applyWindow([1], []));
});
test('RBJ 滤波器稳定性、DC/Nyquist、陷波及无状态污染', () => {
  for (const type of ['lowpass', 'highpass', 'bandpass', 'notch']) for (const fc of [10, 160, 1000]) for (const q of [0.1, 0.707, 15]) {
    const c = B.designBiquad({ type, fs: 2048, fc, q }), pz = B.polesAndZeros(c);
    assert.equal(pz.stable, true); assert.equal(pz.poles.length, 2); assert.equal(pz.zeros.length, 2); assert.ok(pz.poles.every(p => Math.hypot(p.re, p.im) < 1));
    const response = B.frequencyResponse(c, 2048, 200); assert.ok(response.every(p => Number.isFinite(p.db) && Number.isFinite(p.phaseRad)));
  }
  const low = B.designBiquad({ type: 'lowpass', fs: 2048, fc: 256, q: 0.707 }), response = B.frequencyResponse(low, 2048, 5, 'linear');
  assert.ok(Math.abs(response[0].db) < 1e-10); assert.ok(response[4].db <= -100);
  const notch = B.designBiquad({ type: 'notch', fs: 2048, fc: 256, q: 2 });
  assert.ok(B.frequencyResponse(notch, 2048, 5, 'linear')[1].db <= -100);
  const signal = Array.from({ length: 128 }, (_, i) => i === 0 ? 1 : 0), copy = signal.slice();
  assert.deepEqual(B.applyBiquad(signal, low), B.applyBiquad(signal, low)); assert.deepEqual(signal, copy);
  const out = B.applyBiquad(signal, low); assert.equal(out[0], low.b0); assert.ok(Math.abs(out[1] - (low.b1 - low.a1 * low.b0)) < 1e-14);
  assert.throws(() => B.designBiquad({ type: 'lowpass', fs: 100, fc: 50, q: 1 }));
});
test('混叠折叠与 sinc 插值的采样点、过采样精度', () => {
  assert.deepEqual(A.aliasedFrequency(18, 24), { aliasedFreq: 6, isAliased: true, nyquistRate: 12 });
  assert.equal(A.aliasedFrequency(5, 24).aliasedFreq, 5); assert.equal(A.aliasedFrequency(5, 24).isAliased, false);
  assert.equal(A.aliasedFrequency(72, 24).aliasedFreq, 0);
  const data = A.sampleSine({ fSignal: 5, fs: 100, duration: 1, amp: 0.7 });
  const atSamples = A.sincReconstruct(data.samples, 100, data.samples.map(p => p.t)); assert.ok(Math.max(...atSamples.map((v, i) => Math.abs(v - data.samples[i].value))) < 1e-12);
  const samples = Array.from({ length: 20001 }, (_, i) => { const t = (i - 10000) / 100; return { t, value: Math.sin(2 * Math.PI * 5 * t) }; });
  const times = Array.from({ length: 100 }, (_, i) => i / 113), out = A.sincReconstruct(samples, 100, times);
  const rmse = Math.sqrt(out.reduce((s, v, i) => s + (v - Math.sin(2 * Math.PI * 5 * times[i])) ** 2, 0) / out.length); assert.ok(rmse < 2e-4, '有限 sinc 截断 RMSE: ' + rmse);
  assert.throws(() => A.aliasedFrequency(1, 0));
});
