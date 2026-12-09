'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dsp = require('../src/audio/dsp.js');
const formants = require('../src/audio/formants.js');
const corpus = require('../src/linguistics/corpus.js');
const prosody = require('../src/linguistics/prosody.js');
const deck = require('../src/linguistics/deck.js');

function near(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≉ ${expected}（容差 ${tolerance}）`);
}

test('HTML 按正确顺序加载经典脚本且全部模块双模式暴露接口', () => {
  const base = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(base, 'styles.css'), 'utf8');
  for (const source of [html, css]) assert.doesNotMatch(source, /https?:\/\/|type\s*=\s*["']module["']/i);
  assert.match(html, /<a[^>]*href="\.\.\/RayStudioHub\/index\.html"[^>]*>← 工坊总门户<\/a>/);
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="favicon\.svg">/);
  const scripts = Array.from(html.matchAll(/<script defer src="(src\/[^"]+)"/g), (m) => m[1]);
  assert.equal(scripts.length, 11);

  const sandbox = {
    Math, Number, Array, Object, String, Boolean, Set, Map, Float32Array, Float64Array, Date, JSON,
    RangeError, TypeError, Error,
    ResizeObserver: class { observe() {} disconnect() {} },
    addEventListener() {},
    removeEventListener() {}
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const script of scripts) {
    const filename = path.join(base, script);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), ctx, { filename });
    const name = path.basename(script, '.js');
    assert.deepEqual(Object.keys(sandbox.ProsodyStudio[name]), Object.keys(require(filename)));
  }
});

test('DSP: YIN 基频检测准确识别谐波音高并拒绝静音与纯直流', () => {
  const sr = 24000;
  const sig150 = dsp.generateHarmonicContour(() => 150, 0.25, sr);
  const res150 = dsp.detectPitchYIN(sig150.slice(1000, 2200), sr);
  assert.ok(res150.frequency && Math.abs(res150.frequency - 150) < 1.5);
  assert.ok(res150.confidence > 0.85);

  const sig220 = dsp.generateHarmonicContour(() => 220, 0.25, sr);
  const res220 = dsp.detectPitchYIN(sig220.slice(1000, 2200), sr);
  assert.ok(res220.frequency && Math.abs(res220.frequency - 220) < 2.0);

  const silence = new Float32Array(2048);
  assert.equal(dsp.detectPitchYIN(silence, sr).frequency, null);

  const dc = new Float32Array(2048).fill(0.5);
  assert.equal(dsp.detectPitchYIN(dc, sr).frequency, null);

  near(dsp.hzToSemitones(200, 100), 12, 1e-9);
  near(dsp.semitonesToHz(12, 100), 200, 1e-9);
});

test('DSP: 音节核检测准确统计音节数、语速与节奏变异系数', () => {
  const sr = 24000;
  const steady = dsp.generateSyllableTrain([0.2, 0.5, 0.8, 1.1, 1.4], () => 150, 1.6, sr);
  const steadyNuclei = dsp.detectSyllableNuclei(steady, sr);
  assert.equal(steadyNuclei.count, 5);
  assert.ok(steadyNuclei.paceCv !== null && steadyNuclei.paceCv < 0.05);

  const rushed = dsp.generateSyllableTrain([0.2, 0.6, 1.0, 1.15, 1.28], () => 150, 1.5, sr);
  const rushedNuclei = dsp.detectSyllableNuclei(rushed, sr);
  assert.equal(rushedNuclei.count, 5);
  assert.ok(rushedNuclei.paceCv > 0.25);

  const full = dsp.analyzeSignal(steady, sr);
  assert.ok(full.summary.voicedFrames > 0);
  assert.ok(full.summary.medianHz > 140 && full.summary.medianHz < 160);
});

test('Formants: 元音共振峰数据库、Bark 距离排序与无 AudioContext 优雅降级', async () => {
  assert.ok(formants.vowels.length >= 15);
  const byId = Object.fromEntries(formants.vowels.map((v) => [v.id, v]));
  assert.ok(formants.formantDistanceBark(byId['ɪ'], byId['iː']) < formants.formantDistanceBark(byId['ɪ'], byId['ɑː']));
  for (const { firstVowel, secondVowel } of formants.minimalPairs) {
    const first = byId[firstVowel], second = byId[secondVowel];
    const expected = Math.hypot(...['f1', 'f2', 'f3'].map((key) => formants.hzToBark(first[key]) - formants.hzToBark(second[key])));
    assert.ok(expected > 0);
    near(formants.formantDistanceBark(first, second), expected);
    near(formants.formantDistanceBark(second, first), expected);
  }

  const synth = formants.createSynthesizer();
  assert.equal(synth.isSupported(), false);
  const res = await synth.playVowel('iː');
  assert.equal(res.played, false);
  assert.ok(res.reason.length > 0);
});

test('Formants: 样本按 1× 或 0.75× 播放，原缓冲区采样率保持不变', async (t) => {
  const played = [];
  t.mock.method(globalThis, 'setTimeout', globalThis.setTimeout);
  const originalAudioContext = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  t.after(() => {
    if (originalAudioContext) Object.defineProperty(globalThis, 'AudioContext', originalAudioContext);
    else delete globalThis.AudioContext;
  });
  globalThis.AudioContext = class {
    state = 'running';
    currentTime = 0;
    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      return { channels, sampleRate, getChannelData: () => data };
    }
    createGain() { return { gain: {}, connect() {} }; }
    createBufferSource() {
      return {
        playbackRate: { value: 0 },
        connect(destination) { return destination; },
        start() { played.push(this); },
        stop() {}
      };
    }
  };
  const synth = formants.createSynthesizer();
  const samples = Float32Array.of(0.25, -0.25);
  for (const options of [undefined, { playbackRate: 0.75 }, { playbackRate: 1.0 }]) {
    assert.deepEqual(await synth.playSamples(samples, 24000, options), { played: true });
  }
  assert.deepEqual(played.map((source) => source.playbackRate.value), [1, 0.75, 1]);
  for (const { buffer } of played) {
    assert.equal(buffer.sampleRate, 24000);
    assert.equal(buffer.channels, 1);
    assert.deepEqual(buffer.getChannelData(0), samples);
  }
});

test('Corpus 与 Prosody: 语料涵盖六类语音现象，自定义解析与节奏时间轴正常', () => {
  assert.ok(corpus.sentences.length >= 26);
  const seenTypes = new Set();
  for (const entry of corpus.sentences) {
    assert.match(entry.dictionaryIpa, /^\/.*\/$/);
    assert.match(entry.connectedIpa, /^\[.*\]$/);
    assert.equal(entry.thoughtGroups.join(' '), entry.text);
    assert.ok(entry.thoughtGroups.every(group => group.trim().length));
    for (const p of entry.phenomena) {
      assert.ok(entry.text.includes(p.span));
      assert.match(p.fromIpa, /^\/[^/]+\/$/);
      assert.match(p.toIpa, /^\[[^\]]+\]$/);
      assert.ok(p.environmentZh && p.optionalityZh);
    }
    for (const p of entry.phenomena) seenTypes.add(p.type);
  }
  assert.equal(seenTypes.size, 6);

  const parsed = prosody.analyzeSentence('Could you send it over for a better look at the water?');
  const types = new Set(parsed.phenomena.map((p) => p.type));
  assert.ok(types.has('assimilation'));
  assert.ok(types.has('linking'));
  assert.ok(types.has('weak-form'));
  assert.ok(types.has('flap'));

  const timeline = prosody.buildPacingTimeline(['Could you send it over', 'after lunch?'], 120);
  assert.equal(timeline.words.length, 7);
  assert.equal(timeline.groups.length, 2);
  assert.ok(timeline.groups[1].start > timeline.groups[0].end);
});

test('DSP: median smoothing removes octave spikes, preserves gaps and input', () => {
  assert.deepEqual(dsp.smoothPitchContour([]), []);
  assert.deepEqual(dsp.smoothPitchContour([5, 5, 17, 5, 5]), [5, 5, 5, 5, 5]);
  assert.deepEqual(dsp.smoothPitchContour([null, 5, null, 5, null]), [null, 5, null, 5, null]);
  assert.deepEqual(dsp.smoothPitchContour([3, 7, 9], 1), [3, 7, 9]);
  const points = [0, 0, 12, 0, 0].map((semitones, time) => ({ time, semitones, frequency: dsp.semitonesToHz(semitones) }));
  const result = dsp.smoothPitchContour(points);
  assert.equal(result[2].semitones, 0);
  assert.equal(result[2].frequency, 100);
  assert.equal(result[2].time, 2);
  assert.equal(points[2].semitones, 12);
});

test('DSP: empty, tiny, nonfinite samples and invalid rates remain safe', () => {
  for (const samples of [[], [0], [NaN], [Infinity, 0], new Float32Array(2048).fill(NaN)]) {
    for (const rate of [24000, 0, NaN]) {
      assert.equal(dsp.detectPitchYIN(samples, rate).frequency, null);
      const result = dsp.analyzeSignal(samples, rate);
      assert.ok(result.envelope.every(Number.isFinite));
      assert.ok(result.pitch.every(p => p.frequency === null || Number.isFinite(p.frequency)));
      assert.ok(Number.isFinite(result.hopSec));
      assert.equal(result.summary.voicedFrames, 0);
    }
  }
});

test('Prosody: contractions and Unicode keep valid original-text spans', () => {
  for (const text of ['', '!?…', '你好，世界！', '🙂 café 日本語', "don't won't it's I'd you're", 'don’t won’t it’s I’d you’re', null, undefined]) {
    const result = prosody.analyzeSentence(text);
    for (const token of result.tokens) {
      assert.ok(token.start >= 0 && token.end > token.start && token.end <= result.text.length);
      assert.equal(result.text.slice(token.start, token.end), token.text);
    }
    for (const feature of result.phenomena) assert.equal(result.text.slice(feature.start, feature.end), feature.span);
  }
  assert.equal(prosody.tokenize("don't won't it's I'd you're").length, 5);
  assert.equal(prosody.tokenize('🙂')[0].text, '🙂');
  assert.deepEqual(prosody.analyzeSentence('').thoughtGroups, []);
  assert.deepEqual(prosody.analyzeSentence('!?…').phenomena, []);
});

test('Deck: absent optional fields retain valid review scheduling', () => {
  for (const input of [undefined, null, {}, { target: 'test' }]) {
    const card = deck.createCard(input, 0);
    assert.equal(typeof card.cue, 'string');
    const reviewed = deck.reviewCard(input, 4, 0);
    assert.equal(reviewed.repetitions, 1);
    assert.equal(reviewed.intervalDays, 1);
    assert.ok(Number.isFinite(reviewed.easeFactor));
    assert.equal(reviewed.dueAt, '1970-01-02T00:00:00.000Z');
  }
});

test('Deck: SM-2 间隔算法、安全存储回退与 Obsidian Markdown 导出', () => {
  const card = deck.createCard({ target: 'water', ipa: '/ˈwɔtɚ/', connected: '[ˈwɔɾɚ]', tag: '闪音' }, 1000);
  const r1 = deck.reviewCard(card, 4, 1000);
  assert.equal(r1.repetitions, 1);
  assert.equal(r1.intervalDays, 1);

  const r2 = deck.reviewCard(r1, 4, 2000);
  assert.equal(r2.repetitions, 2);
  assert.equal(r2.intervalDays, 6);

  const again = deck.reviewCard(r2, 0, 3000);
  assert.equal(again.repetitions, 0);
  assert.equal(again.intervalDays, 1);
  assert.ok(again.easeFactor >= 1.3);

  const loaded = deck.loadDeck(null);
  assert.ok(loaded.length >= 3);

  const md = deck.exportObsidianMarkdown([r2], [{ at: '2026-12-08 15:50', target: 'water', rating: '掌握 (Good)', intervalDays: 6 }]);
  assert.match(md, /tags: \[english, general-american, prosody\]/);
  assert.match(md, /> \[!tip\]/);
  assert.match(md, /### water/);
});
