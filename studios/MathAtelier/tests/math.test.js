'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const linalg = require('../src/math/linalg.js');
const calculus = require('../src/math/calculus.js');
const probability = require('../src/math/probability.js');
const fourier = require('../src/math/fourier.js');
const ode = require('../src/math/ode.js');
const quiz = require('../src/math/quiz.js');

function near(actual, expected, tolerance = 1e-11) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≉ ${expected}（容差 ${tolerance}）`);
}

function nearVector(actual, expected, tolerance) {
  assert.equal(actual.length, expected.length);
  expected.forEach((value, index) => near(actual[index], value, tolerance));
}

test('经典脚本按 HTML 顺序加载，所有模块在两种加载方式下暴露接口', () => {
  const base = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /<script[^>]*type=["']module/);
  const scripts = Array.from(html.matchAll(/<script defer src="(src\/[^"]+)"/g), (match) => match[1]);
  assert.equal(scripts.length, 14);
  const browser = vm.createContext({});
  for (const script of scripts) {
    const filename = path.join(base, script);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), browser, { filename });
    const name = path.basename(script, '.js');
    assert.deepEqual(Object.keys(browser.MathAtelier[name]), Object.keys(require(filename)));
  }
});

test('矩阵的列作用、行列式、迹和插值端点', () => {
  const matrix = [[2, 3], [5, 7]];
  assert.deepEqual(linalg.applyMatrix(matrix, [1, 0]), [2, 5]);
  assert.deepEqual(linalg.applyMatrix(matrix, [0, 1]), [3, 7]);
  assert.equal(linalg.determinant(matrix), -1);
  assert.equal(linalg.trace(matrix), 9);
  assert.deepEqual(linalg.interpolate(matrix, 0), linalg.identity());
  assert.deepEqual(linalg.interpolate(matrix, 0.5), [[1.5, 1.5], [2.5, 4]]);
  assert.deepEqual(linalg.interpolate(matrix, 1), matrix);
});

test('实特征向量满足 Av = λv，复谱成共轭对', () => {
  for (const matrix of [[[4, 2], [1, 3]], [[0, 1], [1, 0]], [[3, 1], [0, 3]]]) {
    const { values, vectors } = linalg.eigen(matrix);
    values.forEach(({ re, im }, i) => {
      assert.equal(im, 0);
      if (vectors[i]) nearVector(linalg.applyMatrix(matrix, vectors[i]), vectors[i].map((v) => v * re));
    });
    near(values[0].re + values[1].re, linalg.trace(matrix));
    near(values[0].re * values[1].re, linalg.determinant(matrix));
  }
  const complex = linalg.eigen([[1.2, -0.9], [0.9, 1.2]]);
  nearVector(complex.values.map((value) => value.re), [1.2, 1.2]);
  nearVector(complex.values.map((value) => value.im).sort((a, b) => a - b), [-0.9, 0.9]);
  assert.deepEqual(complex.vectors, [null, null]);
});

test('SVD 正交、可重构，正确识别投影、反射与数值病态', () => {
  for (const matrix of [[[1, 1.25], [0, 1]], [[0.5, 0.5], [0.5, 0.5]], [[0, 1], [1, 0]], [[0, 0], [0, 0]]]) {
    const { singularValues: s, u, v } = linalg.svd(matrix);
    assert.ok(s[0] >= s[1] && s[1] >= 0);
    for (const [first, second] of [u, v]) {
      near(Math.hypot(...first), 1);
      near(Math.hypot(...second), 1);
      near(first[0] * second[0] + first[1] * second[1], 0);
    }
    matrix.forEach((row, i) => nearVector(row, row.map((_, j) => (
      s[0] * u[0][i] * v[0][j] + s[1] * u[1][i] * v[1][j]
    ))));
    near(s[0] * s[1], Math.abs(linalg.determinant(matrix)));
  }
  assert.equal(linalg.analyze([[0.5, 0.5], [0.5, 0.5]]).rank, 1);
  assert.equal(linalg.analyze([[0, 0], [0, 0]]).condition, Infinity);
  assert.equal(linalg.analyze([[1, 0], [0, 1e-17]]).rank, 1);
  near(linalg.analyze([[1, 0], [0, 1e-17]]).condition / 1e17, 1);
  near(linalg.analyze([[3e200, 0], [0, 2e200]]).condition, 1.5);
});

test('六个泰勒展开的系数和非零中心逼近', () => {
  const expected = {
    sin: [0, 1, 0, -1 / 6, 0, 1 / 120],
    cos: [1, 0, -1 / 2, 0, 1 / 24, 0],
    exp: [1, 1, 1 / 2, 1 / 6, 1 / 24, 1 / 120],
    log: [0, 1, -1 / 2, 1 / 3, -1 / 4, 1 / 5],
    reciprocal: [1, 1, 1, 1, 1, 1],
    atan: [0, 1, 0, -1 / 3, 0, 1 / 5]
  };
  for (const [key, coefficients] of Object.entries(expected)) {
    nearVector(calculus.taylorCoefficients(key, 0, 5), coefficients);
    const evaluated = calculus.evaluatePolynomial(calculus.taylorCoefficients(key, 0.3, 15), -0.1);
    near(evaluated, calculus.functions[key].evaluate(0.2));
    nearVector(calculus.taylorCoefficients(key, 0.3, 0), [calculus.functions[key].evaluate(0.3)]);
  }
  assert.throws(() => calculus.taylorCoefficients('sin', 0, -1), RangeError);
});

test('泰勒收敛半径、端点与定义域', () => {
  assert.equal(calculus.convergence('exp', 0).radius, Infinity);
  assert.deepEqual(calculus.convergence('log', 0.25), {
    radius: 1.25, left: -1, right: 1.5, leftIncluded: false, rightIncluded: true
  });
  assert.deepEqual(calculus.convergence('reciprocal', 0.25), {
    radius: 0.75, left: -0.5, right: 1, leftIncluded: false, rightIncluded: false
  });
  const atan = calculus.convergence('atan', 0.75);
  nearVector([atan.radius, atan.left, atan.right], [1.25, -0.5, 2]);
  assert.ok(atan.leftIncluded && atan.rightIncluded);
  assert.ok(calculus.clampCenter('log', -20) > -0.95);
  assert.ok(calculus.clampCenter('reciprocal', 20) < 0.95);
  assert.ok(Number.isNaN(calculus.functions.log.evaluate(-1)));
  assert.ok(Number.isNaN(calculus.functions.reciprocal.evaluate(1)));
});

test('四种地形梯度匹配中心差分，动量更新保留前一步速度', () => {
  for (const terrain of Object.values(calculus.terrains)) {
    const x = 0.4;
    const y = -0.3;
    const h = 1e-6;
    nearVector(terrain.gradient(x, y), [
      (terrain.value(x + h, y) - terrain.value(x - h, y)) / (2 * h),
      (terrain.value(x, y + h) - terrain.value(x, y - h)) / (2 * h)
    ], 1e-7);
  }
  const first = calculus.stepGradient('quadratic', [2, 1], 0.1);
  nearVector(first.position, [1.8, 0.6]);
  nearVector(first.velocity, [-0.2, -0.4]);
  const momentum = calculus.stepGradient('quadratic', first.position, 0.1, 0.5, first.velocity);
  nearVector(momentum.position, [1.52, 0.16]);
  near(momentum.loss, 0.5 * (1.52 ** 2 + 4 * 0.16 ** 2));
  assert.throws(() => calculus.stepGradient('saddle', [0, 0], 0.1, 1), RangeError);
});

test('离散分布归一化、零权重、退化点质量与确定抽样', () => {
  const distribution = probability.customDistribution([3, 0, 1]);
  nearVector(distribution.probabilities, [0.75, 0, 0.25]);
  near(distribution.mean, 0.25);
  near(distribution.variance, 3 / 16);
  near(distribution.skewness, 2 / Math.sqrt(3));
  assert.equal(distribution.sample(() => 0.749), 0);
  assert.equal(distribution.sample(() => 0.75), 1);
  assert.equal(probability.meanOfSamples(distribution, 4, () => 0.8), 1);
  const atom = probability.customDistribution([0, 1, 0]);
  assert.equal(atom.variance, 0);
  assert.ok(Number.isNaN(atom.skewness));
  assert.throws(() => probability.customDistribution([0, 0]), RangeError);
});

test('样本均值矩、在线统计与直方图归一化', () => {
  const theory = probability.theoreticalMeanStats(probability.distributions.exponential, 25);
  nearVector([theory.mean, theory.sd, theory.variance, theory.skewness], [1, 0.2, 0.04, 0.4]);
  near(probability.distributions.exponential.sample(() => 0.5), Math.log(2));
  const data = [1, 1, 1, 5];
  const observed = probability.sampleStats(data);
  nearVector([observed.mean, observed.variance, observed.sd, observed.skewness], [2, 3, Math.sqrt(3), 2 / Math.sqrt(3)]);
  assert.ok(Number.isNaN(probability.sampleStats([]).mean));
  const hist = probability.histogram([-1, 0, 0.25, 0.75, 1], 0, 1, 2);
  assert.deepEqual(hist.counts, [2, 2]);
  assert.equal(hist.outside, 1);
  near(hist.densities().reduce((a, b) => a + b) * hist.binWidth, 0.8);
  near(probability.normalPdf(0), 1 / Math.sqrt(2 * Math.PI));
});

test('贝塔分布解析值、分位点、边界模式和后验更新', () => {
  near(probability.betaPdf(0.5, 2, 2), 1.5);
  assert.equal(probability.betaPdf(0, 0.5, 2), Infinity);
  assert.equal(probability.betaPdf(1, 2, 3), 0);
  near(probability.regularizedBeta(0.4, 2, 1), 0.16);
  near(probability.betaQuantile(0.64, 2, 1), 0.8);
  nearVector(probability.credibleInterval(1, 1), [0.025, 0.975]);
  assert.equal(probability.betaMap(1, 1), 'all');
  assert.deepEqual(probability.betaMap(0.7, 0.4), [0, 1]);
  assert.deepEqual(probability.betaMap(2, 0.8), [1]);
  const posterior = probability.betaPosterior(2, 3, 8, 2);
  assert.equal(posterior.alpha, 10);
  assert.equal(posterior.beta, 5);
  near(posterior.mean, 2 / 3);
  near(posterior.map[0], 9 / 13);
  nearVector(posterior.interval.map((x) => probability.regularizedBeta(x, 10, 5)), [0.025, 0.975]);
  near(probability.binomialLikelihood(0.25, 0, 1), 1.5);
  assert.deepEqual(probability.simulateFlips(4, 0.6, () => 0.2), { heads: 4, tails: 0 });
  assert.deepEqual(probability.simulateFlips(4, 0, () => 0), { heads: 0, tails: 4 });
});

test('经典波形谐波系数、频率和跳点附近过冲', () => {
  const square = fourier.waveformTerms('square', 40);
  assert.deepEqual(square.slice(0, 3).map((x) => x.frequency), [1, 3, 5]);
  near(square[0].coefficient, 4 / Math.PI);
  near(fourier.evaluateWaveform(square, 0), 0);
  assert.ok(fourier.evaluateWaveform(square, Math.PI / 80) > 1.17);
  const saw = fourier.waveformTerms('sawtooth', 40);
  near(saw[1].coefficient, -1 / Math.PI);
  near(fourier.evaluateWaveform(saw, Math.PI / 2), 0.49205, 0.0001);
  const triangle = fourier.waveformTerms('triangle', 40);
  near(triangle[1].coefficient, -8 / (9 * Math.PI ** 2));
  near(fourier.evaluateWaveform(triangle, Math.PI / 2), 1, 0.006);
});

test('闭曲线弧长重采样、复 DFT 正负频率与完整重建', () => {
  const square = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }];
  const points = fourier.resampleClosedPath(square, 8);
  assert.deepEqual(points[1], { x: 1, y: 0 });
  assert.deepEqual(points[7], { x: 0, y: 1 });
  assert.deepEqual(fourier.resampleClosedPath([], 8), []);
  assert.deepEqual(fourier.resampleClosedPath([{ x: 3, y: 9 }], 2), [{ x: 3, y: 9 }, { x: 3, y: 9 }]);
  const ordered = fourier.sortByAmplitude(fourier.dft(points));
  assert.ok(ordered.every(({ amplitude }, i) => i === 0 || amplitude <= ordered[i - 1].amplitude));
  points.forEach(({ x, y }, i) => {
    const actual = fourier.reconstruct(ordered, fourier.TAU * i / points.length);
    nearVector([actual.x, actual.y], [x, y]);
  });
  const clockwise = Array.from({ length: 9 }, (_, i) => ({
    x: 2 * Math.cos(fourier.TAU * i / 9), y: -2 * Math.sin(fourier.TAU * i / 9)
  }));
  const dominant = fourier.sortByAmplitude(fourier.dft(clockwise))[0];
  assert.equal(dominant.frequency, -1);
  near(dominant.amplitude, 2);
});

test('次正规矩阵、极端贝塔参数与高阶 arctan 泰勒边界稳定性', () => {
  const subnormal = linalg.analyze([[1e-320, 0], [0, 1e-320]]);
  assert.ok(Number.isFinite(subnormal.determinant));
  assert.ok(Number.isFinite(subnormal.trace));
  assert.ok(subnormal.eigen.values.every((v) => Number.isFinite(v.re) && Number.isFinite(v.im)));
  assert.ok(subnormal.svd.singularValues.every(Number.isFinite));

  const atanAt25 = calculus.evaluatePolynomial(calculus.taylorCoefficients('atan', 2.5, 15), 0.3);
  near(atanAt25, Math.atan(2.8), 1e-10);

  const extremeSmall = probability.credibleInterval(0.05, 0.05);
  assert.ok(extremeSmall[0] >= 0 && extremeSmall[0] < extremeSmall[1] && extremeSmall[1] <= 1);
  const asymmetric = probability.credibleInterval(0.1, 50);
  assert.ok(asymmetric[0] >= 0 && asymmetric[0] < asymmetric[1] && asymmetric[1] <= 1);
  const largeFlips = probability.betaPosterior(2, 2, 2000, 2000);
  near(largeFlips.mean, 0.5, 1e-12);
  near(largeFlips.map[0], 0.5, 1e-12);
  assert.ok(largeFlips.interval[0] > 0.48 && largeFlips.interval[1] < 0.52);
  near(probability.regularizedBeta(largeFlips.interval[0], largeFlips.alpha, largeFlips.beta), 0.025, 1e-9);
  near(probability.regularizedBeta(largeFlips.interval[1], largeFlips.alpha, largeFlips.beta), 0.975, 1e-9);
});

test('RK4 单步匹配解析解，支持负步长且不修改初值', () => {
  const initial = [1, 2];
  const field = ([x, y]) => [x, -2 * y];
  nearVector(ode.rk4Step(field, initial, 0.01), [Math.exp(0.01), 2 * Math.exp(-0.02)], 6e-11);
  nearVector(ode.rk4Step(field, initial, -0.01), [Math.exp(-0.01), 2 * Math.exp(0.02)], 6e-11);
  assert.deepEqual(initial, [1, 2]);
  assert.deepEqual(ode.rk4Step(field, initial, 0), initial);
  nearVector(ode.rk4Step(() => [2, -3], [0, 1], 0.5), [1, -0.5]);
});

test('谐振子长轨迹保持能量与相位，反向积分返回起点', () => {
  const field = ([x, y]) => [y, -x];
  const initial = [1, 0];
  const path = ode.integrateTrajectory(field, initial, 0.01, 10000);
  assert.equal(path.length, 10001);
  assert.notEqual(path[0], initial);
  path.forEach(([x, y]) => near(x ** 2 + y ** 2, 1, 2e-10));
  nearVector(path[path.length - 1], [Math.cos(100), -Math.sin(100)], 1e-8);
  const backward = ode.integrateTrajectory(field, path[path.length - 1], -0.01, 10000);
  nearVector(backward[backward.length - 1], initial, 3e-10);
  assert.deepEqual(initial, [1, 0]);
});

test('积分在越界和非有限点前停止，覆盖反向、空轨迹及零步数', () => {
  const bounds = { xMin: -1, xMax: 1, yMin: -1, yMax: 1 };
  const constant = () => [1, 0];
  const forward = ode.integrateTrajectory(constant, [0, 0], 0.25, 20, bounds);
  assert.equal(forward.length, 5);
  assert.deepEqual(forward[4], [1, 0]);
  const backward = ode.integrateTrajectory(constant, [0, 0], -0.25, 20, bounds);
  assert.deepEqual(backward[4], [-1, 0]);
  assert.deepEqual(ode.integrateTrajectory(constant, [2, 0], 0.1, 10, bounds), []);
  assert.deepEqual(ode.integrateTrajectory(constant, [NaN, 0], 0.1, 10), []);
  assert.deepEqual(ode.integrateTrajectory(() => [Infinity, NaN], [0, 0], 0.1, 10), [[0, 0]]);
  assert.deepEqual(ode.integrateTrajectory(([x]) => x > 0.3 ? [NaN, 0] : [1, 0], [0, 0], 0.25, 20), [[0, 0], [0.25, 0]]);
  assert.deepEqual(ode.integrateTrajectory(constant, [0, 0], 0.1, 0), [[0, 0]]);
  assert.throws(() => ode.integrateTrajectory(constant, [0, 0], Infinity, 10), RangeError);
  assert.throws(() => ode.integrateTrajectory(constant, [0, 0], 0.1, -1), RangeError);
});

test('迹–行列式分类覆盖七类、退化与重根边界，特征值满足特征方程', () => {
  const cases = [
    [0, -1, 'saddle'], [-2, 0, 'degenerate'], [0, 0, 'degenerate'], [2, 0, 'degenerate'],
    [0, 2, 'center'], [-3, 1, 'stable-node'], [3, 1, 'unstable-node'],
    [-1, 2, 'stable-spiral'], [1, 2, 'unstable-spiral'], [-2, 1, 'stable-node'], [2, 1, 'unstable-node'],
    [-1e-12, 1, 'stable-spiral'], [1e-12, 1, 'unstable-spiral'], [0, -1e-12, 'saddle']
  ];
  cases.forEach(([tr, det, id]) => {
    const result = ode.classifyLinearSystem(tr, det);
    assert.equal(result.id, id);
    assert.ok(result.labelZh && result.stabilityZh);
    assert.equal(result.eigenvalues.length, 2);
    const [a, b] = result.eigenvalues;
    near(a.re + b.re, tr); near(a.im + b.im, 0);
    near(a.re * b.re - a.im * b.im, det);
    result.eigenvalues.forEach(({ re, im }) => {
      near(re ** 2 - im ** 2 - tr * re + det, 0);
      near(2 * re * im - tr * im, 0);
    });
  });
  assert.equal(ode.classifyLinearSystem(-2, 0).stabilityZh, '稳定，非渐近稳定');
  assert.equal(ode.classifyLinearSystem(0, 0).stabilityZh, '不稳定');
  assert.throws(() => ode.classifyLinearSystem(NaN, 1), RangeError);
});

test('规范线性矩阵的迹、行列式及向量场一致', () => {
  for (const [tr, det] of [[-3, 2], [1, -2], [0, 0], [0, 4], [2, 1]]) {
    const matrix = ode.linearMatrixFromTrDet(tr, det);
    assert.deepEqual(matrix, [[0, 1], [-det, tr]]);
    near(linalg.trace(matrix), tr); near(linalg.determinant(matrix), det);
    nearVector(ode.systems.linear.field([1.2, -0.7], { tr, det }), linalg.applyMatrix(matrix, [1.2, -0.7]));
  }
});

test('三个非线性系统的平衡点、导数和隐式零流线', () => {
  const { pendulum, vanDerPol, lotkaVolterra } = ode.systems;
  for (const gamma of [0, 0.35, 2]) {
    nearVector(pendulum.field([0, 0], { gamma }), [0, 0]);
    nearVector(pendulum.field([Math.PI, 0], { gamma }), [0, 0]);
    nearVector(pendulum.field([Math.PI / 2, 2], { gamma }), [2, -1 - 2 * gamma]);
    near(pendulum.nullclines({ gamma }).dx([2, 0]), 0);
    near(pendulum.nullclines({ gamma }).dy([0, 0]), 0);
  }
  for (const mu of [0, 1, 4]) {
    nearVector(vanDerPol.field([0, 0], { mu }), [0, 0]);
    nearVector(vanDerPol.field([2, 1], { mu }), [1, -3 * mu - 2]);
    near(vanDerPol.nullclines({ mu }).dy([0, 0]), 0);
  }
  const params = { alpha: 1.4, beta: 0.8, delta: 0.6, gamma: 0.9 };
  const coexistence = [params.gamma / params.delta, params.alpha / params.beta];
  nearVector(lotkaVolterra.field([0, 0], params), [0, 0]);
  nearVector(lotkaVolterra.field(coexistence, params), [0, 0]);
  assert.deepEqual(lotkaVolterra.equilibria(params), [[0, 0], coexistence]);
  near(lotkaVolterra.nullclines(params).dx([2, coexistence[1]]), 0);
  near(lotkaVolterra.nullclines(params).dy([coexistence[0], 2]), 0);
  Object.values(ode.systems).forEach((system) => {
    system.equilibria(system.defaults).forEach((state) => nearVector(system.field(state, system.defaults), [0, 0]));
    const state = [0.7, -0.2];
    nearVector([system.nullclines().dx(state), system.nullclines().dy(state)], system.field(state));
  });
});

test('快测挑战题库覆盖五科并正确判定答案与公式说明', () => {
  for (const domain of Object.keys(quiz.domains)) {
    const q = quiz.generateQuestion({ domain, rng: () => 0.25 });
    assert.equal(q.domain, domain);
    assert.equal(q.choices.length, 4);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
    const hit = quiz.evaluateAnswer(q, q.correctIndex);
    assert.equal(hit.isCorrect, true);
    assert.ok(hit.explanationZh.length > 0 && hit.formulaZh.length > 0);
    const miss = quiz.evaluateAnswer(q, (q.correctIndex + 1) % 4);
    assert.equal(miss.isCorrect, false);
  }
  assert.throws(() => quiz.generateQuestion({ domain: 'unknown' }), RangeError);
});
