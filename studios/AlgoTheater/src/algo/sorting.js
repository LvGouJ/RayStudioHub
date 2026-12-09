(function(){
  'use strict';
  const names=['quick','merge','heap','shell','insertion'];
  function* operations(a,name){
    function* compare(i,j){yield {type:'compare',indices:[i,j]};return a[i]-a[j];}
    function* swap(i,j){[a[i],a[j]]=[a[j],a[i]];yield {type:'swap',indices:[i,j],values:[a[i],a[j]]};}
    function* write(i,value){a[i]=value;yield {type:'write',indices:[i],values:[value]};}
    function* quick(lo,hi){if(lo>=hi)return;let p=lo;for(let j=lo;j<hi;j++){if((yield* compare(j,hi))<0){yield* swap(p,j);p++;}}yield* swap(p,hi);yield* quick(lo,p-1);yield* quick(p+1,hi);}
    function* merge(lo,hi){if(hi-lo<2)return;const mid=(lo+hi)>>1;yield* merge(lo,mid);yield* merge(mid,hi);const out=[];let i=lo,j=mid;while(i<mid&&j<hi){if((yield* compare(i,j))<=0)out.push(a[i++]);else out.push(a[j++]);}out.push(...a.slice(i,mid),...a.slice(j,hi));for(let k=0;k<out.length;k++)yield* write(lo+k,out[k]);}
    function* sift(root,end){while(root*2+1<end){let child=root*2+1;if(child+1<end&&(yield* compare(child,child+1))<0)child++;if((yield* compare(root,child))>=0)return;yield* swap(root,child);root=child;}}
    if(name==='quick')yield* quick(0,a.length-1);
    else if(name==='merge')yield* merge(0,a.length);
    else if(name==='heap'){for(let i=(a.length>>1)-1;i>=0;i--)yield* sift(i,a.length);for(let end=a.length-1;end>0;end--){yield* swap(0,end);yield* sift(0,end);}}
    else {for(let gap=name==='shell'?Math.floor(a.length/2):1;gap>0;gap=name==='shell'?Math.floor(gap/2):0){for(let i=gap;i<a.length;i++){let j=i;while(j>=gap){if((yield* compare(j-gap,j))<=0)break;yield* swap(j-gap,j);j-=gap;}}}}
  }
  function createStepper(input,name='quick'){
    if(!names.includes(name))throw new Error('未知排序算法');
    const array=input.slice(),iterator=operations(array,name);let comparisons=0,swaps=0,writes=0,done=false,active=[];
    function snapshot(){return {array:array.slice(),comparisons,swaps,writes,active:active.slice(),done};}
    return {snapshot,step(){if(done)return snapshot();const next=iterator.next();done=next.done;if(!done){const op=next.value;active=op.indices;if(op.type==='compare')comparisons++;if(op.type==='swap'){swaps++;writes+=2;}if(op.type==='write')writes++;}else active=[];return snapshot();}};
  }
  const api={names,createStepper};globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.sorting=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
})();
