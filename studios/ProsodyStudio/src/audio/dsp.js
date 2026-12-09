(function () {
  'use strict';
  globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};
  const rms = samples => Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / (samples.length || 1));
  function rmsEnvelope(samples, frameSize, hopSize) {
    if (!Number.isInteger(frameSize) || !Number.isInteger(hopSize) || frameSize < 1 || hopSize < 1) return [];
    const result = [];
    for (let offset = 0; offset < samples.length; offset += hopSize) {
      let energy = 0;
      const end = Math.min(samples.length, offset + frameSize);
      for (let index = offset; index < end; index++) energy += samples[index] ** 2;
      result.push(Math.sqrt(energy / (end - offset)));
    }
    return result;
  }
  const hzToSemitones = (hz, refHz = 100) => 12 * Math.log2(hz / refHz);
  const semitonesToHz = (st, refHz = 100) => refHz * 2 ** (st / 12);
  function detectPitchYIN(frame, sampleRate, options = {}) {
    const none = { frequency: null, confidence: 0, period: null };
    if (!frame || frame.length < 8 || !Number.isFinite(sampleRate) || sampleRate <= 0 || !Array.from(frame).every(Number.isFinite)) return none;
    const minLag = Math.max(2, Math.floor(sampleRate / (options.maxHz ?? 500)));
    const maxLag = Math.min(Math.ceil(sampleRate / (options.minHz ?? 65)), Math.floor(frame.length / 2) - 1);
    if (!Number.isFinite(sampleRate) || maxLag <= minLag) return none;
    const mean = frame.reduce((sum, value) => sum + value, 0) / frame.length;
    const variance = frame.reduce((sum, value) => sum + (value - mean) ** 2, 0) / frame.length;
    if (!(variance > (options.minRms ?? 0.003) ** 2)) return none;
    const curve = new Float64Array(maxLag + 1);
    curve[0] = 1;
    let cumulative = 0;
    for (let lag = 1; lag <= maxLag; lag++) {
      let diff = 0;
      for (let index = 0; index < frame.length - maxLag; index++) diff += (frame[index] - frame[index + lag]) ** 2;
      cumulative += diff;
      curve[lag] = cumulative ? lag * diff / cumulative : 1;
    }
    const cutoff = Math.min(options.threshold ?? 0.18, 1 - (options.minConfidence ?? 0.8));
    let best = minLag;
    while (best < maxLag && curve[best] >= cutoff) best++;
    if (curve[best] >= cutoff) return none;
    while (best < maxLag && curve[best + 1] < curve[best]) best++;
    const left = curve[best - 1], center = curve[best], right = curve[best + 1];
    const curvature = left + right - 2 * center;
    const period = curvature > 0 ? best + Math.max(-0.5, Math.min(0.5, (left - right) / (2 * curvature))) : best;
    return { frequency: sampleRate / period, confidence: 1 - center, period };
  }
  function detectSyllableNuclei(samples, sampleRate, options = {}) {
    const frame = Math.max(1, Math.round(sampleRate * 0.025));
    const hop = Math.max(1, Math.round(sampleRate * 0.01));
    const raw = rmsEnvelope(samples, frame, hop);
    const smoothed = raw.map((value, index) => ((raw[index - 1] ?? 0) + 2 * value + (raw[index + 1] ?? 0)) / 4);
    const levels = smoothed.slice().sort((left, right) => left - right);
    const floor = levels[Math.floor(levels.length * 0.2)] ?? 0;
    const peak = levels.at(-1) ?? 0;
    const threshold = Math.max(options.minRms ?? 0.008, floor * 1.16, floor + (peak - floor) * 0.16);
    const picks = [];
    const gap = options.minGapSec ?? 0.09;
    for (let index = 0; index < smoothed.length; index++) {
      const value = smoothed[index];
      if (value < threshold || value <= (smoothed[index - 1] ?? 0) || value < (smoothed[index + 1] ?? 0)) continue;
      const time = (index * hop + frame / 2) / sampleRate;
      const prior = picks.at(-1);
      if (!prior || time - prior.time >= gap) picks.push({ time, value });
      else if (value > prior.value) picks[picks.length - 1] = { time, value };
    }
    const timestamps = picks.map(peak => peak.time);
    const intervals = timestamps.slice(1).map((time, index) => time - timestamps[index]);
    const mean = intervals.reduce((sum, interval) => sum + interval, 0) / (intervals.length || 1);
    const paceCv = intervals.length >= 2 ? Math.sqrt(intervals.reduce((sum, interval) => sum + (interval - mean) ** 2, 0) / intervals.length) / mean : null;
    const syllablesPerSec = samples.length ? timestamps.length * sampleRate / samples.length : 0;
    return { count: timestamps.length, timestamps, intervals, syllablesPerSec, estimatedWpm: syllablesPerSec * 40, paceCv };
  }
  // Median filtering in semitones removes isolated octave errors without filling silence.
  // Accept either semitone values or analysis points; never mutate the input.
  function smoothPitchContour(points, windowSize = 3) {
    const radius = Math.floor((Number.isFinite(windowSize) ? Math.max(1, windowSize) : 3) / 2);
    const valueOf = point => point && typeof point === 'object' ? point.semitones : point;
    return points.map((point, index) => {
      const value = valueOf(point);
      const object = point && typeof point === 'object';
      if (!Number.isFinite(value)) return object ? { ...point, semitones: null, frequency: null } : null;
      const neighbors = points.slice(Math.max(0, index - radius), index + radius + 1).map(valueOf).filter(Number.isFinite).sort((a, b) => a - b);
      const median = (neighbors[Math.floor((neighbors.length - 1) / 2)] + neighbors[Math.floor(neighbors.length / 2)]) / 2;
      if (!object) return median;
      return { ...point, semitones: median, ...(Number.isFinite(point.frequency) ? { frequency: point.frequency * 2 ** ((median - value) / 12) } : {}) };
    });
  }
  function analyzeSignal(samples, sampleRate, refHz = 100) {
    sampleRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 24000;
    refHz = Number.isFinite(refHz) && refHz > 0 ? refHz : 100;
    samples = Float32Array.from(samples ?? [], value => Number.isFinite(value) ? value : 0);
    const frameSize = Math.round(sampleRate * 0.046), hopSize = Math.round(sampleRate * 0.02);
    const envelope = rmsEnvelope(samples, frameSize, hopSize);
    const pitch = [];
    const stride = Math.max(1, Math.floor(sampleRate / 11000));
    for (let offset = 0; offset + frameSize <= samples.length && hopSize > 0; offset += hopSize) {
      const frame = new Float32Array(Math.floor(frameSize / stride));
      for (let index = 0; index < frame.length; index++) {
        for (let tap = 0; tap < stride; tap++) frame[index] += samples[offset + index * stride + tap] / stride;
      }
      const result = detectPitchYIN(frame, sampleRate / stride);
      pitch.push({ ...result, time: (offset + frameSize / 2) / sampleRate, semitones: result.frequency ? hzToSemitones(result.frequency, refHz) : null });
    }
    const nuclei = detectSyllableNuclei(samples, sampleRate);
    const ordered = pitch.map(point => point.frequency).filter(Boolean).sort((left, right) => left - right);
    const count = ordered.length, minHz = ordered[0] ?? null, maxHz = ordered.at(-1) ?? null;
    const medianHz = count ? (ordered[Math.floor((count - 1) / 2)] + ordered[Math.floor(count / 2)]) / 2 : null;
    const summary = { voicedFrames: count, medianHz, minHz, maxHz, rangeSemitones: count ? hzToSemitones(maxHz, minHz) : null, syllablesPerSec: nuclei.syllablesPerSec, estimatedWpm: nuclei.estimatedWpm, paceCv: nuclei.paceCv };
    return { pitch, envelope, nuclei, summary, hopSec: hopSize / sampleRate, frameSec: frameSize / sampleRate, refHz };
  }
  function generateSine(freq, durationSec, sampleRate) {
    return Float32Array.from({ length: Math.round(durationSec * sampleRate) }, (_, index) => Math.sin(2 * Math.PI * freq * index / sampleRate));
  }
  function generateHarmonicContour(f0Fn, durationSec, sampleRate, harmonics = 5) {
    let phase = 0;
    return Float32Array.from({ length: Math.round(durationSec * sampleRate) }, (_, index) => {
      const freq = f0Fn(index / sampleRate);
      if (!(freq > 0)) return 0;
      phase = (phase + 2 * Math.PI * freq / sampleRate) % (2 * Math.PI);
      let sample = 0;
      for (let harmonic = 1; harmonic <= harmonics && harmonic * freq < sampleRate / 2; harmonic++) sample += Math.sin(harmonic * phase) / harmonic;
      return 0.42 * sample;
    });
  }
  function generateSyllableTrain(syllableTimes, f0Fn, durationSec, sampleRate) {
    const carrier = generateHarmonicContour(f0Fn, durationSec, sampleRate);
    const centers = syllableTimes.slice().sort((left, right) => left - right);
    let cursor = 0;
    return carrier.map((sample, index) => {
      const time = index / sampleRate;
      while (cursor + 1 < centers.length && Math.abs(time - centers[cursor + 1]) < Math.abs(time - centers[cursor])) cursor++;
      const distance = Math.abs(time - (centers[cursor] ?? Infinity));
      return distance < 0.077 ? sample * (1 + Math.cos(Math.PI * distance / 0.077)) / 2 : 0;
    });
  }
  const api = { rms, rmsEnvelope, hzToSemitones, semitonesToHz, detectPitchYIN, detectSyllableNuclei, analyzeSignal, smoothPitchContour, generateSine, generateHarmonicContour, generateSyllableTrain };
  globalThis.ProsodyStudio.dsp = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
