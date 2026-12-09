(function () {
  'use strict';

  const namespace = globalThis.MathAtelier = globalThis.MathAtelier || {};
  const defaultWeights = [0.17, 0.3, 0.56, 0.84, 1, 0.79, 0.5, 0.24, 0.2, 0.38, 0.57, 0.45];
  const subdivisions = 40;

  function create({ stage, controls, metrics, intuition }) {
    const math = namespace.probability;
    const ui = namespace.canvasUtils;
    const { colors } = ui;
    let mode = 'clt';
    let base = 'exponential';
    let n = 5;
    let weights = defaultWeights.slice();
    let distribution;
    let theory;
    let histogram;
    let moments;
    let streaming = false;
    let trialCredit = 0;
    let brush = null;
    let hoverBar = -1;
    let alpha = 2;
    let beta = 2;
    let p = 0.64;
    let biasHidden = false;
    let heads = 0;
    let tails = 0;
    let model;
    let metricReadouts;
    let dirty = true;

    stage.innerHTML = `
      <div class="stage-toolbar">
        <div class="segmented" role="group" aria-label="概率实验模式">
          <button type="button" data-mode="clt">中心极限定理</button>
          <button type="button" data-mode="bayes">贝叶斯更新</button>
        </div>
      </div>
      <div class="canvas-frame"><canvas aria-label="概率分布图"></canvas></div>
      <div class="legend" aria-label="图例"></div>
      <p class="stage-caption"></p>`;
    const canvas = stage.querySelector('canvas');
    const legend = stage.querySelector('.legend');
    const caption = stage.querySelector('.stage-caption');
    const screen = ui.createCanvas(canvas, () => { dirty = true; });

    function display(value, digits = 3) {
      return ui.format(value, digits);
    }

    function legendKey(color, label, style = 'solid') {
      const stroke = style === 'solid' ? `--legend-color:${color}`
        : `background:none;border-top:2px ${style} ${color};height:0`;
      return `<span><i class="legend-key" aria-hidden="true" style="${stroke}"></i>${label}</span>`;
    }

    function resetTrials() {
      distribution = base === 'custom' ? math.customDistribution(weights) : math.distributions[base];
      theory = math.theoreticalMeanStats(distribution, n);
      const span = theory.sd > 0 ? 6 * theory.sd : 0.25;
      const min = base === 'exponential' ? Math.max(0, theory.mean - span) : theory.mean - span;
      histogram = math.createHistogram(min, theory.mean + span, subdivisions);
      moments = math.createMoments();
      trialCredit = 0;
      dirty = true;
    }

    function updateBayes() {
      const posterior = math.betaPosterior(alpha, beta, heads, tails);
      model = {
        posterior,
        curves: [
          { density: math.betaDensity(posterior.alpha, posterior.beta), shapes: [posterior.alpha, posterior.beta], color: colors.emerald, dash: [] },
          { density: math.betaDensity(alpha, beta), shapes: [alpha, beta], color: colors.amber, dash: [8, 5] },
          { density: math.betaDensity(heads + 1, tails + 1), shapes: [heads + 1, tails + 1], color: colors.cyan, dash: [2, 5] }
        ]
      };
      dirty = true;
    }

    function trials(count) {
      for (let i = 0; i < count; i += 1) {
        const mean = math.meanOfSamples(distribution, n);
        histogram.add(mean);
        moments.add(mean);
      }
      dirty = true;
    }

    function addFlips(headCount, tailCount) {
      heads += headCount;
      tails += tailCount;
      updateBayes();
    }

    function updateStreamButton() {
      const button = controls.querySelector('[data-stream]');
      if (button) {
        button.textContent = streaming ? '暂停自动抽样' : '自动抽样';
        button.setAttribute('aria-pressed', String(streaming));
      }
    }

    function range(name, label, value, min, max, step) {
      return `<label class="field"><span>${label} <output>${value}</output></span>
        <input type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}">
      </label>`;
    }

    function syncView() {
      for (const button of stage.querySelectorAll('[data-mode]')) {
        button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
      }
      if (mode === 'clt') {
        legend.innerHTML = legendKey(colors.amber, '样本均值直方图') +
          legendKey(colors.cyan, '理论正态近似') +
          (base === 'custom' ? legendKey(colors.emerald, '自定义权重') : '');
        controls.innerHTML = `
          <div class="control-group">
            <label class="field"><span>总体分布</span>
              <select name="base">
                <option value="uniform">均匀分布</option><option value="exponential">指数分布</option>
                <option value="bimodal">双峰 U 形</option><option value="custom">手绘离散分布</option>
              </select>
            </label>
            ${range('n', '每次抽取 n 个样本', n, 1, 50, 1)}
            ${base === 'custom' ? '<button type="button" data-weights>恢复默认权重</button>' : ''}
          </div>
          <div class="control-group">
            <div class="button-row">
              <button type="button" data-trials="1" aria-label="增加 1 次试验">+1</button>
              <button type="button" data-trials="100" aria-label="增加 100 次试验">+100</button>
              <button type="button" data-trials="1000" aria-label="增加 1000 次试验">+1000</button>
            </div>
            <div class="button-row">
              <button class="primary" type="button" data-stream>自动抽样</button>
              <button type="button" data-reset>重置</button>
            </div>
          </div>`;
        controls.querySelector('[name="base"]').value = base;
        canvas.setAttribute('aria-label', base === 'custom' ? '上部可拖绘离散分布，下部显示样本均值直方图' : '样本均值直方图和理论正态曲线');
        canvas.style.touchAction = base === 'custom' ? 'none' : 'pan-y';
        intuition.innerHTML = `<p>一次试验先从同一总体独立抽取 n 个样本，再记下它们的平均值。切换到偏斜的指数分布，比较 n = 1 和 n = 30 时均值直方图的形状。</p>
          <p>样本均值的均值仍为 μ，标准差为 σ/√n，偏度为总体偏度除以 √n。对均值为 1 的指数分布，取 n = 25，可直接得到均值 1、标准差 0.2、偏度 0.4。正态曲线给出的是大样本近似。</p>`;
        metrics.innerHTML = `
          <table style="width:100%;text-align:right;font-size:12px;font-variant-numeric:tabular-nums;margin-bottom:8px">
            <thead><tr><th scope="col" style="text-align:left">样本均值</th><th scope="col">实测</th><th scope="col">理论</th></tr></thead>
            <tbody>${['均值', '标准差', '偏度'].map((label) => `<tr><th scope="row" style="text-align:left;font-weight:400">${label}</th>
              <td data-value></td><td data-value></td></tr>`).join('')}</tbody>
          </table>
          <div class="metric-grid"><div class="metric"><span>累计试验</span><strong data-value></strong></div></div>`;
        updateStreamButton();
      } else {
        legend.innerHTML = legendKey(colors.amber, '先验', 'dashed') +
          legendKey(colors.cyan, '归一化似然', 'dotted') + legendKey(colors.emerald, '后验');
        controls.innerHTML = `
          <div class="control-group">
            ${range('alpha', '先验形状 α', alpha, 0.1, 20, 0.1)}
            ${range('beta', '先验形状 β', beta, 0.1, 20, 0.1)}
            <label><input name="biasHidden" type="checkbox" ${biasHidden ? 'checked' : ''}> 隐藏模拟硬币的真实概率</label>
            <div data-bias ${biasHidden ? 'hidden' : ''}>${range('p', '真实正面概率 p', p, 0, 1, 0.01)}</div>
          </div>
          <div class="control-group">
            <div class="button-row">
              <button class="primary" type="button" data-heads>正面 +1</button>
              <button type="button" data-tails>反面 +1</button>
            </div>
            <div class="button-row">
              <button type="button" data-flips="10" aria-label="模拟投掷 10 次">投掷 +10</button>
              <button type="button" data-flips="50" aria-label="模拟投掷 50 次">投掷 +50</button>
              <button type="button" data-reset>重置</button>
            </div>
          </div>`;
        canvas.setAttribute('aria-label', '正面概率的先验密度、归一化似然和后验密度');
        canvas.style.touchAction = 'pan-y';
        intuition.innerHTML = `<p>先验乘以似然，再归一化，就得到后验。Beta(α, β) 先验遇到 h 次正面、t 次反面，后验为 Beta(α + h, β + t)。</p>
          <p>以 Beta(2, 2) 为先验，看到 3 次正面、1 次反面后，后验为 Beta(5, 3)，均值为 5/8。MAP 取密度最高处。95% 等尾可信区间把后验概率的 2.5% 留在每侧。</p>`;
        metrics.innerHTML = `<div class="metric-grid">${['正面 / 反面', '后验均值', 'MAP 估计', '95% 可信区间']
          .map((label) => `<div class="metric"><span>${label}</span><strong data-value></strong></div>`).join('')}</div>`;
      }
      metricReadouts = metrics.querySelectorAll('[data-value]');
      dirty = true;
    }

    function updateMetrics() {
      let values;
      if (mode === 'clt') {
        const current = moments.stats();
        values = [current.mean, theory.mean, current.sd, theory.sd, current.skewness, theory.skewness]
          .map((value) => display(value));
        values.push(current.count.toLocaleString('zh-CN'));
        if (base === 'custom') {
          caption.textContent = hoverBar >= 0
            ? `取值 ${display(hoverBar / (weights.length - 1))} · 概率 ${display(100 * distribution.probabilities[hoverBar], 1)}%`
            : '在上方绘制各点的相对权重，抽样时会归一化。修改权重后重新累计试验。';
        } else {
          caption.textContent = current.count
            ? `每个柱高表示概率密度。${histogram.outside ? ` 有 ${histogram.outside} 次试验超出横轴显示范围，仍计入统计。` : ''}`
            : '点击试验按钮开始抽样。每次试验只记录这一组的样本均值。';
        }
      } else {
        const { mean, map, interval } = model.posterior;
        const modeLabel = map === 'all' ? '任意 p' : map.map((value) => display(value)).join('、');
        values = [`${heads} / ${tails}`, display(mean), modeLabel, `[${display(interval[0])}, ${display(interval[1])}]`];
        caption.textContent = '绿色底带表示 95% 等尾后验可信区间。' +
          (alpha < 1 || beta < 1 ? ' 边界处的发散密度延伸至图顶。' : '');
      }
      metricReadouts.forEach((element, i) => {
        if (element.textContent !== values[i]) element.textContent = values[i];
      });
    }

    function plotBox(top = 30) {
      const left = screen.width < 420 ? 48 : 54;
      const right = screen.width - 18;
      const bottom = screen.height - 39;
      return { left, right, top, bottom, width: right - left, height: bottom - top };
    }

    function pmfBox() {
      const box = plotBox(32);
      box.bottom = Math.min(143, screen.height * 0.38);
      box.height = box.bottom - box.top;
      return box;
    }

    function drawPmf(ctx, box) {
      const stride = box.width / weights.length;
      ctx.fillStyle = colors.muted;
      ctx.textAlign = 'left';
      ctx.fillText('手绘相对权重', box.left, box.top - 12);
      ctx.strokeStyle = colors.border;
      for (const fraction of [0, 0.5, 1]) {
        const y = box.bottom - fraction * box.height;
        ui.drawLine(ctx, box.left, y, box.right, y);
      }
      weights.forEach((weight, i) => {
        const x = box.left + (i + 0.12) * stride;
        const height = weight * box.height;
        ctx.fillStyle = i === hoverBar ? colors.text : colors.emerald;
        ctx.globalAlpha = i === hoverBar ? 0.92 : 0.57;
        ctx.fillRect(x, box.bottom - height, stride * 0.76, height);
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.muted;
      ctx.textAlign = 'center';
      ctx.fillText('0', box.left + stride * 0.5, box.bottom + 15);
      ctx.fillText('1', box.right - stride * 0.5, box.bottom + 15);
    }

    function axes(ctx, box, min, max, yMax, xLabel) {
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = colors.border;
      ctx.fillStyle = colors.muted;
      for (let i = 0; i <= 4; i += 1) {
        const x = box.left + i * box.width / 4;
        const y = box.bottom - i * box.height / 4;
        ui.drawLine(ctx, x, box.top, x, box.bottom);
        ui.drawLine(ctx, box.left, y, box.right, y);
        ctx.textAlign = 'center';
        ctx.fillText(display(min + (max - min) * i / 4, 2), x, box.bottom + 16);
        ctx.textAlign = 'right';
        ctx.fillText(display(yMax * i / 4, yMax < 2 ? 2 : 1), box.left - 7, y + 4);
      }
      ctx.textAlign = 'left';
      ctx.fillText('概率密度', box.left, box.top - 11);
      ctx.textAlign = 'right';
      ctx.fillText(xLabel, box.right, box.bottom + 32);
    }

    function clipPlot(ctx, box) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.left, box.top, box.width, box.height);
      ctx.clip();
    }

    function drawClt(ctx) {
      const custom = base === 'custom';
      const editor = pmfBox();
      if (custom) drawPmf(ctx, editor);
      const box = plotBox(custom ? editor.bottom + 53 : 30);
      if (box.height < 10) return;
      const { min, max } = histogram;
      const heights = histogram.densities();
      const peak = theory.sd ? math.normalPdf(theory.mean, theory.mean, theory.sd) : 1;
      const yMax = 1.12 * Math.max(peak, ...heights);
      axes(ctx, box, min, max, yMax, '样本均值 x̄');
      clipPlot(ctx, box);
      const stride = box.width / heights.length;
      ctx.fillStyle = colors.amber;
      ctx.globalAlpha = 0.72;
      heights.forEach((density, i) => {
        const height = density / yMax * box.height;
        ctx.fillRect(box.left + i * stride + 0.6, box.bottom - height, Math.max(0, stride - 1.2), height);
      });
      ctx.globalAlpha = 1;
      ctx.strokeStyle = colors.cyan;
      ctx.lineWidth = 2.25;
      if (theory.sd > 0) {
        ctx.beginPath();
        for (let i = 0; i <= 256; i += 1) {
          const x = min + (max - min) * i / 256;
          const y = math.normalPdf(x, theory.mean, theory.sd) / yMax * box.height;
          ctx.lineTo(box.left + box.width * i / 256, box.bottom - y);
        }
        ctx.stroke();
      } else {
        const x = box.left + (theory.mean - min) / (max - min) * box.width;
        ctx.setLineDash([5, 4]);
        ui.drawLine(ctx, x, box.top + 10, x, box.bottom);
        ctx.setLineDash([]);
        ctx.fillStyle = colors.cyan;
        ctx.textAlign = 'left';
        ctx.fillText('方差为 0，概率集中在一点', x + 7, box.top + 18);
      }
      ctx.restore();
    }

    function drawBayes(ctx) {
      const box = plotBox();
      if (box.height < 10) return;
      const [lower, upper] = model.posterior.interval;
      const resolution = Math.max(256, Math.ceil(box.width));
      const edge = 1 / (2 * resolution);
      const locations = Array.from({ length: resolution + 1 }, (_, i) => i / resolution);
      const candidates = [edge, 1 - edge, model.posterior.mean, lower, upper];
      for (const curve of model.curves) {
        const modes = math.betaMap(...curve.shapes);
        if (modes !== 'all') candidates.push(...modes.filter((x) => x > 0 && x < 1));
      }
      locations.push(...candidates);
      locations.sort((a, b) => a - b);
      const peak = Math.max(1, ...model.curves.flatMap(({ density, shapes }) => {
        const leftBound = shapes[0] < 1 ? edge : 0;
        const rightBound = shapes[1] < 1 ? 1 - edge : 1;
        return [leftBound, rightBound, ...candidates]
          .map((x) => density(ui.clamp(x, leftBound, rightBound)));
      }));
      const yMax = peak * 1.12;
      axes(ctx, box, 0, 1, yMax, '正面概率 p');
      clipPlot(ctx, box);
      ctx.fillStyle = colors.emerald;
      ctx.globalAlpha = 0.09;
      ctx.fillRect(box.left + lower * box.width, box.top, (upper - lower) * box.width, box.height);
      ctx.globalAlpha = 1;
      for (const [index, curve] of model.curves.entries()) {
        ctx.beginPath();
        for (const x of locations) {
          const y = Math.min(yMax * 2, curve.density(x));
          ctx.lineTo(box.left + x * box.width, box.bottom - y / yMax * box.height);
        }
        ctx.strokeStyle = curve.color;
        ctx.setLineDash(curve.dash);
        ctx.lineWidth = index === 0 ? 2.3 : 1.7;
        ctx.stroke();
        if (index === 0) {
          ctx.lineTo(box.right, box.bottom);
          ctx.lineTo(box.left, box.bottom);
          ctx.closePath();
          ctx.fillStyle = curve.color;
          ctx.globalAlpha = 0.22;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }

    function draw() {
      const { ctx, width, height } = screen;
      if (width < 100 || height < 100) return;
      ctx.clearRect(0, 0, width, height);
      ctx.font = '12px system-ui, "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (mode === 'clt') drawClt(ctx);
      else drawBayes(ctx);
    }

    function togglePlay() {
      if (mode !== 'clt') return;
      streaming = !streaming;
      trialCredit = 0;
      updateStreamButton();
    }

    function reset() {
      if (mode === 'clt') {
        streaming = false;
        resetTrials();
        updateStreamButton();
      } else {
        heads = 0;
        tails = 0;
        updateBayes();
      }
    }

    function render(_time, dt) {
      if (mode === 'clt' && streaming) {
        trialCredit += dt * 320;
        const next = Math.floor(trialCredit);
        if (next > 0) {
          trialCredit -= next;
          trials(next);
        }
      }
      if (dirty) {
        updateMetrics();
        draw();
        dirty = false;
      }
    }

    stage.querySelector('.segmented').addEventListener('click', (event) => {
      const next = event.target.closest('[data-mode]')?.dataset.mode;
      if (next && next !== mode) {
        mode = next;
        streaming = false;
        brush = null;
        syncView();
      }
    });

    controls.addEventListener('input', (event) => {
      const input = event.target;
      const value = Number(input.value);
      if (input.name === 'n') {
        n = value;
        resetTrials();
      } else if (input.name === 'alpha' || input.name === 'beta') {
        if (input.name === 'alpha') alpha = value;
        else beta = value;
        updateBayes();
      } else if (input.name === 'p') {
        p = value;
      }
      const output = input.closest('.field')?.querySelector('output');
      if (output && Number.isFinite(value)) output.value = input.value;
    });

    controls.addEventListener('change', (event) => {
      const input = event.target;
      if (input.name === 'base') {
        base = input.value;
        streaming = false;
        hoverBar = -1;
        resetTrials();
        syncView();
      } else if (input.name === 'biasHidden') {
        biasHidden = input.checked;
        controls.querySelector('[data-bias]').hidden = biasHidden;
      }
    });

    controls.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-trials')) trials(Number(button.dataset.trials));
      if (button.hasAttribute('data-stream')) togglePlay();
      if (button.hasAttribute('data-reset')) reset();
      if (button.hasAttribute('data-weights')) {
        weights = defaultWeights.slice();
        reset();
      }
      if (button.hasAttribute('data-heads')) addFlips(1, 0);
      if (button.hasAttribute('data-tails')) addFlips(0, 1);
      if (button.hasAttribute('data-flips')) {
        const result = math.simulateFlips(Number(button.dataset.flips), p);
        addFlips(result.heads, result.tails);
      }
    });

    function brushPoint(event, restrictBounds) {
      if (mode !== 'clt' || base !== 'custom') return null;
      const { x, y } = ui.pointerPosition(canvas, event);
      const box = pmfBox();
      if (restrictBounds && (x < box.left || x > box.right || y < box.top - 4 || y > box.bottom + 8)) return null;
      return {
        index: ui.clamp(Math.floor((x - box.left) / box.width * weights.length), 0, weights.length - 1),
        weight: ui.clamp((box.bottom - y) / box.height, 0, 1)
      };
    }

    function paint(from, to) {
      const difference = to.index - from.index;
      const step = Math.sign(difference);
      for (let i = 0; i < Math.abs(difference); i += 1) {
        weights[from.index + step * i] = from.weight + (to.weight - from.weight) * i / Math.abs(difference);
      }
      weights[to.index] = to.weight;
      if (!weights.some((weight) => weight > 0)) weights[to.index] = 0.03;
      hoverBar = to.index;
      resetTrials();
    }

    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || brush) return;
      const point = brushPoint(event, true);
      if (!point) return;
      canvas.setPointerCapture(event.pointerId);
      streaming = false;
      updateStreamButton();
      brush = { id: event.pointerId, point };
      paint(point, point);
      event.preventDefault();
    });

    canvas.addEventListener('pointermove', (event) => {
      if (brush?.id === event.pointerId) {
        const point = brushPoint(event, false);
        if (point) {
          paint(brush.point, point);
          brush.point = point;
        }
      } else {
        const point = brushPoint(event, true);
        const next = point ? point.index : -1;
        if (next !== hoverBar) {
          hoverBar = next;
          dirty = true;
        }
      }
    });

    function endBrush(event) {
      if (brush?.id === event.pointerId) brush = null;
    }

    canvas.addEventListener('pointerup', endBrush);
    canvas.addEventListener('pointercancel', endBrush);
    canvas.addEventListener('lostpointercapture', endBrush);
    canvas.addEventListener('pointerleave', () => {
      hoverBar = -1;
      dirty = true;
    });

    resetTrials();
    updateBayes();
    syncView();

    return {
      render, togglePlay, reset,
      resize() {
        screen.resize();
        dirty = true;
      }
    };
  }

  const api = { create };
  namespace.probabilityLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}());
