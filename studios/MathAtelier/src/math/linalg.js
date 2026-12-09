(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};

  function identity() {
    return [[1, 0], [0, 1]];
  }

  function normalizedEntries([[a, b], [c, d]]) {
    const largest = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
    const exponent = Math.max(-1022, Math.min(1023, Math.floor(Math.log2(largest))));
    const scale = largest === 0 ? 1 : 2 ** exponent;
    return [a / scale, b / scale, c / scale, d / scale, scale];
  }

  // 用乘积的低位修正近似相等的两个乘积相减时的舍入误差。
  function productError(a, b, product) {
    const splitter = 134217729;
    const splitA = splitter * a;
    const splitB = splitter * b;
    const highA = splitA - (splitA - a);
    const highB = splitB - (splitB - b);
    const lowA = a - highA;
    const lowB = b - highB;
    return ((highA * highB - product) + highA * lowB + lowA * highB) + lowA * lowB;
  }

  function productDifference(a, b, c, d) {
    const left = a * b;
    const right = c * d;
    return (left - right) + (productError(a, b, left) - productError(c, d, right));
  }

  function determinant(matrix) {
    const [a, b, c, d, scale] = normalizedEntries(matrix);
    const result = (productDifference(a, d, b, c) * scale) * scale;
    if (result !== 0) return result;
    // 量级极端悬殊时，归一化可能把仍能贡献行列式的元素舍入为零。
    const [[originalA, originalB], [originalC, originalD]] = matrix;
    const direct = originalA * originalD - originalB * originalC;
    return Number.isFinite(direct) ? direct : result;
  }

  function trace([[a], [, d]]) {
    return a + d;
  }

  function applyMatrix([[a, b], [c, d]], [x, y]) {
    return [a * x + b * y, c * x + d * y];
  }

  function interpolate([[a, b], [c, d]], t) {
    return [[(1 - t) + t * a, t * b], [t * c, (1 - t) + t * d]];
  }

  function nullVector(a, b, c, d, lambda) {
    const first = [a - lambda, b];
    const second = [c, d - lambda];
    const firstLength = Math.hypot(...first);
    const secondLength = Math.hypot(...second);
    const row = firstLength >= secondLength ? first : second;
    const length = Math.max(firstLength, secondLength);
    return length === 0 ? [1, 0] : [-row[1] / length, row[0] / length];
  }

  function eigen(matrix) {
    const [a, b, c, d, scale] = normalizedEntries(matrix);
    const midpoint = (a + d) / 2;
    const difference = (a - d) / 2;
    const discriminant = productDifference(difference, difference, -b, c);
    if (discriminant < 0) {
      const imaginary = Math.sqrt(-discriminant) * scale;
      return {
        values: [{ re: midpoint * scale, im: imaginary }, { re: midpoint * scale, im: -imaginary }],
        vectors: [null, null],
      };
    }

    if (discriminant === 0) {
      const value = midpoint * scale;
      const scalarMatrix = a === d && b === 0 && c === 0;
      return {
        values: [{ re: value, im: 0 }, { re: value, im: 0 }],
        vectors: scalarMatrix ? [[1, 0], [0, 1]] : [nullVector(a, b, c, d, midpoint), null],
      };
    }

    const root = Math.sqrt(discriminant);
    // 用两根乘积求模较小的根，避免相近量相减时丢失有效位数。
    const large = midpoint < 0 ? midpoint - root : midpoint + root;
    const small = productDifference(a, d, b, c) / large;
    const realValues = large >= small ? [large, small] : [small, large];
    const largeIndex = large >= small ? 0 : 1;
    const values = realValues.map((value) => value * scale);
    const physicalDet = determinant(matrix);
    if (values[1 - largeIndex] === 0 && Number.isFinite(physicalDet) && physicalDet !== 0) {
      values[1 - largeIndex] = (physicalDet / scale) / large;
    }
    return {
      values: values.map((value) => ({ re: value, im: 0 })),
      vectors: realValues.map((value) => nullVector(a, b, c, d, value)),
    };
  }

  function svd(matrix) {
    const [a, b, c, d, scale] = normalizedEntries(matrix);
    const column1 = a * a + c * c;
    const column2 = b * b + d * d;
    const dot = a * b + c * d;
    const angle = Math.atan2(2 * dot, column1 - column2) / 2;
    const v1 = [Math.cos(angle), Math.sin(angle)];
    const v2 = [-v1[1], v1[0]];
    const image = applyMatrix([[a, b], [c, d]], v1);
    const first = Math.hypot(...image);
    const det = productDifference(a, d, b, c);
    const second = first === 0 ? 0 : Math.min(first, Math.abs(det) / first);
    const physicalDet = determinant(matrix);
    const secondValue = second === 0 && first !== 0 && Number.isFinite(physicalDet)
      ? Math.abs(physicalDet / scale) / first
      : second * scale;
    const u1 = first === 0 ? [1, 0] : [image[0] / first, image[1] / first];
    const orientation = det < 0 || (det === 0 && physicalDet < 0) ? -1 : 1;
    const u2 = [-orientation * u1[1], orientation * u1[0]];
    const rank = first === 0 ? 0 : second > 2 * Number.EPSILON * first ? 2 : 1;
    return {
      singularValues: [first * scale, secondValue],
      u: [u1, u2],
      v: [v1, v2],
      rank,
      condition: second > 0 ? first / second : secondValue > 0 ? first * scale / secondValue : Infinity,
    };
  }

  function analyze(matrix) {
    const decomposition = svd(matrix);
    return {
      determinant: determinant(matrix),
      trace: trace(matrix),
      eigen: eigen(matrix),
      svd: decomposition,
      rank: decomposition.rank,
      condition: decomposition.condition,
    };
  }

  const api = { identity, determinant, trace, applyMatrix, interpolate, eigen, svd, analyze };
  namespace.linalg = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(globalThis);
