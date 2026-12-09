(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};
  const parameterSets = {
    linear: [['tr', '迹 tr', -4, 4], ['det', '行列式 det', -3, 5]],
    pendulum: [['gamma', '阻尼 γ', 0, 2]],
    vanDerPol: [['mu', '非线性 μ', 0, 4]],
    lotkaVolterra: [['alpha', '猎物增长 α', 0.2, 2], ['beta', '捕食率 β', 0.2, 2],
      ['delta', '转化率 δ', 0.2, 2], ['gamma', '捕食者衰减 γ', 0.2, 2]]
  };

  function create({ stage, controls, metrics, intuition }) {
    const math = namespace.ode;
    const { createCanvas, pointerPosition, clamp, format, drawLine, drawArrow, colors } = namespace.canvasUtils;
    stage.innerHTML = `
      <div class="legend" aria-label="相图图例">
        <span><i class="legend-key" style="--legend-color:#9AA8BC"></i>方向场</span>
        <span><i class="legend-key" style="--legend-color:#38BDF8"></i>dx/dt = 0</span>
        <span><i class="legend-key" style="--legend-color:#FB7185"></i>dy/dt = 0</span>
        <span><i class="legend-key" style="--legend-color:#F5B749"></i>轨迹与粒子</span>
      </div>
      <div class="canvas-frame ode-phase-frame"><canvas class="ode-phase" aria-label="微分方程相平面，点击添加初值粒子"></canvas></div>
      <p class="stage-caption ode-equation"></p>
      <p class="stage-caption">点击相平面投放粒子。细线为预置初值的正、反向轨迹，亮点沿 RK4 数值解运动；越界后停止。</p>
      <section class="ode-bifurcation" aria-label="迹–行列式分岔图">
        <div class="sheet-heading"><h2>迹–行列式分岔图</h2><p>拖动金点 · det = tr² / 4</p></div>
        <div class="canvas-frame"><canvas class="ode-diagram" aria-label="迹–行列式分岔图，拖动金点调整迹和行列式；也可使用右侧滑块"></canvas></div>
        <p class="stage-caption">横轴 tr，纵轴 det。抛物线上是重实根，曲线上方是共轭复根；det &lt; 0 为鞍点。</p>
      </section>`;
    controls.innerHTML = `
      <section class="control-group">
        <label class="field" for="ode-system">动力系统
          <select id="ode-system">${Object.entries(math.systems).map(([key, system]) => `<option value="${key}">${system.labelZh}</option>`).join('')}</select>
        </label>
      </section>
      ${Object.entries(parameterSets).map(([mode, parameters]) => `
        <section class="control-group" data-parameters="${mode}">
          <h3>系统参数</h3>
          ${parameters.map(([key, label, min, max]) => `
            <div class="field"><label for="ode-${mode}-${key}">${label} <output data-output="${mode}-${key}"></output></label>
              <input type="range" id="ode-${mode}-${key}" data-param="${mode}-${key}" min="${min}" max="${max}" step="0.01">
            </div>`).join('')}
        </section>`).join('')}
      <section class="control-group">
        <h3>轨迹与时间</h3>
        <div class="button-row"><button type="button" class="primary ode-play">暂停</button><button type="button" class="ode-reset">重置粒子</button></div>
        <div class="button-row"><button type="button" class="ode-clear">清空粒子</button><button type="button" class="ode-seed">添加预置粒子</button></div>
        <label class="field" for="ode-direction">积分方向<select id="ode-direction"><option value="1">正向时间 →</option><option value="-1">反向时间 ←</option></select></label>
        <label class="field" for="ode-trail">轨迹样式<select id="ode-trail"><option value="fade">渐隐尾迹</option><option value="solid">实线尾迹</option></select></label>
        <p>修改系统或参数会重新播种。最多保留 48 个粒子，渐隐 / 实线尾迹分别保留最近 360 / 1600 个积分步。</p>
      </section>
      <section class="control-group">
        <h3>零流线</h3>
        <div class="field"><label><input type="checkbox" class="ode-null-dx"> 显示 dx/dt = 0（蓝）</label></div>
        <div class="field"><label><input type="checkbox" class="ode-null-dy"> 显示 dy/dt = 0（玫红）</label></div>
        <p>零流线表示某一个分量瞬时不变；两族曲线的交点才是平衡点。</p>
      </section>`;
    const metricNames = [['type', '平衡点类型'], ['stability', '稳定性'], ['eigen', '特征值 λ₁、λ₂'],
      ['equilibrium', '参考平衡点'], ['particles', '活动粒子 / 总数'], ['state', '最近粒子 (x, y)'], ['phase', '相状态 / 时间']];
    metrics.innerHTML = `<table class="ode-metrics"><caption>相平面实时读数 · 特征值对应参考平衡点的线性化</caption><tbody>
      ${metricNames.map(([key, label]) => `<tr><th scope="row">${label}</th><td data-metric="${key}">—</td></tr>`).join('')}
      </tbody></table>`;
    intuition.innerHTML = `
      <p><strong>轨迹不是函数图像。</strong> 相平面中的一个点是一对状态 (x, y)，箭头给出瞬时变化率。沿箭头走得到时间轨迹；同一光滑自治系统的不同轨迹不会相交。反向时间会颠倒吸引和排斥。</p>
      <p><strong>先看 det，再看 tr。</strong> λ² − tr·λ + det = 0。det &lt; 0 时一正一负，是鞍点；det &gt; 0 时，tr &lt; 0 吸引、tr &gt; 0 排斥。tr² − 4det 决定结点或螺旋点；tr = 0、det &gt; 0 为中心，det = 0 出现零特征值。重实根边界归入结点。本室使用 A = [[0, 1], [−det, tr]]；tr = det = 0 时是剪切型退化平衡。</p>
      <p><strong>摆与极限环。</strong> 阻尼摆在 γ &gt; 0 时耗散能量，靠近势阱底部的轨迹收向稳定平衡。Van der Pol 在 μ &gt; 0 时，小振幅获得能量、大振幅耗散能量，轨迹趋向孤立的稳定周期轨道（极限环）；μ = 0 则是一族中心闭轨。</p>
      <p><strong>捕食与共存。</strong> Lotka–Volterra 的正象限中，共存点 (γ/δ, α/β) 周围形成闭轨，猎物与捕食者交替起伏。这是一族依赖初值的周期轨道，不是孤立极限环。非线性系统的读数来自局部线性化，中心结论还需结合系统结构。</p>`;

    const canvas = stage.querySelector('.ode-phase');
    const diagram = stage.querySelector('.ode-diagram');
    const diagramPanel = stage.querySelector('.ode-bifurcation');
    const systemInput = controls.querySelector('#ode-system');
    const directionInput = controls.querySelector('#ode-direction');
    const trailInput = controls.querySelector('#ode-trail');
    const playButton = controls.querySelector('.ode-play');
    const dxInput = controls.querySelector('.ode-null-dx');
    const dyInput = controls.querySelector('.ode-null-dy');
    const outputs = Object.fromEntries(metricNames.map(([key]) => [key, metrics.querySelector(`[data-metric="${key}"]`)]));
    const params = Object.fromEntries(Object.entries(math.systems).map(([key, system]) => [key, { ...system.defaults }]));
    let mode = 'linear';
    let playing = !root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let particles = [];
    let backgroundPaths = [];
    let nullSegments = { dx: [], dy: [] };
    let allZero = { dx: false, dy: false };
    let simulationTime = 0;
    let accumulator = 0;
    let dirty = true;
    let diagramDirty = true;
    let dragId = null;
    let bounds;
    let field;
    let seeds;
    const surface = createCanvas(canvas, () => { dirty = true; });
    const diagramSurface = createCanvas(diagram, () => { diagramDirty = true; });
    dxInput.checked = true;
    dyInput.checked = true;

    function screen([x, y]) {
      return [(x - bounds.xMin) / (bounds.xMax - bounds.xMin) * surface.width,
        (bounds.yMax - y) / (bounds.yMax - bounds.yMin) * surface.height];
    }
    function world({ x, y }) {
      return [bounds.xMin + x / surface.width * (bounds.xMax - bounds.xMin),
        bounds.yMax - y / surface.height * (bounds.yMax - bounds.yMin)];
    }
    function inside(state) {
      return state.every(Number.isFinite) && state[0] >= bounds.xMin && state[0] <= bounds.xMax &&
        state[1] >= bounds.yMin && state[1] <= bounds.yMax;
    }
    function addParticle(state) {
      if (!inside(state)) return;
      if (particles.length >= 48) particles.shift();
      particles.push({ state: state.slice(), trail: [state.slice()], active: true });
      dirty = true;
    }
    function reset() {
      particles = [];
      simulationTime = 0;
      accumulator = 0;
      seeds.forEach(addParticle);
      updateMetrics();
    }
    function togglePlay() {
      playing = !playing;
      playButton.textContent = playing ? '暂停' : '播放';
      updateMetrics();
      dirty = true;
    }

    // Triangle contours preserve vertical nullclines and avoid division by
    // singular analytic expressions (e.g. Van der Pol at x = ±1 or μ = 0).
    function contour(fn) {
      const n = 48;
      const grid = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => {
        const p = [bounds.xMin + i / n * (bounds.xMax - bounds.xMin), bounds.yMin + j / n * (bounds.yMax - bounds.yMin)];
        return { p, v: fn(p) };
      }));
      const segments = [];
      const isZero = grid.every((column) => column.every(({ v }) => v === 0));
      if (isZero) return { segments, isZero };
      function triangle(vertices) {
        const crossings = [];
        for (let i = 0; i < 3; i++) {
          const a = vertices[i];
          const b = vertices[(i + 1) % 3];
          if (a.v === 0 && b.v === 0) { segments.push([a.p, b.p]); continue; }
          if ((a.v <= 0 && b.v >= 0) || (a.v >= 0 && b.v <= 0)) {
            const t = a.v / (a.v - b.v);
            const p = a.p.map((v, k) => v + t * (b.p[k] - v));
            if (!crossings.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-10)) crossings.push(p);
          }
        }
        if (crossings.length === 2) segments.push(crossings);
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const a = grid[i][j]; const b = grid[i + 1][j];
        const c = grid[i + 1][j + 1]; const d = grid[i][j + 1];
        triangle([a, b, c]); triangle([a, c, d]);
      }
      return { segments, isZero };
    }

    function configure() {
      const p = params[mode];
      field = (state) => math.systems[mode].field(state, p);
      bounds = mode === 'lotkaVolterra' ? { xMin: 0, xMax: 12, yMin: 0, yMax: 12 }
        : { xMin: -4, xMax: 4, yMin: -4, yMax: 4 };
      seeds = mode === 'lotkaVolterra' ? [[0.7, 0.7], [2, 1], [1, 3], [3, 2], [4, 4], [0.4, 2]]
        : [[0.5, 0], [1.5, 0], [2.7, 0.6], [-2.7, -0.6], [0, 2.6], [0, -2.6], [-1.5, 1.5], [1.5, -1.5]];
      backgroundPaths = seeds.map((seed) => {
        const backward = math.integrateTrajectory(field, seed, -0.025, 320, bounds).reverse();
        const forward = math.integrateTrajectory(field, seed, 0.025, 320, bounds);
        return backward.slice(0, -1).concat(forward);
      });
      const nullclines = math.systems[mode].nullclines(p);
      ['dx', 'dy'].forEach((key) => {
        const result = contour(nullclines[key]);
        nullSegments[key] = result.segments;
        allZero[key] = result.isZero;
      });
      Object.entries(parameterSets).forEach(([key, parameters]) => {
        controls.querySelector(`[data-parameters="${key}"]`).hidden = key !== mode;
        parameters.forEach(([name]) => {
          controls.querySelector(`[data-param="${key}-${name}"]`).value = String(params[key][name]);
          controls.querySelector(`[data-output="${key}-${name}"]`).value = format(params[key][name], 2);
        });
      });
      const equations = {
        linear: `ẋ = y，ẏ = −(${format(p.det)})x + (${format(p.tr)})y`,
        pendulum: `θ̇ = ω，ω̇ = −sin θ − ${format(p.gamma)}ω · 横轴 θ，纵轴 ω`,
        vanDerPol: `ẋ = y，ẏ = ${format(p.mu)}(1 − x²)y − x`,
        lotkaVolterra: `ẋ = ${format(p.alpha)}x − ${format(p.beta)}xy，ẏ = ${format(p.delta)}xy − ${format(p.gamma)}y · x 猎物，y 捕食者`
      };
      stage.querySelector('.ode-equation').textContent = equations[mode];
      diagramPanel.hidden = mode !== 'linear';
      if (mode === 'linear') diagramSurface.resize();
      diagramDirty = true;
      reset();
    }

    function updateMetrics() {
      const p = params[mode];
      let tr; let det;
      let equilibrium = [0, 0];
      if (mode === 'linear') { tr = p.tr; det = p.det; }
      else if (mode === 'pendulum') { tr = -p.gamma; det = 1; }
      else if (mode === 'vanDerPol') { tr = p.mu; det = 1; }
      else { tr = 0; det = p.alpha * p.gamma; equilibrium = [p.gamma / p.delta, p.alpha / p.beta]; }
      const result = math.classifyLinearSystem(tr, det);
      outputs.type.textContent = result.labelZh + (mode === 'lotkaVolterra' ? '（共存点）' : '（原点）');
      outputs.stability.textContent = result.stabilityZh;
      outputs.eigen.textContent = result.eigenvalues.map(({ re, im }) => im === 0 ? format(re) : `${format(re)} ${im < 0 ? '−' : '+'} ${format(Math.abs(im))}i`).join(' / ');
      outputs.equilibrium.textContent = `(${equilibrium.map((v) => format(v)).join(', ')})`;
      outputs.particles.textContent = `${particles.filter((particle) => particle.active).length} / ${particles.length}`;
      const latest = particles[particles.length - 1];
      outputs.state.textContent = latest ? `(${latest.state.map((v) => format(v)).join(', ')})` : '—';
      outputs.phase.textContent = `${playing ? '运行' : '暂停'} · ${directionInput.value === '-1' ? '反向' : '正向'} · t = ${format(simulationTime, 2)}`;
      playButton.textContent = playing ? '暂停' : '播放';
    }

    function advance(dt) {
      accumulator += Math.min(0.05, Math.max(0, dt));
      const step = 0.01 * Number(directionInput.value);
      while (accumulator >= 0.01) {
        accumulator -= 0.01;
        simulationTime += step;
        particles.forEach((particle) => {
          if (!particle.active) return;
          const next = math.rk4Step(field, particle.state, step);
          if (!inside(next)) { particle.active = false; return; }
          particle.state = next;
          particle.trail.push(next);
          const limit = trailInput.value === 'solid' ? 1600 : 360;
          if (particle.trail.length > limit) particle.trail.splice(0, particle.trail.length - limit);
          if (Math.hypot(...field(next)) < 1e-6) particle.active = false;
        });
      }
      dirty = true;
    }

    function drawPhase() {
      const { ctx, width, height } = surface;
      if (width < 20 || height < 20) return;
      ctx.clearRect(0, 0, width, height);
      function segment(a, b) { drawLine(ctx, ...screen(a), ...screen(b)); }
      function path(points) {
        ctx.beginPath();
        points.forEach((p, i) => { const [x, y] = screen(p); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = colors.border;
      for (let x = Math.ceil(bounds.xMin); x <= bounds.xMax; x++) segment([x, bounds.yMin], [x, bounds.yMax]);
      for (let y = Math.ceil(bounds.yMin); y <= bounds.yMax; y++) segment([bounds.xMin, y], [bounds.xMax, y]);
      ctx.strokeStyle = colors.muted;
      segment([bounds.xMin, 0], [bounds.xMax, 0]); segment([0, bounds.yMin], [0, bounds.yMax]);
      ctx.fillStyle = colors.muted;
      ctx.font = '11px system-ui, sans-serif';
      const [axisX, axisY] = screen([0, 0]);
      for (let x = Math.ceil(bounds.xMin) + 1; x < bounds.xMax; x++) if (x !== 0) ctx.fillText(String(x), screen([x, 0])[0] + 3, clamp(axisY + 14, 14, height - 6));
      for (let y = Math.ceil(bounds.yMin) + 1; y < bounds.yMax; y++) if (y !== 0) ctx.fillText(String(y), axisX + 5, screen([0, y])[1] - 3);
      ctx.fillText(mode === 'pendulum' ? 'θ' : 'x', width - 15, clamp(axisY - 8, 15, height - 8));
      ctx.fillText(mode === 'pendulum' ? 'ω' : 'y', axisX + 8, 16);
      const spacing = 30;
      ctx.globalAlpha = 0.5;
      for (let px = 15; px < width; px += spacing) for (let py = 15; py < height; py += spacing) {
        const velocity = field(world({ x: px, y: py }));
        const vx = velocity[0] * width / (bounds.xMax - bounds.xMin);
        const vy = -velocity[1] * height / (bounds.yMax - bounds.yMin);
        const speed = Math.hypot(vx, vy);
        if (!Number.isFinite(speed) || speed < 1e-10) continue;
        const length = Math.min(19, 5 + Math.log1p(speed) * 2);
        drawArrow(ctx, px - vx / speed * length / 2, py - vy / speed * length / 2,
          px + vx / speed * length / 2, py + vy / speed * length / 2, 4);
      }
      ctx.strokeStyle = colors.amber;
      ctx.globalAlpha = 0.22;
      backgroundPaths.forEach(path);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.7;
      [['dx', dxInput, colors.cyan], ['dy', dyInput, colors.rose]].forEach(([key, input, color], index) => {
        if (!input.checked) return;
        ctx.strokeStyle = color;
        ctx.beginPath();
        nullSegments[key].forEach(([a, b]) => { ctx.moveTo(...screen(a)); ctx.lineTo(...screen(b)); });
        ctx.stroke();
        if (allZero[key]) { ctx.fillStyle = color; ctx.fillText(`${key}/dt = 0：整个相平面`, 12, 20 + index * 16); }
      });
      ctx.lineWidth = 2;
      particles.forEach((particle) => {
        ctx.strokeStyle = colors.amber;
        const trail = particle.trail;
        if (trailInput.value === 'solid') path(trail);
        else {
          for (let bin = 0; bin < 8; bin++) {
            const start = Math.floor(bin * (trail.length - 1) / 8);
            const end = Math.floor((bin + 1) * (trail.length - 1) / 8) + 1;
            ctx.globalAlpha = 0.12 + 0.88 * (bin + 1) / 8;
            path(trail.slice(start, end));
          }
        }
        ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(...screen(particle.state), particle.active ? 4 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = particle.active ? colors.amber : colors.muted; ctx.fill();
      });
      ctx.strokeStyle = colors.text;
      ctx.lineWidth = 1.8;
      math.systems[mode].equilibria(params[mode]).filter(inside).forEach((p) => {
        ctx.beginPath(); ctx.arc(...screen(p), 5, 0, Math.PI * 2); ctx.stroke();
      });
    }

    function diagramGeometry() {
      return { left: 36, top: 24, width: diagramSurface.width - 52, height: diagramSurface.height - 52 };
    }
    function diagramPoint(tr, det) {
      const g = diagramGeometry();
      return [g.left + (tr + 4) / 8 * g.width, g.top + (5 - det) / 8 * g.height];
    }
    function drawDiagram() {
      const { ctx, width, height } = diagramSurface;
      if (width < 70 || height < 70 || mode !== 'linear') return;
      ctx.clearRect(0, 0, width, height);
      const g = diagramGeometry();
      for (let i = 0; i < 120; i++) {
        const tr = -4 + (i + 0.5) / 120 * 8;
        const x = g.left + i / 120 * g.width;
        const split = diagramPoint(tr, tr ** 2 / 4)[1];
        ctx.fillStyle = tr < 0 ? colors.cyan : colors.rose;
        ctx.globalAlpha = 0.08; ctx.fillRect(x, g.top, g.width / 120 + 0.5, split - g.top);
        ctx.globalAlpha = 0.19; ctx.fillRect(x, split, g.width / 120 + 0.5, diagramPoint(tr, 0)[1] - split);
      }
      ctx.fillStyle = colors.amber; ctx.globalAlpha = 0.09;
      ctx.fillRect(g.left, diagramPoint(0, 0)[1], g.width, 3 / 8 * g.height);
      ctx.globalAlpha = 1; ctx.strokeStyle = colors.muted; ctx.lineWidth = 1;
      drawLine(ctx, ...diagramPoint(-4, 0), ...diagramPoint(4, 0));
      drawLine(ctx, ...diagramPoint(0, -3), ...diagramPoint(0, 5));
      ctx.fillStyle = colors.muted; ctx.font = '11px system-ui, sans-serif';
      [-4, -2, 0, 2, 4].forEach((tr) => ctx.fillText(String(tr), diagramPoint(tr, 0)[0] - 5, height - 6));
      [-3, 0, 2, 5].forEach((det) => ctx.fillText(String(det), 9, diagramPoint(0, det)[1] + 4));
      ctx.fillText('tr →', width - 33, diagramPoint(0, 0)[1] - 7); ctx.fillText('det ↑', 12, 13);
      ctx.strokeStyle = colors.text; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const tr = -4 + i / 100 * 8;
        const point = diagramPoint(tr, tr ** 2 / 4);
        if (i === 0) ctx.moveTo(...point); else ctx.lineTo(...point);
      }
      ctx.stroke();
      ctx.strokeStyle = colors.emerald; ctx.lineWidth = 2;
      drawLine(ctx, ...diagramPoint(0, 0), ...diagramPoint(0, 5));
      ctx.fillStyle = colors.muted;
      [['稳定螺旋', -2.1, 4.4], ['不稳定螺旋', 1.7, 4.4], ['稳定结点', -2.7, 0.4],
        ['不稳定结点', 2, 0.4], ['鞍点', 0, -2], ['中心', 0.4, 2.7]].forEach(([label, tr, det]) => {
        const [x, y] = diagramPoint(tr, det); ctx.fillText(label, clamp(x - 24, 38, width - 78), y);
      });
      ctx.beginPath(); ctx.arc(...diagramPoint(params.linear.tr, params.linear.det), 6, 0, Math.PI * 2);
      ctx.fillStyle = colors.amber; ctx.fill(); ctx.strokeStyle = colors.bg; ctx.lineWidth = 2; ctx.stroke();
    }

    function moveDiagram(event) {
      const g = diagramGeometry();
      if (g.width <= 0 || g.height <= 0) return;
      const { x, y } = pointerPosition(diagram, event);
      params.linear.tr = Math.round(clamp((x - g.left) / g.width * 8 - 4, -4, 4) * 100) / 100;
      params.linear.det = Math.round(clamp(5 - (y - g.top) / g.height * 8, -3, 5) * 100) / 100;
      configure();
    }
    diagram.style.touchAction = 'none';
    diagram.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || dragId !== null) return;
      dragId = event.pointerId;
      diagram.setPointerCapture(event.pointerId);
      moveDiagram(event); event.preventDefault();
    });
    diagram.addEventListener('pointermove', (event) => { if (dragId !== null && dragId === event.pointerId) moveDiagram(event); });
    function finishDrag(event) { if (dragId === event.pointerId) dragId = null; }
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => diagram.addEventListener(type, finishDrag));
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !surface.width || !surface.height) return;
      addParticle(world(pointerPosition(canvas, event))); updateMetrics();
    });
    systemInput.addEventListener('change', () => {
      if (!math.systems[systemInput.value]) return;
      mode = systemInput.value; configure();
    });
    Object.entries(parameterSets).forEach(([key, parameters]) => parameters.forEach(([name, , min, max]) => {
      const input = controls.querySelector(`[data-param="${key}-${name}"]`);
      input.addEventListener('input', () => {
        if (!Number.isFinite(input.valueAsNumber)) return;
        params[key][name] = clamp(input.valueAsNumber, min, max); configure();
      });
    }));
    playButton.addEventListener('click', togglePlay);
    controls.querySelector('.ode-reset').addEventListener('click', reset);
    controls.querySelector('.ode-clear').addEventListener('click', () => { particles = []; dirty = true; updateMetrics(); });
    controls.querySelector('.ode-seed').addEventListener('click', () => { seeds.forEach(addParticle); updateMetrics(); });
    [dxInput, dyInput, trailInput].forEach((input) => input.addEventListener('change', () => { dirty = true; }));
    directionInput.addEventListener('change', () => { accumulator = 0; updateMetrics(); dirty = true; });

    configure();
    return {
      render(timeSeconds, dtSeconds) {
        if (playing && dtSeconds > 0) advance(dtSeconds);
        if (dirty) { dirty = false; drawPhase(); updateMetrics(); }
        if (diagramDirty && mode === 'linear') { diagramDirty = false; drawDiagram(); }
      },
      togglePlay,
      reset,
      resize() { surface.resize(); diagramSurface.resize(); dirty = true; diagramDirty = true; }
    };
  }

  const api = { create };
  namespace.odeLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
