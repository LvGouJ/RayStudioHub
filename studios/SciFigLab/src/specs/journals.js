(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  const specs = [
    {
      id: 'nature',
      nameZh: 'Nature 期刊',
      columns: { single: 89, oneAndHalf: 136, double: 183 },
      minFontPt: 5, recFontPt: 7, minLinePt: 0.25, recLinePt: 0.75, minDpi: 300,
      noteZh: 'Nature 正文字号较小，图内标签建议 7 pt、最低不低于 5 pt，矢量优先、位图 ≥ 300 dpi。'
    },
    {
      id: 'science',
      nameZh: 'Science 期刊',
      columns: { single: 57, oneAndHalf: 121, double: 184 },
      minFontPt: 6, recFontPt: 7.5, minLinePt: 0.35, recLinePt: 0.75, minDpi: 300,
      noteZh: 'Science 单栏仅 57 mm，极易因缩图导致字号过小，尽量直接按 57/121/184 mm 物理尺寸出图。'
    },
    {
      id: 'ieee',
      nameZh: 'IEEE Transactions',
      columns: { single: 88.9, double: 181 },
      minFontPt: 7, recFontPt: 8, minLinePt: 0.5, recLinePt: 1.0, minDpi: 300,
      noteZh: 'IEEE 双栏排版单栏约 3.5 in (88.9 mm)，线条图若含位图建议 ≥ 600 dpi，常规插图 ≥ 300 dpi。'
    },
    {
      id: 'mcm',
      nameZh: '美赛 MCM/ICM',
      columns: { single: 80, double: 165 },
      minFontPt: 8, recFontPt: 9.5, minLinePt: 0.6, recLinePt: 1.1, minDpi: 300,
      noteZh: '美赛评委快速扫图，通栏图宽约 165 mm，图注与坐标轴字号宜在 9–10 pt，保证一眼可读。'
    },
    {
      id: 'cumcm',
      nameZh: '国赛 CUMCM',
      columns: { single: 75, double: 155 },
      minFontPt: 8, recFontPt: 10, minLinePt: 0.6, recLinePt: 1.2, minDpi: 300,
      noteZh: '国赛 Word/LaTeX 版芯约 155 mm，中文图注注意字体清晰度与中英混排字号一致。'
    },
    {
      id: 'slides',
      nameZh: '答辩演示 PPT (16:9)',
      columns: { single: 140, double: 280 },
      minFontPt: 14, recFontPt: 18, minLinePt: 1.2, recLinePt: 2.2, minDpi: 150,
      noteZh: '投影仪下细线和 8 pt 小字完全看不清，线条加粗到 2 pt 左右，字号不少于 14 pt。'
    }
  ];

  function getSpec(id) {
    return specs.find((s) => s.id === id) || specs[0];
  }

  function evaluateLayout(specId, config = {}) {
    const spec = getSpec(specId);
    const columnMode = Object.hasOwn(spec.columns, config.columnMode) ? config.columnMode : 'single';
    // Bound export dimensions; NaN/missing values use defaults, infinities clamp.
    const bounded = (value, fallback, min, max) => {
      const n = value == null || value === '' ? fallback : Number(value);
      return Math.max(min, Math.min(max, Number.isNaN(n) ? fallback : n));
    };
    const aspectRatio = bounded(config.aspectRatio, 1.45, 0.4, 3);
    const fontPt = bounded(config.fontPt, spec.recFontPt, 1, 144);
    const linePt = bounded(config.linePt, spec.recLinePt, 0.05, 20);
    const dpi = Math.round(bounded(config.dpi, spec.minDpi, 36, 2400));

    const widthMm = spec.columns[columnMode];
    const heightMm = widthMm / aspectRatio;
    const widthIn = widthMm / 25.4;
    const heightIn = heightMm / 25.4;
    const pixelWidth = Math.round(widthIn * dpi);
    const pixelHeight = Math.round(heightIn * dpi);

    const fontCheck = fontPt < spec.minFontPt
      ? { status: 'fail', messageZh: `字号 ${fontPt} pt 低于底线 ${spec.minFontPt} pt，缩印后几乎无法辨认。` }
      : fontPt < spec.recFontPt
        ? { status: 'warn', messageZh: `字号 ${fontPt} pt 勉强过线，建议提升至 ${spec.recFontPt} pt。` }
        : { status: 'pass', messageZh: `字号 ${fontPt} pt 符合推荐阅读尺度。` };

    const lineCheck = linePt < spec.minLinePt
      ? { status: 'fail', messageZh: `线宽 ${linePt} pt 过细（< ${spec.minLinePt} pt），印刷或投影易断线。` }
      : linePt < spec.recLinePt
        ? { status: 'warn', messageZh: `线宽 ${linePt} pt 可印刷，建议加粗至 ${spec.recLinePt} pt。` }
        : { status: 'pass', messageZh: `线宽 ${linePt} pt 清晰稳健。` };

    const dpiCheck = dpi < spec.minDpi
      ? { status: 'fail', messageZh: `分辨率 ${dpi} dpi 低于目标 ${spec.minDpi} dpi，文字边缘将出现锯齿。` }
      : { status: 'pass', messageZh: `分辨率 ${dpi} dpi 满足出版输出要求（${pixelWidth}×${pixelHeight} px）。` };

    const aspectCheck = aspectRatio < 0.7 || aspectRatio > 2.4
      ? { status: 'warn', messageZh: `纵横比 ${aspectRatio.toFixed(2)} 偏极端，注意版面留白与标签挤压。` }
      : { status: 'pass', messageZh: `纵横比 ${aspectRatio.toFixed(2)} 比例协调。` };

    const checks = { font: fontCheck, line: lineCheck, dpi: dpiCheck, aspect: aspectCheck };
    const statuses = Object.values(checks).map((c) => c.status);
    const overall = statuses.includes('fail') ? 'fail' : statuses.includes('warn') ? 'warn' : 'pass';

    return {
      spec, columnMode, aspectRatio, fontPt, linePt, dpi,
      widthMm, heightMm, widthIn, heightIn, pixelWidth, pixelHeight,
      checks, overall
    };
  }

  function generateMatplotlibSnippet(evalResult, paletteColors) {
    const colorsLine = paletteColors?.length
      ? `from cycler import cycler\nplt.rcParams['axes.prop_cycle'] = cycler(color=[${paletteColors.map((c) => `'${c}'`).join(', ')}])\n`
      : '';
    return [
      'import matplotlib.pyplot as plt',
      '',
      `# ${evalResult.spec.nameZh} (${evalResult.widthMm.toFixed(1)} × ${evalResult.heightMm.toFixed(1)} mm @ ${evalResult.dpi} dpi)`,
      'plt.rcParams.update({',
      `    'figure.figsize': (${evalResult.widthIn.toFixed(3)}, ${evalResult.heightIn.toFixed(3)}),`,
      `    'figure.dpi': ${evalResult.dpi},`,
      `    'savefig.dpi': ${evalResult.dpi},`,
      `    'font.size': ${evalResult.fontPt},`,
      `    'axes.titlesize': ${(evalResult.fontPt + 1).toFixed(1)},`,
      `    'axes.labelsize': ${evalResult.fontPt},`,
      `    'xtick.labelsize': ${Math.max(5, evalResult.fontPt - 1).toFixed(1)},`,
      `    'ytick.labelsize': ${Math.max(5, evalResult.fontPt - 1).toFixed(1)},`,
      `    'lines.linewidth': ${evalResult.linePt},`,
      "    'axes.spines.top': False,",
      "    'axes.spines.right': False,",
      '})',
      colorsLine.trimEnd()
    ].filter(Boolean).join('\n');
  }

  function generateTypstSnippet(evalResult) {
    return [
      `// ${evalResult.spec.nameZh} · 物理尺寸 ${evalResult.widthMm.toFixed(1)}mm × ${evalResult.heightMm.toFixed(1)}mm`,
      '#figure(',
      `  image("figures/main.pdf", width: ${evalResult.widthMm.toFixed(1)}mm),`,
      '  caption: [实验对比与误差分布（建议图内字号与正文保持协调）],',
      ') <fig:main>'
    ].join('\n');
  }

  function generateLatexSnippet(evalResult) {
    return [
      `% ${evalResult.spec.nameZh} · ${evalResult.widthMm.toFixed(1)}mm × ${evalResult.heightMm.toFixed(1)}mm`,
      '\\begin{figure}[htbp]',
      '  \\centering',
      `  \\includegraphics[width=${evalResult.widthMm.toFixed(1)}mm]{figures/main.pdf}`,
      '  \\caption{实验对比与误差分布}',
      '  \\label{fig:main}',
      '\\end{figure}'
    ].join('\n');
  }

  const api = { specs, getSpec, evaluateLayout, generateMatplotlibSnippet, generateTypstSnippet, generateLatexSnippet };
  lab.journals = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
