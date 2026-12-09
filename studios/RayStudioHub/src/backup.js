(function (root) {
  'use strict';
  const SCHEMA_VERSION = 4;
  const MIN_SUPPORTED_VERSION = 3;
  const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
  const APP_NAME = 'RayStudioHub';

  function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function parseJsonString(raw) {
    if (typeof raw !== 'string') return { ok: false, value: null };
    try {
      return { ok: true, value: JSON.parse(raw) };
    } catch (_) {
      return { ok: false, value: null };
    }
  }

  const SUPPORTED_KEYS = Object.freeze([
    Object.freeze({
      key: 'ray-hub-theme',
      studio: 'RayStudioHub',
      label: '门户画廊主题',
      validate: function (raw) {
        return raw === 'light' || raw === 'dark';
      }
    }),
    Object.freeze({
      key: 'ray-hub-prefs-v1',
      studio: 'RayStudioHub',
      label: '收藏与最近使用记录',
      validate: function (raw) {
        const parsed = parseJsonString(raw);
        if (!parsed.ok || !isPlainObject(parsed.value)) return false;
        const data = parsed.value;
        if (data.favorites !== undefined && (!Array.isArray(data.favorites) || !data.favorites.every(function (id) { return typeof id === 'string'; }))) {
          return false;
        }
        if (data.recent !== undefined && !Array.isArray(data.recent)) {
          return false;
        }
        return true;
      }
    }),
    Object.freeze({
      key: 'focus-sanctuary-v1',
      studio: 'FocusSanctuary',
      label: '专注记录与每日任务',
      validate: function (raw) {
        const parsed = parseJsonString(raw);
        if (!parsed.ok || !isPlainObject(parsed.value)) return false;
        const data = parsed.value;
        if (data.sessions !== undefined && !Array.isArray(data.sessions)) return false;
        if (data.tasks !== undefined && !Array.isArray(data.tasks)) return false;
        return true;
      }
    }),
    Object.freeze({
      key: 'prosody-studio-deck-v1',
      studio: 'ProsodyStudio',
      label: '口语复习卡片盒',
      validate: function (raw) {
        const parsed = parseJsonString(raw);
        if (!parsed.ok) return false;
        return Array.isArray(parsed.value) || (isPlainObject(parsed.value) && Array.isArray(parsed.value.cards));
      }
    }),
    Object.freeze({
      key: 'prosody-studio-saved-sentences-v1',
      studio: 'ProsodyStudio',
      label: '自定义连读句库',
      validate: function (raw) {
        const parsed = parseJsonString(raw);
        return parsed.ok && Array.isArray(parsed.value);
      }
    }),
    Object.freeze({
      key: 'math-atelier-quiz-v1',
      studio: 'MathAtelier',
      label: '数学刷题演练进度',
      validate: function (raw) {
        const parsed = parseJsonString(raw);
        return parsed.ok && isPlainObject(parsed.value);
      }
    }),
    Object.freeze({
      key: 'papercraft-drafts-v1',
      studio: 'PaperCraft',
      label: '学术精修草稿',
      validate: function (raw) {
        const parsed = parseJsonString(raw);
        return parsed.ok && isPlainObject(parsed.value);
      }
    }),
    Object.freeze({
      key: 'papercraft-rules-v1',
      studio: 'PaperCraft',
      label: '个人学术替代表',
      validate: function (raw) {
        const parsed = parseJsonString(raw);
        return parsed.ok && Array.isArray(parsed.value);
      }
    })
  ]);

  const KEY_META = Object.create(null);
  SUPPORTED_KEYS.forEach(function (item) {
    KEY_META[item.key] = item;
  });

  const SUITE_KEYS = Object.freeze(SUPPORTED_KEYS.map(function (item) { return item.key; }));

  function readStorageSafe(storage) {
    if (!storage || typeof storage.getItem !== 'function') {
      return { available: false, entries: {}, unreadableKeys: [] };
    }
    const entries = {};
    const unreadableKeys = [];
    SUPPORTED_KEYS.forEach(function (item) {
      try {
        const val = storage.getItem(item.key);
        if (typeof val === 'string') entries[item.key] = val;
      } catch (_) {
        unreadableKeys.push(item.key);
      }
    });
    return { available: true, entries: entries, unreadableKeys: unreadableKeys };
  }

  function createBackupSnapshot(storage, now) {
    const read = readStorageSafe(storage);
    const stamp = (now instanceof Date ? now : new Date()).toISOString();
    const keys = Object.keys(read.entries);
    const items = keys.map(function (key) {
      const meta = KEY_META[key];
      return { key: key, studio: meta.studio, label: meta.label };
    });
    const payload = {
      app: APP_NAME,
      version: SCHEMA_VERSION,
      exportedAt: stamp,
      entries: read.entries
    };
    return {
      json: JSON.stringify(payload, null, 2),
      count: keys.length,
      available: read.available,
      unreadableKeys: read.unreadableKeys,
      items: items,
      exportedAt: stamp
    };
  }

  function exportSuiteBackup(storage) {
    return createBackupSnapshot(storage).json;
  }

  function utf8ByteLength(text) {
    if (typeof TextEncoder === 'function') {
      return new TextEncoder().encode(text).length;
    }
    return text.length * 3;
  }

  function inspectBackup(raw, storage) {
    if (typeof raw === 'string' && utf8ByteLength(raw) > MAX_BACKUP_BYTES) {
      return { ok: false, reason: '档案文件超过 5 MiB 上限，已拒绝导入。', errors: ['size_exceeded'], items: [] };
    }
    let parsed = raw;
    if (typeof raw === 'string') {
      const res = parseJsonString(raw);
      if (!res.ok) {
        return { ok: false, reason: '档案不是有效的 JSON 格式。', errors: ['invalid_json'], items: [] };
      }
      parsed = res.value;
    }
    if (!isPlainObject(parsed) || parsed.app !== APP_NAME || !isPlainObject(parsed.entries)) {
      return { ok: false, reason: '档案格式无效，请确认来自 RayStudioHub。', errors: ['invalid_envelope'], items: [] };
    }
    if (parsed.version !== undefined) {
      if (!Number.isInteger(parsed.version) || parsed.version < MIN_SUPPORTED_VERSION || parsed.version > SCHEMA_VERSION) {
        return { ok: false, reason: '不支持的档案版本：' + String(parsed.version) + '。', errors: ['unsupported_version'], items: [] };
      }
    }
    const existing = readStorageSafe(storage);
    const items = [];
    const entries = {};
    const ignoredKeys = [];
    const invalidKeys = [];

    Object.keys(parsed.entries).forEach(function (key) {
      const meta = KEY_META[key];
      if (!meta) {
        ignoredKeys.push(key);
        return;
      }
      const val = parsed.entries[key];
      if (typeof val !== 'string' || !meta.validate(val)) {
        invalidKeys.push(key);
        return;
      }
      entries[key] = val;
      items.push({
        key: key,
        studio: meta.studio,
        label: meta.label,
        willOverwrite: Object.prototype.hasOwnProperty.call(existing.entries, key)
      });
    });

    if (invalidKeys.length > 0) {
      return {
        ok: false,
        reason: '档案中以下条目数据已损坏，已阻止写入：' + invalidKeys.join('、') + '。',
        errors: ['corrupted_entries'],
        invalidKeys: invalidKeys,
        ignoredKeys: ignoredKeys,
        items: []
      };
    }

    return {
      ok: true,
      version: parsed.version || MIN_SUPPORTED_VERSION,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
      entries: entries,
      items: items,
      ignoredKeys: ignoredKeys,
      invalidKeys: []
    };
  }

  function applyBackup(inspection, storage) {
    if (!inspection || !inspection.ok || !isPlainObject(inspection.entries)) {
      return { ok: false, count: 0, written: [], failed: [], partial: false, reason: inspection && inspection.reason ? inspection.reason : '预检未通过，未写入任何数据。' };
    }
    const keys = Object.keys(inspection.entries);
    if (!storage || typeof storage.setItem !== 'function') {
      if (keys.length === 0) {
        return { ok: true, count: 0, written: [], failed: [], partial: false, reason: '' };
      }
      return { ok: false, count: 0, written: [], failed: keys.slice(), partial: false, reason: '当前浏览器禁止写入本地存储。' };
    }
    const written = [];
    const failed = [];
    keys.forEach(function (key) {
      try {
        storage.setItem(key, inspection.entries[key]);
        written.push(key);
      } catch (_) {
        failed.push(key);
      }
    });
    const partial = written.length > 0 && failed.length > 0;
    const ok = failed.length === 0;
    const reason = ok ? '' : (partial
      ? '部分写入成功（已写入 ' + written.length + ' 项，失败 ' + failed.length + ' 项：' + failed.join('、') + '）。'
      : '写入本地存储失败，可能存储空间不足或已被禁用。');
    return {
      ok: ok,
      count: written.length,
      written: written,
      failed: failed,
      partial: partial,
      reason: reason
    };
  }

  function importSuiteBackup(raw, storage) {
    const inspection = inspectBackup(raw, storage);
    if (!inspection.ok) {
      return {
        ok: false,
        count: 0,
        partial: false,
        reason: inspection.reason,
        ignoredKeys: inspection.ignoredKeys || []
      };
    }
    const applied = applyBackup(inspection, storage);
    return {
      ok: applied.ok,
      count: applied.count,
      partial: applied.partial,
      reason: applied.reason,
      ignoredKeys: inspection.ignoredKeys
    };
  }

  function readStudioProgress(storage, now) {
    const refNow = now instanceof Date ? now : new Date();
    const today = refNow.getFullYear() + '-' + String(refNow.getMonth() + 1).padStart(2, '0') + '-' + String(refNow.getDate()).padStart(2, '0');
    const result = {
      storageAvailable: Boolean(storage && typeof storage.getItem === 'function'),
      todayFocusMinutes: null,
      totalFocusSessions: null,
      dueCards: null,
      totalCards: null,
      quizCorrect: null,
      quizTotal: null,
      hasPaperDraft: false,
      paperDraftChars: null,
      customRuleCount: null,
      savedSentenceCount: null
    };
    if (!result.storageAvailable) return result;

    try {
      const focusRaw = storage.getItem('focus-sanctuary-v1');
      if (focusRaw) {
        const focusData = JSON.parse(focusRaw);
        if (focusData && Array.isArray(focusData.sessions)) {
          let todayMinutes = 0;
          focusData.sessions.forEach(function (s) {
            if (!s) return;
            const d = typeof s.date === 'string' && s.date ? s.date.slice(0, 10) : String(s.endedAt || s.startedAt || '').slice(0, 10);
            const mins = Number(s.minutes === undefined ? Number(s.durationSec) / 60 : s.minutes);
            if (d === today && Number.isFinite(mins) && mins > 0) todayMinutes += mins;
          });
          result.todayFocusMinutes = Math.round(todayMinutes);
          result.totalFocusSessions = focusData.sessions.length;
        }
      }
    } catch (_) {}

    try {
      const deckRaw = storage.getItem('prosody-studio-deck-v1');
      if (deckRaw) {
        const deckData = JSON.parse(deckRaw);
        const cards = Array.isArray(deckData) ? deckData : (deckData && Array.isArray(deckData.cards) ? deckData.cards : null);
        if (cards) {
          result.totalCards = cards.length;
          result.dueCards = cards.filter(function (c) {
            if (!c) return false;
            const ts = Date.parse(c.dueAt || c.nextReview || '');
            return !Number.isFinite(ts) || ts <= refNow.getTime();
          }).length;
        }
      }
    } catch (_) {}

    try {
      const savedRaw = storage.getItem('prosody-studio-saved-sentences-v1');
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        if (Array.isArray(saved)) result.savedSentenceCount = saved.length;
      }
    } catch (_) {}

    try {
      const quizRaw = storage.getItem('math-atelier-quiz-v1');
      if (quizRaw) {
        const q = JSON.parse(quizRaw);
        if (q && Number.isInteger(q.total) && q.total > 0) {
          result.quizTotal = q.total;
          result.quizCorrect = Number.isInteger(q.correct) ? q.correct : 0;
        }
      }
    } catch (_) {}

    try {
      const draftRaw = storage.getItem('papercraft-drafts-v1');
      if (draftRaw) {
        const d = JSON.parse(draftRaw);
        if (d && typeof d.output === 'string' && d.output.trim()) {
          result.hasPaperDraft = true;
          result.paperDraftChars = d.output.trim().length;
        }
      }
    } catch (_) {}

    try {
      const rulesRaw = storage.getItem('papercraft-rules-v1');
      if (rulesRaw) {
        const rules = JSON.parse(rulesRaw);
        if (Array.isArray(rules)) result.customRuleCount = rules.length;
      }
    } catch (_) {}

    return result;
  }

  function buildStudyDigestMarkdown(storage, now) {
    const refNow = now instanceof Date ? now : new Date();
    const today = refNow.getFullYear() + '-' + String(refNow.getMonth() + 1).padStart(2, '0') + '-' + String(refNow.getDate()).padStart(2, '0');
    const progress = readStudioProgress(storage, refNow);

    const lines = [
      '# RayStudioHub 学习进度摘要（' + today + '）',
      '',
      '- 生成时间：' + refNow.toISOString(),
      '- 数据来源：当前同源浏览器本地存储（' + (progress.storageAvailable ? '可读' : '不可用') + '）',
      '',
      '## 各工坊状态',
      '',
      '- **FocusSanctuary（沉浸专注）**：' + (progress.todayFocusMinutes === null
        ? '不可用 / 暂无记录'
        : ('今日专注 ' + progress.todayFocusMinutes + ' 分钟（累计 ' + progress.totalFocusSessions + ' 条记录）')),
      '- **ProsodyStudio（英语口语）**：' + (progress.dueCards === null
        ? '不可用 / 暂无卡片记录'
        : ('待复习 ' + progress.dueCards + ' 张卡片（共 ' + progress.totalCards + ' 张）' + (progress.savedSentenceCount !== null ? '，自定义句库 ' + progress.savedSentenceCount + ' 条' : ''))),
      '- **MathAtelier（考研数学）**：' + (progress.quizTotal === null
        ? '不可用 / 暂无刷题记录'
        : ('刷题答对 ' + progress.quizCorrect + '/' + progress.quizTotal + '（正确率 ' + Math.round((progress.quizCorrect / progress.quizTotal) * 100) + '%）')),
      '- **PaperCraft（学术写作）**：' + (progress.hasPaperDraft
        ? ('已保存精修草稿（' + progress.paperDraftChars + ' 字符）')
        : '不可用 / 暂无精修草稿') + (progress.customRuleCount !== null ? '，个人词库 ' + progress.customRuleCount + ' 条' : ''),
      '',
      '## 复盘待办（可粘贴至 PaperCraft 或本地笔记继续整理）',
      '',
      '- [ ] 完成待复习口语卡片与跟读训练',
      '- [ ] 复盘数学错题并保持今日专注节奏',
      ''
    ];
    return lines.join('\n');
  }

  const api = {
    SCHEMA_VERSION: SCHEMA_VERSION,
    MAX_BACKUP_BYTES: MAX_BACKUP_BYTES,
    SUPPORTED_KEYS: SUPPORTED_KEYS,
    SUITE_KEYS: SUITE_KEYS,
    readStorageSafe: readStorageSafe,
    createBackupSnapshot: createBackupSnapshot,
    exportSuiteBackup: exportSuiteBackup,
    inspectBackup: inspectBackup,
    applyBackup: applyBackup,
    importSuiteBackup: importSuiteBackup,
    readStudioProgress: readStudioProgress,
    buildStudyDigestMarkdown: buildStudyDigestMarkdown
  };

  root.RayStudioHub = root.RayStudioHub || {};
  root.RayStudioHub.backup = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(globalThis);
