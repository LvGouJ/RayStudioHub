(function (root) {
'use strict';
const PC = root.PaperCraft = root.PaperCraft || {};

const pattern = /\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|(?<!\\)\$(?:\\.|[^$\n])*?\$|\\(?:cite|ref|eqref)\*?(?:\[[^\]]*\])?\{[^}]*\}|`[^`\n]*`|\[\d+(?:\s*[,，–-]\s*\d+)*\]|\bp\s*[<>=≤≥]\s*\d*\.?\d+|[-+]?\d+(?:\.\d+)?\s*(?:%|％|ms|mm|cm|km|kg|mg|mL|Hz|kHz|MHz|Pa|kPa|MPa|°C|℃|s|m|g|K|W|V|A)(?![A-Za-z])/g;
function protect(text) {
 text = String(text ?? ''); let prefix = 'PC'; while(text.includes('⟪'+prefix+'_')) prefix += 'X';
 const tokens = []; const ranges = [];
 const output = text.replace(pattern,(value,start)=>{ const placeholder = '⟪'+prefix+'_'+tokens.length+'⟫'; tokens.push({placeholder,value,start,end:start+value.length}); ranges.push({start,end:start+value.length}); return placeholder; });
 return {text:output,tokens,ranges};
}
function restore(text,tokens) { const lookup = new Map(tokens.map(t=>[t.placeholder,t.value])); return text.replace(/⟪PCX*_\d+⟫/g,m=>lookup.get(m) ?? m); }

const api = {protect,restore};
Object.assign(PC, api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
