(function () {
  'use strict';
  globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};
  const corpus = typeof module !== 'undefined' && module.exports ? require('./corpus.js') : globalThis.ProsodyStudio.corpus;
  const weak = { to:['tu','tə'],for:['fɔr','fɚ'],of:['ʌv','əv'],and:['ænd','ən'],can:['kæn','kən'],at:['æt','ət'],from:['frʌm','frəm'],that:['ðæt','ðət'],was:['wʌz','wəz'],were:['wɝ','wɚ'],have:['hæv','həv'],has:['hæz','həz'],had:['hæd','həd'],you:['ju','jə'],your:['jʊr','jɚ'],are:['ɑr','ɚ'],a:['eɪ','ə'],an:['æn','ən'],the:['ði','ðə'] };
  const flaps = { water:['ˈwɔtɚ','ˈwɔɾɚ'],better:['ˈbɛtɚ','ˈbɛɾɚ'],city:['ˈsɪti','ˈsɪɾi'],pretty:['ˈprɪti','ˈprɪɾi'],ladder:['ˈlædɚ','ˈlæɾɚ'],data:['ˈdeɪtə','ˈdeɪɾə'],'what about':['wʌt əˈbaʊt','wʌɾ‿əˈbaʊt'],'get it':['ɡɛt ɪt','ɡɛɾ‿ɪt'],'put it':['pʊt ɪt','pʊɾ‿ɪt'] };
  const assimilations = { 'did you':['dɪd ju','dɪdʒə'],'would you':['wʊd ju','wʊdʒə'],'could you':['kʊd ju','kʊdʒə'],'miss you':['mɪs ju','mɪʃu'],'what you':['wʌt ju','wʌtʃə'] };
  const starts = { hour:'aʊ',hours:'aʊ',honest:'ɑ',honor:'ɑ',heir:'ɛ',one:'w',once:'w',you:'j',university:'j',union:'j',unit:'j',user:'j',usual:'j',use:'j',useful:'j',europe:'j',european:'j',ewe:'j',the:'ð' };
  const ends = { have:'v',has:'z',give:'v',take:'k',make:'k',like:'k',come:'m',some:'m',time:'m',name:'m',phone:'n',leave:'v',love:'v',move:'v',use:'z',live:'v',nice:'s',face:'s',dance:'s',write:'t',late:'t',ride:'d',made:'d',side:'d',hope:'p',go:'oʊ',do:'u',no:'oʊ',the:'ə',you:'u',are:'r',were:'r',here:'r',there:'r',where:'r',our:'r',hour:'r',one:'n',once:'s',done:'n',gone:'n',please:'z',course:'s',else:'s',through:'u',though:'oʊ',enough:'f',high:'aɪ',light:'t',day:'eɪ',way:'eɪ',play:'eɪ',see:'i',easy:'i',of:'v',with:'θ' };
  const stops = 'ptkbdɡ';
  const vowelSound = /^[aeiouɑæɛɪʊəʌɔ]/;
  function tokenize(text) {
    return Array.from(String(text ?? '').matchAll(/[a-z]+(?:[’'][a-z]+)*|[^\s]/giu), match => ({
      text: match[0], normalized: match[0].toLowerCase().replaceAll('’', "'"), start: match.index,
      end: match.index + match[0].length, type: /^[a-z]/i.test(match[0]) ? 'word' : 'punctuation'
    }));
  }
  function initial(word) {
    if (Object.hasOwn(starts, word)) return starts[word];
    if (/^(uni(?:f|q|v|t|o)|uti|euro)/.test(word)) return 'j';
    if (word.startsWith('th')) return 'θ';
    if (word.startsWith('ph')) return 'f';
    if (word.startsWith('kn')) return 'n';
    return ({ c: /^[ce][eiy]/.test(word) ? 's' : 'k', q:'k', g:'ɡ' })[word[0]] || word[0];
  }
  function final(word) {
    if (Object.hasOwn(ends, word)) return ends[word];
    if (/(sh|ch|th|ng)$/.test(word)) return ({ sh:'ʃ',ch:'tʃ',th:'θ',ng:'ŋ' })[word.slice(-2)];
    if (/ed$/.test(word) && word.length > 4) return /[tksfp]ed$|(?:sh|ch)ed$/.test(word) ? 't' : 'd';
    if (/e$/.test(word)) return null;
    if (/y$/.test(word)) return 'i';
    return ({ c:'k',g:'ɡ',x:'s' })[word.at(-1)] || word.at(-1);
  }
  function chunkThoughtGroups(tokens) {
    const groups = [];
    let buffer = [], wordCount = 0;
    const flush = () => { if (wordCount) groups.push(buffer); buffer = []; wordCount = 0; };
    for (const token of tokens) {
      if (token.type === 'word') {
        if (wordCount >= 10 || (wordCount >= 4 && /^(and|but|because|when|while|although|before|after|through|during|with|without|if|then)$/.test(token.normalized))) flush();
        wordCount++;
      }
      buffer.push(token);
      if (token.type !== 'word' && /[,;:.!?—]/.test(token.text)) flush();
    }
    flush();
    return groups.map(group => group.map((token, index) => `${index && token.type === 'word' && group[index - 1].text !== '-' ? ' ' : ''}${token.text}`).join(''));
  }
  function analyzeSentence(text) {
    text = String(text ?? '');
    const tokens = tokenize(text);
    const phenomena = [];
    function add(type, first, last, sounds, note) {
      const feature = corpus.feature(type, String(text).slice(first.start, last.end), `/${sounds[0]}/`, `[${sounds[1]}]`);
      phenomena.push({ ...feature, start: first.start, end: last.end, ...(note ? { environmentZh: note } : {}) });
    }
    for (const [index, token] of tokens.entries()) {
      if (token.type !== 'word') continue;
      const next = tokens[index + 1];
      const word = token.normalized;
      if (Object.hasOwn(weak, word)) add('weak-form', token, token, weak[word], word === 'that' ? '作非重读连词或关系词时可弱化；指示用法通常保留强式。' : undefined);
      if (Object.hasOwn(flaps, word)) add('flap', token, token, flaps[word]);
      if (!next || next.type !== 'word') continue;
      const phrase = `${word} ${next.normalized}`;
      if (Object.hasOwn(flaps, phrase)) add('flap', token, next, flaps[phrase]);
      if (Object.hasOwn(assimilations, phrase)) add('assimilation', token, next, assimilations[phrase]);
      const tail = final(word), head = initial(next.normalized);
      if (tail && !vowelSound.test(tail) && vowelSound.test(head)) add('linking', token, next, [`${tail} ${head}`,`${tail}‿${head}`], '按拼写与常见读音推测的音段示意；无停顿时可连读，请按实际读音核对。');
      if (tail && stops.includes(tail) && stops.includes(head)) add('unreleased', token, next, [`${tail} ${head}`,`${tail}̚ ${head}`]);
    }
    return { text: String(text), tokens, phenomena, thoughtGroups: chunkThoughtGroups(tokens) };
  }
  function buildPacingTimeline(thoughtGroups, wpm) {
    const beat = 60 / Math.max(1, Number(wpm) || 120);
    const words = [], groups = [];
    let time = 0;
    for (const text of thoughtGroups) {
      const tokens = tokenize(text).filter(token => token.type === 'word');
      if (!tokens.length) continue;
      if (groups.length) time += beat * 0.65;
      const start = time, groupIndex = groups.length;
      for (const token of tokens) {
        words.push({ text: token.text, groupIndex, start: time, end: time + beat });
        time += beat;
      }
      groups.push({ text, start, end: time });
    }
    return { words, groups, duration: time };
  }
  const api = { tokenize, analyzeSentence, chunkThoughtGroups, buildPacingTimeline };
  globalThis.ProsodyStudio.prosody = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
