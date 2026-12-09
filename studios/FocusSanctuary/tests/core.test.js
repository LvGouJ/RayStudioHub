'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const project = path.resolve(__dirname, '..');
const soundscape = require('../src/audio/soundscape');
const timer = require('../src/core/timer');
const tracker = require('../src/core/tracker');

test('HTML loads the deferred local scripts in dependency order', () => {
  const html = fs.readFileSync(path.join(project, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(project, 'styles.css'), 'utf8');
  assert.doesNotMatch(html + css, /https?:\/\//i);
  const order = [
    ['src/ui/canvasUtils.js', 'canvasUtils'],
    ['src/audio/soundscape.js', 'soundscape'],
    ['src/core/timer.js', 'timer'],
    ['src/core/tracker.js', 'tracker'],
    ['src/labs/soundLab.js', 'soundLab'],
    ['src/labs/trackerLab.js', 'trackerLab'],
    ['src/labs/timerLab.js', 'timerLab'],
    ['src/app.js', 'app']
  ];
  const tags = [...html.matchAll(/<script\b([^>]*)>/gi)].map((match) => match[1]);
  assert.deepEqual(tags.map((tag) => tag.match(/\bsrc="([^"]+)"/)?.[1]), order.map(([file]) => file));
  assert.ok(tags.every((tag) => /\bdefer\b/.test(tag)));
  const browser = vm.createContext({});
  for (const [file, key] of order) {
    vm.runInContext(fs.readFileSync(path.join(project, file), 'utf8'), browser, { filename: file });
    assert.equal(typeof browser.FocusSanctuary[key], 'object', key);
  }
  assert.equal(browser.FocusSanctuary.soundscape.createMixer().isSupported, false);
});

test('procedural noises are repeatable, bounded, non-silent, and distinct', () => {
  const length = 4096;
  const pink = soundscape.generatePinkNoise(length);
  const brown = soundscape.generateBrownNoise(length);
  const rain = soundscape.generateRainBuffer(length, 44100);
  const random = () => soundscape.seededRng(2026);
  for (const buffer of [pink, brown, rain]) {
    assert.ok(buffer instanceof Float32Array);
    assert.equal(buffer.length, length);
    assert.ok(buffer.every((sample) => Number.isFinite(sample) && Math.abs(sample) <= 1));
    assert.ok(buffer.some((sample) => sample > 0));
    assert.ok(buffer.some((sample) => sample < 0));
  }
  assert.deepEqual(pink, soundscape.generatePinkNoise(length));
  assert.deepEqual(brown, soundscape.generateBrownNoise(length));
  assert.deepEqual(rain, soundscape.generateRainBuffer(length, 44100));
  assert.deepEqual(soundscape.generateRainBuffer(length, 0), rain);
  assert.deepEqual(soundscape.generatePinkNoise(length, random()), soundscape.generatePinkNoise(length, random()));
  assert.notDeepEqual(pink, brown);
  assert.notDeepEqual(pink, rain);
  assert.notDeepEqual(brown, rain);
});

test('the mixer keeps its controls usable without AudioContext', async () => {
  const browser = vm.createContext({});
  const file = path.join(project, 'src/audio/soundscape.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), browser);
  const mixer = browser.FocusSanctuary.soundscape.createMixer();
  assert.equal(mixer.isSupported, false);
  assert.equal(await mixer.start(), false);
  assert.equal(mixer.getFrequencyData(), null);
  assert.equal(await mixer.playChime(), false);
  assert.equal(mixer.setChannelGain('missing', 1), false);
  assert.equal(mixer.setChannelGain('rain', 2), true);
  assert.equal(mixer.setBinauralMode(10), 'alpha');
  assert.equal(mixer.setMuted(true), true);
  assert.equal(mixer.getSnapshot().gains.rain, 1);
  assert.equal(mixer.getSnapshot().muted, true);
  assert.equal(mixer.getSnapshot().playing, false);
  assert.equal(mixer.getSnapshot().contextState, 'uninitialized');
  assert.equal(mixer.stop(), true);
  await mixer.destroy();
});

test('Pomodoro pauses, completes once, applies elapsed time to the break, and returns idle', () => {
  const state = timer.createTimerState({ focusDurationSec: 10, breakDurationSec: 5, taskId: 'exercise' });
  const start = Date.parse('2026-12-08T06:00:00Z');
  assert.equal(timer.createTimerState({ preset: '50/10' }).remainingSec, 3000);
  timer.tick(state, 5);
  assert.equal(state.remainingSec, 10);
  timer.start(state, start);
  timer.tick(state, 4);
  timer.pause(state);
  timer.tick(state, 100);
  assert.equal(state.remainingSec, 6);
  timer.start(state, start + 104000);
  timer.tick(state, 8);
  assert.equal(state.phase, 'break');
  assert.equal(state.remainingSec, 3);
  assert.equal(state.completedFocusIntervals, 1);
  assert.deepEqual(state.summaries, [{
    subject: '考研数学', taskId: 'exercise', durationSec: 10, minutes: 10 / 60, mode: 'pomodoro',
    completed: true, startedAt: new Date(start).toISOString(), endedAt: new Date(start + 10000).toISOString()
  }]);
  timer.finishFocus(state);
  timer.tick(state, 100);
  assert.equal(state.phase, 'focus');
  assert.equal(state.status, 'idle');
  assert.equal(state.remainingSec, 10);
  assert.equal(state.summaries.length, 1);
});

test('Flowtime counts up, earns a fifth as rest, and preserves partial work on reset or mode change', () => {
  const state = timer.createTimerState({ mode: 'flowtime' });
  const start = Date.parse('2026-12-08T06:00:00Z');
  timer.start(state, start);
  timer.tick(state, 61);
  assert.equal(state.focusedSec, 61);
  assert.equal(state.earnedBreakSec, 12);
  timer.finishFocus(state);
  assert.equal(state.remainingSec, 12);
  assert.equal(state.summaries[0].mode, 'flowtime');
  timer.tick(state, 12);
  timer.start(state, start + 73000);
  timer.tick(state, 9);
  timer.reset(state);
  timer.reset(state);
  assert.equal(state.completedFocusIntervals, 1);
  assert.equal(state.summaries.length, 2);
  assert.equal(state.summaries[1].completed, false);
  timer.start(state, start + 82000);
  timer.tick(state, 2);
  timer.switchMode(state, 'pomodoro', { preset: '50/10' });
  assert.equal(state.summaries[2].mode, 'flowtime');
  assert.equal(state.mode, 'pomodoro');
  assert.equal(state.remainingSec, 3000);
  assert.equal(state.breakDurationSec, 600);
  assert.equal(timer.formatClock(3661), '01:01:01');
});

test('tracker groups 90 calendar days and keeps a streak through yesterday', () => {
  const today = '2026-12-08';
  const sessions = [
    { date: tracker.shiftDate(today, -90), minutes: 500 },
    { date: tracker.shiftDate(today, -89), minutes: 25 },
    { date: tracker.shiftDate(today, -4), minutes: 25 },
    { date: tracker.shiftDate(today, -3), minutes: 25 },
    { date: tracker.shiftDate(today, -3), minutes: 35 },
    { date: tracker.shiftDate(today, -2), minutes: 120 },
    { date: tracker.shiftDate(today, -1), minutes: 30 },
    { date: tracker.shiftDate(today, 1), minutes: 99 }
  ];
  const days = tracker.buildHeatmap90Days(sessions, today);
  assert.equal(days.length, 90);
  assert.deepEqual(days[0], { date: tracker.shiftDate(today, -89), minutes: 25, level: 1 });
  assert.deepEqual(days.slice(-5).map((day) => day.level), [1, 3, 4, 2, 0]);
  assert.deepEqual(days.at(-1), { date: today, minutes: 0, level: 0 });
  assert.equal(tracker.computeStats(sessions, today).streakDays, 4);
  const focus = { id: 'new', date: today, durationSec: 90, subject: '算法训练' };
  assert.ok(tracker.addSession(sessions, focus));
  assert.equal(tracker.addSession(sessions, focus), null);
  const stats = tracker.computeStats(sessions, today);
  assert.equal(stats.streakDays, 5);
  assert.equal(stats.todayMinutes, 1.5);
  assert.equal(stats.bySubject['算法训练'], 1.5);
  assert.equal(tracker.computeStats(sessions, tracker.shiftDate(today, 3)).streakDays, 0);
});

test('Obsidian notes include local dates, escaped tasks, and today’s sessions only', () => {
  const today = '2026-12-08';
  const task = tracker.createTask('  复习 [积分]  ');
  tracker.toggleTask([task], task.id);
  const sessions = [
    { date: today, minutes: 25, subject: '数学|练习', mode: 'pomodoro', completed: true },
    { date: today, minutes: 4.125, subject: '写作', mode: 'flowtime', completed: false },
    { date: '2026-12-07', minutes: 10, subject: '昨天的口语' }
  ];
  const note = tracker.exportObsidianDailyNote([task], sessions, today);
  assert.ok(note.startsWith('---\ndate: 2026-12-08\ntags: [study, focus, daily-log]\n---'));
  assert.ok(note.includes('- [x] 复习 \\[积分\\]'));
  assert.ok(note.includes('| 数学\\|练习 | 25 | 番茄钟 | 完成 |'));
  assert.ok(note.includes('| 写作 | 4.1 | 心流计时 | 途中记录 |'));
  assert.ok(note.includes('累计 29.1 分钟 · 连续积累 2 天'));
  assert.doesNotMatch(note, /昨天的口语/);
});

test('v2.0: 7-day stacked breakdown, daily goal normalization, and JSON backup roundtrip', () => {
  const today = '2026-12-08';
  const sessions = [
    { date: tracker.shiftDate(today, -7), minutes: 99, subject: '考研数学' },
    { date: tracker.shiftDate(today, -6), minutes: 30, subject: '考研数学' },
    { date: today, minutes: 25, subject: '考研数学' },
    { date: today, minutes: 15, subject: '英语口语' },
    { date: tracker.shiftDate(today, 1), minutes: 50, subject: '算法训练' }
  ];
  const weekly = tracker.buildLast7DaysBySubject(sessions, today);
  assert.equal(weekly.length, 7);
  assert.equal(weekly[0].date, tracker.shiftDate(today, -6));
  assert.equal(weekly[0].total, 30);
  assert.equal(weekly.at(-1).date, today);
  assert.equal(weekly.at(-1).total, 40);
  assert.equal(weekly.at(-1).bySubject['考研数学'], 25);
  assert.equal(weekly.at(-1).bySubject['英语口语'], 15);

  const task = tracker.createTask('完成备份验证', '科研写作');
  const raw = tracker.serializeBackup({ dailyGoalMinutes: 150, tasks: [task], sessions });
  const parsed = tracker.parseBackup(raw);
  assert.ok(parsed);
  assert.equal(parsed.dailyGoalMinutes, 150);
  assert.equal(parsed.tasks.length, 1);
  assert.equal(parsed.tasks[0].text, '完成备份验证');
  assert.equal(parsed.sessions.length, 5);
  assert.equal(tracker.parseBackup('not json'), null);
  assert.equal(tracker.parseBackup(JSON.stringify({ app: 'OtherApp', tasks: [], sessions: [] })), null);

  const storeMap = new Map();
  const store = { getItem: (k) => storeMap.get(k), setItem: (k, v) => storeMap.set(k, v) };
  tracker.saveState({ dailyGoalMinutes: 180, tasks: [task], sessions }, store);
  assert.equal(tracker.loadState(store, today).dailyGoalMinutes, 180);
});
