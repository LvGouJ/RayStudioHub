(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};
  const math = typeof module !== 'undefined' && module.exports ? require('../math/fourier.js') : namespace.fourier;
  const ui = typeof module !== 'undefined' && module.exports ? require('../ui/canvasUtils.js') : namespace.canvasUtils;
  const { TAU } = math;
  const { colors, clamp, drawLine, pointerPosition, format } = ui;
  const pointCount = 128;
  const shapes = {
    heart: (t) => ({
      x: 0.045 * 16 * Math.sin(t) ** 3,
      y: 0.045 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2)
    }),
    star: (t) => {
      const vertex = Math.round(t * 10 / TAU);
      const angle = Math.PI / 2 + vertex * TAU / 10;
      const radius = vertex % 2 === 0 ? 0.84 : 0.38;
      return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
    },
    infinity: (t) => ({ x: 0.88 * Math.cos(t), y: 0.9 * Math.sin(t) * Math.cos(t) }),
    wave: (t) => ({
      x: 0.72 * Math.cos(t) + 0.13 * Math.cos(5 * t),
      y: 0.45 * Math.sin(t) + 0.23 * Math.sin(4 * t)
    })
  };

  function create({ stage, controls, metrics, intuition }) {
    stage.innerHTML = `
      <div class="stage-toolbar"><div class="segmented" aria-label="傅里叶实验模式">
        <button type="button" data-mode="waveform" aria-pressed="true">经典波形</button>
        <button type="button" data-mode="freehand" aria-pressed="false">手绘本轮重建</button>
      </div></div>
      <div class="canvas-frame"><canvas aria-label="傅里叶本轮与重建画布"></canvas></div>
      <div class="legend" data-legend="waveform">
        <span><i class="legend-key" style="--legend-color:#f5b749"></i>傅里叶部分和</span>
        <span><i class="legend-key" style="--legend-color:#9aa8bc"></i>目标波形（虚线）</span>
      </div>
      <div class="legend" data-legend="freehand" hidden>
        <span><i class="legend-key" style="--legend-color:#38bdf8"></i>原始路径</span>
        <span><i class="legend-key" style="--legend-color:#f5b749"></i>本轮重建</span>
      </div>
      <p class="stage-caption" data-status></p>`;
    controls.innerHTML = `
      <div class="control-group" data-options="waveform">
        <label class="field">目标波形 <select data-wave>
          <option value="square">方波</option><option value="sawtooth">锯齿波</option><option value="triangle">三角波</option>
        </select></label>
        <label class="field"><span>非零谐波数 N <output data-wave-count></output></span>
          <input type="range" min="1" max="40" value="8" data-harmonics></label>
      </div>
      <div class="control-group" data-options="freehand" hidden>
        <h4>闭合曲线预设</h4>
        <div class="button-row"><button type="button" data-shape="heart">心形</button>
          <button type="button" data-shape="star">五角星</button>
          <button type="button" data-shape="infinity">无穷大 ∞</button>
          <button type="button" data-shape="wave">音符波纹</button></div>
        <label class="field"><span>重建项数 N <output data-terms-count></output></span>
          <input type="range" min="1" max="128" value="24" data-terms></label>
        <p>按住鼠标或触屏划线，松开时自动闭合。预设曲线也可直接重建。</p>
      </div>
      <div class="control-group">
        <h4>动画</h4>
        <div class="button-row">
          <button class="primary" type="button" data-play>播放</button>
          <button type="button" data-reset>重播</button>
          <button type="button" data-clear hidden>清空画布</button>
        </div>
      </div>`;
    metrics.innerHTML = `
      <div class="metric-grid">
        <div class="metric"><span>周期进度</span><strong data-phase></strong></div>
        <div class="metric"><span data-measure-label></span><strong data-measure></strong></div>
        <div class="metric"><span data-detail-label></span><strong data-detail></strong></div>
      </div>`;
    intuition.innerHTML = `
      <p><strong>经典波形。</strong>每个本轮的半径是谐波振幅，角速度与频率成正比。纵坐标相加即可得到傅里叶部分和。方波和锯齿波的跳跃附近出现吉布斯现象。增加谐波会缩窄振铃区，极限过冲约为跳跃高度的 9%。</p>
      <p><strong>手绘重建。</strong>沿曲线按弧长等距取样，把平面点写成复数。离散傅里叶变换得到各本轮的频率、振幅和相位。保留全部项可以恢复所有采样点。</p>`;

    const canvas = stage.querySelector('canvas');
    const surface = ui.createCanvas(canvas, () => { dirty = true; });
    const { ctx } = surface;
    const status = stage.querySelector('[data-status]');
    const waveSelect = controls.querySelector('[data-wave]');
    const harmonics = controls.querySelector('[data-harmonics]');
    const termsInput = controls.querySelector('[data-terms]');
    const play = controls.querySelector('[data-play]');
    const phaseMetric = metrics.querySelector('[data-phase]');
    const measure = metrics.querySelector('[data-measure]');
    const detail = metrics.querySelector('[data-detail]');
    let mode = 'waveform';
    let playing = !root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let cycles = 0;
    let waveTerms;
    let inputPath = [];
    let dftTerms = [];
    let sampled = [];
    let selected = [];
    let reconstructed = [];
    let shapeName = '';
    let rms = NaN;
    let pointer = null;
    let dirty = true;

    function updateWave() {
      waveTerms = math.waveformTerms(waveSelect.value, Number(harmonics.value));
      controls.querySelector('[data-wave-count]').textContent = harmonics.value;
      dirty = true;
    }

    function updateTerms() {
      selected = dftTerms.slice(0, Number(termsInput.value));
      controls.querySelector('[data-terms-count]').textContent = termsInput.value;
      reconstructed = selected.length ? Array.from({ length: 513 }, (_, index) => (
        math.reconstruct(selected, TAU * index / 512)
      )) : [];
      rms = selected.length ? Math.hypot(...dftTerms.slice(selected.length).map((term) => term.amplitude)) : NaN;
      dirty = true;
    }

    function setPath(points, name = '') {
      shapeName = name;
      inputPath = points;
      sampled = math.resampleClosedPath(points, pointCount);
      dftTerms = math.sortByAmplitude(math.dft(sampled));
      controls.querySelectorAll('[data-shape]').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.shape === shapeName));
      });
      cycles = 0;
      updateTerms();
      updateStatus();
    }

    function preset(name) {
      const count = name === 'star' ? 10 : 300;
      setPath(Array.from({ length: count }, (_, index) => shapes[name](TAU * index / count)), name);
    }

    function updateStatus() {
      play.textContent = playing ? '暂停' : '播放';
      play.disabled = mode === 'freehand' && !selected.length;
      status.textContent = mode === 'waveform'
        ? '虚线标出目标波形。调高谐波数，观察间断处的局部振铃。'
        : selected.length ? '调整项数，观察路径细节如何随保留的频率增加。' : '在画布上拖动，画出一条闭合曲线。';
    }

    function setMode(next) {
      mode = next;
      cycles = 0;
      canvas.style.touchAction = mode === 'freehand' ? 'none' : 'pan-y';
      stage.querySelectorAll('[data-mode]').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
      });
      stage.querySelectorAll('[data-legend]').forEach((legend) => { legend.hidden = legend.dataset.legend !== mode; });
      controls.querySelectorAll('[data-options]').forEach((group) => { group.hidden = group.dataset.options !== mode; });
      controls.querySelector('[data-clear]').hidden = mode === 'waveform';
      dirty = true;
      updateStatus();
    }

    function text(message, x, y, color = colors.muted) {
      ctx.font = '12px "Microsoft YaHei UI", system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.fillText(message, x, y);
    }

    function circle(x, y, radius, color, fill = false) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      if (fill) {
        ctx.fillStyle = color;
        ctx.fill();
      } else {
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }

    function livePoint(x, y) {
      circle(x, y, 8, '#f5b74926', true);
      circle(x, y, 3.5, colors.amber, true);
    }

    function background() {
      const { width, height } = surface;
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#1e2838';
      ctx.lineWidth = 1;
      for (let x = 16.5; x < width; x += 24) drawLine(ctx, x, 0, x, height);
      for (let y = 16.5; y < height; y += 24) drawLine(ctx, 0, y, width, y);
    }

    function waveValue(phase) {
      const t = ((phase + Math.PI) % TAU + TAU) % TAU - Math.PI;
      if (waveSelect.value === 'square') return t >= 0 ? 1 : -1;
      if (waveSelect.value === 'sawtooth') return t / Math.PI;
      return 2 * Math.asin(Math.sin(t)) / Math.PI;
    }

    function drawWave(phase) {
      const { width, height } = surface;
      const stacked = width < 435;
      const divider = stacked ? height * 0.55 : width * 0.43;
      const originX = stacked ? width / 2 : divider * 0.49;
      const originY = stacked ? divider / 2 + 7 : height / 2;
      const waveX = stacked ? 18 : divider + 18;
      const waveY = stacked ? (divider + height) / 2 + 8 : originY;
      const waveWidth = width - waveX - 18;
      const chainEnvelope = waveTerms.reduce((sum, term) => sum + Math.abs(term.coefficient), 0);
      const circleRoom = stacked ? Math.min(width * 0.43, divider / 2 - 25) : Math.min(divider * 0.44, height / 2 - 27);
      const circleScale = Math.min(circleRoom / chainEnvelope, 64);
      const waveScale = Math.min(82, (stacked ? height - divider : height) / 3.6);
      ctx.strokeStyle = '#34425b';
      if (stacked) drawLine(ctx, 0, divider, width, divider);
      else drawLine(ctx, divider, 0, divider, height);
      drawLine(ctx, waveX, waveY, width - 18, waveY);
      text('旋转本轮', 14, 22);
      text('时域波形 · 最近一周期', waveX, stacked ? divider + 22 : 22);

      let x = originX;
      let y = originY;
      for (const { frequency, coefficient } of waveTerms) {
        const r = Math.abs(coefficient * circleScale);
        const nextX = x + coefficient * circleScale * Math.cos(frequency * phase);
        const nextY = y - coefficient * circleScale * Math.sin(frequency * phase);
        if (r > 1) circle(x, y, r, '#3b5973');
        ctx.strokeStyle = '#76acce';
        drawLine(ctx, x, y, nextX, nextY);
        x = nextX;
        y = nextY;
      }

      function plot(evaluate, stroke, dashed) {
        ctx.beginPath();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = dashed ? 1.3 : 2.2;
        ctx.setLineDash(dashed ? [4, 5] : []);
        const steps = Math.max(240, Math.ceil(waveWidth * 1.3));
        for (let i = 0; i <= steps; i++) {
          const px = waveX + waveWidth * i / steps;
          const py = waveY - evaluate(phase - TAU * i / steps) * waveScale;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
      }

      plot(waveValue, '#8291a7', true);
      plot((t) => math.evaluateWaveform(waveTerms, t), colors.amber, false);
      const value = math.evaluateWaveform(waveTerms, phase);
      const currentY = waveY - value * waveScale;
      ctx.strokeStyle = '#f5b74980';
      ctx.setLineDash([3, 5]);
      drawLine(ctx, x, y, waveX, currentY);
      ctx.setLineDash([]);
      livePoint(x, y);
      livePoint(waveX, currentY);
      return value;
    }

    function geometry() {
      return { x: surface.width / 2, y: surface.height / 2, scale: Math.min(surface.width, surface.height) * 0.42 };
    }

    function drawPath(points, origin, color, close = false) {
      if (!points.length) return;
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const x = origin.x + points[i].x * origin.scale;
        const y = origin.y - points[i].y * origin.scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      if (close) ctx.closePath();
      ctx.stroke();
    }

    function drawFreehand(phase) {
      const origin = geometry();
      text('复平面 · 闭合曲线', 14, 22);
      ctx.lineWidth = 1.5;
      drawPath(inputPath, origin, '#38bdf877', pointer === null);
      ctx.lineWidth = 1;
      if (pointer !== null || !selected.length) return;
      let x = origin.x;
      let y = origin.y;
      selected.forEach((term) => {
        const angle = term.frequency * phase + term.phase;
        const radius = term.amplitude * origin.scale;
        const nextX = x + radius * Math.cos(angle);
        const nextY = y - radius * Math.sin(angle);
        if (radius > 1) {
          if (term.frequency !== 0) circle(x, y, radius, '#3b5973');
          ctx.strokeStyle = '#76acce';
          drawLine(ctx, x, y, nextX, nextY);
        }
        x = nextX;
        y = nextY;
      });
      const trail = cycles >= 1 ? reconstructed : reconstructed.slice(0, 1 + Math.floor(cycles * 512));
      ctx.lineWidth = 2.2;
      drawPath(trail, origin, colors.amber);
      ctx.lineWidth = 1;
      livePoint(x, y);
    }

    function render(_time, dt) {
      const resized = surface.resize();
      if (playing && (mode === 'waveform' || selected.length)) {
        cycles += dt / (mode === 'waveform' ? 6 : 5);
        if (cycles >= 2) cycles -= 1;
        dirty = true;
      }
      if ((!dirty && !resized) || !surface.width) return;
      dirty = false;
      const phase = TAU * (cycles % 1);
      background();
      phaseMetric.textContent = format((cycles % 1) * 100, 1) + '%';
      if (mode === 'waveform') {
        const value = drawWave(phase);
        metrics.querySelector('[data-measure-label]').textContent = '部分和';
        metrics.querySelector('[data-detail-label]').textContent = '最高谐波次数';
        measure.textContent = format(value, 4);
        detail.textContent = waveTerms[waveTerms.length - 1].frequency;
      } else {
        drawFreehand(phase);
        metrics.querySelector('[data-measure-label]').textContent = '等距取样点数';
        metrics.querySelector('[data-detail-label]').textContent = '采样点重建均方根误差';
        measure.textContent = sampled.length;
        detail.textContent = format(rms, 4);
      }
    }

    function record(event) {
      const position = pointerPosition(canvas, event);
      const origin = geometry();
      const x = clamp(position.x, 0, surface.width);
      const y = clamp(position.y, 0, surface.height);
      const point = { x: (x - origin.x) / origin.scale, y: (origin.y - y) / origin.scale };
      const last = inputPath[inputPath.length - 1];
      if (!last || Math.hypot(last.x - point.x, last.y - point.y) * origin.scale >= 2) {
        inputPath.push(point);
        dirty = true;
      }
    }

    canvas.addEventListener('pointerdown', (event) => {
      if (mode !== 'freehand' || pointer !== null || event.button !== 0) return;
      pointer = event.pointerId;
      canvas.setPointerCapture(pointer);
      setPath([]);
      record(event);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (event.pointerId === pointer) record(event);
    });
    function finishPath(event) {
      if (event.pointerId !== pointer) return;
      if (event.type === 'pointerup') record(event);
      pointer = null;
      setPath(inputPath.length > 1 ? inputPath : []);
    }
    canvas.addEventListener('pointerup', finishPath);
    canvas.addEventListener('pointercancel', finishPath);
    canvas.addEventListener('lostpointercapture', finishPath);
    stage.querySelectorAll('[data-mode]').forEach((button) => {
      button.addEventListener('click', () => setMode(button.dataset.mode));
    });
    controls.querySelectorAll('[data-shape]').forEach((button) => {
      button.addEventListener('click', () => preset(button.dataset.shape));
    });
    waveSelect.addEventListener('change', updateWave);
    harmonics.addEventListener('input', updateWave);
    termsInput.addEventListener('input', updateTerms);
    function togglePlay() {
      if (mode === 'freehand' && !selected.length) return;
      playing = !playing;
      updateStatus();
    }
    play.addEventListener('click', togglePlay);
    controls.querySelector('[data-reset]').addEventListener('click', () => { cycles = 0; dirty = true; });
    controls.querySelector('[data-clear]').addEventListener('click', () => setPath([]));

    function reset() {
      if (mode === 'waveform') {
        waveSelect.value = 'square';
        harmonics.value = '8';
        updateWave();
      } else {
        termsInput.value = '24';
        preset('heart');
      }
      cycles = 0;
      playing = false;
      dirty = true;
      updateStatus();
    }

    updateWave();
    preset('heart');
    setMode(mode);
    return {
      render,
      togglePlay,
      reset,
      resize() {
        surface.resize();
        dirty = true;
      }
    };
  }

  const api = { create };
  namespace.fourierLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
