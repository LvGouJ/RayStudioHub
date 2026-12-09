(function(){
  'use strict';
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const tourDistance=(cities,tour)=>tour.reduce((s,a,i)=>s+distance(cities[a],cities[tour[(i+1)%tour.length]]),0);
  function twoOpt(tour,i,j){return [...tour.slice(0,i),...tour.slice(i,j+1).reverse(),...tour.slice(j+1)];}
  function shuffle(a,rng){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
  function ox(a,b,left,right){const out=Array(a.length).fill(-1);for(let i=left;i<=right;i++)out[i]=a[i];let at=(right+1)%a.length;for(let k=0;k<b.length;k++){const v=b[(right+1+k)%b.length];if(!out.includes(v)){out[at]=v;at=(at+1)%a.length;}}return out;}
  function createSA(cities,{rng=Math.random,temperature=0.3,cooling=0.995,iterations=4000,tour}={}){
    let route=tour?tour.slice():shuffle(cities.map((_,i)=>i),rng),value=tourDistance(cities,route),best=route.slice(),bestDistance=value,iteration=0;
    function snapshot(){return {tour:best.slice(),distance:bestDistance,currentDistance:value,temperature,iteration,done:iteration>=iterations||cities.length<3};}
    return {snapshot,step(){if(snapshot().done)return snapshot();let i=Math.floor(rng()*route.length),j=Math.floor(rng()*route.length);if(i>j)[i,j]=[j,i];const candidate=twoOpt(route,i,j),d=tourDistance(cities,candidate);if(d<value||rng()<Math.exp((value-d)/Math.max(temperature,1e-9))){route=candidate;value=d;}if(value<bestDistance){best=route.slice();bestDistance=value;}temperature*=cooling;iteration++;return snapshot();}};
  }
  function createGA(cities,{rng=Math.random,populationSize=48,iterations=500}={}){
    const base=cities.map((_,i)=>i);let population=Array.from({length:populationSize},()=>shuffle(base,rng)),iteration=0;
    const score=t=>tourDistance(cities,t);population.sort((a,b)=>score(a)-score(b));let best=population[0].slice(),bestDistance=score(best);
    function snapshot(){return {tour:best.slice(),distance:bestDistance,iteration,done:iteration>=iterations||cities.length<3};}
    function pick(){let winner=population[Math.floor(rng()*population.length)];for(let i=0;i<2;i++){const p=population[Math.floor(rng()*population.length)];if(score(p)<score(winner))winner=p;}return winner;}
    return {snapshot,step(){if(snapshot().done)return snapshot();const next=population.slice(0,2).map(t=>t.slice());while(next.length<populationSize){let i=Math.floor(rng()*base.length),j=Math.floor(rng()*base.length);if(i>j)[i,j]=[j,i];let child=ox(pick(),pick(),i,j);if(rng()<0.3){if(rng()<0.5)[child[i],child[j]]=[child[j],child[i]];else child=twoOpt(child,i,j);}next.push(child);}population=next.sort((a,b)=>score(a)-score(b));if(score(population[0])<bestDistance){best=population[0].slice();bestDistance=score(best);}iteration++;return snapshot();}};
  }
  const api={distance,tourDistance,twoOpt,ox,createSA,createGA};globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.tsp=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
})();
