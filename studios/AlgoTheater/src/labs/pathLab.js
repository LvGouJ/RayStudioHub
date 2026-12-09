(function(){
  'use strict';
  function mount(root,notify=()=>{}){
    const A=globalThis.AlgoTheater,U=A.canvasUtils,P=U.palette,$=id=>root.querySelector('#'+id),canvas=$('path-canvas');
    const rows=18,cols=30;let grid=Array.from({length:rows},()=>Array(cols).fill(1)),start={x:3,y:8},goal={x:26,y:8},engine,state,view,drawing=false,drag=null,paintValue=0;
    function draw(){if(!view||!state)return;const {ctx:c,width:w,height:h}=view;c.clearRect(0,0,w,h);const cw=w/cols,ch=h/rows,visited=new Set(state.visited),frontier=new Set(state.frontier),path=new Set(state.path);
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const i=y*cols+x;c.fillStyle=grid[y][x]===0?P.border:grid[y][x]===4?'#6a491e':P.surface;if(visited.has(i))c.fillStyle='#16455c';if(frontier.has(i))c.fillStyle='#256177';if(path.has(i))c.fillStyle=P.emerald;if(state.current===i)c.fillStyle=P.gold;c.fillRect(x*cw+1,y*ch+1,cw-2,ch-2);if(grid[y][x]===4&&!path.has(i)){c.fillStyle=P.gold;c.font='9px system-ui';c.textAlign='center';c.fillText('4',(x+.5)*cw,(y+.65)*ch);}}
      for(const [p,color,label] of [[start,P.cyan,'起'],[goal,P.rose,'终']]){c.beginPath();c.fillStyle=color;c.arc((p.x+.5)*cw,(p.y+.5)*ch,Math.min(cw,ch)*.45,0,Math.PI*2);c.fill();c.fillStyle=P.bg;c.font='bold 10px system-ui';c.textAlign='center';c.fillText(label,(p.x+.5)*cw,(p.y+.5)*ch+3);}
    }
    function update(){ $('path-visited').textContent=U.format(state.visited.length);$('path-cost').textContent=state.cost===null?'—':U.format(state.cost);$('path-status').textContent=state.done?(state.path.length?'路线已找到。绿色标出完整路径。':'搜索结束：终点不可达。'):state.visited.length?'正在探索候选节点…':'准备就绪，开始探索。';draw();}
    function reset(){$('path-bench-table').hidden=true;engine=A.pathfinding.createStepper({grid,start,goal,algorithm:$('path-algorithm').value});state=engine.snapshot();update();}
    function cell(e){const p=U.pointerPosition(e,canvas);return {x:U.clamp(Math.floor(p.x/view.width*cols),0,cols-1),y:U.clamp(Math.floor(p.y/view.height*rows),0,rows-1)};}
    function edit(p){if(drag){const other=drag==='start'?goal:start;if(p.x===other.x&&p.y===other.y)return;if(drag==='start')start=p;else goal=p;grid[p.y][p.x]=1;}else if(![start,goal].some(n=>n.x===p.x&&n.y===p.y))grid[p.y][p.x]=paintValue;reset();}
    canvas.addEventListener('pointerdown',e=>{notify('pause');drawing=true;canvas.setPointerCapture(e.pointerId);const p=cell(e);drag=[start,goal].find(n=>n.x===p.x&&n.y===p.y);drag=drag===start?'start':drag===goal?'goal':null;paintValue=$('path-brush').value==='mud'?4:$('path-brush').value==='erase'?1:0;edit(p);});
    canvas.addEventListener('pointermove',e=>{if(drawing)edit(cell(e));});for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,()=>{drawing=false;drag=null;});
    $('path-algorithm').addEventListener('change',()=>{notify('pause');reset();});
    $('path-clear').addEventListener('click',()=>{notify('pause');grid=Array.from({length:rows},()=>Array(cols).fill(1));reset();});
    $('path-bench').addEventListener('click',()=>{
      notify('pause');
      const items=[['astarManhattan','A* 曼哈顿'],['astarEuclidean','A* 欧氏'],['dijkstra','Dijkstra'],['bfs','BFS']];
      const rowsHtml=items.map(([alg,name])=>{
        const runner=A.pathfinding.createStepper({grid,start,goal,algorithm:alg});
        let s=runner.snapshot();
        for(let guard=0;guard<rows*cols+5&&!s.done;guard++)s=runner.step();
        return `<tr><td>${name}</td><td>${s.visited.length}</td><td>${s.path.length?s.path.length-1:'—'}</td><td>${s.cost===null?'—':s.cost}</td></tr>`;
      }).join('');
      const box=$('path-bench-table');
      box.hidden=false;
      box.innerHTML=`<table><thead><tr><th>算法</th><th>访问</th><th>步数</th><th>代价</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
    });
    $('path-maze').addEventListener('click',()=>{notify('pause');grid=Array.from({length:rows},()=>Array(cols).fill(0));const stack=[[1,1]];grid[1][1]=1;while(stack.length){const [x,y]=stack[stack.length-1],options=[[2,0],[-2,0],[0,2],[0,-2]].map(([dx,dy])=>[x+dx,y+dy]).filter(([nx,ny])=>nx>0&&ny>0&&nx<cols-1&&ny<rows-1&&grid[ny][nx]===0);if(!options.length){stack.pop();continue;}const [nx,ny]=options[Math.floor(Math.random()*options.length)];grid[(y+ny)/2][(x+nx)/2]=1;grid[ny][nx]=1;stack.push([nx,ny]);}start={x:1,y:1};goal={x:27,y:15};reset();});
    reset();view=U.createCanvas(canvas,()=>draw());draw();return {step(){state=engine.step();update();return state.done;},reset,resize(){view.resize();},snapshot:()=>state};
  }
  const api={mount};globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.pathLab=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
})();
