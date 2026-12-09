(function (root) {
'use strict';
const S = root.StatLab = root.StatLab || {};

const D=S.distributions||(typeof require==='function'?require('./distributions.js'):null);
function fitOLS(data){if(data.length<3||data.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))throw Error('回归至少需要 3 个有限坐标点');const n=data.length,df=n-2,mx=data.reduce((s,p)=>s+p.x,0)/n,my=data.reduce((s,p)=>s+p.y,0)/n,sxx=data.reduce((s,p)=>s+(p.x-mx)**2,0),syy=data.reduce((s,p)=>s+(p.y-my)**2,0),sxy=data.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0);if(sxx<1e-15)throw Error('所有 x 相同，无法识别回归斜率');const slope=sxy/sxx,intercept=my-slope*mx,sse=data.reduce((s,p)=>s+(p.y-intercept-slope*p.x)**2,0),mse=sse/df,rmse=Math.sqrt(mse),seSlope=Math.sqrt(mse/sxx),seIntercept=Math.sqrt(mse*(1/n+mx*mx/sxx)),tSlope=seSlope===0?(slope===0?0:Math.sign(slope)*Infinity):slope/seSlope,pSlope=2*D.cdf('studentT',-Math.abs(tSlope),{df}),r=syy===0?0:sxy/Math.sqrt(sxx*syy),r2=syy===0?1:1-sse/syy;
const points=data.map(p=>{const fitted=intercept+slope*p.x,residual=p.y-fitted,leverage=1/n+(p.x-mx)**2/sxx,den=Math.max(1e-15,1-leverage);return {...p,fitted,residual,leverage,stdResidual:rmse===0?0:residual/(rmse*Math.sqrt(den)),cooksD:mse===0?0:residual*residual*leverage/(2*mse*den*den)};});const min=Math.min(...data.map(p=>p.x)),max=Math.max(...data.map(p=>p.x)),q=D.quantile('studentT',.975,{df}),band=Array.from({length:81},(_,i)=>{const x=min+(max-min)*i/80,y=intercept+slope*x,margin=q*Math.sqrt(mse*(1/n+(x-mx)**2/sxx));return {x,y,low:y-margin,high:y+margin};}),sorted=points.map(p=>p.stdResidual).sort((a,b)=>a-b),qq=sorted.map((sample,i)=>({theoretical:D.quantile('normal',(i+.625)/(n+.25)),sample}));return {slope,intercept,seSlope,seIntercept,tSlope,pSlope,r,r2,adjR2:1-(1-r2)*(n-1)/df,rmse,n,df,points,band,qq};}
const api={fitOLS};

S.regression = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
