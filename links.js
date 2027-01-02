import {geometry,config,matrix,createDust} from './link-form.js';

// Both renderers use the same interlocked, twisted 3D surfaces. A chain of
// small spheres approximates the other link for a secondary reflection ray.
function gpu(gl,studio){
  const vs=`#version 300 es
    precision highp float;
    layout(location=3) in float releaseAt;
    out float threshold;
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 attr;
    uniform mat3 rotation;
    uniform float zoom;
    uniform vec3 rail[72];
    uniform sampler2D studio;
    out vec3 norm;
    out vec3 detail;
    out vec4 bounce;
    vec2 cap(vec2 n,float coating){
      vec2 uv=clamp(.5+n*vec2(.5,-.5),.001,.999);
      return vec2(uv.x,(uv.y+coating)*.5);
    }
    void main(){
      threshold=releaseAt;
      vec3 p=rotation*position;
      gl_Position=vec4(p.xy*(2.*zoom),-p.z*.3,1.);
      norm=rotation*normal;
      detail=attr;
      bounce=vec4(0.);
      if(norm.z<-.02) return;
      vec3 ray=transpose(rotation)*reflect(vec3(0.,0.,-1.),norm);
      float depth=8.;
      int start=attr.y>.5?0:36;
      int pick=-1;
      const float radius=.289;
      for(int k=0;k<36;k++){
        vec3 delta=rail[start+k]-position;
        float t=dot(ray,delta);
        float q=t*t-dot(delta,delta)+radius*radius;
        if(t>0. && q>=0.){
          float hit=t-sqrt(q);
          if(hit>0. && hit<depth){pick=k;depth=hit;}
        }
      }
      if(pick<0)return;
      vec3 axis=normalize(rail[start+(pick+1)%36]-rail[start+(pick+35)%36]);
      vec3 r=position+depth*ray-rail[start+pick];
      vec3 n=normalize(r-axis*dot(r,axis));
      vec3 reflected=rotation*reflect(ray,n);
      vec2 second=reflected.xy*.5/sqrt(max(.02,.5+.5*reflected.z));
      vec3 color=textureLod(studio,cap(second,1.-attr.y),2.3).rgb;
      float amount=.91-.18*min(1.,depth*.64);
      bounce=vec4(amount*color*mix(vec3(.59),vec3(.50,.135,.135),attr.y), amount);
    }`;
  const fs=`#version 300 es
    precision highp float;
    in float threshold;
    uniform float phase;
    in vec3 norm;
    in vec3 detail;
    in vec4 bounce;
    uniform sampler2D studio;
    out vec4 pixel;
    void main(){
      if(phase>threshold)discard;
      vec3 n=normalize(norm);
      vec2 uv=clamp(.5+n.xy*vec2(.5,-.5),.0008,.9992);
      vec3 light=texture(studio,vec2(uv.x,(uv.y+detail.y)*.5)).rgb;
      float t=detail.x, h=abs(cos(t));
      float fine=1.-smoothstep(.017,.046,fwidth(t));
      float grooves=smoothstep(.41,.44,h)*(1.-smoothstep(.87,.9,h));
      float cut=grooves*(.22-.21*cos(120.*t)*fine)+.65*(1.-smoothstep(.006,.011,abs(h-.92)));
      float gleam=(1.-smoothstep(.05,.23,abs(sin(t*60.))))*grooves*fine;
      vec3 col=(light*(1.-bounce.a)+bounce.rgb)*(1.-cut)*(1.-.87*detail.z);
      col+=gleam*.172+vec3(detail.z*.047,0.,0.);
      pixel=vec4(col,1.);
    }`;
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,src);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const {indices,data,centers,release}=geometry(config,208,112);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,studio);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  for(let i=0;i<3;i++){
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,release,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3,1,gl.FLOAT,false,0,0);
  const split=gl.getUniformLocation(program,'phase');
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.uniform3fv(gl.getUniformLocation(program,'rail[0]'),centers);
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);
  const turn=gl.getUniformLocation(program,'rotation'),scale=gl.getUniformLocation(program,'zoom');
  return (m,zoom,phase=0)=>{
    gl.uniform1f(split,phase);
    gl.viewport(0,0,gl.canvas.width,gl.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(turn,false,[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]]);
    gl.uniform1f(scale,zoom);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
  };
}

async function backup(canvas,studio){
  const ctx=canvas.getContext('2d',{alpha:true});
  const local=async()=>{
    const raster=(await import('./raster.js')).software(ctx,studio);
    return (m,z,p)=>raster(m,z,undefined,null,p);
  };
  if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap)return local();
  let worker;
  try {
    const light=await createImageBitmap(studio);
    worker=new Worker(new URL('./raster.js',import.meta.url),{type:'module'});
    await new Promise((ok,fail)=>{
      worker.onerror=fail;
      worker.onmessage=({data})=>{if(data.ready)ok()};
      worker.postMessage({light},[light]);
    });
    let busy=false,pending,slow,pixels;
    function frame(matrix,zoom,phase){
      if(slow){slow(matrix,zoom,phase);canvas.parentElement.classList.add('ready');return}
      if(busy){pending=[matrix,zoom,phase];return}
      busy=true;
      worker.postMessage({matrix,zoom,phase,size:canvas.width,pixels},pixels?[pixels.buffer]:[]);
      pixels=null;
    }
    worker.onmessage=({data})=>{
      pixels=data.pixels;
      if(data.size===canvas.width){
        ctx.putImageData(new ImageData(pixels,data.size,data.size),0,0);
        canvas.parentElement.classList.add('ready');
      }
      busy=false;
      if(pending){const p=pending;pending=null;frame(...p)}
    };
    worker.onerror=async()=>{worker.terminate();slow=await local();busy=false};
    frame.background=true;
    return frame;
  }catch{worker?.terminate();return local()}
}

async function start(){
  const hero=document.querySelector('.hero'),stage=document.querySelector('.sculpture'),canvas=document.querySelector('#links');
  const modal=document.querySelector('dialog'),studio=new Image();
  studio.src='art/studio.webp';
  await studio.decode();
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:!matchMedia("(pointer:coarse)").matches,powerPreference:'low-power'});
  let draw=gl?gpu(gl,studio):await backup(canvas,studio);
  const veil=document.createElement('canvas');
  veil.style.cssText='width:160%;height:160%;inset:-30% auto auto -30%;display:none';
  stage.appendChild(veil);
  const dust=veil.getContext('2d'),scatter=createDust();
  const docks=[...document.querySelectorAll('.dock')];
  let view=window.courtikView;
  const spin={pitch:view?.pitch||0,yaw:view?.yaw||0,roll:view?.roll||0};
  const introAt=performance.now(),enter=!scrollY&&!location.hash;
  let active=false,paused=hero.classList.contains('paused'),clock=0,stamp=0,frame=0,lastInput=0,dirty=true;
  let grab=null, pitch=0,yaw=0,vx=0,vy=0,px=0,py=0,tx=0,ty=0;
  let deltaScroll=0,prevY=scrollY;
  const {min,max,exp,abs,sin,PI}=Math, rad=PI/180,clamp=x=>max(-1,min(1,x));
  const invalidate=()=>{dirty=true;request()};
  function request(){
    if(!frame&&active&&!modal.open&&!document.hidden)frame=requestAnimationFrame(render);
  }
  function resize(){
    if(document.documentElement.classList.contains("flinging"))return;
    const w=canvas.clientWidth;
    const s=Math.floor(min(gl?(innerWidth<800?840:1240):610,w*min(1.65,Math.max(1,devicePixelRatio))));
    if(s&&canvas.width!==s){canvas.width=canvas.height=s;invalidate()}
  }
  function render(now){
    frame=0;
    if(!active||modal.open||document.hidden||document.documentElement.classList.contains('flinging'))return;
    const moving=view.split>0||(enter&&now-introAt<1100)||grab||abs(vx)+abs(vy)>.03||abs(spin.roll-view.roll)+abs(spin.yaw-view.yaw)+abs(spin.pitch-view.pitch)>.002;
    const interval=gl?(moving?10:29):moving?33:60;
    if(!dirty&&now-stamp<interval){request();return}
    const dt=min(.055,max(0,(now-stamp)*.001));stamp=now;
    if(!paused){
      clock+=dt;
      px+=(tx-px)*(1-exp(-4.2*dt));py+=(ty-py)*(1-exp(-4.2*dt));
      const follow=1-exp(-15*dt);
      for(const k of ['pitch','yaw','roll'])spin[k]+=(view[k]-spin[k])*follow;
      deltaScroll*=exp(-5*dt);
      if(!grab){
        pitch+=vx*dt;yaw+=vy*dt;
        vx*=exp(-4.8*dt);vy*=exp(-4.8*dt);
        if(now-lastInput>3000){
          const ease=exp(-dt*1.72);
          pitch=(pitch-2*PI*Math.round(pitch/(2*PI)))*ease;
          yaw=(yaw-2*PI*Math.round(yaw/(2*PI)))*ease;
        }
      }
    }
    const a=clock*.48,b=clock*.34;
    const take=enter?max(0,1-(now-introAt)/1020)**3:0;
    const m=matrix(10*rad+.097*sin(a)+py*.06+pitch+spin.pitch-.49*take,
      21*rad+.13*sin(b)+px*.10+yaw+spin.yaw+.67*take,
      41*rad+.057*sin(a*.77)+.035*px+spin.roll+deltaScroll*.09-.57*take);
    const zoom=.263-min(.038,(abs(pitch)+abs(yaw))*.045+
      min(.021,(abs(spin.pitch)+abs(spin.yaw)+abs(spin.roll))*.025));
    const f=view.split||0;
    if(f<.57)draw(m,zoom,f);
    canvas.style.visibility=f>=.57?'hidden':'';
    if(f>0&&f<1&&dust){
      const size=Math.round(min(innerWidth<800?880:1240,max(480,canvas.width*1.28)));
      if(veil.width!==size)veil.width=veil.height=size;
      veil.style.display='block';
      scatter(dust,m,zoom,f);
    }else veil.style.display='none';
    if(!draw.background)stage.classList.add('ready');
    dirty=false;
    if(!paused)request();
  }
  function reset(){
    yaw=pitch=vx=vy=tx=ty=px=py=clock=0;
    invalidate();
  }
  function release(e){
    if(!grab||e.pointerId!==undefined&&grab.id!==e.pointerId)return;
    if(e.timeStamp-grab.t>90||e.type==='pointercancel')vx=vy=0;
    grab.dock.classList.remove('dragging');grab=null;lastInput=performance.now();invalidate();
  }
  for(const handle of docks){
  handle.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    handle.setPointerCapture(e.pointerId);
    grab={dock:handle,x:e.clientX,y:e.clientY,id:e.pointerId,t:e.timeStamp};
    vx=vy=0;handle.classList.add('dragging');
  });
  handle.addEventListener('pointermove',e=>{
    if(!grab||e.pointerId!==grab.id)return;
    const amount=5.1/handle.clientWidth,dy=(e.clientY-grab.y)*amount,dx=(e.clientX-grab.x)*amount;
    const dt=max(.01,(e.timeStamp-grab.t)/1000);
    pitch+=dy;yaw+=dx;vx=.38*vx+.62*clamp(dy/(dt*4))*4;vy=.38*vy+.62*clamp(dx/(dt*4))*4;
    Object.assign(grab,{x:e.clientX,y:e.clientY,t:e.timeStamp});invalidate();
  });

  handle.addEventListener('keydown',e=>{
    const d={ArrowLeft:[0,-.2],ArrowRight:[0,.2],ArrowUp:[-.2,0],ArrowDown:[.2,0]}[e.key];
    if(e.key==='Home')reset();
    else if(d){pitch+=d[0];yaw+=d[1];lastInput=performance.now();invalidate()}else return;
    e.preventDefault();
  });
  handle.addEventListener('dblclick',reset);
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture','blur'])window.addEventListener(name,release);
  document.addEventListener('pointermove',e=>{
    if(!active||grab||paused||e.pointerType!=='mouse')return;
    tx=e.clientX/innerWidth*2-1;ty=e.clientY/innerHeight*2-1;
  },{passive:true});
  hero.addEventListener('pointerleave',()=>{tx=ty=0});
  window.addEventListener('scroll',()=>{
    if(!paused&&active){deltaScroll=clamp(deltaScroll+(scrollY-prevY)*.003);request()}
    prevY=scrollY;
  },{passive:true});
  let retire=0;
  function camera(){
    view=window.courtikView;
    if(!view||document.documentElement.classList.contains('flinging'))return;
    const wake=!active&&view.active;
    active=view.active;
    if(!active&&!retire&&canvas.width>1)retire=setTimeout(()=>{
      retire=0;if(!active){canvas.width=canvas.height=1;veil.width=veil.height=1;veil.style.display='none'}
    },700);
    if(wake){
      clearTimeout(retire);retire=0;resize();
      stamp=performance.now();
      spin.pitch=view.pitch;spin.roll=view.roll;spin.yaw=view.yaw;
      invalidate();
    }else if(active)request();
  }
  document.addEventListener('courtik-settled',()=>{camera();if(active){resize();invalidate()}});
  document.addEventListener('courtik-camera',camera);
  camera();
  new ResizeObserver(resize).observe(stage);resize();
  new MutationObserver(()=>{paused=hero.classList.contains('paused');vx=vy=0;invalidate()}).observe(hero,{attributeFilter:['class']});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stage.classList.remove('ready');active=false});
  canvas.addEventListener('webglcontextrestored',()=>{draw=gpu(gl,studio);active=true;invalidate()});
  document.addEventListener('visibilitychange',invalidate);modal.addEventListener('close',invalidate);
}
start().catch(e=>console.warn('3D:',e.message));
