(function () {
  'use strict';
  const studio = globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};

  const demoPresets = [
    {
      id: 'statement',
      label: '陈述句降调（I finished the draft.）',
      note: '语句末尾基频平缓下降，收尾不抢速。',
      sampleRate: 24000,
      durationSec: 1.65,
      times: [0.18, 0.44, 0.72, 0.98, 1.32],
      f0: (t) => 172 - 42 * (t / 1.65) + 12 * Math.exp(-(((t - 0.44) / 0.14) ** 2))
    },
    {
      id: 'question',
      label: '一般疑问句升调（Did you get it?）',
      note: '句尾核心词从中低音位明显向上滑升。',
      sampleRate: 24000,
      durationSec: 1.4,
      times: [0.18, 0.42, 0.72, 1.05],
      f0: (t) => 136 + (t > 0.68 ? 92 * ((t - 0.68) / 0.72) ** 1.35 : -8 * t)
    },
    {
      id: 'rushed',
      label: '稳速 vs 句尾加速对照（CV 波动演示）',
      note: '前段音节间距均匀，后半段明显变密——可用于训练发现句尾抢读。',
      sampleRate: 24000,
      durationSec: 1.9,
      times: [0.2, 0.56, 0.92, 1.24, 1.42, 1.56, 1.69],
      f0: (t) => 155 + 15 * Math.sin(4 * t) - 20 * (t / 1.9)
    }
  ];

  function mount(root) {
    const dsp = studio.dsp;
    const { palette, createCanvas, format, drawLine } = studio.canvasUtils;
    const synth = studio.formants.createSynthesizer();

    root.innerHTML = `<div class="intro"><h2>实时音高与语速镜</h2><p>通过 YIN 基频检测与音节核能量包络观察客观语调和节奏。支持离线合成示范，也支持麦克风录音回放。</p></div>
      <div class="grid">
        <div class="panel">
          <canvas class="mirror-canvas" aria-label="波形包络与基频 F0 语调曲线"></canvas>
          <p class="hint">上方：归一化波形与音节核峰值（橙点）；下方：YIN 基频曲线（半音，相对 100 Hz）。</p>
          <small class="hint" data-status aria-live="polite"></small>
        </div>
        <div class="panel">
          <h3>离线合成示范（无需麦克风）</h3>
          <label>选择声学示范<select data-demo></select></label>
          <label>目标语调参考线<select data-target>
            <option value="none">无参考线</option>
            <option value="statement">陈述句降调模板</option>
            <option value="question">一般疑问句升调模板</option>
            <option value="steady">平稳语流区间</option>
          </select></label>
          <p class="hint">虚线为形状练习参考（相对 100 Hz 的半音）；按当前窗口时长对齐，不代表唯一正确语调。平稳区间为中心 ±1 st。</p>
          <label><input type="checkbox" data-slow-replay> 0.75× 慢速回放</label>
          <div class="row">
            <button type="button" class="primary" data-run-demo>运行示范并分析</button>
            <button type="button" data-replay-demo disabled>回放当前信号</button>
          </div>
          <p class="hint" data-demo-note></p>
          <div class="panel stack">
            <h3>麦克风实时跟读</h3>
            <div class="row">
              <button type="button" data-mic>开始录音</button>
              <button type="button" data-stop-mic disabled>停止</button>
              <button type="button" data-replay-mic disabled>回放录音</button>
              <button type="button" data-reset>清空</button>
            </div>
            <small class="hint">仅在本地内存处理声音并实时测量物理参数，不会上传或评分；切换页面或停止时立即释放麦克风。</small>
          </div>
          <div class="stats">
            <div><span>中位基频</span><strong data-median>—</strong></div>
            <div><span>音高跨度</span><strong data-range>—</strong></div>
            <div><span>语速估算</span><strong data-rate>—</strong></div>
            <div><span>节奏波动 CV</span><strong data-cv>—</strong></div>
          </div>
        </div>
      </div>`;

    const find = (sel) => root.querySelector(sel);
    const canvas = find('canvas');
    const demoSelect = find('[data-demo]');
    const targetSelect = find('[data-target]');
    const demoNote = find('[data-demo-note]');
    const statusEl = find('[data-status]');
    const replayDemoBtn = find('[data-replay-demo]');
    const micBtn = find('[data-mic]');
    const stopMicBtn = find('[data-stop-mic]');
    const replayMicBtn = find('[data-replay-mic]');
    const slowReplay = find('[data-slow-replay]');
    const medianEl = find('[data-median]');
    const rangeEl = find('[data-range]');
    const rateEl = find('[data-rate]');
    const cvEl = find('[data-cv]');

    for (const preset of demoPresets) demoSelect.add(new Option(preset.label, preset.id));

    let currentSamples = null;
    let currentRate = 24000;
    let currentAnalysis = null;
    let demoSignal = null;
    let micSignal = null;
    let recordedChunks = [];
    let recordedRate = 44100;
    let mediaStream = null;
    let micContext = null;
    let micSource = null;
    let micAnalyser = null;
    let micBuffer = null;
    let micRaf = null;
    let lastMicDraw = 0;
    let liveWindow = [];
    let isRecording = false;
    let mode = 'demo';

    function draw({ ctx, width, height }) {
      if (width < 80 || height < 80) return;
      ctx.clearRect(0, 0, width, height);
      const midY = height * 0.44;
      drawLine(ctx, { x: 12, y: midY }, { x: width - 12, y: midY }, palette.border, 1);

      ctx.font = '11px system-ui';
      ctx.fillStyle = palette.muted;
      ctx.fillText('能量包络 & 音节核', 14, 18);
      ctx.fillText('基频 F₀ 曲线 (st)', 14, midY + 18);

      if (!currentAnalysis) {
        ctx.fillStyle = palette.muted;
        ctx.fillText('点击“运行示范并分析”或“开始录音”查看波形与语调轮廓', 14, height / 2);
        return;
      }

      const topRect = { x: 14, y: 26, w: width - 28, h: midY - 36 };
      const botRect = { x: 14, y: midY + 26, w: width - 28, h: height - midY - 40 };
      const env = currentAnalysis.envelope;
      const maxEnv = Math.max(0.05, ...env);

      if (env.length > 1) {
        ctx.beginPath();
        env.forEach((val, idx) => {
          const x = topRect.x + (idx / (env.length - 1)) * topRect.w;
          const y = topRect.y + topRect.h - (val / maxEnv) * topRect.h;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = palette.sky;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      const duration = currentSamples ? currentSamples.length / currentRate : Math.max(0.1, currentAnalysis.pitch.length * currentAnalysis.hopSec);
      for (const stamp of currentAnalysis.nuclei.timestamps) {
        const x = topRect.x + Math.min(1, stamp / duration) * topRect.w;
        drawLine(ctx, { x, y: topRect.y }, { x, y: topRect.y + topRect.h }, `${palette.amber}66`, 1);
        ctx.fillStyle = palette.amber;
        ctx.beginPath();
        ctx.arc(x, topRect.y + 6, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const contour = dsp.smoothPitchContour(currentAnalysis.pitch);
      const stValues = contour.map((p) => p.semitones).filter(Number.isFinite);
      const center = currentAnalysis.summary.medianHz ? dsp.hzToSemitones(currentAnalysis.summary.medianHz, currentAnalysis.refHz) : 7;
      const target = Array.from({ length: 65 }, (_, index) => {
        const t = index / 64;
        return center + (targetSelect.value === 'statement' ? 3 - 6 * t : targetSelect.value === 'question' ? -2 + 7 * Math.max(0, (t - 0.55) / 0.45) : 0);
      });
      if (targetSelect.value !== 'none') stValues.push(...target.map(v => v - 1), ...target.map(v => v + 1));
      const minSt = stValues.length ? Math.min(...stValues) - 2 : -4;
      const maxSt = stValues.length ? Math.max(...stValues) + 2 : 14;
      const spanSt = Math.max(6, maxSt - minSt);

      if (targetSelect.value !== 'none') {
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = palette.amber;
        ctx.lineWidth = 1.5;
        for (const offset of targetSelect.value === 'steady' ? [-1, 1] : [0]) {
          ctx.beginPath();
          target.forEach((value, index) => {
            const x = botRect.x + index / (target.length - 1) * botRect.w;
            const y = botRect.y + botRect.h - (value + offset - minSt) / spanSt * botRect.h;
            if (index === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      ctx.strokeStyle = palette.sage;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      let drawing = false;
      contour.forEach((pt, idx) => {
        if (pt.semitones === null || !Number.isFinite(pt.semitones)) {
          drawing = false;
          return;
        }
        const x = botRect.x + (currentAnalysis.pitch.length > 1 ? idx / (currentAnalysis.pitch.length - 1) : 0) * botRect.w;
        const y = botRect.y + botRect.h - ((pt.semitones - minSt) / spanSt) * botRect.h;
        if (!drawing) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        drawing = true;
      });
      ctx.stroke();
    }

    const screen = createCanvas(canvas, draw);

    function updateStats() {
      if (!currentAnalysis) {
        medianEl.textContent = '—';
        rangeEl.textContent = '—';
        rateEl.textContent = '—';
        cvEl.textContent = '—';
        return;
      }
      const { summary } = currentAnalysis;
      medianEl.textContent = summary.medianHz ? `${format(summary.medianHz, 1)} Hz` : '—';
      rangeEl.textContent = summary.rangeSemitones !== null ? `${format(summary.rangeSemitones, 1)} st` : '—';
      rateEl.textContent = summary.syllablesPerSec > 0
        ? `${format(summary.syllablesPerSec, 1)} /s · ${Math.round(summary.estimatedWpm)} WPM`
        : '—';
      cvEl.textContent = summary.paceCv !== null ? `${format(summary.paceCv * 100, 1)}%` : '—';
    }

    function playSignal({ samples, sampleRate }) {
      return synth.playSamples(samples, sampleRate, { playbackRate: slowReplay.checked ? 0.75 : 1.0 });
    }

    function runDemo(playAudio = true) {
      stopMic();
      mode = 'demo';
      const preset = demoPresets.find((p) => p.id === demoSelect.value) || demoPresets[0];
      demoNote.textContent = preset.note;
      currentRate = preset.sampleRate;
      currentSamples = dsp.generateSyllableTrain(preset.times, preset.f0, preset.durationSec, preset.sampleRate);
      demoSignal = { samples: currentSamples, sampleRate: currentRate };
      currentAnalysis = dsp.analyzeSignal(currentSamples, currentRate);
      replayDemoBtn.disabled = false;
      updateStats();
      draw(screen);
      if (playAudio) {
        playSignal(demoSignal).then((res) => {
          statusEl.textContent = res.played ? `正在播放示范：${preset.label}` : `离线已分析轮廓（音频未播放：${res.reason}）`;
        });
      } else {
        statusEl.textContent = `已加载示范分析：${preset.label}`;
      }
    }

    function stopMic() {
      isRecording = false;
      if (micRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(micRaf);
      micRaf = null;
      if (micSource) { try { micSource.disconnect(); } catch {} micSource = null; }
      if (micAnalyser) { try { micAnalyser.disconnect(); } catch {} micAnalyser = null; }
      if (mediaStream) {
        for (const track of mediaStream.getTracks()) {
          try { track.stop(); } catch {}
        }
        mediaStream = null;
      }
      if (micContext) {
        try { micContext.close(); } catch {}
        micContext = null;
      }
      micBtn.disabled = false;
      stopMicBtn.disabled = true;
      if (recordedChunks.length) {
        const total = recordedChunks.reduce((sum, arr) => sum + arr.length, 0);
        const merged = new Float32Array(total);
        let offset = 0;
        for (const chunk of recordedChunks) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }
        recordedChunks = [];
        micSignal = { samples: merged, sampleRate: recordedRate };
        currentSamples = merged;
        currentRate = recordedRate;
        currentAnalysis = dsp.analyzeSignal(currentSamples, currentRate);
        replayMicBtn.disabled = false;
        updateStats();
        draw(screen);
      }
    }

    async function startMic() {
      if (isRecording) return;
      synth.stop();
      const media = globalThis.navigator?.mediaDevices;
      const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!media || typeof media.getUserMedia !== 'function' || typeof Ctx !== 'function') {
        statusEl.textContent = '当前环境不支持麦克风捕获（或浏览器禁止 file:// 下访问麦克风），可直接使用上方离线声学示范。';
        return;
      }
      try {
        mediaStream = await media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        micContext = new Ctx();
        if (micContext.state !== 'running') await micContext.resume();
        recordedRate = micContext.sampleRate || 44100;
        recordedChunks = [];
        micSignal = null;
        liveWindow = [];
        mode = 'mic';
        micSource = micContext.createMediaStreamSource(mediaStream);
        micAnalyser = micContext.createAnalyser();
        micAnalyser.fftSize = 2048;
        micSource.connect(micAnalyser);
        micBuffer = new Float32Array(micAnalyser.fftSize);
        isRecording = true;
        micBtn.disabled = true;
        stopMicBtn.disabled = false;
        replayMicBtn.disabled = true;
        statusEl.textContent = '正在实时拾音… 说完后点击“停止”查看完整统计与回放。';

        const pump = (ts) => {
          if (!isRecording || !micAnalyser) return;
          micAnalyser.getFloatTimeDomainData(micBuffer);
          const copy = new Float32Array(micBuffer);
          recordedChunks.push(copy);
          liveWindow.push(copy);
          if (liveWindow.length > 45) liveWindow.shift();
          if (ts - lastMicDraw > 90) {
            lastMicDraw = ts;
            const total = liveWindow.reduce((sum, c) => sum + c.length, 0);
            const buf = new Float32Array(total);
            let off = 0;
            for (const c of liveWindow) { buf.set(c, off); off += c.length; }
            currentSamples = buf;
            currentRate = recordedRate;
            currentAnalysis = dsp.analyzeSignal(buf, recordedRate);
            updateStats();
            draw(screen);
          }
          if (typeof requestAnimationFrame === 'function') micRaf = requestAnimationFrame(pump);
        };
        if (typeof requestAnimationFrame === 'function') micRaf = requestAnimationFrame(pump);
      } catch {
        stopMic();
        statusEl.textContent = '未能获取麦克风权限，请检查浏览器的录音权限，或使用上方离线合成示范。';
      }
    }

    function reset() {
      stopMic();
      synth.stop();
      recordedChunks = [];
      demoSignal = micSignal = null;
      currentSamples = null;
      currentAnalysis = null;
      replayDemoBtn.disabled = true;
      replayMicBtn.disabled = true;
      statusEl.textContent = '';
      updateStats();
      draw(screen);
    }

    demoSelect.addEventListener('change', () => runDemo(false));
    targetSelect.addEventListener('change', () => draw(screen));
    find('[data-run-demo]').addEventListener('click', () => runDemo(true));
    replayDemoBtn.addEventListener('click', () => {
      if (demoSignal) playSignal(demoSignal);
    });
    micBtn.addEventListener('click', startMic);
    stopMicBtn.addEventListener('click', () => {
      stopMic();
      statusEl.textContent = '已停止录音并释放麦克风，可点击“回放录音”核对刚刚的语调。';
    });
    replayMicBtn.addEventListener('click', () => {
      if (micSignal) playSignal(micSignal);
    });
    find('[data-reset]').addEventListener('click', reset);

    demoNote.textContent = demoPresets[0].note;
    runDemo(false);

    return {
      activate() { screen.resize(); draw(screen); },
      deactivate() { stopMic(); synth.stop(); },
      toggle() {
        if (isRecording) stopMic();
        else if (mode === 'demo') runDemo(true);
      },
      reset
    };
  }

  const api = { mount, demoPresets };
  studio.mirrorLab = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
