(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  const presets = [
    {
      id: 'okabeIto',
      nameZh: 'Okabe-Ito 色盲安全经典（8色）',
      category: '定性分类',
      kind: 'categorical',
      recommended: true,
      colors: ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#D55E00', '#CC79A7', '#000000'],
      noteZh: 'Nature / Cell / IEEE 广泛推荐的通用无障碍色板，红绿蓝色盲均具备稳定区分度。'
    },
    {
      id: 'tolBright',
      nameZh: 'Paul Tol Bright（7色）',
      category: '定性分类',
      kind: 'categorical',
      recommended: true,
      colors: ['#4477AA', '#EE6677', '#228833', '#CCBB44', '#66CCEE', '#AA3377', '#BBBBBB'],
      noteZh: '对比清晰且白底印刷稳健，适合折线图、散点分组与分组柱状图。'
    },
    {
      id: 'tolMuted',
      nameZh: 'Paul Tol Muted（9色）',
      category: '定性分类',
      kind: 'categorical',
      recommended: true,
      colors: ['#332288', '#88CCEE', '#44AA99', '#117733', '#999933', '#DDCC77', '#CC6677', '#882255', '#AA4499'],
      noteZh: '低饱和学术纸面风格，多组曲线同图时不易刺眼。'
    },
    {
      id: 'natureNpg',
      nameZh: 'Nature NPG 常用科研风（7色）',
      category: '期刊风格',
      kind: 'categorical',
      recommended: true,
      colors: ['#E64B35', '#4DBBD5', '#00A087', '#3C5488', '#F39B7F', '#8491B4', '#91D1C2'],
      noteZh: '学术出版高频色板；与邻近浅色同图时建议配合线型或填充纹理区分。'
    },
    {
      id: 'scienceAaas',
      nameZh: 'Science AAAS 常用科研风（7色）',
      category: '期刊风格',
      kind: 'categorical',
      recommended: true,
      colors: ['#3B4992', '#EE0000', '#008B45', '#631879', '#008280', '#BB0021', '#5F559B'],
      noteZh: '高饱和印刷色板，建议单张图只取前 4–5 个区分度最高的颜色。'
    },
    {
      id: 'viridis',
      nameZh: 'Viridis 感知均匀连续色阶',
      category: '连续热图',
      kind: 'sequential',
      recommended: true,
      colors: ['#440154', '#443983', '#31688E', '#21918C', '#35B779', '#90D743', '#FDE725'],
      noteZh: '亮度单调递增，色盲友好且黑白打印不丢层次。'
    },
    {
      id: 'cividis',
      nameZh: 'Cividis 极度色盲友好色阶',
      category: '连续热图',
      kind: 'sequential',
      recommended: true,
      colors: ['#00224E', '#2A3F6D', '#575D6D', '#7C7B78', '#A59C74', '#D1C05E', '#FEE838'],
      noteZh: '专为红绿色盲优化的蓝-黄单调亮度渐变，黑白印刷几乎零畸变。'
    },
    {
      id: 'rdBu',
      nameZh: 'RdBu 发散零点色阶',
      category: '正负发散',
      kind: 'diverging',
      recommended: true,
      colors: ['#B2182B', '#D6604D', '#F4A582', '#F7F7F7', '#92C5DE', '#4393C3', '#2166AC'],
      noteZh: '适合相关系数矩阵、残差与正负对称偏离数据。'
    },
    {
      id: 'jetBad',
      nameZh: 'Jet 彩虹色阶（反面警示）',
      category: '反面教材',
      kind: 'sequential',
      recommended: false,
      colors: ['#00007F', '#0000FF', '#00FFFF', '#7FFF7F', '#FFFF00', '#FF7F00', '#7F0000'],
      noteZh: '青/黄段亮度剧烈跳跃会在平滑场中制造虚假边界，灰度打印直接折叠，请勿用于论文主图。'
    }
  ];

  function getPreset(id) {
    return presets.find((p) => p.id === id) || presets[0];
  }

  function exportMatplotlib(palette) {
    const list = palette.colors.map((c) => `'${c}'`).join(', ');
    return [
      'import matplotlib.pyplot as plt',
      'from cycler import cycler',
      '',
      `# ${palette.nameZh}`,
      `PALETTE = [${list}]`,
      "plt.rcParams['axes.prop_cycle'] = cycler(color=PALETTE)"
    ].join('\n');
  }

  function exportSeaborn(palette) {
    const list = palette.colors.map((c) => `'${c}'`).join(', ');
    return [
      'import seaborn as sns',
      '',
      `# ${palette.nameZh}`,
      `sns.set_palette(sns.color_palette([${list}]))`
    ].join('\n');
  }

  function exportTypst(palette) {
    const items = palette.colors.map((c, idx) => `  rgb("${c}"), // c${idx + 1}`).join('\n');
    return `// ${palette.nameZh}\n#let sci_palette = (\n${items}\n)`;
  }

  function exportCss(palette) {
    const vars = palette.colors.map((c, idx) => `  --fig-color-${idx + 1}: ${c};`).join('\n');
    return `/* ${palette.nameZh} */\n:root {\n${vars}\n}`;
  }

  const api = { presets, getPreset, exportMatplotlib, exportSeaborn, exportTypst, exportCss };
  lab.palettes = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
