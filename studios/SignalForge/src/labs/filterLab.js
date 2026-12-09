(function (root) {
  'use strict';
  function createFilterLab() {
    const S = root.SignalForge, owner = S.scope(), doc = root.document;
    let bode, zplane, wave, revision = 0;
    function draw() {
      if (!bode || !zplane || !wave) return;
      const fc = +S.value('fc'), q = +S.value('q'), coeffs = S.designBiquad({ type: S.value('filter-type'), fs: 2048, fc, q });
      S.label('fc-value', fc + ' Hz'); S.label('q-value', q.toFixed(2));
      const response = S.frequencyResponse(coeffs, 2048, 512);
      S.grid(bode, '幅频 dB / 绿 · 相频 rad / 蓝 · 对数频轴'); S.line(bode, response.map(p => Math.max(-72, Math.min(24, p.db))), S.colors.green, -72, 24); S.line(bode, response.map(p => p.phaseRad), S.colors.blue, -Math.PI * 2, Math.PI * 2); S.axes(bode, '0.02 Hz', '1024 Hz', '+24', '−72');
      bode.ctx.fillStyle = S.colors.blue; bode.ctx.fillText('+2π', bode.width - 28, 30); bode.ctx.fillText('−2π', bode.width - 28, bode.height - 31);
      S.grid(zplane, 'Z 平面 / ○ 零点 · × 极点');
      const c = zplane.ctx, cx = zplane.width / 2, cy = zplane.height / 2, radius = Math.min(zplane.width, zplane.height) * 0.32;
      c.strokeStyle = '#42656b'; c.beginPath(); c.arc(cx, cy, radius, 0, Math.PI * 2); c.moveTo(cx - radius * 1.2, cy); c.lineTo(cx + radius * 1.2, cy); c.moveTo(cx, cy - radius * 1.2); c.lineTo(cx, cy + radius * 1.2); c.stroke(); c.fillStyle = S.colors.text; c.fillText('1', cx + radius + 5, cy + 13); c.fillText('Im', cx + 5, cy - radius - 9); c.fillText('Re', cx + radius + 10, cy - 5);
      const roots = S.polesAndZeros(coeffs);
      roots.zeros.forEach(p => { c.strokeStyle = S.colors.blue; c.lineWidth = 2; c.beginPath(); c.arc(cx + p.re * radius, cy - p.im * radius, 5, 0, Math.PI * 2); c.stroke(); });
      roots.poles.forEach(p => { const x = cx + p.re * radius, y = cy - p.im * radius; c.strokeStyle = S.colors.amber; c.beginPath(); c.moveTo(x - 4, y - 4); c.lineTo(x + 4, y + 4); c.moveTo(x - 4, y + 4); c.lineTo(x + 4, y - 4); c.stroke(); });
      S.label('stability', (roots.stable ? '● 系统稳定' : '● 系统不稳定') + ' · 最大极点半径 ' + Math.max(...roots.poles.map(p => Math.hypot(p.re, p.im))).toFixed(5));
      const signal = Array.from({ length: 512 }, (_, i) => S.value('test-signal') === 'square' ? (Math.sin(2 * Math.PI * 32 * i / 2048) >= 0 ? 0.8 : -0.8) : 0.6 * Math.sin(2 * Math.PI * 40 * i / 2048) + 0.35 * Math.sin(2 * Math.PI * 260 * i / 2048) + 0.25 * Math.sin(2 * Math.PI * 700 * i / 2048));
      S.grid(wave, '时域 / 琥珀：输入 · 翡翠：输出（零初始状态）'); S.line(wave, signal, S.colors.amber, -1.8, 1.8); S.line(wave, S.applyBiquad(signal, coeffs), S.colors.green, -1.8, 1.8); S.axes(wave, '0 ms', '250 ms', '+1.8', '−1.8');
    }
    bode = S.canvasSurface(doc.getElementById('bode-canvas'), owner, draw); zplane = S.canvasSurface(doc.getElementById('z-canvas'), owner, draw); wave = S.canvasSurface(doc.getElementById('filter-time'), owner, draw);
    S.bindControls(owner, ['fc', 'q', 'filter-type', 'test-signal'], () => { revision++; draw(); });
    function reset() { Object.entries({ fc: 160, q: 0.707, 'filter-type': 'lowpass', 'test-signal': 'square' }).forEach(([id, v]) => { doc.getElementById(id).value = String(v); }); draw(); }
    reset(); return { draw, reset, destroy: () => owner.destroy(), get revision() { return revision; } };
  }
  const api = { createFilterLab };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
