(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};

  function create({ stage, controls, metrics, intuition }) {
    const quiz = namespace.quiz;
    const linalg = namespace.linalg;
    const calculus = namespace.calculus;
    const probability = namespace.probability;
    const fourier = namespace.fourier;
    const ode = namespace.ode;
    const { createCanvas, drawLine, drawArrow, colors, format } = namespace.canvasUtils;

    stage.innerHTML = `
      <div class="stage-toolbar">
        <span class="legend">看图直觉判题 · 共 5 个考研专题</span>
      </div>
      <div class="canvas-frame"><canvas class="quiz-canvas" aria-label="考研直觉快测题干图形画布"></canvas></div>
      <div class="quiz-card">
        <p class="quiz-prompt" data-prompt></p>
        <div class="quiz-choices" data-choices></div>
        <div class="quiz-feedback" data-feedback hidden>
          <p class="quiz-result" data-result></p>
          <p class="quiz-explanation" data-explanation></p>
          <code class="quiz-formula" data-formula></code>
        </div>
      </div>`;

    controls.innerHTML = `
      <section class="control-group">
        <h3>出题专题</h3>
        <div class="field">
          <label for="quiz-domain">专题筛选</label>
          <select id="quiz-domain">
            <option value="all">全部五科随机</option>
            ${Object.entries(quiz.domains).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
        </div>
        <div class="button-row">
          <button type="button" class="primary" data-next>下一题</button>
          <button type="button" data-reset-score>重置战绩</button>
        </div>
      </section>`;

    metrics.innerHTML = `
      <div class="metric-grid">
        <div class="metric"><span>当前专题</span><strong data-m-domain>—</strong></div>
        <div class="metric"><span>已答 / 正确</span><strong data-m-score>0 / 0</strong></div>
        <div class="metric"><span>当前连击</span><strong data-m-streak>0</strong></div>
        <div class="metric"><span>正确率</span><strong data-m-rate>—</strong></div>
      </div>`;

    intuition.innerHTML = `
      <p><strong>怎么用快测室。</strong> 先看画布上的几何特征再作答：线代看单位正方形面积与朝向，微积分看展开中心附近贴合度与奇点距离，概率看 √n 收缩，傅里叶看奇偶次谐波，微分方程看 (tr A, det A) 符号。</p>`;

    const canvas = stage.querySelector('canvas');
    const promptEl = stage.querySelector('[data-prompt]');
    const choicesEl = stage.querySelector('[data-choices]');
    const feedbackEl = stage.querySelector('[data-feedback]');
    const resultEl = stage.querySelector('[data-result]');
    const explanationEl = stage.querySelector('[data-explanation]');
    const formulaEl = stage.querySelector('[data-formula]');
    const domainSelect = controls.querySelector('#quiz-domain');

    const QUIZ_KEY = 'math-atelier-quiz-v1';
    function getStorage() { try { return root.localStorage || null; } catch (_) { return null; } }
    function loadScore() {
      try {
        const s = getStorage(), raw = s && s.getItem(QUIZ_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Number.isInteger(parsed.total) || parsed.total < 0) return null;
        return {
          total: parsed.total,
          correct: Number.isInteger(parsed.correct) && parsed.correct >= 0 ? Math.min(parsed.total, parsed.correct) : 0,
          streak: Number.isInteger(parsed.streak) && parsed.streak >= 0 ? parsed.streak : 0
        };
      } catch (_) { return null; }
    }
    function saveScore() {
      try { const s = getStorage(); if (s) s.setItem(QUIZ_KEY, JSON.stringify({ total, correct, streak })); } catch (_) {}
    }
    const surface = createCanvas(canvas, () => { dirty = true; });
    const restored = loadScore();
    let current = null;
    let answered = false;
    let total = restored ? restored.total : 0;
    let correct = restored ? restored.correct : 0;
    let streak = restored ? restored.streak : 0;
    let dirty = true;

    function updateMetrics() {
      metrics.querySelector('[data-m-domain]').textContent = current ? quiz.domains[current.domain] : '—';
      metrics.querySelector('[data-m-score]').textContent = `${total} / ${correct}`;
      metrics.querySelector('[data-m-streak]').textContent = String(streak);
      metrics.querySelector('[data-m-rate]').textContent = total ? `${Math.round((correct / total) * 100)}%` : '—';
    }

    function nextQuestion() {
      current = quiz.generateQuestion({
        domain: domainSelect.value,
        excludeId: current?.id
      });
      answered = false;
      promptEl.textContent = `【${quiz.domains[current.domain]}】${current.promptZh}`;
      feedbackEl.hidden = true;
      choicesEl.innerHTML = '';
      current.choices.forEach((choice, index) => {
        const btn = stage.ownerDocument.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-choice';
        btn.textContent = `${String.fromCharCode(65 + index)}. ${choice}`;
        btn.addEventListener('click', () => {
          if (answered) return;
          answered = true;
          const res = quiz.evaluateAnswer(current, index);
          total += 1;
          if (res.isCorrect) {
            correct += 1;
            streak += 1;
            btn.classList.add('correct');
          } else {
            streak = 0;
            btn.classList.add('wrong');
            choicesEl.children[res.correctIndex]?.classList.add('correct');
          }
          for (const child of choicesEl.children) child.disabled = true;
          resultEl.textContent = res.isCorrect ? '回答正确！' : `选错了，正确答案是 ${String.fromCharCode(65 + res.correctIndex)}`;
          resultEl.style.color = res.isCorrect ? colors.emerald : colors.rose;
          explanationEl.textContent = res.explanationZh;
          formulaEl.textContent = res.formulaZh;
          feedbackEl.hidden = false;
          saveScore();
          updateMetrics();
        });
        choicesEl.append(btn);
      });
      updateMetrics();
      dirty = true;
    }

    function drawLinalg(ctx, w, h, { matrix }) {
      const cx = w / 2;
      const cy = h / 2;
      const unit = Math.min(w, h) / 6.2;
      const toScreen = ([x, y]) => [cx + x * unit, cy - y * unit];
      ctx.strokeStyle = '#1e2838';
      ctx.lineWidth = 1;
      for (let k = -4; k <= 4; k += 1) {
        drawLine(ctx, cx + k * unit, 16, cx + k * unit, h - 16);
        drawLine(ctx, 16, cy - k * unit, w - 16, cy - k * unit);
      }
      const p0 = toScreen([0, 0]);
      const p1 = toScreen(linalg.applyMatrix(matrix, [1, 0]));
      const p2 = toScreen(linalg.applyMatrix(matrix, [1, 1]));
      const p3 = toScreen(linalg.applyMatrix(matrix, [0, 1]));
      const det = linalg.determinant(matrix);
      ctx.fillStyle = det === 0 ? '#38bdf833' : det > 0 ? '#f5b74930' : '#fb718530';
      ctx.strokeStyle = det === 0 ? colors.cyan : det > 0 ? colors.amber : colors.rose;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p3[0], p3[1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = colors.cyan;
      ctx.lineWidth = 2.5;
      drawArrow(ctx, p0[0], p0[1], p1[0], p1[1], 9);
      ctx.strokeStyle = colors.rose;
      drawArrow(ctx, p0[0], p0[1], p3[0], p3[1], 9);
    }

    function drawCalculus(ctx, w, h, { functionKey, center, degree }) {
      const fn = calculus.functions[functionKey].evaluate;
      const coeffs = calculus.taylorCoefficients(functionKey, center, degree);
      const xMin = -2.2;
      const xMax = 2.2;
      const yMin = -2.2;
      const yMax = 2.6;
      const sx = (x) => 36 + ((x - xMin) / (xMax - xMin)) * (w - 72);
      const sy = (y) => h - 32 - ((y - yMin) / (yMax - yMin)) * (h - 64);

      ctx.strokeStyle = '#2a3548';
      drawLine(ctx, 36, sy(0), w - 36, sy(0));
      drawLine(ctx, sx(0), 28, sx(0), h - 28);

      const plot = (evalFn, color, dashed) => {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        ctx.setLineDash(dashed ? [6, 4] : []);
        let on = false;
        for (let i = 0; i <= 180; i += 1) {
          const x = xMin + (i / 180) * (xMax - xMin);
          const y = evalFn(x);
          if (!Number.isFinite(y) || y < yMin - 1 || y > yMax + 1) { on = false; continue; }
          if (!on) ctx.moveTo(sx(x), sy(y));
          else ctx.lineTo(sx(x), sy(y));
          on = true;
        }
        ctx.stroke();
        ctx.setLineDash([]);
      };

      plot(fn, colors.cyan, false);
      plot((x) => calculus.evaluatePolynomial(coeffs, x - center), colors.amber, true);
      ctx.fillStyle = colors.emerald;
      ctx.beginPath();
      ctx.arc(sx(center), sy(fn(center)), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawProbability(ctx, w, h, { n, largerN }) {
      const t1 = probability.theoreticalMeanStats(probability.distributions.exponential, n);
      const t2 = probability.theoreticalMeanStats(probability.distributions.exponential, largerN);
      const xMin = 0;
      const xMax = 2;
      const maxY = Math.max(probability.normalPdf(t2.mean, t2.mean, t2.sd), 1);
      const sx = (x) => 36 + ((x - xMin) / (xMax - xMin)) * (w - 72);
      const sy = (y) => h - 34 - (y / (maxY * 1.15)) * (h - 68);
      ctx.strokeStyle = '#2a3548';
      drawLine(ctx, 36, h - 34, w - 36, h - 34);
      const plotNorm = (th, color) => {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        for (let i = 0; i <= 160; i += 1) {
          const x = xMin + (i / 160) * (xMax - xMin);
          const y = probability.normalPdf(x, th.mean, th.sd);
          if (i === 0) ctx.moveTo(sx(x), sy(y));
          else ctx.lineTo(sx(x), sy(y));
        }
        ctx.stroke();
      };
      plotNorm(t1, colors.cyan);
      plotNorm(t2, colors.amber);
    }

    function drawFourier(ctx, w, h, { waveform, count }) {
      const terms = fourier.waveformTerms(waveform, count);
      const cy = h / 2;
      const sx = (p) => 32 + ((p + Math.PI) / (2 * Math.PI)) * (w - 64);
      const sy = (v) => cy - v * (h * 0.28);
      ctx.strokeStyle = '#2a3548';
      drawLine(ctx, 32, cy, w - 32, cy);
      ctx.beginPath();
      ctx.strokeStyle = colors.amber;
      ctx.lineWidth = 2.2;
      for (let i = 0; i <= 240; i += 1) {
        const phase = -Math.PI + (i / 240) * 2 * Math.PI;
        const y = fourier.evaluateWaveform(terms, phase);
        if (i === 0) ctx.moveTo(sx(phase), sy(y));
        else ctx.lineTo(sx(phase), sy(y));
      }
      ctx.stroke();
    }

    function drawOde(ctx, w, h, { tr, det }) {
      const matrix = ode.linearMatrixFromTrDet(tr, det);
      const field = ([x, y]) => linalg.applyMatrix(matrix, [x, y]);
      const span = 3;
      const sx = (x) => w / 2 + (x / span) * (w * 0.4);
      const sy = (y) => h / 2 - (y / span) * (h * 0.4);
      ctx.strokeStyle = '#2a3548';
      drawLine(ctx, 24, h / 2, w - 24, h / 2);
      drawLine(ctx, w / 2, 24, w / 2, h - 24);
      ctx.strokeStyle = `${colors.cyan}99`;
      ctx.lineWidth = 1.4;
      for (let ix = -2; ix <= 2; ix += 1) {
        for (let iy = -2; iy <= 2; iy += 1) {
          if (ix === 0 && iy === 0) continue;
          const [vx, vy] = field([ix, iy]);
          const mag = Math.hypot(vx, vy) || 1;
          const px = sx(ix);
          const py = sy(iy);
          drawArrow(ctx, px, py, px + (vx / mag) * 18, py - (vy / mag) * 18, 5);
        }
      }
      const seeds = [[1.6, 1.2], [-1.6, -1.2], [1.2, -1.6], [-1.2, 1.6]];
      ctx.strokeStyle = colors.amber;
      ctx.lineWidth = 1.8;
      for (const s of seeds) {
        const pts = ode.integrateTrajectory(field, s, 0.04, 60, 3.2);
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(sx(pt[0]), sy(pt[1]));
          else ctx.lineTo(sx(pt[0]), sy(pt[1]));
        });
        ctx.stroke();
      }
    }

    function drawScene() {
      const { ctx, width, height } = surface;
      if (width < 40 || height < 40 || !current) return;
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, width, height);
      if (current.domain === 'linalg') drawLinalg(ctx, width, height, current.params);
      else if (current.domain === 'calculus') drawCalculus(ctx, width, height, current.params);
      else if (current.domain === 'probability') drawProbability(ctx, width, height, current.params);
      else if (current.domain === 'fourier') drawFourier(ctx, width, height, current.params);
      else if (current.domain === 'ode') drawOde(ctx, width, height, current.params);
    }

    controls.querySelector('[data-next]').addEventListener('click', nextQuestion);
    controls.querySelector('[data-reset-score]').addEventListener('click', () => {
      total = 0;
      correct = 0;
      streak = 0;
      saveScore();
      updateMetrics();
    });
    domainSelect.addEventListener('change', nextQuestion);

    nextQuestion();

    return {
      render() {
        const resized = surface.resize();
        if (!dirty && !resized) return;
        dirty = false;
        drawScene();
      },
      togglePlay: nextQuestion,
      reset() {
        total = 0;
        correct = 0;
        streak = 0;
        nextQuestion();
      },
      resize() {
        surface.resize();
        dirty = true;
      }
    };
  }

  const api = { create };
  namespace.quizLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
