// Courtik. Tubular links laid out by arc length along a moving spatial spline.
(async () => {
  'use strict';
  const canvas=document.createElement('canvas');
  const track = document.querySelector('#chain'), hero = document.querySelector('.hero');
  const stage = hero.querySelector('.stage'), dialog = document.querySelector('#modal');
  const {PI, sin, cos, abs, sqrt, min, max, hypot} = Math;
  const mix = (a,b,t) => a+(b-a)*t;
  function smooth(a,b,n) {
    const t=max(0,min(1,(n-a)/(b-a)));
    return t*t*(3-2*t);
  }

  // The page and the orbit view use the same local glTF binary and mesh data.
  const data=await fetch('art/chain.glb').then(response=>{
    if(!response.ok)throw Error('Не удалось загрузить модель');
    return response.arrayBuffer();
  });
  const file=new DataView(data);
  const bytes=file.getUint32(12,true);
  const model=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,bytes)));
  const primitive=model.meshes[0].primitives[0];
  function attribute(index,Type,components){
    const a=model.accessors[index],view=model.bufferViews[a.bufferView];
    return new Type(data,28+bytes+view.byteOffset+(a.byteOffset||0),a.count*components);
  }
  const pos=attribute(primitive.attributes.POSITION,Float32Array,3);
  const normals=attribute(primitive.attributes.NORMAL,Float32Array,3);
  const indices=attribute(primitive.indices,Uint16Array,1);
  const pitch=model.nodes[1].translation[0]-model.nodes[0].translation[0];
  const points=pos.length/3, LIMIT=112, stride=7;
  const vertices=new Float32Array(LIMIT*points*stride);
  const elements=new Uint32Array(LIMIT*indices.length);
  for(let j=0;j<LIMIT;j++)for(let i=0;i<indices.length;i++)elements[j*indices.length+i]=j*points+indices[i];

  // Studio reflections indexed by surface normal. Black chrome and red enamel.
  const dim=256, colors=new Uint8Array(dim*dim*8);
  function paintMetal(){
    const byte=n=>min(255,max(0,Math.round(n)));
    for(let i=0;i<dim*dim;i++){
      const x=(i%dim-127.5)/127.5, y=((i>>8)-127.5)/127.5;
      const z=sqrt(max(0,1-x*x-y*y)), X=2*x*z, Y=2*y*z, Z=2*z*z-1;
      const strip=(d,w,blur)=>1-smooth(w,w+blur,abs(d));
      const key=strip(Y+.52-.26*X,.07,.155)*smooth(-.48,.06,Z);
      const softbox=strip(X+.7+.25*Y,.092,.13)*smooth(-.65,.3,Z);
      const floor=strip(Y-.67-.2*X,.02,.1)*smooth(-.3,.16,Z);
      const edge=strip(X-.35*Y+.22,.09,.13)*smooth(-.33,.15,-Z);
      const line=strip(Y+.2-.23*X,.012,.042)*smooth(0,.35,Z);
      const glint=(key*.95+softbox*.97+floor*.64+line*.46+edge*.68);
      const ambient=(.25+.75*max(0,-y))*(.46+.54*z);
      const redPanel=(strip(X-.59+.25*Y,.05,.22)+.73*strip(Y-.37,.02,.14)*smooth(.2,.8,-Z));
      const rim=(1-z)**3;
      const light=glint*194+rim*108+9+ambient*46;
      const reflect=redPanel*124;
      const steel=[light*.93+reflect,light*.98+reflect*.07,light*1.04+reflect*.05];
      const hot=38+215*(.48*z+.58*max(0,-y)+.26*X)+glint*120+rim*248+reflect;
      const shine=glint**2*71+rim*28;
      const ruby=[hot+20,shine+6,shine*.92+5];
      for(let c=0;c<3;c++){
        colors[4*i+c]=byte(steel[c]);
        colors[4*(dim*dim+i)+c]=byte(ruby[c]);
      }
      colors[4*i+3]=colors[4*(dim*dim+i)+3]=255;
    }
  }
  paintMetal();
  function gpu(gl) {
    const program=gl.createProgram();
    function attach(type,source) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    attach(gl.VERTEX_SHADER,`#version 300 es
      layout(location=0) in vec3 position;
      layout(location=1) in vec3 material;
      layout(location=2) in float opacity;
      out float alpha;
      uniform vec2 size;
      out vec3 lookup;
      void main(){
        gl_Position=vec4((position.xy/size*2.-1.)*vec2(1.,-1.),-position.z*.0002,1.);
        lookup=material;alpha=opacity;
      }`);
    attach(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      in vec3 lookup;
      in float alpha;
      uniform sampler2D studio;
      out vec4 fragment;
      void main(){
        vec2 uv=clamp(lookup.xy*.5+.5,.002,.998);
        fragment=texture(studio,vec2(uv.x,(uv.y+lookup.z)*.5))*alpha;
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const size=gl.getUniformLocation(program,'size');
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,dim,dim*2,0,gl.RGBA,gl.UNSIGNED_BYTE,colors);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW);
    for(let j=0;j<2;j++){
      gl.enableVertexAttribArray(j);
      gl.vertexAttribPointer(j,3,gl.FLOAT,false,stride*4,j*12);
    }
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2,1,gl.FLOAT,false,stride*4,24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,elements,gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    return (count,output,vw=W,vh=H)=>{
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices,0,count*points*stride);
      gl.uniform2f(size,vw,vh);
      gl.drawElements(gl.TRIANGLES,count*indices.length,gl.UNSIGNED_INT,0);
    };
  }

  // A depth-tested triangle renderer keeps the same model on devices without WebGL.
  function software(ctx){
    const palette=new Uint32Array(colors.buffer);
    let frame,pixels,depth;
    return (count,output,vw=W,vh=H)=>{
      const w=canvas.width,h=canvas.height,sx=w/vw,sy=h/vh,a=vertices;
      if(!frame||w!==frame.width||h!==frame.height){
        frame=ctx.createImageData(w,h);
        depth=new Float32Array(w*h);
        pixels=new Uint32Array(frame.data.buffer);
      }
      pixels.fill(0);depth.fill(-1e5);
      for(let f=0;f<count*indices.length;f+=3){
        const i=elements[f]*stride,j=elements[f+1]*stride,k=elements[f+2]*stride;
        const x=a[i]*sx,y=a[i+1]*sy,dx=a[j]*sx-x,dy=a[j+1]*sy-y,ex=a[k]*sx-x,ey=a[k+1]*sy-y;
        const area=dx*ey-dy*ex;
        if(area<=.00001)continue;
        const left=max(0,Math.ceil(x+min(0,dx,ex))),right=min(w-1,Math.floor(x+max(0,dx,ex)));
        const top=max(0,Math.ceil(y+min(0,dy,ey))),bottom=min(h-1,Math.floor(y+max(0,dy,ey)));
        const du=ey/area,dv=-dy/area,mat=a[i+5]*65536;
        for(let l=top;l<=bottom;l++){
          let u=du*(left-x)-ex*(l-y)/area,v=dv*(left-x)+dx*(l-y)/area;
          for(let m=left;m<=right;m++,u+=du,v+=dv){
            const r=1-u-v;
            if(u<-.00001||v<-.00001||r<-.00001)continue;
            const idx=l*w+m,z=a[i+2]*r+a[j+2]*u+a[k+2]*v;
            if(z<depth[idx])continue;
            depth[idx]=z;
            const mx=(128+127*(r*a[i+3]+u*a[j+3]+v*a[k+3]))|0;
            const my=(128+127*(r*a[i+4]+u*a[j+4]+v*a[k+4]))|0;
            pixels[idx]=palette[mat+my*256+mx];
            frame.data[4*idx+3]=255*a[i+6];
          }
        }
      }
      output.putImageData(frame,0,0);
    };
  }
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  let draw=gl?gpu(gl):software(canvas.getContext('2d'));
  let W=0,H=0,clock=0,previous=0,scheduled=0,dirty=true;
  const pointer=[0,0],target=[0,0],tiles=[],links=[];
  const paused=()=>hero.classList.contains('paused');
  const sections=[...document.querySelectorAll('.work,#plan,#contact,footer')];
  let narrow=false,scene,fullHeight;
  let phase=0,focusHeight=0;
  const hubs=[...document.querySelectorAll('.coupler')];
  let feed=0,effort=0,source=0,runStart=0,runEnd=0;
  const driveOff=matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('wheel-drive',({detail})=>{
    if(!Number.isFinite(detail.links))return;
    feed=detail.links;
    effort=paused()||driveOff.matches ? 0 : detail.load;
    source=detail.source;
    if(!effort&&paused())return;
    activeUntil=performance.now()+800;
    request();
  });
  const bounds=el=>{
    const b=el.getBoundingClientRect();
    return {x:b.left, y:b.top+scrollY, w:b.width,h:b.height};
  };

  // Each anchor is relative to the actual section, including expanded accordions.
  function anchors(){
    const keys=[];
    const base=narrow?min(67,scene.w*.143):min(136,scene.w*.075,scene.h*.16);
    const large=narrow?min(88,W*.18):min(153,W*.098);
    const key=(x,y,size)=>keys.push([x,y,size]);
    const lead=(x,y,r)=>key(scene.x+x*scene.w,scene.y+y*scene.h,base*r);
    const project=bounds(sections[0]);
    const [plan,contact,footer]=sections.slice(-3).map(bounds);
    const at=(box,x,y,r=1)=>key(x*W,box.y+y*box.h,large*r);
    const [upper,lower]=hubs.map(bounds);
    const hub=(box,r)=>key(box.x+box.w/2,box.y+box.h/2,large*r);
    runStart=upper.y+upper.h*.5;
    runEnd=lower.y+lower.h*.5;

    if(narrow){
      key(W*.74,-130,base*.86);
      key(W*.77,64,base*.82);
      key(W*.938,scene.y*.47,base*.76);
      lead(.948,.04,.74);lead(.94,.31,.8);lead(.873,.52,.9);
      lead(.715,.703,1);lead(.46,.79,1.08);lead(.225,.766,1.13);
      lead(.098,.793,1.12);lead(.054,.946,1.02);
      const tech=bounds(document.querySelector('.tech'));
      at(tech,.16,.51,.75);
      at(tech,.61,1.06,.86);
      at(project,.874,-.105,.99);
      const artwork=bounds(sections[0].querySelector('.visual'));
      at(artwork,.948,.04,.90);at(artwork,.954,.56,.88);
      hub(upper,.86);
      at(project,.93,.675,.96);at(project,.82,.955,1);
      at(plan,.52,.008,1);at(plan,.192,.094,.94);
      hub(lower,.86);
      at(plan,.294,.437,.93);at(plan,.864,.61,1.05);
      at(plan,.301,.837);at(plan,.132,.985);
      at(contact,.39,.255);at(contact,.85,.514);at(contact,.91,.808);
      at(footer,.689,.45,.95);at(footer,.553,2.4,.85);
    }else{
      key(scene.x+scene.w*.812,-150,base*.68);
      lead(.642,-.014,.66);lead(.531,.19,.72);lead(.502,.39,.8);
      lead(.515,.58,.92);lead(.582,.742,1);
      lead(.707,.814,1.1);lead(.853,.792,1.14);
      lead(.928,.823,1.16);lead(.957,1.012,1.12);
      const tech=bounds(document.querySelector('.tech'));
      at(tech,.918,.972,.86);
      at(project,.789,-.15,.88);
      at(project,.843,.113,.98);at(project,.946,.418,1.02);
      hub(upper,.91);
      at(project,.77,.94,1.01);
      at(plan,.54,.035,.97);at(plan,.26,.18,.98);
      hub(lower,.91);
      at(plan,.09,.636,1.02);at(plan,.199,.809,1.06);
      at(contact,.613,.075,1);at(contact,.887,.41,.95);at(contact,.83,.823,1.01);
      at(footer,.683,.465,.96);at(footer,.535,2.72,.92);
    }
    // Keep two spare links outside the last visible tile as the phase wraps.
    const tail=keys[keys.length-1];
    key(tail[0]-large,tail[1]+2*large,tail[2]);
    return keys;
  }

  // Construct one length-parametrised spine. Use the same link index on either
  // side of a tile boundary, so depth, orientation and enamel colour match.
  function buildSpine(){
    const keys=anchors(), path=[];
    const copyZones=[...document.querySelectorAll('.story,.summary,#steps,#contact .wrap')].map(bounds);
    let distance=0;
    const length=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
    for(let i=0;i<keys.length-1;i++){
      const a=keys[max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[min(keys.length-1,i+2)];
      const span=length(b,c),before=span/(span+length(a,b)),after=span/(span+length(c,d));
      const steps=max(16,Math.ceil(span/4));
      for(let j=0;j<steps;j++){
        const t=j/steps,v=1-t;
        const coord=k=>mix(b[k],c[k],t*t*(3-2*t))+
          t*v*(v*before*(c[k]-a[k])-t*after*(d[k]-b[k]));
        const current=[coord(0),coord(1),coord(2)];
        const prev=path[path.length-1];
        if(prev)distance+=length(current,prev)/(pitch*(current[2]+prev[2])*.5);
        current.push(distance);
        path.push(current);
      }
    }
    links.length=0;
    let cursor=1;
    for(let n=0;n<distance;n++){
      while(cursor<path.length-1&&path[cursor][3]<n)cursor++;
      const a=path[cursor-1],b=path[cursor],v=(n-a[3])/(b[3]-a[3]||1);
      const u=path[max(0,cursor-3)],w=path[min(path.length-1,cursor+2)];
      const tangent=Math.atan2(w[1]-u[1],w[0]-u[0]);
      const y=mix(a[1],b[1],v);
      const x=mix(a[0],b[0],v), size=mix(a[2],b[2],v);
      const underCopy=Number(copyZones.some(box=>y>box.y-10&&y<box.y+box.h+8&&
        x>box.x-size*.28&&x<box.x+box.w+size*.28));
      links.push({x,y,size,underCopy,tx:cos(tangent),ty:sin(tangent),n});
    }
    for(const node of links){
      const a=links[node.n-1]||node,c=links[node.n+1]||node;
      node.turn=.5*(a.tx*c.ty-a.ty*c.tx);
    }
    // Map scroll to arc length. Smooth over nearby bends, so even a horizontal
    // section of chain has a finite scroll interval in which to cross the page.
    const radius=narrow?10:7;
    for(const node of links){
      let sum=0,weight=0;
      for(let j=-radius;j<=radius;j++){
        const other=links[node.n+j];
        if(!other)continue;
        const w=radius+1-abs(j);
        sum+=w*other.y;weight+=w;
      }
      const prev=links[node.n-1];
      node.at=prev?max(sum/weight,prev.at+pitch*node.size*.29):sum/weight;
    }
  }

  // The enamel link with id 0 follows the reader. A fixed viewport reference
  // avoids a jump when a mobile browser hides its controls during a swipe.
  function follow(scroll){
    const y=scroll+focusHeight*.52;
    let a=0,b=links.length-1;
    while(b-a>1){
      const mid=(a+b)>>1;
      if(links[mid].at<=y)a=mid;else b=mid;
    }
    const gap=links[b].at-links[a].at;
    const t=max(0,min(1,(y-links[a].at)/gap)),v=1-t;
    const m0=a?2*gap/(links[b].at-links[a-1].at):1;
    const m1=b+1<links.length?2*gap/(links[b+1].at-links[a].at):1;
    return a+t*t*(3-2*t)+t*v*(v*m0-t*m1);
  }

  // Bounded backing stores let the chain span tall pages without a giant WebGL buffer.
  function measure(){
    if(dialog.open)return;
    if(W!==track.clientWidth||abs(innerHeight-focusHeight)>150)focusHeight=innerHeight;
    W=track.clientWidth;fullHeight=track.clientHeight;
    if(!W||!fullHeight)return;
    narrow=matchMedia('(max-width:750px)').matches;
    scene=bounds(stage);
    H=narrow?544:704;
    const scale=min(gl?2:1.55,max(gl?1:1.35,devicePixelRatio||1),sqrt(13000000/(W*fullHeight)));
    const width=Math.round(W*scale),height=Math.round(H*scale);
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height;
    }
    release();
    buildSpine();
    resetInput();
    bodies.length=pool.length=links.length-1;
    setGuide(follow(lastScroll)+feed,true);
    const length=Math.ceil(fullHeight/H);
    while(tiles.length>length)tiles.pop().ctx.canvas.remove();
    for(let i=0;i<length;i++){
      if(!tiles[i]){
        const el=document.createElement('canvas');
        track.appendChild(el);
        tiles[i]={ctx:el.getContext('2d')};
      }
      const tile=tiles[i],el=tile.ctx.canvas;
      tile.top=H*i;
      if(el.width!==width||el.height!==height){el.width=width;el.height=height}
      el.style.height=H+'px';


    }
    dirty=true;request();
  }

  // Linked particles with distance constraints. The loose springs return each
  // link to its section, while the joints transfer momentum down the chain.
  let drag=null,hover=null;
  function constrain(a,b,rest,limit){
    const p=a.p,q=b.p,dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2];
    const squared=dx*dx+dy*dy+dz*dz;
    if(limit&&squared>=rest*rest)return;
    const length=sqrt(squared)||1;
    const correction=(length-rest)/length;
    const share=drag?.link===a ? .16 : drag?.link===b ? .84 : .5;
    const m=correction*share,k=correction-m;
    p[0]+=dx*m;p[1]+=dy*m;p[2]+=dz*m;
    q[0]-=dx*k;q[1]-=dy*k;q[2]-=dz*k;
  }
  // The spline is only a guide. Each solid link keeps its own velocity,
  // torsion and position in the moving frame as it travels around the page.
  const bodies=[],pool=[];
  const h=1/120;
  let speed=0,accumulator=0,lastScroll=0,travel=0,activeUntil=0;
  let rippleTime=-2,rippleId=0;
  let pointerX=0,pointerY=0,nearMouse=false,contact=0;
  const scrollPosition=()=>max(0,min(scrollY,fullHeight-innerHeight));

  function setGuide(distance,reset=false){
    // Friction dissipates lateral energy as more links pass through a bend.
    const advance=abs(distance-phase),carry=Math.exp(-.145*advance);
    phase=distance;
    const count=links.length-1,whole=Math.floor(phase),u=phase-whole,v=1-u;
    const w0=-.5*u*v*v,w3=-.5*v*u*u;
    const w1=v*v*(1+2*u)-w3,w2=u*u*(1+2*v)-w0;
    for(let n=0;n<count;n++){
      const b=links[n],c=links[n+1],a=links[n-1]||b,d=links[n+2]||c;
      const x=w0*a.x+w1*b.x+w2*c.x+w3*d.x;
      const y=w0*a.y+w1*b.y+w2*c.y+w3*d.y;
      const id=n-whole,slot=((id%count)+count)%count;
      const body=pool[slot]??={p:[0,0,0],v:[0,0,0],last:[0,0,0]};
      bodies[n]=body;
      const size=mix(b.size,c.size,u);
      if(reset||body.id!==id){
        body.id=id;
        body.p[0]=x;body.p[1]=y;body.p[2]=0;
        body.v.fill(0);
        body.roll=body.spin=body.grip=body.flash=0;
        body.weight=id%5===0 ? 1.12 : 1;
      }else{
        // Carry displacement and momentum through node crossings.
        const offset=hypot(body.p[0]-body.x,body.p[1]-body.y)/body.size;
        const retain=carry*(size/body.size)*Math.exp(-advance*.55*smooth(.26,.64,offset));
        body.p[0]=x+retain*(body.p[0]-body.x);
        body.p[1]=y+retain*(body.p[1]-body.y);
        body.p[2]*=retain;
        for(let i=0;i<3;i++)body.v[i]*=retain;
      }
      body.x=x;body.y=y;body.size=size;
      body.tx=mix(b.tx,c.tx,u);body.ty=mix(b.ty,c.ty,u);
      body.turn=mix(b.turn,c.turn,u);
      body.cover=mix(b.underCopy,c.underCopy,u);
      const prev=bodies[n-1];
      if(prev){
        const spacing=pitch*.5*(size+prev.size);
        body.rest=max(.956*spacing,min(spacing,hypot(x-prev.x,y-prev.y)));
      }
    }
  }

  function resetInput(){
    speed=travel=accumulator=activeUntil=contact=0;
    lastScroll=scrollPosition();
    rippleTime=-2;
  }

  // A short transverse impulse travels through the joints. Use the actual
  // link normal so a flick follows the bend, even after a direction change.
  function pluck(link,amount){
    const kick=link.size*amount;
    link.v[0]-=link.ty*kick;
    link.v[1]+=link.tx*kick;
    link.v[2]+=abs(kick)*.92;
    link.spin+=amount*1.35;
    link.flash=1;
    rippleTime=clock;rippleId=link.id;
    activeUntil=performance.now()+1550;
    request();
  }

  function simulate(dt,scroll){
    accumulator+=dt;
    travel+=scroll-lastScroll;
    lastScroll=scroll;
    const steps=Math.floor(accumulator/h);
    if(!steps)return;
    accumulator-=steps*h;
    const from=scroll-travel;
    // Snap for navigation jumps, not for individual wheel ticks or swipes.
    if(abs(travel)>max(450,innerHeight*.72)){
      setGuide(follow(scroll)+feed,true);
      speed=travel=0;rippleTime=-2;
    }
    const start=travel ? from : scroll;
    travel=0;
    for(let sub=1;sub<=steps;sub++){
      const page=mix(start,scroll,sub/steps),goal=follow(page)+feed;
      // A damped drive in link units filters wheel steps, but never lets a
      // fast swipe leave the red leading link more than a short span behind.
      const error=goal-phase,limit=narrow?2.25:1.55;
      const acceleration=1024*error-42*speed;
      speed+=h*acceleration;
      // The path is finite, but its pool of numbered links can run both ways
      // for arbitrarily many complete turns without wrapping the velocity.
      const next=goal+max(-limit,min(limit,phase+speed*h-goal));
      if(abs(error)<.0001&&abs(speed)<.002){
        if(phase!==goal)setGuide(goal);
        speed=0;
      }else setGuide(next);
      clock+=h;
      contact+=((nearMouse&&!drag?1:0)-contact)*.11;
      const pull=Math.tanh(acceleration/(narrow?540:340));
      const run=Math.tanh(speed/(narrow?29:19));
      if(abs(pull)>.68&&abs(run)>.2&&clock-rippleTime>1.3){
        rippleTime=clock;rippleId=0;
      }
      const radial=speed*speed;
      const leader=-5*Math.round(feed/5);
      for(let n=0;n<bodies.length;n++){
        const link=bodies[n],{p,v,last,size,id,x,y,tx,ty,turn,weight}=link;
        const left=bodies[n-1]||link,right=bodies[n+1]||link;
        const held=drag?.link===link;
        const grip=drag?Math.exp(-((id-drag.link.id)**2)/11):0;
        const distance=abs(id-leader);
        const load=1-smooth(5,24,distance);
        const kick=pull*Math.exp(-.14*distance*distance);
        const bend=-.48*Math.tanh(radial*turn/68)*load;
        // A little slack hangs below each bend. The free spans sway slowly
        // at rest. The outside of a turn carries the load as speed rises.
        const angle=clock*1.23-id*.27;
        const sway=.135*sin(angle)+.048*sin(clock*1.84+id*.43)+.079*pointer[0]+.04*pointer[1];
        const clearance=.54+.46*smooth(.018,.15,min(x/W,1-x/W));
        const cross=(sway+bend+.30*kick)*clearance;
        const sag=.092+.041*sin(clock*.93+id*.31);
        const lag=-.13*load*pull;
        const dx=(p[0]-pointerX)/size,dy=(p[1]-page-pointerY)/size;
        const touch=contact*(1-smooth(.05,3.8,dx*dx+dy*dy));
        const push=.28*touch*Math.tanh((dy*tx-dx*ty)*2.6);
        const aimX=x+size*(lag*tx-(cross+push)*ty);
        const aimY=y+size*(lag*ty+(cross+push)*tx+sag);
        const aimZ=size*(.18*cos(angle*.83)+.094*sin(clock*1.67+id*.42)
          +.28*run*load*sin(.39*id)+.45*kick+.37*touch);
        const stiffness=held?860:73/weight;
        const damping=Math.exp(-(held?34:5.8)*h);
        for(let i=0;i<3;i++){
          last[i]=p[i];
          const target=held?drag.goal[i]:i===0?aimX:i===1?aimY:aimZ;
          // Transverse tension and damping transmit a local movement to
          // adjacent free links. Distance constraints below keep them joined.
          const offset=p[i]-(i===0?x:i===1?y:0);
          const delta=left.p[i]+right.p[i]-2*offset-
            (i===0?left.x+right.x:i===1?left.y+right.y:0);
          const tension=held?0:145*delta+4*(left.v[i]+right.v[i]-2*v[i]);
          v[i]=(v[i]+(stiffness*(target-p[i])+tension)*h)*damping;
        }
        // Torsion moves out from the leading link rather than rotating all
        // the links together. Enamel links carry a little more inertia.
        const coupling=left.roll+right.roll-2*link.roll;
        const lean=run*load*(.23*ty+.17*tx-.29*Math.tanh(3*turn));
        const rotate=lean+.135*pointer[0]+.19*sin(angle)+.255*touch+
          .085*v[2]/size+grip*(drag?.roll||0);
        link.spin+=h*((78*(rotate-link.roll)+510*coupling+160*kick)/weight-5.8*link.spin);
        link.grip+=(max(grip,touch*.46)-link.grip)*.12;
        link.flash=max(link.flash*.96,abs(kick)*.95,min(.9,abs(link.spin)*.14));
      }
      for(const link of bodies){
        for(let i=0;i<3;i++)link.p[i]+=link.v[i]*h;
        link.roll+=h*link.spin;
      }
      const passes=drag?14:(abs(run)>.55?11:7);
      for(let pass=0;pass<passes;pass++){
        for(let j=1;j<bodies.length;j++){
          const i=pass%2?bodies.length-j:j;
          const a=bodies[i-1],b=bodies[i];
          if(i>1 && pass%2===0)constrain(bodies[i-2],b,(a.rest+b.rest)*.865,true);
          constrain(a,b,b.rest,false);
          if(narrow){
            const pad=b.size*.318;
            b.p[0]+=.42*(max(pad,min(W-pad,b.p[0]))-b.p[0]);
          }
        }
      }
      for(const {p,v,last,size} of bodies){
        // A guide correction must not be re-injected as an impact at the
        // next step, especially after a fast scroll through a tight corner.
        const transfer=drag ? 1 : .94-.64*abs(run);
        const maxSpeed=size*8;
        for(let i=0;i<3;i++)
          v[i]=max(-maxSpeed,min(maxSpeed,mix(v[i],(p[i]-last[i])/h,transfer)));
      }
    }
  }

  // Transform a solid mesh with roll, elevation and heading, followed by
  // perspective division. Depth testing resolves the interlocking surfaces.
  function place(id,x,y,z,size,heading,elevation,roll,metal,opacity,eyeX=x,eyeY=y,focal=1200,light=0,tilt=0){
    const c=cos(roll),s=sin(roll),a=cos(heading),b=sin(heading);
    const f=cos(elevation),g=sin(elevation);
    const xx=a*f,xy=b*f,xz=g;
    const yx=-a*g*s-b*c,yy=-b*g*s+a*c,yz=f*s;
    const zx=-a*g*c+b*s,zy=-b*g*c-a*s,zz=f*c;
    const ca=cos(light),sa=sin(light),ct=cos(tilt),st=sin(tilt);
    const lx=ct*(ca*xx-sa*xy)+st*xz,ly=ct*(ca*yx-sa*yy)+st*yz,lz=ct*(ca*zx-sa*zy)+st*zz;
    const rx=sa*xx+ca*xy,ry=sa*yx+ca*yy,rz=sa*zx+ca*zy;
    let j=id*points*stride;
    for(let k=0;k<pos.length;k+=3){
      const u=pos[k],v=pos[k+1],w=pos[k+2];
      const nx=normals[k],ny=normals[k+1],nz=normals[k+2];
      const X=x+size*(xx*u+yx*v+zx*w),Y=y+size*(xy*u+yy*v+zy*w),Z=z+size*(xz*u+yz*v+zz*w);
      const perspective=focal/(focal-Z);
      vertices[j++]=eyeX+(X-eyeX)*perspective;
      vertices[j++]=eyeY+(Y-eyeY)*perspective;
      vertices[j++]=Z;
      vertices[j++]=lx*nx+ly*ny+lz*nz;
      vertices[j++]=rx*nx+ry*ny+rz*nz;
      vertices[j++]=metal;
      vertices[j++]=opacity;
    }
  }
  function layout(tile,scroll,t){
    let count=0;
    const recess=.58*smooth(0,scene.h*.57,scroll);
    for(let n=0;n<bodies.length;n++){
      const node=bodies[n],{p,size,id,roll,grip,cover,flash}=node;
      const y=p[1];
      if(y+size<tile.top||y-size>tile.top+H)continue;
      if(count===LIMIT)break;
      const prev=bodies[max(0,n-1)].p,next=bodies[min(bodies.length-1,n+1)].p;
      const dx=next[0]-prev[0],dy=next[1]-prev[1];
      const heading=Math.atan2(dy,dx),elevation=Math.atan2(next[2]-prev[2],hypot(dx,dy));
      const heroWeight=smooth(scene.y-.05*scene.h,scene.y+.24*scene.h,y)*
        (1-smooth(scene.y+.78*scene.h,scene.y+scene.h*1.04,y));
      const twist=.74+(id&1)*PI*.5+.14*sin(.48*id-t*.68)+.58*Math.tanh(roll/.58);
      const local=id+5*Math.round(feed/5);
      const focus=abs(local)<2 ? (local===0 ? .38 : .105) : 0;
      // The load is visible on the working span, subdued behind live text.
      const reach=(y-runStart)/max(1,runEnd-runStart);
      const fraction=source===0 ? reach : 1-reach;
      const tension=effort*smooth(-.23,.02,reach)*(1-smooth(.97,1.23,reach))*
        (1-.32*max(0,min(1,fraction)));
      // A turning link catches the key light. The reflection travels out
      // from the point of contact at the speed of the torsional wave.
      const age=t-rippleTime;
      const glint=(1-smooth(.22,.96,age))*(1-smooth(.12,2.1,abs(abs(id-rippleId)-age*21)));
      const shine=min(1,flash+.21*abs(sin(t*1.04-id*.24))+.85*glint);
      const base=mix(min(.98,.44+focus+.22*shine),(narrow ? .24 : .30)+focus*.25,cover);
      const opacity=min(.99,mix(base,max(base,.98-recess),heroWeight)+tension*mix(.44,.115,cover));
      // The softbox reflection changes with depth and the swing of the metal.
      const light=.155*sin(t*1.12-.38*id)+.26*roll+.32*p[2]/size+.36*tension;
      const tilt=.095*sin(.82*t+.27*id)+.24*glint+.12*Math.tanh(node.spin*.26);
      place(count++,p[0],y-tile.top,p[2],size,heading,elevation,twist,id%5===0?1:0,
        mix(opacity,1,max(grip,hover===node ? .65 : 0)),p[0],y-tile.top,1250,light,tilt);
    }
    return count;
  }

  function hit(event){
    if(paused()||dialog.open||event.target.closest('a,button:not(.work),input,summary,header,.btn,.art'))return null;
    let d=Infinity,chosen=null;
    for(const node of bodies){
      const {p,size}=node;
      const dx=event.pageX-p[0],dy=event.pageY-p[1];
      const distance=hypot(dx,dy);
      if(distance<d&&distance<max(23,size*.46)){d=distance;chosen=node}
    }
    return chosen;
  }
  function release(e){
    if(e&&e.pointerId!==undefined&&e.pointerId!==drag?.id)return;
    if(drag&&e?.type==='pointerup'&&!paused()&&!dialog.open){
      const {link,roll,moved}=drag;
      pluck(link,moved?max(-2.2,min(2.2,roll*2)):4.4);
    }
    if(drag?.moved&&drag.work){
      const block=event=>{event.preventDefault();event.stopPropagation()};
      drag.work.addEventListener('click',block,{capture:true,once:true});
      const work=drag.work;
      setTimeout(()=>work.removeEventListener('click',block,true),300);
    }
    drag=null;hover=null;
    document.body.classList.remove('chain-drag','chain-hover');
  }
  document.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||drag)return;
    const link=hit(e);
    if(!link)return;
    const origin=link.p.slice();
    drag={link,id:e.pointerId,x:e.pageX,y:e.pageY,origin,goal:origin.slice(),roll:0,work:e.target.closest('.work')};
    e.target.setPointerCapture(e.pointerId);
    document.body.classList.add('chain-drag');
    request();
  });
  document.addEventListener('pointermove',e=>{
    if(!drag){
      const before=hover;
      hover=e.pointerType==='mouse'?hit(e):null;
      if(hover && !before && nearMouse && !paused()){
        const cross=e.movementY*hover.tx-e.movementX*hover.ty;
        pluck(hover,max(-2.7,min(2.7,cross*.18)));
      }
      document.body.classList.toggle('chain-hover',!!hover);
      return;
    }
    if(drag.id!==e.pointerId)return;
    const dx=e.pageX-drag.x,dy=e.pageY-drag.y,d=hypot(dx,dy);
    if(d>5)drag.moved=true;
    const size=drag.link.size,k=min(1,size*2.35/max(1,d));
    drag.goal=[drag.origin[0]+dx*k,drag.origin[1]+dy*k, min(d*.52,size*.88)];
    drag.roll=(dx-dy)*k*.64/size;
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture','blur'])addEventListener(name,release);
  addEventListener('scroll',()=>{if(hover||drag)release();request()},{passive:true});

  // Orbit the original GLB assembly. Input stays within the modal, so page
  // scrolling and dragging the background cannot move this camera.
  function inspect(){
    release();
    const el=dialog.querySelector('#metal'),ctx=el.getContext('2d');
    const plus=dialog.querySelector('[data-in]'),minus=dialog.querySelector('[data-out]');
    const reset=dialog.querySelector('[data-reset]'),auto=dialog.querySelector('.spin');
    const touches=new Map();
    let yaw=.19,heading=-.49,roll=0,zoom=1,spin=!paused(),time=0,tid=0;
    function frame(now){
      tid=0;
      if(!dialog.open||!el.isConnected)return;
      if(spin&&now-time<30){redraw();return}
      if(spin)roll+=min(55,now-time)*.00057;
      time=now;
      const w=el.clientWidth,h=el.clientHeight;
      if(!w||!h)return;
      const dpr=min(2.25,max(1.5,devicePixelRatio||1));
      const width=Math.round(w*dpr),height=Math.round(h*dpr);
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
      if(el.width!==width||el.height!==height){el.width=width;el.height=height}
      const size=min(w/4.83,h/2.98)*zoom;
      const focal=size*6.7;
      for(const [i,node] of model.nodes.entries()){
        const x=node.translation[0]*size;
        const twist=2*Math.atan2(node.rotation[0],node.rotation[3])+roll;
        place(i,w/2+x*cos(yaw)*cos(heading),h/2+x*cos(yaw)*sin(heading),x*sin(yaw),size,
          heading,yaw,twist,model.meshes[node.mesh].primitives[0].material,1,w/2,h/2,focal);
      }
      draw(model.nodes.length,ctx,w,h);
      if(gl){ctx.globalCompositeOperation='copy';ctx.drawImage(canvas,0,0)}
      if(spin)redraw();
    }
    function redraw(){if(!tid)tid=requestAnimationFrame(frame)}
    function setSpin(on){spin=on;auto.setAttribute('aria-pressed',String(on));redraw()}
    function scale(value){
      zoom=max(.58,min(3.4,value));
      plus.disabled=zoom>=3.4;minus.disabled=zoom<=.58;
      reset.textContent=Math.round(zoom*100)+'%';
      redraw();
    }
    function turn(dx,dy){
      yaw+=dx*.009;roll+=dy*.012;
      setSpin(false);
    }
    function home(){yaw=.19;heading=-.49;roll=0;scale(1);setSpin(!paused())}
    function pair(){
      const [a,b]=touches.values();
      const dx=a.clientX-b.clientX,dy=a.clientY-b.clientY;
      return [hypot(dx,dy),Math.atan2(dy,dx)];
    }
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      el.setPointerCapture(e.pointerId);touches.set(e.pointerId,e);setSpin(false);
    });
    el.addEventListener('pointermove',e=>{
      const prev=touches.get(e.pointerId);
      if(!prev)return;
      if(touches.size===1){
        turn(e.clientX-prev.clientX,e.clientY-prev.clientY);
        touches.set(e.pointerId,e);
      }else{
        const [distance,angle]=pair();touches.set(e.pointerId,e);
        const [next,theta]=pair();heading+=theta-angle;
        scale(zoom*next/max(1,distance));
      }
    });
    el.addEventListener('lostpointercapture',e=>touches.delete(e.pointerId));
    el.addEventListener('wheel',e=>{e.preventDefault();scale(zoom*Math.exp(-e.deltaY*.0015))},{passive:false});
    el.addEventListener('keydown',e=>{
      const action={ArrowUp:()=>turn(0,-12),ArrowDown:()=>turn(0,12),ArrowLeft:()=>turn(-14,0),
        ArrowRight:()=>turn(14,0),'+':()=>scale(zoom*1.25),'=':()=>scale(zoom*1.25),
        '-':()=>scale(zoom/1.25),Home:home}[e.key];
      if(action){e.preventDefault();action()}
    });
    reset.onclick=home;plus.onclick=()=>scale(zoom*1.25);minus.onclick=()=>scale(zoom/1.25);
    auto.onclick=()=>setSpin(!spin);
    const ro=new ResizeObserver(redraw);ro.observe(el);
    dialog.addEventListener('close',()=>{ro.disconnect();cancelAnimationFrame(tid)},{once:true});
    setSpin(spin);
  }
  document.addEventListener('inspectChain',inspect);

  function request(){
    if(!scheduled&&!document.hidden&&!dialog.open)scheduled=requestAnimationFrame(animate);
  }
  function animate(now){
    scheduled=0;
    if(document.hidden||dialog.open||!W||!H)return;
    const stop=paused();
    const y=scrollPosition();
    if(y!==lastScroll||drag)activeUntil=now+1250;
    // During scrolling and settling, match the browser's animation cadence.
    const active=now<activeUntil||!!hover;
    if(!stop&&!dirty&&y===lastScroll&&now-previous<(active ? 14 : 31)){request();return}
    const elapsed=min(.083,max(0,(now-previous)*.001));
    previous=now;
    if(!stop){
      const blend=1-Math.exp(-elapsed*3.1);
      pointer[0]+=blend*(target[0]-pointer[0]);
      pointer[1]+=blend*(target[1]-pointer[1]);
      simulate(elapsed,y);
    }else lastScroll=y;
    const margin=active?135:36;
    for(const tile of tiles){
      if(tile.top>y+innerHeight+margin||tile.top+H<y-margin)continue;
      draw(layout(tile,y,clock),tile.ctx);
      if(gl){
        tile.ctx.globalCompositeOperation='copy';
        tile.ctx.drawImage(canvas,0,0);
      }
    }
    dirty=false;
    if(!stop)request();
  }
  const invalidate=()=>{dirty=true;request()};
  const observer=new ResizeObserver(measure);
  observer.observe(stage);observer.observe(track);
  sections.forEach(el=>observer.observe(el));
  addEventListener('resize',()=>{if(W!==track.clientWidth)measure()});
  addEventListener('pageshow',measure);
  addEventListener('pointermove',ev=>{
    if(!W||paused()||dialog.open)return;
    pointerX=ev.clientX;pointerY=ev.clientY;
    nearMouse=ev.pointerType==='mouse';
    if(!nearMouse)return;
    target[0]=ev.clientX/W*2-1;
    target[1]=ev.clientY/innerHeight*2-1;
  },{passive:true});
  function mouseOut(){nearMouse=false;target.fill(0);hover=null;document.body.classList.remove('chain-hover')}
  document.addEventListener('pointerleave',mouseOut);
  addEventListener('blur',mouseOut);
  document.addEventListener('visibilitychange',()=>{resetInput();invalidate()});
  dialog.addEventListener('close',()=>{ measure();invalidate() });
  new MutationObserver(()=>{
    if(paused()){release();mouseOut()}
    resetInput();invalidate();
  }).observe(hero,{attributeFilter:['class']});
  canvas.addEventListener('webglcontextlost',event=>event.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{draw=gpu(gl);measure()});
  measure();
  if(dialog.querySelector("#metal"))inspect();
})();
