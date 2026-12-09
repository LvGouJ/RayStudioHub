(function(){
  'use strict';
  function mount(doc=globalThis.document){
    const A=globalThis.AlgoTheater,$=id=>doc.getElementById(id);let active=0,playing=false,timer=null,toastTimer=null;
    function pause(){playing=false;if(timer!==null)clearTimeout(timer);timer=null;$('play').textContent='▶ 开始演算';}
    function notify(message){if(message==='pause'){pause();return;}$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true;},3000);}
    const labs=[A.pathLab,A.tspLab,A.sortLab,A.dpLab].map((lab,i)=>lab.mount($('lab-'+(i+1)),notify));
    function switchLab(index){pause();active=index;for(let i=0;i<4;i++){const selected=i===index;$('tab-'+(i+1)).setAttribute('aria-selected',String(selected));$('tab-'+(i+1)).tabIndex=selected?0:-1;$('lab-'+(i+1)).hidden=!selected;}labs[index].resize();}
    function step(){const done=labs[active].step();if(done)pause();return done;}
    function tick(){if(!playing)return;if(step())return;timer=setTimeout(tick,Math.max(12,260-Number($('speed').value)*24));}
    function toggle(){if(playing){pause();return;}playing=true;$('play').textContent='Ⅱ 暂停演算';tick();}
    function reset(){pause();labs[active].reset();}
    for(let i=0;i<4;i++){$('tab-'+(i+1)).addEventListener('click',()=>switchLab(i));$('tab-'+(i+1)).addEventListener('keydown',e=>{if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?3:(active+(e.key==='ArrowRight'?1:3))%4;switchLab(next);$('tab-'+(next+1)).focus();}});}
    $('play').addEventListener('click',toggle);$('step').addEventListener('click',()=>{pause();step();});$('reset').addEventListener('click',reset);$('speed').addEventListener('input',()=>{$('speed-label').textContent=$('speed').value+'×';});
    function keyboard(e){if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;const target=e.target;if(target&&(target.isContentEditable||target.closest('input, select, textarea, button, a, [role="button"], [contenteditable="true"]')))return;if(/^[1-4]$/.test(e.key)){e.preventDefault();switchLab(Number(e.key)-1);}else if(e.code==='Space'||e.key===' '){e.preventDefault();toggle();}else if(e.key.toLowerCase()==='r'){e.preventDefault();reset();}}
    doc.addEventListener('keydown',keyboard);switchLab(0);return {labs,switchLab,step,reset,toggle,pause,get active(){return active;},get playing(){return playing;},destroy(){pause();clearTimeout(toastTimer);doc.removeEventListener('keydown',keyboard);}};
  }
  const api={mount};globalThis.AlgoTheater=globalThis.AlgoTheater||{};globalThis.AlgoTheater.app=api;
  if(typeof module!=='undefined'&&module.exports){module.exports=api;}
  if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',()=>{api.instance=mount(document);});
})();
