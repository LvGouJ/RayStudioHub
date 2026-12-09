(function(){
  'use strict';
  function createStepper({mode='knapsack',weights=[2,3,4,5],values=[3,4,5,8],capacity=9,a='ALGORITHM',b='RHYTHM'}={}){
    if(mode==='knapsack'&&(!Number.isInteger(capacity)||capacity<0||weights.length!==values.length||weights.some(w=>!Number.isInteger(w)||w<=0)||values.some(v=>!Number.isFinite(v))))throw new Error('请使用正整数重量、有限价值和非负整数容量');
    const first=Array.from(a),second=Array.from(b),rows=mode==='knapsack'?weights.length+1:first.length+1,cols=mode==='knapsack'?capacity+1:second.length+1;
    const table=Array.from({length:rows},()=>Array(cols).fill(null));let cursor=0,current=null,dependencies=[],done=false,backtrack=[],selected=[];
    const history=[];
    function trace(){backtrack=[];selected=[];let i=rows-1,j=cols-1;while(i>0||j>0){backtrack.push([i,j]);if(mode==='knapsack'){if(i===0)break;if(table[i][j]!==table[i-1][j]){selected.unshift(i-1);j-=weights[i-1];}i--;}
      else if(mode==='lcs'){if(i&&j&&first[i-1]===second[j-1]){selected.unshift(first[i-1]);i--;j--;}else if(i&&(!j||table[i-1][j]>=table[i][j-1]))i--;else j--;}
      else {if(i&&j&&table[i][j]===table[i-1][j-1]+(first[i-1]===second[j-1]?0:1)){i--;j--;}else if(i&&table[i][j]===table[i-1][j]+1)i--;else j--;}}
      backtrack.push([0,0]);}
    function snapshot(){return {table:table.map(r=>r.slice()),current,dependencies:dependencies.slice(),backtrack:backtrack.slice(),selected:selected.slice(),value:done?table[rows-1][cols-1]:null,done,rows,cols,cursor};}
    function step(){
      if(done)return snapshot();
      history.push({cursor,current:current?current.slice():null,dependencies:dependencies.map(d=>d.slice()),done,backtrack:backtrack.map(p=>p.slice()),selected:selected.slice()});
      const i=Math.floor(cursor/cols),j=cursor%cols;current=[i,j];dependencies=[];
      if(mode==='knapsack'){if(!i||!j)table[i][j]=0;else {dependencies=[[i-1,j]];let best=table[i-1][j];if(weights[i-1]<=j){dependencies.push([i-1,j-weights[i-1]]);best=Math.max(best,table[i-1][j-weights[i-1]]+values[i-1]);}table[i][j]=best;}}
      else if(!i||!j)table[i][j]=mode==='edit'?i+j:0;
      else {dependencies=[[i-1,j],[i,j-1],[i-1,j-1]];table[i][j]=mode==='edit'?Math.min(table[i-1][j]+1,table[i][j-1]+1,table[i-1][j-1]+(first[i-1]===second[j-1]?0:1)):first[i-1]===second[j-1]?table[i-1][j-1]+1:Math.max(table[i-1][j],table[i][j-1]);}
      cursor++;if(cursor===rows*cols){done=true;trace();}return snapshot();
    }
    function stepBack(){
      if(!history.length)return snapshot();
      const last=history.pop();
      const idx=last.cursor,i=Math.floor(idx/cols),j=idx%cols;
      table[i][j]=null;
      cursor=last.cursor;current=last.current;dependencies=last.dependencies;done=last.done;backtrack=last.backtrack;selected=last.selected;
      return snapshot();
    }
    return {snapshot,step,stepBack};
  }
  const api={createStepper};globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.dp=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
})();