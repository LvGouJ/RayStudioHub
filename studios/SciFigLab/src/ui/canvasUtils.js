(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  const palette = Object.freeze({
    paper: '#F6F5F0',
    sheet: '#FFFFFF',
    panel: '#ECEAE2',
    line: '#D8D5CB',
    ink: '#16181D',
    muted: '#5C6370',
    cobalt: '#0F62FE',
    vermilion: '#D95F02',
    pass: '#1B9E77',
    danger: '#C92A2A'
  });

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const format = (v, digits = 2) => (Number.isFinite(v) ? Number(v.toFixed(digits)).toString() : '—');

  function pointerPosition(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function createCanvas(canvas, onResize) {
    const ctx = canvas.getContext('2d');
    const state = { ctx, width: 0, height: 0, resize, destroy };
    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height || !ctx) return false;
      const ratio = globalThis.devicePixelRatio || 1;
      const targetW = Math.max(1, Math.round(rect.width * ratio));
      const targetH = Math.max(1, Math.round(rect.height * ratio));
      if (canvas.width !== targetW || canvas.height !== targetH || state.width !== rect.width || state.height !== rect.height) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.setTransform(targetW / rect.width, 0, 0, targetH / rect.height, 0, 0);
        state.width = rect.width;
        state.height = rect.height;
        onResize?.(state);
        return true;
      }
      return false;
    }
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    globalThis.addEventListener?.('resize', resize);
    resize();
    function destroy() {
      observer?.disconnect();
      globalThis.removeEventListener?.('resize', resize);
    }
    return state;
  }

  function drawLine(ctx, x1, y1, x2, y2, color = palette.line, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function downloadCanvasPng(canvas, filename) {
    const doc = canvas.ownerDocument;
    const link = doc.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = filename;
    doc.body.append(link);
    link.click();
    link.remove();
  }

  const api = { palette, clamp, format, pointerPosition, createCanvas, drawLine, downloadCanvasPng };
  lab.canvasUtils = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
