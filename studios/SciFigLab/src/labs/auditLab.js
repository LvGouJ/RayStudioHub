(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  function mount(root) {
    const ac = lab.auditCases;
    const cs = lab.colorScience;
    const palettes = lab.palettes;
    const { palette, createCanvas, drawLine } = lab.canvasUtils;

    root.innerHTML = `<div class="intro"><h2>科研图表避坑体检台</h2><p>左栏演示常见“视觉误导/信息损失”反面教材，右栏演示出版级规范重绘，拖动参数亲自感受差距。</p></div>
      <div class="grid">
        <div class="sheet">
          <div class="row">
            <button type="button" class="primary" data-case="truncatedY">01 截断 Y 轴</button>
            <button type="button" data-case="dynamiteVsBimodal">02 炸药柱状图</button>
            <button type="button" data-case="jetVsCividis">03 彩虹伪边界</button>
            <button type="button" data-case="dualAxis">04 双轴交叉假象</button>
          </div>
          <canvas class="tall-canvas" aria-label="反面教材与出版规范对照画布"></canvas>
        </div>
        <div class="sheet">
          <h3 data-case-title></h3>
          <p data-case-summary></p>
          <div class="inset" data-controls></div>
          <div class="stats" data-stats></div>
        </div>
      </div>`;

    const find = (sel) => root.querySelector(sel);
    const canvas = find('canvas');
    const controlsBox = find('[data-controls]');
    const statsBox = find('[data-stats]');
    let currentId = 'truncatedY';
    let yFloor = 95;
    let showJitter = true;
    let grayscaleView = false;
    let rightScale = 1.0;

    function drawBox(ctx, x, y, w, h, title, bad) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = bad ? palette.danger : palette.pass;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = bad ? palette.danger : palette.pass;
      ctx.font = 'bold 12px system-ui';
      ctx.fillText(title, x + 10, y + 20);
    }

    function draw({ ctx, width, height }) {
      if (width < 80 || height < 80) return;
      ctx.clearRect(0, 0, width, height);
      const half = (width - 28) / 2;
      const boxH = height - 20;
      const lx = 10;
      const rx = 18 + half;

      if (currentId === 'truncatedY') {
        drawBox(ctx, lx, 10, half, boxH, `✕ 截断 Y 轴 (起点 ${yFloor})`, true);
        drawBox(ctx, rx, 10, half, boxH, '✓ 零基线对照 (起点 0)', false);
        const plotBar = (bx, yMin, yMax) => {
          const px = bx + 42;
          const py = 40;
          const pw = half - 60;
          const ph = boxH - 70;
          drawLine(ctx, px, py, px, py + ph, palette.ink, 1);
          drawLine(ctx, px, py + ph, px + pw, py + ph, palette.ink, 1);
          ac.truncatedY.groups.forEach((g, idx) => {
            const ratio = Math.max(0, (g.value - yMin) / (yMax - yMin));
            const bh = ratio * ph;
            const x = px + 18 + idx * (pw / 2);
            ctx.fillStyle = idx === 0 ? '#8C96A6' : palette.cobalt;
            ctx.fillRect(x, py + ph - bh, pw * 0.28, bh);
            ctx.fillStyle = palette.ink;
            ctx.font = '11px system-ui';
            ctx.fillText(`${g.label} (${g.value})`, x - 4, py + ph + 16);
          });
        };
        plotBar(lx, yFloor, 104);
        plotBar(rx, 0, 115);
      } else if (currentId === 'dynamiteVsBimodal') {
        drawBox(ctx, lx, 10, half, boxH, '✕ 炸药柱状图 (仅 Mean ± SD)', true);
        drawBox(ctx, rx, 10, half, boxH, '✓ 散点 + 箱线 / 分布揭示双峰', false);
        const datasets = [ac.dynamiteVsBimodal.groupA, ac.dynamiteVsBimodal.groupB];
        // Left: identical bars + error bars
        const pxL = lx + 40;
        const py = 40;
        const pw = half - 56;
        const ph = boxH - 70;
        drawLine(ctx, pxL, py, pxL, py + ph, palette.ink, 1);
        drawLine(ctx, pxL, py + ph, pxL + pw, py + ph, palette.ink, 1);
        datasets.forEach((arr, idx) => {
          const m = ac.mean(arr);
          const s = ac.sd(arr);
          const x = pxL + 22 + idx * (pw * 0.48);
          const bw = pw * 0.26;
          const topY = py + ph * (1 - m / 100);
          ctx.fillStyle = idx === 0 ? '#94A3B8' : palette.vermilion;
          ctx.fillRect(x, topY, bw, py + ph - topY);
          const errTop = py + ph * (1 - (m + s) / 100);
          const errBot = py + ph * (1 - (m - s) / 100);
          drawLine(ctx, x + bw / 2, errTop, x + bw / 2, errBot, palette.ink, 1.5);
          drawLine(ctx, x + bw / 2 - 7, errTop, x + bw / 2 + 7, errTop, palette.ink, 1.5);
          ctx.fillStyle = palette.ink;
          ctx.font = '11px system-ui';
          ctx.fillText(idx === 0 ? '单峰 A' : '双峰 B', x, py + ph + 16);
        });

        // Right: raw jittered points + median/IQR
        const pxR = rx + 40;
        drawLine(ctx, pxR, py, pxR, py + ph, palette.ink, 1);
        drawLine(ctx, pxR, py + ph, pxR + pw, py + ph, palette.ink, 1);
        datasets.forEach((arr, idx) => {
          const cx = pxR + 36 + idx * (pw * 0.48);
          const q = ac.quartiles(arr);
          const yQ1 = py + ph * (1 - q.q1 / 100);
          const yQ3 = py + ph * (1 - q.q3 / 100);
          const yMed = py + ph * (1 - q.median / 100);
          ctx.strokeStyle = palette.ink;
          ctx.strokeRect(cx - 16, yQ3, 32, Math.max(2, yQ1 - yQ3));
          drawLine(ctx, cx - 16, yMed, cx + 16, yMed, palette.cobalt, 2.5);
          if (showJitter) {
            arr.forEach((val, i) => {
              const jx = cx + (((i * 19) % 11) - 5) * 2.2;
              const jy = py + ph * (1 - val / 100);
              ctx.fillStyle = idx === 0 ? '#475569' : palette.vermilion;
              ctx.beginPath();
              ctx.arc(jx, jy, 3.2, 0, Math.PI * 2);
              ctx.fill();
            });
          }
          ctx.fillStyle = palette.ink;
          ctx.font = '11px system-ui';
          ctx.fillText(idx === 0 ? '单峰 A' : '双峰 B', cx - 14, py + ph + 16);
        });
      } else if (currentId === 'jetVsCividis') {
        drawBox(ctx, lx, 10, half, boxH, `✕ Jet 彩虹${grayscaleView ? ' (灰度下折叠)' : ''}`, true);
        drawBox(ctx, rx, 10, half, boxH, `✓ Cividis 色盲安全${grayscaleView ? ' (灰度单调)' : ''}`, false);
        const jet = palettes.getPreset('jetBad').colors;
        const civ = palettes.getPreset('cividis').colors;
        const drawRamp = (bx, rampColors) => {
          const px = bx + 18;
          const pw = half - 36;
          const fieldY = 42;
          const fieldH = Math.max(8, (height - 110) * 0.53);
          // The same 96 × 64 scalar samples in both panels: only the palette changes.
          const nx = 96;
          const ny = 64;
          for (let row = 0; row < ny; row += 1) {
            for (let col = 0; col < nx; col += 1) {
              const t = ac.jetVsCividis.scalarField(col / (nx - 1), row / (ny - 1));
              let rgb = ac.colormapSample(rampColors, t);
              if (grayscaleView) rgb = cs.simulateCVD(rgb, 'grayscale');
              ctx.fillStyle = cs.rgbToHex(rgb);
              const x0 = px + Math.round(col * pw / nx);
              const y0 = fieldY + Math.round(row * fieldH / ny);
              ctx.fillRect(x0, y0, Math.round((col + 1) * pw / nx) - Math.round(col * pw / nx),
                Math.round((row + 1) * fieldH / ny) - Math.round(row * fieldH / ny));
            }
          }
          const rampY = fieldY + fieldH + 10;
          const rampH = 12;
          const cols = ac.jetVsCividis.samples.length;
          const segW = pw / cols;
          ac.jetVsCividis.samples.forEach((t, idx) => {
            let rgb = ac.colormapSample(rampColors, t);
            if (grayscaleView) rgb = cs.simulateCVD(rgb, 'grayscale');
            ctx.fillStyle = cs.rgbToHex(rgb);
            ctx.fillRect(px + idx * segW, rampY, segW + 0.6, rampH);
          });
          // Plot relative luminance curve below
          const ly = rampY + rampH + 24;
          const lh = Math.max(8, height - ly - 28);
          drawLine(ctx, px, ly, px, ly + lh, palette.ink, 1);
          drawLine(ctx, px, ly + lh, px + pw, ly + lh, palette.ink, 1);
          ctx.fillStyle = palette.muted;
          ctx.font = '11px system-ui';
          ctx.fillText('相对亮度 L(t) · 数值 0 → 1', px + 4, ly - 6);
          ctx.beginPath();
          ctx.strokeStyle = palette.cobalt;
          ctx.lineWidth = 2.2;
          ac.jetVsCividis.samples.forEach((t, idx) => {
            const lum = cs.relativeLuminance(ac.colormapSample(rampColors, t));
            const x = px + t * pw;
            const y = ly + lh * (1 - lum);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        };
        drawRamp(lx, jet);
        drawRamp(rx, civ);
      } else {
        drawBox(ctx, lx, 10, half, boxH, `✕ 双 Y 轴缩放错觉 (右轴倍率 ${rightScale.toFixed(1)}×)`, true);
        drawBox(ctx, rx, 10, half, boxH, '✓ 上下分面小倍数图 (诚实独立刻度)', false);
        const { seriesA, seriesB } = ac.dualAxis;
        const pxL = lx + 34;
        const pyL = 42;
        const pw = half - 68;
        const ph = boxH - 72;
        drawLine(ctx, pxL, pyL, pxL, pyL + ph, palette.cobalt, 1.2);
        drawLine(ctx, pxL + pw, pyL, pxL + pw, pyL + ph, palette.vermilion, 1.2);
        drawLine(ctx, pxL, pyL + ph, pxL + pw, pyL + ph, palette.ink, 1);
        const plotLine = (arr, x0, y0, w, h, minV, maxV, color) => {
          ctx.beginPath();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.2;
          arr.forEach((v, idx) => {
            const x = x0 + (idx / (arr.length - 1)) * w;
            const y = y0 + h * (1 - (v - minV) / Math.max(1e-6, maxV - minV));
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        };
        plotLine(seriesA, pxL, pyL, pw, ph, 20, 55, palette.cobalt);
        const spanB = 10 / rightScale;
        plotLine(seriesB, pxL, pyL, pw, ph, 123 - spanB, 123 + spanB, palette.vermilion);

        // Right: honest stacked facets
        const pxR = rx + 36;
        const subH = (ph - 22) / 2;
        drawLine(ctx, pxR, pyL, pxR, pyL + subH, palette.ink, 1);
        drawLine(ctx, pxR, pyL + subH, pxR + pw, pyL + subH, palette.ink, 1);
        plotLine(seriesA, pxR, pyL, pw, subH, 0, 60, palette.cobalt);
        const pyR2 = pyL + subH + 22;
        drawLine(ctx, pxR, pyR2, pxR, pyR2 + subH, palette.ink, 1);
        drawLine(ctx, pxR, pyR2 + subH, pxR + pw, pyR2 + subH, palette.ink, 1);
        plotLine(seriesB, pxR, pyR2, pw, subH, 0, 150, palette.vermilion);
      }
    }

    const screen = createCanvas(canvas, draw);

    function renderMeta() {
      const item = ac.cases.find((c) => c.id === currentId) || ac.cases[0];
      find('[data-case-title]').textContent = item.titleZh;
      find('[data-case-summary]').textContent = item.summaryZh;
      root.querySelectorAll('[data-case]').forEach((b) => b.classList.toggle('primary', b.dataset.case === currentId));

      controlsBox.replaceChildren();
      statsBox.replaceChildren();

      if (currentId === 'truncatedY') {
        controlsBox.innerHTML = `<label>左图 Y 轴起点 <output>${yFloor}</output> <input type="range" min="0" max="97" step="1" value="${yFloor}"></label>`;
        const range = controlsBox.querySelector('input');
        range.addEventListener('input', () => {
          yFloor = Number(range.value);
          controlsBox.querySelector('output').textContent = range.value;
          draw(screen);
          renderTruncatedStats();
        });
        const renderTruncatedStats = () => {
          const [g1, g2] = ac.truncatedY.groups;
          const visualRatio = (g2.value - yFloor) / Math.max(0.5, g1.value - yFloor);
          statsBox.innerHTML = `<div><span>真实比值</span><strong>${(g2.value / g1.value).toFixed(3)}×</strong></div><div><span>截断后视觉比值</span><strong>${visualRatio.toFixed(2)}×</strong></div>`;
        };
        renderTruncatedStats();
      } else if (currentId === 'dynamiteVsBimodal') {
        controlsBox.innerHTML = `<label><input type="checkbox" ${showJitter ? 'checked' : ''}> 右图叠加原始样本点</label>`;
        controlsBox.querySelector('input').addEventListener('change', (e) => { showJitter = e.target.checked; draw(screen); });
        const { groupA, groupB } = ac.dynamiteVsBimodal;
        statsBox.innerHTML = `<div><span>A 均值 ± 标准差</span><strong>${ac.mean(groupA).toFixed(1)} ± ${ac.sd(groupA).toFixed(1)}</strong></div><div><span>B 均值 ± 标准差</span><strong>${ac.mean(groupB).toFixed(1)} ± ${ac.sd(groupB).toFixed(1)}</strong></div>`;
      } else if (currentId === 'jetVsCividis') {
        controlsBox.innerHTML = `<label><input type="checkbox" ${grayscaleView ? 'checked' : ''}> 模拟黑白打印效果</label>`;
        controlsBox.querySelector('input').addEventListener('change', (e) => { grayscaleView = e.target.checked; draw(screen); });
        statsBox.innerHTML = `<div><span>Jet 亮度反转</span><strong>存在非单调跳变</strong></div><div><span>Cividis 亮度</span><strong>严格单调递增</strong></div>`;
      } else {
        controlsBox.innerHTML = `<label>右轴恶意拉伸倍率 <output>${rightScale.toFixed(1)}×</output> <input type="range" min="0.5" max="3.0" step="0.1" value="${rightScale}"></label>`;
        const range = controlsBox.querySelector('input');
        range.addEventListener('input', () => {
          rightScale = Number(range.value);
          controlsBox.querySelector('output').textContent = `${rightScale.toFixed(1)}×`;
          draw(screen);
        });
        statsBox.innerHTML = `<div><span>A 增幅</span><strong>+131.8%</strong></div><div><span>B 增幅</span><strong>+5.0%</strong></div>`;
      }
      draw(screen);
    }

    root.querySelectorAll('[data-case]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentId = btn.dataset.case;
        renderMeta();
      });
    });

    renderMeta();

    return {
      activate() { screen.resize(); draw(screen); },
      deactivate() {},
      toggle() {
        const idx = (ac.cases.findIndex((c) => c.id === currentId) + 1) % ac.cases.length;
        currentId = ac.cases[idx].id;
        renderMeta();
      },
      reset() {
        currentId = 'truncatedY';
        yFloor = 95;
        showJitter = true;
        grayscaleView = false;
        rightScale = 1.0;
        renderMeta();
      }
    };
  }

  const api = { mount };
  lab.auditLab = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
