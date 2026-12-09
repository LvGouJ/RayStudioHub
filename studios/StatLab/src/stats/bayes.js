(function (root) {
'use strict';
const S = root.StatLab = root.StatLab || {};

const D=S.distributions||(typeof require==='function'?require('./distributions.js'):null),lb=(a,b)=>D.logGamma(a)+D.logGamma(b)-D.logGamma(a+b);
function betaPosterior({alpha0,beta0,successes,trials}){if(!(alpha0>0&&beta0>0)||!Number.isFinite(alpha0+beta0)||!Number.isInteger(trials)||!Number.isInteger(successes)||successes<0||trials<successes)throw Error('先验须为正，成功数与试验数须为有效整数');const alpha1=alpha0+successes,beta1=beta0+trials-successes,mean=alpha1/(alpha1+beta1),mode=alpha1>1&&beta1>1?(alpha1-1)/(alpha1+beta1-2):alpha1===1&&beta1===1?null:alpha1<=1&&beta1<=1?null:alpha1<=1?0:1,variance=alpha1*beta1/((alpha1+beta1)**2*(alpha1+beta1+1));function quant(p){let l=0,h=1;for(let i=0;i<100;i++){const m=(l+h)/2;if(D.betainc(m,alpha1,beta1)<p)l=m;else h=m;}return (l+h)/2;}const density=(p,a,b)=>Math.exp((a-1)*Math.log(p)+(b-1)*Math.log1p(-p)-lb(a,b)),curve=Array.from({length:401},(_,i)=>{const p=(i+.1)/401;return {p,prior:density(p,alpha0,beta0),likelihood:density(p,successes+1,trials-successes+1),posterior:density(p,alpha1,beta1)};});return {alpha1,beta1,mean,mode,variance,cri95:[quant(.025),quant(.975)],bf10:Math.exp(lb(alpha1,beta1)-lb(alpha0,beta0)+trials*Math.log(2)),curve};}
const api={betaPosterior};

S.bayes = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
