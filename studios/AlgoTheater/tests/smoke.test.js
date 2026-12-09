'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
class Element {
  constructor(tag='div',id=''){this.tagName=tag.toUpperCase();this.id=id;this.value='';this.hidden=false;this.listeners={};this.attributes={};this.textContent='';this.isContentEditable=false;this.calls=0;}
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
  removeEventListener(name,fn){this.listeners[name]=(this.listeners[name]||[]).filter(f=>f!==fn);}
  fire(name,data={}){for(const fn of this.listeners[name]||[])fn({target:this,preventDefault(){},...data});}
  setAttribute(k,v){this.attributes[k]=v;}
  focus(){}
  closest(){return ['INPUT','SELECT','BUTTON','A','TEXTAREA'].includes(this.tagName)?this:null;}
  setPointerCapture(){}
  getBoundingClientRect(){return {left:0,top:0,width:800,height:this.id==='tsp-chart'?94:360};}
  getContext(){const el=this;return new Proxy({}, {get(target,key){return target[key]??((...args)=>{el.calls++;if(['fillRect','moveTo','lineTo','arc'].includes(key))assert.ok(args.every(Number.isFinite),'finite canvas geometry');});},set(target,key,value){target[key]=value;return true;}});}
  querySelector(selector){return this.doc.getElementById(selector.slice(1));}
  set innerHTML(value){this.html=value;if(this.tagName==='SELECT'){const m=value.match(/<option value="([^"]+)"/);if(m)this.value=m[1];}}
  get innerHTML(){return this.html||'';}
}
function environment(){
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),doc=new Element('document'),elements={};doc.getElementById=id=>elements[id]||null;
  for(const match of html.matchAll(/<(\w+)\b([^>]*\bid="([^"]+)"[^>]*)>/g)){const el=new Element(match[1],match[3]);el.doc=doc;const value=match[2].match(/\bvalue="([^"]*)"/);if(value)el.value=value[1];elements[el.id]=el;}
  for(const match of html.matchAll(/<select\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)){const options=[...match[2].matchAll(/<option([^>]*)>([^<]*)<\/option>/g)];const selected=options.find(m=>m[1].includes('selected'))||options[0];if(selected)elements[match[1]].value=(selected[1].match(/value="([^"]+)"/)||[])[1]||selected[2];}
  const context=vm.createContext({document:doc,console,setTimeout,clearTimeout,devicePixelRatio:2,ResizeObserver:class{observe(){}disconnect(){}}});
  for(const match of html.matchAll(/<script defer src="([^"]+)"/g))vm.runInContext(fs.readFileSync(path.join(__dirname,'..',match[1]),'utf8'),context,{filename:match[1]});
  doc.fire('DOMContentLoaded');return {app:context.AlgoTheater.app.instance,context,doc,elements};
}
test('file-style global loading mounts and steps all labs with Canvas 2D',()=>{
  const {app,elements:e}=environment();assert.equal(app.labs.length,4);
  try{for(let i=0;i<4;i++){e['tab-'+(i+1)].fire('click');assert.equal(app.active,i);assert.equal(e['lab-'+(i+1)].hidden,false);for(let j=0;j<30;j++)e.step.fire('click');app.reset();}
    assert.ok(e['path-canvas'].calls>100);assert.ok(e['tsp-canvas'].calls>100);assert.ok(e['sort-canvas-left'].calls>100);assert.ok(e['dp-canvas'].calls>100);
    e['path-maze'].fire('click');e['path-clear'].fire('click');
    e['path-canvas'].fire('pointerdown',{clientX:200,clientY:200,pointerId:1});e['path-canvas'].fire('pointermove',{clientX:220,clientY:200});e['path-canvas'].fire('pointerup');
    for(const strategy of ['ga','sa']){e['tsp-algorithm'].value=strategy;e['tsp-algorithm'].fire('change');app.switchLab(1);for(let j=0;j<4;j++)app.step();}
    e['tsp-canvas'].fire('click',{clientX:10,clientY:10});
    for(const mode of ['edit','lcs','knapsack']){e['dp-mode'].value=mode;e['dp-mode'].fire('change');app.switchLab(3);for(let j=0;j<200;j++)if(app.step())break;assert.equal(app.labs[3].snapshot().done,true);}
    for(const id of ['sort-left','sort-right']){e[id].value='heap';e[id].fire('change');}app.switchLab(2);app.step();
  }finally{app.destroy();}
});
test('keyboard shortcuts skip focused controls; playback pauses on lab switch',()=>{
  const {app,elements:e,doc}=environment();try{
    doc.fire('keydown',{key:'4',code:'Digit4'});assert.equal(app.active,3);
    for(const target of [e['dp-a'],e.play,e['dp-mode']]){doc.fire('keydown',{key:' ',code:'Space',target});assert.equal(app.playing,false);doc.fire('keydown',{key:'1',target});assert.equal(app.active,3);}
    doc.fire('keydown',{key:' ',code:'Space'});assert.equal(app.playing,true);e['tab-1'].fire('click');assert.equal(app.playing,false);
    app.step();doc.fire('keydown',{key:'r'});assert.equal(app.labs[0].snapshot().visited.length,0);
    e['tab-1'].fire('keydown',{key:'ArrowRight'});assert.equal(app.active,1);
  }finally{app.destroy();}
});
test('unsupported audio and invalid DP inputs degrade without exceptions',async()=>{
  const {app,elements:e}=environment();try{e['sort-audio'].fire('click');assert.match(e.toast.textContent,/不支持/);e['dp-weights'].value='0';e['dp-values'].value='4';e['dp-apply'].fire('click');assert.match(e.toast.textContent,/正整数/);app.switchLab(3);app.step();}finally{app.destroy();}
});
test('v2.0: 4-algorithm path benchmark, TSP race mode, and DP stepBack work cleanly',()=>{
  const {app,elements:e}=environment();
  try{
    e['path-bench'].fire('click');
    const benchHtml=e['path-bench-table'].innerHTML;
    assert.match(benchHtml,/A\*/);
    assert.match(benchHtml,/Dijkstra/);
    assert.match(benchHtml,/BFS/);
    e['tsp-algorithm'].value='race';
    e['tsp-algorithm'].fire('change');
    app.switchLab(1);
    const beforeTsp=e['tsp-canvas'].calls;
    const beforeChart=e['tsp-chart'].calls;
    for(let i=0;i<5;i++)app.step();
    assert.ok(e['tsp-canvas'].calls>beforeTsp);
    assert.ok(e['tsp-chart'].calls>beforeChart);
    app.switchLab(3);
    app.step();
    app.step();
    const beforeBack=app.labs[3].snapshot().cursor;
    e['dp-back'].fire('click');
    assert.equal(app.labs[3].snapshot().cursor,beforeBack-1);
  }finally{app.destroy();}
});
