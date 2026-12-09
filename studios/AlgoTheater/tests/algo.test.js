'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const P=require('../src/algo/pathfinding');
const T=require('../src/algo/tsp');
const S=require('../src/algo/sorting');
const D=require('../src/algo/dp');
function finish(engine,limit=200000){let s=engine.snapshot();while(!s.done&&limit-->0)s=engine.step();assert.ok(s.done,'stepper must terminate');return s;}
function rng(seed=42){return ()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};}
test('weighted paths: A* and Dijkstra choose optimal cost; BFS shortest hops',()=>{
  const grid=[[1,1,1,1,1],[1,4,4,4,1],[1,1,1,1,1]],options={grid,start:{x:0,y:1},goal:{x:4,y:1}};
  for(const algorithm of ['astarManhattan','astarEuclidean','dijkstra']){const s=finish(P[algorithm](options));assert.equal(s.cost,6);assert.equal(s.path.length,7);assert.equal(s.path[0],5);assert.equal(s.path.at(-1),9);for(let k=1;k<s.path.length;k++){const a=s.path[k-1],b=s.path[k];assert.equal(Math.abs(a%5-b%5)+Math.abs(Math.floor(a/5)-Math.floor(b/5)),1);}}
  const bfs=finish(P.bfs(options));assert.equal(bfs.path.length,5);assert.equal(bfs.cost,13);
  assert.equal(finish(P.greedy(options)).path.length,5);
});
test('paths handle walls, unreachable goals and identical endpoints',()=>{
  for(const algorithm of ['astarManhattan','astarEuclidean','dijkstra','greedy','bfs']){const unreachable=finish(P[algorithm]({grid:[[1,0,1]],start:{x:0,y:0},goal:{x:2,y:0}}));assert.deepEqual(unreachable.path,[]);assert.equal(unreachable.cost,null);const same=finish(P[algorithm]({grid:[[1]],start:{x:0,y:0},goal:{x:0,y:0}}));assert.equal(same.cost,0);assert.deepEqual(same.path,[0]);}
});
test('2-opt removes crossing; OX preserves permutation',()=>{
  const cities=[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}],route=[0,2,1,3],fixed=T.twoOpt(route,1,2);
  assert.ok(T.tourDistance(cities,fixed)<T.tourDistance(cities,route));assert.deepEqual(route,[0,2,1,3]);
  for(let left=0;left<8;left++)for(let right=left;right<8;right++){const a=[0,1,2,3,4,5,6,7],b=[7,3,0,5,2,4,1,6],child=T.ox(a,b,left,right);assert.deepEqual(child.slice(left,right+1),a.slice(left,right+1));assert.deepEqual(child.slice().sort((x,y)=>x-y),a);}
});
test('SA improves crossed tour and best distance is monotone; GA retains elite',()=>{
  const cities=Array.from({length:16},(_,i)=>({x:Math.cos(i/16*Math.PI*2),y:Math.sin(i/16*Math.PI*2)}));
  for(const engine of [T.createSA(cities,{rng:rng(),iterations:3000}),T.createGA(cities,{rng:rng(),iterations:100})]){const initial=engine.snapshot().distance;let prior=initial,s=engine.snapshot();while(!s.done){s=engine.step();assert.ok(s.distance<=prior+1e-10);prior=s.distance;assert.deepEqual(s.tour.slice().sort((a,b)=>a-b),cities.map((_,i)=>i));assert.ok(Math.abs(s.distance-T.tourDistance(cities,s.tour))<1e-8);}assert.ok(s.distance<initial*.8);}
});
for(const name of S.names)test(`${name}: correctness, counters, bounds, immutable input`,()=>{
  const random=rng(77),cases=[[],[1],[2,1],[3,3,3],[-4,0,-1,3],Array.from({length:32},(_,i)=>i),Array.from({length:32},(_,i)=>32-i),Array.from({length:48},()=>Math.floor(random()*8))];
  for(const input of cases){const copy=input.slice(),engine=S.createStepper(input,name);let prior=engine.snapshot(),s=prior,guard=30000;while(!s.done&&guard-->0){s=engine.step();assert.equal(s.array.length,input.length);assert.ok(s.active.every(i=>i>=0&&i<input.length));assert.ok(s.comparisons>=prior.comparisons&&s.swaps>=prior.swaps&&s.writes>=prior.writes);assert.ok(s.writes>=s.swaps*2);prior=s;}assert.ok(s.done);assert.deepEqual(s.array,input.slice().sort((a,b)=>a-b));assert.deepEqual(input,copy);assert.deepEqual(engine.step(),s);}
});
test('knapsack optimal value, dependency order and feasible backtrack',()=>{
  const weights=[2,3,4,5],values=[3,4,5,8],engine=D.createStepper({weights,values,capacity:9});let s=engine.snapshot();while(!s.done){s=engine.step();for(const [i,j] of s.dependencies)assert.notEqual(s.table[i][j],null);}
  assert.equal(s.value,13);assert.equal(s.selected.reduce((n,i)=>n+values[i],0),s.value);assert.ok(s.selected.reduce((n,i)=>n+weights[i],0)<=9);assert.equal(new Set(s.selected).size,s.selected.length);assert.deepEqual(s.backtrack[0],[4,9]);assert.deepEqual(s.backtrack.at(-1),[0,0]);assert.equal(finish(D.createStepper({weights,values,capacity:0})).value,0);
  assert.throws(()=>D.createStepper({weights:[0],values:[2]}));
});
test('edit distance and LCS values and valid backtrack paths',()=>{
  const edit=finish(D.createStepper({mode:'edit',a:'kitten',b:'sitting'}));assert.equal(edit.value,3);let edits=0;for(let i=1;i<edit.backtrack.length;i++){const [r,c]=edit.backtrack[i-1],[r2,c2]=edit.backtrack[i];assert.ok(r-r2>=0&&r-r2<=1&&c-c2>=0&&c-c2<=1);edits+=r-r2===1&&c-c2===1?Number('kitten'[r-1]!=='sitting'[c-1]):1;}assert.equal(edits,3);
  const lcs=finish(D.createStepper({mode:'lcs',a:'ABCBDAB',b:'BDCABA'}));assert.equal(lcs.value,4);assert.equal(lcs.selected.length,4);for(const text of ['ABCBDAB','BDCABA']){let at=0;for(const ch of text)if(ch===lcs.selected[at])at++;assert.equal(at,4);}assert.equal(finish(D.createStepper({mode:'edit',a:'',b:'abc'})).value,3);assert.equal(finish(D.createStepper({mode:'lcs',a:'',b:'abc'})).value,0);
});
test('classic deferred scripts load in dependency order and export both ways',()=>{
  const base=path.join(__dirname,'..'),html=fs.readFileSync(path.join(base,'index.html'),'utf8');assert.ok(!/type=["']module/.test(html));assert.ok(!/https?:\/\//.test(html));
  const scripts=[...html.matchAll(/<script defer src="([^"]+)"><\/script>/g)].map(m=>m[1]);assert.equal(scripts.length,10);assert.equal(scripts[0],'src/ui/canvasUtils.js');assert.equal(scripts.at(-1),'src/app.js');
  for(const stem of ['path','tsp','sort','dp']){const kernel={path:'pathfinding',tsp:'tsp',sort:'sorting',dp:'dp'}[stem];assert.ok(scripts.indexOf(`src/algo/${kernel}.js`)<scripts.indexOf(`src/labs/${stem}Lab.js`));}
  for(const file of scripts){const js=fs.readFileSync(path.join(base,file),'utf8');assert.match(js,/globalThis\.AlgoTheater/);assert.match(js,/module\.exports/);}
});
test('DP stepBack cleanly reverts filled cells and cursor',()=>{
  const stepper=D.createStepper({mode:'knapsack',weights:[2,3],values:[3,4],capacity:4});
  const s0=stepper.snapshot();
  assert.equal(s0.cursor,0);
  stepper.step();
  const s1=stepper.step();
  assert.equal(s1.cursor,2);
  const back=stepper.stepBack();
  assert.equal(back.cursor,1);
  assert.equal(back.table[0][1],null);
  assert.equal(stepper.stepBack().cursor,0);
});
