(() => {
  'use strict';
  const studio = globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};
  const palette = Object.freeze({ bg: '#111214', surface: '#191B1F', elevated: '#22252B', border: '#2F343E', amber: '#E8985E', sage: '#5BC09A', sky: '#60A5FA', coral: '#F07178', text: '#F2EFE9', muted: '#9BA3B0' });
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const format = (value, digits = 1) => Number.isFinite(value) ? value.toFixed(digits) : '—';
  function pointerPosition(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  function createCanvas(canvas, onResize) {
    const ctx = canvas.getContext('2d');
    const state = { ctx, width: 0, height: 0, resize, destroy };
    function resize() {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height || !ctx) return;
      const ratio = globalThis.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      Object.assign(state, { width, height }); onResize?.(state);
    }
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    globalThis.addEventListener?.('resize', resize);
    function destroy() { observer?.disconnect(); globalThis.removeEventListener?.('resize', resize); }
    resize();
    return state;
  }
  function drawLine(ctx, from, to, color, width = 1) {
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }
  function drawArrow(ctx, from, to, color, width = 1) {
    drawLine(ctx, from, to, color, width);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    for (const offset of [-0.5, 0.5]) drawLine(ctx, to, { x: to.x - 8 * Math.cos(angle + offset), y: to.y - 8 * Math.sin(angle + offset) }, color, width);
  }
  const api = { palette, clamp, format, pointerPosition, createCanvas, drawLine, drawArrow };
  studio.canvasUtils = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
