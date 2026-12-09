(function () {
  'use strict';
  const studio = globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};

  function mount(root, services) {
    const { vowels, minimalPairs, formantDistanceBark } = studio.formants;
    const { palette, createCanvas, pointerPosition, drawArrow, drawLine } = studio.canvasUtils;
    const synth = studio.formants.createSynthesizer();
    root.innerHTML = `<div class="intro"><h2>元音四边图与最小对立词</h2><p>从舌位、唇形和共振峰入手，听辨通用美音元音。</p></div>
      <div class="grid"><div class="panel"><canvas aria-label="F2 与 F1 元音图；也可用右侧列表选择"></canvas><p class="hint">前 ← F₂（Hz，高值在左）→ 后；高舌位到低舌位对应 F₁ 从低到高。箭头表示双元音滑动。</p></div>
      <div class="panel"><label>选择元音 <select data-vowel></select></label><h3 class="ipa" data-title></h3><p class="metric" data-hz></p><p data-cue></p><p class="hint" data-contrast></p>
      <div class="row"><button class="primary" data-play>播放元音</button><button data-pair>对比朗读</button><button data-add>加入复习卡</button></div><small data-audio aria-live="polite"></small></div></div>
      <div class="panel stack"><h3>耳力听辨自测</h3><p class="hint">听合成元音，再选它对应的最小对立词。合成只演示元音核，不朗读完整单词。</p><div class="row"><button data-quiz>出题</button><button data-replay disabled>重听</button><span class="row" data-answers></span></div><p data-score aria-live="polite"></p></div>`;
    const find = (selector) => root.querySelector(selector);
    const select = find('[data-vowel]');
    const statuses = find('[data-audio]');
    const answers = find('[data-answers]');
    let selected = vowels[0];
    let question = null;
    let correct = 0;
    let attempts = 0;
    let nodes = [];
    let playbackVersion = 0;
    let playing = false;
    for (const vowel of vowels) select.add(new Option(`/${vowel.ipa}/ · ${vowel.example}`, vowel.id));
    const pairFor = () => minimalPairs.find((pair) => pair.id === selected.minimalPair)
      || minimalPairs.find((pair) => [pair.firstVowel, pair.secondVowel].includes(selected.id));
    const pairVowels = (pair) => [pair.firstVowel, pair.secondVowel].map((id) => vowels.find((vowel) => vowel.id === id));
    const canvas = find('canvas');
    function draw({ ctx, width, height }) {
      nodes = [];
      if (width < 80 || height < 80) return;
      ctx.clearRect(0, 0, width, height);
      const point = (f1, f2) => ({ x: 43 + (2800 - f2) / 2200 * (width - 65), y: 20 + (f1 - 200) / 715 * (height - 56) });
      ctx.font = '11px system-ui';
      for (const f2 of [2500, 2000, 1500, 1000]) {
        const start = point(200, f2);
        const end = point(915, f2);
        drawLine(ctx, start, end, palette.border);
        ctx.fillStyle = palette.muted;
        ctx.fillText(f2, end.x - 13, height - 12);
      }
      for (const f1 of [300, 500, 700, 900]) {
        const start = point(f1, 2800);
        drawLine(ctx, start, point(f1, 600), palette.border);
        ctx.fillStyle = palette.muted;
        ctx.fillText(f1, 10, start.y + 4);
      }
      const corners = [point(250, 2500), point(250, 850), point(780, 1040), point(810, 1750)];
      corners.forEach((corner, index) => drawLine(ctx, corner, corners[(index + 1) % corners.length], palette.muted));
      const pair = pairFor();
      const highlighted = pair ? pairVowels(pair) : [selected];
      if (pair) {
        const [first, second] = highlighted;
        ctx.setLineDash([5, 4]);
        drawLine(ctx, point(first.f1, first.f2), point(second.f1, second.f2), palette.amber, 2);
        ctx.setLineDash([]);
      }
      for (const vowel of vowels) {
        const position = point(vowel.f1, vowel.f2);
        nodes.push({ vowel, ...position });
        if (vowel.endF1) drawArrow(ctx, position, point(vowel.endF1, vowel.endF2), vowel === selected ? palette.amber : palette.sky);
      }
      nodes.sort((left, right) => Number(highlighted.includes(left.vowel)) - Number(highlighted.includes(right.vowel)));
      ctx.font = '14px system-ui';
      for (const node of nodes) {
        const active = highlighted.includes(node.vowel);
        ctx.fillStyle = active ? palette.amber : node.vowel.endF1 ? palette.sky : palette.sage;
        ctx.beginPath(); ctx.arc(node.x, node.y, active ? 6 : 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillText(node.vowel.ipa, node.x + 6, node.y + (node.vowel.endF1 ? 13 : -5));
      }
    }
    const graph = createCanvas(canvas, draw);
    function show() {
      select.value = selected.id;
      find('[data-title]').textContent = `/${selected.ipa}/ · ${selected.example}`;
      find('[data-hz]').textContent = `F₁ ${selected.f1} · F₂ ${selected.f2} · F₃ ${selected.f3} Hz${selected.endF1 ? ` → ${selected.endF1} / ${selected.endF2} / ${selected.endF3} Hz` : ''}`;
      find('[data-cue]').textContent = `${selected.height} · ${selected.backness} · ${selected.rounded ? '圆唇' : '不圆唇'}：${selected.cueZh}`;
      const pair = pairFor();
      const distance = pair ? formantDistanceBark(...pairVowels(pair)).toFixed(2) : '';
      find('[data-contrast]').textContent = `${selected.contrastNoteZh}${pair ? ` ${pair.first} ${pair.firstIpa} ↔ ${pair.second} ${pair.secondIpa} · Bark 距离 ${distance} Bark` : ''}`;
      find('[data-pair]').disabled = !pair;
      draw(graph);
    }
    async function play(callback, duration) {
      const version = ++playbackVersion;
      playing = true;
      const result = await callback();
      if (version !== playbackVersion) return false;
      statuses.textContent = result.played ? '' : `无法播放：${result.reason}`;
      if (!result.played) playing = false;
      else setTimeout(() => { if (version === playbackVersion) playing = false; }, duration);
      return result.played;
    }
    function stop() { playbackVersion++; playing = false; synth.stop(); }
    function playSelected() { return play(() => synth.playVowel(selected.id), 850); }
    select.addEventListener('change', () => { selected = vowels.find((vowel) => vowel.id === select.value); show(); playSelected(); });
    canvas.addEventListener('click', (event) => {
      const position = pointerPosition(canvas, event);
      const nearest = nodes.map((node) => ({ node, distance: Math.hypot(node.x - position.x, node.y - position.y) })).sort((left, right) => left.distance - right.distance)[0];
      if (nearest && nearest.distance < 19) { selected = nearest.node.vowel; show(); playSelected(); }
    });
    find('[data-play]').onclick = playSelected;
    find('[data-pair]').onclick = () => play(() => synth.playPair(pairFor().id), 1900);
    find('[data-add]').onclick = () => {
      const pair = pairFor();
      const matching = pair && [pair.firstVowel, pair.secondVowel].includes(selected.id);
      services.addCardToDeck({ target: matching ? `${pair.first} / ${pair.second}` : selected.example, ipa: matching ? `${pair.firstIpa} ↔ ${pair.secondIpa}` : `/${selected.ipa}/`, cue: `${selected.cueZh} ${selected.contrastNoteZh}`, example: selected.example, tag: '元音' });
    };
    function score(message = '') { find('[data-score]').textContent = `${message}${attempts ? ` 本轮答对 ${correct}/${attempts}（${Math.round(100 * correct / attempts)}%）。` : ' 本轮尚未作答。'}`; }
    find('[data-quiz]').onclick = async () => {
      const pair = pairFor() || minimalPairs[0];
      const variants = [[pair.first, pair.firstIpa, pair.firstVowel], [pair.second, pair.secondIpa, pair.secondVowel]];
      const attempt = { variants, index: Math.random() < .5 ? 0 : 1 };
      question = attempt;
      answers.replaceChildren();
      find('[data-replay]').disabled = true;
      if (!await play(() => synth.playVowel(variants[attempt.index][2]), 850) || question !== attempt) return;
      find('[data-replay]').disabled = false;
      variants.forEach(([word, ipa], index) => {
        const button = document.createElement('button');
        button.textContent = `${word} ${ipa}`;
        button.onclick = () => {
          attempts++; correct += Number(index === attempt.index);
          for (const choice of answers.children) choice.disabled = true;
          score(`${index === attempt.index ? '听对了。' : '再比较一下。'}答案：${variants[attempt.index][0]} ${variants[attempt.index][1]}。`);
        };
        answers.append(button);
      });
    };
    find('[data-replay]').onclick = () => { if (question) play(() => synth.playVowel(question.variants[question.index][2]), 850); };
    show(); score();
    return { activate: () => graph.resize(), deactivate: stop, toggle: () => playing ? stop() : playSelected(), reset: () => { stop(); question = null; correct = attempts = 0; selected = vowels[0]; answers.replaceChildren(); find('[data-replay]').disabled = true; statuses.textContent = ''; show(); score(); } };
  }

  const api = { mount };
  studio.vowelLab = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
