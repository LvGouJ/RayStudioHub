(function (root) {
'use strict';
const S = root.StatLab = root.StatLab || {};

function logGamma(z) {
 if(z<=0) throw Error('伽马参数须大于 0');
 const c=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.507343278686905,-0.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];
 if(z<.5) return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-logGamma(1-z);
 z--; let x=.9999999999998099; c.forEach((v,i)=>x+=v/(z+i+1)); const t=z+7.5; return .9189385332046727+(z+.5)*Math.log(t)-t+Math.log(x);
}
function gammaPair(a,x){
 if(!(a>0)||x<0) throw Error('伽马参数无效'); if(x===0)return [0,1]; if(x===Infinity)return [1,0];
 const factor=Math.exp(a*Math.log(x)-x-logGamma(a));
 if(x<a+1){let term=1/a,sum=term;for(let k=1;k<10000;k++){term*=x/(a+k);sum+=term;if(Math.abs(term)<Math.abs(sum)*2e-15)break;}const p=sum*factor;return [p,1-p];}
 let b=x+1-a,c=1e300,d=1/b,h=d;
 for(let i=1;i<10000;i++){const an=-i*(i-a);b+=2;d=an*d+b;if(Math.abs(d)<1e-300)d=1e-300;c=b+an/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const delta=d*c;h*=delta;if(Math.abs(delta-1)<2e-15)break;}
 const q=factor*h;return [1-q,q];
}
const gammaincLower=(a,x)=>gammaPair(a,x)[0],gammaincUpper=(a,x)=>gammaPair(a,x)[1];
function betaCF(a,b,x){let c=1,d=1-(a+b)*x/(a+1);d=1/d;let h=d;for(let m=1;m<10000;m++){for(const aa of [m*(b-m)*x/((a+2*m-1)*(a+2*m)),-(a+m)*(a+b+m)*x/((a+2*m)*(a+2*m+1))]){d=1+aa*d;if(Math.abs(d)<1e-300)d=1e-300;c=1+aa/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const delta=d*c;h*=delta;if(aa<0 && Math.abs(delta-1)<2e-15)return h;}}return h;}
function betainc(x,a,b){if(!(a>0&&b>0)||x<0||x>1)throw Error('贝塔参数无效');if(x===0||x===1)return x;if(x>(a+1)/(a+b+2))return 1-betainc(1-x,b,a);return Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x))*betaCF(a,b,x)/a;}
function validate(d,p){if(d==='normal'&&!( (p.sd??1)>0))throw Error('标准差须为正');if(['studentT','chi2'].includes(d)&&!((p.df??5)>0))throw Error('自由度须为正');if(d==='fDist'&&!((p.df1??5)>0&&(p.df2??10)>0))throw Error('自由度须为正');if(d==='binomial'&&!(Number.isInteger(p.n??20)&&(p.n??20)>=0&&(p.p??.5)>=0&&(p.p??.5)<=1))throw Error('二项参数无效');if(d==='poisson'&&!((p.lambda??5)>=0))throw Error('泊松参数无效');}
function pdf(d,x,p={}){validate(d,p);const v=p.df??5;if(d==='normal'){const s=p.sd??1,z=(x-(p.mean??0))/s;return Math.exp(-.5*z*z)/(s*Math.sqrt(2*Math.PI));}if(d==='studentT')return Math.exp(logGamma((v+1)/2)-logGamma(v/2)-.5*Math.log(v*Math.PI)-(v+1)/2*Math.log1p(x*x/v));if(d==='chi2'){if(x<0)return 0;if(x===0)return v===2?.5:v>2?0:Infinity;return Math.exp((v/2-1)*Math.log(x)-x/2-v/2*Math.log(2)-logGamma(v/2));}if(d==='fDist'){if(x<=0)return 0;const a=(p.df1??5)/2,b=(p.df2??10)/2;return Math.exp(a*Math.log(a/b)+(a-1)*Math.log(x)-(a+b)*Math.log1p(a*x/b)+logGamma(a+b)-logGamma(a)-logGamma(b));}if(!Number.isInteger(x)||x<0)return 0;if(d==='binomial'){const n=p.n??20,q=p.p??.5;if(x>n)return 0;if(q===0||q===1)return x===n*q?1:0;return Math.exp(logGamma(n+1)-logGamma(x+1)-logGamma(n-x+1)+x*Math.log(q)+(n-x)*Math.log1p(-q));}if(d==='poisson'){const l=p.lambda??5;return l===0?(x===0?1:0):Math.exp(x*Math.log(l)-l-logGamma(x+1));}throw Error('未知分布');}
function cdf(d,x,p={}){validate(d,p);if(d==='normal'){const z=(x-(p.mean??0))/(p.sd??1);const q=.5*gammaincUpper(.5,z*z/2);return z<0?q:1-q;}if(d==='studentT'){const v=p.df??5,q=.5*betainc(v/(v+x*x),v/2,.5);return x<0?q:1-q;}if(d==='chi2')return x<=0?0:gammaincLower((p.df??5)/2,x/2);if(d==='fDist'){const a=p.df1??5,b=p.df2??10;return x<=0?0:betainc(a*x/(a*x+b),a/2,b/2);}if(d==='binomial'){const n=p.n??20,q=p.p??.5,k=Math.floor(x);if(k<0)return 0;if(k>=n)return 1;if(q===0)return 1;if(q===1)return 0;return betainc(1-q,n-k,k+1);}if(d==='poisson')return x<0?0:gammaincUpper(Math.floor(x)+1,p.lambda??5);throw Error('未知分布');}
// Acklam inverse-normal rational approximation followed by two Newton refinements.
function normalQuantile(p){
 const a=[-39.6968302866538,220.946098424521,-275.928510446969,138.357751867269,-30.6647980661472,2.50662827745924],b=[-54.4760987982241,161.585836858041,-155.698979859887,66.8013118877197,-13.2806815528857],c=[-.00778489400243029,-.322396458041136,-2.40075827716184,-2.54973253934373,4.37466414146497,2.93816398269878],d=[.00778469570904146,.32246712907004,2.445134137143,3.75440866190742];
 const poly=(v,x)=>v.reduce((s,k)=>s*x+k,0);let x;
 if(p<.02425){const q=Math.sqrt(-2*Math.log(p));x=poly(c,q)/(poly(d,q)*q+1);}
 else if(p>1-.02425){const q=Math.sqrt(-2*Math.log1p(-p));x=-poly(c,q)/(poly(d,q)*q+1);}
 else{const q=p-.5,r=q*q;x=poly(a,r)*q/(poly(b,r)*r+1);}
 for(let i=0;i<2;i++)x-=(cdf('normal',x)-p)/pdf('normal',x);return x;
}
function quantile(d,p,params={}){if(!(p>=0&&p<=1))throw Error('概率须在 0 与 1 之间');validate(d,params);const signed=['normal','studentT'].includes(d),discrete=['binomial','poisson'].includes(d);if(p===0)return signed?-Infinity:0;if(p===1)return d==='binomial'?(params.n??20):Infinity;if(d==='normal')return (params.mean??0)+(params.sd??1)*normalQuantile(p);let lo=signed?-1:0,hi=1;while(signed&&cdf(d,lo,params)>p)lo*=2;while(cdf(d,hi,params)<p)hi*=2;for(let i=0;i<160;i++){const mid=(lo+hi)/2;if(cdf(d,mid,params)<p)lo=mid;else hi=mid;}return discrete?Math.ceil(hi-1e-10):(lo+hi)/2;}
function seededRng(seed=1){let s=Number(seed)>>>0;const r=()=>{s+=0x6D2B79F5;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};r.normal=()=>Math.sqrt(-2*Math.log(Math.max(r(),1e-15)))*Math.cos(2*Math.PI*r());return r;}
function simulateCLT({shape='exponential',n=30,trials=1000,seed=42}={}){if(!Number.isInteger(n)||n<1||!Number.isInteger(trials)||trials<2||n*trials>2e7)throw Error('抽样规模无效');const r=seededRng(seed),means=[];for(let t=0;t<trials;t++){let sum=0;for(let j=0;j<n;j++)sum+=shape==='uniform'?r():shape==='bimodal'?(r()<.5?-1:1)+.25*r.normal():-Math.log(Math.max(r(),1e-15));means.push(sum/n);}const mean=means.reduce((a,b)=>a+b,0)/trials,sd=Math.sqrt(means.reduce((a,b)=>a+(b-mean)**2,0)/(trials-1));const min=Math.min(...means),width=(Math.max(...means)-min||1)/25,bins=Array.from({length:25},(_,i)=>({x:min+(i+.5)*width,count:0,width}));means.forEach(v=>bins[Math.min(24,Math.floor((v-min)/width))].count++);return {means,bins,mean,sd,theoreticalSd:Math.sqrt((shape==='uniform'?1/12:shape==='bimodal'?1.0625:1)/n)};}
const api={logGamma,gammaincLower,gammaincUpper,betainc,pdf,cdf,quantile,seededRng,simulateCLT};

for(const d of ['normal','studentT','chi2','fDist','binomial','poisson'])api[d]={pdf:(x,p)=>pdf(d,x,p),cdf:(x,p)=>cdf(d,x,p),quantile:(q,p)=>quantile(d,q,p)};
S.distributions = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
