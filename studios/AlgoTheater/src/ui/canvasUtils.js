(function () {
  'use strict';
  const palette = { bg:'#0B1020', surface:'#131A2E', elevated:'#1B2540', border:'#29375B', cyan:'#38BDF8', gold:'#F59E0B', emerald:'#10B981', rose:'#F43F5E', text:'#F1F5F9', muted:'#94A3B8' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const format = (n, digits = 0) => Number.isFinite(n) ? n.toLocaleString('zh-CN', {maximumFractionDigits:digits}) : '—';
  function createCanvas(canvas, onResize) {
    const ctx = canvas.getContext('2d');
    const view = {canvas, ctx, width:0, height:0};
    function resize() {
      const rect = canvas.getBoundingClientRect();
      view.width = rect.width || 800; view.height = rect.height || 400;
      const ratio = globalThis.devicePixelRatio || 1;
      canvas.width = Math.round(view.width * ratio); canvas.height = Math.round(view.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (onResize) onResize(view);
    }
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (observer) observer.observe(canvas);
    else if (globalThis.addEventListener) globalThis.addEventListener('resize', resize);
    view.resize = resize;
    view.destroy = () => { if (observer) observer.disconnect(); else if (globalThis.removeEventListener) globalThis.removeEventListener('resize',resize); };
    resize(); return view;
  }
  function pointerPosition(event, canvas) { const r=canvas.getBoundingClientRect(); return {x:event.clientX-r.left,y:event.clientY-r.top}; }
  function drawLine(ctx, a, b, color = palette.cyan, width = 2) {ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
  const api={palette,clamp,format,createCanvas,pointerPosition,drawLine};
  globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.canvasUtils=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
})();
