/* Courtik — procedural canvas scenes. All spatial coordinates are projected at render time. */
(() => {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const { cos, sin, abs, min, max, PI, hypot } = Math, TAU = 2*PI;
  const clamp = (x, a, b) => min(b,max(a,x));
  const hero = $('.hero'), pause = $('.pause');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let stopped = reduced.matches, popup = null, speed = 1, shape = 0, finish = 0;
  let time = 0, knotTime = .3, last = 0, pending = 0;
  const add = (a,b)=>a.map((x,i)=>x+b[i]);
  const sub = (a,b)=>a.map((x,i)=>x-b[i]);
  const mul = (a,f)=>a.map(x=>x*f);
  const cross = ([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  const unit = a => mul(a,1/(hypot(...a)||1));
  function rotation(x,y,z=0){
    const c=cos(x),s=sin(x),d=cos(y),r=sin(y),f=cos(z),g=sin(z);
    return ([a,b,k])=>{
      const u=a*d+k*r, w=k*d-a*r, h=b*c-w*s;
      return [u*f-h*g,u*g+h*f,b*s+w*c];
    }
  }
  function project(p,center,scale,distance){
    const f=scale*distance/(distance-p[2]);
    return [center[0]+p[0]*f,center[1]+p[1]*f];
  }
  function polygon(g, points, fill, stroke, weight=1) {
    g.beginPath();
    for(let j=0;j<points.length;j++)g.lineTo(...points[j]);
    g.closePath();
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=weight;g.stroke()}
  }
  function surface(el,limit=1.6){
    const ctx = el.getContext('2d',{alpha:true});
    const s = {el,ctx,w:0,h:0,ratio:0,show:false,dirty:true};
    s.resize=()=>{
      const w=el.clientWidth, h=el.clientHeight;
      if(!w||!h)return;
      const ratio=min(window.devicePixelRatio||1,limit);
      if(w===s.w&&h===s.h&&ratio===s.ratio)return;
      s.w=w;s.h=h;s.ratio=ratio;
      el.width=Math.round(w*ratio);el.height=Math.round(h*ratio);
      ctx.setTransform(ratio,0,0,ratio,0,0);
      s.dirty=true;request();
    };
    const ro=new ResizeObserver(s.resize);
    ro.observe(el);
    const io=new IntersectionObserver(entries=>{
      s.show=entries[entries.length-1].isIntersecting;
      s.dirty=true;request();
    },{rootMargin:'60px'});
    io.observe(el);
    s.dispose=()=>{ro.disconnect();io.disconnect()};
    s.clear=()=>ctx.clearRect(0,0,s.w,s.h);
    s.resize();
    return s;
  }
  const smallScreen=matchMedia('(max-width:750px)');
  const pointer=[0,0],target=[0,0];
  const back=surface($('#back')), front=surface($('#front'));
  const mini=surface($('#mini-orbit'),2), outro=surface($('#outro'));
  hero.addEventListener('pointermove',e=>{
    if(stopped)return;
    const rect=hero.getBoundingClientRect();
    target[0]=clamp((e.clientX-rect.x)/rect.width*2-1,-1,1);
    target[1]=clamp((e.clientY-rect.y)/rect.height*2-1,-1,1);
  },{passive:true});
  hero.addEventListener('pointerleave',()=>target.fill(0));
  function draggable(s){
    s.angles=[0,0];
    let lastPointer;
    s.el.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0)return;
      s.el.setPointerCapture(e.pointerId);
      lastPointer=e;
    });
    s.el.addEventListener('pointermove',e=>{
      if(!lastPointer||lastPointer.pointerId!==e.pointerId)return;
      const d=5/min(s.w,s.h);
      s.angles[0]-=(e.clientY-lastPointer.clientY)*d;
      s.angles[1]+=(e.clientX-lastPointer.clientX)*d;
      s.dirty=true;request();
      lastPointer=e;
    });
    s.el.addEventListener('lostpointercapture',()=>{lastPointer=null});
  }
  // Deterministic field of small, distant red sparks
  let seed=104712;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const sparks=Array.from({length:220},()=>[random(),random(),random(),random(),random()]);
  function flecks(s,foreground,t,small=false){
    const {w,h,ctx:g}=s;
    const narrow=smallScreen.matches;
    const n=small?80:(narrow?120:220);
    g.strokeStyle='#ff2725';g.lineCap='round';
    g.beginPath();
    for(let i=0;i<n;i++){
      const [a,b,c,d,e]=sparks[i];
      if(foreground!==(c>.86))continue;
      const k=.58+c*c;
      const phase=t*(.011+.017*d);
      const u=(b+phase)%1;
      const x=(narrow?-.1:(small?.51:.32))+a*(narrow?1.14:(small?.56:.78))+.05*u;
      const y=1.04-1.10*u;
      const f=2.7/(3.16-c*.84);
      const X=w*((x-.73)*f+.73+pointer[0]*(c-.45)*.059);
      const Y=h*((y-.5)*f+.5+pointer[1]*(c-.45)*.062);
      if(X<0||Y<0||X>w||Y>h||(!narrow&&X<w*.445&&Y>.2*h&&Y<.83*h))continue;
      const brightness=(.2+.65*d)*(.8+.2*sin(t*1.65+50*e));
      g.globalAlpha=brightness;
      g.lineWidth=(.52+d*1.25)*k*(narrow?.78:1);
      const len=(.6+e**6*7)*k*(narrow?.65:1);
      g.beginPath();g.moveTo(X,Y);g.lineTo(X+len*.85,Y-len*.56);g.stroke();
    }
    g.globalAlpha=1;
  }
  // The paths form a twisted ribbon in 3D. A moving cross section separates the filaments.
  const paths=[
    [[.19,1.19],[.48,.89],[.49,.42],[.73,.46],[.92,.49],[.99,.18],[1.14,-.07]],
    [[.28,1.13],[.59,.78],[.80,1.08],[1.11,.40]],
    [[.52,.04],[.65,.32],[.92,-.1],[1.15,.85]],
    [[.28,1.35],[.65,.25],[.82,1],[1.1,-.38]],
  ];
  const sample=(a,b,c,d,t)=>{const u=1-t;return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d};
  function pathTable(path){
    const count=114;
    return Array.from({length:count+1},(_,i)=>{
      const u=i/count,f=u*(path.length-1)/3,j=min(Math.floor(f)*3,path.length-4);
      const t=f-j/3;
      return [sample(path[j][0],path[j+1][0],path[j+2][0],path[j+3][0],t),
        sample(path[j][1],path[j+1][1],path[j+2][1],path[j+3][1],t),u];
    })
  }
  const tracks=paths.map(pathTable);
  const mobileTracks=[
    [[-.3,.95],[.10,.76],[.08,.22],[.42,.27],[.70,.33],[.92,.39],[1.3,-.17]],
    [[-.22,1.13],[.14,.65],[.59,1.25],[1.23,.25]],
    [[-.12,.4],[.29,.17],[.78,-.22],[1.1,.78]],
    [[.42,1.35],[.83,.56],[.88,.97],[1.18,-.21]]].map(pathTable);
  function ribbon(s,t,mode){
    const {ctx:g,w,h}=s, narrow=smallScreen.matches;
    const points=(narrow?mobileTracks:tracks)[mode];
    const main=mode===0||mode===3;
    const count=main?24:(mode===1?10:4);
    const wave=main?.105:(mode===1?.074:.036);
    const cx=mode===3?.8:(narrow?.54:.73);
    const phase=t*.42+mode*.68;
    const flex=sin(phase);
    const cols=['#ff161d','#f5111b','#ff3932','#e8141a'];
    const size=min(1.45,max(.82,w/1350));
    const yaw=pointer[0],pitch=pointer[1];
    g.lineCap='round';g.lineJoin='round';
    const len=points.length, xPos=new Float32Array(len), yPos=new Float32Array(len);
    const amap=points.map(([x,y,u])=>{
      const bend=cos(7.7*u+phase*.47+mode*.24);
      const twist=sin(10.5*u-1.5+1.23*flex+mode);
      const swirl=cos(9.4*u+.81*flex);
      return [x+.015*bend+u*.013*yaw,y+.04*sin(8*u+phase)+.026*pitch*bend,twist,swirl];
    });
    for(let i=0;i<count;i++){
      const p=i/(count-1)*2-1;
      const special=(i===3||i===count-2||i===Math.floor(count*.49));
      const extrude=main?.09:.042;
      const radius=wave*(main?1:.86);
      const depth=p*extrude;
      const height=p*radius*(narrow?.81:1);
      const offset=sin(i*1.4+phase)*.006;
      let j=0;
      g.beginPath();
      for(const [x,y,twist,swirl] of amap){
        const z=depth*swirl+offset;
        const f=1/(1-z);
        const X=w*((x-cx+z*.153*yaw)*f+cx);
        const Y=h*((y-.5+height*twist+z*.3*pitch+p*p*swirl*.022)*f+.5);
        xPos[j]=X;yPos[j]=Y;g.lineTo(X,Y);j++;
      }
      const strength=main?(special?.94:.33+.31*abs(sin(i*1.3))):(mode===2?.18:(special?.96:.48));
      if(special&&mode!==2){
        g.strokeStyle='#f8151c';g.globalAlpha=.085;g.lineWidth=(i===3?8:5)*size;g.stroke();
        g.globalAlpha=.15;g.lineWidth=3.5*size;g.stroke();
      }
      g.globalAlpha=strength;g.strokeStyle=cols[i%4];g.lineWidth=(special?1.52:.69)*size;g.stroke();
      if((i%3===0||special)&&mode!==2){
        const head=Math.floor(((t*(.078+.024*(i%4))+i*.43578)%1)*len);
        const tail=max(0,head-(special?7:2));
        g.globalAlpha=.92;g.strokeStyle=special?'#ff7566':'#ff3432';g.lineWidth=(special?1.5:1.04)*size;
        g.beginPath();
        for(let l=tail;l<=head;l++)g.lineTo(xPos[l],yPos[l]);g.stroke();
      }
    }
    g.globalAlpha=1;
  }
  function drawPortrait(){
    back.clear();front.clear();
    ribbon(back,time,0);
    flecks(back,false,time);
    ribbon(front,time,1);
    flecks(front,true,time);
    back.dirty=front.dirty=false;
  }
  // Cross sections follow the normal plane of a torus knot.
  const curves=[
    a=>[(1+.46*cos(3*a))*cos(2*a),(1+.46*cos(3*a))*sin(2*a),.66*sin(3*a)],
    a=>[1.41*cos(a),.82*sin(2*a),.65*sin(3*a)],
    a=>[1.19*cos(a),1.19*sin(a),.57*sin(5*a)]
  ];
  const meshes=new Map();
  function segments(index,count){
    const id=index+'_'+count;
    if(meshes.has(id))return meshes.get(id);
    const curve=curves[index],r=index===0?.285:.34;
    const rings=Array.from({length:count},(_,i)=>{
      const a=i/count*TAU,c=curve(a);
      const tangent=unit(sub(curve(a+.001),curve(a-.001)));
      const normal=unit(cross(tangent,[0,0,1]));
      const up=unit(cross(normal,tangent));
      const edge=Array.from({length:28},(_,k)=>{
        const b=k*TAU/28;
        return add(c,add(mul(normal,r*cos(b)),mul(up,r*sin(b))));
      });
      return {c,edge,i};
    });
    meshes.set(id,rings);return rings;
  }
  function renderKnot(s,t,index,thumb){
    const {w,h,ctx:g}=s;
    if(!w||!h)return;
    s.clear();
    const count=thumb?168:228;
    const center=[w*.51,h*.52],scale=min(w,h*1.12)/4.3;
    const rot=rotation((thumb?-.55:.25)+s.angles[0]+.33*sin(t*.36),.37+t*.44+s.angles[1],1.3+.32*sin(t*.73));
    const scan=segments(index,count).map(r=>({ring:r,z:rot(r.c)[2]})).sort((a,b)=>a.z-b.z);
    for(const {ring,z} of scan){
      const ps=ring.edge.map(pt=>project(rot(pt),center,scale,7.2));
      const k=clamp(.65+.25*z,.1,1),hot=ring.i%52<11;
      const lit=Math.round(247*k);
      const style=thumb?0:finish;
      const tone=style===1?'rgb('+lit+','+lit+','+Math.min(255,lit*1.08)+')':
        style===2&&!hot?'rgb('+lit*.32+','+lit*.58+','+lit+')':hot?'rgb('+lit+','+(lit*.95)+','+(lit*.96)+')':'rgb('+lit+','+(lit*.14)+','+(lit*.13)+')';
      polygon(g,ps,hot?'#131314':style===1?'#131318':style===2?'#030a22':'#200306',tone,thumb?1.18:1.48);
    }
    s.dirty=false;
  }
  mini.angles=[0,0];
  function request(){
    if(!pending&&!document.hidden)pending=requestAnimationFrame(frame);
  }
  function frame(now){
    pending=0;
    if(document.hidden)return;
    const modal=document.querySelector('dialog[open]');
    const live=!modal&&(back.show||mini.show||outro.show);
    if(now-last<30&&!stopped&&(live||popup)){request();return}
    const dt=min(.055,(now-last)*.001);last=now;
    let more=false;
    if(popup){
      if(speed||popup.dirty){
        knotTime+=speed*dt;
        renderKnot(popup,knotTime,shape,false);
      }
      more=speed>0;
    }else if(!modal){
      if(!stopped){
        time+=dt;
        pointer[0]+=(target[0]-pointer[0])*.075;
        pointer[1]+=(target[1]-pointer[1])*.075;
      }
      if(back.show&&(!stopped||back.dirty||front.dirty))drawPortrait();
      if(mini.show&&(!stopped||mini.dirty))renderKnot(mini,time*.79,0,true);
      if(outro.show&&(!stopped||outro.dirty)){
        outro.clear();ribbon(outro,time*.84,3);flecks(outro,false,time,true);outro.dirty=false;
      }
      more=live&&!stopped;
    }
    if(more)request();
  }
  function refresh(){
    [front,back,mini,outro].forEach(s=>s.dirty=true);
    request();
  }
  function setIcon(b,id,label){
    b.querySelector('use').setAttribute('href','#i-'+id);
    b.setAttribute('aria-label',label);
    b.title=label;
  }
  function changePause(value){
    stopped=value;
    hero.classList.toggle('paused',stopped);
    setIcon(pause,stopped?'play':'pause',stopped?'Запустить анимацию':'Остановить анимацию');
    if(popup&&stopped){speed=0;$('#speed').value='0';$('#speed-label').textContent='0×'}
    refresh();
  }
  pause.addEventListener('click',()=>changePause(!stopped));
  document.addEventListener('visibilitychange',request);
  reduced.addEventListener('change',()=>changePause(reduced.matches));
  changePause(stopped);
  document.addEventListener('openSculpture',()=>{
    const s=surface($('#sculpture'),2);draggable(s);
    finish=0;
    const colors=[...document.querySelectorAll('.palette button')];
    colors.forEach((b,i)=>b.onclick=()=>{
      finish=i;
      colors.forEach(a=>a.setAttribute('aria-pressed',String(b===a)));
      s.dirty=true;request();
    });
    s.el.addEventListener('keydown',e=>{
      const shift={ArrowLeft:[0,-.17],ArrowRight:[0,.17],ArrowUp:[-.17,0],ArrowDown:[.17,0]}[e.key];
      if(!shift)return;
      e.preventDefault();s.angles[0]+=shift[0];s.angles[1]+=shift[1];s.dirty=true;request();
    });
    popup=s;speed=stopped?0:1;shape=0;knotTime=.3;
    const control=$('#speed');
    control.value=String(speed);
    function update(){
      speed=Number(control.value);
      $('#speed-label').textContent=String(speed).replace('.',',')+'×';s.dirty=true;request();
    }
    control.addEventListener('input',update);
    const items=[...document.querySelectorAll('.knot-tabs button')];
    items.forEach((b,i)=>b.addEventListener('click',()=>{
      items.forEach(a=>a.setAttribute('aria-pressed',String(b===a)));
      shape=i;s.dirty=true;request();
    }));
    update();
  });
  $('#modal').addEventListener('close',()=>{if(popup)popup.dispose();popup=null;refresh()});
})();
