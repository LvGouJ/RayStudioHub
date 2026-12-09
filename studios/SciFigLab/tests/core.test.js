'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const colorScience = require('../src/color/colorScience.js');
const palettes = require('../src/color/palettes.js');
const journals = require('../src/specs/journals.js');
const auditCases = require('../src/specs/auditCases.js');

function near(actual, expected, tolerance = 1e-4) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≉ ${expected}（容差 ${tolerance}）`);
}

test('边界：非法 HEX、空像素与透明图像', () => {
  for (const hex of ['', '#', '#12', '#12345G', '#12345678', 'red', null, undefined]) {
    assert.deepEqual(colorScience.hexToRgb(hex), { r: 0, g: 0, b: 0 });
  }
  assert.deepEqual(colorScience.hexToRgb(' #aBc '), { r: 170, g: 187, b: 204 });
  for (const data of [[], new Uint8ClampedArray(0), new Uint8ClampedArray([255, 0, 0, 0, 0, 255, 0, 0])]) {
    assert.deepEqual(colorScience.extractDominantColors(data), []);
  }
  assert.deepEqual(colorScience.extractDominantColors([255, 0, 0, 255], 0), []);
  assert.deepEqual(colorScience.extractDominantColors([255, 0, 0]), []);
});

test('CIEDE2000：零色度、黑白、色相跨零与 Sharma 边界参考值', () => {
  const neutral = { L: 50, a: 0, b: 0 };
  assert.equal(colorScience.deltaE2000(neutral, neutral), 0);
  near(colorScience.deltaE2000({ L: 0, a: 0, b: 0 }, { L: 100, a: 0, b: 0 }), 100);
  const pairs = [
    [neutral, { L: 50, a: -1, b: 2 }, 2.3669],
    [{ L: 50, a: 2.49, b: -0.001 }, { L: 50, a: -2.49, b: 0.001 }, 7.1792],
    [{ L: 50, a: 20, b: -0.01 }, { L: 50, a: 20, b: 0.01 }, null]
  ];
  for (const [a, b, expected] of pairs) {
    const de = colorScience.deltaE2000(a, b);
    assert.ok(Number.isFinite(de) && de >= 0);
    near(de, colorScience.deltaE2000(b, a), 1e-10);
    if (expected !== null) near(de, expected, 1e-4);
    else assert.ok(de < 0.1);
  }
});

test('版面：极端 DPI/纵横比钳制与非法输入回退', () => {
  for (const value of [Infinity, 1e300]) {
    const result = journals.evaluateLayout('nature', { dpi: value, aspectRatio: value, fontPt: value, linePt: value });
    assert.equal(result.dpi, 2400);
    assert.equal(result.aspectRatio, 3);
    assert.equal(result.fontPt, 144);
    assert.equal(result.linePt, 20);
    assert.ok(Number.isSafeInteger(result.pixelWidth) && Number.isSafeInteger(result.pixelHeight));
  }
  for (const value of [-Infinity, -1e300, 0]) {
    const result = journals.evaluateLayout('missing', { dpi: value, aspectRatio: value });
    assert.equal(result.dpi, 36);
    assert.equal(result.aspectRatio, 0.4);
    assert.ok(result.pixelWidth > 0 && result.pixelHeight > 0);
  }
  const fallback = journals.evaluateLayout('missing', { dpi: NaN, aspectRatio: 'invalid', columnMode: 'missing' });
  assert.equal(fallback.dpi, 300);
  assert.equal(fallback.aspectRatio, 1.45);
  assert.equal(fallback.widthMm, 89);
});

test('审计辅助函数：空数据、单色色阶及平滑二维场', () => {
  assert.deepEqual(auditCases.colormapSample([], 0), { r: 0, g: 0, b: 0 });
  assert.deepEqual(auditCases.colormapSample(['#f00'], NaN), { r: 255, g: 0, b: 0 });
  assert.deepEqual(auditCases.kde1d([], [0, 1], 0), [0, 0]);
  assert.ok(auditCases.kde1d([1], [0, 1], 0).every(Number.isFinite));
  assert.equal(auditCases.quartiles([]).median, 0);
  assert.equal(palettes.getPreset('missing'), palettes.presets[0]);
  const field = auditCases.jetVsCividis.scalarField;
  assert.ok(field(0.5, 0.5) > field(0.5, 0));
  assert.ok(field(0.5, 0.5) > field(0, 0.5));
  for (let y = 0; y <= 1; y += 0.1) for (let x = 0; x <= 1; x += 0.1) {
    assert.ok(field(x, y) >= 0 && field(x, y) <= 1);
  }
});

test('ColorScience: HEX/RGB 转换、WCAG 对比度与 CIEDE2000 基准校验', () => {
  assert.deepEqual(colorScience.hexToRgb('#0F62FE'), { r: 15, g: 98, b: 254 });
  assert.equal(colorScience.rgbToHex({ r: 15, g: 98, b: 254 }), '#0F62FE');
  near(colorScience.contrastRatio({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 }), 21, 1e-9);
  near(colorScience.contrastRatio({ r: 120, g: 120, b: 120 }, { r: 120, g: 120, b: 120 }), 1, 1e-9);

  // Sharma et al. (2005) Pair 1 reference: 2.0425
  const de = colorScience.deltaE2000(
    { L: 50, a: 2.6772, b: -79.7751 },
    { L: 50, a: 0, b: -82.7485 }
  );
  near(de, 2.0425, 1e-3);
  assert.equal(colorScience.deltaE2000({ L: 60, a: 10, b: -20 }, { L: 60, a: 10, b: -20 }), 0);
});

test('ColorScience: 色盲模拟、色板审计与 RGBA 主色提取', () => {
  const red = { r: 213, g: 94, b: 0 };
  const gray = colorScience.simulateCVD(red, 'grayscale');
  assert.equal(gray.r, gray.g);
  assert.equal(gray.g, gray.b);

  const okabe = palettes.getPreset('okabeIto');
  const goodAudit = colorScience.auditPalette([okabe.colors[0], okabe.colors[1], okabe.colors[2], okabe.colors[4]], '#FFFFFF');
  assert.notEqual(goodAudit.status, 'danger');
  assert.ok(goodAudit.minDeltaE > 12);

  const badAudit = colorScience.auditPalette(['#D9381E', '#3D993B', '#FFFFFF'], '#FFFFFF');
  assert.equal(badAudit.status, 'danger');
  assert.ok(badAudit.lowContrastBg.length >= 1);

  // Synthetic 60% cobalt + 40% vermilion RGBA image
  const rgba = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < 100; i += 1) {
    const off = i * 4;
    if (i < 60) {
      rgba[off] = 15; rgba[off + 1] = 98; rgba[off + 2] = 254; rgba[off + 3] = 255;
    } else {
      rgba[off] = 217; rgba[off + 1] = 95; rgba[off + 2] = 2; rgba[off + 3] = 255;
    }
  }
  const dom = colorScience.extractDominantColors(rgba, 4);
  assert.equal(dom.length, 2);
  assert.equal(dom[0].hex, '#0F62FE');
  near(dom[0].share, 0.6, 0.02);
});

test('Palettes: 9 组科研色板与代码导出格式', () => {
  assert.equal(palettes.presets.length, 9);
  for (const p of palettes.presets) {
    assert.ok(p.colors.length >= 7);
    for (const c of p.colors) assert.match(c, /^#[0-9A-F]{6}$/i);
  }
  const okabe = palettes.getPreset('okabeIto');
  assert.match(palettes.exportMatplotlib(okabe), /plt\.rcParams\['axes\.prop_cycle'\]/);
  assert.match(palettes.exportSeaborn(okabe), /sns\.set_palette/);
  assert.match(palettes.exportTypst(okabe), /#let sci_palette/);
  assert.match(palettes.exportCss(okabe), /--fig-color-1:/);
});

test('Journals: 期刊尺寸计算、合规检查与 Matplotlib/Typst/LaTeX 代码生成', () => {
  assert.equal(journals.specs.length, 6);
  const ok = journals.evaluateLayout('nature', {
    columnMode: 'single', aspectRatio: 1.5, fontPt: 7, linePt: 0.75, dpi: 300
  });
  near(ok.widthMm, 89, 1e-6);
  near(ok.widthIn, 89 / 25.4, 1e-6);
  assert.equal(ok.overall, 'pass');
  assert.ok(ok.pixelWidth > 1000);

  const bad = journals.evaluateLayout('ieee', {
    columnMode: 'single', aspectRatio: 1.4, fontPt: 4, linePt: 0.2, dpi: 72
  });
  assert.equal(bad.overall, 'fail');
  assert.equal(bad.checks.font.status, 'fail');
  assert.equal(bad.checks.line.status, 'fail');
  assert.equal(bad.checks.dpi.status, 'fail');

  assert.match(journals.generateMatplotlibSnippet(ok, ['#0F62FE']), /figure\.figsize/);
  assert.match(journals.generateTypstSnippet(ok), /#figure\(/);
  assert.match(journals.generateLatexSnippet(ok), /\\begin\{figure\}/);
});

test('AuditCases: 炸药柱状图双峰匹配均值/标准差、KDE 非负与 Cividis 亮度单调性', () => {
  const { groupA, groupB } = auditCases.dynamiteVsBimodal;
  near(auditCases.mean(groupA), auditCases.mean(groupB), 0.1);
  near(auditCases.sd(groupA), auditCases.sd(groupB), 0.2);

  const grid = Array.from({ length: 41 }, (_, i) => i * 2.5);
  const density = auditCases.kde1d(groupB, grid, 5);
  assert.ok(density.every((v) => v >= 0));

  const cividis = palettes.getPreset('cividis').colors;
  const lumCiv = auditCases.jetVsCividis.samples.map((t) => colorScience.relativeLuminance(auditCases.colormapSample(cividis, t)));
  for (let i = 1; i < lumCiv.length; i += 1) {
    assert.ok(lumCiv[i] >= lumCiv[i - 1] - 1e-4, 'Cividis 相对亮度应单调递增');
  }

  const jet = palettes.getPreset('jetBad').colors;
  const lumJet = auditCases.jetVsCividis.samples.map((t) => colorScience.relativeLuminance(auditCases.colormapSample(jet, t)));
  const hasDecrease = lumJet.some((v, i) => i > 0 && v < lumJet[i - 1] - 0.01);
  assert.equal(hasDecrease, true, 'Jet 彩虹色阶亮度存在明显非单调反转');
});

test('ColorScience: suggestAccessibleFix 自动修复红绿冲突与白底低对比色', () => {
  const redGreen = ['#D9381E', '#3D993B', '#FFFFFF'];
  const fixGreen = colorScience.suggestAccessibleFix(redGreen, 1, '#FFFFFF');
  assert.equal(fixGreen.changed, true);
  assert.ok(fixGreen.improvedMinDeltaE > 15);

  const fixWhite = colorScience.suggestAccessibleFix(redGreen, 2, '#FFFFFF');
  assert.equal(fixWhite.changed, true);
  assert.ok(fixWhite.bgContrast >= 3.0);
});
