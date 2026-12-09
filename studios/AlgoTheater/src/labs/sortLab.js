(function(){
  'use strict';
  function mount(root,notify=()=>{}){
    const A=globalThis.AlgoTheater,U=A.canvasUtils,P=U.palette,$=id=>root.querySelector('#'+id);let input=[],engines=[],states=[],views=[],audio=null,sound=false,lastTone=0;
    const labels={quick:'快速排序',merge:'归并排序',heap:'堆排序',shell:'希尔排序',insertion:'插入排序'};
    for(const side of ['left','right']){$('sort-'+side).innerHTML=Object.entries(labels).map(([v,t])=>`<option value="${v}">${t}</option>`).join('');$('sort-'+side).value=side==='left'?'quick':'merge';$('sort-'+side).addEventListener('change',()=>{notify('pause');reset();});}
    function draw(){views.forEach((v,side)=>{const s=states[side];if(!s)return;const {ctx:c,width:w,height:h}=v;c.clearRect(0,0,w,h);const bar=w/s.array.length,max=Math.max(1,...input);s.array.forEach((n,i)=>{c.fillStyle=s.done?P.emerald:s.active.includes(i)?P.rose:side===0?P.cyan:P.gold;const bh=n/max*(h-36);c.fillRect(i*bar+1,h-16-bh,Math.max(1,bar-2),bh);});});}
    function update(){states.forEach((s,i)=>{$('sort-metrics-'+(i?'right':'left')).innerHTML=`<span>比较 <b>${s.comparisons}</b></span><span>交换 <b>${s.swaps}</b></span><span>写入 <b>${s.writes}</b></span>`;});$('sort-status').textContent=states.every(s=>s.done)?'两条跑道均已完成排序。':states.some(s=>s.done)?'一条跑道已完成，另一条仍在继续。':'相同输入 · 每步各执行一个操作';draw();}
    function reset(){engines=['left','right'].map(side=>A.sorting.createStepper(input,$('sort-'+side).value));states=engines.map(e=>e.snapshot());update();}
    function generate(){const n=Number($('sort-size').value),type=$('sort-distribution').value;input=Array.from({length:n},(_,i)=>type==='few'?10+Math.floor(Math.random()*4)*20:type==='random'?5+Math.floor(Math.random()*95):Math.round((i+1)/n*100));if(type==='reversed')input.reverse();if(type==='nearly')for(let i=0;i<Math.max(1,n/12);i++){const at=Math.floor(Math.random()*(n-1));[input[at],input[at+1]]=[input[at+1],input[at]];}reset();}
    function tone(){if(!sound||!audio)return;const now=audio.currentTime;if(now-lastTone<.035)return;lastTone=now;const s=states[0],value=s.array[s.active[0]]||20,pitches=[0,2,4,7,9],degree=Math.floor(value/100*20),frequency=130.81*2**((pitches[degree%5]+12*Math.floor(degree/5))/12);const osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=frequency;gain.gain.setValueAtTime(.025,now);gain.gain.exponentialRampToValueAtTime(.001,now+.09);osc.connect(gain);gain.connect(audio.destination);osc.start(now);osc.stop(now+.1);osc.onended=()=>{osc.disconnect();gain.disconnect();};}
    $('sort-audio').addEventListener('click',async()=>{const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C){notify('当前浏览器不支持 Web Audio，动画仍可使用。');return;}try{if(!audio)audio=new C();await audio.resume();sound=!sound;$('sort-audio').textContent='♫ 声音：'+(sound?'开启':'关闭');$('sort-audio').setAttribute('aria-pressed',String(sound));}catch(e){sound=false;notify('音频暂不可用，请继续观察动画。');}});
    for(const id of ['sort-generate','sort-size','sort-distribution'])$(id).addEventListener(id==='sort-generate'?'click':'change',()=>{notify('pause');generate();});
    generate();views=['left','right'].map(side=>U.createCanvas($('sort-canvas-'+side),draw));draw();return {step(){states=engines.map(e=>e.step());tone();update();return states.every(s=>s.done);},reset,resize(){views.forEach(v=>v.resize());},snapshot:()=>states};
  }
  const api={mount};globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.sortLab=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
})();
