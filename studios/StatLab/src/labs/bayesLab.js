(function (root) {
'use strict';
const S = root.StatLab = root.StatLab || {};

function mount(el){const U=S.canvasUtils,s=U.scope(el),v=id=>+s.id(id).value;let result;function update(){const n=v('b-n');s.id('b-k').max=n;if(v('b-k')>n)s.id('b-k').value=n;result=S.bayes.betaPosterior({alpha0:v('b-a'),beta0:v('b-b'),successes:v('b-k'),trials:n});s.id('bayes-result').textContent=`Beta(${result.alpha1}, ${result.beta1}) · 后验均值 ${result.mean.toFixed(3)} · 95% CrI [${result.cri95.map(x=>x.toFixed(3)).join(', ')}] · BF₁₀ = ${result.bf10.toPrecision(4)}`;s.id('bf-note').textContent=result.bf10>3?'数据更支持可变成功率 H₁。':result.bf10<1/3?'数据更支持固定成功率 H₀：p = 0.5。':'两种模型的证据区分较弱。';}update();const plot=U.mount(s.id('bayes-canvas'),(c,w,h)=>{const top=Math.max(...result.curve.flatMap(p=>[p.prior,p.likelihood,p.posterior]))*1.1,{X,Y}=U.frame(c,w,h,0,1,0,top,'成功概率 p');c.fillStyle='#2c6a5730';c.beginPath();const band=result.curve.filter(p=>p.p>=result.cri95[0]&&p.p<=result.cri95[1]);if(band.length){c.moveTo(X(band[0].p),Y(0));band.forEach(p=>c.lineTo(X(p.p),Y(p.posterior)));c.lineTo(X(band.at(-1).p),Y(0));c.closePath();c.fill();}['prior','likelihood','posterior'].forEach((k,i)=>U.line(c,result.curve.map(p=>({x:p.p,y:p[k]})),X,Y,[U.colors.ink,U.colors.red,U.colors.green][i]));U.line(c,[{x:result.mean,y:0},{x:result.mean,y:top*.9}],X,Y,U.colors.green);});s.on(el,'input',()=>{update();plot.redraw();});s.on(s.id('prior-preset'),'change',()=>{const values={uniform:[1,1],optimistic:[5,2],strong:[20,20]}[s.id('prior-preset').value];s.id('b-a').value=values[0];s.id('b-b').value=values[1];update();plot.redraw();});return {redraw:()=>plot.redraw(),destroy(){s.destroy();plot.destroy();}};}
const api={mount};

S.bayesLab = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
