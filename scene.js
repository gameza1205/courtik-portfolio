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
      if(!w||!h||!s.show)return;
      const ratio=min(window.devicePixelRatio||1,limit,Math.sqrt(820000/(w*h)));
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
      if(s.show)s.resize();
      else if(el.width>1){el.width=el.height=1;s.ratio=0}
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
  const back=surface($('#back'));
  const visible=s=>s.show&&s.el.style.opacity!=='0';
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
  // Fine strands share curvature, with staggered tension across the bundle.
  function ribbon(s,t,mode){
    const {ctx:g,w,h}=s, small=smallScreen.matches, end=mode===3;
    const time=t*.42,dy=sin(time)+pointer[1]*.6,dx=cos(time*.65)+pointer[0]*.2;
    const threads=19;
    g.lineCap='round';
    g.strokeStyle='#ff312e';
    for(let i=0;i<threads;i++){
      const u=i/(threads-1),p=u-.5,twist=sin(time+u*.36);
      g.beginPath();
      if(end){
        g.moveTo(w*(.31+.25*u),h*1.14);
        g.bezierCurveTo(w*(.46+.2*u),h*(.63+.06*dy),w*(.76-.12*u),h*(1.22-.65*u),1.11*w,h*(-.31+.4*u));
      }else if(small){
        g.moveTo(-.08*w,h*(.78+.22*p));
        g.bezierCurveTo(.29*w,h*(.43+.06*p+.042*dy),.57*w,h*(1.05+.19*p),w*1.08,h*(.54-.26*p+.035*dx));
      }else{
        g.moveTo(w*(.155+.22*u),1.075*h);
        g.bezierCurveTo(w*(.53+.03*dx),h*(.61+.28*p+.028*dy),w*(.67-.08*p),h*(.95+.19*p+.06*twist),w*(.804+dx*.009),h*(.522-.05*p));
        g.bezierCurveTo(w*(.9+.08*p),h*(.25+.02*dy),w*(.98-.07*p),h*(.53+.18*p),w*1.12,h*(.04-.5*p+.06*dy));
      }
      g.globalAlpha=(end?.58:.76)*(.40+.55*u);
      g.lineWidth=(i===threads-1?1.12:.66)*min(1.35,max(.91,w/1500));g.stroke();
    }
    g.globalAlpha=1;
  }
  function drawCover(){
    back.clear();ribbon(back,time,0);back.dirty=false;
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
    if(document.hidden||document.documentElement.classList.contains("flinging"))return;
    const modal=document.querySelector('dialog[open]');
    const live=!modal&&(visible(back)||mini.show||outro.show);
    if(now-last<30&&!stopped&&(live||popup)){request();return}
    const dt=min(.055,(now-last)*.001);last=now;
    let more=false;
    if(popup){
      if(popup.show&&(speed||popup.dirty)){
        knotTime+=speed*dt;
        renderKnot(popup,knotTime,shape,false);
      }
      more=popup.show&&speed>0;
    }else if(!modal){
      if(!stopped){
        time+=dt;
        pointer[0]+=(target[0]-pointer[0])*.075;
        pointer[1]+=(target[1]-pointer[1])*.075;
      }
      if(visible(back)&&(!stopped||back.dirty))drawCover();
      if(mini.show&&(!stopped||mini.dirty))renderKnot(mini,time*.79,0,true);
      if(outro.show&&(!stopped||outro.dirty)){
        outro.clear();ribbon(outro,time*.84,3);outro.dirty=false;
      }
      more=live&&!stopped;
    }
    if(more)request();
  }
  function refresh(){
    [back,mini,outro].forEach(s=>s.dirty=true);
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
  document.addEventListener('courtik-settled',refresh);
  document.addEventListener('courtik-camera',request);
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
      s.el.setAttribute('aria-label','3D-модель «'+b.textContent+'». Потяните, чтобы повернуть.');
      shape=i;s.dirty=true;request();
    }));
    update();
  });
  $('#modal').addEventListener('close',()=>{if(popup)popup.dispose();popup=null;refresh()});
})();
