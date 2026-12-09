(function (root) {
  'use strict';

  const channels = [
    { key: 'rain', name: '雨声', icon: 'rain', color: '#74C69D', description: '细密雨滴落下，铺开一层柔和的底噪。', defaultGain: 0.65 },
    { key: 'fireplace', name: '壁炉', icon: 'fire', color: '#E9C46A', description: '低沉的火声里，偶尔跳出一两声轻响。', defaultGain: 0.60 },
    { key: 'wind', name: '风声', icon: 'wind', color: '#7CC6FE', description: '微风缓缓掠过，给声景留一点呼吸。', defaultGain: 0.35 },
    { key: 'binaural', name: '双耳节拍', icon: 'headphones', color: '#AE9ACD', description: '左右耳播放不同频率，可切换 10 Hz 或 40 Hz。', defaultGain: 0.35 }
  ];
  const presets = {
    rain: { gains: [0.65, 0, 0.18, 0], mode: 'gamma' },
    fire: { gains: [0, 0.68, 0.12, 0], mode: 'gamma' },
    alpha: { gains: [0.20, 0, 0.25, 0.45], mode: 'alpha' }
  };

  function mount(doc, services) {
    const { soundscape, canvasUtils } = root.FocusSanctuary;
    const mixer = services.mixer || soundscape.createMixer();
    const { on, toast } = services;
    const byId = (id) => doc.getElementById(id);
    const grid = byId('channel-grid');
    const master = byId('master-mute');
    const timerSound = byId('timer-sound');
    const quickStatus = byId('quick-sound-status');
    const presetsButtons = [...doc.querySelectorAll('[data-preset-name], [data-quick-preset]')];
    const controls = [];
    let selectedPreset = 'rain';
    let pendingStart = null;
    let visible = false;
    let frame = null;
    let destroyed = false;

    function element(tag, className, text) {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    }

    function draw({ ctx, width, height }) {
      if (!ctx || !width) return;
      const snapshot = mixer.getSnapshot();
      const data = snapshot.playing && !snapshot.muted ? mixer.getFrequencyData() : null;
      const bars = 72;
      const step = width / bars;
      const center = height * 0.46;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#2b4135';
      ctx.fillRect(0, center, width, 1);
      for (let i = 0; i < bars; i += 1) {
        const sample = data?.[Math.floor(i * data.length / bars)] || 0;
        const amplitude = 2 + sample / 255 * height * 0.34;
        ctx.fillStyle = sample ? canvasUtils.palette.sage : '#3b5849';
        ctx.fillRect(i * step + step * 0.2, center - amplitude, step * 0.6, amplitude * 2);
      }
    }

    const view = canvasUtils.createCanvas(byId('sound-canvas'), draw);

    function animate() {
      frame = null;
      const { playing, muted } = mixer.getSnapshot();
      if (!visible || !playing || muted || !root.requestAnimationFrame) return;
      draw(view);
      frame = root.requestAnimationFrame(animate);
    }

    function sync() {
      if (destroyed) return;
      const { gains, playing, muted, binauralMode, isSupported } = mixer.getSnapshot();
      const audible = playing && !muted;
      const label = muted ? '取消静音' : (playing ? '静音声景' : '开启声景');
      const message = !isSupported ? '当前浏览器无法播放声景' : (muted ? '声景已静音' : (playing ? '声景播放中' : '声景待开启'));
      master.setAttribute('aria-pressed', String(audible));
      timerSound.setAttribute('aria-pressed', String(audible));
      timerSound.setAttribute('aria-label', label);
      byId('mute-label').textContent = label;
      byId('audio-status').textContent = message;
      quickStatus.replaceChildren(element('i', 'live-dot'), ' ' + message);
      controls.forEach(({ key, toggle, range, output, beat }) => {
        const percent = String(Math.round(gains[key] * 100));
        toggle.setAttribute('aria-pressed', String(gains[key] > 0));
        range.value = percent;
        output.value = percent + '%';
        if (beat) beat.value = binauralMode;
      });
      presetsButtons.forEach((button) => {
        const active = (button.dataset.presetName || button.dataset.quickPreset) === selectedPreset;
        button.classList.toggle('selected', active);
        button.setAttribute('aria-pressed', String(active));
      });
      if (visible) draw(view);
      if (visible && audible && frame === null) animate();
    }

    function start() {
      if (mixer.getSnapshot().playing) return Promise.resolve(true);
      if (!pendingStart) {
        pendingStart = mixer.start().then((started) => {
          pendingStart = null;
          if (!destroyed) {
            sync();
            if (!started) toast('当前环境无法开启声景');
          }
          return started;
        });
      }
      return pendingStart;
    }

    function toggleMute() {
      const { playing, muted } = mixer.getSnapshot();
      if (playing || pendingStart || muted) mixer.setMuted(!muted);
      sync();
      if (!mixer.getSnapshot().muted) return start();
      return Promise.resolve(true);
    }

    function selectPreset(name) {
      const preset = presets[name];
      if (!preset) return;
      selectedPreset = name;
      controls.forEach(({ key }, index) => mixer.setChannelGain(key, preset.gains[index]));
      mixer.setBinauralMode(preset.mode);
      mixer.setMuted(false);
      sync();
      return start();
    }

    channels.forEach(({ key, name, color, icon, description, defaultGain }) => {
      const card = element('article', 'card channel-card');
      card.dataset.channel = key;
      card.style.setProperty('--channel-color', color);
      const top = element('div', 'channel-top');
      const graphic = element('span', 'channel-icon');
      graphic.innerHTML = '<svg aria-hidden="true"><use href="#i-' + icon + '"/></svg>';
      const toggle = element('button', 'channel-toggle');
      toggle.type = 'button';
      toggle.setAttribute('aria-label', name + '声道');
      top.append(graphic, toggle);

      const volume = element('label', 'channel-volume');
      const range = element('input');
      range.id = 'volume-' + key;
      range.type = 'range';
      range.min = '0';
      range.max = '100';
      range.step = '1';
      volume.htmlFor = range.id;
      const output = element('output');
      volume.append(element('span', '', name + '音量'), output);
      card.append(top, element('h3', '', name), element('p', '', description), volume, range);
      const beat = key === 'binaural' ? element('select', 'beat-select') : null;
      if (beat) {
        beat.setAttribute('aria-label', '双耳节拍频率');
        for (const [value, label] of [['gamma', '伽马 · 40 Hz'], ['alpha', '阿尔法 · 10 Hz']]) {
          const option = element('option', '', label);
          option.value = value;
          beat.append(option);
        }
        on(beat, 'change', () => {
          selectedPreset = null;
          mixer.setBinauralMode(beat.value);
          sync();
        });
        card.append(beat);
      }

      let previousGain = defaultGain;
      function setGain(value) {
        if (value > 0) previousGain = value;
        selectedPreset = null;
        mixer.setChannelGain(key, value);
        sync();
      }
      on(range, 'input', () => setGain(Number(range.value) / 100));
      on(toggle, 'click', () => {
        const current = mixer.getSnapshot().gains[key];
        if (current > 0) previousGain = current;
        setGain(current > 0 ? 0 : previousGain);
      });
      grid.append(card);
      controls.push({ key, toggle, range, output, beat });
    });

    on(master, 'click', toggleMute);
    on(timerSound, 'click', toggleMute);
    presetsButtons.forEach((button) => on(button, 'click', () => selectPreset(button.dataset.presetName || button.dataset.quickPreset)));
    sync();

    function hide() {
      visible = false;
      if (frame !== null) {
        root.cancelAnimationFrame(frame);
        frame = null;
      }
    }

    return {
      toggleMute,
      playChime: () => mixer.playChime(),
      show() { visible = true; view.resize(); sync(); },
      hide,
      destroy() {
        destroyed = true;
        hide();
        view.destroy();
        grid.replaceChildren();
        return mixer.destroy();
      }
    };
  }

  const api = { mount };
  root.FocusSanctuary = root.FocusSanctuary || {};
  root.FocusSanctuary.soundLab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
