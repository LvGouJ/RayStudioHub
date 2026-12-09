(function(root){'use strict';const PC=root.PaperCraft=root.PaperCraft||{};

function mountDiffLab(doc,state,scope){const output=doc.getElementById('output'),status=doc.getElementById('diff-status');let before='';
 function diff(){const result=PC.computeLineDiff(before,output.value);for(const side of ['before','after']){const el=doc.getElementById('diff-'+side);el.replaceChildren();result.hunks.filter(h=>side==='before'?h.type!=='add':h.type!=='del').forEach(h=>{const p=doc.createElement('p');p.className=h.type;p.textContent=h.text;el.appendChild(p);});}}
 scope.on(doc.getElementById('rewrite'),'click',()=>{before=state.text;const r=PC.rewriteText(before,state.rules);output.value=r.output;status.textContent=`完成 ${r.appliedCount} 处精简，原样保留 ${r.protectedCount} 个片段。`;diff();});scope.on(output,'input',diff);
 scope.on(doc.getElementById('save'),'click',()=>{status.textContent=PC.saveStore('papercraft-drafts-v1',{before,output:output.value})?'草稿已保存在此浏览器。':'浏览器限制了本地存储，请导出文件。';});scope.on(doc.getElementById('load'),'click',()=>{const d=PC.readStore('papercraft-drafts-v1',null);if(d&&typeof d.before==='string'&&typeof d.output==='string'){before=d.before;output.value=d.output;diff();status.textContent='已读回草稿。';}else status.textContent='暂无可读草稿。';});
 scope.on(doc.getElementById('copy'),'click',async()=>{try{if(!globalThis.navigator?.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(output.value);status.textContent='已复制。';}catch{output.focus();output.select();status.textContent='剪贴板不可用，已选中输出，请按 Ctrl/Cmd+C 复制。';}});
 scope.on(doc.getElementById('export'),'click',()=>{const url=URL.createObjectURL(new Blob([output.value],{type:'text/markdown;charset=utf-8'}));const a=doc.createElement('a');a.href=url;a.download='PaperCraft-精修稿.md';a.click();URL.revokeObjectURL(url);status.textContent='已导出 Markdown。';});return {diff};}

const api={mountDiffLab};Object.assign(PC,api);if(typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
