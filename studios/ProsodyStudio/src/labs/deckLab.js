(function () {
  'use strict';
  const studio = globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};

  const ratings = [
    { quality: 0, label: '生疏 (Again)' },
    { quality: 2, label: '模糊 (Hard)' },
    { quality: 4, label: '掌握 (Good)' },
    { quality: 5, label: '熟练 (Easy)' }
  ];

  function mount(root, services) {
    const deck = studio.deck;
    const storage = (() => { try { return globalThis.localStorage; } catch { return null; } })();

    root.innerHTML = `<div class="intro"><h2>SM-2 错词复习卡与 Obsidian 导出</h2><p>按间隔重复复习音位、对立词与连读笔记，并一键导出为 Obsidian Flavored Markdown。</p></div>
      <div class="grid">
        <div class="panel">
          <div class="row">
            <label>状态筛选 <select data-filter-status><option value="all">全部卡片</option><option value="due">仅看今日到期</option></select></label>
            <label>标签筛选 <select data-filter-tag><option value="all">全部标签</option></select></label>
            <span class="metric" data-queue-stat></span>
          </div>
          <div class="panel stack card-face" data-card-box>
            <div class="row"><span class="badge" data-card-tag></span><span class="hint" data-card-due></span></div>
            <h3 class="sentence" data-card-target></h3>
            <p class="ipa" data-card-ipa></p>
            <div data-card-back hidden>
              <p class="ipa metric" data-card-conn></p>
              <p class="note" data-card-cue></p>
              <p class="hint" data-card-example></p>
            </div>
          </div>
          <div class="row">
            <button type="button" class="primary" data-flip>翻转看提示</button>
            <button type="button" data-delete>删除此卡</button>
            <button type="button" data-restore>恢复默认卡片</button>
          </div>
          <div class="row" data-ratings></div>
          <small class="hint" data-deck-status aria-live="polite"></small>
        </div>
        <div class="panel">
          <h3>新增复习卡</h3>
          <form class="entry-form" data-form>
            <label>英文词/短句 <input required type="text" data-in-target placeholder="例如：send it over"></label>
            <label>词典音位 /…/ <input type="text" data-in-ipa placeholder="例如：/sɛnd ɪt ˈoʊvɚ/"></label>
            <label>语流实现 […] <input type="text" data-in-conn placeholder="例如：[sɛnd‿ɪt ˈoʊvɚ]"></label>
            <label>动作/音变提示 <input type="text" data-in-cue placeholder="例如：辅音 /d/ 平滑连到元音 /ɪ/"></label>
            <label>例句 <input type="text" data-in-example placeholder="例如：Could you send it over?"></label>
            <label>标签 <input type="text" data-in-tag value="自定义"></label>
            <button type="submit" class="primary">添加到卡组</button>
          </form>
          <div class="panel stack">
            <h3>导出 Obsidian 笔记</h3>
            <div class="row">
              <button type="button" class="primary" data-copy-md>复制 Markdown</button>
              <button type="button" data-download-md>下载 practice-log.md</button>
            </div>
            <pre class="preview" data-md-preview></pre>
          </div>
        </div>
      </div>`;

    const find = (sel) => root.querySelector(sel);
    const statusFilter = find('[data-filter-status]');
    const tagFilter = find('[data-filter-tag]');
    const queueStat = find('[data-queue-stat]');
    const cardTag = find('[data-card-tag]');
    const cardDue = find('[data-card-due]');
    const cardTarget = find('[data-card-target]');
    const cardIpa = find('[data-card-ipa]');
    const cardBack = find('[data-card-back]');
    const cardConn = find('[data-card-conn]');
    const cardCue = find('[data-card-cue]');
    const cardExample = find('[data-card-example]');
    const flipBtn = find('[data-flip]');
    const deleteBtn = find('[data-delete]');
    const ratingsBox = find('[data-ratings]');
    const statusMsg = find('[data-deck-status]');
    const mdPreview = find('[data-md-preview]');
    const form = find('[data-form]');

    let cards = deck.loadDeck(storage);
    let sessionLogs = [];
    let flipped = false;
    let activeCardId = null;

    function persist() {
      deck.saveDeck(storage, cards);
    }

    function visibleQueue() {
      const now = Date.now();
      const sorted = deck.sortQueue(cards, now);
      return sorted.filter((card) => {
        if (statusFilter.value === 'due' && !deck.isDue(card, now)) return false;
        if (tagFilter.value !== 'all' && card.tag !== tagFilter.value) return false;
        return true;
      });
    }

    function syncTags() {
      const prev = tagFilter.value || 'all';
      const tags = Array.from(new Set(cards.map((c) => c.tag).filter(Boolean)));
      tagFilter.replaceChildren(new Option('全部标签', 'all'));
      for (const tag of tags) tagFilter.add(new Option(tag, tag));
      tagFilter.value = tags.includes(prev) ? prev : 'all';
    }

    function currentCard(queue) {
      if (!queue.length) return null;
      return queue.find((c) => c.id === activeCardId) || queue[0];
    }

    function renderRatings(card) {
      ratingsBox.replaceChildren();
      for (const item of ratings) {
        const btn = document.createElement('button');
        btn.type = 'button';
        if (!card) {
          btn.disabled = true;
          btn.textContent = item.label;
        } else {
          const preview = deck.reviewCard(card, item.quality);
          btn.textContent = `${item.label} · ${preview.intervalDays}天`;
          btn.onclick = () => {
            const updated = deck.reviewCard(card, item.quality);
            cards = cards.map((c) => (c.id === card.id ? updated : c));
            sessionLogs.push({
              at: new Date().toISOString().slice(0, 16).replace('T', ' '),
              target: card.target,
              rating: item.label,
              intervalDays: updated.intervalDays
            });
            persist();
            flipped = false;
            activeCardId = null;
            statusMsg.textContent = `已记录「${card.target}」：下次间隔 ${updated.intervalDays} 天。`;
            render();
          };
        }
        ratingsBox.append(btn);
      }
    }

    function render() {
      syncTags();
      const now = Date.now();
      const dueCount = cards.filter((c) => deck.isDue(c, now)).length;
      const queue = visibleQueue();
      const card = currentCard(queue);
      activeCardId = card ? card.id : null;
      queueStat.textContent = `待复习 ${dueCount} / 共 ${cards.length} 张`;

      if (!card) {
        cardTag.textContent = '空队列';
        cardDue.textContent = '';
        cardTarget.textContent = '当前筛选下没有卡片';
        cardIpa.textContent = '可以切换筛选，或在右侧添加新卡。';
        cardBack.hidden = true;
        flipBtn.disabled = true;
        deleteBtn.disabled = true;
      } else {
        cardTag.textContent = card.tag || '自定义';
        cardDue.textContent = deck.isDue(card, now) ? '今日待复习' : `下次：${card.dueAt.slice(0, 10)}`;
        cardTarget.textContent = card.target;
        cardIpa.textContent = card.ipa || '—';
        cardConn.textContent = card.connected ? `语流：${card.connected}` : '';
        cardCue.textContent = card.cue || '暂无提示。';
        cardExample.textContent = card.example ? `例句：${card.example}` : '';
        cardBack.hidden = !flipped;
        flipBtn.disabled = false;
        flipBtn.textContent = flipped ? '收起提示' : '翻转看提示';
        deleteBtn.disabled = false;
      }

      renderRatings(card);
      mdPreview.textContent = deck.exportObsidianMarkdown(cards, sessionLogs);
    }

    function addCard(input) {
      const card = deck.createCard(input);
      if (!card.target) return false;
      cards = [card, ...cards];
      activeCardId = card.id;
      flipped = false;
      persist();
      render();
      return true;
    }

    flipBtn.addEventListener('click', () => {
      flipped = !flipped;
      render();
    });

    deleteBtn.addEventListener('click', () => {
      if (!activeCardId) return;
      cards = cards.filter((c) => c.id !== activeCardId);
      activeCardId = null;
      flipped = false;
      persist();
      statusMsg.textContent = '已删除该复习卡。';
      render();
    });

    find('[data-restore]').addEventListener('click', () => {
      cards = deck.defaultCards();
      sessionLogs = [];
      activeCardId = null;
      flipped = false;
      persist();
      statusMsg.textContent = '已恢复默认示例卡片。';
      render();
    });

    statusFilter.addEventListener('change', () => { activeCardId = null; flipped = false; render(); });
    tagFilter.addEventListener('change', () => { activeCardId = null; flipped = false; render(); });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const target = find('[data-in-target]').value.trim();
      if (!target) return;
      addCard({
        target,
        ipa: find('[data-in-ipa]').value.trim(),
        connected: find('[data-in-conn]').value.trim(),
        cue: find('[data-in-cue]').value.trim(),
        example: find('[data-in-example]').value.trim(),
        tag: find('[data-in-tag]').value.trim() || '自定义'
      });
      form.reset();
      find('[data-in-tag]').value = '自定义';
      statusMsg.textContent = `已添加「${target}」到复习队列。`;
      services?.notify?.(`已添加复习卡：${target}`);
    });

    find('[data-copy-md]').addEventListener('click', async () => {
      const md = deck.exportObsidianMarkdown(cards, sessionLogs);
      try {
        if (globalThis.navigator?.clipboard?.writeText) {
          await globalThis.navigator.clipboard.writeText(md);
          statusMsg.textContent = '已复制 Obsidian Markdown 到剪贴板。';
          services?.notify?.('已复制 Obsidian 笔记');
          return;
        }
      } catch { /* fallback below */ }
      statusMsg.textContent = '当前环境不支持直接写入剪贴板，请全选下方预览框复制或点击下载。';
    });

    find('[data-download-md]').addEventListener('click', () => {
      const md = deck.exportObsidianMarkdown(cards, sessionLogs);
      if (typeof Blob !== 'function' || typeof URL?.createObjectURL !== 'function') return;
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = root.ownerDocument.createElement('a');
      a.href = url;
      a.download = 'practice-log.md';
      root.ownerDocument.body?.append(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      statusMsg.textContent = '已触发下载 practice-log.md。';
    });

    render();

    return {
      activate() { render(); },
      deactivate() {},
      toggle() {
        if (!flipBtn.disabled) {
          flipped = !flipped;
          render();
        }
      },
      reset() {
        flipped = false;
        statusFilter.value = 'all';
        tagFilter.value = 'all';
        render();
      },
      addCard
    };
  }

  const api = { mount };
  studio.deckLab = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
