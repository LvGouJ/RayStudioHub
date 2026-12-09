(function (root) {
  'use strict';

  const namespace = root.MathAtelier = root.MathAtelier || {};
  const labs = [
    { id: 'linalg', module: 'linalgLab', title: '矩阵变换与奇异值分解', copy: '拖动两根基向量，观察平面如何变形。' },
    { id: 'calculus', module: 'calculusLab', title: '泰勒展开与梯度下降', copy: '用多项式逼近函数，沿梯度探索地形。' },
    { id: 'probability', module: 'probabilityLab', title: '抽样分布与贝叶斯更新', copy: '重复抽样，观察样本均值与信念如何变化。' },
    { id: 'fourier', module: 'fourierLab', title: '傅里叶级数与旋转本轮', copy: '观察叠加的旋转如何画出波形与闭合曲线。' },
    { id: 'ode', module: 'odeLab', title: '微分方程相平面与分岔室', copy: '投放初值粒子，拖动分岔参数，观察轨迹的命运。' },
    { id: 'quiz', module: 'quizLab', title: '考研直觉快测挑战室', copy: '看图秒判五科核心概念，用几何直觉稳固考点。' }
  ];

  function mount(doc) {
    const container = doc.getElementById('laboratories');
    if (!container || container.children.length) return;
    const tabs = Array.from(doc.querySelectorAll('.lab-tab'));
    const states = labs.map((lab) => {
      const panel = doc.createElement('section');
      panel.id = 'panel-' + lab.id;
      panel.className = 'lab-panel';
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', 'tab-' + lab.id);
      panel.hidden = true;
      panel.innerHTML = `
        <div class="workbench-main">
          <article class="sheet stage-sheet">
            <div class="sheet-heading"><h2>${lab.title}</h2><p>${lab.copy}</p></div>
            <div class="lab-stage"></div>
          </article>
          <section class="sheet metric-sheet" aria-label="实时读数">
            <div class="section-label"><span class="live-dot" aria-hidden="true"></span><h3>实时读数</h3></div>
            <div class="lab-metrics"></div>
          </section>
        </div>
        <aside class="workbench-side" aria-label="实验设置">
          <section class="sheet controls-sheet">
            <div class="section-label"><span class="control-icon" aria-hidden="true">≡</span><h3>实验设置</h3></div>
            <div class="lab-controls"></div>
          </section>
          <details class="sheet intuition-sheet">
            <summary><span class="intuition-symbol" aria-hidden="true">◇</span>直觉速记卡</summary>
            <div class="lab-intuition"></div>
          </details>
        </aside>`;
      container.append(panel);
      return { lab, panel, instance: null };
    });

    let active = -1;
    let previousTime;
    function activate(index, focus) {
      if (index < 0 || index >= states.length) return;
      if (index !== active) {
        states.forEach(({ panel }, i) => {
          const selected = i === index;
          panel.hidden = !selected;
          tabs[i].setAttribute('aria-selected', String(selected));
          tabs[i].tabIndex = selected ? 0 : -1;
        });
        active = index;
        const state = states[active];
        if (!state.instance) {
          state.instance = namespace[state.lab.module].create({
            stage: state.panel.querySelector('.lab-stage'),
            controls: state.panel.querySelector('.lab-controls'),
            metrics: state.panel.querySelector('.lab-metrics'),
            intuition: state.panel.querySelector('.lab-intuition')
          });
        }
        if (state.instance.resize) state.instance.resize();
        previousTime = undefined;
      }
      if (focus) tabs[index].focus();
    }

    tabs.forEach((tab, index) => tab.addEventListener('click', () => activate(index, false)));
    doc.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      const tab = event.target.closest?.('[role="tab"]');
      if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        if (event.key === 'Home') activate(0, true);
        else if (event.key === 'End') activate(states.length - 1, true);
        else activate((active + (event.key === 'ArrowRight' ? 1 : -1) + states.length) % states.length, true);
        return;
      }
      if (event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (event.code === 'Space') {
        if (event.target.closest?.('button, summary, a[href]')) return;
        event.preventDefault();
        if (!event.repeat) states[active].instance.togglePlay();
      } else if (event.key >= '1' && event.key <= '6' && event.key.length === 1) {
        event.preventDefault();
        activate(Number(event.key) - 1, Boolean(tab));
      } else if (event.key.toLowerCase() === 'r' && !event.repeat) {
        event.preventDefault();
        states[active].instance.reset();
      }
    });

    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) previousTime = undefined;
    });

    const exportBtn = doc.getElementById('export-canvas');
    const exportStatus = doc.getElementById('export-status');
    exportBtn?.addEventListener('click', () => {
      const state = states[active];
      const source = state?.panel?.querySelector('canvas');
      if (!source || typeof source.toDataURL !== 'function') {
        if (exportStatus) exportStatus.textContent = '当前实验没有可导出的画布';
        return;
      }
      const out = doc.createElement('canvas');
      out.width = source.width || 1280;
      out.height = source.height || 880;
      const octx = out.getContext?.('2d');
      if (octx) {
        octx.fillStyle = '#0E1117';
        octx.fillRect(0, 0, out.width, out.height);
        if (typeof octx.drawImage === 'function') octx.drawImage(source, 0, 0, out.width, out.height);
      }
      const link = doc.createElement('a');
      link.href = typeof out.toDataURL === 'function' ? out.toDataURL('image/png') : source.toDataURL('image/png');
      link.download = `mathatelier-${state.lab.id}.png`;
      doc.body?.append?.(link);
      link.click?.();
      link.remove?.();
      if (exportStatus) exportStatus.textContent = `已导出 mathatelier-${state.lab.id}.png`;
    });

    activate(0, false);
    function frame(milliseconds) {
      if (!doc.hidden) {
        const time = milliseconds / 1000;
        const elapsed = previousTime === undefined ? 0 : Math.min(0.05, time - previousTime);
        previousTime = time;
        states[active].instance.render(time, elapsed);
      }
      if (typeof root.requestAnimationFrame === 'function') {
        root.requestAnimationFrame(frame);
      }
    }
    if (typeof root.requestAnimationFrame === 'function') {
      root.requestAnimationFrame(frame);
    }
  }

  const api = { mount };
  namespace.app = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root.document) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', () => mount(root.document), { once: true });
    } else {
      mount(root.document);
    }
  }
})(globalThis);
