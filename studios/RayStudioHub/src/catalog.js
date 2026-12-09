(function (root) {
  'use strict';
  const studios = [
    { id: 'math', name: 'MathAtelier', title: '数学，推演之美 · v3.0', tag: '考研数学', path: '../MathAtelier/index.html', description: '把抽象变得可见，现已升级至 v3.0：覆盖矩阵、微积分与概率等 6 大模块，新增刷题演练馆与高清 PNG 导出。', modules: ['线性代数', '微积分', '微分方程', '刷题演练馆'], aliases: ['考研', '高数', '线代', '矩阵', '概率', '刷题', '练习'], hasLocalData: true, accent: '#5967AD', tint: '#EAECF5', shortcut: '1', motif: 'MATH / STRUCTURE & CHANGE' },
    { id: 'prosody', name: 'ProsodyStudio', title: '让表达，有声有色 · v2.5', tag: '英语口语', path: '../ProsodyStudio/index.html', description: '听见语言的起伏，现已升级至 v2.5：支持最小对立词双高亮与 Bark 距离、连读盲练、自定义句库及 0.75× 慢放。', modules: ['元音共振峰', '最小对立词', '连读盲练', '跟读录音'], aliases: ['美音', '发音', '音标', '复习', '卡片', '跟读', '连读'], hasLocalData: true, accent: '#BA6049', tint: '#F6E9E2', shortcut: '2', motif: 'VOICE / RHYTHM & RESONANCE' },
    { id: 'scifig', name: 'SciFigLab', title: '让数据，清晰说话 · v2.5', tag: '科研作图', path: '../SciFigLab/index.html', description: '从配色到图形，现已升级至 v2.5：提供一键安全调色修复、2×2 四视角色盲同屏与高清校样 PNG 导出。', modules: ['安全调色修复', '色盲四视角', '科研排版校样'], aliases: ['配色', '色盲', '论文图', 'matplotlib', '科研', '调色板'], hasLocalData: false, accent: '#378077', tint: '#E4EFEB', shortcut: '3', motif: 'SCIENCE / COLOR & CLARITY' },
    { id: 'algo', name: 'AlgoTheater', title: '算法，在此上演 · v2.0', tag: '算法建模', path: '../AlgoTheater/index.html', description: '把解题过程放上舞台，现已升级至 v2.0：支持四算法寻路基准对比、TSP SA vs GA 同图竞速与 DP 单步回退。', modules: ['四算法基准对比', 'TSP 双策略竞速', 'DP 单步回退'], aliases: ['寻路', 'A*', '动态规划', 'DP', 'TSP', '退火', '遗传算法'], hasLocalData: false, accent: '#A57A2B', tint: '#F3ECDD', shortcut: '4', motif: 'ALGORITHM / PATH & POSSIBILITY' },
    { id: 'focus', name: 'FocusSanctuary', title: '给专注，一点空间 · v2.0', tag: '沉浸专注', path: '../FocusSanctuary/index.html', description: '放慢呼吸进入完整心流，现已升级至 v2.0：新增沉浸禅模式、每日目标进度条、近 7 天分学科柱状图与 JSON 备份。', modules: ['心流与禅模式', '每日目标', '7 天分学科柱图'], aliases: ['番茄钟', '计时', '白噪音', '禅模式', '打卡', '任务', 'obsidian'], hasLocalData: true, accent: '#82719B', tint: '#EEEBF2', shortcut: '5', motif: 'FOCUS / BREATH & STILLNESS' },
    { id: 'statlab', name: 'StatLab', title: '数据，推演有据 · v1.0', tag: '数理统计', path: '../StatLab/index.html', description: '从概率分布到回归诊断，在交互实验里看懂 p 值、效应量、杠杆点与贝叶斯更新。', modules: ['分布与中心极限定理', '假设检验与功效', 'OLS 回归诊断', '贝叶斯更新'], aliases: ['统计', 'p值', '假设检验', '回归', 'OLS', '贝叶斯', '正态'], hasLocalData: false, accent: '#3D6B7D', tint: '#E5EFF3', shortcut: '6', motif: 'STATS / INFERENCE & MODELS' },
    { id: 'signalforge', name: 'SignalForge', title: '频域，一览无余 · v1.0', tag: '信号与频谱', path: '../SignalForge/index.html', description: '亲手画出傅里叶本轮，对比窗函数泄漏、设计数字滤波器并观察奈奎斯特混叠。', modules: ['傅里叶本轮画笔', 'FFT 频谱与窗函数', '数字滤波器', '采样与混叠'], aliases: ['信号', '频谱', 'FFT', '傅里叶', '滤波', '采样', 'DSP'], hasLocalData: false, accent: '#2D7A5E', tint: '#E2F1EA', shortcut: '7', motif: 'DSP / FOURIER & FILTERS' },
    { id: 'papercraft', name: 'PaperCraft', title: '行文，克制有力 · v1.0', tag: '学术写作', path: '../PaperCraft/index.html', description: '扫描 AI 模板词与防御性套话，保护公式与引用不误伤，双栏 Diff 对比导出精炼学术文稿。', modules: ['AI 痕迹扫描', '句式节奏体检', '双栏 Diff 精简', '学术替代表'], aliases: ['论文', '写作', '降重', 'AI味', '去AI', '润色', 'diff', '周报'], hasLocalData: true, accent: '#8F4F3E', tint: '#F4EAE5', shortcut: '8', motif: 'WRITING / CLARITY & CRAFT' }
  ].map(function (studio) {
    Object.freeze(studio.modules);
    Object.freeze(studio.aliases);
    return Object.freeze(studio);
  });
  Object.freeze(studios);
  function filterStudios(query, tag) {
    const terms = String(query == null ? '' : query).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return studios.filter(function (studio) {
      const matchesTag = !tag || tag === '全部' || tag === studio.tag;
      if (!matchesTag) return false;
      if (!terms.length) return true;
      const haystack = [studio.name, studio.title, studio.tag, studio.description].concat(studio.modules, studio.aliases || []).join(' ').toLocaleLowerCase();
      return terms.every(function (term) { return haystack.includes(term); });
    });
  }
  const api = { studios: studios, filterStudios: filterStudios };
  globalThis.RayStudioHub = globalThis.RayStudioHub || {};
  globalThis.RayStudioHub.catalog = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})(globalThis);
