(function () {
  'use strict';
  globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};
  const rows = [
    ['iː','sheep','ship-sheep',290,2290,3010,'高','前',false,'舌前部抬高，双唇自然展开。','与 /ɪ/ 的差别不只在时长。'],
    ['ɪ','ship','ship-sheep',420,1990,2550,'近高','近前',false,'舌比 /iː/ 稍低、稍后，嘴唇放松。','不要单靠缩短 /iː/ 来模仿。'],
    ['ɛ','bed','bed-bad',530,1840,2480,'中低','前',false,'舌在前部，下颌适度打开。','比 /æ/ 的开口通常小。'],
    ['æ','bad','bed-bad',660,1720,2440,'近低','前',false,'张开下颌，保持舌位偏前。','在鼻音前的实现会因说话者而异。'],
    ['ɑː','cot','cot-caught',730,1090,2450,'低','后',false,'下颌打开，舌位偏后，嘴唇不圆。','部分美音合并 cot 和 caught。'],
    ['ɔː','caught','cot-caught',570,840,2410,'中低','后',true,'舌偏后，嘴唇轻圆。','cot–caught 合并是正常口音差异。'],
    ['ʊ','full','full-fool',470,1160,2680,'近高','近后',true,'舌后部轻抬，双唇略圆。','不只是较短的 /uː/。'],
    ['uː','fool','full-fool',320,1040,2520,'高','后',true,'舌体抬高，嘴唇圆起，不必用力。','美音实际舌位可能前移。'],
    ['ʌ','hut','hut-hot',610,1320,2510,'中低','央',false,'舌居中，下颌放松，保持重读。','与 /ɑː/ 对比时留意舌位。'],
    ['ɝ','bird','bird-bed',490,1360,1640,'中','央',false,'可用舌身聚拢或舌尖微翘，避免舌尖贴住上腭。','较低的 F3 是这个模型的关键特征。'],
    ['eɪ','day','',480,2030,2750,'中','前',false,'从前中位向更闭的前元音滑动。','一个音节内完成滑动。',340,2220,2880],
    ['aɪ','time','',720,1430,2520,'低','央→前',false,'先打开下颌，再把舌前部抬高。','不是两个分开的音节。',380,2160,2850],
    ['oʊ','go','',500,1020,2530,'中','后',true,'从后中位向较高位置收拢，略圆唇。','重读时留意连续滑动。',350,920,2420],
    ['aʊ','now','',700,1450,2550,'低','央→后',false,'先打开下颌，再抬舌并略圆唇。','把圆唇留到滑动的后段。',420,1030,2430],
    ['ɔɪ','boy','',570,850,2410,'中低','后→前',true,'从圆唇后元音滑向前高位，逐渐放开圆唇。','舌位前移，双唇同时变化。',390,2110,2780]
  ];
  const vowels = rows.map(([ipa,example,minimalPair,f1,f2,f3,height,backness,rounded,cueZh,contrastNoteZh,endF1,endF2,endF3]) => ({
    id:ipa, ipa, example, minimalPair, f1,f2,f3,height,backness,rounded,cueZh,contrastNoteZh,
    ...(endF1 ? {endF1,endF2,endF3} : {})
  }));
  const minimalPairs = [
    ['ship-sheep','ship','ʃɪp','ɪ','sheep','ʃiːp','iː'],['bed-bad','bed','bɛd','ɛ','bad','bæd','æ'],
    ['full-fool','full','fʊl','ʊ','fool','fuːl','uː'],['cot-caught','cot','kɑːt','ɑː','caught','kɔːt','ɔː'],
    ['hut-hot','hut','hʌt','ʌ','hot','hɑːt','ɑː'],['bird-bed','bird','bɝd','ɝ','bed','bɛd','ɛ']
  ].map(([id,first,firstIpa,firstVowel,second,secondIpa,secondVowel]) => ({id, first, firstIpa:`/${firstIpa}/`,firstVowel,second,secondIpa:`/${secondIpa}/`,secondVowel}));
  function hzToBark(hz) { return 13 * Math.atan(0.00076 * hz) + 3.5 * Math.atan((hz / 7500) ** 2); }
  function formantDistanceBark(first, second) {
    return Math.hypot(...['f1','f2','f3'].map(key => hzToBark(first[key]) - hzToBark(second[key])));
  }
  function createSynthesizer() {
    let context, generation = 0;
    const active = new Set();
    const isSupported = () => typeof (globalThis.AudioContext || globalThis.webkitAudioContext) === 'function';
    function stop() {
      generation++;
      for (const source of active) { try { source.stop(); } catch {} }
      active.clear();
    }
    async function schedule(callback) {
      if (!isSupported()) return {played:false, reason:'当前环境没有 Web Audio。'};
      stop();
      const ticket = generation;
      try {
        context ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)();
        if (context.state !== 'running') await context.resume();
        if (ticket !== generation) return {played:false,reason:'播放已取消。'};
        callback(context.currentTime + 0.018);
        return {played:true};
      } catch { return {played:false, reason:'无法启动音频输出，请检查浏览器声音设置。'}; }
    }
    function register(source, cleanup) {
      active.add(source);
      source.onended = () => { active.delete(source); source.disconnect(); cleanup(); };
    }
    function vowelAt(vowel, time, options) {
      const duration = Math.max(0.2, Math.min(2, Number(options.durationSec) || 0.55));
      const oscillator = context.createOscillator(), envelope = context.createGain(), bus = context.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = Math.max(75, Math.min(300, Number(options.f0) || 125));
      bus.gain.value = 0.5;
      const filters = [1,2,3].map((number, index) => {
        const filter = context.createBiquadFilter(), weight = context.createGain();
        const start = vowel[`f${number}`], end = vowel[`endF${number}`];
        filter.type = 'bandpass'; filter.Q.value = start / [90,120,160][index];
        filter.frequency.setValueAtTime(start,time);
        if (end) {
          filter.frequency.setValueAtTime(start,time + duration * 0.22);
          filter.frequency.linearRampToValueAtTime(end,time + duration * 0.86);
        }
        weight.gain.value = [1,0.85,0.62][index];
        oscillator.connect(filter).connect(weight).connect(bus);
        return [filter,weight];
      });
      bus.connect(envelope).connect(context.destination);
      const gain = envelope.gain;
      gain.setValueAtTime(0,time); gain.linearRampToValueAtTime(0.8,time + 0.025);
      gain.linearRampToValueAtTime(0.55,time + 0.085); gain.setValueAtTime(0.55,time + duration - 0.07);
      gain.linearRampToValueAtTime(0,time + duration);
      register(oscillator, () => { filters.flat().forEach(node => node.disconnect()); bus.disconnect(); envelope.disconnect(); });
      oscillator.start(time); oscillator.stop(time + duration + 0.01);
      return duration;
    }
    const find = id => vowels.find(vowel => vowel.id === id);
    function playVowel(id, options = {}) {
      const vowel = find(id);
      return vowel ? schedule(time => vowelAt(vowel,time,options)) : Promise.resolve({played:false,reason:'找不到该元音。'});
    }
    function playPair(id, options = {}) {
      const pair = minimalPairs.find(entry => entry.id === id);
      return pair ? schedule(time => {
        const duration = vowelAt(find(pair.firstVowel),time,options);
        vowelAt(find(pair.secondVowel),time + duration + 0.24,options);
      }) : Promise.resolve({played:false,reason:'找不到该对立词。'});
    }
    function playSamples(samples, sampleRate, options = {}) {
      return schedule(time => {
        const buffer = context.createBuffer(1,samples.length,sampleRate);
        buffer.getChannelData(0).set(samples);
        const source = context.createBufferSource(), volume = context.createGain();
        source.buffer = buffer;
        source.playbackRate.value = options.playbackRate === 0.75 ? 0.75 : 1.0;
        volume.gain.value = 0.72;
        source.connect(volume).connect(context.destination);
        register(source, () => volume.disconnect()); source.start(time);
      });
    }
    function playDemoContour(points, sampleRate = 24000) {
      if (!isSupported()) return Promise.resolve({played:false,reason:'当前环境没有 Web Audio。'});
      if (!points || !points.length) return Promise.resolve({played:false,reason:'没有可播放的轮廓。'});
      const dsp = globalThis.ProsodyStudio.dsp;
      if (!dsp) return Promise.resolve({played:false,reason:'DSP 模块未加载。'});
      const ordered = points.map((point,index) => typeof point === 'number' ? {time:index * 0.2, frequency:point} : point).slice().sort((first,second) => first.time-second.time);
      const duration = ordered.at(-1).time + 0.16;
      let segment = 0;
      const samples = dsp.generateHarmonicContour(time => {
        while (segment + 1 < ordered.length && time >= ordered[segment+1].time) segment++;
        const left = ordered[segment], right = ordered[segment+1];
        const frequency = point => point.frequency ?? point.hz ?? point.f0 ?? 125;
        return right ? frequency(left) + (frequency(right)-frequency(left)) * Math.max(0,(time-left.time)/(right.time-left.time)) : frequency(left);
      },duration,sampleRate);
      for (let index = 0; index < samples.length; index++) samples[index] *= Math.min(1,index / (sampleRate * 0.025),(samples.length-index-1) / (sampleRate * 0.035));
      return playSamples(samples,sampleRate);
    }
    return {isSupported,playVowel,playPair,playDemoContour,playSamples,stop};
  }
  const api = {vowels,minimalPairs,hzToBark,formantDistanceBark,createSynthesizer};
  globalThis.ProsodyStudio.formants = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
