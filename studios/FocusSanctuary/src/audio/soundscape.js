(function (root) {
  'use strict';
  function seededRng(seed) { let value = seed >>> 0; return function () { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 4294967296; }; }
  function limit(n) { return Math.max(-1, Math.min(1, Number.isFinite(n) ? n : 0)); }
  function generatePinkNoise(length, rng) {
    const random = rng || seededRng(73), out = new Float32Array(length);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179; b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852; b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522; b5 = -0.7616 * b5 - white * 0.016898;
      out[i] = limit((b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11);
      b6 = white * 0.115926;
    }
    return out;
  }
  function generateBrownNoise(length, rng) {
    const random = rng || seededRng(47), out = new Float32Array(length); let last = 0;
    for (let i = 0; i < length; i += 1) { last = (last + (random() * 2 - 1) * 0.025) / 1.025; out[i] = limit(last * 3.5); }
    return out;
  }
  function generateRainBuffer(length, sampleRate, rng) {
    const random = rng || seededRng(113), out = new Float32Array(length);
    const rate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
    let low = 0, droplet = 0, frequency = 1000, phase = 0;
    for (let i = 0; i < length; i += 1) {
      const white = random() * 2 - 1;
      low += 0.16 * (white - low);
      if (random() < 16 / rate) { droplet = 0.35 + random() * 0.45; frequency = 800 + random() * 2200; phase = 0; }
      phase += 2 * Math.PI * frequency / rate; droplet *= Math.exp(-1 / (rate * 0.018));
      const mod = 0.8 + 0.2 * Math.sin(2 * Math.PI * i / (rate * 3.7));
      out[i] = limit((white - low * 0.7) * 0.32 * mod + Math.sin(phase) * droplet * 0.35);
    }
    return out;
  }
  function createMixer() {
    const AudioContextClass = root.AudioContext || root.webkitAudioContext;
    let context = null, master = null, analyser = null, channels = {}, muted = false, playing = false, destroyed = false;
    let mode = 'gamma';
    const gains = { rain: 0.65, fireplace: 0, wind: 0.18, binaural: 0 };
    const sources = [], nodes = [];
    function ramp(param, value) { if (!param || !context) return; param.setTargetAtTime(value, context.currentTime, 0.08); }
    function gain(value) { const node = context.createGain(); node.gain.value = value; nodes.push(node); return node; }
    function noiseSource(buffer, target) { const node = context.createBufferSource(); node.buffer = buffer; node.loop = true; node.connect(target); node.start(); sources.push(node); return node; }
    function bufferFrom(generator, seed) {
      const length = context.sampleRate * 8, buffer = context.createBuffer(2, length, context.sampleRate);
      for (let c = 0; c < 2; c += 1) {
        const random = seededRng(seed + c * 337);
        const data = generator === generateRainBuffer ? generator(length, context.sampleRate, random) : generator(length, random);
        // Match both ends smoothly so a looping procedural bed has no boundary click.
        const fade = Math.min(Math.round(context.sampleRate * 0.04), length / 2);
        for (let i = 0; i < fade; i += 1) { const t = i / fade; data[i] *= t; data[length - 1 - i] *= t; }
        buffer.getChannelData(c).set(data);
      }
      return buffer;
    }
    function filter(type, frequency, q) { const node = context.createBiquadFilter(); node.type = type; node.frequency.value = frequency; node.Q.value = q || 0.7; nodes.push(node); return node; }
    function oscillator(frequency, target, type) { const node = context.createOscillator(); node.type = type || 'sine'; node.frequency.value = frequency; node.connect(target); node.start(); sources.push(node); return node; }
    function init() {
      context = new AudioContextClass();
      master = gain(0); analyser = context.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.85; nodes.push(analyser);
      master.connect(analyser); analyser.connect(context.destination);
      Object.keys(gains).forEach(function (key) { channels[key] = { gain: gain(gains[key] * 0.7) }; channels[key].gain.connect(master); });
      const rainFilter = filter('lowpass', 6500); rainFilter.connect(channels.rain.gain);
      noiseSource(bufferFrom(generateRainBuffer, 113), rainFilter);
      const fireplaceFilter = filter('lowpass', 700); fireplaceFilter.connect(channels.fireplace.gain);
      noiseSource(bufferFrom(generateBrownNoise, 47), fireplaceFilter);
      const crackleBuffer = context.createBuffer(2, context.sampleRate * 8, context.sampleRate);
      for (let c = 0; c < 2; c += 1) { const data = crackleBuffer.getChannelData(c), random = seededRng(135 + c); let envelope = 0; for (let i = 0; i < data.length; i += 1) { if (random() < 5 / context.sampleRate) envelope = random() * 0.8; envelope *= 0.994; data[i] = (random() * 2 - 1) * envelope; } }
      const crackleGain = gain(0.28); crackleGain.connect(fireplaceFilter); noiseSource(crackleBuffer, crackleGain);
      const windFilter = filter('bandpass', 530, 0.6); windFilter.connect(channels.wind.gain); noiseSource(bufferFrom(generatePinkNoise, 83), windFilter);
      const sweep = gain(300); sweep.connect(windFilter.frequency); oscillator(0.065, sweep);
      const windLevel = gain(0.08); windLevel.connect(channels.wind.gain.gain); oscillator(0.09, windLevel);
      const merger = context.createChannelMerger(2); nodes.push(merger); merger.connect(channels.binaural.gain);
      const leftGain = gain(0.16), rightGain = gain(0.16); leftGain.connect(merger, 0, 0); rightGain.connect(merger, 0, 1);
      channels.binaural.left = oscillator(200, leftGain); channels.binaural.right = oscillator(mode === 'alpha' ? 210 : 240, rightGain);
    }
    async function start() {
      if (!AudioContextClass || destroyed) return false;
      try {
        if (!context) init();
        await context.resume();
        if (destroyed) return false;
        playing = context.state === 'running';
        ramp(master.gain, playing && !muted ? 0.55 : 0); return playing;
      } catch (_) {
        playing = false;
        if (master) ramp(master.gain, 0);
        return false;
      }
    }
    function stop() { playing = false; if (master) ramp(master.gain, 0); return true; }
    function setChannelGain(name, value) { if (!Object.prototype.hasOwnProperty.call(gains, name)) return false; const n = Number(value); gains[name] = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; if (channels[name]) ramp(channels[name].gain.gain, gains[name] * 0.7); return true; }
    function setBinauralMode(value) { mode = value === 'alpha' || Number(value) === 10 ? 'alpha' : 'gamma'; if (channels.binaural) ramp(channels.binaural.right.frequency, mode === 'alpha' ? 210 : 240); return mode; }
    function setMuted(value) { muted = !!value; if (master) ramp(master.gain, muted || !playing ? 0 : 0.55); return muted; }
    function getSnapshot() { return { isSupported: !!AudioContextClass, playing: playing, muted: muted, binauralMode: mode, gains: Object.assign({}, gains), contextState: context ? context.state : 'uninitialized' }; }
    function getFrequencyData() { if (!analyser) return null; const data = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(data); return data; }
    async function playChime() {
      if (!AudioContextClass || muted || destroyed) return false;
      try {
        if (!context) init();
        await context.resume();
        if (destroyed) return false;
        [523.25, 659.25, 783.99].forEach(function (frequency, i) {
          const bell = context.createOscillator(), envelope = context.createGain(), at = context.currentTime + i * 0.12;
          bell.frequency.value = frequency; envelope.gain.setValueAtTime(0, at); envelope.gain.linearRampToValueAtTime(0.055, at + 0.015); envelope.gain.exponentialRampToValueAtTime(0.0001, at + 1.8);
          bell.connect(envelope); envelope.connect(context.destination); bell.start(at); bell.stop(at + 1.9);
          bell.onended = function () { bell.disconnect(); envelope.disconnect(); };
        }); return true;
      } catch (_) { return false; }
    }
    function destroy() { destroyed = true; playing = false; sources.forEach(function (s) { try { s.stop(); s.disconnect(); } catch (_) { /* Already stopped. */ } }); nodes.forEach(function (n) { n.disconnect(); }); if (context) return context.close().catch(function () {}); }
    return { isSupported: !!AudioContextClass, start: start, stop: stop, setChannelGain: setChannelGain, setBinauralMode: setBinauralMode, setMuted: setMuted, getSnapshot: getSnapshot, getFrequencyData: getFrequencyData, playChime: playChime, destroy: destroy };
  }
  const api = { seededRng: seededRng, generatePinkNoise: generatePinkNoise, generateBrownNoise: generateBrownNoise, generateRainBuffer: generateRainBuffer, createMixer: createMixer };
  root.FocusSanctuary = root.FocusSanctuary || {};
  root.FocusSanctuary.soundscape = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})(globalThis);
