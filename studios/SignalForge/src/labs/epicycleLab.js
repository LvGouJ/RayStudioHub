(function (root) {
  'use strict';
  function createEpicycleLab() {
    const S = root.SignalForge, owner = S.scope(), doc = root.document;
    let main, bars, phase = 0, terms = [], trace = [], drawing = false, ink = [], revision = 0;
    function rebuild(points) { terms = S.computeEpicycles(points); phase = 0; trace = []; revision++; S.label('epi-count', terms.length + ' 个复数系数'); draw(); }
    function draw(dt = 0) {
      if (!main || !bars) return;
      const n = +S.value('harmonics'), c = main.ctx, scale = Math.min(main.width / 540, main.height / 390), cx = main.width / 2, cy = main.height / 2;
      S.label('harmonics-value', String(n)); S.grid(main, '复平面 / Re × Im · 拖动画布绘制闭合轮廓');
      let x = cx, y = cy;
      terms.slice(0, n).forEach(t => {
        const a = t.phase + t.freq * phase, nx = x + t.amp * Math.cos(a) * scale, ny = y + t.amp * Math.sin(a) * scale;
        c.strokeStyle = '#294b45'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, Math.max(0.01, t.amp * scale), 0, 2 * Math.PI); c.stroke();
        c.strokeStyle = '#92d9bd'; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny;
      });
      if (dt && !drawing) { phase += dt * 0.85; trace.push({ x, y }); if (trace.length > 600) trace.shift(); }
      c.strokeStyle = S.colors.green; c.lineWidth = 2; c.beginPath(); trace.forEach((p, i) => { if (!i) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); }); c.stroke();
      c.fillStyle = S.colors.amber; c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill();
      if (drawing) { c.strokeStyle = S.colors.amber; c.beginPath(); ink.forEach((p, i) => { const px = cx + p.x * scale, py = cy + p.y * scale; if (!i) c.moveTo(px, py); else c.lineTo(px, py); }); c.stroke(); }
      S.grid(bars, '主谐波幅值 / 按能量排序');
      const head = terms.slice(0, 16), max = head.length ? head[0].amp : 1;
      head.forEach((t, i) => { const bw = (bars.width - 60) / 16, height = t.amp / (max || 1) * (bars.height - 70); bars.ctx.fillStyle = i < n ? S.colors.green : '#29413c'; bars.ctx.fillRect(38 + i * bw, bars.height - 30 - height, bw * 0.6, height); bars.ctx.fillStyle = S.colors.text; bars.ctx.fillText(String(t.freq), 38 + i * bw, bars.height - 13); });
    }
    main = S.canvasSurface(doc.getElementById('epicycle-canvas'), owner, draw); bars = S.canvasSurface(doc.getElementById('harmonic-canvas'), owner, draw);
    function point(e) { const r = main.canvas.getBoundingClientRect(), scale = Math.min(main.width / 540, main.height / 390); return { x: (e.clientX - r.left - main.width / 2) / scale, y: (e.clientY - r.top - main.height / 2) / scale }; }
    let pointer = null;
    owner.on(main.canvas, 'pointerdown', e => { if (e.button !== undefined && e.button !== 0) return; e.preventDefault(); pointer = e.pointerId; drawing = true; ink = [point(e)]; if (main.canvas.setPointerCapture) main.canvas.setPointerCapture(e.pointerId); draw(); });
    owner.on(main.canvas, 'pointermove', e => { if (drawing && e.pointerId === pointer) { ink.push(point(e)); draw(); } });
    function finish(e) { if (!drawing || e.pointerId !== pointer) return; drawing = false; pointer = null; if (ink.length >= 2) rebuild(ink); else draw(); }
    owner.on(main.canvas, 'pointerup', finish); owner.on(main.canvas, 'pointercancel', finish);
    owner.on(doc.getElementById('contour'), 'input', () => rebuild(S.presetContours[S.value('contour')]));
    owner.on(doc.getElementById('harmonics'), 'input', () => { trace = []; draw(); });
    function reset() { doc.getElementById('contour').value = 'star'; doc.getElementById('harmonics').value = '32'; rebuild(S.presetContours.star); }
    reset();
    return { draw, reset, destroy: () => owner.destroy(), get revision() { return revision; } };
  }
  const api = { createEpicycleLab };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
