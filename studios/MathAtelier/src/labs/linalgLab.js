(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};
  const limit = 3.5;
  const orientationTolerance = 1e-8;
  const defaultPreset = 3;
  const rotation = Math.PI / 5;
  const presets = [
    ['旋转', [[Math.cos(rotation), -Math.sin(rotation)], [Math.sin(rotation), Math.cos(rotation)]]],
    ['错切', [[1, 1.25], [0, 1]]],
    ['秩 1 投影', [[0.5, 0.5], [0.5, 0.5]]],
    ['对称正定', [[1.65, 0.65], [0.65, 1.05]]],
    ['镜面反射', [[0, 1], [1, 0]]],
    ['复特征值螺旋', [[1.15, -0.95], [0.95, 1.15]]],
  ];
  const entries = [
    ['a', 0, 0], ['b', 0, 1], ['c', 1, 0], ['d', 1, 1],
  ];

  function create({ stage, controls, metrics, intuition }) {
    const math = namespace.linalg;
    const { createCanvas, pointerPosition, clamp, format, drawLine, drawArrow, colors } = namespace.canvasUtils;
    stage.innerHTML = `
      <div class="stage-toolbar">
        <div class="legend" aria-label="画布图例">
          <span><i class="legend-key" style="--legend-color:#65758A"></i>原网格</span>
          <span><i class="legend-key" style="--legend-color:#F5B749"></i>变换网格</span>
          <span><i class="legend-key" style="--legend-color:#38BDF8"></i>第一列 î</span>
          <span><i class="legend-key" style="--legend-color:#FB7185"></i>第二列 ĵ</span>
        </div>
        <span class="linalg-orientation legend" style="margin-inline-start:auto">保持朝向</span>
      </div>
      <div class="canvas-frame"><canvas aria-label="矩阵变换坐标系，拖动标为 î 和 ĵ 的箭头端点编辑矩阵"></canvas></div>
      <p class="stage-caption">拖动箭头端点编辑矩阵的两列。金色曲线是单位圆经过当前矩阵变换后的像。</p>`;
    controls.innerHTML = `
      <section class="control-group">
        <h3>矩阵预设</h3>
        <div class="control-grid">
          ${presets.map(([name], index) => `<button type="button" data-preset="${index}" aria-pressed="false">${name}</button>`).join('')}
        </div>
      </section>
      <section class="control-group">
        <h3>目标矩阵 A</h3>
        <div class="control-grid">
          ${entries.map(([name]) => `
            <div class="field">
              <label for="linalg-number-${name}">${name}</label>
              <input type="number" id="linalg-number-${name}" data-number="${name}" min="-${limit}" max="${limit}" step="any">
              <input type="range" data-range="${name}" aria-label="矩阵元素 ${name}" min="-${limit}" max="${limit}" step="0.01">
            </div>`).join('')}
        </div>
      </section>
      <section class="control-group">
        <h3>变换进度</h3>
        <div class="button-row">
          <button type="button" class="primary linalg-play">播放</button>
          <button type="button" class="linalg-reset">重置进度</button>
        </div>
        <div class="field">
          <label for="linalg-progress">插值 t <output for="linalg-progress">100%</output></label>
          <input type="range" id="linalg-progress" min="0" max="1" step="0.001" value="1">
        </div>
      </section>
      <section class="control-group">
        <h3>方向叠加</h3>
        <div class="field">
          <label for="linalg-svd">SVD 奇异向量</label>
          <select id="linalg-svd">
            <option value="off">关闭</option>
            <option value="input">输入方向 v₁、v₂</option>
            <option value="output">输出半轴 σ₁u₁、σ₂u₂</option>
          </select>
        </div>
        <label><input type="checkbox" class="linalg-eigen"> 显示实特征向量</label>
      </section>`;
    const metricNames = [
      ['det', '行列式 det(A)'], ['trace', '迹 tr(A)'], ['rank', '数值秩'],
      ['condition', '条件数 κ₂(A)'], ['eigen', '特征值 λ₁、λ₂'], ['singular', '奇异值 σ₁、σ₂'],
    ];
    metrics.innerHTML = `
      <div class="metric-grid">
        ${metricNames.map(([key, name]) => `<div class="metric"><span>${name}</span><strong data-metric="${key}">—</strong></div>`).join('')}
      </div>
      <p class="stage-caption linalg-spectrum" hidden></p>`;
    intuition.innerHTML = `
      <p><strong>先看两列。</strong> 两个基向量落在哪里，整个平面就跟着它们做同一套线性组合。</p>
      <p><strong>面积与朝向。</strong> 单位正方形变成平行四边形，面积为 |det(A)|。行列式负意味着交换朝向，行列式为零意味着图形塌缩。</p>
      <p><strong>区分两类方向。</strong> 实特征向量变换后与原向量共线。奇异向量给出单位圆变换后的两条主半轴，长度是 σ₁、σ₂。σ₂ 越接近零，求逆越容易放大误差。</p>`;

    const canvas = stage.querySelector('canvas');
    const orientationText = stage.querySelector('.linalg-orientation');
    const playButton = controls.querySelector('.linalg-play');
    const progressInput = controls.querySelector('#linalg-progress');
    const progressText = controls.querySelector('output');
    const svdInput = controls.querySelector('#linalg-svd');
    const eigenInput = controls.querySelector('.linalg-eigen');
    const spectrumText = metrics.querySelector('.linalg-spectrum');
    const metricOutputs = Object.fromEntries(metricNames.map(([key]) => [key, metrics.querySelector(`[data-metric="${key}"]`)]));
    const presetButtons = Array.from(controls.querySelectorAll('[data-preset]'));
    const entryFields = entries.map(([name, row, column]) => ({
      row, column,
      number: controls.querySelector(`[data-number="${name}"]`),
      range: controls.querySelector(`[data-range="${name}"]`),
    }));
    let matrix;
    let progress = 1;
    let playing = false;
    let dirty = true;
    let activePreset = defaultPreset;
    let drag = null;
    let lastGrabbed = 1;
    let geometry;
    const surface = createCanvas(canvas, () => { dirty = true; });

    function updateProgress() {
      progressInput.value = String(progress);
      progressText.value = `${Math.round(progress * 100)}%`;
      playButton.textContent = playing ? '暂停' : '播放';
      dirty = true;
    }

    function updateMatrix(editing) {
      entryFields.forEach(({ row, column, number, range }) => {
        const value = matrix[row][column];
        if (number !== editing) {
          number.value = String(Number(value.toPrecision(8)));
        }
        range.value = String(value);
      });
      presetButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(activePreset === index)));
      const result = math.analyze(matrix);
      const [first, second] = result.eigen.values;
      const complex = first.im !== 0;
      metricOutputs.det.textContent = format(result.determinant);
      metricOutputs.trace.textContent = format(result.trace);
      metricOutputs.rank.textContent = String(result.rank);
      metricOutputs.condition.textContent = format(result.condition);
      metricOutputs.eigen.textContent = complex
        ? `${format(first.re)} ± ${format(first.im)}i`
        : `${format(first.re)} / ${format(second.re)}`;
      metricOutputs.singular.textContent = result.svd.singularValues.map((value) => format(value)).join(' / ');
      spectrumText.hidden = !complex;
      if (complex) {
        const magnitude = Math.hypot(first.re, first.im);
        const degrees = Math.atan2(first.im, first.re) * 180 / Math.PI;
        spectrumText.textContent = `换到相似变换给出的基底后，缩放 ${format(magnitude)} 倍、旋转 ${format(degrees, 1)}°（角度符号取决于基底的朝向）。`;
      }
      updateProgress();
    }

    function loadPreset(index) {
      activePreset = index;
      matrix = presets[index][1].map((row) => row.slice());
      progress = 1;
      playing = false;
      updateMatrix();
    }

    function setEntry(row, column, value, editing) {
      matrix[row][column] = clamp(value, -limit, limit);
      activePreset = -1;
      progress = 1;
      playing = false;
      updateMatrix(editing);
    }

    function togglePlay() {
      if (!playing && progress === 1) {
        progress = 0;
      }
      playing = !playing;
      updateProgress();
    }

    function reset() {
      progress = 0;
      playing = false;
      updateProgress();
    }

    presetButtons.forEach((button, index) => button.addEventListener('click', () => loadPreset(index)));
    entryFields.forEach(({ row, column, number, range }) => {
      range.addEventListener('input', () => setEntry(row, column, range.valueAsNumber));
      number.addEventListener('input', () => {
        if (Number.isFinite(number.valueAsNumber)) {
          setEntry(row, column, number.valueAsNumber, number);
        }
      });
      number.addEventListener('change', () => updateMatrix());
      number.addEventListener('blur', () => updateMatrix());
    });
    playButton.addEventListener('click', togglePlay);
    controls.querySelector('.linalg-reset').addEventListener('click', reset);
    progressInput.addEventListener('input', () => {
      progress = progressInput.valueAsNumber;
      playing = false;
      updateProgress();
    });
    svdInput.addEventListener('change', () => { dirty = true; });
    eigenInput.addEventListener('change', () => { dirty = true; });

    function drawScene() {
      const { ctx, width, height } = surface;
      if (width < 20 || height < 20) {
        return;
      }
      const [[a, b], [c, d]] = matrix;
      const radius = Math.max(2.55, Math.abs(a + b), Math.abs(c + d), Math.hypot(a, b), Math.hypot(c, d));
      const unit = drag?.unit ?? Math.max(1, (Math.min(width, height) / 2 - 36) / radius);
      const centerX = width / 2;
      const centerY = height / 2;
      const current = math.interpolate(matrix, progress);
      const [first, second] = [math.applyMatrix(current, [1, 0]), math.applyMatrix(current, [0, 1])];
      const currentDet = math.determinant(current);
      const collapsed = Math.abs(currentDet) <= orientationTolerance;
      const squareColor = collapsed ? colors.cyan : currentDet > 0 ? colors.amber : colors.rose;
      const orientation = collapsed ? '面积塌缩' : currentDet > 0 ? '保持朝向' : '翻转朝向';
      orientationText.textContent = `${orientation} · det(M) = ${format(currentDet)}`;
      orientationText.style.color = squareColor;

      function screen([x, y]) {
        return [centerX + x * unit, centerY - y * unit];
      }

      function segment(start, end) {
        drawLine(ctx, ...screen(start), ...screen(end));
      }

      function tracePath(points) {
        ctx.beginPath();
        points.forEach((point, index) => {
          const [x, y] = screen(point);
          if (index === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
      }

      function vector(direction, color, label, endpoint, offset) {
        const [x, y] = screen(direction);
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = endpoint ? 2.5 : 1.75;
        if (Math.hypot(x - centerX, y - centerY) > 3) {
          drawArrow(ctx, centerX, centerY, x, y, 8);
        }
        if (endpoint) {
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, 2 * Math.PI);
          ctx.fill();
          ctx.strokeStyle = colors.bg;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.font = `${endpoint ? 650 : 500} 13px system-ui, sans-serif`;
        ctx.fillText(label, clamp(x + 8, 8, width - 45), clamp(y + offset, 16, height - 8));
      }

      ctx.clearRect(0, 0, width, height);
      const halfX = centerX / unit;
      const halfY = centerY / unit;
      ctx.strokeStyle = colors.border;
      ctx.lineWidth = 1;
      for (let x = -Math.floor(halfX); x <= halfX; x++) {
        segment([x, -halfY], [x, halfY]);
      }
      for (let y = -Math.floor(halfY); y <= halfY; y++) {
        segment([-halfX, y], [halfX, y]);
      }
      ctx.strokeStyle = colors.muted;
      ctx.globalAlpha = 0.65;
      segment([-halfX, 0], [halfX, 0]);
      segment([0, -halfY], [0, halfY]);
      ctx.fillStyle = colors.muted;
      ctx.font = '11px system-ui, sans-serif';
      for (let x = -Math.floor(halfX); x <= halfX; x++) {
        if (x !== 0) ctx.fillText(String(x), centerX + x * unit + 4, centerY + 14);
      }
      for (let y = -Math.floor(halfY); y <= halfY; y++) {
        if (y !== 0) ctx.fillText(String(y), centerX + 5, centerY - y * unit - 4);
      }
      ctx.fillText('x', width - 18, centerY - 8);
      ctx.fillText('y', centerX - 15, 17);
      ctx.globalAlpha = 1;

      ctx.strokeStyle = colors.amber;
      ctx.globalAlpha = collapsed ? 0.19 : 0.25;
      const gridSpan = Math.hypot(halfX, halfY);
      function transformedGrid(tangent, shift) {
        const length = Math.hypot(...tangent);
        if (length === 0) return;
        const dx = tangent[0] / length;
        const dy = tangent[1] / length;
        const spacing = Math.abs(-dy * shift[0] + dx * shift[1]);
        const stride = spacing <= 1e-12 ? 0 : Math.max(1, Math.ceil(10 / (spacing * unit))) * spacing;
        const span = stride === 0 ? 0 : Math.floor(gridSpan / stride);
        for (let k = -span; k <= span; k++) {
          const x = -dy * k * stride;
          const y = dx * k * stride;
          segment([x - dx * gridSpan, y - dy * gridSpan], [x + dx * gridSpan, y + dy * gridSpan]);
        }
      }
      transformedGrid(first, second);
      transformedGrid(second, first);
      ctx.globalAlpha = 1;

      const circle = Array.from({ length: 121 }, (_, i) => {
        const angle = 2 * Math.PI * i / 120;
        return [Math.cos(angle), Math.sin(angle)];
      });
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = colors.muted;
      tracePath(circle);
      ctx.stroke();
      ctx.setLineDash([]);

      const square = [[0, 0], first, [first[0] + second[0], first[1] + second[1]], second];
      tracePath(square);
      ctx.closePath();
      ctx.fillStyle = squareColor;
      ctx.strokeStyle = squareColor;
      ctx.globalAlpha = 0.17;
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = collapsed ? 4 : 1.4;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = colors.amber;
      ctx.lineWidth = 2.5;
      tracePath(circle.map((point) => math.applyMatrix(current, point)));
      ctx.stroke();

      if (eigenInput.checked) {
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = colors.emerald;
        ctx.fillStyle = colors.emerald;
        ctx.lineWidth = 1.35;
        ctx.font = '12px system-ui, sans-serif';
        math.eigen(current).vectors.forEach((direction, index) => {
          if (!direction) return;
          const [x, y] = direction.map((value) => value * 1.9);
          segment([-x, -y], [x, y]);
          const [labelX, labelY] = screen([x, y]);
          ctx.fillText(index === 0 ? 'λ₁ 方向' : 'λ₂ 方向', labelX + 5, labelY - 6);
        });
        ctx.setLineDash([]);
      }
      if (svdInput.value !== 'off') {
        const decomposition = math.svd(current);
        const output = svdInput.value === 'output';
        const directions = output
          ? decomposition.u.map((direction, index) => direction.map((value) => value * decomposition.singularValues[index]))
          : decomposition.v;
        const labels = output ? ['σ₁u₁', 'σ₂u₂'] : ['v₁', 'v₂'];
        directions.forEach((direction, index) => vector(direction, colors.text, labels[index], false, 23 + index * 14));
      }

      if (collapsed && Math.hypot(...first, ...second) * unit < 3) {
        ctx.beginPath();
        ctx.arc(centerX, centerY, 10, 0, 2 * Math.PI);
        ctx.strokeStyle = squareColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(centerX, centerY, 3, 0, 2 * Math.PI);
      ctx.fillStyle = colors.text;
      ctx.fill();
      vector(first, colors.cyan, 'î', true, -9);
      vector(second, colors.rose, 'ĵ', true, 17);
      geometry = { centerX, centerY, unit, endpoints: [screen(first), screen(second)] };
    }

    function locate(event) {
      if (!geometry) return -1;
      const point = pointerPosition(canvas, event);
      const [first, second] = geometry.endpoints.map(([x, y]) => Math.hypot(x - point.x, y - point.y));
      if (Math.min(first, second) > 21) return -1;
      if (Math.abs(first - second) < 1) return 1 - lastGrabbed;
      return first < second ? 0 : 1;
    }

    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (event) => {
      if (drag || event.button !== 0) return;
      const column = locate(event);
      if (column < 0) return;
      const pointer = pointerPosition(canvas, event);
      const [x, y] = geometry.endpoints[column];
      drag = {
        id: event.pointerId, column, unit: geometry.unit, dx: x - pointer.x, dy: y - pointer.y,
      };
      lastGrabbed = column;
      playing = false;
      updateProgress();
      canvas.style.cursor = 'grabbing';
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!drag) {
        canvas.style.cursor = locate(event) < 0 ? 'default' : 'grab';
        return;
      }
      if (drag.id !== event.pointerId) return;
      const { x, y } = pointerPosition(canvas, event);
      const worldX = (x + drag.dx - geometry.centerX) / drag.unit;
      const worldY = (geometry.centerY - y - drag.dy) / drag.unit;
      matrix[0][drag.column] = clamp(Math.round(worldX * 100) / 100, -limit, limit);
      matrix[1][drag.column] = clamp(Math.round(worldY * 100) / 100, -limit, limit);
      activePreset = -1;
      progress = 1;
      updateMatrix();
    });
    function finishDrag(event) {
      if (drag?.id !== event.pointerId) return;
      drag = null;
      canvas.style.cursor = 'default';
      dirty = true;
    }
    canvas.addEventListener('pointerup', finishDrag);
    canvas.addEventListener('pointercancel', finishDrag);
    canvas.addEventListener('lostpointercapture', finishDrag);

    loadPreset(defaultPreset);
    return {
      render(timeSeconds, dtSeconds) {
        if (playing) {
          progress = Math.min(1, progress + dtSeconds / 2.6);
          playing = progress < 1;
          updateProgress();
        }
        if (dirty) {
          dirty = false;
          drawScene();
        }
      },
      togglePlay,
      reset,
      resize() {
        surface.resize();
        dirty = true;
      },
    };
  }

  const api = { create };
  namespace.linalgLab = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(globalThis);
