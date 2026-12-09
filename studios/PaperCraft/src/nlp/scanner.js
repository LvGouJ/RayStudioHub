(function (root) {
'use strict';
const PC = root.PaperCraft = root.PaperCraft || {};

const protector = PC.protect ? PC : (typeof require === 'function' ? require('./protector.js') : PC);
const rules = [
 ['模板表达','值得注意的是|不可否认|综上所述|总而言之|是一把双刃剑|毫无疑问|从某种意义上说|具有重要意义|赋能|生态闭环','', '移除空泛引导，直接呈现研究内容。'],
 ['防御铺垫','需要指出的是|需要说明的是|尽管如此，在一定程度上|这并不意味着|仅从本文有限样本来看',null,'核对限定是否影响结论；保留必要范围，压缩重复铺垫。'],
 ['机械修饰','显著提升了|极大地促进了|全方位的',null,'用指标、效应量或具体对象替代笼统修饰；统计显著性需依据检验。']
];
function scanText(text) { text=String(text ?? ''); const {ranges}=protector.protect(text); const issues=[]; const countsByCategory={};
 for(const [category,source,suggestion,reason] of rules){ countsByCategory[category]=0; const re=new RegExp(source,'g'); let m; while((m=re.exec(text))){if(ranges.some(r=>m.index<r.end && m.index+m[0].length>r.start))continue; issues.push({start:m.index,end:m.index+m[0].length,match:m[0],category,severity:category==='模板表达'?'中':'建议核对',suggestion,reason}); countsByCategory[category]++;}}
 issues.sort((a,b)=>a.start-b.start); return {issues,countsByCategory}; }

const api = {scanText,scanRules:rules};
Object.assign(PC, api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
