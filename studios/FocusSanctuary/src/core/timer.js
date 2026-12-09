(function (root) {
  'use strict';
  function duration(value, fallback) { const n = Number(value); return Number.isFinite(n) && n > 0 ? Math.min(86400, n) : fallback; }
  function createTimerState(options) {
    const o = options || {};
    const focus = duration(o.focusDurationSec, o.preset === '50/10' ? 3000 : 1500);
    return { mode: o.mode === 'flowtime' ? 'flowtime' : 'pomodoro', phase: 'focus', status: 'idle', focusDurationSec: focus,
      breakDurationSec: duration(o.breakDurationSec, o.preset === '50/10' ? 600 : 300), remainingSec: focus, focusedSec: 0,
      earnedBreakSec: 0, completedFocusIntervals: 0, summaries: [], subject: o.subject || '考研数学', taskId: o.taskId || null,
      sessionStartedAt: null, sessionEndedAt: null, focusRecorded: false };
  }
  function start(state, now) {
    if (state.status === 'running') return state;
    if (state.phase === 'focus' && !state.sessionStartedAt) state.sessionStartedAt = new Date(now === undefined ? Date.now() : now).toISOString();
    state.status = 'running';
    return state;
  }
  function pause(state) { if (state.status === 'running') state.status = 'paused'; return state; }
  function recordFocus(state, completed) {
    if (state.focusRecorded || state.focusedSec <= 0) return;
    const began = Date.parse(state.sessionStartedAt) || Date.now();
    state.sessionEndedAt = new Date(began + state.focusedSec * 1000).toISOString();
    state.summaries.push({ subject: state.subject, taskId: state.taskId, durationSec: state.focusedSec, minutes: state.focusedSec / 60,
      mode: state.mode, completed: completed, startedAt: state.sessionStartedAt, endedAt: state.sessionEndedAt });
    state.focusRecorded = true;
    if (completed) state.completedFocusIntervals += 1;
  }
  function beginNewFocus(state) {
    state.phase = 'focus'; state.status = 'idle'; state.remainingSec = state.focusDurationSec;
    state.focusedSec = 0; state.earnedBreakSec = 0; state.sessionStartedAt = null; state.sessionEndedAt = null; state.focusRecorded = false;
  }
  function reset(state) { if (state.phase === 'focus') recordFocus(state, false); beginNewFocus(state); return state; }
  function switchMode(state, mode, options) {
    reset(state);
    const o = options || {};
    state.mode = mode === 'flowtime' ? 'flowtime' : 'pomodoro';
    if (o.preset === '25/5') { state.focusDurationSec = 1500; state.breakDurationSec = 300; }
    if (o.preset === '50/10') { state.focusDurationSec = 3000; state.breakDurationSec = 600; }
    if (o.focusDurationSec !== undefined) state.focusDurationSec = duration(o.focusDurationSec, 1500);
    if (o.breakDurationSec !== undefined) state.breakDurationSec = duration(o.breakDurationSec, 300);
    state.remainingSec = state.focusDurationSec;
    return state;
  }
  function finishFocus(state) {
    if (state.phase !== 'focus' || state.focusedSec <= 0) return state;
    recordFocus(state, true);
    state.earnedBreakSec = Math.round(state.focusedSec / 5);
    state.phase = 'break';
    state.remainingSec = state.mode === 'flowtime' ? state.earnedBreakSec : state.breakDurationSec;
    state.status = state.remainingSec > 0 ? 'running' : 'idle';
    if (!state.remainingSec) beginNewFocus(state);
    return state;
  }
  function tick(state, elapsedSec) {
    let elapsed = Number(elapsedSec);
    if (state.status !== 'running' || !Number.isFinite(elapsed) || elapsed <= 0) return state;
    if (state.phase === 'focus' && state.mode === 'flowtime') {
      state.focusedSec += elapsed; state.earnedBreakSec = Math.round(state.focusedSec / 5); return state;
    }
    if (state.phase === 'focus') {
      const used = Math.min(state.remainingSec, elapsed);
      state.focusedSec += used; state.remainingSec = Math.max(0, state.remainingSec - used); elapsed -= used;
      if (state.remainingSec === 0) finishFocus(state);
    }
    if (state.phase === 'break' && elapsed > 0) {
      state.remainingSec = Math.max(0, state.remainingSec - elapsed);
      if (state.remainingSec === 0) beginNewFocus(state);
    }
    return state;
  }
  function formatClock(sec) {
    const n = Math.max(0, Math.ceil(Number(sec) || 0));
    const hours = Math.floor(n / 3600), minutes = Math.floor(n / 60) % 60, seconds = n % 60;
    return (hours ? String(hours).padStart(2, '0') + ':' : '') + String(hours ? minutes : Math.floor(n / 60)).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  }
  const api = { createTimerState: createTimerState, switchMode: switchMode, start: start, pause: pause, reset: reset, tick: tick, finishFocus: finishFocus, formatClock: formatClock };
  root.FocusSanctuary = root.FocusSanctuary || {};
  root.FocusSanctuary.timer = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})(globalThis);
