(function () {
  'use strict';
  globalThis.ProsodyStudio = globalThis.ProsodyStudio || {};
  const phenomena = {
    linking: ['辅元连读', '前词尾辅音与后词首元音可在同一意群里平滑衔接。', '有停顿、强调或清晰度需要时可以分开。'],
    'weak-form': ['功能词弱读', '非重读的功能词可以缩短，元音也可能央化。', '对比、强调或单独念词时可用强式。'],
    flap: ['闪音', '在有重音的元音之后、弱音节之前，/t/ 或 /d/ 有时读成短促的齿龈闪音。', '是否闪音取决于重音、边界和说话方式，不是每个 /t/ 都闪音。'],
    unreleased: ['失去爆破', '塞音紧接另一个辅音，前一个塞音可能没有可闻的释放。', '保留闭塞，清晰地释放也可以。'],
    assimilation: ['同化', '舌尖辅音与后续 /j/ 在无停顿时可能合成龈后音。', '强调 you 或分组停顿时可以保持两个音。'],
    elision: ['省音', '辅音群中的 /t/ 或 /d/ 在不妨碍理解时可能省略。', '正式、强调或慢读时保留也自然。']
  };
  function feature(type, span, fromIpa, toIpa) {
    const [, environmentZh, optionalityZh] = phenomena[type];
    return { type, span, fromIpa, toIpa, environmentZh, optionalityZh };
  }
  const categories = ['日常对话', '面试表达', '学术讨论', '电话沟通'];
  const rows = [
    [0,'Can you get it | on your way home?','kæn ju ɡɛt ɪt ɑn jʊr weɪ hoʊm','kən jə ɡɛɾ‿ɪt | ɑn jɚ weɪ hoʊm','get home',[feature('flap','get it','/ɡɛt ɪt/','[ɡɛɾ‿ɪt]')]],
    [0,'Did you leave | the keys on the table?','dɪd ju liv ði kiz ɑn ði ˈteɪbəl','dɪdʒə liv | ðə kiz‿ɑn ðə ˈteɪbəl','leave keys table',[feature('assimilation','Did you','/dɪd ju/','[dɪdʒə]'),feature('linking','keys on','/kiz ɑn/','[kiz‿ɑn]')]],
    [0,'I left my jacket | in the back seat.','aɪ lɛft maɪ ˈdʒækət ɪn ði bæk sit','aɪ lɛf maɪ ˈdʒækət | ɪn ðə bæk̚ sit','jacket back seat',[feature('elision','left my','/lɛft maɪ/','[lɛf maɪ]')]],
    [0,'Let’s stop talking | and listen for a minute.','lɛts stɑp ˈtɔkɪŋ ænd ˈlɪsən fɔr eɪ ˈmɪnət','lɛts stɑp̚ ˈtɔkɪŋ | ən ˈlɪsən fɚ ə ˈmɪnət','stop listen minute',[feature('unreleased','stop talking','/stɑp ˈtɔkɪŋ/','[stɑp̚ ˈtɔkɪŋ]'),feature('weak-form','for a','/fɔr eɪ/','[fɚ ə]')]],
    [0,'What about | a glass of water after lunch?','wʌt əˈbaʊt eɪ ɡlæs ʌv ˈwɔtɚ ˈæftɚ lʌntʃ','wʌɾ‿əˈbaʊt | ə ɡlæs əv ˈwɔɾɚ ˈæftɚ lʌntʃ','glass water lunch',[feature('flap','water','/ˈwɔtɚ/','[ˈwɔɾɚ]'),feature('weak-form','of','/ʌv/','[əv]')]],
    [1,'I led a small team | through the transition.','aɪ lɛd eɪ smɔl tim θru ði trænˈzɪʃən','aɪ lɛd‿ə smɔl tim | θru ðə trænˈzɪʃən','led team transition',[feature('linking','led a','/lɛd eɪ/','[lɛd‿ə]')]],
    [1,'Could you tell me more | about the role?','kʊd ju tɛl mi mɔr əˈbaʊt ði roʊl','kʊdʒə tɛl mi mɔr | əˈbaʊt ðə roʊl','more role',[feature('assimilation','Could you','/kʊd ju/','[kʊdʒə]')]],
    [1,'I asked for feedback | before making the final decision.','aɪ æskt fɔr ˈfidbæk bɪˈfɔr ˈmeɪkɪŋ ði ˈfaɪnəl dɪˈsɪʒən','aɪ æsk fɚ ˈfidbæk | bɪˈfɔr ˈmeɪkɪŋ ðə ˈfaɪnəl dɪˈsɪʒən','asked feedback decision',[feature('elision','asked for','/æskt fɔr/','[æsk fɚ]')]],
    [1,'We were able | to finish ahead of schedule.','wi wɝ ˈeɪbəl tu ˈfɪnɪʃ əˈhɛd ʌv ˈskɛdʒul','wi wɚ‿ˈeɪbəl | tə ˈfɪnɪʃ əˈhɛd əv ˈskɛdʒul','finish ahead schedule',[feature('weak-form','to','/tu/','[tə]')]],
    [1,'I can walk you | through a recent project.','aɪ kæn wɔk ju θru eɪ ˈrisənt ˈprɑdʒɛkt','aɪ kən wɔk jə | θru ə ˈrisənt ˈprɑdʒɛkt','walk recent project',[feature('weak-form','can','/kæn/','[kən]')]],
    [2,'The data suggest | a different explanation for the result.','ði ˈdeɪtə səˈdʒɛst eɪ ˈdɪfərənt ˌɛkspləˈneɪʃən fɔr ði rɪˈzʌlt','ðə ˈdeɪɾə səˈdʒɛst | ə ˈdɪfɹənt ˌɛkspləˈneɪʃən fɚ ðə rɪˈzʌlt','data different result',[feature('flap','data','/ˈdeɪtə/','[ˈdeɪɾə]')]],
    [2,'Let’s look at the graph | before we draw conclusions.','lɛts lʊk æt ði ɡræf bɪˈfɔr wi drɔ kənˈkluʒənz','lɛts lʊk‿ət ðə ɡræf | bɪˈfɔr wi drɔ kənˈkluʒənz','look graph conclusions',[feature('linking','look at','/lʊk æt/','[lʊk‿ət]')]],
    [2,'That pattern holds | across all three groups.','ðæt ˈpætɚn hoʊldz əˈkrɔs ɔl θri ɡrups','ðæt̚ ˈpæɾɚn hoʊldz | əˈkrɔs‿ɔl θri ɡrups','pattern all groups',[feature('unreleased','That pattern','/ðæt ˈpætɚn/','[ðæt̚ ˈpæɾɚn]')]],
    [2,'We need a better way | to measure the change.','wi nid eɪ ˈbɛtɚ weɪ tu ˈmɛʒɚ ði tʃeɪndʒ','wi nid‿ə ˈbɛɾɚ weɪ | tə ˈmɛʒɚ ðə tʃeɪndʒ','better measure change',[feature('flap','better','/ˈbɛtɚ/','[ˈbɛɾɚ]')]],
    [2,'Most participants | finished the task in under a minute.','moʊst pɑrˈtɪsəpənts ˈfɪnɪʃt ði tæsk ɪn ˈʌndɚ eɪ ˈmɪnət','moʊst pɑrˈtɪsəpənts | ˈfɪnɪʃ ðə tæsk‿ɪn ˈʌndɚ ə ˈmɪnət','most task minute',[feature('elision','finished the','/ˈfɪnɪʃt ði/','[ˈfɪnɪʃ ðə]')]],
    [3,'Could you speak up | a little, please?','kʊd ju spik ʌp eɪ ˈlɪtəl pliz','kʊdʒə spik‿ʌp | ə ˈlɪɾəl pliz','speak up please',[feature('assimilation','Could you','/kʊd ju/','[kʊdʒə]')]],
    [3,'Can I put you on hold | for a moment?','kæn aɪ pʊt ju ɑn hoʊld fɔr eɪ ˈmoʊmənt','kən aɪ pʊt jə ɑn hoʊld | fɚ ə ˈmoʊmənt','put hold moment',[feature('weak-form','for a','/fɔr eɪ/','[fɚ ə]')]],
    [3,'I can call back | at a better time.','aɪ kæn kɔl bæk æt eɪ ˈbɛtɚ taɪm','aɪ kən kɔl bæk | əɾ‿ə ˈbɛɾɚ taɪm','call back better time',[feature('flap','better','/ˈbɛtɚ/','[ˈbɛɾɚ]')]],
    [3,'Would you send it | to my work email?','wʊd ju sɛnd ɪt tu maɪ wɝk ˈimeɪl','wʊdʒə sɛnd‿ɪt | tə maɪ wɝk ˈimeɪl','send work email',[feature('linking','send it','/sɛnd ɪt/','[sɛnd‿ɪt]')]],
    [3,'The line went quiet | right before you answered.','ði laɪn wɛnt ˈkwaɪət raɪt bɪˈfɔr ju ˈænsɚd','ðə laɪn wɛnt̚ ˈkwaɪət | raɪt̚ bɪˈfɔr jə ˈænsɚd','line quiet answered',[feature('unreleased','right before','/raɪt bɪˈfɔr/','[raɪt̚ bɪˈfɔr]')]]
  ];
  rows.push(
    [0,"It's getting late. | I'd better head home.",'ɪts ˈɡɛtɪŋ leɪt aɪd ˈbɛtɚ hɛd hoʊm','ɪts ˈɡɛɾɪŋ leɪt | aɪd ˈbɛɾɚ hɛd hoʊm','late head home',[feature('flap','getting','/ˈɡɛtɪŋ/','[ˈɡɛɾɪŋ]'),feature('flap','better','/ˈbɛtɚ/','[ˈbɛɾɚ]')]],
    [0,"Don't forget | to pick up some milk.",'doʊnt fɚˈɡɛt tu pɪk ʌp sʌm mɪlk','doʊnt fɚˈɡɛt | tə pɪk‿ʌp səm mɪlk','forget milk',[feature('weak-form','to','/tu/','[tə]'),feature('linking','pick up','/pɪk ʌp/','[pɪk‿ʌp]')]],
    [0,"Would you mind | closing the door?",'wʊd ju maɪnd ˈkloʊzɪŋ ði dɔr','wʊdʒə maɪnd | ˈkloʊzɪŋ ðə dɔr','mind closing door',[feature('assimilation','Would you','/wʊd ju/','[wʊdʒə]'),feature('weak-form','the','/ði/','[ðə]')]],
    [2,'We should test both models | before the next meeting.','wi ʃʊd tɛst boʊθ ˈmɑdəlz bɪˈfɔr ði nɛkst ˈmitɪŋ','wi ʃʊd̚ tɛst̚ boʊθ ˈmɑdəlz | bɪˈfɔr ðə nɛks ˈmiɾɪŋ','test models meeting',[feature('unreleased','should test','/ʃʊd tɛst/','[ʃʊd̚ tɛst̚]'),feature('elision','next meeting','/nɛkst ˈmitɪŋ/','[nɛks ˈmiɾɪŋ]')]],
    [2,'The results are consistent | with our initial prediction.','ði rɪˈzʌlts ɑr kənˈsɪstənt wɪð aʊr ɪˈnɪʃəl prɪˈdɪkʃən','ðə rɪˈzʌlts‿ɚ kənˈsɪstənt | wɪð aʊr ɪˈnɪʃəl prɪˈdɪkʃən','results consistent prediction',[feature('linking','results are','/rɪˈzʌlts ɑr/','[rɪˈzʌlts‿ɚ]'),feature('weak-form','are','/ɑr/','[ɚ]')]],
    [2,"You're right, | but we won't know until Friday.",'jʊr raɪt bʌt wi woʊnt noʊ ənˈtɪl ˈfraɪdeɪ','jɚ raɪt | bət wi woʊnt noʊ ənˈtɪl ˈfraɪdeɪ','right know Friday',[feature('weak-form','but','/bʌt/','[bət]')]]
  );
  const sentences = rows.map(([category, grouped, dictionary, connected, stress, features], index) => {
    const thoughtGroups = grouped.split(' | ');
    return { id: `ga-${index + 1}`, category: categories[category], text: thoughtGroups.join(' '), thoughtGroups,
      dictionaryIpa: `/${dictionary}/`, connectedIpa: `[${connected}]`, stressedWords: stress.split(' '), phenomena: features };
  });
  const api = { categories, sentences, phenomena, feature };
  globalThis.ProsodyStudio.corpus = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
