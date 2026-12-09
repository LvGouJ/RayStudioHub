(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  const modes = [
    { id: 'deuteranopia', label: '绿色盲 (Deuteranopia)' },
    { id: 'protanopia', label: '红色盲 (Protanopia)' },
    { id: 'tritanopia', label: '蓝色盲 (Tritanopia)' },
    { id: 'grayscale', label: '黑白打印 (Grayscale)' }
  ];

  function mount(root, services) {
    const cs = lab.colorScience;
    const { palette, createCanvas, clamp } = lab.canvasUtils;

    root.innerHTML = `<div class="intro"><h2>本地论文图分屏校样室</h2><p>直接拖入你的 PNG/JPG/SVG 论文图（或使用内置科研示例图），本地实时做色盲与黑白打印分屏对比、提取主色并诊断冲突。</p></div>
      <div class="grid">
        <div class="sheet">
          <canvas class="tall-canvas" aria-label="论文插图原图与色盲灰度分屏校样画布"></canvas>
          <div class="row">
            <button type="button" class="primary" data-view="split">分屏滑块对比</button>
            <button type="button" data-view="quad">2×2 四视角同屏</button>
          </div>
          <div class="row">
            <label>分屏对比线 <output data-split-out>50%</output> <input type="range" min="0" max="100" step="1" value="50" data-split></label>
            <label>右侧模拟模式 <select data-mode></select></label>
          </div>
          <label><input type="checkbox" data-thumbnail> 低分辨率缩印可读性预览（40%）</label>
          <small class="hint">可直接拖动画布分割线，检查缩印后的文字、细线与颜色区分。</small>
          <small class="hint" data-img-info>当前显示：内置科研示例图（200×135 mm 多分组折线与热力条）</small>
        </div>
        <div class="sheet">
          <div class="dropzone" data-dropzone tabindex="0">
            <p><strong>拖放论文图到这里，或点击选择本地图片</strong></p>
            <small class="hint">支持 PNG / JPG / SVG，图像仅在本地内存处理，不上传网络。</small>
            <input type="file" accept="image/*" hidden data-file>
          </div>
          <div class="row">
            <button type="button" data-sample>恢复内置科研示例图</button>
            <button type="button" class="primary" data-export>导出分屏校样 PNG</button>
          </div>
          <div class="inset">
            <h3>自动提取主色与色盲体检</h3>
            <div class="swatches" data-dom-swatches></div>
            <div class="checklist" data-dom-audit></div>
          </div>
        </div>
      </div>`;

    const find = (sel) => root.querySelector(sel);
    const canvas = find('canvas');
    const splitIn = find('[data-split]');
    const thumbnailIn = find('[data-thumbnail]');
    thumbnailIn.checked = false;
    const modeSel = find('[data-mode]');
    const dropzone = find('[data-dropzone]');
    const fileIn = find('[data-file]');
    const infoEl = find('[data-img-info]');
    const swatchesEl = find('[data-dom-swatches]');
    const auditEl = find('[data-dom-audit]');

    for (const m of modes) modeSel.add(new Option(m.label, m.id));

    let sourceCanvas = null;
    let simulatedCanvas = null;
    let simMode = 'deuteranopia';
    let viewMode = 'split';
    let split = 0.5;
    let dominantColors = [];
    let imageBounds = null;
    let dragPointer = null;
    const quadCache = {};
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'ew-resize';

    function buildSyntheticSample() {
      const doc = root.ownerDocument;
      const off = doc.createElement('canvas');
      off.width = 720;
      off.height = 460;
      const ctx = off.getContext('2d');
      if (!ctx) return off;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, off.width, off.height);
      const cols = services.getActivePaletteColors();
      const seriesColors = cols.length >= 3 ? cols : ['#E69F00', '#56B4E9', '#009E73', '#0072B2'];
      ctx.strokeStyle = '#16181D';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, 42);
      ctx.lineTo(64, 390);
      ctx.lineTo(676, 390);
      ctx.stroke();

      ctx.fillStyle = '#16181D';
      ctx.font = 'bold 16px system-ui';
      ctx.fillText('Ablation & Sensitivity Curves (Sample Proof)', 76, 34);

      for (let c = 0; c < Math.min(4, seriesColors.length); c += 1) {
        ctx.beginPath();
        ctx.strokeStyle = seriesColors[c];
        ctx.lineWidth = 3.5;
        for (let i = 0; i <= 40; i += 1) {
          const t = i / 40;
          const yVal = 0.15 + 0.72 * (1 - Math.exp(-(2.5 + c * 0.8) * t)) * (0.9 + 0.1 * Math.cos(t * 8 + c));
          const x = 64 + t * 590;
          const y = 390 - yVal * 320;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      return off;
    }

    function renderSimCanvas(imgData, modeName, existing) {
      const doc = root.ownerDocument;
      const w = sourceCanvas.width;
      const h = sourceCanvas.height;
      const target = existing || doc.createElement('canvas');
      target.width = w;
      target.height = h;
      const dCtx = target.getContext('2d');
      if (!dCtx || typeof dCtx.createImageData !== 'function') return target;
      const out = dCtx.createImageData(w, h);
      const src = imgData.data;
      const dst = out.data;
      for (let i = 0; i < src.length; i += 4) {
        const sim = cs.simulateCVD({ r: src[i], g: src[i + 1], b: src[i + 2] }, modeName);
        dst[i] = sim.r;
        dst[i + 1] = sim.g;
        dst[i + 2] = sim.b;
        dst[i + 3] = src[i + 3];
      }
      dCtx.putImageData(out, 0, 0);
      return target;
    }

    function rebuildSimulated() {
      if (!sourceCanvas) return;
      const w = sourceCanvas.width;
      const h = sourceCanvas.height;
      const sCtx = sourceCanvas.getContext('2d');
      if (!w || !h || !sCtx || typeof sCtx.getImageData !== 'function') {
        dominantColors = [];
        simulatedCanvas = null;
        renderAudit();
        return;
      }
      const imgData = sCtx.getImageData(0, 0, w, h);
      dominantColors = cs.extractDominantColors(imgData.data, 6);
      simulatedCanvas = renderSimCanvas(imgData, simMode, simulatedCanvas);
      for (const m of ['protanopia', 'deuteranopia', 'grayscale']) {
        quadCache[m] = renderSimCanvas(imgData, m, quadCache[m]);
      }
      renderAudit();
    }

    function renderAudit() {
      swatchesEl.replaceChildren();
      auditEl.replaceChildren();
      const nonPaper = dominantColors.filter((d) => cs.contrastRatio(d.rgb, { r: 255, g: 255, b: 255 }) > 1.25);
      for (const item of dominantColors) {
        const chip = document.createElement('div');
        chip.className = 'swatch';
        chip.innerHTML = `<span style="display:inline-block;width:16px;height:16px;border-radius:4px;border:1px solid #D8D5CB;background:${item.hex}"></span><span>${item.hex} · ${(item.share * 100).toFixed(0)}%</span>`;
        swatchesEl.append(chip);
      }
      if (nonPaper.length >= 2) {
        const audit = cs.auditPalette(nonPaper.map((d) => d.hex), '#FFFFFF');
        const summary = document.createElement('div');
        summary.className = `check-item check-${audit.status === 'danger' ? 'fail' : audit.status}`;
        summary.textContent = `非背景主色最差色对 ΔE₀₀ = ${audit.minDeltaE.toFixed(1)}（${audit.status === 'pass' ? '色盲区分安全' : audit.status === 'warn' ? '部分颜色较接近' : '存在色盲易混风险'}）`;
        auditEl.append(summary);
      } else {
        const note = document.createElement('div');
        note.className = 'check-item';
        note.textContent = '图像主要由纯背景或单色构成，暂无多组对比主色。';
        auditEl.append(note);
      }
    }

    function draw({ ctx, width, height }) {
      imageBounds = null;
      if (width < 80 || height < 80) return;
      ctx.clearRect(0, 0, width, height);
      if (!sourceCanvas || !sourceCanvas.width || !sourceCanvas.height) return;
      if (viewMode === 'quad') {
        const cells = [
          { title: '原图 (Normal)', img: sourceCanvas },
          { title: '红色盲 (Protanopia)', img: quadCache.protanopia || simulatedCanvas },
          { title: '绿色盲 (Deuteranopia)', img: quadCache.deuteranopia || simulatedCanvas },
          { title: '黑白打印 (Grayscale)', img: quadCache.grayscale || simulatedCanvas }
        ];
        const gap = 10;
        const cellW = (width - gap * 3) / 2;
        const cellH = (height - gap * 3) / 2;
        cells.forEach((cell, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const cx = gap + col * (cellW + gap);
          const cy = gap + row * (cellH + gap);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(cx, cy, cellW, cellH);
          ctx.strokeStyle = palette.line;
          ctx.strokeRect(cx, cy, cellW, cellH);
          if (cell.img && typeof ctx.drawImage === 'function') {
            const s = Math.min((cellW - 8) / cell.img.width, (cellH - 24) / cell.img.height) * (thumbnailIn.checked ? 0.4 : 1);
            const rw = cell.img.width * s;
            const rh = cell.img.height * s;
            const raster = thumbnailIn.checked ? thumbnailOf(cell.img, rw, rh) : cell.img;
            ctx.drawImage(raster, cx + (cellW - rw) / 2, cy + 20 + (cellH - 22 - rh) / 2, rw, rh);
          }
          ctx.fillStyle = palette.ink;
          ctx.font = 'bold 11px system-ui';
          ctx.fillText(cell.title, cx + 6, cy + 14);
        });
        return;
      }

      const scale = Math.min((width - 20) / sourceCanvas.width, (height - 20) / sourceCanvas.height)
        * (thumbnailIn.checked ? 0.4 : 1);
      const dw = sourceCanvas.width * scale;
      const dh = sourceCanvas.height * scale;
      const dx = (width - dw) / 2;
      const dy = (height - dh) / 2;
      imageBounds = { dx, dy, dw, dh };
      // Render to a small raster first, including on high-DPI displays.
      const proofSource = thumbnailIn.checked ? thumbnailOf(sourceCanvas, dw, dh) : sourceCanvas;
      const proofSim = thumbnailIn.checked && simulatedCanvas ? thumbnailOf(simulatedCanvas, dw, dh) : simulatedCanvas;
      const cutX = dx + dw * split;

      if (typeof ctx.drawImage === 'function') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx, dy, Math.max(0, cutX - dx), dh);
        ctx.clip();
        ctx.drawImage(proofSource, dx, dy, dw, dh);
        ctx.restore();

        if (simulatedCanvas) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(cutX, dy, Math.max(0, dx + dw - cutX), dh);
          ctx.clip();
          ctx.drawImage(proofSim, dx, dy, dw, dh);
          ctx.restore();
        }
      }

      ctx.strokeStyle = palette.cobalt;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cutX, dy);
      ctx.lineTo(cutX, dy + dh);
      ctx.stroke();

      ctx.fillStyle = palette.ink;
      ctx.font = '11px system-ui';
      ctx.fillText('原图', dx + 6, dy + 16);
      ctx.fillText(modes.find((m) => m.id === simMode)?.label || simMode, Math.min(dx + dw - 120, cutX + 6), dy + 16);
    }

    function thumbnailOf(source, width, height) {
      const small = root.ownerDocument.createElement('canvas');
      small.width = Math.max(1, Math.round(width));
      small.height = Math.max(1, Math.round(height));
      small.getContext('2d').drawImage(source, 0, 0, small.width, small.height);
      return small;
    }

    const screen = createCanvas(canvas, draw);

    function setSplit(value) {
      split = Number.isFinite(value) ? clamp(value, 0, 1) : 0.5;
      splitIn.value = String(Math.round(split * 100));
      find('[data-split-out]').textContent = `${Math.round(split * 100)}%`;
      draw(screen);
    }

    function pointerCoords(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * screen.width / rect.width,
        y: (event.clientY - rect.top) * screen.height / rect.height
      };
    }

    function moveDivider(event) {
      if (!imageBounds) return;
      const { x } = pointerCoords(event);
      setSplit((x - imageBounds.dx) / imageBounds.dw);
    }

    function endDrag() {
      const id = dragPointer;
      dragPointer = null;
      if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }

    root.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        viewMode = btn.dataset.view;
        root.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('primary', b.dataset.view === viewMode));
        endDrag();
        draw(screen);
      });
    });

    canvas.addEventListener('pointerdown', (event) => {
      if (viewMode !== 'split' || dragPointer !== null || (event.button !== undefined && event.button !== 0) || !imageBounds) return;
      const { x, y } = pointerCoords(event);
      const { dx, dy, dw, dh } = imageBounds;
      if (Math.abs(x - (dx + dw * split)) > 16 || y < dy || y > dy + dh) return;
      canvas.setPointerCapture(event.pointerId);
      dragPointer = event.pointerId;
      event.preventDefault();
      moveDivider(event);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (event.pointerId === dragPointer) moveDivider(event);
    });
    canvas.addEventListener('pointerup', (event) => {
      if (event.pointerId === dragPointer) { moveDivider(event); endDrag(); }
    });
    canvas.addEventListener('pointercancel', (event) => { if (event.pointerId === dragPointer) endDrag(); });
    canvas.addEventListener('lostpointercapture', (event) => { if (event.pointerId === dragPointer) dragPointer = null; });
    thumbnailIn.addEventListener('change', () => { endDrag(); draw(screen); });

    function loadSample() {
      sourceCanvas = buildSyntheticSample();
      infoEl.textContent = '当前显示：内置科研示例图（720×460 px）';
      rebuildSimulated();
      draw(screen);
    }

    function loadFile(file) {
      if (!file || typeof FileReader !== 'function' || typeof Image !== 'function') return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const doc = root.ownerDocument;
          const off = doc.createElement('canvas');
          const maxDim = 1200;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          off.width = Math.max(1, Math.round(img.width * scale));
          off.height = Math.max(1, Math.round(img.height * scale));
          const ctx = off.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, off.width, off.height);
          ctx.drawImage(img, 0, 0, off.width, off.height);
          sourceCanvas = off;
          infoEl.textContent = `已加载本地图片：${file.name}（${img.width}×${img.height} px）`;
          rebuildSimulated();
          draw(screen);
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    }

    splitIn.addEventListener('input', () => {
      setSplit(Number(splitIn.value) / 100);
    });
    modeSel.addEventListener('change', () => {
      simMode = modeSel.value;
      rebuildSimulated();
      draw(screen);
    });
    find('[data-sample]').addEventListener('click', loadSample);
    dropzone.addEventListener('click', () => fileIn.click());
    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('active'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('active'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('active');
      if (e.dataTransfer?.files?.[0]) loadFile(e.dataTransfer.files[0]);
    });
    fileIn.addEventListener('change', () => { if (fileIn.files?.[0]) loadFile(fileIn.files[0]); });

    find('[data-export]').addEventListener('click', () => {
      if (typeof canvas.toDataURL !== 'function') return;
      const url = canvas.toDataURL('image/png');
      const a = root.ownerDocument.createElement('a');
      a.href = url;
      a.download = `scifig-proof-${simMode}.png`;
      root.ownerDocument.body?.append(a);
      a.click();
      a.remove();
      services.notify('已导出分屏校样 PNG');
    });

    loadSample();

    return {
      activate() { screen.resize(); draw(screen); },
      deactivate() { endDrag(); },
      toggle() {
        const idx = (modes.findIndex((m) => m.id === simMode) + 1) % modes.length;
        simMode = modes[idx].id;
        modeSel.value = simMode;
        rebuildSimulated();
        draw(screen);
      },
      reset() {
        endDrag();
        viewMode = 'split';
        root.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('primary', b.dataset.view === 'split'));
        thumbnailIn.checked = false;
        split = 0.5;
        splitIn.value = '50';
        find('[data-split-out]').textContent = '50%';
        simMode = 'deuteranopia';
        modeSel.value = simMode;
        loadSample();
      }
    };
  }

  const api = { mount };
  lab.inspectorLab = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
