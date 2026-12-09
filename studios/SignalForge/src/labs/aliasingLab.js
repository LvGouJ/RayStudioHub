(function (root) {
  'use strict';
  function createAliasingLab() {
    const S = root.SignalForge, owner = S.scope(), doc = root.document;
    let canvas, revision = 0;
    function draw() {
      if (!canvas) return;
      const f = +S.value('signal-f'), fs = +S.value('sample-fs'), info = S.aliasedFrequency(f, fs);
      S.label('signal-f-value', f + ' Hz'); S.label('sample-fs-value', fs + ' Hz'); S.label('alias-freq', info.aliasedFreq.toFixed(1) + ' Hz'); S.label('nyquist-value', info.nyquistRate.toFixed(1) + ' Hz');
      const warning = doc.getElementById('alias-warning'); warning.textContent = info.isAliased ? '混叠发生 · 采样点正在讲述另一条波形' : fs === 2 * f ? '临界采样 · 正弦初相位可能使全部样本为零' : '满足采样条件 · 原信号位于奈奎斯特带宽内'; warning.classList.toggle('warning', fs <= 2 * f);
      // 在显示区两侧各保留 3 秒采样，减轻有限 sinc 求和的边界误差。
      const samples = Array.from({ length: Math.floor(fs * 7) + 1 }, (_, i) => { const t = i / fs - 3; return { t, value: Math.sin(2 * Math.PI * f * t) }; });
      const times = Array.from({ length: 900 }, (_, i) => i / 899), reconstructed = S.sincReconstruct(samples, fs, times);
      S.grid(canvas, '时间 / 1 秒观察窗 · sinc 插值（有限样本近似）');
      S.line(canvas, times.map(t => Math.sin(2 * Math.PI * f * t)), S.colors.muted, -1.4, 1.4, true); S.line(canvas, reconstructed, S.colors.green, -1.4, 1.4);
      const c = canvas.ctx, y0 = 24 + (canvas.height - 54) / 2;
      samples.filter(p => p.t >= 0 && p.t <= 1).forEach(p => { const x = 36 + p.t * (canvas.width - 54), y = 24 + (1.4 - p.value) / 2.8 * (canvas.height - 54); c.strokeStyle = '#957931'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y); c.stroke(); c.fillStyle = S.colors.amber; c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill(); }); S.axes(canvas, '0 s', '1 s', '+1.4', '−1.4');
    }
    canvas = S.canvasSurface(doc.getElementById('alias-canvas'), owner, draw);
    S.bindControls(owner, ['signal-f', 'sample-fs'], () => { revision++; draw(); });
    owner.on(doc.getElementById('alias-preset'), 'click', () => { doc.getElementById('signal-f').value = '18'; doc.getElementById('sample-fs').value = '24'; revision++; draw(); });
    function reset() { doc.getElementById('signal-f').value = '18'; doc.getElementById('sample-fs').value = '24'; draw(); }
    reset(); return { draw, reset, destroy: () => owner.destroy(), get revision() { return revision; } };
  }
  const api = { createAliasingLab };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
