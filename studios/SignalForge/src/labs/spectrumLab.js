(function (root) {
  'use strict';
  function createSpectrumLab() {
    const S = root.SignalForge, owner = S.scope(), doc = root.document;
    let time, spectrum, audio = null, oscillators = [], revision = 0;
    function stopAudio() { oscillators.forEach(o => { try { o.stop(); o.disconnect(); } catch (_) { /* already stopped */ } }); oscillators = []; if (audio) { const closing = audio.close(); if (closing && closing.catch) closing.catch(() => {}); audio = null; } S.label('audio-toggle', '▷ 试听双音'); }
    function draw() {
      if (!time || !spectrum) return;
      const f1 = +S.value('f1'), f2 = +S.value('f2'), a1 = +S.value('a1'), a2 = +S.value('a2'), snr = +S.value('snr'), type = S.value('window');
      ['f1', 'f2', 'a1', 'a2', 'snr'].forEach(id => S.label(id + '-value', S.value(id) + (id[0] === 'f' ? ' Hz' : id === 'snr' ? ' dB' : '')));
      const raw = S.synthesizeSignal({ length: 1024, sampleRate: 1024, f1, f2, a1, a2, noise: Math.hypot(a1, a2) / Math.sqrt(2) * 10 ** (-snr / 20) });
      const w = S.createWindow(type, 1024), gain = S.coherentGain(w), signal = S.applyWindow(raw, w);
      const transformed = S.fft(signal.map(v => v / gain), Array(1024).fill(0));
      S.grid(time, '加窗时域 / 前 250 ms'); S.line(time, signal.slice(0, 256), S.colors.blue, -2.5, 2.5); S.axes(time, '0 ms', '250 ms', '+2.5', '−2.5');
      S.grid(spectrum, '单边幅度 / dBFS · Δf = 1 Hz · 相干增益补偿');
      if (doc.getElementById('compare').checked) { const baseline = S.fft(raw.slice(), Array(1024).fill(0)); S.line(spectrum, S.magnitudeDb(baseline.re, baseline.im), S.colors.amber, -120, 6); }
      S.line(spectrum, S.magnitudeDb(transformed.re, transformed.im), S.colors.green, -120, 6); S.axes(spectrum, '0 Hz', '512 Hz', '+6', '−120');
      const widths = { rect: '2 Hz', hann: '4 Hz', hamming: '4 Hz', blackman: '6 Hz' }, sides = { rect: '−13 dB', hann: '−31 dB', hamming: '−43 dB', blackman: '−58 dB' };
      S.label('window-info', '主瓣零点间宽 ≈ ' + widths[type] + ' · 典型首旁瓣 ' + sides[type] + ' · 增益 ' + gain.toFixed(3));
      if (audio) oscillators.forEach((o, i) => { o.frequency.value = i ? f2 : f1; });
    }
    time = S.canvasSurface(doc.getElementById('spectrum-time'), owner, draw); spectrum = S.canvasSurface(doc.getElementById('spectrum-canvas'), owner, draw);
    S.bindControls(owner, ['f1', 'f2', 'a1', 'a2', 'snr', 'window', 'compare'], () => { revision++; if (audio) stopAudio(); draw(); });
    owner.on(doc.getElementById('audio-toggle'), 'click', async () => {
      if (audio) { stopAudio(); return; }
      const Audio = root.AudioContext || root.webkitAudioContext;
      if (!Audio) { S.label('audio-status', '当前浏览器不支持 Web Audio，图形实验仍可正常使用。'); return; }
      try {
        audio = new Audio(); const current = audio;
        const mix = audio.createGain(); mix.gain.value = 0.12; mix.connect(audio.destination);
        [1, 2].forEach(i => { const o = current.createOscillator(), g = current.createGain(); o.frequency.value = +S.value('f' + i); g.gain.value = +S.value('a' + i); o.connect(g); g.connect(mix); o.start(); oscillators.push(o); });
        await current.resume(); if (audio !== current) return;
        S.label('audio-toggle', '■ 停止试听'); S.label('audio-status', '正在播放纯净双音；改变参数将停止试听。');
      } catch (_) { stopAudio(); S.label('audio-status', '浏览器未能启动音频，请检查声音权限。'); }
    });
    function reset() { stopAudio(); Object.entries({ f1: 64.5, f2: 71, a1: 1, a2: 0.45, snr: 60, window: 'hann' }).forEach(([id, v]) => { doc.getElementById(id).value = String(v); }); doc.getElementById('compare').checked = true; draw(); }
    reset(); return { draw, reset, deactivate: stopAudio, destroy() { stopAudio(); owner.destroy(); }, get revision() { return revision; } };
  }
  const api = { createSpectrumLab };
  Object.assign(root.SignalForge = root.SignalForge || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
