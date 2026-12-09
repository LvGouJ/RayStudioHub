(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  function mount(root, services) {
    const { specs, evaluateLayout, generateMatplotlibSnippet, generateTypstSnippet, generateLatexSnippet } = lab.journals;
    const { palette, createCanvas, drawLine, downloadCanvasPng } = lab.canvasUtils;

    root.innerHTML = `<div class="intro"><h2>期刊版面与字号标尺</h2><p>按真实物理毫米（mm）预览图内字号、线宽与像素尺寸，一键生成 Matplotlib / Typst / LaTeX 出版级配置。</p></div>
      <div class="grid">
        <div class="sheet">
          <canvas aria-label="期刊物理栏宽与字号线宽真实比例校样画布"></canvas>
          <div class="row"><button type="button" data-export>导出校样 PNG</button></div>
          <div class="stats">
            <div><span>物理宽高</span><strong data-mm>—</strong></div>
            <div><span>英寸尺寸</span><strong data-inch>—</strong></div>
            <div><span>输出像素</span><strong data-px>—</strong></div>
            <div><span>综合体检</span><strong data-verdict>—</strong></div>
          </div>
          <div class="checklist" data-checklist></div>
          <details class="inset submission-checklist">
            <summary>期刊投稿防坑速查</summary>
            <ul>
              <li>按目标期刊的最终栏宽核对字号、线宽及子图标签。</li>
              <li>按投稿指南核对文件格式、位图 DPI 和矢量图字体嵌入。</li>
              <li>缩印检查小字和细线，并用线型或符号辅助区分颜色。</li>
              <li>核对坐标轴单位、图例、误差条定义和图注。</li>
            </ul>
          </details>
        </div>
        <div class="sheet">
          <div class="row">
            <label>目标模板 <select data-spec></select></label>
            <label>栏宽类型 <select data-col></select></label>
          </div>
          <p class="hint" data-spec-note></p>
          <div class="inset">
            <div class="row"><label>纵横比 (W/H) <output data-aspect-out>1.45</output> <input type="range" min="0.8" max="2.2" step="0.05" value="1.45" data-aspect></label></div>
            <div class="row"><label>图内字号 (pt) <output data-font-out>7</output> <input type="range" min="4" max="22" step="0.5" value="7" data-font></label></div>
            <div class="row"><label>主线宽 (pt) <output data-line-out>0.8</output> <input type="range" min="0.15" max="3.0" step="0.05" value="0.8" data-line></label></div>
            <div class="row"><label>导出 DPI <output data-dpi-out>300</output> <input type="range" min="72" max="600" step="10" value="300" data-dpi></label></div>
          </div>
          <div class="inset">
            <div class="row">
              <button type="button" class="primary" data-code-tab="mpl">Matplotlib</button>
              <button type="button" data-code-tab="typst">Typst</button>
              <button type="button" data-code-tab="latex">LaTeX</button>
              <button type="button" data-copy>复制代码</button>
            </div>
            <pre class="code-box" data-code></pre>
          </div>
        </div>
      </div>`;

    const find = (sel) => root.querySelector(sel);
    const canvas = find('canvas');
    const specSel = find('[data-spec]');
    const colSel = find('[data-col]');
    const aspectIn = find('[data-aspect]');
    const fontIn = find('[data-font]');
    const lineIn = find('[data-line]');
    const dpiIn = find('[data-dpi]');
    const codeEl = find('[data-code]');
    let codeMode = 'mpl';
    let activeColors = services.getActivePaletteColors();

    for (const s of specs) specSel.add(new Option(s.nameZh, s.id));

    function populateCols() {
      const spec = specs.find((s) => s.id === specSel.value) || specs[0];
      const names = { single: '单栏', oneAndHalf: '1.5 栏', double: '双栏 / 通栏' };
      const prev = colSel.value;
      colSel.replaceChildren();
      for (const [key, mm] of Object.entries(spec.columns)) {
        colSel.add(new Option(`${names[key] || key} (${mm} mm)`, key));
      }
      if (Object.hasOwn(spec.columns, prev)) colSel.value = prev;
      find('[data-spec-note]').textContent = spec.noteZh;
    }

    function applySpecDefaults() {
      const spec = specs.find((s) => s.id === specSel.value) || specs[0];
      fontIn.value = String(spec.recFontPt);
      lineIn.value = String(spec.recLinePt);
      dpiIn.value = String(spec.minDpi);
      populateCols();
    }

    function currentConfig() {
      return {
        columnMode: colSel.value || 'single',
        aspectRatio: Number(aspectIn.value),
        fontPt: Number(fontIn.value),
        linePt: Number(lineIn.value),
        dpi: Number(dpiIn.value)
      };
    }

    function drawProof({ ctx, width, height }) {
      if (width < 80 || height < 80) return;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      const evalRes = evaluateLayout(specSel.value, currentConfig());
      const maxPaperW = width - 48;
      const maxPaperH = height - 48;
      const scale = Math.min(maxPaperW / evalRes.widthMm, maxPaperH / evalRes.heightMm, 4.2);
      const boxW = evalRes.widthMm * scale;
      const boxH = evalRes.heightMm * scale;
      const x0 = (width - boxW) / 2;
      const y0 = (height - boxH) / 2 + 4;

      // Ruler & proof frame
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = palette.cobalt;
      ctx.lineWidth = 1.5;
      ctx.fillRect(x0, y0, boxW, boxH);
      ctx.strokeRect(x0, y0, boxW, boxH);

      ctx.fillStyle = palette.muted;
      ctx.font = '11px system-ui';
      ctx.fillText(`真实比例校样 · 物理宽 ${evalRes.widthMm.toFixed(1)} mm × 高 ${evalRes.heightMm.toFixed(1)} mm`, x0, y0 - 8);

      // Inside simulated scientific plot scaled accurately by mm->pt->px
      const ptToPx = scale * (25.4 / 72);
      const pad = { l: Math.min(boxW * 0.18, 42), r: 12, t: 14, b: Math.min(boxH * 0.2, 34) };
      const px0 = x0 + pad.l;
      const py0 = y0 + pad.t;
      const pw = Math.max(20, boxW - pad.l - pad.r);
      const ph = Math.max(20, boxH - pad.t - pad.b);

      drawLine(ctx, px0, py0, px0, py0 + ph, palette.ink, Math.max(0.6, evalRes.linePt * ptToPx * 0.8));
      drawLine(ctx, px0, py0 + ph, px0 + pw, py0 + ph, palette.ink, Math.max(0.6, evalRes.linePt * ptToPx * 0.8));

      const curveColors = activeColors?.length ? activeColors : [palette.cobalt, palette.vermilion, palette.pass];
      for (let c = 0; c < Math.min(3, curveColors.length); c += 1) {
        ctx.beginPath();
        ctx.strokeStyle = curveColors[c];
        ctx.lineWidth = Math.max(0.5, evalRes.linePt * ptToPx);
        for (let i = 0; i <= 36; i += 1) {
          const t = i / 36;
          const vx = px0 + t * pw;
          const val = 0.2 + 0.65 * Math.sin(t * Math.PI * (1 + c * 0.35) + c * 0.4) ** 2;
          const vy = py0 + ph * (1 - val);
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }

      const fontPx = Math.max(5, evalRes.fontPt * ptToPx);
      ctx.fillStyle = palette.ink;
      ctx.font = `${fontPx.toFixed(1)}px system-ui`;
      ctx.fillText('Normalized Response (a.u.)', px0 + 4, py0 + fontPx);
      ctx.fillText('Time / Parameter (s)', px0 + pw * 0.32, py0 + ph + fontPx + 4);
    }

    const screen = createCanvas(canvas, drawProof);

    function refresh() {
      activeColors = services.getActivePaletteColors();
      find('[data-aspect-out]').textContent = Number(aspectIn.value).toFixed(2);
      find('[data-font-out]').textContent = fontIn.value;
      find('[data-line-out]').textContent = lineIn.value;
      find('[data-dpi-out]').textContent = dpiIn.value;

      const evalRes = evaluateLayout(specSel.value, currentConfig());
      find('[data-mm]').textContent = `${evalRes.widthMm.toFixed(1)} × ${evalRes.heightMm.toFixed(1)} mm`;
      find('[data-inch]').textContent = `${evalRes.widthIn.toFixed(2)} × ${evalRes.heightIn.toFixed(2)} in`;
      find('[data-px]').textContent = `${evalRes.pixelWidth} × ${evalRes.pixelHeight}`;
      const verdictMap = { pass: '全部达标 ✓', warn: '存在建议项 !', fail: '存在不合规项 ✕' };
      const verdictEl = find('[data-verdict]');
      verdictEl.textContent = verdictMap[evalRes.overall];
      verdictEl.style.color = evalRes.overall === 'pass' ? palette.pass : evalRes.overall === 'warn' ? palette.vermilion : palette.danger;

      const list = find('[data-checklist]');
      list.replaceChildren();
      for (const item of Object.values(evalRes.checks)) {
        const div = document.createElement('div');
        div.className = `check-item check-${item.status}`;
        div.textContent = item.messageZh;
        list.append(div);
      }

      codeEl.textContent = codeMode === 'mpl'
        ? generateMatplotlibSnippet(evalRes, activeColors)
        : codeMode === 'typst'
          ? generateTypstSnippet(evalRes)
          : generateLatexSnippet(evalRes);

      drawProof(screen);
    }

    specSel.addEventListener('change', () => { applySpecDefaults(); refresh(); });
    colSel.addEventListener('change', refresh);
    for (const input of [aspectIn, fontIn, lineIn, dpiIn]) input.addEventListener('input', refresh);
    find('[data-export]').addEventListener('click', () => {
      screen.resize();
      downloadCanvasPng(canvas, `scifig-layout-proof-${specSel.value}-${colSel.value}.png`);
      services.notify('已导出版面校样 PNG');
    });
    root.querySelectorAll('[data-code-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        codeMode = btn.dataset.codeTab;
        root.querySelectorAll('[data-code-tab]').forEach((b) => b.classList.toggle('primary', b.dataset.codeTab === codeMode));
        refresh();
      });
    });
    find('[data-copy]').addEventListener('click', async () => {
      try {
        if (globalThis.navigator?.clipboard?.writeText) {
          await globalThis.navigator.clipboard.writeText(codeEl.textContent);
          services.notify('已复制出版配置代码');
          return;
        }
      } catch {}
      services.notify('请全选代码块手动复制');
    });

    applySpecDefaults();
    refresh();

    return {
      activate() { screen.resize(); refresh(); },
      deactivate() {},
      toggle() {
        const idx = (specs.findIndex((s) => s.id === specSel.value) + 1) % specs.length;
        specSel.value = specs[idx].id;
        applySpecDefaults();
        refresh();
      },
      reset() {
        specSel.value = 'nature';
        aspectIn.value = '1.45';
        applySpecDefaults();
        refresh();
      }
    };
  }

  const api = { mount };
  lab.layoutLab = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
