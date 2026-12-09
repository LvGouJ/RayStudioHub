(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};

  // States and fields use [x, y]. dt may be negative for backward time.
  function rk4Step(field, state, dt) {
    const k1 = field(state.slice());
    const k2 = field(state.map((v, i) => v + dt * k1[i] / 2));
    const k3 = field(state.map((v, i) => v + dt * k2[i] / 2));
    const k4 = field(state.map((v, i) => v + dt * k3[i]));
    return state.map((v, i) => v + dt * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6);
  }

  function inBounds(state, bounds) {
    return state.length === 2 && state.every(Number.isFinite) && (!bounds || (
      state[0] >= bounds.xMin && state[0] <= bounds.xMax &&
      state[1] >= bounds.yMin && state[1] <= bounds.yMax
    ));
  }

  // Includes a copy of the initial state; never appends an invalid/outside point.
  function integrateTrajectory(field, initial, dt, steps, bounds) {
    if (!Number.isFinite(dt) || !Number.isInteger(steps) || steps < 0) {
      throw new RangeError('dt 必须有限，steps 必须为非负整数。');
    }
    if (!inBounds(initial, bounds)) return [];
    const trajectory = [initial.slice()];
    for (let i = 0; i < steps; i++) {
      const next = rk4Step(field, trajectory[trajectory.length - 1], dt);
      if (!inBounds(next, bounds)) break;
      trajectory.push(next);
    }
    return trajectory;
  }

  function linearMatrixFromTrDet(tr, det) {
    return [[0, 1], [-det, tr]];
  }

  function classifyLinearSystem(tr, det) {
    if (!Number.isFinite(tr) || !Number.isFinite(det)) throw new RangeError('迹与行列式必须有限。');
    const discriminant = tr * tr - 4 * det;
    const imaginary = discriminant < 0 ? Math.sqrt(-discriminant) / 2 : 0;
    const realRoot = discriminant >= 0 ? Math.sqrt(discriminant) : 0;
    // Avoid cancellation when two real eigenvalues differ greatly in magnitude.
    const large = (tr + (tr < 0 ? -realRoot : realRoot)) / 2;
    const realValues = large === 0 ? [0, 0] : [large, det / large];
    const eigenvalues = imaginary > 0
      ? [{ re: tr / 2, im: imaginary }, { re: tr / 2, im: -imaginary }]
      : realValues.map((re) => ({ re: re === 0 ? 0 : re, im: 0 }));
    let id;
    let labelZh;
    let stabilityZh;
    if (det < 0) {
      id = 'saddle'; labelZh = '鞍点'; stabilityZh = '不稳定';
    } else if (det === 0) {
      id = 'degenerate'; labelZh = '退化平衡';
      stabilityZh = tr < 0 ? '稳定，非渐近稳定' : '不稳定';
    } else if (tr === 0) {
      id = 'center'; labelZh = '中心'; stabilityZh = '稳定，非渐近稳定';
    } else {
      const stable = tr < 0;
      const spiral = discriminant < 0;
      id = (stable ? 'stable-' : 'unstable-') + (spiral ? 'spiral' : 'node');
      labelZh = (stable ? '稳定' : '不稳定') + (spiral ? '螺旋点' : '结点');
      stabilityZh = stable ? '渐近稳定' : '不稳定';
    }
    return { id, labelZh, stabilityZh, eigenvalues };
  }

  // Each system exposes field(state, params), equilibria(params), and implicit
  // nullclines(params): dx(state) = 0 / dy(state) = 0. Helpers share the field
  // exactly, including vertical branches and zero-parameter degeneracies.
  const systems = {
    linear: {
      labelZh: '线性系统', defaults: { tr: -1, det: 1 },
      field([x, y], { tr = -1, det = 1 } = {}) { return [y, -det * x + tr * y]; },
      equilibria() { return [[0, 0]]; }
    },
    pendulum: {
      labelZh: '阻尼摆', defaults: { gamma: 0.35 },
      field([theta, omega], { gamma = 0.35 } = {}) { return [omega, -Math.sin(theta) - gamma * omega]; },
      equilibria() { return [[-Math.PI, 0], [0, 0], [Math.PI, 0]]; }
    },
    vanDerPol: {
      labelZh: 'Van der Pol 振子', defaults: { mu: 1 },
      field([x, y], { mu = 1 } = {}) { return [y, mu * (1 - x ** 2) * y - x]; },
      equilibria() { return [[0, 0]]; }
    },
    lotkaVolterra: {
      labelZh: '捕食者–猎物', defaults: { alpha: 1.1, beta: 0.7, delta: 0.6, gamma: 0.8 },
      field([x, y], { alpha = 1.1, beta = 0.7, delta = 0.6, gamma = 0.8 } = {}) {
        return [alpha * x - beta * x * y, delta * x * y - gamma * y];
      },
      equilibria({ alpha = 1.1, beta = 0.7, delta = 0.6, gamma = 0.8 } = {}) {
        return beta !== 0 && delta !== 0 ? [[0, 0], [gamma / delta, alpha / beta]] : [[0, 0]];
      }
    }
  };
  Object.values(systems).forEach((system) => {
    system.nullclines = (params) => ({
      dx: (state) => system.field(state, params)[0],
      dy: (state) => system.field(state, params)[1]
    });
  });

  const api = { rk4Step, integrateTrajectory, classifyLinearSystem, linearMatrixFromTrDet, systems };
  namespace.ode = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
