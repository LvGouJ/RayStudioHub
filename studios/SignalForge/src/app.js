(function (root) {
  'use strict';
  function mount(doc = root.document) {
    const S = root.SignalForge, owner = S.scope();
    const labs = [S.createEpicycleLab(), S.createSpectrumLab(), S.createFilterLab(), S.createAliasingLab()];
    const tabs = Array.from(doc.querySelectorAll('[data-tab]')), panels = Array.from(doc.querySelectorAll('[data-panel]'));
    let active = 0, playing = true, destroyed = false;
    const animation = S.animator(dt => { if (active === 0) labs[0].draw(dt); });
    function sync() { animation.setRunning(playing && active === 0 && !doc.hidden); const button = doc.getElementById('play-toggle'); button.textContent = playing ? 'Ⅱ 暂停动画' : '▷ 播放动画'; button.setAttribute('aria-pressed', String(playing)); }
    function select(index) {
      if (destroyed || index < 0 || index > 3) return;
      if (labs[active].deactivate && index !== active) labs[active].deactivate();
      active = index;
      tabs.forEach((t, i) => { t.setAttribute('aria-selected', String(i === index)); t.tabIndex = i === index ? 0 : -1; });
      panels.forEach((p, i) => { p.hidden = i !== index; }); labs[index].draw(); sync();
    }
    function toggle() { playing = !playing; sync(); }
    tabs.forEach((tab, i) => { owner.on(tab, 'click', () => select(i)); owner.on(tab, 'keydown', e => { if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return; e.preventDefault(); const next = e.key === 'Home' ? 0 : e.key === 'End' ? 3 : (i + (e.key === 'ArrowRight' ? 1 : 3)) % 4; select(next); tabs[next].focus(); }); });
    owner.on(doc.getElementById('play-toggle'), 'click', toggle); owner.on(doc.getElementById('reset'), 'click', () => labs[active].reset());
    const exportBtn = doc.getElementById('export-png'), exportStatus = doc.getElementById('export-status'), primaryIds = ['epicycle-canvas', 'spectrum-canvas', 'bode-canvas', 'alias-canvas'];
    if (exportBtn) {
      owner.on(exportBtn, 'click', () => {
        const canvas = doc.getElementById(primaryIds[active]);
        if (!canvas || typeof canvas.toDataURL !== 'function') { if (exportStatus) exportStatus.textContent = '当前环境不支持导出'; return; }
        const url = canvas.toDataURL('image/png'), name = 'signalforge-lab-' + (active + 1) + '.png';
        if (typeof doc.createElement === 'function' && doc.body) { const a = doc.createElement('a'); a.href = url; a.download = name; doc.body.append?.(a); a.click?.(); a.remove?.(); }
        if (exportStatus) exportStatus.textContent = '已导出 ' + name;
      });
    }
    owner.on(doc, 'visibilitychange', sync);
    owner.on(doc, 'keydown', e => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      const target = e.target, tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      if (['input', 'select', 'textarea'].includes(tag) || (target && (target.isContentEditable || target.closest && target.closest('[contenteditable]')))) return;
      if (/^[1-4]$/.test(e.key)) { e.preventDefault(); select(+e.key - 1); }
      else if (e.code === 'Space' || e.key === ' ') { if (['button', 'a'].includes(tag) || (target && target.closest && target.closest('button, a'))) return; e.preventDefault(); toggle(); }
      else if (e.key.toLowerCase() === 'r') { e.preventDefault(); labs[active].reset(); }
    });
    select(0);
    return { labs, select, toggle, get active() { return active; }, get playing() { return playing; }, destroy() { if (destroyed) return; destroyed = true; animation.destroy(); owner.destroy(); labs.forEach(lab => lab.destroy()); } };
  }
  const api = { mount };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (root.document) { const boot = () => { if (!root.SignalForge.app) root.SignalForge.app = mount(); }; if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot(); }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
