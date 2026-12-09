(function (root) {
  'use strict';
  const STORAGE_KEY = 'focus-sanctuary-v1';
  const SUBJECTS = ['考研数学', '英语口语', '科研写作', '算法训练'];
  const DEFAULT_DAILY_GOAL = 120;
  function normalizeGoal(value) {
    if (value === undefined || value === null || value === '') return DEFAULT_DAILY_GOAL;
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(720, Math.max(15, Math.round(n))) : DEFAULT_DAILY_GOAL;
  }
  function localDate(value) {
    const d = value ? new Date(value) : new Date();
    if (!Number.isFinite(d.getTime())) return '';
    return String(d.getFullYear()) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function validDate(value) { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && localDate(value + 'T12:00:00') === value; }
  function shiftDate(iso, days) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + days); return localDate(d); }
  function todayOr(value) { return validDate(value) ? value : localDate(); }
  function uid() { return root.crypto && typeof root.crypto.randomUUID === 'function' ? root.crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
  function createTask(text, subject) { return { id: uid(), text: String(text || '').trim().slice(0, 120), completed: false, subject: subject || SUBJECTS[0], createdAt: new Date().toISOString() }; }
  function toggleTask(tasks, id) { const t = tasks.find(function (x) { return x.id === id; }); if (t) t.completed = !t.completed; return t || null; }
  function minutesOf(session) { const n = Number(session.minutes === undefined ? Number(session.durationSec) / 60 : session.minutes); return Number.isFinite(n) && n > 0 ? n : 0; }
  function dateOf(session) { return validDate(session.date) ? session.date : localDate(session.endedAt || session.startedAt); }
  function addSession(sessions, summary) {
    if (!summary || !minutesOf(summary)) return null;
    const record = Object.assign({}, summary, { id: summary.id || uid(), date: dateOf(summary), minutes: minutesOf(summary), subject: String(summary.subject || '自由专注') });
    if (sessions.some(function (s) { return s.id === record.id; })) return null;
    sessions.push(record); return record;
  }
  function demoState(todayIso) {
    const today = todayOr(todayIso);
    const tasks = [createTask('完成高数第三章 · 积分练习', SUBJECTS[0]), createTask('跟读 15 分钟，积累口语表达', SUBJECTS[1]), createTask('整理本周的文献阅读笔记', SUBJECTS[2])];
    tasks[1].completed = true;
    tasks.forEach(function (t) { t.demo = true; });
    const sessions = [];
    for (let i = 89; i >= 0; i -= 1) {
      if (i > 4 && (i % 7 === 1 || i % 11 === 2 || i % 9 === 3)) continue;
      const count = i === 0 ? 2 : 1 + (i % 3 === 0 ? 1 : 0);
      for (let j = 0; j < count; j += 1) sessions.push({ id: 'demo-' + i + '-' + j, date: shiftDate(today, -i), minutes: i === 0 ? 25 : [25, 35, 50, 20][(i + j) % 4], subject: SUBJECTS[(i + j) % 4], mode: 'pomodoro', completed: true, demo: true });
    }
    return { version: 1, dailyGoalMinutes: DEFAULT_DAILY_GOAL, tasks: tasks, sessions: sessions };
  }
  function getStorage(storage) { try { return storage === undefined ? root.localStorage : storage; } catch (_) { return null; } }
  function normalize(data) {
    if (!data || !Array.isArray(data.tasks) || !Array.isArray(data.sessions)) return null;
    return { version: 1, dailyGoalMinutes: normalizeGoal(data.dailyGoalMinutes), tasks: data.tasks.filter(function (t) { return t && typeof t.id === 'string' && typeof t.text === 'string'; }).map(function (t) { return Object.assign({}, t, { text: t.text.slice(0, 120), completed: !!t.completed }); }),
      sessions: data.sessions.filter(function (s) { return s && minutesOf(s) > 0 && validDate(dateOf(s)); }).map(function (s) { return Object.assign({}, s, { date: dateOf(s), minutes: minutesOf(s) }); }) };
  }
  function loadState(storage, todayIso) {
    try { const store = getStorage(storage); const raw = store && store.getItem(STORAGE_KEY); if (raw) { const data = normalize(JSON.parse(raw)); if (data) return data; } } catch (_) { /* An inaccessible or damaged store uses the starter state. */ }
    return demoState(todayIso);
  }
  function saveState(state, storage) { try { const store = getStorage(storage); if (!store) return false; store.setItem(STORAGE_KEY, JSON.stringify({ version: 1, dailyGoalMinutes: normalizeGoal(state.dailyGoalMinutes), tasks: state.tasks, sessions: state.sessions })); return true; } catch (_) { return false; } }
  function dailyMap(sessions) { const map = new Map(); (sessions || []).forEach(function (s) { const date = dateOf(s); if (validDate(date)) map.set(date, (map.get(date) || 0) + minutesOf(s)); }); return map; }
  function buildHeatmap90Days(sessions, todayIso) {
    const today = todayOr(todayIso), map = dailyMap(sessions);
    return Array.from({ length: 90 }, function (_, i) { const date = shiftDate(today, i - 89); const minutes = map.get(date) || 0; return { date: date, minutes: minutes, level: !minutes ? 0 : minutes < 30 ? 1 : minutes < 60 ? 2 : minutes < 120 ? 3 : 4 }; });
  }
  function buildLast7DaysBySubject(sessions, todayIso) {
    const today = todayOr(todayIso);
    const days = Array.from({ length: 7 }, function (_, i) { return { date: shiftDate(today, i - 6), total: 0, bySubject: {} }; });
    const byDate = new Map(days.map(function (d) { return [d.date, d]; }));
    (sessions || []).forEach(function (s) {
      const minutes = minutesOf(s), date = dateOf(s), bucket = byDate.get(date);
      if (!minutes || !bucket) return;
      const subject = String(s.subject || '自由专注');
      bucket.total += minutes;
      Object.defineProperty(bucket.bySubject, subject, { value: (Object.prototype.hasOwnProperty.call(bucket.bySubject, subject) ? bucket.bySubject[subject] : 0) + minutes, enumerable: true, configurable: true, writable: true });
    });
    return days;
  }
  function serializeBackup(state) {
    return JSON.stringify({
      app: 'FocusSanctuary',
      version: 2,
      exportedAt: new Date().toISOString(),
      dailyGoalMinutes: normalizeGoal(state && state.dailyGoalMinutes),
      tasks: Array.isArray(state && state.tasks) ? state.tasks : [],
      sessions: Array.isArray(state && state.sessions) ? state.sessions : []
    }, null, 2);
  }
  function parseBackup(raw) {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!parsed || typeof parsed !== 'object') return null;
      if (parsed.app && parsed.app !== 'FocusSanctuary') return null;
      return normalize(parsed);
    } catch (_) {
      return null;
    }
  }
  function computeStats(sessions, todayIso) {
    const today = todayOr(todayIso), map = dailyMap(sessions);
    const result = { totalMinutes: 0, todayMinutes: map.get(today) || 0, streakDays: 0, sessionCount: 0, bySubject: {} };
    (sessions || []).forEach(function (s) { const minutes = minutesOf(s); if (!minutes || dateOf(s) > today) return; result.totalMinutes += minutes; result.sessionCount += 1; const subject = String(s.subject || '自由专注'); Object.defineProperty(result.bySubject, subject, { value: (Object.prototype.hasOwnProperty.call(result.bySubject, subject) ? result.bySubject[subject] : 0) + minutes, enumerable: true, configurable: true, writable: true }); });
    let day = (map.get(today) || 0) > 0 ? today : shiftDate(today, -1);
    while ((map.get(day) || 0) > 0) { result.streakDays += 1; day = shiftDate(day, -1); }
    return result;
  }
  function markdownText(value) { return String(value || '').replace(/[\r\n]+/g, ' ').replace(/([\\`*_[\]<>|#])/g, '\\$1'); }
  function exportObsidianDailyNote(tasks, sessions, todayIso) {
    const today = todayOr(todayIso), stats = computeStats(sessions, today), lines = ['---', 'date: ' + today, 'tags: [study, focus, daily-log]', '---', '', '# ' + today + ' · 专注日志', '', '> [!summary] 今日专注', '> 累计 ' + Math.round(stats.todayMinutes * 10) / 10 + ' 分钟 · 连续积累 ' + stats.streakDays + ' 天', '', '## 今日任务'];
    (tasks || []).forEach(function (t) { lines.push('- [' + (t.completed ? 'x' : ' ') + '] ' + markdownText(t.text)); });
    if (!(tasks || []).length) lines.push('- [ ] 写下明天想完成的一件事');
    lines.push('', '## 专注记录', '', '| 科目 | 时长（分钟） | 模式 | 状态 |', '| --- | ---: | --- | --- |');
    (sessions || []).filter(function (s) { return dateOf(s) === today; }).forEach(function (s) { lines.push('| ' + markdownText(s.subject) + ' | ' + Math.round(minutesOf(s) * 10) / 10 + ' | ' + (s.mode === 'flowtime' ? '心流计时' : '番茄钟') + ' | ' + (s.completed ? '完成' : '途中记录') + (s.demo ? '（示例）' : '') + ' |'); });
    lines.push('', '## 一点回顾', '', '今天有哪些值得记住的小小进步？', '');
    return lines.join('\n');
  }
  const api = { STORAGE_KEY: STORAGE_KEY, SUBJECTS: SUBJECTS, DEFAULT_DAILY_GOAL: DEFAULT_DAILY_GOAL, normalizeGoal: normalizeGoal, localDate: localDate, shiftDate: shiftDate, createTask: createTask, toggleTask: toggleTask, addSession: addSession, loadState: loadState, saveState: saveState, buildHeatmap90Days: buildHeatmap90Days, buildLast7DaysBySubject: buildLast7DaysBySubject, serializeBackup: serializeBackup, parseBackup: parseBackup, computeStats: computeStats, exportObsidianDailyNote: exportObsidianDailyNote };
  root.FocusSanctuary = root.FocusSanctuary || {};
  root.FocusSanctuary.tracker = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})(globalThis);
