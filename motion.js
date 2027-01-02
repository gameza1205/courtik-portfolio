// Skip transient scenes during a fling. Scroll itself stays native.
(()=>{
 const root=document.documentElement;
 let timer=0,previous=scrollY;
 const samples=[];
 function settle(){
   timer=0;
   samples.length=0;
   root.classList.remove('flinging');
   document.dispatchEvent(new Event('courtik-settled'));
 }
 addEventListener('scroll',()=>{
   // Require nearly a full viewport in one burst. Isolated wheel ticks
   // and high-refresh displays can otherwise produce misleading speeds.
   const now=performance.now(),y=scrollY;
   const height=Math.max(600,innerHeight);
   const jump=Math.abs(y-previous);
   previous=y;
   while(samples.length && now-samples[0].time>85)samples.shift();
   const distance=samples.length?Math.abs(y-samples[0].y):0;
   samples.push({time:now,y});
   if(jump>=1.2*height || distance>=height*(timer ? .72 : .85)){
     if(!timer){root.classList.add('flinging');document.dispatchEvent(new Event('courtik-fling'))}
     clearTimeout(timer);
     timer=setTimeout(settle,70);
   }
 },{passive:true});
 addEventListener('pageshow',()=>{previous=scrollY;samples.length=0;if(timer){clearTimeout(timer);settle()}});
})();
// One native scroll position drives both reels, all text and the 3D camera.
// Wheel and touch events stay with the browser, including momentum and back.
function createCourtikMotion(actions){
  'use strict';
  const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const {min,max,sin,PI,round}=Math;
  const clamp=x=>max(0,min(1,x)),mix=(a,b,t)=>a+(b-a)*t;
  function smooth(a,b,n){const p=clamp((n-a)/(b-a));return p*p*(3-2*p)}
  const home=$('#home'),frame=$('.home-frame'),intro=$('.intro'),bottom=$('.base'),header=$('.mast');
  const spiral=$('#spiral'),shape=$('.sculpture'),tint=$('.tint'),iris=$('.iris'),strands=$('#back'),chain=$('#chain');
  const holder=$('.stage'),rotor=$('.process-art'),ring=$('.orbit-track'),hand=$('.hand');
  const ticker=$('.step-line'),showcase=$('.showcase'),steps=$('.walk-steps');
  const wtitle=$('.walk-heading'),hint=$('.walk-actions');
  const services=$('#services'),about=$('#about'),contact=$('#contact'),plane=$('.flight'),caption=$('#contact .wrap');
  const anchors=all('.project-anchor'),headLines=[$('.hello'),...all('h1 .glyph'),$('.intro .about'),$('.intro .actions')];
  const serviceItems=all('.service-item'),tech=all('.technology');
  const root=document.documentElement;
  const deck=$('.deck'),preview=$('.spread.barber .cover');
  const reels={};
  for(const [id,count] of [['projects',actions.count],['plan',4]]){
    const section=$('#'+id),pin=section.querySelector('.reel');
    reels[id]={id,section,pin,count,start:0,end:0,run:0,unit:0,pad:0};
  }
  const projects=reels.projects,plan=reels.plan;
  let cardWidth,w,h,origin,destination,base,wide,growStart,dayTop,contactTop,aboutTop,bioBottom;
  let task=0,layoutTask=0,enabled=false;
  const top=el=>el.getBoundingClientRect().top+scrollY;
  const fmt=x=>round(x*1000)/1000;
  const set=(el,key,value)=>{if(el.style[key]!==value)el.style[key]=value};
  const moved=new Set();
  function move(el,transform,opacity=1){
    moved.add(el);
    set(el,'transform',transform);set(el,'opacity',String(fmt(clamp(opacity))));
  }
  const raised=(el,v,dist=38)=>move(el,'translate3d(0,'+fmt((1-v)*dist)+'px,0)',v);
  function dock(element,container){
    const b=element.getBoundingClientRect(),c=container.getBoundingClientRect();
    return {x:b.left+b.width*.5,y:b.top-c.top+b.height*.5,size:b.width};
  }
  const probe=document.createElement('span');probe.className='height-probe';probe.ariaHidden='true';
  document.body.appendChild(probe);
  // Only hold a scene when every control fits within the stable viewport.
  function measure(){
    layoutTask=0;
    if($('dialog[open]'))return;
    enabled=actions.motion();
    root.classList.toggle('cinema',enabled);
    root.classList.toggle('quiet',!enabled);
    w=root.clientWidth;h=probe.offsetHeight||innerHeight;
    wide=matchMedia('(min-width:761px)').matches;
    home.classList.toggle('has-run',enabled&&frame.offsetHeight<h+4);
    for(const r of Object.values(reels)){
      const gallery=r===projects;
      const hold=gallery || (enabled&&r.pin.offsetHeight<=h+3&&h>=527);
      // The pinned gallery may be taller than a short phone viewport.
      // Let the excess scroll normally before holding the controls in view.
      r.extra=gallery?max(0,r.pin.offsetHeight-innerHeight):0;
      if(gallery)r.pin.style.top=-r.extra+'px';
      r.unit=hold?round(h*(gallery?(wide?.64:.58):wide?.64:.52)):0;
      r.pad=hold?round(h*(gallery?.12:.10)):0;
      r.run=r.unit*(r.count-1)+2*r.pad;
      r.section.classList.toggle('has-run',hold);
      r.section.style.setProperty('--travel',r.run+'px');
    }
    for(const r of Object.values(reels)){
      r.start=top(r.section)+r.extra;r.end=r.start+r.run;r.height=r.pin.offsetHeight;
    }
    anchors.forEach((el,i)=>set(el,'top',(projects.extra+i*projects.unit+projects.pad)+'px'));
    origin=dock(holder,frame);destination=dock(rotor,plan.pin);
    cardWidth=preview.offsetWidth;
    set(deck,'transformOrigin','calc(50% + '+(cardWidth*.5)+'px) 50%');
    base=Math.ceil(max(origin.size,destination.size,min(w,h)*.81));
    set(shape,'width',base+'px');
    growStart=plan.end+max(0,plan.height-h);
    dayTop=top(services);aboutTop=top(about);contactTop=top(contact);
    bioBottom=top($('.stack'));
    paint();
  }
  function reflow(){if(root.classList.contains('flinging'))return;if(!layoutTask)layoutTask=requestAnimationFrame(measure)}
  function at(r,y){
    if(!r.run)return r===projects?actions.currentProject():actions.currentStep();
    return max(0,min(r.count-1,(y-r.start-r.pad)/r.unit));
  }
  function seek(id,index){
    const r=reels[id];
    if(r.run){
      // A direct selection lands in the matching hold without flashing
      // intermediate cards or fighting a trackpad's inertia.
      const y=r.start+r.pad+index*r.unit;
      if(Math.abs(y-scrollY)>1)scrollTo({top:y,behavior:'instant'});
    }
    queue();
  }
  const nearProjects=()=>scrollY>projects.start-h&&scrollY<projects.end+projects.height;
  const camera={pitch:0,yaw:0,roll:0,active:false};
  const notify=new Event('courtik-camera');
  window.courtikView=camera;
  function place(x,y,size,alpha,pitch,yaw,roll){
    const visible=alpha>.001&&size>0;
    if(visible)move(shape,'translate3d('+fmt(x-base*.5)+'px,'+fmt(y-base*.5)+'px,0) scale('+fmt(size/base)+')',alpha);
    else set(shape,'opacity','0');
    Object.assign(camera,{active:visible,pitch,yaw,roll});
    document.dispatchEvent(notify);
  }
  const poses=[[.19,1.04,-.73],[1.21,.07,.29],[2.5,-.69,1.11],[3.32,.42,2.1]];
  function pose(step){
    const i=min(2,Math.floor(step)),t=step-i;
    return poses[i].map((x,k)=>mix(x,poses[i+1][k],t*.32+.68*smooth(0,1,t)));
  }
  // Rack focus between two overlapping layers. Use a single reversible
  // timeline so a flick in the opposite direction cannot queue a second fade.

  function focusLayer(el,radius){
    const value=radius<.05?'':'blur('+fmt(radius)+'px)';
    set(el,'filter',value);
  }
  let phase, lastFrame, destinationPhase;
  function focusPhase(y,entry){
    const now=performance.now();
    const cut=entry-.41*h;
    if(destinationPhase===undefined || !enabled)destinationPhase=y>=cut?2:0;
    else if(y>=cut+.018*h)destinationPhase=2;
    else if(y<=cut-.018*h)destinationPhase=0;
    if(root.classList.contains("flinging") || !enabled || phase===undefined || y>entry+.52*h || y<entry-1.15*h){
      phase=destinationPhase;
    }else if(phase!==destinationPhase){
      const increment=min(42,now-lastFrame)/515;
      phase+=max(-increment,min(increment,destinationPhase-phase));
      if(Math.abs(destinationPhase-phase)>.0001)queue();
      else phase=destinationPhase;
    }
    lastFrame=now;
    return phase;
  }
  function paint(){
    task=0;
    if(!origin)return;
    const y=max(0,scrollY),p=at(projects,y),u=at(plan,y);
    const a=projects.start,b=projects.end,c=plan.start;
    const entry=a-projects.extra;
    const fast=root.classList.contains('flinging');
    const transition=focusPhase(y,entry);
    const homeAlpha=1-smooth(.34,1.81,transition);
    // The camera closes in before the first cover resolves at the same point.
    const workIn=smooth(.85,1.86,transition);
    const radius=wide?10:7;
    const crossing=!fast&&enabled&&transition>0&&transition<2;
    // The background loses focus before the project becomes readable.
    // Avoid filtering the large, transformed mesh outside the viewport.
    focusLayer(showcase,crossing&&workIn>0?radius*(1-smooth(.94,1.82,transition)):0);
    // Cancel the sticky reel's release until its last card has receded.
    const exit=enabled?clamp((y-b)/max(1,c-b)):0;
    const retreat=smooth(.085,.49,exit);
    const cardAlpha=1-smooth(.30,.49,exit);
    const locked=enabled&&(workIn<.5||exit>.12);
    showcase.classList.toggle('departing',exit>0);
    set(showcase,'transform',exit>0&&exit<.5?'translate3d(0,'+fmt(y-b)+'px,0)':'');
    if(exit>0&&exit<.50)showcase.style.setProperty('--atmosphere',String(fmt(1-smooth(0,.235,exit))));
    else if(showcase.style.getPropertyValue('--atmosphere'))showcase.style.removeProperty('--atmosphere');
    // The pre-positioned reel also covers the hero buttons before entry.
    if(projects.pin.inert!==locked)projects.pin.inert=locked;
    set(projects.pin,"pointerEvents",locked?"none":"");
    set(showcase,'visibility',enabled&&(!workIn||!cardAlpha)?'hidden':'');
    set(showcase,'opacity',enabled?String(fmt(workIn*cardAlpha)):'');
    set(frame,'opacity',enabled?String(fmt(homeAlpha)):'');
    const workOut=smooth(0,.235,exit);
    const stepIn=smooth(.745,.975,exit),day=smooth(growStart+25,dayTop-h*.026,y);
    const arrival=clamp((y-(contactTop-h))/max(1,min(h,document.documentElement.scrollHeight-innerHeight-contactTop+h)));
    header.classList.toggle('light',y>dayTop-h*.34&&y<contactTop-105);
    if(projects.run&&y>=a-h&&y<=b+projects.height)actions.project(round(p));
    if(plan.run&&y>=c-h&&y<=plan.end+plan.height)actions.step(round(u));
    set(ticker,'transform','scaleX('+fmt((u+1)*.25)+')');
    set(hand,'transform','rotate('+(enabled?fmt(12+u*90+day*108):12)+'deg)');
    if(!enabled){set(preview,"scale","");camera.spiral=false;set(spiral,"opacity","0");place(0,0,0,0,0,0,0);return}
    const lift=smooth(0,a*.59,y),pre=smooth(a*.105,a*.987,y);
    if(y<=a+.25*h){
      for(let i=0;i<headLines.length;i++){
        const tm=smooth(.005+i*.011,.283+i*.009,y/a);
        move(headLines[i],'translate3d('+fmt(wide?-55*tm:0)+'px,'+fmt(-min(190,h*.189)*tm)+'px,0) rotateX('+fmt(tm*48)+'deg)',1-smooth(.22,.96,tm));
      }
      move(bottom,'translateY('+fmt(lift*32)+'px)',1-smooth(.025,.25,y/a));
    }
    set(preview,'scale',crossing?String(fmt(mix(.68,1,smooth(.78,1.94,transition)))):'');
    // Pivot around the actual right edge. Negative yaw sends the left edge away.
    const lens=max(500,cardWidth*1.52);
    move(deck,retreat>0&&cardAlpha?'perspective('+fmt(lens)+'px) rotateY('+fmt(-78*retreat)+'deg)':'',1);
    focusLayer(deck,!fast&&cardAlpha?2.2*smooth(.33,.49,exit):0);
    const cut=smooth(0,.47,day),split=1-stepIn-cut;
    const details=smooth(.80,1,exit);
    const controls=smooth(.855,1,exit);
    // Offset the incoming section's natural upward scroll while it resolves.
    const hold=max(0,c-y);
    move(wtitle,'translateY('+fmt(32*split-hold)+'px)',stepIn*(1-cut));
    move(steps,'translateY('+fmt(36*(1-details-cut)-hold)+'px)',details*(1-cut));
    move(hint,'translateY('+fmt(24*(1-controls-cut)-hold)+'px)',controls*(1-cut));
    move(ring,'translateY('+fmt(-hold)+'px) scale('+fmt(.85+.15*stepIn+.42*day)+') rotate('+fmt(split*42)+'deg)',stepIn*(1-cut));
    // A continuous path in object space. No screenshots of the mesh are
    // animated; even mid-transition its reflections update at each rotation.
    let x,y0,d,alpha,angles;
    const intoWalk=smooth(.235,.825,exit);
    const sweep=sin(PI*smooth(.11,.98,pre)),orbit=p/4;
    const depth=wide?max(w*.76,h*1.03):max(w*1.68,h*.80);
    const backX=w*(wide?.703-.18*orbit:.63-.25*orbit);
    const backY=h*(.53+.085*sin(PI*2*orbit));
    const rest=[.64+.79*orbit,1.14-1.11*orbit,-1.23-1.62*orbit];
    if(y<a || (crossing && y<=b)){
      x=mix(origin.x,backX,pre)-w*(wide?.225:.16)*sweep;
      y0=mix(origin.y,backY,pre)-h*.04*sweep;
      d=mix(origin.size,depth,pre)*(1+.41*sweep);
      alpha=1;
      angles=rest.map((n,k)=>n*pre+[.38,.22,-.38][k]*sweep);
    } else {
      const t=intoWalk;
      const path=smooth(.285,.83,exit);
      const launch=1-Math.pow(1-t,2);
      x=mix(w*.5-cardWidth*.31,destination.x,path);
      y0=mix((projects.height*.5-projects.extra),destination.y,path)-max(0,min(y-c,plan.height-h));
      d=destination.size*(.065+.935*launch+.105*sin(PI*t));
      alpha=smooth(.235,.365,exit);
      const now=pose(u);
      angles=now.map((n,k)=>n+[.78,-1.22,.93][k]*(1-launch));
      if(day>0){
        const glide=smooth(.04,.77,day);
        x=mix(x,w*.51,glide)+w*.29*smooth(.43,.97,day);
        y0=mix(y0,h*.47,glide)-h*.28*smooth(.36,.95,day);
        d*=1+day*2.08;
        alpha*=1-smooth(.25,.856,day);
        angles[0]+=glide*.63;angles[1]-=glide*.8;angles[2]+=glide*.94;
      }
    }
    if(y<=b && transition>0){
      const lock=smooth(0,.94,transition);
      const zoom=smooth(.12,1.72,transition);
      x=mix(x,w*.5,lock);
      y0=mix(y0,projects.height*.5-projects.extra,lock);
      d=mix(d,depth*2.35,zoom*zoom);
      alpha*=1-smooth(.91,1.68,transition);
    }
    const lines=y<=b?1-smooth(.02,1.13,transition):0;
    camera.spiral=lines>.001;
    camera.spiralX=(x-w*.5)/h;
    camera.spiralY=.5-y0/h;
    set(spiral,'opacity',String(fmt(lines*(.78+.21*sweep))));
    place(x,y0,d,alpha,...angles);
    set(tint,'opacity',String(fmt(smooth(.04,1.5,transition)*(1-workOut))));
    set(strands,'opacity',String(fmt((1-pre)*homeAlpha*(camera.hasSpiral?0:1)+stepIn*(1-day)*.67)));
    set(strands,'transform','translate3d(0,'+fmt(-min(16,y/h*13))+'%,0) rotate('+fmt((pre-stepIn)*13)+'deg) scale('+fmt(1+pre*.33)+')');
    set(iris,'opacity',String(fmt(smooth(.256,.717,day))));
    const chainAlpha=String(fmt(smooth(.651,.987,day)));
    if(chain.style.getPropertyValue('--chain-alpha')!==chainAlpha)chain.style.setProperty('--chain-alpha',chainAlpha);
    if(y>growStart-h*.15&&y<dayTop+h*1.8){
      raised($('#services .section-title'),smooth(.59,.91,day),50);
      serviceItems.forEach((el,i)=>{
        const v=smooth(.56+i*.054,.99,day);
        move(el,'perspective(910px) translate3d(0,'+fmt(72*(1-v))+'px,0) rotateX('+fmt(-35*(1-v))+'deg)',v);
      });
      raised($('.plan-content'),smooth(dayTop-h*.34,dayTop-5,y),54);
    }
    if(y>aboutTop-h*1.14){
      raised($('.bio'),smooth(aboutTop-h*.86,aboutTop-h*.32,y),60);
      tech.forEach((el,i)=>raised(el,smooth(bioBottom-h*(.96-i*.019),bioBottom-h*(.69-i*.024),y),40));
    }
    if(y>contactTop-h*1.14){
      const t=smooth(0,1,arrival),s=1-t,flight=clamp(t*1.18),lag=1-flight;
      move(plane,'translate3d('+fmt(-w*.4*lag)+'px,'+fmt(h*(.34*lag+.061*sin(2*PI*flight)))+'px,0) scale('+fmt(.37+.63*flight)+') rotate('+fmt(-36*lag+sin(flight*PI*2)*16)+'deg)',smooth(.02,.6,flight));
      raised(caption,smooth(.05,.79,t),52);
      set(contact,'clipPath','inset(0 '+fmt(s*5)+'% 0 round '+fmt(s*min(96,w*.12))+'px)');
      set($('#outro'),'opacity',String(fmt(t)));
    }
  }
  function queue(){if(!task)task=requestAnimationFrame(paint)}
  document.addEventListener('courtik-settled',reflow);
  const ro=new ResizeObserver(reflow);
  [frame,projects.pin,preview,plan.pin,holder,rotor,services,about,contact,probe].forEach(el=>ro.observe(el));
  addEventListener('scroll',queue,{passive:true});
  addEventListener('resize',reflow,{passive:true});
  addEventListener('pageshow',reflow);
  document.fonts.ready.then(reflow);
  $('#modal').addEventListener('close',reflow);
  new MutationObserver(()=>{
    if(enabled===actions.motion())return;
    for(const el of moved){el.style.removeProperty('opacity');el.style.removeProperty('transform')}
    contact.style.removeProperty('clip-path');measure();
  }).observe(home,{attributeFilter:['class']});
  measure();
  if(enabled&&!scrollY&&!location.hash){
    const opening=[...headLines,bottom,shape].map((el,i)=>{
      const model=el===shape;
      return el.animate([{opacity:0,translate:'0 '+(model?40:19)+'px',scale:model?.82:1},
        {opacity:1,translate:'0 0',scale:1}],{duration:model?820:545,delay:model?0:min(i*31,304),
        easing:'cubic-bezier(.15,.83,.21,1)',fill:'backwards'});
    });
    const cancel=()=>opening.forEach(a=>a.cancel());
    addEventListener('scroll',cancel,{once:true,passive:true});
    $('.pause').addEventListener('click',cancel,{once:true});
  }
  return {seek,nearProjects};
}
