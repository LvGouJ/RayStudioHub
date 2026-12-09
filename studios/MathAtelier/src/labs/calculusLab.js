(function () {
  'use strict';

  const atelier = globalThis.MathAtelier = globalThis.MathAtelier || {};

  function create({ stage, controls, metrics, intuition }) {
    const { functions, terrains, clampCenter, taylorCoefficients, evaluatePolynomial, convergence, stepGradient } = atelier.calculus;
    const { createCanvas, pointerPosition, format, drawArrow, colors } = atelier.canvasUtils;
    const intervalColor = colors.emerald;
    const stageMarkup = `
      <div class="stage-toolbar">
        <div class="segmented" role="group" aria-label="微积分实验模式">
          <button type="button" data-mode="taylor" aria-pressed="true" class="active">泰勒展开</button>
          <button type="button" data-mode="gradient" aria-pressed="false">二维梯度下降</button>
        </div>
      </div>
      <div class="canvas-frame"><canvas aria-label="泰勒展开函数与多项式对照图"></canvas></div>
      <div class="stage-caption">
        <div class="legend" data-for="taylor">
          <span><i class="legend-key" style="--legend-color:${colors.cyan}"></i>原函数 f(x)</span>
          <span><i class="legend-key" style="--legend-color:${colors.amber}"></i>泰勒多项式 Pₙ(x)</span>
          <span><i class="legend-key" style="--legend-color:${intervalColor}"></i>收敛区间</span>
        </div>
        <div class="legend" data-for="gradient" hidden>
          <span><i class="legend-key" style="--legend-color:${colors.cyan}"></i>普通梯度下降</span>
          <span><i class="legend-key" style="--legend-color:${colors.amber}"></i>动量梯度下降</span>
          <span>点击画布添加共同起点</span>
        </div>
      </div>`;
    stage.innerHTML = stageMarkup;
    controls.innerHTML = `
      <div class="control-group" data-for="taylor">
        <label class="field">函数<select data-field="function">${options(functions)}</select></label>
        <label class="field"><span>展开中心 x₀ <output data-read="center"></output></span>
          <input data-field="center" type="range" min="-2.5" max="2.5" step="0.01" value="0"></label>
        <label class="field"><span>多项式阶数 n <output data-read="degree"></output></span>
          <input data-field="degree" type="range" min="0" max="15" step="1" value="5"></label>
        <p class="control-note" data-read="interval"></p>
        <div class="button-row"><button type="button" data-action="taylor-reset">重置</button></div>
      </div>
      <div class="control-group" data-for="gradient" hidden>
        <label class="field">损失地形<select data-field="terrain">${options(terrains)}</select></label>
        <p class="control-note" data-read="terrain-formula"></p>
        <label class="field"><span>学习率 η <output data-read="rate"></output></span>
          <input data-field="rate" type="range" min="0.0001" max="0.2" step="0.0001" value="0.08"></label>
        <label class="field"><span>动量系数 β <output data-read="momentum"></output></span>
          <input data-field="momentum" type="range" min="0" max="0.99" step="0.01" value="0.72"></label>
        <div class="button-row">
          <button class="primary" type="button" data-action="play">运行</button>
          <button type="button" data-action="gradient-reset">重置轨迹</button>
        </div>
        <p class="control-note">箭头指向梯度 ∇f，梯度下降沿 −∇f 更新。</p>
      </div>`;
    metrics.innerHTML = `
      <div class="metric-grid" data-for="taylor">
        ${metric('x', 'x')}${metric('原函数 f(x)', 'original')}${metric('多项式 Pₙ(x)', 'polynomial')}${metric('绝对余项 |Rₙ(x)|', 'error')}
      </div>
      <div class="metric-grid" data-for="gradient" hidden>
        ${metric('最新起点的步数', 'steps')}${metric('普通 GD 损失', 'vanilla')}${metric('动量 GD 损失', 'accelerated')}
      </div>`;
    intuition.innerHTML = `
      <div data-for="taylor">
        <p>泰勒多项式在 x₀ 处与原函数共享从 0 到 n 阶的导数。把 x₀ 移到曲线另一处，同一阶数会在那里贴得更紧。</p>
        <p>先求收敛半径，再单独检查端点。以 ln(1 + x) 在 x₀ = 0 处的展开为例，x = 1 给出交错调和级数，x = −1 给出发散的级数。</p>
      </div>
      <div data-for="gradient" hidden>
        <p>梯度垂直于等高线，指向损失最快增长的方向。下降步长由 η 缩放，η 过大会跨过谷底并振荡。</p>
        <p>普通更新 v = −η∇f，动量更新 v ← βv − η∇f，两者均用 (x, y) ← (x, y) + v 前进。连续同向的梯度会积累速度。</p>
      </div>`;

    const fields = Object.fromEntries([...controls.querySelectorAll('[data-field]')].map(el => [el.dataset.field, el]));
    const reads = Object.fromEntries([controls, metrics].flatMap(container => [...container.querySelectorAll('[data-read]')])
      .map(el => [el.dataset.read, el]));
    const playButton = controls.querySelector('[data-action="play"]');
    const canvas = stage.querySelector('canvas');
    let mode = 'taylor';
    let dirty = true;
    let hoverX = null;
    let chart = null;
    let terrainKey = 'quadratic';
    let particles = [];
    let running = false;
    let accumulated = 0;
    const display = createCanvas(canvas, () => { dirty = true; });
    const terrainLayer = canvas.ownerDocument.createElement('canvas');
    let terrainLayerKey = '';

    function setMode(next) {
      mode = next;
      for (const button of stage.querySelectorAll('[data-mode]')) {
        const selected = button.dataset.mode === mode;
        button.setAttribute('aria-pressed', String(selected));
        button.classList.toggle('active', selected);
      }
      for (const container of [stage, controls, metrics, intuition]) {
        for (const item of container.querySelectorAll('[data-for]')) item.hidden = item.dataset.for !== mode;
      }
      canvas.setAttribute('aria-label', mode === 'taylor' ? '泰勒展开函数与多项式对照图' : '梯度下降等高线图');
      chart = null;
      hoverX = null;
      accumulated = 0;
      dirty = true;
    }

    function updateTaylor() {
      const key = fields.function.value;
      const center = clampCenter(key, Number(fields.center.value));
      fields.center.min = key === 'log' ? '-0.94' : '-2.5';
      fields.center.max = key === 'reciprocal' ? '0.94' : '2.5';
      fields.center.value = String(center);
      reads.center.textContent = format(center, 2);
      reads.degree.textContent = fields.degree.value;
      const interval = convergence(key, center);
      const leftBracket = interval.leftIncluded ? '[' : '(';
      const rightBracket = interval.rightIncluded ? ']' : ')';
      reads.interval.textContent = Number.isFinite(interval.radius)
        ? `收敛半径 ${format(interval.radius)} · 区间 ${leftBracket}${format(interval.left)}, ${format(interval.right)}${rightBracket}`
        : '收敛半径 ∞ · 区间为全体实数';
      dirty = true;
    }

    function initialParticle(x, y) {
      const position = [x, y];
      const loss = terrains[terrainKey].value(x, y);
      const state = () => ({ position, velocity: [0, 0], loss, path: [position], diverged: false });
      return { position, steps: 0, vanilla: state(), accelerated: state() };
    }

    function togglePlay() {
      if (mode !== 'gradient') return;
      if (particles.every(particle => particle.vanilla.diverged && particle.accelerated.diverged)) resetGradient();
      running = !running;
      accumulated = 0;
      playButton.textContent = running ? '暂停' : '运行';
      playButton.setAttribute('aria-pressed', String(running));
    }

    function resetGradient() {
      const start = terrainKey === 'rosenbrock' ? [-1.15, 1.35] : [-1.55, 1.3];
      particles = [initialParticle(...start)];
      running = false;
      accumulated = 0;
      playButton.textContent = '运行';
      playButton.setAttribute('aria-pressed', 'false');
      dirty = true;
    }

    function updateGradientControls() {
      reads['terrain-formula'].textContent = terrains[terrainKey].expression;
      reads.rate.textContent = format(Number(fields.rate.value), 4);
      reads.momentum.textContent = format(Number(fields.momentum.value), 2);
    }

    function setTerrain(key) {
      terrainKey = key;
      fields.rate.max = key === 'rosenbrock' ? '0.02' : '0.2';
      fields.rate.value = key === 'rosenbrock' ? '0.001' : key === 'doubleWell' ? '0.025' : '0.08';
      resetGradient();
      updateGradientControls();
    }

    function reset() {
      if (mode === 'gradient') {
        fields.momentum.value = '0.72';
        setTerrain(terrainKey);
      } else {
        fields.center.value = '0';
        fields.degree.value = '5';
        hoverX = null;
        updateTaylor();
      }
    }

    function advanceGradient() {
      const rate = Number(fields.rate.value);
      const momentum = Number(fields.momentum.value);
      for (const particle of particles) {
        if (particle.vanilla.diverged && particle.accelerated.diverged) continue;
        particle.steps++;
        for (const [state, beta] of [[particle.vanilla, 0], [particle.accelerated, momentum]]) {
          if (state.diverged) continue;
          const next = stepGradient(terrainKey, state.position, rate, beta, state.velocity);
          if (!Number.isFinite(next.loss) || Math.hypot(...next.position) > 1e6) {
            state.diverged = true;
            continue;
          }
          Object.assign(state, next);
          state.path.push(next.position);
          if (state.path.length > 600) state.path.shift();
        }
      }
      if (particles.every(particle => particle.vanilla.diverged && particle.accelerated.diverged)) {
        running = false;
        playButton.textContent = '运行';
        playButton.setAttribute('aria-pressed', 'false');
      }
      dirty = true;
    }

    function drawTaylor(ctx, width, height) {
      const key = fields.function.value;
      const center = Number(fields.center.value);
      const degree = Number(fields.degree.value);
      const coefficients = taylorCoefficients(key, center, degree);
      const exact = functions[key].evaluate;
      const polynomial = x => evaluatePolynomial(coefficients, x - center);
      const interval = convergence(key, center);
      const xMin = Math.min(-3.3, center - 1.5);
      const xMax = Math.max(3.3, center + 1.5);
      const yMax = Math.max(3.45, Math.abs(coefficients[0]) * 1.2);
      const yMin = yMax > 4 ? -yMax * 0.46 : -3.45;
      const view = plotFrame(width, height, xMin, xMax, yMin, yMax);
      chart = view;
      drawGrid(ctx, view, 1, yMax > 10 ? 4 : yMax > 4 ? 2 : 1, colors);

      clipPlot(ctx, view);
      const intervalLeft = view.x(Math.max(xMin, interval.left));
      const intervalRight = view.x(Math.min(xMax, interval.right));
      ctx.fillStyle = `${intervalColor}15`;
      ctx.fillRect(intervalLeft, view.top, intervalRight - intervalLeft, view.bottom - view.top);
      ctx.fillStyle = `${intervalColor}88`;
      ctx.fillRect(intervalLeft, view.top, intervalRight - intervalLeft, 2);
      ctx.strokeStyle = intervalColor;
      for (const [end, included] of [[interval.left, interval.leftIncluded], [interval.right, interval.rightIncluded]]) {
        if (end <= xMin || end >= xMax) continue;
        const endpointX = view.x(end);
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(endpointX, view.top);
        ctx.lineTo(endpointX, view.bottom);
        ctx.stroke();
        ctx.setLineDash([]);
        drawDot(ctx, endpointX, view.top + 8, 3.5, included ? intervalColor : colors.surface, intervalColor);
      }

      ctx.strokeStyle = `${colors.text}55`;
      ctx.setLineDash([2, 5]);
      ctx.beginPath();
      ctx.moveTo(view.x(center), view.top);
      ctx.lineTo(view.x(center), view.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      drawFunction(ctx, view, exact, colors.cyan, key === 'reciprocal' ? 1 : null);
      drawFunction(ctx, view, polynomial, colors.amber);
      drawDot(ctx, view.x(center), view.y(coefficients[0]), 4, colors.amber, colors.bg);

      const probe = hoverX === null ? center : hoverX;
      const actualValue = exact(probe);
      const approximateValue = polynomial(probe);
      if (hoverX !== null) {
        ctx.strokeStyle = `${colors.text}60`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(view.x(probe), view.top);
        ctx.lineTo(view.x(probe), view.bottom);
        ctx.stroke();
        if (actualValue > yMin && actualValue < yMax) drawDot(ctx, view.x(probe), view.y(actualValue), 4, colors.cyan, colors.bg);
        if (approximateValue > yMin && approximateValue < yMax) drawDot(ctx, view.x(probe), view.y(approximateValue), 4, colors.amber, colors.bg);
      }
      ctx.restore();
      reads.x.textContent = format(probe);
      reads.original.textContent = format(actualValue);
      reads.polynomial.textContent = format(approximateValue);
      reads.error.textContent = format(Math.abs(actualValue - approximateValue));
    }

    function drawGradient(ctx, width, height) {
      const view = plotFrame(width, height, -2.25, 2.25, -1.9, 2.2);
      chart = view;
      const layerKey = `${terrainKey}/${width}/${height}/${display.pixelRatio}`;
      if (terrainLayerKey !== layerKey) {
        terrainLayerKey = layerKey;
        const ratio = display.pixelRatio;
        terrainLayer.width = Math.round(width * ratio);
        terrainLayer.height = Math.round(height * ratio);
        const terrainCtx = terrainLayer.getContext('2d');
        terrainCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
        drawTerrain(terrainCtx, view, terrains[terrainKey], terrainKey, colors, drawArrow);
      }
      ctx.drawImage(terrainLayer, 0, 0, width, height);
      clipPlot(ctx, view);
      for (const { position, vanilla, accelerated } of particles) {
        drawDot(ctx, view.x(position[0]), view.y(position[1]), 4, colors.surface, colors.text);
        drawTrajectory(ctx, view, vanilla, colors.cyan, false);
        drawTrajectory(ctx, view, accelerated, colors.amber, true);
      }
      ctx.restore();
      const latest = particles[particles.length - 1];
      reads.steps.textContent = String(latest.steps);
      reads.vanilla.textContent = latest.vanilla.diverged ? '发散' : format(latest.vanilla.loss);
      reads.accelerated.textContent = latest.accelerated.diverged ? '发散' : format(latest.accelerated.loss);
    }

    function render(_time, dt) {
      if (mode === 'gradient' && running) {
        accumulated += dt;
        while (accumulated >= 1 / 18 && running) {
          accumulated -= 1 / 18;
          advanceGradient();
        }
      }
      if (!dirty || !display.width || !display.height) return;
      dirty = false;
      const { ctx, width, height } = display;
      ctx.clearRect(0, 0, width, height);
      if (mode === 'taylor') drawTaylor(ctx, width, height);
      else drawGradient(ctx, width, height);
    }

    function plotPointer(event, placeParticle) {
      if (!chart) return;
      const point = pointerPosition(canvas, event);
      const onPlot = point.x >= chart.left && point.x <= chart.right && point.y >= chart.top && point.y <= chart.bottom;
      if (mode === 'taylor') {
        hoverX = onPlot ? chart.inverseX(point.x) : null;
        dirty = true;
      } else if (onPlot && placeParticle) {
        particles.push(initialParticle(chart.inverseX(point.x), chart.inverseY(point.y)));
        dirty = true;
      }
    }

    for (const button of stage.querySelectorAll('[data-mode]')) button.addEventListener('click', () => setMode(button.dataset.mode));
    fields.function.addEventListener('change', updateTaylor);
    fields.center.addEventListener('input', updateTaylor);
    fields.degree.addEventListener('input', updateTaylor);
    fields.terrain.addEventListener('change', () => setTerrain(fields.terrain.value));
    fields.rate.addEventListener('input', updateGradientControls);
    fields.momentum.addEventListener('input', updateGradientControls);
    playButton.addEventListener('click', togglePlay);
    controls.querySelector('[data-action="taylor-reset"]').addEventListener('click', reset);
    controls.querySelector('[data-action="gradient-reset"]').addEventListener('click', reset);
    canvas.addEventListener('pointermove', event => { if (mode === 'taylor') plotPointer(event, false); });
    canvas.addEventListener('click', event => { if (event.button === 0) plotPointer(event, true); });
    canvas.addEventListener('pointerleave', () => { if (hoverX !== null) { hoverX = null; dirty = true; } });
    updateTaylor();
    setTerrain(terrainKey);

    return { render, togglePlay, reset, resize: () => display.resize() };
  }

  function options(items) {
    return Object.entries(items).map(([key, { label }]) => `<option value="${key}">${label}</option>`).join('');
  }

  function metric(label, key) {
    return `<div class="metric"><span>${label}</span><strong data-read="${key}">—</strong></div>`;
  }

  function plotFrame(width, height, xMin, xMax, yMin, yMax) {
    const left = 40;
    const right = width - 17;
    const top = 17;
    const bottom = height - 32;
    const xScale = (right - left) / (xMax - xMin);
    const yScale = (bottom - top) / (yMax - yMin);
    return {
      left, right, top, bottom, xMin, xMax, yMin, yMax,
      x: x => left + (x - xMin) * xScale,
      y: y => bottom - (y - yMin) * yScale,
      inverseX: pixel => xMin + (pixel - left) / xScale,
      inverseY: pixel => yMin + (bottom - pixel) / yScale
    };
  }

  function clipPlot(ctx, { left, right, top, bottom }) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
  }

  function drawGrid(ctx, view, xStep, yStep, colors) {
    ctx.save();
    ctx.font = '11px ui-monospace, Consolas, monospace';
    ctx.fillStyle = colors.muted;
    ctx.lineWidth = 1;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    for (let x = Math.ceil(view.xMin / xStep) * xStep; x <= view.xMax; x += xStep) {
      const pixel = view.x(x);
      ctx.strokeStyle = x === 0 ? `${colors.muted}85` : `${colors.muted}29`;
      ctx.beginPath();
      ctx.moveTo(pixel, view.top);
      ctx.lineTo(pixel, view.bottom);
      ctx.stroke();
      ctx.fillText(String(x), pixel, view.bottom + 8);
    }
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (let y = Math.ceil(view.yMin / yStep) * yStep; y <= view.yMax; y += yStep) {
      const pixel = view.y(y);
      ctx.strokeStyle = y === 0 ? `${colors.muted}85` : `${colors.muted}29`;
      ctx.beginPath();
      ctx.moveTo(view.left, pixel);
      ctx.lineTo(view.right, pixel);
      ctx.stroke();
      ctx.fillText(String(y), view.left - 9, pixel);
    }
    ctx.strokeStyle = `${colors.muted}40`;
    ctx.strokeRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
    ctx.fillText('x', view.right, view.bottom + 15);
    ctx.fillText('y', view.left - 10, view.top);
    ctx.restore();
  }

  function drawDot(ctx, x, y, radius, fill, stroke) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawFunction(ctx, view, fn, color, pole = null) {
    const samples = Math.ceil(view.right - view.left);
    const margin = 3 * (view.yMax - view.yMin);
    let drawing = false;
    let previousX = view.xMin;
    ctx.beginPath();
    for (let index = 0; index <= samples; index++) {
      const x = view.xMin + (view.xMax - view.xMin) * index / samples;
      const y = fn(x);
      if (pole !== null && previousX < pole && x >= pole) drawing = false;
      previousX = x;
      if (!Number.isFinite(y)) {
        drawing = false;
        continue;
      }
      const screenX = view.x(x);
      const screenY = view.y(Math.max(view.yMin - margin, Math.min(view.yMax + margin, y)));
      if (!drawing) ctx.moveTo(screenX, screenY);
      else ctx.lineTo(screenX, screenY);
      drawing = true;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const contourLevels = {
    quadratic: [0.15, 0.35, 0.65, 1, 1.5, 2.2, 3, 4, 5.5, 7, 9, 12],
    saddle: [-4, -3, -2, -1.25, -0.6, -0.2, 0, 0.2, 0.6, 1.25, 2, 3, 4],
    rosenbrock: [0.2, 0.7, 1.5, 3, 6, 12, 24, 48, 96, 192, 384, 768, 1536],
    doubleWell: [0.16, 0.3, 0.55, 0.8, 1, 1.3, 1.7, 2.3, 3.2, 5, 8, 12]
  };

  function drawTerrain(ctx, view, terrain, key, colors, drawArrow) {
    const columns = 72;
    const rows = 60;
    const dx = (view.right - view.left) / columns;
    const dy = (view.bottom - view.top) / rows;
    const lossAt = (column, row) => terrain.value(view.inverseX(view.left + column * dx), view.inverseY(view.top + row * dy));
    const values = Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns + 1 }, (_, column) => lossAt(column, row)));
    const centers = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => lossAt(column + 0.5, row + 0.5)));
    const maxLevel = contourLevels[key].slice(-1)[0];
    clipPlot(ctx, view);
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const loss = centers[row][column];
        const strength = Math.min(0.18, Math.log1p(Math.abs(loss)) / Math.log1p(maxLevel) * 0.18);
        const color = key === 'saddle' && loss < 0 ? '251, 113, 133' : '56, 189, 248';
        ctx.fillStyle = `rgba(${color}, ${strength})`;
        ctx.fillRect(view.left + column * dx, view.top + row * dy, dx + 0.5, dy + 0.5);
      }
    }
    ctx.lineWidth = 1;
    for (const level of contourLevels[key]) {
      ctx.strokeStyle = level < 0 ? `${colors.rose}65` : `${colors.cyan}65`;
      ctx.beginPath();
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const corners = [values[row][column], values[row][column + 1], values[row + 1][column + 1], values[row + 1][column]];
          const x = view.left + column * dx;
          const y = view.top + row * dy;
          contourCell(ctx, level, corners, centers[row][column], x, y, dx, dy);
        }
      }
      ctx.stroke();
    }

    // Draw each normalized gradient in screen coordinates so axis scaling preserves its direction.
    const arrowsAcross = Math.max(5, Math.min(14, Math.floor((view.right - view.left) / 37)));
    const arrowsDown = Math.max(5, Math.min(10, Math.floor((view.bottom - view.top) / 39)));
    ctx.strokeStyle = `${colors.text}65`;
    ctx.fillStyle = `${colors.text}65`;
    for (let row = 0; row < arrowsDown; row++) {
      for (let column = 0; column < arrowsAcross; column++) {
        const screenX = view.left + (column + 0.5) * (view.right - view.left) / arrowsAcross;
        const screenY = view.top + (row + 0.5) * (view.bottom - view.top) / arrowsDown;
        const [gx, gy] = terrain.gradient(view.inverseX(screenX), view.inverseY(screenY));
        const vx = view.x(gx) - view.x(0);
        const vy = view.y(gy) - view.y(0);
        const magnitude = Math.hypot(vx, vy);
        if (magnitude < 1e-9) continue;
        const length = 6 + 6 * Math.tanh(Math.log1p(Math.hypot(gx, gy)));
        drawArrow(ctx, screenX, screenY, screenX + length * vx / magnitude, screenY + length * vy / magnitude, 3.5);
      }
    }
    ctx.restore();
    drawGrid(ctx, view, 1, 1, colors);
  }

  function contourCell(ctx, level, values, centerValue, x, y, dx, dy) {
    const above = values.map(value => value >= level);
    if (above.every(value => value === above[0])) return;
    const corners = [[x, y], [x + dx, y], [x + dx, y + dy], [x, y + dy]];
    const crossings = [];
    for (let edge = 0; edge < 4; edge++) {
      const next = (edge + 1) % 4;
      if (above[edge] === above[next]) continue;
      const t = (level - values[edge]) / (values[next] - values[edge]);
      const [x0, y0] = corners[edge];
      const [x1, y1] = corners[next];
      crossings.push([x0 + t * (x1 - x0), y0 + t * (y1 - y0)]);
    }
    if (crossings.length === 4 && (centerValue >= level) !== above[0]) crossings.push(crossings.shift());
    for (let index = 0; index < crossings.length; index += 2) {
      ctx.moveTo(...crossings[index]);
      ctx.lineTo(...crossings[index + 1]);
    }
  }

  function drawTrajectory(ctx, view, state, color, dashed) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    const [start, ...rest] = state.path;
    ctx.moveTo(view.x(start[0]), view.y(start[1]));
    for (const [x, y] of rest) ctx.lineTo(view.x(x), view.y(y));
    ctx.stroke();
    ctx.setLineDash([]);
    drawDot(ctx, view.x(state.position[0]), view.y(state.position[1]), dashed ? 3.5 : 5, color, '#0E1117');
    ctx.restore();
  }

  const api = { create };
  atelier.calculusLab = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
}());
