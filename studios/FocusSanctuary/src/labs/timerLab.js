(function (root) {
  'use strict';

  function mount(doc, services) {
    const { timer, canvasUtils } = root.FocusSanctuary;
    const { on, now, toast } = services;
    const byId = (id) => doc.getElementById(id);
    const state = timer.createTimerState();
    const pomodoro = byId('mode-pomodoro');
    const flowtime = byId('mode-flowtime');
    const presets = [...doc.querySelectorAll('[data-preset]')];
    const subjects = [...doc.querySelectorAll('[data-subject]')];
    const options = byId('pomodoro-options');
    const customOptions = byId('custom-options');
    const focusInput = byId('custom-focus');
    const breakInput = byId('custom-break');
    const clock = byId('timer-clock');
    const phase = byId('timer-phase');
    const status = byId('timer-status');
    const startLabel = byId('start-label');
    const playIcon = byId('play-icon');
    const finish = byId('timer-finish');
    const count = byId('interval-count');
    const activeTask = byId('active-task');
    let preset = '25';
    let custom = { focusDurationSec: 1500, breakDurationSec: 300 };
    let lastTick = null;
    let selectedSubject = state.subject;
    let recorded = 0;

    function draw({ ctx, width, height }) {
      if (!ctx || !width) return;
      const x = width / 2;
      const y = height / 2;
      const radius = Math.min(x, y) * 0.83;
      const isBreak = state.phase === 'break';
      const color = isBreak ? canvasUtils.palette.amber : canvasUtils.palette.sage;
      const startAngle = -Math.PI / 2;
      const fullCircle = Math.PI * 2;
      const duration = isBreak
        ? (state.mode === 'flowtime' ? state.earnedBreakSec : state.breakDurationSec)
        : state.focusDurationSec;
      const progress = !isBreak && state.mode === 'flowtime'
        ? (state.focusedSec % 3600) / 3600
        : canvasUtils.clamp(1 - state.remainingSec / duration, 0, 1);

      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = '#35493d';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 60; i += 1) {
        const angle = startAngle + i * fullCircle / 60;
        const inner = radius - (i % 5 === 0 ? 13 : 9);
        ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
        ctx.lineTo(x + Math.cos(angle) * (radius - 5), y + Math.sin(angle) * (radius - 5));
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, fullCircle);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#304438';
      ctx.stroke();
      if (progress > 0) {
        ctx.beginPath();
        ctx.arc(x, y, radius, startAngle, startAngle + progress * fullCircle);
        ctx.lineCap = 'round';
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }

    const view = canvasUtils.createCanvas(byId('timer-canvas'), draw);

    function selectButton(button, selected) {
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }

    function render() {
      const isFlow = state.mode === 'flowtime';
      const isBreak = state.phase === 'break';
      const running = state.status === 'running';
      const locked = !isBreak && state.sessionStartedAt !== null;
      selectButton(pomodoro, !isFlow);
      selectButton(flowtime, isFlow);
      options.hidden = isFlow;
      customOptions.hidden = isFlow || preset !== 'custom';
      presets.forEach((button) => selectButton(button, button.dataset.preset === preset));
      subjects.forEach((button) => {
        selectButton(button, button.dataset.subject === selectedSubject);
        button.disabled = locked;
      });
      activeTask.disabled = locked;
      const countingUp = isFlow && !isBreak;
      clock.textContent = timer.formatClock(countingUp ? state.focusedSec : state.remainingSec);
      clock.setAttribute('aria-label', countingUp ? '已专注时间' : '剩余时间');
      phase.textContent = isBreak ? '休息时间' : '专注时间';
      status.textContent = running ? (isBreak ? '休息中' : '专注中') : (state.status === 'paused' ? '已暂停' : '准备就绪');
      startLabel.textContent = running ? '暂停' : (state.status === 'paused' ? '继续' : '开始专注');
      playIcon.textContent = running ? 'Ⅱ' : '▶';
      finish.hidden = !countingUp || state.focusedSec <= 0;
      count.textContent = String(state.completedFocusIntervals);
      draw(view);
    }

    function publish(endedAt) {
      while (recorded < state.summaries.length) {
        const summary = state.summaries[recorded++];
        services.recordSession({ ...summary, endedAt: new Date(endedAt).toISOString() });
        if (summary.completed) {
          services.playChime();
          toast('本轮专注已记录');
        }
      }
    }

    function tick(at = now()) {
      if (lastTick === null || state.status !== 'running') return;
      const elapsed = Math.floor((at - lastTick) / 1000);
      if (elapsed <= 0) return;
      const focusEndsAt = lastTick + state.remainingSec * 1000;
      lastTick += elapsed * 1000;
      timer.tick(state, elapsed);
      if (state.status !== 'running') lastTick = null;
      publish(focusEndsAt);
      render();
    }

    function toggle() {
      const at = now();
      const wasRunning = state.status === 'running';
      tick(at);
      if (state.status === 'running') {
        timer.pause(state);
        lastTick = null;
      } else if (!wasRunning) {
        if (state.phase === 'focus' && !state.sessionStartedAt) {
          state.subject = selectedSubject;
          state.taskId = activeTask.value || null;
        }
        timer.start(state, at);
        lastTick = at;
      }
      render();
    }

    function reset() {
      const at = now();
      tick(at);
      timer.reset(state);
      lastTick = null;
      publish(at);
      render();
      toast('计时已重置');
    }

    function setMode(mode, settings) {
      const at = now();
      tick(at);
      timer.switchMode(state, mode, settings);
      lastTick = null;
      publish(at);
      render();
    }

    function presetSettings() {
      if (preset === 'custom') return custom;
      return { preset: preset === '50' ? '50/10' : '25/5' };
    }

    function updateTasks(tasks) {
      const previous = activeTask.value;
      const free = doc.createElement('option');
      free.value = '';
      free.textContent = '自由专注';
      const choices = tasks.filter((task) => !task.completed);
      activeTask.replaceChildren(free, ...choices.map((task) => {
        const option = doc.createElement('option');
        option.value = task.id;
        option.textContent = task.text;
        return option;
      }));
      activeTask.value = choices.some((task) => task.id === previous) ? previous : '';
    }

    function chooseTask() {
      const task = services.getTasks().find((item) => item.id === activeTask.value);
      if (task && subjects.some((button) => button.dataset.subject === task.subject)) {
        selectedSubject = task.subject;
        render();
      }
    }

    on(pomodoro, 'click', () => {
      if (state.mode !== 'pomodoro') setMode('pomodoro', presetSettings());
    });
    on(flowtime, 'click', () => {
      if (state.mode !== 'flowtime') setMode('flowtime');
    });
    presets.forEach((button) => on(button, 'click', () => {
      if (preset === button.dataset.preset) return;
      preset = button.dataset.preset;
      setMode('pomodoro', presetSettings());
    }));
    on(byId('apply-custom'), 'click', () => {
      const focus = Number(focusInput.value);
      const rest = Number(breakInput.value);
      if (!Number.isInteger(focus) || focus < 1 || focus > 240 ||
          !Number.isInteger(rest) || rest < 1 || rest > 60) {
        toast('请输入有效的整数分钟数');
        return;
      }
      custom = { focusDurationSec: focus * 60, breakDurationSec: rest * 60 };
      setMode('pomodoro', custom);
      toast('自定义时长已应用');
    });
    subjects.forEach((button) => on(button, 'click', () => {
      selectedSubject = button.dataset.subject;
      render();
    }));
    on(activeTask, 'change', chooseTask);
    on(byId('timer-start'), 'click', toggle);
    on(byId('timer-reset'), 'click', reset);
    on(finish, 'click', () => {
      const at = now();
      tick(at);
      timer.finishFocus(state);
      lastTick = state.status === 'running' ? at : null;
      publish(at);
      render();
    });
    updateTasks(services.getTasks());
    render();

    return {
      tick, toggle, reset, updateTasks,
      getSubject: () => selectedSubject,
      show: view.resize,
      destroy: view.destroy
    };
  }

  const api = { mount };
  root.FocusSanctuary = root.FocusSanctuary || {};
  root.FocusSanctuary.timerLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
