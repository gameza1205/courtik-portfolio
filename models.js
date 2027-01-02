import * as T from './three.js'
const nodes=[...document.querySelectorAll('.model')]
const surface=document.createElement('canvas')
let gl,initialized=false,run=null;
const onscreen=new Set();
const visibility=new IntersectionObserver(entries=>{
 for(const e of entries)e.isIntersecting?onscreen.add(e.target):onscreen.delete(e.target);
 activate()
},{rootMargin:'160px'})
function activate(){
 if(document.documentElement.classList.contains('flinging'))return
 if(onscreen.size&&!initialized){
  initialized=true;
  gl=surface.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
  if(gl)start();else fallback();
 }
 run?.()
}
document.addEventListener('courtik-settled',activate)
nodes.forEach(el=>visibility.observe(el))
function fallback(){
  for (const el of nodes.filter(el=>el.matches('.plane'))) {
    // The paper plane gets a still, flat-shaded silhouette on
    // browsers without WebGL2. Use the same-sized canvas in either mode.
    el.width=el.height=320
    const ctx=el.getContext('2d')
    const face=(points,color)=>{
      ctx.fillStyle=color
      ctx.beginPath()
      for(const [x,y] of points)ctx.lineTo(x,y)
      ctx.closePath()
      ctx.fill()
    }
    face([[35,132],[284,45],[216,263],[158,208],[110,243],[100,164]],'#171719')
    face([[35,132],[284,45],[100,164]],'#d0d1d5')
    face([[100,164],[284,45],[129,179],[110,243]],'#7c1919')
    face([[129,179],[158,208],[110,243]],'#fa312c')
    face([[129,179],[284,45],[216,263]],'#f6f6f8')
  }
}
// Service objects use the same studio and one renderer as the paper plane.
// Request new frames only when the chosen angle actually changes.
function serviceModel(kind,group,add,silver,red,material){
 const graphite=material(0x28282d,.66,.29)
 const black=material(0x0b0b10,.55,.24)
 const satin=material(0xbabac1,.74,.28)
 const pale=material(0xf4f5ff,.59,.22)
 const led=new T.MeshStandardMaterial({color:0xff312c,emissive:0xff120d,emissiveIntensity:1.04,metalness:.22,roughness:.21})
 const ink=new T.MeshStandardMaterial({color:0x101014,metalness:.24,roughness:.36})
 const scarlet=material(0xfa0b08,.48,.25)
 const emit=(shape,d,b,mat,x,y,z)=>{
   const solid=new T.ExtrudeGeometry(shape,{depth:d,bevelSegments:4,steps:1,bevelSize:b,bevelThickness:b,curveSegments:8})
   solid.translate(0,0,-d*.5)
   return add(solid,mat,x,y,z)
 }
 function slab(w,h,d,r,mat,x=0,y=0,z=0,b=.015){
   const path=new T.Shape(),u=w/2,v=h/2
   r=Math.min(r,u,v)
   path.moveTo(-u+r,-v);path.lineTo(u-r,-v)
   path.quadraticCurveTo(u,-v,u,-v+r);path.lineTo(u,v-r)
   path.quadraticCurveTo(u,v,u-r,v);path.lineTo(-u+r,v)
   path.quadraticCurveTo(-u,v,-u,v-r);path.lineTo(-u,-v+r)
   path.quadraticCurveTo(-u,-v,-u+r,-v)
   return emit(path,d,b,mat,x,y,z)
 }
 function polygon(points,d,b,mat,x,y,z){
   const path=new T.Shape()
   points.forEach(([a,c],i)=>i?path.lineTo(a,c):path.moveTo(a,c))
   path.closePath()
   return emit(path,d,b,mat,x,y,z)
 }
 function cap(r,h,mat,x,y,z,axis='z'){
   const obj=add(new T.CylinderGeometry(r,r,h,40),mat,x,y,z)
   if(axis==='z')obj.rotation.x=Math.PI/2
   if(axis==='x')obj.rotation.z=Math.PI/2
   return obj
 }
 if(kind==='site'){
   // Milled browser bezel, inset viewport, raised code mark and cursor.
   slab(2.15,1.56,.16,.17,graphite,0,.03,-.065,.044)
   slab(2.12,1.53,.1,.155,silver,0,.03,.044,.035)
   slab(2.01,1.43,.04,.11,black,0,.03,.132,.022)
   slab(1.94,1.05,.02,.062,ink,0,-.116,.162,.009)
   slab(1.95,.016,.009,.008,satin,0,.449,.178,.002)
   for(let j=0;j<3;j++)cap(.046,.026,j?j===1?satin:silver:led,-.825+j*.155,.594,.18)
   slab(.90,.103,.015,.05,graphite,.27,.596,.184,.004)
   slab(.12,.026,.014,.013,pale,.846,.6,.184,.002)
   const chevron=[[-.12,.025],[.142,.232],[.142,.104],[.004,0],[.142,-.104],[.142,-.232],[-.12,-.025]]
   for(const side of [-1,1]){
     polygon(chevron.map(([x,y])=>[-side*x,y]),.055,.019,pale,.34*side-.105,-.095,.24)
   }
   slab(.092,.644,.058,.018,scarlet,-.105,-.095,.242,.012).rotation.z=-.29
   const arrow=[[-.23,.38],[-.24,-.26],[-.075,-.126],[.068,-.398],[.211,-.32],[.062,-.06],[.304,-.056]]
   polygon(arrow,.105,.032,graphite,.711,-.491,.318).rotation.z=.15
   polygon(arrow,.093,.017,scarlet,.711,-.491,.402).rotation.z=.15
   group.rotation.set(.16,-.37,-.085)
   group.position.set(.03,.055,0)
   group.scale.setScalar(1.045)
 }else if(kind==='api'){
   // Three server trays share one chassis. The centre tray is red enamel.
   for(let i=-1;i<=1;i++){
     const y=i*.535,body=i===0?scarlet:satin
     slab(1.82,.38,1.14,.11,body,0,y,0,.043)
     slab(1.72,.307,.041,.07,graphite,0,y,.622,.016)
     slab(1.65,.257,.014,.05,ink,0,y,.655,.01)
     slab(.45,.065,.028,.032,i===0?pale:led,-.47,y,.68,.007)
     for(let j=0;j<7;j++)slab(.036,.16,.014,.015,graphite,-.028+j*.074,y,.68,.005)
     for(const x of [.58,.715])cap(.037,.025,x>.6?silver:led,x,y,.681)
     for(let j=0;j<5;j++)slab(.047,.16,.01,.014,black,-.957,y,.31-j*.12,.003).rotation.y=-Math.PI*.5
     if(i!==1)slab(1.55,.088,.9,.03,black,0,y+.264,0,.01)
   }
   group.rotation.set(.365,.495,-.03)
   group.scale.setScalar(.962)
   group.position.set(.012,-.018,0)
 }else{
   // Rounded headset with a recessed visor, separate earpieces and aerial.
   slab(1.59,1.19,.48,.39,silver,0,-.145,0,.166)
   slab(1.66,1.22,.13,.42,pale,0,-.145,.268,.078)
   slab(1.57,1.076,.12,.362,graphite,0,-.15,.394,.041)
   slab(1.49,.99,.126,.337,black,0,-.15,.453,.035)
   for(const side of [-1,1]){
     slab(.139,.36,.038,.071,led,.34*side,-.093,.568,.012)
     cap(.326,.15,graphite,side*.943,-.15,0,'x')
     cap(.29,.133,scarlet,side*1.04,-.15,0,'x')
     cap(.226,.045,silver,side*1.114,-.15,0,'x')
     cap(.161,.053,graphite,side*1.131,-.15,0,'x')
     cap(.094,.063,red,side*1.156,-.15,0,'x')
   }
   const smile=new T.CatmullRomCurve3([[-.145,-.393,.572],[0,-.447,.572],[.145,-.393,.572]].map(p=>new T.Vector3(...p)))
   add(new T.TubeGeometry(smile,20,.022,10,false),pale)
   cap(.165,.102,graphite,0,.641,0,'y')
   cap(.125,.051,scarlet,0,.702,0,'y')
   cap(.042,.32,silver,0,.88,0,'y')
   add(new T.SphereGeometry(.15,36,22),scarlet,0,1.08,0)
   group.rotation.set(.135,-.29,.078)
   group.scale.setScalar(.995)
   group.position.y=-.065
 }
 return group.rotation.y
}

function start(){
 const renderer=new T.WebGLRenderer({canvas:surface,context:gl,alpha:true,antialias:true})
 renderer.setSize(512,512)
 const camera=new T.PerspectiveCamera(35,1,.1,30)
 camera.position.z=5
 const studio=document.createElement('canvas')
 studio.width=512;studio.height=256
 const ctx=studio.getContext('2d')
 ctx.fillStyle='#17171b';ctx.fillRect(0,0,512,256)
 for(const [x,y,w,h,c] of [[0,12,512,48,'white'],[40,0,65,215,'white'],[134,0,9,220,'white'],[205,0,46,256,'red'],[310,30,122,98,'white'],[0,190,512,22,'#aaaaaf']]){
 ctx.fillStyle=c;ctx.fillRect(x,y,w,h)
 }
 const env=new T.CanvasTexture(studio)
 env.mapping=T.EquirectangularReflectionMapping
 const material=(color,metalness=.88,roughness=.19)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
 const red=material(0xff1712,.58),silver=material(0xeeeeff)
 const items=nodes.map(el=>{
 const scene=new T.Scene(),group=new T.Group()
 scene.environment=env
 const light=new T.DirectionalLight(0xffffff,3)
 light.position.set(-2,4,4)
 scene.add(group,light,new T.AmbientLight(0xffffff,.5))
 function add(geo,mat,x=0,y=0,z=0){
 const m=new T.Mesh(geo,mat);m.position.set(x,y,z);group.add(m);return m
 }
 let base
 if(el.dataset.object){
   base=serviceModel(el.dataset.object,group,add,silver,red,material)
 }else{
  const tip=[1.12,.84,0],fold=[-.48,-.41,.4],tail=[-.44,-1,-.12]
 for(const [pts,mat] of [[[tip,[-1.28,-.04,0],fold],silver],[[tip,fold,tail],red],[[tip,tail,[-.14,-.52,0]],silver],[[tip,[-.38,-.3,.46],[.55,-1,0]],red]]){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));geo.computeVertexNormals();add(geo,mat)
 }
 }
 el.width=el.height=512
 return {el,scene,group,base,ctx:el.getContext('2d'),yaw:0}
 })
 const objects=items.filter(item=>item.el.dataset.object)
 const dial=document.querySelector('.services')
 const active=objects.findIndex(item=>item.el.closest('button').hasAttribute('data-current'))
 objects.forEach((item,i)=>{item.yaw=-Math.sin((i-Math.max(active,0))*2*Math.PI/objects.length)*.29})
 dial.addEventListener('service-angle',e=>{
   objects.forEach((item,i)=>{item.yaw=e.detail[i]})
 })
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 let last=0,time=0,px=0
 addEventListener('pointermove',e=>px=e.clientX/innerWidth-.5)
 let raf=0
 const modal=document.querySelector('#modal')
 run=()=>{
   if(!raf&&!document.documentElement.classList.contains("flinging")&&onscreen.size&&!modal.open&&!document.hidden)raf=requestAnimationFrame(draw)
 }

 document.addEventListener('visibilitychange',run)
 modal.addEventListener('close',run)
 new MutationObserver(run).observe(document.querySelector('.hero'),{attributeFilter:['class']})
 dial.addEventListener('service-angle',run)
 function draw(now){
 raf=0
 if(!onscreen.size||modal.open||document.hidden)return
 if(now-last<33){run();return}
 const paused=document.querySelector('.hero').classList.contains('paused')||document.querySelector('dialog[open]')
 if(!paused)time+=Math.min(now-last,60)*.001
 last=now
 for(const item of items){
 const {el,scene,group,ctx,base}=item
 if(base!==undefined){
   const yaw=paused||reduce.matches ? 0 : item.yaw
   if(item.done&&Math.abs(item.renderedYaw-yaw)<.002)continue
   const bounds=el.getBoundingClientRect()
   if(!bounds.width||bounds.bottom<-300||bounds.top>innerHeight+300)continue
   group.rotation.y=base+yaw
   item.renderedYaw=yaw
 }else{
   const b=el.getBoundingClientRect()
   if(!b.width||b.bottom<0||b.top>innerHeight||paused&&item.done)continue
   const angle=(b.top+b.height/2)/innerHeight-.5
   group.rotation.set(.12,0,0)
   if(!paused){
     group.rotation.y+=.32*Math.sin(time*.7)+angle*.7+px*.45
     group.rotation.z=.16*Math.sin(time)
     group.position.y=.065*Math.sin(time*1.6)
   }
 }
  renderer.render(scene,camera)
 ctx.clearRect(0,0,512,512);ctx.drawImage(surface,0,0)
 if(!item.done&&base!==undefined)el.classList.add("loaded")
 item.done=true
 }
 if(!paused&&items.some(item=>item.base===undefined&&onscreen.has(item.el)))run()
 }
 run()
}
