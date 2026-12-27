import * as T from './three.js'
const nodes=[...document.querySelectorAll('.model')]
const surface=document.createElement('canvas')
const gl=surface.getContext('webgl2',{alpha:true,antialias:true})
if(gl) start()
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
 const red=material(0xff1712,.58),silver=material(0xeeeeff),black=material(0x171719,.12,.58)
 const items=nodes.map(el=>{
 const scene=new T.Scene(),group=new T.Group()
 scene.environment=env
 const light=new T.DirectionalLight(0xffffff,3)
 light.position.set(-2,4,4)
 scene.add(group,light,new T.AmbientLight(0xffffff,.5))
 function add(geo,mat,x=0,y=0,z=0){
 const m=new T.Mesh(geo,mat);m.position.set(x,y,z);group.add(m);return m
 }
 const ring=(r,d,m)=>add(new T.TorusGeometry(r,d,24,96),m)
 if(el.matches('.wheel')){
 ring(1,.31,black);ring(.77,.085,silver).position.z=.21
 ring(.65,.065,red)
 for(let i=0;i<10;i++){
 const a=i*Math.PI/5
 add(new T.BoxGeometry(.74,.085,.12),silver,.4*Math.cos(a),.4*Math.sin(a),.21).rotation.z=a+.18
 }
 add(new T.CylinderGeometry(.19,.19,.16,32),red,0,0,.24).rotation.x=Math.PI/2
 }else if(el.matches('.frame')){
 for(let i=-1;i<=1;i++)for(let j of [-1,1]){
 const mat=i===0?red:silver
 add(new T.BoxGeometry(1.56,.11,.14),mat,0,j*.72,i*.6)
 add(new T.BoxGeometry(.11,1.4,.14),mat,j*.72,0,i*.6)
 }
 }else if(el.matches('.layers')){
 for(let i=-1;i<=1;i++)add(new T.BoxGeometry(1.55,.16,1.55),i? silver:red,0,i*.56)
 }else{
 const tip=[1.12,.84,0],fold=[-.48,-.41,.4],tail=[-.44,-1,-.12]
 for(const [pts,mat] of [[[tip,[-1.28,-.04,0],fold],silver],[[tip,fold,tail],red],[[tip,tail,[-.14,-.52,0]],silver],[[tip,[-.38,-.3,.46],[.55,-1,0]],red]]){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));geo.computeVertexNormals();add(geo,mat)
 }
 }
 el.width=el.height=512
 return {el,scene,group,ctx:el.getContext('2d')}
 })
 let last=0,time=0,px=0
 addEventListener('pointermove',e=>px=e.clientX/innerWidth-.5)
 function draw(now){
 requestAnimationFrame(draw)
 if(now-last<33)return
 const paused=document.querySelector('.hero').classList.contains('paused')||document.querySelector('dialog[open]')
 if(!paused)time+=Math.min(now-last,60)*.001
 last=now
 for(const item of items){
 const {el,scene,group,ctx}=item,b=el.getBoundingClientRect()
 if(!b.width||b.bottom<0||b.top>innerHeight||paused&&item.done)continue
 const angle=(b.top+b.height/2)/innerHeight-.5
 group.rotation.set(el.matches('.layers,.frame')?.48:.12,el.matches('.plane')?0:-.51,0)
 if(!paused){
 group.rotation.y+=.32*Math.sin(time*.7)+angle*.7+px*.45
 group.rotation.z=el.matches('.wheel')?time*.46-angle:.16*Math.sin(time)
 group.position.y=.065*Math.sin(time*1.6)
 }
 renderer.render(scene,camera)
 ctx.clearRect(0,0,512,512);ctx.drawImage(surface,0,0)
 item.done=true
 }
 }
 requestAnimationFrame(draw)
}
