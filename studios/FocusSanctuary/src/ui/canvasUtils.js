(function (root) {
  'use strict';
  const palette = { bg: '#0F1412', surface: '#17201C', elevated: '#202C27', border: '#2E3E37', sage: '#74C69D', amber: '#E9C46A', blue: '#7CC6FE', coral: '#E76F51', text: '#EDF2EE', muted: '#9AA8A0' };
  function clamp(value, min, max) { return Math.min(max, Math.max(min, Number(value) || 0)); }
  function format(value, digits) { return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: digits === undefined ? 1 : digits }).format(Number(value) || 0); }
  function createCanvas(canvas, onResize) {
    const ctx = canvas.getContext('2d');
    const view = { canvas: canvas, ctx: ctx, width: 0, height: 0, dpr: 1, resize: resize, destroy: destroy };
    let observer;
    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      view.width = rect.width; view.height = rect.height;
      view.dpr = clamp(root.devicePixelRatio || 1, 1, 3);
      canvas.width = Math.round(view.width * view.dpr);
      canvas.height = Math.round(view.height * view.dpr);
      if (ctx) ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      if (onResize) onResize(view);
    }
    function destroy() {
      if (observer) observer.disconnect();
      if (root.removeEventListener) root.removeEventListener('resize', resize);
    }
    if (typeof root.ResizeObserver === 'function') { observer = new root.ResizeObserver(resize); observer.observe(canvas); }
    if (root.addEventListener) root.addEventListener('resize', resize);
    resize();
    return view;
  }
  const api = { createCanvas: createCanvas, palette: palette, clamp: clamp, format: format };
  root.FocusSanctuary = root.FocusSanctuary || {};
  root.FocusSanctuary.canvasUtils = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})(globalThis);
