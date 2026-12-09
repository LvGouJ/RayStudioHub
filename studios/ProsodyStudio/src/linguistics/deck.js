(() => {
  'use strict';
  const studio = globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};
  const day = 86400000;
  const key = 'prosody-studio-deck-v1';
  let serial = 0;
  function createCard(input = {}, now = Date.now()) {
    input = input ?? {};
    return { id: input.id || `${+new Date(now)}-${++serial}`, target: String(input.target || '').trim(), ipa: input.ipa || '', connected: input.connected || '', cue: input.cue || '', example: input.example || '', tag: input.tag || '自定义', repetitions: 0, intervalDays: 0, easeFactor: 2.5, dueAt: new Date(now).toISOString(), lastReviewedAt: null };
  }
  function reviewCard(card, quality, now = Date.now()) {
    if (![0, 2, 4, 5].includes(quality)) throw new RangeError('Invalid review quality');
    card = { ...createCard(card, now), ...card };
    for (const [field, fallback] of Object.entries({ easeFactor: 2.5, repetitions: 0, intervalDays: 0 })) {
      if (!Number.isFinite(card[field]) || card[field] < 0) card[field] = fallback;
    }
    const difference = 5 - quality;
    const easeFactor = Math.max(1.3, card.easeFactor + 0.1 - difference * (0.08 + difference * 0.02));
    const repetitions = quality < 3 ? 0 : card.repetitions + 1;
    const intervalDays = repetitions <= 1 ? 1 : repetitions === 2 ? 6 : Math.round(card.intervalDays * card.easeFactor);
    return { ...card, repetitions, intervalDays, easeFactor, dueAt: new Date(+new Date(now) + intervalDays * day).toISOString(), lastReviewedAt: new Date(now).toISOString() };
  }
  const isDue = (card, now = Date.now()) => +new Date(card.dueAt) <= +new Date(now);
  const sortQueue = (cards, now = Date.now()) => [...cards].sort((left, right) => Number(isDue(right, now)) - Number(isDue(left, now)) || +new Date(left.dueAt) - +new Date(right.dueAt));
  function defaultCards() {
    return [
      { id: 'starter-ship', target: 'ship / sheep', ipa: '/ʃɪp/ · /ʃiːp/', cue: '比较舌位，不要只靠时长区分。', example: 'The ship is already at the dock.', tag: '元音' },
      { id: 'starter-water', target: 'water', ipa: '/ˈwɔtɚ/', connected: '[ˈwɔɾɚ]', cue: '自然语流中舌尖可以轻触齿龈；保留 [t] 也可以。', example: 'Could I get a glass of water?', tag: '闪音' },
      { id: 'starter-send', target: 'send it over', ipa: '/sɛnd ɪt ˈoʊvɚ/', connected: '[sɛnd‿ɪt ˈoʊvɚ]', cue: '把前词末辅音平滑接到后词元音上，不用加速。', example: 'Can you send it over before lunch?', tag: '连读' }
    ].map(input => createCard(input, 0));
  }
  function loadDeck(storage) {
    try {
      const cards = JSON.parse(storage.getItem(key));
      if (Array.isArray(cards) && cards.every(card => card && typeof card.id === 'string' && typeof card.target === 'string' && typeof card.dueAt === 'string' && Number.isFinite(Date.parse(card.dueAt)) && Number.isFinite(card.easeFactor) && Number.isFinite(card.repetitions) && Number.isFinite(card.intervalDays))) return cards;
    } catch { /* handled below */ }
    return defaultCards();
  }
  function saveDeck(storage, cards) {
    try { storage.setItem(key, JSON.stringify(cards)); return true; } catch { return false; }
  }
  const singleLine = value => String(value || '').replace(/[\r\n]+/g, ' ').replace(/[\\*_`\[\]<>]/g, '\\$&');
  function exportObsidianMarkdown(cards, sessionLogs = []) {
    const lines = ['---', 'tags: [english, general-american, prosody]', '---', '', '# 美音韵律练习', '', `待复习：${cards.filter(card => isDue(card)).length} / ${cards.length} 张`, '', '> [!tip] 练习提示', '> 先听辨，再模仿。把斜线内的音位形式与方括号内的实际音值分开记录；连读和弱读不是必做动作。', '', '## 复习队列', ''];
    for (const card of sortQueue(cards)) {
      lines.push(`### ${singleLine(card.target)}`, `- 标签：${singleLine(card.tag)}`, `- 音位：${card.ipa || '—'}`, `- 语流：${card.connected || '—'}`, `- 提示：${singleLine(card.cue) || '—'}`, `- 例句：${singleLine(card.example) || '—'}`, `- 下次：${card.dueAt.slice(0, 10)}（UTC） · 间隔 ${card.intervalDays} 天`, '');
    }
    lines.push('## 本次复习记录', '');
    if (!sessionLogs.length) lines.push('暂无记录。');
    for (const log of sessionLogs) lines.push(`- ${singleLine(log.at)} · ${singleLine(log.target)} · ${singleLine(log.rating)} · ${log.intervalDays} 天`);
    return lines.join('\n') + '\n';
  }
  const api = { createCard, reviewCard, isDue, sortQueue, loadDeck, saveDeck, defaultCards, exportObsidianMarkdown };
  studio.deck = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
