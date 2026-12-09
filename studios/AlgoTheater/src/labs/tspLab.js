(function(){
  'use strict';
  function mount(root,notify=()=>{}){
    const A=globalThis.AlgoTheater,U=A.canvasUtils,P=U.palette,$=id=>root.querySelector('#'+id),canvas=$('tsp-canvas');
    let cities=[],engine,gaEngine,state,gaState,view,chart,history=[],gaHistory=[],mode='sa';
    function draw(){
      if(!view||!state)return;
      const {ctx:c,width:w,height:h}=view;
      c.clearRect(0,0,w,h);
      c.strokeStyle='#29375b50';c.lineWidth=1;
      for(let x=24;x<w;x+=32){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}
      for(let y=24;y<h;y+=32){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
      const point=i=>({x:cities[i].x*w,y:cities[i].y*h});
      if(mode==='race'&&gaState){
        for(let i=0;i<gaState.tour.length;i++)U.drawLine(c,point(gaState.tour[i]),point(gaState.tour[(i+1)%gaState.tour.length]),P.gold,1.6);
      }
      for(let i=0;i<state.tour.length;i++)U.drawLine(c,point(state.tour[i]),point(state.tour[(i+1)%state.tour.length]),mode==='ga'?P.gold:P.cyan,1.8);
      cities.forEach((p,i)=>{
        c.beginPath();c.fillStyle=i===0?P.gold:P.cyan;c.arc(p.x*w,p.y*h,5,0,Math.PI*2);c.fill();
        c.fillStyle=P.muted;c.font='10px system-ui';c.textAlign='center';c.fillText(String(i+1),p.x*w,p.y*h-11);
      });
      if(chart){
        const {ctx:g,width:gw,height:gh}=chart;
        g.clearRect(0,0,gw,gh);
        const combined=mode==='race'?history.concat(gaHistory):history;
        if(combined.length){
          const min=Math.min(...combined),max=Math.max(...combined),range=max-min||1;
          g.fillStyle=P.muted;g.font='9px system-ui';g.fillText(U.format(max,2),7,13);g.fillText(U.format(min,2),7,gh-5);
          const plot=(arr,color)=>{for(let i=1;i<arr.length;i++)U.drawLine(g,{x:38+(i-1)/Math.max(1,arr.length-1)*(gw-46),y:15+(max-arr[i-1])/range*(gh-30)},{x:38+i/Math.max(1,arr.length-1)*(gw-46),y:15+(max-arr[i])/range*(gh-30)},color,1.5);};
          plot(history,mode==='ga'?P.gold:P.emerald);
          if(mode==='race'&&gaHistory.length)plot(gaHistory,P.gold);
        }
      }
    }
    function update(){
      if(mode==='race'&&gaState){
        $('tsp-distance').textContent=`${U.format(state.distance,2)} / ${U.format(gaState.distance,2)}`;
        $('tsp-iteration').textContent=U.format(state.iteration);
        $('tsp-status').textContent=`SA(青): ${U.format(state.distance,3)} · GA(金): ${U.format(gaState.distance,3)}`;
      }else{
        $('tsp-distance').textContent=U.format(state.distance,3);
        $('tsp-iteration').textContent=U.format(state.iteration);
        $('tsp-status').textContent=state.done?'本轮优化完成，可重置后再次探索。':`城市 ${cities.length} 座 · ${mode==='sa'?'温度 '+U.format(state.temperature,4):'每代 48 条候选路线'}`;
      }
      draw();
    }
    function reset(){
      mode=$('tsp-algorithm').value;
      if(mode==='ga'){
        engine=A.tsp.createGA(cities);gaEngine=null;gaState=null;gaHistory=[];
        $('tsp-note').textContent='OX 顺序交叉保留合法城市排列；锦标赛选择、交换与倒置变异推动种群进化。';
      }else if(mode==='race'){
        engine=A.tsp.createSA(cities);gaEngine=A.tsp.createGA(cities);gaState=gaEngine.snapshot();gaHistory=[gaState.distance];
        $('tsp-note').textContent='同城同屏竞速：青色线为模拟退火（2-opt），金色线为遗传算法（OX 交叉）。';
      }else{
        engine=A.tsp.createSA(cities);gaEngine=null;gaState=null;gaHistory=[];
        $('tsp-note').textContent='2-opt 翻转路线片段，指数降温逐渐减少劣解接受率，保留历史最优路线。';
      }
      state=engine.snapshot();history=[state.distance];
      update();
    }
    function generate(){
      const preset=$('tsp-preset').value;
      cities=Array.from({length:24},(_,i)=>{
        if(preset==='circle'){const angle=i/24*Math.PI*2;return {x:.5+.38*Math.cos(angle),y:.5+.38*Math.sin(angle)};}
        if(preset==='clusters'){const centers=[[.25,.3],[.75,.3],[.5,.75]],c=centers[i%3];return {x:c[0]+(Math.random()-.5)*.22,y:c[1]+(Math.random()-.5)*.22};}
        return {x:.08+Math.random()*.84,y:.1+Math.random()*.8};
      });
      reset();
    }
    canvas.addEventListener('click',e=>{
      const p=U.pointerPosition(e,canvas),i=cities.findIndex(c=>Math.hypot(c.x*view.width-p.x,c.y*view.height-p.y)<12);
      if(i>=0){if(cities.length<=3){notify('至少保留 3 座城市');return;}cities.splice(i,1);}
      else{if(cities.length>=60){notify('最多 60 座城市');return;}cities.push({x:U.clamp(p.x/view.width,.02,.98),y:U.clamp(p.y/view.height,.03,.97)});}
      notify('pause');reset();
    });
    for(const id of ['tsp-generate','tsp-preset'])$(id).addEventListener(id==='tsp-generate'?'click':'change',()=>{notify('pause');generate();});
    $('tsp-algorithm').addEventListener('change',()=>{notify('pause');reset();});
    generate();view=U.createCanvas(canvas,draw);chart=U.createCanvas($('tsp-chart'),draw);draw();
    return {
      step(){
        if(mode==='race'&&gaEngine){
          for(let k=0;k<8&&!state.done;k++)state=engine.step();
          if(!gaState.done)gaState=gaEngine.step();
          history.push(state.distance);gaHistory.push(gaState.distance);
          if(history.length>600){history=history.filter((_,i)=>i%2===0);gaHistory=gaHistory.filter((_,i)=>i%2===0);}
          update();
          return state.done&&gaState.done;
        }
        state=engine.step();history.push(state.distance);
        if(history.length>600)history=history.filter((_,i)=>i%2===0);
        update();
        return state.done;
      },
      reset,
      resize(){view.resize();chart.resize();},
      snapshot:()=>state
    };
  }
  const api={mount};globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.tspLab=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
})();