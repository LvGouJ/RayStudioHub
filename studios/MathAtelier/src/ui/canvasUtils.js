(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};
  const colors = Object.freeze({
    bg: '#0E1117', surface: '#151A23', elevated: '#1C2331', border: '#2A3344',
    amber: '#F5B749', cyan: '#38BDF8', rose: '#FB7185', emerald: '#34D399',
    text: '#E6EDF3', muted: '#9AA8BC'
  });

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function format(value, digits = 3) {
    if (value === Infinity) return '∞';
    if (value === -Infinity) return '−∞';
    if (!Number.isFinite(value)) return '—';
    if (value !== 0 && (Math.abs(value) >= 1e6 || Math.abs(value) < 10 ** -digits)) {
      return value.toExponential(Math.max(0, digits - 1));
    }
    return String(Number(value.toFixed(digits)));
  }

  function createCanvas(canvas, onResize) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器无法创建 Canvas 2D 画布。');
    let width = 0;
    let height = 0;
    let ratio = 0;

    function resize() {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return false;
      const nextRatio = root.devicePixelRatio || 1;
      if (width === box.width && height === box.height && ratio === nextRatio) return false;
      width = box.width;
      height = box.height;
      ratio = nextRatio;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      if (onResize) onResize();
      return true;
    }

    const observer = typeof root.ResizeObserver === 'function' ? new root.ResizeObserver(resize) : null;
    if (observer) observer.observe(canvas);
    if (root.addEventListener) root.addEventListener('resize', resize);
    return {
      ctx,
      get width() { return width; },
      get height() { return height; },
      get pixelRatio() { return ratio; },
      resize,
      destroy() {
        if (observer) observer.disconnect();
        if (root.removeEventListener) root.removeEventListener('resize', resize);
      }
    };
  }

  function pointerPosition(canvas, event) {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function drawLine(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawArrow(ctx, x1, y1, x2, y2, head = 8) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length === 0) return;
    const size = Math.min(head, length * 0.55);
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.moveTo(x2 - size * Math.cos(angle - 0.55), y2 - size * Math.sin(angle - 0.55));
    ctx.lineTo(x2, y2);
    ctx.lineTo(x2 - size * Math.cos(angle + 0.55), y2 - size * Math.sin(angle + 0.55));
    ctx.stroke();
  }

  const api = { colors, clamp, format, createCanvas, pointerPosition, drawLine, drawArrow };
  namespace.canvasUtils = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
