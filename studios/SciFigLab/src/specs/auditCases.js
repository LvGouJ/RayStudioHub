(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  function mean(values) {
    return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
  }

  function sd(values) {
    if (values.length < 2) return 0;
    const m = mean(values);
    return Math.sqrt(values.reduce((sum, v) => sum + (v - m) ** 2, 0) / values.length);
  }

  function quartiles(values) {
    if (!values.length) return { min: 0, q1: 0, median: 0, q3: 0, max: 0 };
    const sorted = values.slice().sort((a, b) => a - b);
    const pick = (q) => {
      const pos = q * (sorted.length - 1);
      const lo = Math.floor(pos);
      const hi = Math.ceil(pos);
      return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
    };
    return { min: sorted[0], q1: pick(0.25), median: pick(0.5), q3: pick(0.75), max: sorted[sorted.length - 1] };
  }

  function kde1d(values, grid, bandwidth = 6) {
    if (!values.length) return grid.map(() => 0);
    if (!Number.isFinite(bandwidth) || bandwidth <= 0) bandwidth = 6;
    const factor = 1 / (values.length * bandwidth * Math.sqrt(2 * Math.PI));
    return grid.map((x) => {
      let sum = 0;
      for (const v of values) {
        const z = (x - v) / bandwidth;
        sum += Math.exp(-0.5 * (z ** 2));
      }
      return sum * factor;
    });
  }

  function colormapSample(colors, t) {
    const u = Math.max(0, Math.min(1, Number(t) || 0));
    if (colors.length <= 1) return lab.colorScience.hexToRgb(colors[0]);
    const scaled = u * (colors.length - 1);
    const i = Math.min(colors.length - 2, Math.floor(scaled));
    const f = scaled - i;
    const c1 = lab.colorScience.hexToRgb(colors[i]);
    const c2 = lab.colorScience.hexToRgb(colors[i + 1]);
    return {
      r: Math.round(c1.r + (c2.r - c1.r) * f),
      g: Math.round(c1.g + (c2.g - c1.g) * f),
      b: Math.round(c1.b + (c2.b - c1.b) * f)
    };
  }

  // Deterministic unimodal vs bimodal groups sharing mean=50.0 and sd=18.0
  const unimodal = [
    18, 24, 28, 32, 35, 38, 41, 43, 45, 47, 48, 50,
    50, 52, 53, 55, 57, 59, 62, 65, 68, 72, 76, 82
  ];
  const rawBimodal = [
    26, 28, 29, 30, 31, 32, 32, 33, 34, 35, 36, 38,
    62, 64, 65, 66, 67, 68, 68, 69, 70, 71, 72, 74
  ];
  const targetMean = mean(unimodal);
  const targetSd = sd(unimodal);
  const rawMean = mean(rawBimodal);
  const rawSd = sd(rawBimodal);
  const bimodal = rawBimodal.map((v) => Number((targetMean + ((v - rawMean) / rawSd) * targetSd).toFixed(2)));

  const truncatedY = {
    id: 'truncatedY',
    titleZh: '截断 Y 轴 vs 零基线柱状图',
    summaryZh: '把柱状图起点设在 95% 会让 3.2% 的真实差异在视觉上被夸大成接近 2 倍。柱状图用面积编码数量，原则上必须从零基线出发；只关注微差时应改用带误差棒的散点/点图。',
    groups: [
      { label: '基线模型', value: 98.2 },
      { label: '改进模型', value: 101.4 }
    ]
  };

  const dynamiteVsBimodal = {
    id: 'dynamiteVsBimodal',
    titleZh: '“炸药柱状图”掩盖双峰分布',
    summaryZh: '两组数据的均值（约 50）和标准差（约 17.1）完全相同：A 组呈单峰集中，B 组却是明显两极分化。只画 Mean ± SD 的柱状图会彻底掩盖这一结构。',
    groupA: unimodal,
    groupB: bimodal
  };

  const jetVsCividis = {
    id: 'jetVsCividis',
    titleZh: 'Jet 彩虹色阶伪边界 vs Cividis 单调亮度',
    summaryZh: '平滑上升的标量场用 Jet 绘制会在青色与黄色段产生刺眼亮带，让人误以为存在突变阈值；改用 Cividis/Viridis 后亮度和数值同步单调变化。',
    samples: Array.from({ length: 64 }, (_, i) => i / 63),
    // Shared smooth field on [0, 1]²: tilted Gaussian plus a gentle ramp.
    scalarField(x, y) {
      const u = (x - 0.48) + 0.45 * (y - 0.5);
      const v = (y - 0.5) - 0.3 * (x - 0.48);
      return Math.min(1, 0.72 * Math.exp(-9 * u * u - 18 * v * v) + 0.28 * x);
    }
  };

  const dualAxis = {
    id: 'dualAxis',
    titleZh: '双 Y 轴缩放错觉 vs 分面小倍数图',
    summaryZh: '通过随意拉伸右侧坐标轴，两条几乎独立变化的曲线可以被人为“凑”出虚假交叉和强相关假象。推荐使用归一化对比或上下分面小倍数图（Small Multiples）。',
    labels: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'],
    seriesA: [22, 25, 29, 34, 37, 42, 46, 51],
    seriesB: [120, 121, 123, 122, 124, 125, 124, 126]
  };

  const cases = [truncatedY, dynamiteVsBimodal, jetVsCividis, dualAxis];

  const api = { mean, sd, quartiles, kde1d, colormapSample, truncatedY, dynamiteVsBimodal, jetVsCividis, dualAxis, cases };
  lab.auditCases = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
