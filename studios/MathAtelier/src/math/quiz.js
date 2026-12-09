(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};
  const commonJS = typeof module !== 'undefined' && module.exports;
  const linalg = commonJS ? require('./linalg.js') : namespace.linalg;
  const calculus = commonJS ? require('./calculus.js') : namespace.calculus;
  const fourier = commonJS ? require('./fourier.js') : namespace.fourier;
  const ode = commonJS ? require('./ode.js') : namespace.ode;

  const domains = Object.freeze({
    linalg: '线性代数', calculus: '微积分', probability: '概率统计',
    fourier: '傅里叶分析', ode: '微分方程'
  });

  function determinantQuestion(matrix) {
    const [[a, b], [c, d]] = matrix;
    const det = linalg.determinant(matrix);
    const candidates = [...new Set([det, 0, -det, a * d + b * c, 1, -1])];
    return {
      promptZh: '根据蓝色基向量张成的图形，判断矩阵 A 的行列式。',
      params: { matrix },
      answer: String(det),
      distractors: candidates.slice(1, 4).map(String),
      explanationZh: det === 0
        ? '两列向量共线，单位正方形塌缩成线段，矩阵奇异。'
        : `平行四边形面积为 ${Math.abs(det)}，变换${det < 0 ? '反转' : '保持'}取向，矩阵可逆。`,
      formulaZh: `det A = ad − bc = (${a} × ${d}) − (${b} × ${c}) = ${det}`
    };
  }

  function taylorQuestion([functionKey, center, degree, kind]) {
    const { label } = calculus.functions[functionKey];
    const params = { functionKey, center, degree, kind };
    if (kind === 'degree') {
      return {
        promptZh: `实线是 ${label}，虚线是以 x₀ = ${center} 展开的泰勒多项式。虚线的次数是多少？`,
        params,
        answer: String(degree),
        distractors: [1, 2, 3, 4].filter((n) => n !== degree).map(String),
        explanationZh: `逐阶比较中心附近的贴合程度。这个多项式保留到 ${degree} 次项，该项系数非零。`,
        formulaZh: 'Pₙ(x) = ∑ₖ₌₀ⁿ f⁽ᵏ⁾(x₀)(x − x₀)ᵏ / k!'
      };
    }
    const { radius } = calculus.convergence(functionKey, center);
    const answer = Number.isFinite(radius) ? String(radius) : '∞';
    const singularity = { log: '−1', reciprocal: '1', atan: '±i' }[functionKey];
    return {
      promptZh: `图中实线 ${label} 在 x₀ = ${center} 展开成泰勒级数。收敛半径 R 是多少？`,
      params,
      answer,
      distractors: ['0.5', '1', '1.5', '2', '∞'].filter((value) => value !== answer).slice(0, 3),
      explanationZh: singularity
        ? `距离展开中心最近的奇点位于 ${singularity}，中心到它的距离就是收敛半径。`
        : '这个函数在整个复平面解析，以此中心展开的泰勒级数处处收敛。',
      formulaZh: singularity ? `R = |zₛ − x₀| = ${answer}` : 'R = ∞'
    };
  }

  function sampleMeanQuestion([n, factor]) {
    const largerN = n * factor ** 2;
    return {
      promptZh: `从同一个指数总体独立抽样。样本量从 ${n} 增至 ${largerN}，样本均值的标准差变为原来的多少？`,
      params: { n, largerN },
      answer: '1 / ' + factor,
      distractors: ['不变', '1 / ' + factor ** 2, String(factor) + ' 倍'],
      explanationZh: `两组样本均值的理论中心相同。样本量乘以 ${factor ** 2}，标准差除以 ${factor}，所以大样本的抽样分布更窄。`,
      formulaZh: `SD(X̄) = σ / √n，√(${n} / ${largerN}) = 1 / ${factor}`
    };
  }

  function harmonicQuestion([waveform, count]) {
    const label = { square: '方波', sawtooth: '锯齿波', triangle: '三角波' }[waveform];
    const frequencies = fourier.waveformTerms(waveform, count).map(({ frequency }) => frequency);
    const candidates = [(_, i) => i + 1, (_, i) => 2 * i + 1, (_, i) => 2 * i + 2, (_, i) => 3 * i + 1];
    const answer = frequencies.join('、');
    return {
      promptZh: `图中是${label}的傅里叶部分和。前 ${count} 个非零谐波的频率编号依次是什么？`,
      params: { waveform, count },
      answer,
      distractors: candidates.map((sequence) => Array.from({ length: count }, sequence).join('、'))
        .filter((value) => value !== answer),
      explanationZh: waveform === 'sawtooth'
        ? '这个锯齿波的每个正整数频率都有非零系数。'
        : `这个${label}满足半波反对称，所有偶次谐波的系数为零。`,
      formulaZh: waveform === 'sawtooth' ? 'k = 1, 2, 3, …' : 'k = 2j − 1，j = 1, 2, 3, …'
    };
  }

  const phaseCases = [[1, -1], [0, 1], [-3, 1], [3, 1], [-1, 1], [1, 1], [-1, 0]];
  const phaseLabels = phaseCases.map(([tr, det]) => ode.classifyLinearSystem(tr, det).labelZh);

  function equilibriumQuestion([tr, det]) {
    const { id, labelZh } = ode.classifyLinearSystem(tr, det);
    const discriminant = tr ** 2 - 4 * det;
    const reason = {
      saddle: '行列式为负，两实根异号。',
      center: '行列式为正且迹为零，特征值为纯虚共轭对。',
      'stable-node': '判别式为正，且两个实特征值都为负。',
      'unstable-node': '判别式为正，且两个实特征值都为正。',
      'stable-spiral': '判别式为负，共轭特征值的实部为负。',
      'unstable-spiral': '判别式为负，共轭特征值的实部为正。',
      degenerate: '行列式为零，至少有一个零特征值。'
    }[id];
    return {
      promptZh: `观察相平面，结合 tr A = ${tr}、det A = ${det} 判断原点的平衡类型。`,
      params: { tr, det },
      answer: labelZh,
      distractors: phaseLabels.filter((label) => label !== labelZh),
      explanationZh: reason + '因此原点为' + labelZh + '。',
      formulaZh: `λ² − (tr A)λ + det A = 0，Δ = (tr A)² − 4 det A = ${discriminant}`
    };
  }

  const catalog = {
    linalg: { build: determinantQuestion, cases: [
      [[1, 2], [1, 2]], [[2, 1], [1, 2]], [[1, 2], [2, 1]], [[2, -1], [1, 2]], [[-2, 1], [1, 1]]
    ] },
    calculus: { build: taylorQuestion, cases: [
      ['log', 0.5, 4, 'radius'], ['reciprocal', 0.5, 4, 'radius'], ['atan', 0, 5, 'radius'],
      ['cos', 0, 4, 'radius'], ['exp', 0, 1, 'degree'], ['exp', 0, 2, 'degree'],
      ['exp', 0, 3, 'degree'], ['exp', 0, 4, 'degree']
    ] },
    probability: { build: sampleMeanQuestion, cases: [[9, 2], [12, 2], [9, 3], [16, 3], [9, 4]] },
    fourier: { build: harmonicQuestion, cases: [
      ['square', 3], ['square', 4], ['sawtooth', 3], ['sawtooth', 4], ['triangle', 3], ['triangle', 4]
    ] },
    ode: { build: equilibriumQuestion, cases: phaseCases }
  };

  function shuffle(values, rng) {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  // rng follows Math.random's [0, 1) contract. The same seed reproduces a question and its option order.
  function generateQuestion({ domain = 'all', rng = Math.random, excludeId } = {}) {
    if (domain !== 'all' && !Object.hasOwn(catalog, domain)) throw new RangeError('未知的快测专题。');
    const selected = domain === 'all' ? shuffle(Object.keys(domains), rng)[0] : domain;
    const { build, cases } = catalog[selected];
    const options = cases.map((params, index) => ({ id: selected + '-' + (index + 1), params }))
      .filter(({ id }) => id !== excludeId);
    const { id, params } = options[Math.floor(rng() * options.length)];
    const { answer, distractors, ...question } = build(params);
    const choices = shuffle([answer, ...shuffle(distractors, rng).slice(0, 3)], rng);
    return { id, domain: selected, ...question, choices, correctIndex: choices.indexOf(answer) };
  }

  function evaluateAnswer(question, selectedIndex) {
    if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= question.choices.length) {
      throw new RangeError('答案索引超出范围。');
    }
    const { correctIndex, explanationZh, formulaZh } = question;
    return { isCorrect: selectedIndex === correctIndex, correctIndex, explanationZh, formulaZh };
  }

  const api = { domains, generateQuestion, evaluateAnswer };
  namespace.quiz = api;
  if (commonJS) module.exports = api;
})(globalThis);
