(function () {
  'use strict';
  const studio = globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};
  const savedSentencesKey = 'prosody-studio-saved-sentences-v1';

  const typeLabels = {
    linking: '辅元连读',
    'weak-form': '功能词弱读',
    flap: '闪音 [ɾ]',
    unreleased: '失去爆破',
    assimilation: '同化',
    elision: '省音'
  };

  function escapeHtml(text) {
    return String(text)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function readSavedSentences(storage) {
    const raw = storage.getItem(savedSentencesKey);
    let entries;
    try { entries = JSON.parse(raw); } catch { return []; }
    if (!Array.isArray(entries)) return [];
    return [...new Set(entries.filter((entry) => typeof entry === 'string').map((entry) => entry.trim()).filter(Boolean))];
  }

  function mount(root, services) {
    const { categories, sentences } = studio.corpus;
    const { analyzeSentence, buildPacingTimeline, tokenize } = studio.prosody;

    root.innerHTML = `<div class="intro"><h2>连读、弱读与稳速意群跟读</h2><p>区分词典音位 /…/ 与语流实现 […]，用稳速意群游标保持句子节奏而不抢读。</p></div>
      <div class="grid">
        <div class="panel">
          <div class="row">
            <label>场景分类 <select data-category></select></label>
            <label>例句 <select data-sentence></select></label>
          </div>
          <div class="row">
            <button type="button" data-flow="natural" class="primary" aria-pressed="true">连贯语流 (Natural Flow)</button>
            <button type="button" data-flow="slow" aria-pressed="false">意群慢读 (Thought-Group Slow)</button>
          </div>
          <div class="row">
            <label><input type="checkbox" data-blind> 盲练遮罩（隐藏语流标注）</label>
            <button type="button" data-reveal aria-expanded="false" hidden>显示语流标注</button>
          </div>
          <div class="sentence" data-display aria-live="polite"></div>
          <p class="ipa" data-dict></p>
          <p class="ipa metric" data-conn></p>
          <div class="row">
            <button type="button" class="primary" data-play>播放节奏游标</button>
            <button type="button" data-reset>重置游标</button>
            <button type="button" data-speak>浏览器美音朗读</button>
            <button type="button" data-add>加入复习卡</button>
          </div>
          <div class="row">
            <label>稳速节拍 <output data-wpm-out>115</output> WPM
              <input type="range" min="85" max="160" step="5" value="115" data-wpm>
            </label>
          </div>
          <small class="hint" data-speech-status aria-live="polite"></small>
        </div>
        <div class="panel">
          <h3>语音现象拆解（点击标签看环境与可选性）</h3>
          <div class="row chips" data-chips></div>
          <div class="note" data-note>点击左侧句子或下方标签查看说明。连读、闪音与弱读均为自然语流中的常见实现，而非强制规则。</div>
          <div class="panel stack">
            <h3>自定义英文短句解析</h3>
            <label>输入任意英文短句<textarea rows="3" data-custom placeholder="例如：Could you send it over after lunch?"></textarea></label>
            <div class="row">
              <button type="button" data-analyze>解析自定义短句</button>
              <button type="button" data-save-sentence disabled>收藏到个人句库</button>
              <button type="button" data-use-corpus>回到内置例句</button>
            </div>
            <p class="hint">自定义句子会按拼写与常见词典规律标出潜在连读、弱读、闪音和失爆位点，请结合实际词典音频核对。</p>
            <div class="row">
              <label>个人句库 <select data-saved-sentences></select></label>
              <button type="button" data-remove-sentence disabled>删除所选句子</button>
            </div>
            <small data-saved-status aria-live="polite"></small>
          </div>
        </div>
      </div>`;

    const find = (sel) => root.querySelector(sel);
    const catSelect = find('[data-category]');
    const sentSelect = find('[data-sentence]');
    const display = find('[data-display]');
    const dictOut = find('[data-dict]');
    const connOut = find('[data-conn]');
    const chipsBox = find('[data-chips]');
    const noteBox = find('[data-note]');
    const playBtn = find('[data-play]');
    const wpmInput = find('[data-wpm]');
    const wpmOut = find('[data-wpm-out]');
    const speechStatus = find('[data-speech-status]');
    const customBox = find('[data-custom]');
    const blind = find('[data-blind]');
    const reveal = find('[data-reveal]');
    const saveButton = find('[data-save-sentence]');
    const savedSelect = find('[data-saved-sentences]');
    const removeButton = find('[data-remove-sentence]');
    const savedStatus = find('[data-saved-status]');

    catSelect.add(new Option('全部场景', 'all'));
    for (const cat of categories) catSelect.add(new Option(cat, cat));

    let flowMode = 'natural';
    let currentEntry = sentences[0];
    let isCustom = false;
    let revealed = false;
    let activePhenomenon = 0;
    let timeline = { words: [], groups: [], duration: 0 };
    let playing = false;
    let cursorSec = 0;
    let rafId = null;
    let lastStamp = null;

    function showSavedSentences(entries, selected = '') {
      savedSelect.replaceChildren(new Option(entries.length ? '选择收藏句子' : '暂无收藏', ''));
      for (const text of entries) savedSelect.add(new Option(text, text));
      savedSelect.value = entries.includes(selected) ? selected : '';
      savedSelect.disabled = !entries.length;
      removeButton.disabled = !savedSelect.value;
    }

    function updateSavedSentences(text, remove = false) {
      try {
        const storage = globalThis.localStorage;
        const entries = readSavedSentences(storage);
        const next = remove ? entries.filter((entry) => entry !== text) : [...new Set([...entries, text])];
        if (next.length !== entries.length) storage.setItem(savedSentencesKey, JSON.stringify(next));
        showSavedSentences(next, remove ? '' : text);
        savedStatus.textContent = remove ? '已从个人句库删除。' : entries.includes(text) ? '这句话已在个人句库。' : '已收藏到个人句库。';
      } catch {
        savedStatus.textContent = '无法写入个人句库，请检查浏览器的本地存储设置。';
      }
    }

    function filteredSentences() {
      const cat = catSelect.value;
      return cat === 'all' ? sentences : sentences.filter((item) => item.category === cat);
    }

    function populateSentenceOptions() {
      const list = filteredSentences();
      sentSelect.replaceChildren();
      for (const item of list) {
        sentSelect.add(new Option(`${item.category} · ${item.text}`, item.id));
      }
      if (list.length && !list.some((item) => item.id === currentEntry.id)) {
        currentEntry = list[0];
      }
      if (list.length) sentSelect.value = currentEntry.id;
    }

    function effectiveWpm() {
      const base = Number(wpmInput.value) || 115;
      return flowMode === 'slow' ? Math.max(70, Math.round(base * 0.78)) : base;
    }

    function rebuildTimeline() {
      timeline = buildPacingTimeline(currentEntry.thoughtGroups, effectiveWpm());
    }

    function buildWordPositions(text, phenomena) {
      const tokens = tokenize(text);
      const stressed = new Set((currentEntry.stressedWords || []).map((w) => w.toLowerCase()));
      let wordIndex = 0;
      const groupBoundaries = [];
      let running = 0;
      for (let g = 0; g < currentEntry.thoughtGroups.length; g += 1) {
        const wordsInGroup = tokenize(currentEntry.thoughtGroups[g]).filter((t) => t.type === 'word').length;
        running += wordsInGroup;
        groupBoundaries.push({ groupIndex: g, endWord: running });
      }
      const groupOfWord = (idx) => {
        for (const b of groupBoundaries) {
          if (idx < b.endWord) return b.groupIndex;
        }
        return 0;
      };

      const parts = [];
      let cursor = 0;
      for (const token of tokens) {
        if (token.start > cursor) parts.push(escapeHtml(text.slice(cursor, token.start)));
        if (token.type === 'word') {
          const hit = phenomena.find((p) => token.start >= p.start && token.end <= p.end);
          const cls = [];
          if (stressed.has(token.normalized)) cls.push('stressed');
          if (hit) cls.push(hit.type);
          const idx = wordIndex++;
          const groupIdx = groupOfWord(idx);
          parts.push(`<span class="${cls.join(' ')}" data-word-idx="${idx}" data-group-idx="${groupIdx}">${escapeHtml(token.text)}</span>`);
        } else {
          parts.push(escapeHtml(token.text));
        }
        cursor = token.end;
      }
      if (cursor < text.length) parts.push(escapeHtml(text.slice(cursor)));
      return parts.join('');
    }

    function resolveSpansForCorpus(entry) {
      const text = entry.text;
      const list = [];
      let searchFrom = 0;
      for (const item of entry.phenomena || []) {
        let idx = text.indexOf(item.span, searchFrom);
        if (idx < 0) idx = text.toLowerCase().indexOf(item.span.toLowerCase());
        if (idx >= 0) {
          list.push({ ...item, start: idx, end: idx + item.span.length });
          searchFrom = idx + item.span.length;
        } else {
          list.push({ ...item, start: -1, end: -1 });
        }
      }
      return list;
    }

    function renderSentence() {
      const masked = blind.checked && !revealed;
      const phenomena = masked ? [] : isCustom ? (currentEntry.phenomena || []) : resolveSpansForCorpus(currentEntry);
      reveal.hidden = !blind.checked;
      reveal.textContent = revealed ? '重新隐藏语流标注' : '显示语流标注';
      reveal.setAttribute('aria-expanded', String(revealed));
      connOut.hidden = chipsBox.hidden = noteBox.hidden = masked;
      find('[data-add]').disabled = masked;
      saveButton.disabled = !isCustom;
      if (flowMode === 'slow' && currentEntry.thoughtGroups.length > 1) {
        const chunks = currentEntry.thoughtGroups.map((groupText, gIdx) => {
          const sub = analyzeSentence(groupText);
          const stressed = new Set((currentEntry.stressedWords || []).map((w) => w.toLowerCase()));
          const priorWords = currentEntry.thoughtGroups.slice(0, gIdx)
            .reduce((sum, gt) => sum + tokenize(gt).filter((t) => t.type === 'word').length, 0);
          let localIdx = 0;
          let pos = 0;
          const out = [];
          for (const token of sub.tokens) {
            if (token.start > pos) out.push(escapeHtml(groupText.slice(pos, token.start)));
            if (token.type === 'word') {
              const hit = phenomena.find((p) => p.span && groupText.toLowerCase().includes(p.span.toLowerCase()) && p.span.toLowerCase().includes(token.normalized));
              const cls = [];
              if (stressed.has(token.normalized)) cls.push('stressed');
              if (hit) cls.push(hit.type);
              out.push(`<span class="${cls.join(' ')}" data-word-idx="${priorWords + localIdx}" data-group-idx="${gIdx}">${escapeHtml(token.text)}</span>`);
              localIdx += 1;
            } else {
              out.push(escapeHtml(token.text));
            }
            pos = token.end;
          }
          if (pos < groupText.length) out.push(escapeHtml(groupText.slice(pos)));
          return out.join('');
        });
        display.innerHTML = chunks.join(' <span class="hint">/</span> ');
      } else {
        display.innerHTML = buildWordPositions(currentEntry.text, phenomena);
      }

      dictOut.textContent = currentEntry.dictionaryIpa
        ? `词典音位：${currentEntry.dictionaryIpa}`
        : `意群切分：${currentEntry.thoughtGroups.join(' | ')}`;
      connOut.textContent = masked ? '' : currentEntry.connectedIpa
        ? `语流参考：${currentEntry.connectedIpa}`
        : `识别到 ${phenomena.length} 处潜在语流音变（可选）`;

      chipsBox.replaceChildren();
      if (masked) {
        noteBox.textContent = '';
      } else if (!phenomena.length) {
        noteBox.textContent = '当前短句未命中常见连读/弱读/闪音规则，可按意群稳速朗读。';
      } else {
        phenomena.forEach((item, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = item.type;
          btn.textContent = `${typeLabels[item.type] || item.type} · ${item.span}`;
          btn.setAttribute('aria-pressed', String(idx === activePhenomenon));
          btn.onclick = () => {
            activePhenomenon = idx;
            showPhenomenon(phenomena);
          };
          chipsBox.append(btn);
        });
        activePhenomenon = Math.min(activePhenomenon, phenomena.length - 1);
        showPhenomenon(phenomena);
      }
      rebuildTimeline();
      highlightAt(cursorSec);
    }

    function showPhenomenon(phenomena) {
      const item = phenomena[activePhenomenon];
      Array.from(chipsBox.children).forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === activePhenomenon)));
      if (!item) return;
      noteBox.textContent = `${item.span}：${item.fromIpa} → ${item.toIpa}\n语音环境：${item.environmentZh}\n可选性：${item.optionalityZh}`;
    }

    function highlightAt(sec) {
      const wordSpans = display.querySelectorAll('[data-word-idx]');
      let activeWord = -1;
      let activeGroup = -1;
      for (let i = 0; i < timeline.words.length; i += 1) {
        const w = timeline.words[i];
        if (sec >= w.start && sec < w.end) {
          activeWord = i;
          activeGroup = w.groupIndex;
          break;
        }
      }
      if (activeGroup < 0) {
        for (let g = 0; g < timeline.groups.length; g += 1) {
          const grp = timeline.groups[g];
          if (sec >= grp.start && sec < grp.end) {
            activeGroup = g;
            break;
          }
        }
      }
      for (const el of wordSpans) {
        const idx = Number(el.dataset.wordIdx);
        const grp = Number(el.dataset.groupIdx);
        el.classList.toggle('current', playing && idx === activeWord);
        el.classList.toggle('group-active', playing && grp === activeGroup);
      }
    }

    function stopCursor() {
      playing = false;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      rafId = null;
      lastStamp = null;
      playBtn.textContent = '播放节奏游标';
      highlightAt(-1);
    }

    function stepCursor(ts) {
      if (!playing) return;
      if (lastStamp === null) lastStamp = ts;
      const dt = Math.min(0.1, Math.max(0, (ts - lastStamp) / 1000));
      lastStamp = ts;
      cursorSec += dt;
      if (cursorSec >= timeline.duration) {
        cursorSec = 0;
        stopCursor();
        return;
      }
      highlightAt(cursorSec);
      if (typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(stepCursor);
    }

    function startCursor() {
      if (!timeline.words.length) return;
      if (cursorSec >= timeline.duration) cursorSec = 0;
      playing = true;
      playBtn.textContent = '暂停节奏游标';
      if (typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(stepCursor);
    }

    function toggle() {
      if (playing) stopCursor();
      else startCursor();
    }

    function reset() {
      stopCursor();
      cursorSec = 0;
      if (globalThis.speechSynthesis?.speaking) globalThis.speechSynthesis.cancel();
      speechStatus.textContent = '';
    }

    function startSentence(entry, custom = false) {
      currentEntry = entry;
      isCustom = custom;
      activePhenomenon = 0;
      revealed = false;
      reset();
      renderSentence();
    }

    function analyzeCustom(text) {
      const result = analyzeSentence(text);
      startSentence({
        id: 'custom',
        text: result.text,
        thoughtGroups: result.thoughtGroups.length ? result.thoughtGroups : [result.text],
        phenomena: result.phenomena
      }, true);
    }

    function speakSentence() {
      const synth = globalThis.speechSynthesis;
      const Utterance = globalThis.SpeechSynthesisUtterance;
      if (!synth || typeof Utterance !== 'function') {
        speechStatus.textContent = '当前环境不支持 Web Speech 朗读，可使用稳速节奏游标练习。';
        return;
      }
      const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
      const usVoice = voices.find((v) => /en[-_]US/i.test(v.lang));
      if (voices.length && !usVoice) {
        speechStatus.textContent = '未检测到本地 en-US 语音库，避免用非美音代替示范；请使用游标稳速跟读。';
        return;
      }
      synth.cancel();
      const utterance = new Utterance(currentEntry.text);
      utterance.lang = 'en-US';
      if (usVoice) utterance.voice = usVoice;
      utterance.rate = flowMode === 'slow' ? 0.78 : Math.max(0.7, Math.min(1.15, (Number(wpmInput.value) || 115) / 135));
      speechStatus.textContent = usVoice ? `正在以本地语音（${usVoice.name}）示范…` : '已请求浏览器 en-US 朗读（若无声音请检查系统语音包）。';
      utterance.onend = () => { speechStatus.textContent = '示范结束，可按慢速意群再试一遍。'; };
      utterance.onerror = () => { speechStatus.textContent = '浏览器语音播放失败，可继续使用无声节奏游标。'; };
      synth.speak(utterance);
    }

    catSelect.addEventListener('change', () => {
      populateSentenceOptions();
      startSentence(filteredSentences()[0] || sentences[0]);
      sentSelect.value = currentEntry.id;
    });

    sentSelect.addEventListener('change', () => {
      const found = sentences.find((item) => item.id === sentSelect.value);
      if (found) startSentence(found);
    });

    blind.addEventListener('change', () => {
      revealed = false;
      renderSentence();
    });
    reveal.addEventListener('click', () => {
      revealed = !revealed;
      renderSentence();
    });

    root.querySelectorAll('[data-flow]').forEach((btn) => {
      btn.addEventListener('click', () => {
        flowMode = btn.dataset.flow;
        root.querySelectorAll('[data-flow]').forEach((b) => {
          const on = b.dataset.flow === flowMode;
          b.classList.toggle('primary', on);
          b.setAttribute('aria-pressed', String(on));
        });
        reset();
        renderSentence();
      });
    });

    wpmInput.addEventListener('input', () => {
      wpmOut.textContent = wpmInput.value;
      rebuildTimeline();
    });

    playBtn.addEventListener('click', toggle);
    find('[data-reset]').addEventListener('click', reset);
    find('[data-speak]').addEventListener('click', speakSentence);

    find('[data-analyze]').addEventListener('click', () => {
      const text = customBox.value.trim();
      if (!text) {
        savedStatus.textContent = '请先输入一句英文，再点击解析。';
        return;
      }
      savedStatus.textContent = '';
      analyzeCustom(text);
    });

    saveButton.addEventListener('click', () => {
      if (isCustom) updateSavedSentences(currentEntry.text);
    });
    savedSelect.addEventListener('change', () => {
      const text = savedSelect.value;
      savedStatus.textContent = '';
      removeButton.disabled = !text;
      if (text) {
        customBox.value = text;
        analyzeCustom(text);
      }
    });
    removeButton.addEventListener('click', () => {
      if (savedSelect.value) updateSavedSentences(savedSelect.value, true);
    });

    find('[data-use-corpus]').addEventListener('click', () => {
      const found = sentences.find((item) => item.id === sentSelect.value) || sentences[0];
      startSentence(found);
    });

    find('[data-add]').addEventListener('click', () => {
      const phen = (currentEntry.phenomena || [])[activePhenomenon];
      services.addCardToDeck({
        target: phen ? phen.span : currentEntry.text,
        ipa: currentEntry.dictionaryIpa || (phen ? phen.fromIpa : ''),
        connected: currentEntry.connectedIpa || (phen ? phen.toIpa : ''),
        cue: phen ? `${phen.environmentZh} ${phen.optionalityZh}` : '按意群停顿，保持稳定语速。',
        example: currentEntry.text,
        tag: phen ? (typeLabels[phen.type] || '连读') : '意群'
      });
    });

    populateSentenceOptions();
    try {
      showSavedSentences(readSavedSentences(globalThis.localStorage));
    } catch {
      showSavedSentences([]);
    }
    renderSentence();

    return {
      activate() { renderSentence(); },
      deactivate() {
        stopCursor();
        if (globalThis.speechSynthesis?.speaking) globalThis.speechSynthesis.cancel();
      },
      toggle,
      reset
    };
  }

  const api = { mount };
  studio.connectedLab = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
