(function (root) {
'use strict';
const PC = root.PaperCraft = root.PaperCraft || {};

function createScope(){const cleanups=[];return {on(el,event,fn){el.addEventListener(event,fn);cleanups.push(()=>el.removeEventListener(event,fn));},add(fn){cleanups.push(fn);},destroy(){cleanups.splice(0).reverse().forEach(fn=>fn());}};}
function fitCanvas(canvas){const width=Math.max(240,canvas.getBoundingClientRect().width||600),height=220,dpr=Math.min(3,globalThis.devicePixelRatio||1);canvas.width=Math.round(width*dpr);canvas.height=height*dpr;const ctx=canvas.getContext('2d');if(ctx)ctx.setTransform(dpr,0,0,dpr,0,0);return {ctx,width,height};}
function observeCanvas(canvas,draw,scope){if(typeof ResizeObserver!=='undefined'){const ob=new ResizeObserver(draw);ob.observe(canvas);scope.add(()=>ob.disconnect());}else if(globalThis.addEventListener)scope.on(globalThis,'resize',draw);draw();}
function readStore(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function saveStore(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}

const api = {createScope,fitCanvas,observeCanvas,readStore,saveStore};
Object.assign(PC, api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
