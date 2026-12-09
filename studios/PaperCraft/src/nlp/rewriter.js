(function (root) {
'use strict';
const PC = root.PaperCraft = root.PaperCraft || {};

const protector=PC.protect?PC:(typeof require==='function'?require('./protector.js'):PC);
const safeRules=[{from:'值得注意的是',to:''},{from:'综上所述',to:''},{from:'总而言之',to:''},{from:'毫无疑问',to:''},{from:'不可否认',to:''},{from:'需要指出的是',to:''},{from:'需要说明的是',to:''},{from:'仅从本文有限样本来看',to:'在本文样本中'}];
function rewriteText(text,customRules=[]){const p=protector.protect(text); let output=p.text,appliedCount=0; for(const rule of [...safeRules,...customRules]){if(!rule.from || typeof rule.from!=='string' || typeof rule.to!=='string' || /⟪|⟫/.test(rule.from+rule.to))continue; output=output.split(/(⟪PCX*_\d+⟫)/g).map(part=>{if(/^⟪PCX*_\d+⟫$/.test(part))return part; return part.split(rule.from).map((s,i)=>{if(i)appliedCount++;return s;}).join(rule.to);}).join('');} output=output.replace(/(^|[。！？\n])\s*[，,、]+\s*/g,'$1').replace(/^[，,、]\s*/,'');return {output:protector.restore(output,p.tokens),appliedCount,protectedCount:p.tokens.length};}
function computeLineDiff(before,after){const units=s=>String(s??'').match(/[^。！？\n]+[。！？]?|\n/g)||[]; const a=units(before),b=units(after); if(a.length*b.length>1000000)return {hunks:[...a.map(text=>({type:'del',text})),...b.map(text=>({type:'add',text}))],changedLines:a.length+b.length}; const dp=Array.from({length:a.length+1},()=>new Uint32Array(b.length+1)); for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]); const hunks=[];let i=0,j=0;while(i<a.length||j<b.length){if(i<a.length&&j<b.length&&a[i]===b[j])hunks.push({type:'same',text:a[i++]}),j++;else if(j<b.length&&(i===a.length||dp[i][j+1]>=dp[i+1][j]))hunks.push({type:'add',text:b[j++]});else hunks.push({type:'del',text:a[i++]});}return {hunks,changedLines:hunks.filter(h=>h.type!=='same').length};}

const api = {rewriteText,computeLineDiff,safeRules};
Object.assign(PC, api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
