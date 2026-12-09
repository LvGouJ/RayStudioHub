(function (root) {
'use strict';
const PC = root.PaperCraft = root.PaperCraft || {};

const scanner=PC.scanText?PC:(typeof require==='function'?require('./scanner.js'):PC);
function splitSentences(text){
 text=String(text??''); const ranges=(PC.protect?PC:(typeof require==='function'?require('./protector.js'):PC)).protect(text).ranges;
 const result=[];let start=0;for(let i=0;i<text.length;i++){const c=text[i];if(!/[。！？.!?\n]/.test(c))continue;if(ranges.some(r=>i>=r.start&&i<r.end))continue;if(c==='.'&&/\d/.test(text[i-1]||'')&&/\d/.test(text[i+1]||''))continue;while(i+1<text.length&&/[。！？.!?]/.test(text[i+1]))i++;const sentence=text.slice(start,i+1).trim();if(sentence)result.push(sentence);start=i+1;}const tail=text.slice(start).trim();if(tail)result.push(tail);return result;
}
function analyzeMetrics(text){text=String(text??''); const sentences=splitSentences(text); const lengths=sentences.map(s=>Array.from(s.replace(/\s/g,'')).length); const totalChars=Array.from(text.replace(/\s/g,'')).length; const n=lengths.length; const mean=n?lengths.reduce((a,b)=>a+b,0)/n:0; const standardDeviation=n?Math.sqrt(lengths.reduce((a,b)=>a+(b-mean)**2,0)/n):0; const cv=mean?standardDeviation/mean:0; const counts=scanner.scanText(text).countsByCategory; const density=Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,totalChars?v*100/totalChars:0])); const words=text.match(/[\u3400-\u9fff]|[a-zA-Z]+|\d+(?:\.\d+)?/g)||[]; const ttr=words.length?new Set(words.map(w=>w.toLowerCase())).size/words.length:0; const longSentenceRatio=n?lengths.filter(x=>x>45).length/n:0;
 return {sentenceCount:n,totalChars,sentences,lengths,mean,standardDeviation,cv,longSentenceRatio,density,aiDensity:density['模板表达'],defensiveDensity:density['防御铺垫'],ttr,naturalness:n?Math.round(Math.max(0,Math.min(100,90-density['模板表达']*6-density['防御铺垫']*4-density['机械修饰']*3-longSentenceRatio*15+Math.min(cv,0.6)*10))):0};}

const api = {analyzeMetrics,splitSentences};
Object.assign(PC, api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
