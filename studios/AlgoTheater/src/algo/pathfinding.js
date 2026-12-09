(function(){
  'use strict';
  function createStepper({grid,start,goal,algorithm='astarManhattan'}) {
    const rows=grid.length, cols=grid[0].length, size=rows*cols;
    const index=p=>p.y*cols+p.x, s=index(start), target=index(goal);
    const dist=Array(size).fill(Infinity), prev=Array(size).fill(-1), closed=new Set(), open=new Set([s]); dist[s]=0;
    let current=null,path=[],done=false;
    function heuristic(i){const dx=Math.abs(i%cols-goal.x),dy=Math.abs(Math.floor(i/cols)-goal.y);return algorithm==='astarEuclidean'?Math.hypot(dx,dy):dx+dy;}
    function priority(i){return algorithm==='greedy'?heuristic(i):dist[i]+(algorithm.startsWith('astar')?heuristic(i):0);}
    function snapshot(){return {visited:[...closed],frontier:[...open],current,path:path.slice(),cost:path.length?path.slice(1).reduce((n,i)=>n+grid[Math.floor(i/cols)][i%cols],0):null,done};}
    function step(){
      if(done)return snapshot();
      if(!open.size){done=true;return snapshot();}
      current=[...open].reduce((a,b)=>priority(a)<=priority(b)?a:b);open.delete(current);closed.add(current);
      if(current===target){for(let p=target;p!==-1;p=prev[p])path.unshift(p);done=true;return snapshot();}
      const x=current%cols,y=Math.floor(current/cols);
      for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=cols||ny>=rows||grid[ny][nx]===0)continue;
        const n=ny*cols+nx;if(closed.has(n))continue;
        const cost=dist[current]+(algorithm==='bfs'?1:grid[ny][nx]);
        if(cost<dist[n]){dist[n]=cost;prev[n]=current;open.add(n);}
      }return snapshot();
    }
    return {step,snapshot};
  }
  const api={createStepper};for(const name of ['astarManhattan','astarEuclidean','dijkstra','greedy','bfs'])api[name]=options=>createStepper({...options,algorithm:name});
  globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.pathfinding=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
})();
