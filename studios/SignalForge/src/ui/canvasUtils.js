(function (root) {
  'use strict';
  const colors = { green: '#34d399', amber: '#fbbf24', blue: '#38bdf8', muted: '#42656b', text: '#8da3ac' };
  function scope() {
    const cleanups = [];
    return {
      on(target, name, fn, options) { target.addEventListener(name, fn, options); cleanups.push(() => target.removeEventListener(name, fn, options)); },
      add(fn) { cleanups.push(fn); },
      destroy() { cleanups.splice(0).reverse().forEach(fn => fn()); }
    };
  }
  function canvasSurface(canvas, owner, redraw) {
    const ctx = canvas.getContext('2d');
    const surface = { canvas, ctx, width: 600, height: 300 };
    function resize() {
      const rect = canvas.getBoundingClientRect(), ratio = Math.min(3, root.devicePixelRatio || 1);
      surface.width = Math.max(1, rect.width || 600); surface.height = Math.max(1, rect.height || 300);
      canvas.width = Math.round(surface.width * ratio); canvas.height = Math.round(surface.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (redraw) redraw();
    }
    owner.on(root, 'resize', resize);
    if (typeof root.ResizeObserver === 'function') { const observer = new root.ResizeObserver(resize); observer.observe(canvas); owner.add(() => observer.disconnect()); }
    resize(); return surface;
  }
  function grid(s, caption = '') {
    const { ctx: c, width: w, height: h } = s;
    c.clearRect(0, 0, w, h); c.fillStyle = '#0b1115'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#1a292f'; c.lineWidth = 1; c.beginPath();
    for (let x = 36; x < w; x += (w - 54) / 10) { c.moveTo(x, 24); c.lineTo(x, h - 30); }
    for (let y = 24; y <= h - 30; y += (h - 54) / 6) { c.moveTo(36, y); c.lineTo(w - 18, y); }
    c.stroke(); c.fillStyle = colors.text; c.font = '10px ui-monospace, monospace'; c.fillText(caption, 38, 15);
  }
  function line(s, data, color, min = -1, max = 1, dashed = false) {
    const c = s.ctx; c.strokeStyle = color; c.lineWidth = 1.6; c.setLineDash(dashed ? [5, 5] : []); c.beginPath();
    data.forEach((v, i) => { const x = 36 + i / Math.max(1, data.length - 1) * (s.width - 54), y = 24 + (max - v) / (max - min) * (s.height - 54); if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); });
    c.stroke(); c.setLineDash([]);
  }
  function axes(s, left, right, top, bottom) {
    const c = s.ctx; c.fillStyle = colors.text; c.font = '10px ui-monospace, monospace'; c.fillText(left, 36, s.height - 10); c.fillText(right, Math.max(40, s.width - 100), s.height - 10); c.fillText(top, 3, 30); c.fillText(bottom, 3, s.height - 31);
  }
  function animator(draw) {
    let id = null, running = false, last = null, dead = false;
    const request = root.requestAnimationFrame ? fn => root.requestAnimationFrame(fn) : fn => root.setTimeout(() => fn(Date.now()), 16);
    const cancel = root.cancelAnimationFrame ? n => root.cancelAnimationFrame(n) : n => root.clearTimeout(n);
    function tick(time) { id = null; if (!running || dead) return; const dt = last === null ? 0 : Math.min(0.05, (time - last) / 1000); last = time; draw(dt); id = request(tick); }
    return {
      setRunning(value) { if (dead) return; running = value; if (!value) { if (id !== null) cancel(id); id = null; last = null; } else if (id === null) id = request(tick); },
      destroy() { running = false; dead = true; if (id !== null) cancel(id); id = null; }
    };
  }
  function bindControls(owner, ids, update) { ids.forEach(id => owner.on(root.document.getElementById(id), 'input', update)); }
  function value(id) { return root.document.getElementById(id).value; }
  function label(id, text) { root.document.getElementById(id).textContent = text; }
  const api = { colors, scope, canvasSurface, grid, line, axes, animator, bindControls, value, label };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
