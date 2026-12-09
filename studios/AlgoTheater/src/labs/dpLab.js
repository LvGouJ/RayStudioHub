(function(){
  'use strict';
  function mount(root,notify=()=>{}){
    const A=globalThis.AlgoTheater,U=A.canvasUtils,P=U.palette,$=id=>root.querySelector('#'+id);let engine,state,view,count=0,options;
    const presets={
      knapsack:{default:{w:'2,3,4,5',v:'3,4,5,8',c:'9'},dense:{w:'1,2,3,4,6',v:'2,5,7,8,13',c:'10'},tight:{w:'3,4,5,7',v:'4,5,7,9',c:'7'}},
      edit:{default:{a:'ALGORITHM',b:'RHYTHM'},dense:{a:'ACGGCTAG',b:'ACGTCTCG'},tight:{a:'KITTEN',b:'SITTING'}},
      lcs:{default:{a:'ALGORITHM',b:'RHYTHM'},dense:{a:'BDCABA',b:'ABCBDAB'},tight:{a:'DYNAMIC',b:'ANALOGY'}}
    };
    function draw(){if(!view||!state)return;const {ctx:c,width:w,height:h}=view;c.clearRect(0,0,w,h);const left=43,top=31,cw=(w-left-12)/state.cols,ch=Math.min(40,(h-top-15)/state.rows);c.textAlign='center';c.font='11px system-ui';
      for(let j=0;j<state.cols;j++){c.fillStyle=P.muted;c.fillText(options.mode==='knapsack'?String(j):j===0?'∅':Array.from(options.b)[j-1],left+(j+.5)*cw,19);}
      for(let i=0;i<state.rows;i++){c.fillStyle=P.muted;c.fillText(options.mode==='knapsack'?String(i):i===0?'∅':Array.from(options.a)[i-1],22,top+(i+.5)*ch+4);for(let j=0;j<state.cols;j++){const is=(p)=>p&&p[0]===i&&p[1]===j;const back=state.backtrack.some(is),dep=state.dependencies.some(is),current=is(state.current);c.fillStyle=current?P.gold:back?'#12684f':dep?'#155576':state.table[i][j]===null?P.bg:P.elevated;c.fillRect(left+j*cw+1,top+i*ch+1,cw-2,ch-2);c.fillStyle=current?P.bg:state.table[i][j]===null?P.border:P.text;c.fillText(state.table[i][j]===null?'·':String(state.table[i][j]),left+(j+.5)*cw,top+(i+.5)*ch+4);}}
      const center=([i,j])=>({x:left+(j+.5)*cw,y:top+(i+.5)*ch});if(state.current&&!state.done)for(const dep of state.dependencies){const a=center(dep),b=center(state.current),angle=Math.atan2(b.y-a.y,b.x-a.x),end={x:b.x-Math.cos(angle)*10,y:b.y-Math.sin(angle)*10};U.drawLine(c,a,end,P.cyan,1.5);for(const sign of [-1,1])U.drawLine(c,end,{x:end.x-6*Math.cos(angle+sign*.5),y:end.y-6*Math.sin(angle+sign*.5)},P.cyan,1.5);}
    }
    function update(){ $('dp-value').textContent=state.value===null?'—':state.value;$('dp-count').textContent=count+' / '+state.rows*state.cols;$('dp-status').textContent=state.done?'填表完成 · 绿色单元格为最优解回溯路径。':'按行填表，青色单元格为当前状态的依赖。';$('dp-result').textContent=state.done?(options.mode==='knapsack'?'选中物品编号：'+(state.selected.map(i=>i+1).join('、')||'无'):options.mode==='lcs'?'最长公共子序列：'+(state.selected.join('')||'空序列'):'最少编辑次数：'+state.value+'（插入、删除、替换各计 1）'):'逐格计算后，绿色路径展示最优解的回溯过程。';draw();}
    function applyPreset(){
      const mode=$('dp-mode').value,key=$('dp-preset')?.value||'default',p=presets[mode]?.[key]||presets[mode].default;
      if(mode==='knapsack'){$('dp-weights').value=p.w;$('dp-values').value=p.v;$('dp-capacity').value=p.c;}
      else{$('dp-a').value=p.a;$('dp-b').value=p.b;}
    }
    function reset(){try{const mode=$('dp-mode').value,parse=id=>$(id).value.split(/[,，\s]+/).filter(Boolean).map(Number),weights=parse('dp-weights'),values=parse('dp-values'),capacity=Number($('dp-capacity').value);if(mode==='knapsack'&&(!weights.length||weights.length>12||capacity>20))throw new Error('物品数量应为 1–12，容量应为 0–20');options={mode,weights,values,capacity,a:Array.from($('dp-a').value).slice(0,16).join(''),b:Array.from($('dp-b').value).slice(0,16).join('')};engine=A.dp.createStepper(options);state=engine.snapshot();count=0;$('dp-bag-inputs').hidden=mode!=='knapsack';$('dp-string-inputs').hidden=mode==='knapsack';$('dp-formula').textContent=mode==='knapsack'?'dp[i][c] = max(dp[i−1][c], dp[i−1][c−wᵢ] + vᵢ)':mode==='edit'?'相同字符：继承对角；否则：1 + min(删除, 插入, 替换)':'相同字符：对角 + 1；否则：max(上方, 左方)';update();}catch(e){notify(e.message);}}
    $('dp-apply').addEventListener('click',()=>{notify('pause');reset();});
    $('dp-back')?.addEventListener('click',()=>{notify('pause');if(count>0){state=engine.stepBack();count=state.cursor;update();}});
    $('dp-preset')?.addEventListener('change',()=>{notify('pause');applyPreset();reset();});
    $('dp-mode').addEventListener('change',()=>{notify('pause');applyPreset();reset();});
    reset();view=U.createCanvas($('dp-canvas'),draw);draw();
    return {step(){if(!state.done){state=engine.step();count++;update();}return state.done;},stepBack(){if(count>0){state=engine.stepBack();count=state.cursor;update();}},reset,resize(){view.resize();},snapshot:()=>state};
  }
  const api={mount};globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.dpLab=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
})();