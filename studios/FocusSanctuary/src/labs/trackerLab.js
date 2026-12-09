(function (root) {
  'use strict';

  function mount(doc, services) {
    const { tracker, canvasUtils } = root.FocusSanctuary;
    const { on, now, storage, toast } = services;
    const byId = (id) => doc.getElementById(id);
    const taskList = byId('task-list');
    const taskInput = byId('task-input');
    const preview = byId('markdown-preview');
    const caption = byId('heatmap-caption');
    const defaultCaption = caption.textContent;
    const colors = ['#273a2f', '#335c43', '#478561', '#60a87e', '#88d1a6'];
    const subjectColors = ['sage', 'blue', 'amber', 'coral'].map((key) => canvasUtils.palette[key]);
    let today = tracker.localDate(new Date(now()));
    const state = tracker.loadState(storage, today);
    state.dailyGoalMinutes = tracker.normalizeGoal(state.dailyGoalMinutes);
    let heatmap = tracker.buildHeatmap90Days(state.sessions, today);
    let cells = [];

    function element(tag, text, className) {
      const node = doc.createElement(tag);
      if (text !== undefined) node.textContent = text;
      if (className) node.className = className;
      return node;
    }

    function labeledValue(id, value, unit) {
      byId(id).replaceChildren(canvasUtils.format(value), element('small', unit));
    }

    function draw({ ctx, width, height }) {
      if (!ctx || !width) return;
      const firstDay = (new Date(heatmap[0].date + 'T12:00:00').getDay() + 6) % 7;
      const columns = Math.ceil((heatmap.length + firstDay) / 7);
      const step = Math.min((width - 48) / columns, (height - 39) / 7);
      const size = step - 4;
      const left = Math.max(24, (width - columns * step) / 2);
      const top = 33;
      ctx.clearRect(0, 0, width, height);
      ctx.font = '11px sans-serif';
      ctx.fillStyle = canvasUtils.palette.muted;
      ['一', '三', '五', '日'].forEach((day, i) => ctx.fillText(day, left - 18, top + i * step * 2 + size * 0.75));
      let labeledMonth = '';
      let labelX = -Infinity;
      cells = heatmap.map((day, index) => {
        const slot = index + firstDay;
        const x = left + Math.floor(slot / 7) * step;
        const y = top + (slot % 7) * step;
        const month = day.date.slice(0, 7);
        if (month !== labeledMonth && x - labelX >= 29) {
          ctx.fillStyle = canvasUtils.palette.muted;
          ctx.fillText(Number(month.slice(-2)) + '月', x, top - 11);
          labeledMonth = month;
          labelX = x;
        }
        ctx.fillStyle = colors[day.level];
        ctx.fillRect(x, y, size, size);
        return { x, y, size, day };
      });
    }

    const view = canvasUtils.createCanvas(byId('heatmap-canvas'), draw);

    function drawWeekly({ ctx, width, height }) {
      if (!ctx || !width || !height) return;
      const days = tracker.buildLast7DaysBySubject(state.sessions, today);
      const maxTotal = Math.max(30, ...days.map((d) => d.total));
      const padLeft = 36;
      const padRight = 18;
      const padTop = 22;
      const padBottom = 26;
      const chartW = Math.max(40, width - padLeft - padRight);
      const chartH = Math.max(40, height - padTop - padBottom);
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = '#2e3e37';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, padTop);
      ctx.lineTo(width - padRight, padTop);
      ctx.moveTo(padLeft, padTop + chartH);
      ctx.lineTo(width - padRight, padTop + chartH);
      ctx.stroke();
      ctx.font = '11px sans-serif';
      ctx.fillStyle = canvasUtils.palette.muted;
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(maxTotal)), padLeft - 6, padTop + 4);
      ctx.fillText('0', padLeft - 6, padTop + chartH);

      const stats = tracker.computeStats(state.sessions, today);
      const subjects = [...new Set([...tracker.SUBJECTS, ...Object.keys(stats.bySubject)])];
      const slotW = chartW / days.length;
      const barW = Math.max(12, Math.min(44, slotW * 0.56));
      ctx.textAlign = 'center';
      days.forEach((day, index) => {
        const cx = padLeft + index * slotW + slotW / 2;
        let yCursor = padTop + chartH;
        subjects.forEach((subject, subIndex) => {
          const mins = Object.hasOwn(day.bySubject, subject) ? day.bySubject[subject] : 0;
          if (mins > 0) {
            const barH = (mins / maxTotal) * chartH;
            yCursor -= barH;
            ctx.fillStyle = subjectColors[subIndex % subjectColors.length];
            ctx.fillRect(cx - barW / 2, yCursor, barW, barH);
          }
        });
        ctx.fillStyle = canvasUtils.palette.muted;
        ctx.fillText(day.date.slice(5), cx, height - 8);
        if (day.total > 0) ctx.fillText(String(Math.round(day.total)), cx, Math.max(12, yCursor - 6));
      });
    }

    const weeklyNode = byId('weekly-canvas');
    const weeklyView = weeklyNode ? canvasUtils.createCanvas(weeklyNode, drawWeekly) : null;

    function renderTasks() {
      const completed = state.tasks.filter((task) => task.completed).length;
      labeledValue('home-tasks', completed, '/ ' + state.tasks.length);
      byId('task-count').textContent = completed + ' / ' + state.tasks.length;
      taskList.replaceChildren(...state.tasks.map((task, index) => {
        const row = element('li', undefined, task.completed ? 'task-row done' : 'task-row');
        const checkbox = element('input');
        checkbox.type = 'checkbox';
        checkbox.checked = task.completed;
        checkbox.id = 'task-check-' + index;
        checkbox.dataset.taskId = task.id;
        const label = element('label', task.text);
        label.htmlFor = checkbox.id;
        const remove = element('button', '×', 'delete-task');
        remove.type = 'button';
        remove.dataset.taskId = task.id;
        remove.setAttribute('aria-label', '删除任务：' + task.text);
        row.append(checkbox, label, remove);
        return row;
      }));
    }

    function renderStats() {
      const stats = tracker.computeStats(state.sessions, today);
      labeledValue('home-minutes', stats.todayMinutes, '分钟');
      labeledValue('home-streak', stats.streakDays, '天');
      labeledValue('stat-total', stats.totalMinutes, '分钟');
      labeledValue('stat-today', stats.todayMinutes, '分钟');
      labeledValue('stat-streak', stats.streakDays, '天');
      labeledValue('stat-count', stats.sessionCount, '次');

      const subjects = new Set([...tracker.SUBJECTS, ...Object.keys(stats.bySubject)]);
      byId('subject-breakdown').replaceChildren(...[...subjects].map((subject, index) => {
        const minutes = Object.hasOwn(stats.bySubject, subject) ? stats.bySubject[subject] : 0;
        const row = element('div', undefined, 'subject-row');
        const label = element('div');
        label.append(element('span', subject), element('span', canvasUtils.format(minutes) + ' 分钟'));
        const bar = element('div', undefined, 'subject-bar');
        const fill = element('i');
        fill.style.width = (stats.totalMinutes ? minutes / stats.totalMinutes * 100 : 0) + '%';
        fill.style.backgroundColor = subjectColors[index % subjectColors.length];
        bar.append(fill);
        row.append(label, bar);
        return row;
      }));

      const recent = state.sessions.filter((session) => session.date <= today)
        .reverse().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
      byId('recent-sessions').replaceChildren(...recent.map((session) => {
        const row = element('div', undefined, 'recent-row');
        const label = session.date.slice(5) + ' · ' + session.subject + (session.demo ? '（示例）' : '');
        row.append(element('span', label), element('span', canvasUtils.format(session.minutes) + ' 分钟'));
        return row;
      }));
      if (!recent.length) byId('recent-sessions').append(element('p', '还没有专注记录', 'muted small-text'));

      heatmap = tracker.buildHeatmap90Days(state.sessions, today);
      const mini = byId('mini-heatmap');
      mini.replaceChildren(...heatmap.slice(-30).map((day) => {
        const tile = element('i');
        tile.dataset.level = String(day.level);
        return tile;
      }));
      const goal = tracker.normalizeGoal(state.dailyGoalMinutes);
      state.dailyGoalMinutes = goal;
      const pct = Math.min(100, Math.round((stats.todayMinutes / goal) * 100));
      const goalText = byId('goal-progress-text');
      const goalFill = byId('goal-progress-fill');
      const goalInput = byId('goal-input');
      if (goalText) goalText.textContent = '今日目标 ' + canvasUtils.format(stats.todayMinutes) + ' / ' + goal + ' 分钟 (' + pct + '%)';
      if (goalFill) goalFill.style.width = pct + '%';
      if (goalInput) goalInput.value = String(goal);
      const weeklyLegend = byId('weekly-legend');
      if (weeklyLegend) {
        const allSubjects = [...new Set([...tracker.SUBJECTS, ...Object.keys(stats.bySubject)])];
        weeklyLegend.replaceChildren(...allSubjects.map((subject, idx) => {
          const item = element('span', undefined, 'weekly-legend-item');
          const swatch = element('i');
          swatch.style.backgroundColor = subjectColors[idx % subjectColors.length];
          item.append(swatch, subject);
          return item;
        }));
      }
      draw(view);
      if (weeklyView) drawWeekly(weeklyView);
    }

    function renderExport() {
      preview.textContent = tracker.exportObsidianDailyNote(state.tasks, state.sessions, today);
      const hasDemo = state.tasks.some((task) => task.demo) || state.sessions.some((session) => session.demo);
      byId('demo-notice').hidden = !hasDemo;
      byId('clear-demo').hidden = !hasDemo;
    }

    function save() {
      const saved = tracker.saveState(state, storage);
      byId('storage-status').textContent = saved ? '本地保存 · 离线可用' : '仅此页面 · 无法保存';
    }

    function updateTasks() {
      save();
      renderTasks();
      renderExport();
      services.tasksChanged(state.tasks);
    }

    function recordSession(summary) {
      const session = tracker.addSession(state.sessions, summary);
      if (!session) return null;
      save();
      renderStats();
      renderExport();
      return session;
    }

    function refreshDate(date) {
      if (date === today) return;
      today = date;
      renderStats();
      renderExport();
      caption.textContent = defaultCaption;
    }

    async function copyMarkdown() {
      const markdown = preview.textContent;
      try {
        await root.navigator.clipboard.writeText(markdown);
        toast('已复制 Markdown');
        return;
      } catch (_) {
        const field = element('textarea');
        field.value = markdown;
        field.style.position = 'fixed';
        field.style.opacity = '0';
        const previous = doc.activeElement;
        doc.body.append(field);
        field.select();
        let copied = false;
        try { copied = doc.execCommand('copy'); } catch (_) { /* Clipboard is unavailable. */ }
        field.remove();
        if (copied) {
          previous?.focus();
          toast('已复制 Markdown');
        } else {
          preview.focus();
          const selection = doc.getSelection?.();
          if (selection) {
            const range = doc.createRange();
            range.selectNodeContents(preview);
            selection.removeAllRanges();
            selection.addRange(range);
          }
          toast('请手动复制预览，或下载 Markdown 文件');
        }
      }
    }

    function downloadMarkdown() {
      const blob = new root.Blob([preview.textContent], { type: 'text/markdown;charset=utf-8' });
      const url = root.URL.createObjectURL(blob);
      const link = element('a');
      link.href = url;
      link.download = today + '.md';
      doc.body.append(link);
      link.click();
      link.remove();
      root.setTimeout(() => root.URL.revokeObjectURL(url), 1000);
      toast('已发起 Markdown 下载');
    }

    function downloadJsonBackup() {
      const payload = tracker.serializeBackup(state);
      const blob = new root.Blob([payload], { type: 'application/json;charset=utf-8' });
      const url = root.URL.createObjectURL(blob);
      const link = element('a');
      link.href = url;
      link.download = 'focus-sanctuary-backup-' + today + '.json';
      doc.body.append(link);
      link.click();
      link.remove();
      root.setTimeout(() => root.URL.revokeObjectURL(url), 1000);
      toast('已导出 JSON 备份');
    }

    function importBackupJson(raw) {
      const parsed = tracker.parseBackup(raw);
      if (!parsed) {
        toast('JSON 备份格式无效，请检查后重试');
        return false;
      }
      state.tasks = parsed.tasks;
      state.sessions = parsed.sessions;
      state.dailyGoalMinutes = parsed.dailyGoalMinutes;
      save();
      renderTasks();
      renderStats();
      renderExport();
      services.tasksChanged(state.tasks);
      toast('已导入 JSON 备份（' + parsed.tasks.length + ' 项任务，' + parsed.sessions.length + ' 条记录）');
      return true;
    }

    on(byId('task-form'), 'submit', (event) => {
      event.preventDefault();
      const text = taskInput.value.trim();
      if (!text) {
        toast('写下任务内容后再添加');
        return;
      }
      state.tasks.push(tracker.createTask(text, services.getSubject()));
      taskInput.value = '';
      updateTasks();
      taskInput.focus();
    });
    on(taskList, 'change', (event) => {
      const checkbox = event.target;
      if (!checkbox.matches('input[type="checkbox"][data-task-id]')) return;
      tracker.toggleTask(state.tasks, checkbox.dataset.taskId);
      checkbox.parentElement.classList.toggle('done', checkbox.checked);
      const completed = state.tasks.filter((task) => task.completed).length;
      labeledValue('home-tasks', completed, '/ ' + state.tasks.length);
      byId('task-count').textContent = completed + ' / ' + state.tasks.length;
      save();
      renderExport();
      services.tasksChanged(state.tasks);
    });
    on(taskList, 'click', (event) => {
      const button = event.target.closest('.delete-task');
      if (!button) return;
      state.tasks = state.tasks.filter((task) => task.id !== button.dataset.taskId);
      updateTasks();
      taskInput.focus();
    });
    on(view.canvas, 'pointermove', (event) => {
      const { offsetX: x, offsetY: y } = event;
      const cell = cells.find((item) => x >= item.x && y >= item.y && x < item.x + item.size && y < item.y + item.size);
      caption.textContent = cell ? cell.day.date + ' · ' + canvasUtils.format(cell.day.minutes) + ' 分钟' : defaultCaption;
    });
    on(view.canvas, 'pointerleave', () => { caption.textContent = defaultCaption; });
    on(byId('copy-markdown'), 'click', copyMarkdown);
    on(byId('download-markdown'), 'click', downloadMarkdown);
    const exportJsonBtn = byId('export-json');
    if (exportJsonBtn) on(exportJsonBtn, 'click', downloadJsonBackup);
    const importJsonBtn = byId('import-json');
    const importJsonFile = byId('import-json-file');
    if (importJsonBtn && importJsonFile) {
      on(importJsonBtn, 'click', () => importJsonFile.click());
      on(importJsonFile, 'change', async () => {
        const file = importJsonFile.files && importJsonFile.files[0];
        if (!file) return;
        const text = await file.text();
        importBackupJson(text);
        importJsonFile.value = '';
      });
    }
    const goalInputEl = byId('goal-input');
    if (goalInputEl) {
      on(goalInputEl, 'change', () => {
        const rawGoal = Number(goalInputEl.value);
        if (!Number.isFinite(rawGoal) || rawGoal < 15 || rawGoal > 720) {
          toast('每日目标请输入 15–720 分钟');
          goalInputEl.value = String(state.dailyGoalMinutes);
          return;
        }
        state.dailyGoalMinutes = tracker.normalizeGoal(rawGoal);
        save();
        renderStats();
        toast('每日目标已更新为 ' + state.dailyGoalMinutes + ' 分钟');
      });
    }
    on(byId('clear-demo'), 'click', () => {
      state.tasks = state.tasks.filter((task) => !task.demo);
      state.sessions = state.sessions.filter((session) => !session.demo);
      updateTasks();
      renderStats();
      toast('已清除示例数据');
    });

    save();
    renderTasks();
    renderStats();
    renderExport();
    return {
      getTasks: () => state.tasks,
      getDailyGoal: () => state.dailyGoalMinutes,
      importBackupJson,
      recordSession,
      refreshDate,
      show: () => { view.resize(); if (weeklyView) weeklyView.resize(); },
      destroy: () => { view.destroy(); if (weeklyView) weeklyView.destroy(); }
    };
  }

  const api = { mount };
  root.FocusSanctuary = root.FocusSanctuary || {};
  root.FocusSanctuary.trackerLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
