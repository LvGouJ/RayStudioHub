(function (root) {
'use strict';
const S = root.StatLab = root.StatLab || {};

const colors={ink:'#243f48',green:'#2c6a57',red:'#b35c45',grid:'#dedbcf',muted:'#78817b'};
function mount(canvas,draw){let dead=false;function redraw(){if(dead)return;const rect=canvas.getBoundingClientRect(),w=Math.max(280,rect.width||600),h=rect.height>40?rect.height:(canvas.dataset.height?+canvas.dataset.height:300),dpr=Math.min(3,root.devicePixelRatio||1);canvas.width=w*dpr;canvas.height=h*dpr;const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);draw(c,w,h);}const observer=typeof root.ResizeObserver==='function'?new root.ResizeObserver(redraw):null;observer?.observe(canvas);root.addEventListener?.('resize',redraw);redraw();return {redraw,destroy(){dead=true;observer?.disconnect();root.removeEventListener?.('resize',redraw);}};}
function frame(c,w,h,xmin,xmax,ymin,ymax,xlabel='x',ylabel='密度'){const X=x=>48+(x-xmin)/(xmax-xmin||1)*(w-70),Y=y=>h-38-(y-ymin)/(ymax-ymin||1)*(h-66);c.font='11px system-ui';c.lineWidth=1;for(let i=0;i<=4;i++){const x=xmin+(xmax-xmin)*i/4,y=ymin+(ymax-ymin)*i/4;c.strokeStyle=colors.grid;c.beginPath();c.moveTo(X(x),28);c.lineTo(X(x),h-38);c.moveTo(48,Y(y));c.lineTo(w-22,Y(y));c.stroke();c.fillStyle=colors.muted;c.fillText(x.toFixed(2),X(x)-12,h-20);c.fillText(y.toFixed(2),3,Y(y)+4);}c.fillStyle=colors.ink;c.fillText(xlabel,w-70,h-3);c.fillText(ylabel,48,14);return {X,Y};}
function line(c,pts,X,Y,color=colors.green){c.strokeStyle=color;c.lineWidth=2;c.beginPath();let started=false;for(const p of pts){if(!Number.isFinite(p.x+p.y)){started=false;continue;}if(!started){c.moveTo(X(p.x),Y(p.y));started=true;}else c.lineTo(X(p.x),Y(p.y));}c.stroke();}
function dot(c,x,y,r=4,color=colors.green){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();}
function scope(el){const off=[];return {el,id:id=>el.querySelector('#'+id),on(node,event,fn){node.addEventListener(event,fn);off.push(()=>node.removeEventListener(event,fn));},destroy(){off.forEach(f=>f());}};}
const api={colors,mount,frame,line,dot,scope};

S.canvasUtils = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
