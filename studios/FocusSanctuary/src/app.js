(function (root) {
  'use strict';

  const pages = [
    ['把注意力，留给此刻', '关掉外界的喧嚣，让每一次投入都有回响。'],
    ['调出，此刻的安静', '混合雨声、壁炉、风声和双耳节拍，找到舒服的声音。'],
    ['让每一份投入留下足迹', '回看专注记录，整理今日任务，写下自己的每日笔记。']
  ];
  const mounted = new WeakMap();

  function mount(doc = root.document, options = {}) {
    if (mounted.has(doc)) return mounted.get(doc);
    const { timerLab, soundLab, trackerLab, tracker } = root.FocusSanctuary;
    const byId = (id) => doc.getElementById(id);
    const tabs = pages.map((_, index) => byId('tab-' + (index + 1)));
    const panels = pages.map((_, index) => byId('lab-' + (index + 1)));
    const title = byId('page-title');
    const description = byId('page-description');
    const dateLabel = byId('today-date');
    const toastNode = byId('toast');
    const cleanup = [];
    const now = options.now || Date.now;
    const dateFormat = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
    let currentTab = -1;
    let toastTimeout;
    let timer;
    let sound;
    let progress;
    let today = '';
    let destroyed = false;

    function on(target, type, listener) {
      target.addEventListener(type, listener);
      cleanup.push(() => target.removeEventListener(type, listener));
    }

    function toast(message) {
      if (destroyed) return;
      root.clearTimeout(toastTimeout);
      toastNode.hidden = false;
      toastNode.textContent = message;
      toastTimeout = root.setTimeout(() => { toastNode.hidden = true; }, 2600);
    }

    function updateDate(at) {
      const date = new Date(at);
      const key = tracker.localDate(date);
      if (key === today) return;
      today = key;
      dateLabel.textContent = dateFormat.format(date);
      progress.refreshDate(today);
    }

    const services = {
      on, toast, now,
      storage: options.storage,
      mixer: options.mixer,
      getSubject: () => timer.getSubject(),
      getTasks: () => progress.getTasks(),
      tasksChanged: (tasks) => timer.updateTasks(tasks),
      playChime: () => sound.playChime(),
      recordSession(summary) {
        updateDate(now());
        return progress.recordSession(summary);
      }
    };
    progress = trackerLab.mount(doc, services);
    timer = timerLab.mount(doc, services);
    sound = soundLab.mount(doc, services);

    function selectTab(number, focus = false) {
      const index = number - 1;
      if (!tabs[index]) return;
      if (index !== currentTab) {
        if (currentTab === 1) sound.hide();
        currentTab = index;
        tabs.forEach((tab, i) => {
          const selected = i === index;
          tab.classList.toggle('active', selected);
          tab.setAttribute('aria-selected', String(selected));
          tab.tabIndex = selected ? 0 : -1;
          panels[i].hidden = !selected;
        });
        const punctuation = doc.createElement('span');
        punctuation.textContent = '。';
        title.replaceChildren(pages[index][0], punctuation);
        description.textContent = pages[index][1];
        [timer, sound, progress][index].show();
      }
      if (focus) tabs[index].focus();
    }

    const zenToggle = byId('zen-toggle');
    function toggleZen(force) {
      const active = doc.body.classList.toggle('zen-mode', force);
      if (zenToggle) zenToggle.setAttribute('aria-pressed', String(active));
      if (active && currentTab !== 0) selectTab(1);
      toast(active ? '已进入沉浸禅模式（按 Z 退出）' : '已退出沉浸禅模式');
      return active;
    }

    function tick(at = now()) {
      updateDate(at);
      timer.tick(at);
    }

    const editable = 'input, select, textarea, [role="textbox"], [role="combobox"]';
    const interactive = editable + ', button, a[href], summary, audio[controls], video[controls], [tabindex], [role="button"], [role="link"], [role="slider"], [role="checkbox"], [role="switch"], [role="tab"]';
    function keydown(event) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target?.closest ? event.target : doc.activeElement;
      if (target?.isContentEditable || target?.closest(editable)) return;
      const key = event.key;
      const index = tabs.indexOf(target);
      if (index !== -1 && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) {
        event.preventDefault();
        const next = key === 'Home' ? 0 : key === 'End' ? tabs.length - 1
          : (index + tabs.length + (key === 'ArrowRight' ? 1 : -1)) % tabs.length;
        selectTab(next + 1, true);
        return;
      }
      if (event.repeat) return;
      if (/^[1-3]$/.test(key)) {
        event.preventDefault();
        selectTab(Number(key), index !== -1 || panels[currentTab].contains(target));
      } else if (key === ' ' || event.code === 'Space') {
        if (target?.closest(interactive)) return;
        event.preventDefault();
        timer.toggle();
      } else if (key.toLowerCase() === 'm') {
        event.preventDefault();
        sound.toggleMute();
      } else if (key.toLowerCase() === 'z') {
        event.preventDefault();
        toggleZen();
      } else if (key.toLowerCase() === 'r') {
        event.preventDefault();
        timer.reset();
      }
    }

    tabs.forEach((tab, index) => on(tab, 'click', () => selectTab(index + 1)));
    on(byId('open-sound'), 'click', () => selectTab(2, true));
    on(byId('open-tracker'), 'click', () => selectTab(3, true));
    if (zenToggle) on(zenToggle, 'click', () => toggleZen());
    on(doc, 'keydown', keydown);
    on(doc, 'visibilitychange', () => { if (!doc.hidden) tick(); });
    const interval = options.autoTick === false ? null : root.setInterval(tick, 250);
    selectTab(1);
    tick();
    const instance = {
      selectTab, tick, toggleZen, services,
      importBackupJson: (raw) => progress.importBackupJson(raw),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        mounted.delete(doc);
        if (interval !== null) root.clearInterval(interval);
        root.clearTimeout(toastTimeout);
        toastNode.hidden = true;
        doc.body.classList.toggle('zen-mode', false);
        if (zenToggle) zenToggle.setAttribute('aria-pressed', 'false');
        cleanup.forEach((dispose) => dispose());
        timer.destroy();
        progress.destroy();
        return sound.destroy();
      }
    };
    mounted.set(doc, instance);
    return instance;
  }

  const api = { mount };
  root.FocusSanctuary = root.FocusSanctuary || {};
  root.FocusSanctuary.app = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root.document) {
    const start = () => mount(root.document);
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }
})(globalThis);
