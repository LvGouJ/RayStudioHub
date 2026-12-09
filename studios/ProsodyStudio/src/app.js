(function () {
  'use strict';
  const studio = globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};

  function mount(doc) {
    const labsMeta = [
      { tabId: 'tab-1', panelId: 'lab-1', moduleName: 'vowelLab' },
      { tabId: 'tab-2', panelId: 'lab-2', moduleName: 'connectedLab' },
      { tabId: 'tab-3', panelId: 'lab-3', moduleName: 'mirrorLab' },
      { tabId: 'tab-4', panelId: 'lab-4', moduleName: 'deckLab' }
    ];

    const toastEl = doc.getElementById('toast');
    let toastTimer = null;
    function notify(message) {
      if (!toastEl) return;
      toastEl.textContent = message;
      toastEl.hidden = false;
      if (toastTimer) clearTimeout(toastTimer);
      if (typeof setTimeout === 'function') {
        toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2400);
      }
    }

    const instances = new Array(labsMeta.length).fill(null);
    const services = {
      notify,
      addCardToDeck(input) {
        const deckInstance = instances[3];
        if (deckInstance?.addCard?.(input)) {
          notify(`已加入复习卡：${input.target}`);
        }
      }
    };

    const tabs = labsMeta.map((meta, index) => {
      const tab = doc.getElementById(meta.tabId);
      const panel = doc.getElementById(meta.panelId);
      if (tab && panel && studio[meta.moduleName]) {
        instances[index] = studio[meta.moduleName].mount(panel, services);
      }
      return { tab, panel, index };
    });

    let active = -1;
    function activate(index, moveFocus = false) {
      if (index < 0 || index >= tabs.length) return;
      if (active >= 0 && active !== index) {
        instances[active]?.deactivate?.();
      }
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

    tabs.forEach(({ tab, index }) => {
      tab?.addEventListener('click', () => activate(index, false));
    });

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

    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden && active >= 0) {
        instances[active]?.deactivate?.();
      }
    });

    activate(0, false);
    return { activate, getActive: () => active, instances };
  }

  const api = { mount };
  studio.app = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (globalThis.document) {
    if (globalThis.document.readyState === 'loading') {
      globalThis.document.addEventListener('DOMContentLoaded', () => mount(globalThis.document), { once: true });
    } else {
      mount(globalThis.document);
    }
  }
})();
