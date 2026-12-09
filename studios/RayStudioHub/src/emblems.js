(function (root) {
  'use strict';
  function mount(canvas, studio) {
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return { destroy: function () {} };
    const doc = canvas.ownerDocument || root.document;
    const motion = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let frame = null;
    let destroyed = false;
    function strokeLine(points, color, width) {
      ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width || 1.4;
      points.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke();
    }
    function draw(time) {
      const bounds = canvas.getBoundingClientRect();
      const w = bounds.width || 380, h = bounds.height || 190;
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      const pixelW = Math.round(w * dpr), pixelH = Math.round(h * dpr);
      if (canvas.width !== pixelW || canvas.height !== pixelH) { canvas.width = pixelW; canvas.height = pixelH; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      ctx.save(); ctx.translate(w / 2, h / 2); const s = Math.min(w / 360, h / 180); ctx.scale(s, s);
      ctx.strokeStyle = studio.accent; ctx.fillStyle = studio.accent;
      const t = time / 2400;
      if (studio.id === 'math') {
        strokeLine([[-137, 0], [137, 0]], studio.accent + '40'); strokeLine([[0, -76], [0, 76]], studio.accent + '40');
        for (let k = 0; k < 7; k++) {
          const points = [];
          for (let i = 0; i <= 100; i++) { const a = i / 100 * Math.PI * 2; const twist = t * .22 + k * .22; points.push([108 * Math.cos(a) * Math.cos(twist) - 40 * Math.sin(a) * Math.sin(twist), 57 * Math.sin(a) * Math.cos(twist) + 40 * Math.cos(a) * Math.sin(twist)]); }
          ctx.globalAlpha = .35 + k * .08; strokeLine(points, studio.accent);
        }
      } else if (studio.id === 'prosody') {
        for (let j = 0; j < 5; j++) { const points = []; for (let x = -142; x <= 142; x += 2) { const envelope = Math.pow(Math.cos(x / 285 * Math.PI), 2); points.push([x, (Math.sin(x / 17 - t * 2 + j * .3) * 32 + Math.sin(x / 8 + t) * 12) * envelope + (j - 2) * 7]); } ctx.globalAlpha = 1 - j * .14; strokeLine(points, studio.accent, 1.5); }
      } else if (studio.id === 'scifig') {
        const colors = ['#243F50', '#326576', '#47908D', '#80AAA0', '#B0C0A0', '#D9C896', '#E3AD79', '#C87961'];
        colors.forEach(function (color, i) { ctx.save(); ctx.translate(-114 + i * 32, Math.sin(t + i * .48) * 8); ctx.rotate(-.17 + i * .045); ctx.fillStyle = color; ctx.fillRect(-13, -40, 27, 80); ctx.restore(); });
      } else if (studio.id === 'algo') {
        for (let y = -2; y <= 2; y++) for (let x = -4; x <= 4; x++) { ctx.globalAlpha = .24; ctx.beginPath(); ctx.arc(x * 28, y * 28, 2, 0, Math.PI * 2); ctx.fill(); }
        const points = [[-112, 56], [-84, 28], [-56, 28], [-28, 0], [0, 28], [28, 0], [56, -28], [84, -28], [112, -56]];
        ctx.globalAlpha = .9; strokeLine(points, studio.accent, 2);
        points.forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, Math.PI * 2); ctx.fill(); });
        const progress = (t * .65 % 1) * (points.length - 1), index = Math.floor(progress), f = progress - index;
        const a = points[index], b = points[Math.min(index + 1, points.length - 1)]; ctx.beginPath(); ctx.arc(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 8, 0, Math.PI * 2); ctx.stroke();
      } else if (studio.id === 'statlab') {
        strokeLine([[-132, 46], [132, 46]], studio.accent + '45', 1.2);
        const curve = [];
        for (let i = 0; i <= 60; i++) {
          const x = -126 + (i / 60) * 252, z = x / 42 + Math.sin(t) * 0.12;
          curve.push([x, 46 - 94 * Math.exp(-(z * z) / 2)]);
        }
        ctx.globalAlpha = 0.85; strokeLine(curve, studio.accent, 2);
        ctx.globalAlpha = 0.25;
        for (let i = 44; i <= 60; i += 2) { const p = curve[i]; ctx.fillRect(p[0] - 2, p[1], 4, 46 - p[1]); }
        ctx.globalAlpha = 0.85;
        [[-88, 22], [-56, 8], [-22, -10], [18, -22], [54, -36], [92, -48]].forEach(function (pt, idx) {
          ctx.beginPath(); ctx.arc(pt[0], pt[1] + Math.sin(t * 1.4 + idx) * 3, 3.2, 0, Math.PI * 2); ctx.fill();
        });
      } else if (studio.id === 'signalforge') {
        let cx = -74, cy = 0;
        [[32, 1], [15, 3], [8, 5]].forEach(function (pair, idx) {
          const r = pair[0], freq = pair[1], ang = t * 2.2 * freq + idx * 0.4;
          ctx.globalAlpha = 0.38; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.lineWidth = 1.2; ctx.stroke();
          const nx = cx + r * Math.cos(ang), ny = cy + r * Math.sin(ang);
          ctx.globalAlpha = 0.85; strokeLine([[cx, cy], [nx, ny]], studio.accent, 1.4);
          cx = nx; cy = ny;
        });
        const wave = [];
        for (let i = 0; i <= 56; i++) {
          const px = 2 + (i / 56) * 130, ph = t * 2.2 - i * 0.14;
          const py = 32 * Math.sin(ph) + 15 * Math.sin(3 * ph + 0.4) + 8 * Math.sin(5 * ph + 0.8);
          wave.push([px, py]);
        }
        ctx.globalAlpha = 0.45; strokeLine([[cx, cy], wave[0]], studio.accent, 1.1);
        ctx.globalAlpha = 0.9; strokeLine(wave, studio.accent, 1.8);
      } else if (studio.id === 'papercraft') {
        const widths = [196, 142, 224, 118, 176];
        widths.forEach(function (bw, idx) {
          const y = -48 + idx * 24, x = -114;
          ctx.globalAlpha = 0.24; ctx.fillRect(x, y - 4, 228, 7);
          ctx.globalAlpha = idx === 1 ? 0.55 : 0.85;
          const sway = idx % 2 ? Math.sin(t + idx) * 8 : Math.cos(t + idx) * 6;
          ctx.fillRect(x, y - 4, bw + sway, 7);
        });
        ctx.globalAlpha = 0.7; strokeLine([[-122, -62], [-122, 62]], studio.accent, 1.8);
      } else {
        for (let k = 0; k < 6; k++) { ctx.globalAlpha = .65 - k * .085; ctx.beginPath(); ctx.arc(0, 0, 20 + k * 9 + Math.sin(t) * (3 + k), 0, Math.PI * 2); ctx.lineWidth = k === 0 ? 2 : 1; ctx.stroke(); }
        ctx.globalAlpha = .7; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    function tick(time) { frame = null; if (destroyed || (doc && doc.hidden)) return; draw(motion && motion.matches ? 0 : time); if (!(motion && motion.matches) && root.requestAnimationFrame) frame = root.requestAnimationFrame(tick); }
    function restart() { if (frame !== null && root.cancelAnimationFrame) root.cancelAnimationFrame(frame); frame = null; if (!destroyed && !(doc && doc.hidden)) tick(0); }
    if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', restart);
    if (motion && motion.addEventListener) motion.addEventListener('change', restart);
    if (root.addEventListener) root.addEventListener('resize', restart);
    restart();
    return { destroy: function () { destroyed = true; if (frame !== null && root.cancelAnimationFrame) root.cancelAnimationFrame(frame); if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', restart); if (motion && motion.removeEventListener) motion.removeEventListener('change', restart); if (root.removeEventListener) root.removeEventListener('resize', restart); } };
  }
  const api = { mount: mount };
  globalThis.RayStudioHub = globalThis.RayStudioHub || {};
  globalThis.RayStudioHub.emblems = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})(globalThis);
