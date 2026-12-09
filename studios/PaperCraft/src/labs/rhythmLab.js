(function(root){'use strict';const PC=root.PaperCraft=root.PaperCraft||{};

function mountRhythmLab(doc,state,scope){const lengthCanvas=doc.getElementById('length-chart'),densityCanvas=doc.getElementById('density-chart');
 function draw(){const m=PC.analyzeMetrics(state.text);doc.getElementById('metrics').textContent=`${m.sentenceCount} 句 / ${m.totalChars} 字　·　平均 ${m.mean.toFixed(1)}　·　标准差 ${m.standardDeviation.toFixed(1)}　·　CV ${m.cv.toFixed(2)}　·　长句 ${(m.longSentenceRatio*100).toFixed(0)}%　·　TTR ${m.ttr.toFixed(2)}`;doc.getElementById('score').textContent=m.naturalness;
 const a=PC.fitCanvas(lengthCanvas);if(a.ctx){const {ctx,width,height}=a;ctx.clearRect(0,0,width,height);ctx.font='12px system-ui';const max=Math.max(60,...m.lengths),bar=(width-44)/Math.max(1,m.lengths.length);m.lengths.forEach((v,i)=>{const mechanical=i>1&&Math.abs(v-m.lengths[i-1])<=2&&Math.abs(v-m.lengths[i-2])<=2;ctx.fillStyle=v>45?'#b34a3c':mechanical?'#b18042':'#2d6a54';const h=v/max*150;ctx.fillRect(24+i*bar,180-h,Math.max(1,bar-8),h);ctx.fillText(String(v),24+i*bar,172-h);});ctx.fillStyle='#555';ctx.fillText('句序 →   红：>45 字 / 赭：连续三句长度相近',24,207);}
 const b=PC.fitCanvas(densityCanvas);if(b.ctx){const {ctx,width,height}=b;ctx.clearRect(0,0,width,height);ctx.font='12px system-ui';Object.entries(m.density).forEach(([k,v],i)=>{ctx.fillStyle=['#b34a3c','#b18042','#2d6a54'][i];ctx.fillRect(100,25+i*60,(width-170)*Math.min(v/10,1),20);ctx.fillText(k,12,40+i*60);ctx.fillText(v.toFixed(2),width-55,40+i*60);});}}
 PC.observeCanvas(lengthCanvas,draw,scope);PC.observeCanvas(densityCanvas,draw,scope);return {draw};}

const api={mountRhythmLab};Object.assign(PC,api);if(typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
