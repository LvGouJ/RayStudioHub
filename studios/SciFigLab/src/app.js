(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  function mount(doc) {
    const labsMeta = [
      { tabId: 'tab-1', panelId: 'lab-1', moduleName: 'layoutLab' },
      { tabId: 'tab-2', panelId: 'lab-2', moduleName: 'paletteLab' },
      { tabId: 'tab-3', panelId: 'lab-3', moduleName: 'auditLab' },
      { tabId: 'tab-4', panelId: 'lab-4', moduleName: 'inspectorLab' }
    ];

    let activePaletteColors = lab.palettes.getPreset('okabeIto').colors.slice(0, 4);
    const toastEl = doc.getElementById('toast');
    let toastTimer = null;
    function notify(msg) {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.hidden = false;
      if (toastTimer) clearTimeout(toastTimer);
      if (typeof setTimeout === 'function') {
        toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2400);
      }
    }

    const services = {
      notify,
      getActivePaletteColors: () => activePaletteColors.slice(),
      setActivePaletteColors: (colors) => { activePaletteColors = colors.slice(); }
    };

    const instances = new Array(labsMeta.length).fill(null);
    const tabs = labsMeta.map((meta, index) => {
      const tab = doc.getElementById(meta.tabId);
      const panel = doc.getElementById(meta.panelId);
      if (tab && panel && lab[meta.moduleName]) {
        instances[index] = lab[meta.moduleName].mount(panel, services);
      }
      return { tab, panel, index };
    });

    let active = -1;
    function activate(index, moveFocus = false) {
      if (index < 0 || index >= tabs.length) return;
      if (active >= 0 && active !== index) instances[active]?.deactivate?.();
      tabs.forEach(({ tab, panel }, i) => {
        const selected = i === index;
        if (tab) {
          tab.setAttribute('aria-selected', String(selected));
          tab.tabIndex = selected ? 0 : -1;
        }
        if (panel) panel.hidden = !selected;
      });
      active = index;
      instances[active]?.activate?.();
      if (moveFocus && tabs[active].tab?.focus) tabs[active].tab.focus();
    }

    tabs.forEach(({ tab, index }) => tab?.addEventListener('click', () => activate(index, false)));

    doc.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      const tabTarget = event.target?.closest?.('[role="tab"]');
      if (tabTarget && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        if (event.key === 'Home') activate(0, true);
        else if (event.key === 'End') activate(tabs.length - 1, true);
        else activate((active + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length, true);
        return;
      }
      if (event.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (event.code === 'Space') {
        if (event.target?.closest?.('button, summary, a[href]')) return;
        event.preventDefault();
        if (!event.repeat) instances[active]?.toggle?.();
      } else if (event.key >= '1' && event.key <= '4' && event.key.length === 1) {
        event.preventDefault();
        activate(Number(event.key) - 1, Boolean(tabTarget));
      } else if (event.key?.toLowerCase() === 'r' && !event.repeat) {
        event.preventDefault();
        instances[active]?.reset?.();
      }
    });

    activate(0, false);
    return { activate, getActive: () => active, instances };
  }

  const api = { mount };
  lab.app = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (globalThis.document) {
    if (globalThis.document.readyState === 'loading') {
      globalThis.document.addEventListener('DOMContentLoaded', () => mount(globalThis.document), { once: true });
    } else {
      mount(globalThis.document);
    }
  }
})();
