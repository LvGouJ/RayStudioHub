(function () {
  'use strict';

  const functions = {
    sin: { label: 'sin x', evaluate: Math.sin },
    cos: { label: 'cos x', evaluate: Math.cos },
    exp: { label: 'eˣ', evaluate: Math.exp },
    log: { label: 'ln(1 + x)', evaluate: x => x > -1 ? Math.log1p(x) : NaN },
    reciprocal: { label: '1 / (1 − x)', evaluate: x => x === 1 ? NaN : 1 / (1 - x) },
    atan: { label: 'arctan x', evaluate: Math.atan }
  };

  function clampCenter(key, x) {
    if (!Object.hasOwn(functions, key)) throw new RangeError('未知的展开函数');
    if (!Number.isFinite(x)) throw new RangeError('展开中心必须是有限实数');
    if (key === 'log') return Math.max(-0.94, x);
    if (key === 'reciprocal') return Math.min(0.94, x);
    return x;
  }

  function taylorCoefficients(key, x0, degree) {
    const center = clampCenter(key, x0);
    if (!Number.isInteger(degree) || degree < 0) throw new RangeError('展开阶数必须是非负整数');

    const coefficients = new Array(degree + 1);
    coefficients[0] = functions[key].evaluate(center);
    if (key === 'sin' || key === 'cos') {
      // The derivatives cycle every four orders. Each order carries its own k! divisor.
      const sin = Math.sin(center);
      const cos = Math.cos(center);
      const cycle = key === 'sin' ? [sin, cos, -sin, -cos] : [cos, -sin, -cos, sin];
      let inverseFactorial = 1;
      for (let k = 1; k <= degree; k++) {
        inverseFactorial /= k;
        coefficients[k] = cycle[k % 4] * inverseFactorial;
      }
    } else if (key === 'exp') {
      for (let k = 1; k <= degree; k++) coefficients[k] = coefficients[k - 1] / k;
    } else if (key === 'log') {
      const inverse = 1 / (1 + center);
      let derivative = inverse;
      for (let k = 1; k <= degree; k++) {
        coefficients[k] = derivative / k;
        derivative *= -inverse;
      }
    } else if (key === 'reciprocal') {
      const inverse = coefficients[0];
      for (let k = 1; k <= degree; k++) coefficients[k] = coefficients[k - 1] * inverse;
    } else {
      // Expand 1 / (1 + (center + t)^2) by coefficient matching, then integrate.
      const inverseRadius = 1 / Math.hypot(1, center);
      const quadratic = inverseRadius * inverseRadius;
      const linear = 2 * (center * inverseRadius) * inverseRadius;
      let previous = quadratic;
      let beforePrevious = 0;
      for (let k = 1; k <= degree; k++) {
        coefficients[k] = previous / k;
        const next = -linear * previous - quadratic * beforePrevious;
        beforePrevious = previous;
        previous = next;
      }
    }
    return coefficients;
  }

  function evaluatePolynomial(coefficients, displacement) {
    let value = 0;
    for (let k = coefficients.length - 1; k >= 0; k--) value = value * displacement + coefficients[k];
    return value;
  }

  function convergence(key, x0) {
    const center = clampCenter(key, x0);
    if (key === 'log') {
      return { radius: 1 + center, left: -1, right: 1 + 2 * center, leftIncluded: false, rightIncluded: true };
    }
    if (key === 'reciprocal') {
      return { radius: 1 - center, left: 2 * center - 1, right: 1, leftIncluded: false, rightIncluded: false };
    }
    if (key === 'atan') {
      const radius = Math.hypot(1, center);
      // Rationalized differences retain precision at large positive or negative centers.
      const left = center > 0 ? -(1 / radius) / (1 + center / radius) : center - radius;
      const right = center < 0 ? (1 / radius) / (1 - center / radius) : center + radius;
      return { radius, left, right, leftIncluded: true, rightIncluded: true };
    }
    return { radius: Infinity, left: -Infinity, right: Infinity, leftIncluded: false, rightIncluded: false };
  }

  const terrains = {
    quadratic: {
      label: '二次碗面', expression: 'f(x, y) = ½(x² + 4y²)',
      value: (x, y) => 0.5 * (x * x + 4 * y * y),
      gradient: (x, y) => [x, 4 * y]
    },
    saddle: {
      label: '鞍点地形', expression: 'f(x, y) = x² − y²',
      value: (x, y) => x * x - y * y,
      gradient: (x, y) => [2 * x, -2 * y]
    },
    rosenbrock: {
      label: '狭长山谷', expression: 'f(x, y) = (1 − x)² + 100(y − x²)²',
      value: (x, y) => (1 - x) ** 2 + 100 * (y - x * x) ** 2,
      gradient: (x, y) => [2 * (x - 1) - 400 * x * (y - x * x), 200 * (y - x * x)]
    },
    doubleWell: {
      label: '双井势能', expression: 'f(x, y) = (x² − 1)² + ½y²',
      value: (x, y) => (x * x - 1) ** 2 + 0.5 * y * y,
      gradient: (x, y) => [4 * x * (x * x - 1), y]
    }
  };

  function stepGradient(terrainKey, position, learningRate, momentum = 0, velocity = [0, 0]) {
    if (!Object.hasOwn(terrains, terrainKey)) throw new RangeError('未知的优化地形');
    if (!Number.isFinite(learningRate) || learningRate < 0 || !(momentum >= 0 && momentum < 1)) {
      throw new RangeError('学习率须为非负有限数，动量须在 [0, 1) 内');
    }
    const terrain = terrains[terrainKey];
    const [dx, dy] = terrain.gradient(...position);
    const nextVelocity = [momentum * velocity[0] - learningRate * dx,
      momentum * velocity[1] - learningRate * dy];
    const nextPosition = [position[0] + nextVelocity[0], position[1] + nextVelocity[1]];
    return { position: nextPosition, velocity: nextVelocity, loss: terrain.value(...nextPosition) };
  }

  const api = { functions, clampCenter, taylorCoefficients, evaluatePolynomial, convergence, terrains, stepGradient };
  globalThis.MathAtelier = globalThis.MathAtelier || {};
  globalThis.MathAtelier.calculus = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
}());
