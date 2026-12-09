(function () {
  'use strict';

  const namespace = globalThis.MathAtelier = globalThis.MathAtelier || {};

  // Each base distribution exposes its exact population moments.
  const distributions = {
    uniform: {
      mean: 0.5, variance: 1 / 12, skewness: 0,
      sample: (rng = Math.random) => rng()
    },
    exponential: {
      mean: 1, variance: 1, skewness: 2,
      sample: (rng = Math.random) => -Math.log1p(-rng())
    },
    bimodal: {
      mean: 0.5, variance: 1 / 10, skewness: 0,
      sample(rng = Math.random) {
        const right = rng() < 0.5;
        const value = Math.cbrt(rng());
        return right ? value : 1 - value;
      }
    }
  };

  function customDistribution(weights, values = Array.from(weights, (_, i) => (
    weights.length === 1 ? 0.5 : i / (weights.length - 1)
  ))) {
    if (weights.length === 0 || weights.length !== values.length ||
        Array.from(weights).some((weight) => !Number.isFinite(weight) || weight < 0) ||
        Array.from(values).some((value) => !Number.isFinite(value))) {
      throw new RangeError('离散分布的权重和取值必须有限，权重必须非负。');
    }
    const points = Array.from(values);
    const scale = Array.from(weights).reduce((max, weight) => Math.max(max, weight), 0);
    if (scale === 0) throw new RangeError('至少需要一个正权重。');
    const scaled = Array.from(weights, (weight) => weight / scale);
    const total = scaled.reduce((sum, weight) => sum + weight, 0);
    const probabilities = scaled.map((weight) => weight / total);
    const support = probabilities.map((mass, i) => ({ mass, value: points[i] }))
      .filter(({ mass }) => mass > 0);
    const mean = support.every(({ value }) => value === support[0].value) ? support[0].value
      : support.reduce((sum, { mass, value }) => sum + mass * value, 0);
    const variance = support.reduce((sum, { mass, value }) => sum + mass * (value - mean) ** 2, 0);
    const third = support.reduce((sum, { mass, value }) => sum + mass * (value - mean) ** 3, 0);
    const skewness = variance === 0 ? NaN : third / variance ** 1.5;
    const cumulative = [];
    let sum = 0;
    for (const { mass } of support) {
      sum += mass;
      cumulative.push(sum);
    }
    cumulative[cumulative.length - 1] = 1;
    return {
      mean, variance, skewness, probabilities,
      sample(rng = Math.random) {
        const u = rng();
        const i = cumulative.findIndex((p) => u < p);
        return support[i < 0 ? support.length - 1 : i].value;
      }
    };
  }

  function meanOfSamples(distribution, n, rng = Math.random) {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('样本量必须为正整数。');
    let sum = 0;
    for (let i = 0; i < n; i += 1) sum += distribution.sample(rng);
    return sum / n;
  }

  function createMoments() {
    let count = 0;
    let mean = 0;
    let second = 0;
    let third = 0;
    return {
      add(x) {
        count += 1;
        const delta = x - mean;
        const share = delta / count;
        const term = delta * share * (count - 1);
        third += term * share * (count - 2) - 3 * share * second;
        second += term;
        mean += share;
      },
      stats() {
        const variance = count ? Math.max(0, second / count) : NaN;
        const sd = Math.sqrt(variance);
        return {
          count, mean: count ? mean : NaN, variance, sd,
          skewness: sd > 0 ? third / count / sd ** 3 : NaN
        };
      }
    };
  }

  function sampleStats(values) {
    const moments = createMoments();
    for (const x of values) moments.add(x);
    return moments.stats();
  }

  function theoreticalMeanStats(distribution, n) {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('样本量必须为正整数。');
    const variance = distribution.variance / n;
    return {
      mean: distribution.mean, variance, sd: Math.sqrt(variance),
      skewness: distribution.skewness / Math.sqrt(n)
    };
  }

  function normalPdf(x, mean = 0, sd = 1) {
    if (!(sd > 0)) return NaN;
    const z = (x - mean) / sd;
    return Math.exp(-0.5 * z * z) / (Math.sqrt(2 * Math.PI) * sd);
  }

  function createHistogram(min, max, binCount) {
    if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max ||
        !Number.isInteger(binCount) || binCount < 1) {
      throw new RangeError('直方图需要有限且递增的区间和正整数分箱数。');
    }
    const binWidth = (max - min) / binCount;
    const counts = Array(binCount).fill(0);
    const result = {
      min, max, binWidth, counts, total: 0, outside: 0,
      add(x) {
        result.total += 1;
        if (x >= min && x <= max) {
          const index = Math.min(binCount - 1, Math.floor((x - min) / binWidth));
          counts[index] += 1;
        } else {
          result.outside += 1;
        }
      },
      densities() {
        const scale = result.total ? 1 / (result.total * binWidth) : 0;
        return counts.map((count) => count * scale);
      }
    };
    return result;
  }

  function histogram(values, min, max, binCount) {
    const result = createHistogram(min, max, binCount);
    for (const x of values) result.add(x);
    return result;
  }

  const lanczos = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7
  ];

  function logGamma(z) {
    if (!Number.isFinite(z) || z <= 0) throw new RangeError('伽马函数参数必须为正。');
    if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
    const shifted = z - 1;
    let sum = lanczos[0];
    for (let i = 1; i < lanczos.length; i += 1) sum += lanczos[i] / (shifted + i);
    const t = shifted + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(sum);
  }

  function logBeta(alpha, beta) {
    return logGamma(alpha) + logGamma(beta) - logGamma(alpha + beta);
  }

  // A reusable closure avoids recomputing log B for every point in a density curve.
  function betaDensity(alpha, beta) {
    const normalizer = logBeta(alpha, beta);
    return function (p) {
      if (p < 0 || p > 1) return 0;
      if (p === 0) {
        if (alpha < 1) return Infinity;
        return alpha === 1 ? beta : 0;
      }
      if (p === 1) {
        if (beta < 1) return Infinity;
        return beta === 1 ? alpha : 0;
      }
      return Math.exp((alpha - 1) * Math.log(p) + (beta - 1) * Math.log1p(-p) - normalizer);
    };
  }

  function betaPdf(p, alpha, beta) {
    return betaDensity(alpha, beta)(p);
  }

  function guarded(value) {
    if (Math.abs(value) >= 1e-300) return value;
    return value < 0 ? -1e-300 : 1e-300;
  }

  // Modified Lentz iteration for the incomplete beta continued fraction.
  function betaFraction(x, a, b) {
    const sum = a + b;
    let c = 1;
    let d = 1 / guarded(1 - sum * x / (a + 1));
    let fraction = d;
    for (let m = 1; m <= 2048; m += 1) {
      const twoM = 2 * m;
      let term = m * (b - m) * x / ((a + twoM - 1) * (a + twoM));
      d = 1 / guarded(1 + term * d);
      c = guarded(1 + term / c);
      fraction *= d * c;
      term = -(a + m) * (sum + m) * x / ((a + twoM) * (a + twoM + 1));
      d = 1 / guarded(1 + term * d);
      c = guarded(1 + term / c);
      const ratio = d * c;
      fraction *= ratio;
      if (Math.abs(ratio - 1) < 4e-15) break;
    }
    return fraction;
  }

  function betaCdf(x, alpha, beta, normalizer) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const front = Math.exp(alpha * Math.log(x) + beta * Math.log1p(-x) - normalizer);
    const result = x < (alpha + 1) / (alpha + beta + 2)
      ? front * betaFraction(x, alpha, beta) / alpha
      : 1 - front * betaFraction(1 - x, beta, alpha) / beta;
    return Math.max(0, Math.min(1, result));
  }

  function regularizedBeta(x, alpha, beta) {
    return betaCdf(x, alpha, beta, logBeta(alpha, beta));
  }

  function betaQuantile(p, alpha, beta) {
    const normalizer = logBeta(alpha, beta);
    if (!Number.isFinite(p) || p < 0 || p > 1) throw new RangeError('分位概率必须在 [0, 1] 内。');
    if (p === 0 || p === 1) return p;
    if (p > 0.5) return 1 - betaQuantile(1 - p, beta, alpha);
    let lower = 0;
    let upper = 1;
    for (let i = 0; i < 1075; i += 1) {
      const mid = lower + (upper - lower) / 2;
      if (mid === lower || mid === upper) break;
      if (betaCdf(mid, alpha, beta, normalizer) < p) lower = mid;
      else upper = mid;
      if (upper - lower <= Math.abs(mid) * 4 * Number.EPSILON) break;
    }
    return lower + (upper - lower) / 2;
  }

  function betaMap(alpha, beta) {
    validateShapes(alpha, beta);
    if (alpha === 1 && beta === 1) return 'all';
    if (alpha < 1 && beta < 1) return [0, 1];
    if (alpha <= 1) return [0];
    if (beta <= 1) return [1];
    return [(alpha - 1) / (alpha + beta - 2)];
  }

  function credibleInterval(alpha, beta, mass = 0.95) {
    if (!Number.isFinite(mass) || mass <= 0 || mass >= 1) throw new RangeError('可信质量必须介于 0 和 1。');
    const tail = (1 - mass) / 2;
    return [betaQuantile(tail, alpha, beta), betaQuantile(1 - tail, alpha, beta)];
  }

  function validateCounts(heads, tails) {
    if (![heads, tails].every((count) => Number.isSafeInteger(count) && count >= 0)) {
      throw new RangeError('观测计数必须为非负整数。');
    }
  }

  function validateShapes(alpha, beta) {
    if (![alpha, beta].every((shape) => Number.isFinite(shape) && shape > 0)) {
      throw new RangeError('贝塔分布参数必须为有限正数。');
    }
  }

  function betaPosterior(alpha, beta, heads, tails) {
    validateShapes(alpha, beta);
    validateCounts(heads, tails);
    const a = alpha + heads;
    const b = beta + tails;
    return { alpha: a, beta: b, mean: a / (a + b), map: betaMap(a, b), interval: credibleInterval(a, b) };
  }

  function binomialLikelihood(p, heads, tails) {
    validateCounts(heads, tails);
    return betaPdf(p, heads + 1, tails + 1);
  }

  function simulateFlips(n, p, rng = Math.random) {
    validateCounts(n, 0);
    if (!Number.isFinite(p) || p < 0 || p > 1) throw new RangeError('正面概率必须在 [0, 1] 内。');
    let heads = 0;
    for (let i = 0; i < n; i += 1) heads += Number(rng() < p);
    return { heads, tails: n - heads };
  }

  const api = {
    distributions, customDistribution, meanOfSamples, createMoments, sampleStats,
    theoreticalMeanStats, normalPdf, createHistogram, histogram, logGamma, logBeta,
    betaDensity, betaPdf, regularizedBeta, betaQuantile, betaPosterior, betaMap,
    credibleInterval, binomialLikelihood, simulateFlips
  };
  namespace.probability = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}());
