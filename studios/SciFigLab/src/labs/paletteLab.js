(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  const visionModes = [
    { id: 'normal', label: '正常视觉' },
    { id: 'protanopia', label: '红色盲 (Protanopia)' },
    { id: 'deuteranopia', label: '绿色盲 (Deuteranopia)' },
    { id: 'tritanopia', label: '蓝色盲 (Tritanopia)' },
    { id: 'grayscale', label: '黑白印刷 (Grayscale)' }
  ];

  function mount(root, services) {
    const cs = lab.colorScience;
    const { presets, getPreset, exportMatplotlib, exportSeaborn, exportTypst, exportCss } = lab.palettes;
    const { palette, createCanvas, drawLine } = lab.canvasUtils;

    root.innerHTML = `<div class="intro"><h2>色盲安全与 CIEDE2000 配色审计</h2><p>实时计算红/绿/蓝色盲与黑白打印视角下的 ΔE₀₀ 感知色差和白底 WCAG 对比度，确保论文配色打印与无障碍安全。</p></div>
      <div class="grid">
        <div class="sheet">
          <canvas class="tall-canvas" aria-label="多视角实时科研图表配色预览画布"></canvas>
          <div class="stats">
            <div><span>最差色对 ΔE₀₀</span><strong data-min-de>—</strong></div>
            <div><span>白底低对比数</span><strong data-low-bg>—</strong></div>
            <div><span>安全评级</span><strong data-grade>—</strong></div>
          </div>
          <div class="checklist" data-pairs></div>
        </div>
        <div class="sheet">
          <div class="row">
            <label>科研色板 <select data-preset></select></label>
            <button type="button" data-fix>一键安全调色修复</button>
            <button type="button" class="primary" data-sync>应用到版面预览</button>
          </div>
          <p class="hint" data-preset-note></p>
          <div class="swatches" data-swatches></div>
          <div class="row">
            <label>主预览视角 <select data-vision></select></label>
            <label>对比前几色 <output data-count-out>4</output> <input type="range" min="2" max="8" step="1" value="4" data-count></label>
          </div>
          <div class="inset">
            <div class="row">
              <button type="button" class="primary" data-exp="mpl">Matplotlib</button>
              <button type="button" data-exp="sns">Seaborn</button>
              <button type="button" data-exp="typst">Typst</button>
              <button type="button" data-exp="css">CSS</button>
              <button type="button" data-copy>复制色板</button>
            </div>
            <pre class="code-box" data-code></pre>
          </div>
        </div>
      </div>`;

    const find = (sel) => root.querySelector(sel);
    const canvas = find('canvas');
    const presetSel = find('[data-preset]');
    const visionSel = find('[data-vision]');
    const countIn = find('[data-count]');
    const swatchesEl = find('[data-swatches]');
    const codeEl = find('[data-code]');
    let currentColors = getPreset('okabeIto').colors.slice();
    let exportMode = 'mpl';

    for (const p of presets) presetSel.add(new Option(`${p.recommended ? '★ ' : '⚠ '}${p.nameZh}`, p.id));
    for (const v of visionModes) visionSel.add(new Option(v.label, v.id));

    function activeSlice() {
      const k = Math.max(2, Math.min(currentColors.length, Number(countIn.value) || 4));
      return currentColors.slice(0, k);
    }

    function simHex(hex, mode) {
      return cs.rgbToHex(cs.simulateCVD(cs.hexToRgb(hex), mode));
    }

    function drawMultiVision({ ctx, width, height }) {
      if (width < 80 || height < 80) return;
      ctx.clearRect(0, 0, width, height);
      const colors = activeSlice();
      const mainMode = visionSel.value;
      const topH = height * 0.56;

      // Top panel: main simulated publication bar+line chart
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(10, 10, width - 20, topH - 16);
      ctx.strokeStyle = palette.line;
      ctx.strokeRect(10, 10, width - 20, topH - 16);
      ctx.fillStyle = palette.ink;
      ctx.font = 'bold 12px system-ui';
      ctx.fillText(`主视角实时图表：${visionModes.find((m) => m.id === mainMode)?.label || mainMode}`, 20, 28);

      const gx = 42;
      const gy = 38;
      const gw = width - 66;
      const gh = topH - 64;
      drawLine(ctx, gx, gy, gx, gy + gh, palette.ink, 1);
      drawLine(ctx, gx, gy + gh, gx + gw, gy + gh, palette.ink, 1);

      const barGroupW = gw * 0.45;
      const barW = Math.max(8, (barGroupW / colors.length) - 8);
      colors.forEach((hex, idx) => {
        const c = simHex(hex, mainMode);
        const bh = gh * (0.4 + 0.5 * ((idx * 37 + 19) % 10) / 10);
        const bx = gx + 12 + idx * (barW + 8);
        ctx.fillStyle = c;
        ctx.fillRect(bx, gy + gh - bh, barW, bh);
        ctx.strokeStyle = palette.ink;
        ctx.lineWidth = 0.6;
        ctx.strokeRect(bx, gy + gh - bh, barW, bh);
      });

      const lineX0 = gx + gw * 0.52;
      const lineW = gw * 0.46;
      colors.forEach((hex, idx) => {
        const c = simHex(hex, mainMode);
        ctx.beginPath();
        ctx.strokeStyle = c;
        ctx.lineWidth = 2.4;
        for (let step = 0; step <= 20; step += 1) {
          const t = step / 20;
          const val = 0.18 + 0.72 * (0.5 + 0.5 * Math.sin(t * 4.5 + idx * 0.9));
          const x = lineX0 + t * lineW;
          const y = gy + gh * (1 - val);
          if (step === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      // Bottom strip: 4-way simultaneous swatch comparison
      const stripModes = ['normal', 'deuteranopia', 'tritanopia', 'grayscale'];
      const cardW = (width - 20 - 24) / 4;
      const cardY = topH + 6;
      const cardH = height - topH - 16;
      stripModes.forEach((mode, mIdx) => {
        const cx = 10 + mIdx * (cardW + 8);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(cx, cardY, cardW, cardH);
        ctx.strokeStyle = mode === mainMode ? palette.cobalt : palette.line;
        ctx.lineWidth = mode === mainMode ? 1.8 : 1;
        ctx.strokeRect(cx, cardY, cardW, cardH);

        ctx.fillStyle = palette.ink;
        ctx.font = '11px system-ui';
        const title = { normal: '正常', deuteranopia: '绿色盲', tritanopia: '蓝色盲', grayscale: '黑白印刷' }[mode];
        ctx.fillText(title, cx + 8, cardY + 18);

        const sw = Math.max(8, (cardW - 16 - (colors.length - 1) * 3) / colors.length);
        colors.forEach((hex, idx) => {
          ctx.fillStyle = simHex(hex, mode);
          ctx.fillRect(cx + 8 + idx * (sw + 3), cardY + 28, sw, Math.max(18, cardH - 42));
        });
      });
    }

    const screen = createCanvas(canvas, drawMultiVision);

    function renderSwatches() {
      swatchesEl.replaceChildren();
      currentColors.forEach((hex, idx) => {
        const box = document.createElement('label');
        box.className = 'swatch';
        const picker = document.createElement('input');
        picker.type = 'color';
        picker.value = hex;
        picker.setAttribute('aria-label', `颜色 ${idx + 1}`);
        const code = document.createElement('span');
        code.textContent = hex;
        picker.addEventListener('input', () => {
          currentColors[idx] = picker.value.toUpperCase();
          code.textContent = currentColors[idx];
          refresh();
        });
        box.append(picker, code);
        swatchesEl.append(box);
      });
    }

    function refresh() {
      const preset = getPreset(presetSel.value);
      find('[data-preset-note]').textContent = preset.noteZh;
      find('[data-count-out]').textContent = countIn.value;
      const slice = activeSlice();
      const audit = cs.auditPalette(slice, '#FFFFFF');

      const minEl = find('[data-min-de]');
      minEl.textContent = `${audit.minDeltaE.toFixed(1)}`;
      find('[data-low-bg]').textContent = `${audit.lowContrastBg.length} / ${slice.length}`;
      const gradeEl = find('[data-grade]');
      const gradeLabel = { pass: '安全通过 ✓', warn: '部分偏近 !', danger: '易混风险 ✕' };
      gradeEl.textContent = gradeLabel[audit.status];
      gradeEl.style.color = audit.status === 'pass' ? palette.pass : audit.status === 'warn' ? palette.vermilion : palette.danger;

      const pairsEl = find('[data-pairs]');
      pairsEl.replaceChildren();
      const flagged = audit.pairs
        .slice()
        .sort((a, b) => a.worstDe - b.worstDe)
        .slice(0, 4);
      for (const p of flagged) {
        const div = document.createElement('div');
        div.className = `check-item check-${p.severity === 'danger' ? 'fail' : p.severity}`;
        const modeName = visionModes.find((m) => m.id === p.worstMode)?.label || p.worstMode;
        div.textContent = `${p.hexA} ↔ ${p.hexB} · 最弱视角「${modeName}」ΔE₀₀ = ${p.worstDe.toFixed(1)}`;
        pairsEl.append(div);
      }

      const virtualPalette = { nameZh: `${preset.nameZh}（前 ${slice.length} 色）`, colors: slice };
      codeEl.textContent = exportMode === 'mpl'
        ? exportMatplotlib(virtualPalette)
        : exportMode === 'sns'
          ? exportSeaborn(virtualPalette)
          : exportMode === 'typst'
            ? exportTypst(virtualPalette)
            : exportCss(virtualPalette);

      drawMultiVision(screen);
    }

    presetSel.addEventListener('change', () => {
      const p = getPreset(presetSel.value);
      currentColors = p.colors.slice();
      countIn.max = String(currentColors.length);
      if (Number(countIn.value) > currentColors.length) countIn.value = String(currentColors.length);
      renderSwatches();
      refresh();
    });
    visionSel.addEventListener('change', refresh);
    countIn.addEventListener('input', refresh);
    find('[data-sync]').addEventListener('click', () => {
      services.setActivePaletteColors(activeSlice());
      services.notify('已将当前安全色板同步至版面预览与校样室');
    });
    root.querySelectorAll('[data-exp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        exportMode = btn.dataset.exp;
        root.querySelectorAll('[data-exp]').forEach((b) => b.classList.toggle('primary', b.dataset.exp === exportMode));
        refresh();
      });
    });
    find('[data-copy]').addEventListener('click', async () => {
      try {
        if (globalThis.navigator?.clipboard?.writeText) {
          await globalThis.navigator.clipboard.writeText(codeEl.textContent);
          services.notify('已复制色板代码');
          return;
        }
      } catch {}
      services.notify('请手动全选复制代码');
    });

    find('[data-fix]').addEventListener('click', () => {
      const slice = activeSlice();
      const audit = cs.auditPalette(slice);
      const flagged = new Set(audit.lowContrastBg.map((color) => audit.colors.indexOf(color)));
      for (const pair of audit.pairs) {
        if (pair.severity === 'pass') continue;
        flagged.add(pair.i);
        flagged.add(pair.j);
      }

      let changed = 0;
      for (const index of flagged) {
        const fix = cs.suggestAccessibleFix(slice, index);
        if (!fix.changed) continue;
        slice[index] = fix.fixedHex;
        changed += 1;
      }

      if (changed) {
        currentColors.splice(0, slice.length, ...slice);
        renderSwatches();
        refresh();
      }
      const passed = cs.auditPalette(slice).status === 'pass';
      if (changed) services.notify(`已调整 ${changed} 色，${passed ? '通过色差与白底对比检查' : '仍有色差或白底对比风险'}`);
      else services.notify(passed ? '当前色板已通过色差与白底对比检查' : '本轮未找到可改善的配色');
    });

    renderSwatches();
    refresh();

    return {
      activate() { screen.resize(); refresh(); },
      deactivate() {},
      toggle() {
        const idx = (visionModes.findIndex((m) => m.id === visionSel.value) + 1) % visionModes.length;
        visionSel.value = visionModes[idx].id;
        refresh();
      },
      reset() {
        presetSel.value = 'okabeIto';
        currentColors = getPreset('okabeIto').colors.slice();
        countIn.value = '4';
        countIn.max = String(currentColors.length);
        visionSel.value = 'normal';
        renderSwatches();
        refresh();
      }
    };
  }

  const api = { mount };
  lab.paletteLab = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
