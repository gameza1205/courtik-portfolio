import * as T from './three.js';
window.formaTour=function(root,modal){
 const get=s=>root.querySelector(s), view=get('.villa-view'), bar=get('.villa-routes'), label=get('.villa-label');
 const names=['Гостиная','Кухня','Холл','Кабинет','Спальня 1','Спальня 2','Терраса'];
 const dest=[
  [[1,.229,.558],[6,.55,.552],[4,.784,.57],[5,.898,.56]],
  [[0,.716,.544],[2,.067,.577]],
  [[1,.548,.585],[3,.903,.606]],
  [[2,.85,.58]],[[0,.762,.564]],[[0,.055,.56]],[[0,.912,.589]]
 ];
 const starts=[.5,.51,.55,.47,.51,.61,.43];
 const sources=names.map((_,i)=>'art/forma/'+i+'.webp');
 const {sin,cos,atan,tan,min,max,PI}=Math,span=3.12;
 const clamp=(n,a=0,b=1)=>max(a,min(b,n)),ease=n=>{n=clamp(n);return n*n*(3-2*n)},mix=(a,b,t)=>a+(b-a)*t;
 let at=0,yaw=0,tilt=-.045,moving=false,closed=false,frame=0,pins=[],drag=null,aspect=1,lens=.55,w=1,h=1;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2);
 camera.position.z=1;
 const gl=new T.WebGLRenderer({antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
 gl.setPixelRatio(min(devicePixelRatio,1.4));
 const canvas=gl.domElement;view.prepend(canvas);canvas.tabIndex=0;
 canvas.setAttribute('aria-label','Осмотр дома. Потяните мышью или используйте стрелки.');
 const cache=new Map(),loader=new T.TextureLoader();
 async function load(i){
  if(cache.has(i))return cache.get(i);
  const t=await loader.loadAsync(sources[i]);
  if(closed){t.dispose();return null}
  t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=false;t.minFilter=T.LinearFilter;
  gl.initTexture(t);cache.set(i,t);return t
 }
 function keep(i){
  for(const [key,t] of cache)if(key!==i){t.dispose();cache.delete(key)}
 }
 const uniforms={};
 for(const [k,value] of Object.entries({photo:null,nextPhoto:null,angles:new T.Vector2(),lens:new T.Vector2(),door:new T.Vector2(),stepIn:0,turn:0,blend:0,span}))uniforms[k]={value};
 // Project the panoramas onto a curved wall, floor and ceiling. Move the
 // viewpoint toward a physical doorway before passing through the opening.
 const surface=new T.ShaderMaterial({uniforms,
 vertexShader:`varying vec2 screen;void main(){screen=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 varying vec2 screen;
 uniform vec2 angles,lens,door;
 uniform float stepIn,turn,blend,span;
 uniform sampler2D photo,nextPhoto;
 vec3 direction(vec2 a){
  vec3 d=vec3(screen*lens,1.);
  d.yz=mat2(cos(a.y),-sin(a.y),sin(a.y),cos(a.y))*d.yz;
  d.xz=mat2(cos(a.x),-sin(a.x),sin(a.x),cos(a.x))*d.xz;
  return normalize(d);
 }
 vec2 projectRoom(vec3 origin,vec3 ray){
  float k=dot(origin.xz,ray.xz), l=max(.00001,dot(ray.xz,ray.xz));
  float wall=(sqrt(max(0.,k*k+l*(1.-dot(origin.xz,origin.xz))))-k)/l;
  float floorHit=(.54-sign(ray.y)*origin.y)/max(.00001,abs(ray.y));
  vec3 q=origin+ray*min(wall,floorHit);
  vec2 uv=vec2(atan(q.x,q.z)/span,atan(q.y,length(q.xz))/(span*.5))+.5;
  return clamp(uv,.001,.999);
 }
 void main(){
  vec3 entry=vec3(sin(door.x),0.,cos(door.x));
  vec3 eye=entry*stepIn;
  eye.y=.006*sin(16.*stepIn)*sin(3.14159*stepIn);
  vec2 coord=projectRoom(eye,direction(angles));
  vec3 col=texture2D(photo,coord).rgb;
  if(blend>0.){
   vec3 incoming=direction(vec2(turn,-.045));
   vec2 dest=projectRoom(-vec3(sin(turn),0.,cos(turn))*.29*(1.-blend),incoming);
   vec2 diff=(coord-vec2(.5+door.x/span,door.y))*vec2(1.9,.54);
   float edge=length(diff)-blend*.46;
   float mask=smoothstep(.0,.37,blend)*(1.-smoothstep(-.075,.075,edge));
   col=mix(col,texture2D(nextPhoto,dest).rgb,max(mask,smoothstep(.65,1.,blend)));
  }
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }`});
 const geometry=new T.PlaneGeometry(2,2);
 scene.add(new T.Mesh(geometry,surface));
 const yawFor=u=>(u-.5)*span;
 const limit=()=>span/2-atan(lens*aspect)-.028;
 function draw(){
  if(closed||!uniforms.photo.value)return;
  uniforms.angles.value.set(yaw,tilt);uniforms.lens.value.set(lens*aspect,lens);
  gl.render(scene,camera);
  for(const [b,[to,x,y]] of pins){
   const a=yawFor(x)-yaw,z=cos(a),dy=tan((.5-y)*span*.5),distance=z*cos(tilt)+dy*sin(tilt);
   const px=.5+sin(a)/(2*distance*lens*aspect),py=.5-(dy*cos(tilt)-z*sin(tilt))/(2*distance*lens);
   b.hidden=moving||distance<.05||px<.046||px>.954||py<.17||py>.94;
   b.style.left=clamp(px*w,55,w-55)+'px';b.style.top=py*h+'px'
  }
 }
 function resize(){
  if(closed||!view.clientWidth||!view.clientHeight)return;
  w=view.clientWidth;h=view.clientHeight;aspect=w/h;
  lens=min(.64,1.3/aspect);const ratio=min(devicePixelRatio,1.45,Math.sqrt(1000000/(w*h)));
  if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))gl.setDrawingBufferSize(w,h,ratio);
  yaw=clamp(yaw,-limit(),limit());draw()
 }
 const observer=new ResizeObserver(resize);observer.observe(view);resize();
 const buttons=names.map((name,i)=>{
  const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>go(i);bar.append(b);return b
 });
 function arrive(i,t){
  at=i;moving=false;label.textContent=names[i];yaw=clamp(yawFor(starts[i]),-limit(),limit());tilt=-.045;
  uniforms.photo.value=uniforms.nextPhoto.value=t;uniforms.stepIn.value=uniforms.blend.value=0;
  buttons.forEach((b,j)=>{b.disabled=false;b.setAttribute('aria-pressed',String(j===i))});
  pins.forEach(([b])=>b.remove());
  pins=dest[i].map(edge=>{
   const b=document.createElement('button');b.type='button';b.className='villa-pin';b.textContent=names[edge[0]];b.onclick=()=>go(edge[0]);view.append(b);return [b,edge]
  });draw()
 }
 function route(i,to,last=-1){
  if(i===to)return [];
  for(const e of dest[i])if(e[0]!==last){
   const rest=route(e[0],to,i);if(rest)return [e,...rest]
  }
 }
 function move([to,x,y],t){
  return new Promise(resolve=>{
   const angle=yawFor(x),from=yaw,pitch=tilt,turn=300+Math.abs(angle-from)*260;
   const start=performance.now(),target=clamp(yawFor(starts[to]),-limit(),limit());
   label.textContent=names[at]+' → '+names[to];
   uniforms.door.value.set(angle,1-y);uniforms.nextPhoto.value=t;uniforms.turn.value=target;
   function tick(now){
    if(closed)return resolve();
    const p=clamp((now-start-turn)/1080),look=ease((now-start)/turn);
    const depth=.81*ease(p);
    const maxTurn=span/2-(1-depth)*atan(lens*aspect)-.025;
    yaw=clamp(mix(from,angle,look),-maxTurn,maxTurn);tilt=mix(pitch,-.035,look);
    uniforms.stepIn.value=depth;uniforms.blend.value=ease((p-.39)/.61);draw();
    if(p<1)frame=requestAnimationFrame(tick);
    else{at=to;yaw=target;tilt=-.045;uniforms.photo.value=t;uniforms.stepIn.value=uniforms.blend.value=0;draw();resolve()}
   }
   frame=requestAnimationFrame(tick)
  })
 }
 async function go(to){
  if(moving||closed)return;
  moving=true;drag=null;buttons.forEach(b=>b.disabled=true);
  try{
   const path=route(at,to);
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.documentElement.classList.contains('quiet')){
    for(const edge of path){
     const t=await load(edge[0]);if(closed)return;
     await move(edge,t);if(closed)return;
     keep(at)
    }
   }
   const t=await load(to);if(!closed){arrive(to,t);keep(to)}
  }catch(e){
   if(!closed){
    if(cache.has(at))arrive(at,cache.get(at));
    moving=false;buttons.forEach(b=>b.disabled=false);label.textContent='Не удалось загрузить панораму';console.warn(e)
   }
  }
 }
 function look(dx,dy){
  if(moving)return;
  yaw=clamp(yaw+dx,-limit(),limit());tilt=clamp(tilt+dy,-.19,.18);draw()
 }
 canvas.onpointerdown=e=>{if(!moving){drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}};
 canvas.onpointermove=e=>{if(drag){look((drag[0]-e.clientX)*2*atan(lens*aspect)/w,(e.clientY-drag[1])*.002);drag=[e.clientX,e.clientY]}};
 canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=()=>drag=null;
 canvas.onkeydown=e=>{
  const delta={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key];
  if(delta){e.preventDefault();look(...delta)}
 };
 get('.villa-reset').onclick=()=>go(at);
 modal.addEventListener('close',()=>{
  closed=true;observer.disconnect();cancelAnimationFrame(frame);
  cache.forEach(t=>t.dispose());cache.clear();geometry.dispose();surface.dispose();gl.dispose();gl.forceContextLoss()
 },{once:true});
 label.textContent='Загружаем гостиную…';go(0);
 return {resize,go}
};
