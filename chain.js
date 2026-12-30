// Courtik. An articulated chain with two driven ends and free 3D hinges.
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
  const points=pos.length/3, LIMIT=48, stride=7;
  const matrices=new Float32Array(LIMIT*16);
  let vertices,elements;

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
      layout(location=0) in vec3 point;
      layout(location=1) in vec3 normal;
      layout(location=2) in vec4 origin;
      layout(location=3) in vec4 axis;
      layout(location=4) in vec4 right;
      layout(location=5) in vec4 up;
      uniform vec3 camera;
      out vec3 lookup;
      out float alpha;
      void main(){
        mat3 basis=mat3(axis.xyz,right.xyz,up.xyz);
        vec3 p=origin.xyz+origin.w*(basis*point);
        float w=1.0-p.z/camera.z;
        gl_Position=vec4((p.xy/camera.xy-1.0)*vec2(1.,-1.),-p.z/camera.z*.15,w);
        lookup=vec3((basis*normal).xy,axis.w);
        alpha=right.w;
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
    const camera=gl.getUniformLocation(program,'camera');
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,dim,dim*2,0,gl.RGBA,gl.UNSIGNED_BYTE,colors);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    // The mesh is uploaded once. Only 64 bytes per visible link change.
    for(let i=0;i<2;i++){
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,i?normals:pos,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,matrices.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<4;i++){
      gl.enableVertexAttribArray(i+2);
      gl.vertexAttribPointer(i+2,4,gl.FLOAT,false,64,i*16);
      gl.vertexAttribDivisor(i+2,1);
    }
    gl.enable(gl.DEPTH_TEST);
    return (count,output,vw=W,vh=H,focal=F)=>{
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(!count)return;
      gl.bufferSubData(gl.ARRAY_BUFFER,0,matrices,0,count*16);
      gl.uniform3f(camera,vw*.5,vh*.5,focal);
      gl.drawElementsInstanced(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0,count);
    };
  }

  // A depth-tested triangle renderer keeps the same model on devices without WebGL.
  function software(ctx){
    vertices=new Float32Array(LIMIT*points*stride);
    elements=new Uint32Array(LIMIT*indices.length);
    for(let j=0;j<LIMIT;j++)for(let i=0;i<indices.length;i++)elements[j*indices.length+i]=j*points+indices[i];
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
      (output||ctx).putImageData(frame,0,0);
    };
  }
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  let draw=gl?gpu(gl):software(canvas.getContext('2d'));

  // Physics coordinates are CSS pixels on the focal plane. Only the two
  // ends are driven. Each rigid link is represented by its two end masses
  // with a shared hinge, plus a separate rotational inertia about its shaft.
  const dt=1/120,clamp=(v,l,r)=>min(r,max(l,v));
  const vec=(x=0,y=0,z=0)=>[x,y,z];
  const length3=(x,y,z)=>sqrt(x*x+y*y+z*z);
  const gap=(a,b)=>length3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  const unit=(out,x,y,z)=>{
    const k=1/(length3(x,y,z)||1);
    out[0]=x*k;out[1]=y*k;out[2]=z*k;
  };
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(out,a,b)=>{
    const x=a[1]*b[2]-a[2]*b[1],y=a[2]*b[0]-a[0]*b[2],z=a[0]*b[1]-a[1]*b[0];
    out[0]=x;out[1]=y;out[2]=z;
  };
  let W=0,H=0,F=0,S=0,L=0,N=0,gravity=0,span=0,small=false;
  let fingers=null,hover=null,energy=0,driving=0;
  const joints=[],links=[],stops=[],ties=[],bends=[],ends=[vec(),vec()];
  const pull=[{p:vec(),v:vec()},{p:vec(),v:vec()}];

  // Viewport-space locations of the two hoists. The full span remains
  // in view as its offscreen ends exchange sides and move in depth.
  // Stop data describes only end positions, depth difference and slack.
  function targets(scroll){
    let i=1;
    while(i<stops.length-1 && scroll>stops[i][0])i++;
    const a=stops[i-1],b=stops[i];
    const t=smooth(a[0],b[0],scroll);
    const depth=mix(a[5],b[5],t)*span;
    const za=1-depth/(2*F),zb=2-za;
    const ax=(mix(a[1],b[1],t)-.5)*W*za,ay=(mix(a[2],b[2],t)-.5)*H*za;
    const bx=(mix(a[3],b[3],t)-.5)*W*zb,by=(mix(a[4],b[4],t)-.5)*H*zb;
    // Solve for a common distance from the lens. Physical link length
    // stays constant, even while the two grips move closer in projection.
    const extra=mix(a[6],b[6],t);
    const scale=clamp(N*L/(length3(bx-ax,by-ay,depth)*extra),.64,1.9);
    ends[0][0]=W*.5+ax*scale;ends[0][1]=H*.5+ay*scale;ends[0][2]=F*(1-za*scale);
    ends[1][0]=W*.5+bx*scale;ends[1][1]=H*.5+by*scale;ends[1][2]=F*(1-zb*scale);
  }

  function build(w,h,scroll,heroBottom,landmarks){
    W=w;H=h;small=W<=750;span=max(W,H);
    F=span*1.76;
    gravity=span*2.35;
    const wide=W/H>2.08;
    const side=small?-1:1;
    const heroY=clamp(heroBottom/H, .61,1.08);
    const startX=small?1.048:.433,endX=small?-.115:1.088;
    const top=-.105,edge=heroY*(small ? .56:.301);
    // Initial hanging length from the catenary with the desired clearance
    // below the portrait. This is used once for sizing, never as a guide.
    const low=heroY*(small ? .87:.845),ha=H*(low-top),hb=H*(low-edge);
    const dx=W*abs(endX-startX);
    let lo=.01,hi=span*12;
    for(let k=0;k<28;k++){
      const c=(lo+hi)*.5;
      if(c*(Math.acosh(1+ha/c)+Math.acosh(1+hb/c))<dx)lo=c;else hi=c;
    }
    const length=sqrt(ha*(ha+2*hi))+sqrt(hb*(hb+2*hi));
    const natural=small?min(67,W*.151):min(148,W*.079,H*.16);
    N=clamp(Math.round(length/(natural*pitch)),14,42);
    L=length/N;S=L/pitch;
    stops.length=0;
    const slack=length/hypot(dx,(edge-top)*H);
    stops.push([0,startX,top,endX,edge,0,slack]);
    const lead=min(H*.63,landmarks[0]*.62);
    // Keep the side end outside the border as it descends off the hero.
    stops.push([lead,small ? .71:.31,top,endX,1.13,.14*side,1.065]);
    for(let i=0;i<landmarks.length;i++){
      const y=landmarks[i],dir=(i%2===0?1:-1)*side;
      const arm=small ? .385:.348;
      if(i){
        const prev=landmarks[i-1];
        // During a crossover the pull goes into the page, preserving
        // tension instead of collapsing both rope ends onto one pixel.
        stops.push([mix(prev,y,.49),.5-dir*.09,-.105,.5-dir*.04,1.115,
          -dir*(small ? .37:.56),1.072]);
      }
      stops.push([y,.5-dir*arm,-.105,.5+dir*arm,1.115,
        dir*(small ? .115:.17),i%2 ? 1.097 : 1.052]);
    }
    if(wide){
      // A horizontal hold prevents the hanging span disappearing below
      // very short landscape screens.
      for(let i=1;i<stops.length;i++){
        const s=stops[i],flip=s[1]>.5;
        s[1]=-.075;s[2]=flip ? .54:-.09;s[3]=1.075;s[4]=flip?-.09:.54;
        s[5]*=.55;s[6]=1.034;
      }
    }
    targets(scroll);
    links.length=joints.length=ties.length=bends.length=0;
    for(let i=0;i<2;i++){
      const grip=pull[i];grip.v.fill(0);
      for(let k=0;k<3;k++)grip.p[k]=ends[i][k];
    }
    // Exact catenary seed at equal arc-length intervals. It is discarded
    // immediately, so no intermediate link has a prescribed resting point.
    const A=ends[0],B=ends[1],X=B[0]-A[0],D=B[1]-A[1],Z=B[2]-A[2];
    const R=hypot(X,Z)||.001,run=sqrt(max(0,length*length-D*D));
    lo=0;hi=length*12;
    for(let k=0;k<32;k++){
      const c=(lo+hi)*.5;
      if(2*c*Math.sinh(R/(2*c))>run)lo=c;else hi=c;
    }
    const mid=R*.5+hi*Math.atanh(clamp(D/length,-.999,.999));
    const s0=-hi*Math.sinh(mid/hi);
    for(let i=0;i<=N;i++){
      const s=s0+L*i,f=(mid+hi*Math.asinh(s/hi))/R;
      const p=vec(A[0]+f*X,A[1]+hypot(hi,s0)-hypot(hi,s),A[2]+f*Z);
      const a={p,last:p.slice(),v:vec(),mass:0,inv:0};
      joints.push(a);
      if(!i)continue;
      const b=joints[i-1],red=(i-1-Math.floor(N*.54))%5===0;
      const mass=red?1.13:1;
      a.mass+=mass*.5;b.mass+=mass*.5;
      const axis=vec();unit(axis,p[0]-b.p[0],p[1]-b.p[1],p[2]-b.p[2]);
      links.push({index:i-1,a:b,b:a,red,mass,axis,angle:0,omega:0,I:.043*mass*S*S,
        center:vec(),v:vec(),up:vec(),sx:0,sy:0,scale:1});
      ties.push({a:b,b:a,len:L,lambda:0});
      if(i>1)bends.push({a:joints[i-2],b:a,len:L*1.74,lambda:0});
    }
    for(const a of joints)a.inv=1/a.mass;
    // Settle to gravity before the first paint. No clock-driven forces.
    for(let i=0;i<22;i++)step(scroll,0,true);
    for(const a of joints)a.v.fill(0);
    for(const b of links)b.omega=b.angle=0;
    driving=energy=0;
  }

  // XPBD: accumulated Lagrange multiplier per constraint and time step.
  // Locked pitch and unilateral hinge stops prevent stretch and folding.
  function solve(c,alpha,limit){
    const a=c.a,b=c.b,p=a.p,q=b.p;
    const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2],dist=length3(x,y,z)||1e-8;
    const C=dist-c.len;
    if(limit&&C>=0&&c.lambda===0)return;
    let dl=(-C-alpha*c.lambda)/(a.inv+b.inv+alpha);
    if(limit)dl=max(-c.lambda,dl);
    c.lambda+=dl;
    const l=dl*a.inv/dist,r=dl*b.inv/dist;
    p[0]-=x*l;p[1]-=y*l;p[2]-=z*l;
    q[0]+=x*r;q[1]+=y*r;q[2]+=z*r;
  }

  // The linearized hinge Jacobian gives a tridiagonal system. The
  // forward and backward sweeps keep this final projection O(link count).
  function projectLength(){
    let prev=null;
    for(const t of ties){
      const p=t.a.p,q=t.b.p;
      const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2],d=length3(x,y,z)||1e-8;
      t.x=x/d;t.y=y/d;t.z=z/d;
      let diag=t.a.inv+t.b.inv+.0001,err=L-d;
      if(prev){
        const off=-t.a.inv*(prev.x*t.x+prev.y*t.y+prev.z*t.z);
        prev.upper=off*prev.inv;
        diag-=off*prev.upper;
        err-=off*prev.rhs;
      }
      t.inv=1/diag;t.rhs=err*t.inv;t.upper=0;prev=t;
    }
    let next=0;
    for(let i=N-1;i>=0;i--){
      const t=ties[i];
      next=t.rhs-t.upper*next;
      const a=t.a.p,b=t.b.p,l=t.a.inv*next,r=t.b.inv*next;
      a[0]-=l*t.x;a[1]-=l*t.y;a[2]-=l*t.z;
      b[0]+=r*t.x;b[1]+=r*t.y;b[2]+=r*t.z;
    }
  }

  function tether(a,goal,k){
    const p=a.p,gain=a.inv/(a.inv+k);
    for(let j=0;j<3;j++)p[j]+=(goal[j]-p[j])*gain;
  }

  function grab(){
    // The pointer acts on a material point of the selected rigid bar.
    const {link:b,u,hand:goal}=fingers,l=1-u;
    const d=l*l*b.a.inv+u*u*b.b.inv+.18;
    for(let j=0;j<3;j++){
      const correction=(goal[j]-mix(b.a.p[j],b.b.p[j],u))/d;
      b.a.p[j]+=l*b.a.inv*correction;
      b.b.p[j]+=u*b.b.inv*correction;
    }
  }

  const contact={len:0,a:null,b:null,lambda:0};
  function selfContact(){
    contact.len=1.09*L;
    for(let i=0;i<N-2;i++){
      const a=joints[i];
      for(let j=i+3;j<=N;j++){
        const b=joints[j];
        if(abs(a.p[1]-b.p[1])>contact.len || abs(a.p[0]-b.p[0])>contact.len)continue;
        contact.a=a;contact.b=b;contact.lambda=0;
        solve(contact,0,true);
      }
    }
  }

  // Two independently sprung pulls. The leading grip responds first.
  // When the user reverses, the old velocity is not discarded.
  function drive(scroll,dy){
    targets(scroll);
    const force=clamp(dy/(dt*max(440,H)*1.8),-1,1);
    driving+=(force-driving)*.13;
    for(let end=0;end<2;end++){
      const g=pull[end],sign=end?1:-1;
      const frequency=12+sign*driving*5;
      for(let k=0;k<3;k++){
        // Lift one end out of the picture plane as the other drops.
        const travel=k===2?sign*span*.115:k===0?sign*W*.083:H*.047;
        const bias=driving*travel;
        const acceleration=(ends[end][k]+bias-g.p[k])*frequency*frequency-1.64*frequency*g.v[k];
        g.v[k]=clamp(g.v[k]+dt*acceleration,-span*2.5,span*2.5);
        g.p[k]+=g.v[k]*dt;
      }
    }
    // A hand cannot pull the two ends farther apart than the chain length.
    const a=pull[0].p,b=pull[1].p,d=gap(a,b);
    const excess=max(0,1-N*L*.995/d);
    for(let k=0;k<3;k++){
      const s=(b[k]-a[k])*excess;
      a[k]+=s*(.5+.32*driving);b[k]-=s*(.5-.32*driving);
    }
  }
  function step(scroll,dy,settle=false){
    if(!settle)drive(scroll,dy);
    if(fingers){
      const f=fingers,hand=f.hand??=f.origin.slice();
      const gain=min(.52,.245*L/max(.001,gap(hand,f.goal)));
      for(let j=0;j<3;j++)hand[j]+=gain*(f.goal[j]-hand[j]);
    }
    const damp=settle ? .913:.984;
    for(const a of joints){
      for(let k=0;k<3;k++){
        a.last[k]=a.p[k];
        a.p[k]+=a.v[k]*damp*dt;
      }
      a.p[1]+=gravity*dt*dt;
    }
    for(const c of ties)c.lambda=0;
    for(const c of bends)c.lambda=0;
    const iterations=fingers?20:12;
    const compliance=1e-8/(dt*dt);
    for(let pass=0;pass<iterations;pass++){
      tether(joints[0],pull[0].p,fingers?27:4);
      tether(joints[N],pull[1].p,fingers?27:4);
      if(fingers)grab();
      if(pass%5===0)selfContact();
      for(let i=0;i<bends.length;i++)solve(bends[i],.001,true);
      for(let i=0;i<N;i++)solve(ties[pass%2?N-1-i:i],compliance,false);
    }
    // Resolve residual length error simultaneously, without stretching
    // the first few links when a grip moves faster than a slack span.
    if(!settle){
      projectLength();
      projectLength();
      // Large drag impulses can activate both the bend and pitch limits.
      for(let j=0;j<5;j++){
        let clipped=false;
        for(const c of bends){
          if(gap(c.a.p,c.b.p)<c.len*.995){
            c.lambda=0;solve(c,0,true);clipped=true;
          }
        }
        let lengthError=false;
        for(const c of ties){
          if(abs(gap(c.a.p,c.b.p)-L)>.0005*L){lengthError=true;break}
        }
        if(!clipped&&!lengthError)break;
        projectLength();
      }
    }
    energy=0;
    for(const a of joints){
      for(let j=0;j<3;j++){
        const velocity=(a.p[j]-a.last[j])/dt;
        a.v[j]=clamp(velocity,-span*4,span*4);
        energy=max(energy,abs(a.v[j]));
      }
    }
    for(let i=0;i<N;i++){
      const b=links[i],a=b.a.p,c=b.b.p,axis=b.axis;
      const oldX=axis[0],oldY=axis[1],oldZ=axis[2];
      unit(axis,c[0]-a[0],c[1]-a[1],c[2]-a[2]);
      for(let k=0;k<3;k++){
        b.center[k]=.5*(a[k]+c[k]);
        b.v[k]=.5*(b.a.v[k]+b.b.v[k]);
      }
      // Pitch and yaw are the angular motion of the two end masses.
      // Twist is integrated around the shaft; hinges transmit torque.
      const lean=(oldX*axis[1]-oldY*axis[0])*.25+(axis[2]-oldZ)*.52;
      const left=links[i-1]||b,right=links[i+1]||b;
      const twist=left.angle+right.angle-2*b.angle;
      const grip=fingers?.link===b ? 120*(fingers.twist-b.angle) : 0;
      const torque=.043*S*S*(455*twist-26*b.angle+grip+lean*6/dt);
      b.omega=(b.omega+dt*torque/b.I)*.965;
    }
    for(const b of links){
      b.angle+=b.omega*dt;
      energy=max(energy,S*abs(b.omega));
    }
  }

  // Same perspective camera for the entire chain. The CPU fallback uses
  // the identical rigid transforms when WebGL2 isn't available.
  function put(i,x,y,z,size,xx,xy,xz,yx,yy,yz,zx,zy,zz,metal,opacity,eyeX,eyeY,focal){
    if(gl){
      const o=i*16,m=matrices;
      m[o]=x;m[o+1]=y;m[o+2]=z;m[o+3]=size;
      m[o+4]=xx;m[o+5]=xy;m[o+6]=xz;m[o+7]=metal;
      m[o+8]=yx;m[o+9]=yy;m[o+10]=yz;m[o+11]=opacity;
      m[o+12]=zx;m[o+13]=zy;m[o+14]=zz;
      return;
    }
    let j=i*points*stride;
    for(let k=0;k<pos.length;k+=3){
      const u=pos[k],v=pos[k+1],w=pos[k+2];
      const nx=normals[k],ny=normals[k+1],nz=normals[k+2];
      const X=x+size*(xx*u+yx*v+zx*w),Y=y+size*(xy*u+yy*v+zy*w),Z=z+size*(xz*u+yz*v+zz*w);
      const perspective=focal/(focal-Z);
      vertices[j++]=eyeX+(X-eyeX)*perspective;
      vertices[j++]=eyeY+(Y-eyeY)*perspective;
      vertices[j++]=Z;
      vertices[j++]=xx*nx+yx*ny+zx*nz;
      vertices[j++]=xy*nx+yy*ny+zy*nz;
      vertices[j++]=metal;
      vertices[j++]=opacity;
    }
  }

  // Keep the original model inspector independent from the page simulation.
  function place(id,x,y,z,size,heading,elevation,roll,metal,opacity,eyeX,eyeY,focal){
    const c=cos(roll),s=sin(roll),a=cos(heading),b=sin(heading);
    const f=cos(elevation),g=sin(elevation);
    put(id,x,y,z,size,a*f,b*f,g,-a*g*s-b*c,-b*g*s+a*c,f*s,
      -a*g*c+b*s,-b*g*c-a*s,f*c,metal,opacity,eyeX,eyeY,focal);
  }

  const normal=vec(),binormal=vec(),initial=vec(0,0,1);
  function layout(scroll){
    const bright=1-smooth(0,H*.69,scroll);
    let count=0;
    for(let i=0;i<N;i++){
      const b=links[i],p=b.center,t=b.axis;
      // Parallel transport keeps adjacent planes interlaced, including when
      // the chain points at the camera. No world-up singularity in a loop.
      const seed=i?links[i-1].up:initial;
      const d=dot(t,seed);
      unit(normal,seed[0]-d*t[0],seed[1]-d*t[1],seed[2]-d*t[2]);
      if(!i){initial[0]=normal[0];initial[1]=normal[1];initial[2]=normal[2]}
      b.up[0]=normal[0];b.up[1]=normal[1];b.up[2]=normal[2];
      cross(binormal,normal,t);
      const roll=.71+(i&1)*PI*.5+b.angle;
      const c=cos(roll),s=sin(roll);
      const k=F/(F-p[2]);
      const x=b.sx=W*.5+(p[0]-W*.5)*k,y=b.sy=H*.5+(p[1]-H*.5)*k;
      b.scale=k;
      const r=S*k*.52;
      if(x+r<0||x-r>W||y+r<0||y-r>H)continue;
      let cover=0;
      for(const zone of copy){
        const dx=max(zone.x-x,0,x-zone.r),dy=max(zone.y-scroll-y,0,y+scroll-zone.b);
        cover=max(cover,1-smooth(.09*r,1.35*r,hypot(dx,dy)));
      }
      const focus=fingers?1-smooth(0,3,abs(fingers.link.index-i)):hover===b ? .7:0;
      const alpha=mix(mix((b.red ? .62:.49),.99,bright),small ? .18:.23,cover);
      const opacity=mix(alpha,.99,focus*(1-cover*.8));
      put(count++,p[0],p[1],p[2],S,
        t[0],t[1],t[2],
        c*binormal[0]+s*normal[0],c*binormal[1]+s*normal[1],c*binormal[2]+s*normal[2],
        c*normal[0]-s*binormal[0],c*normal[1]-s*binormal[1],c*normal[2]-s*binormal[2]
      ,b.red?1:0,opacity,W*.5,H*.5,F);
    }
    return count;
  }

  // Only the existing background layer moves into viewport coordinates.
  // A single canvas replaces the old stack of page-sized backing stores.
  const paused=()=>hero.classList.contains('paused');
  const sections=[...document.querySelectorAll('.work,#plan,#contact')];
  let copy=[],screenW=0,screenH=0,prevTime=0,pending=0,frameTime=0;
  let lastScroll=0,accumulator=0,still=0,dirty=false,asleep=true;
  const scrollPosition=()=>max(0,min(scrollY,max(0,document.documentElement.scrollHeight-innerHeight)));
  Object.assign(track.style,{position:'fixed',inset:'0',height:'100%',pointerEvents:'none'});
  Object.assign(canvas.style,{width:'100%',height:'100%',pointerEvents:'none'});
  track.appendChild(canvas);

  function measure(){
    if(dialog.open)return;
    const w=track.clientWidth,h=track.clientHeight;
    if(!w||!h)return;
    const scroll=scrollPosition(),bottom=hero.getBoundingClientRect().bottom+scrollY;
    const positions=sections.map(el=>{
      const r=el.getBoundingClientRect();
      return r.top+scrollY+.5*(r.height-h);
    });
    let edge=h*.70;
    for(let i=0;i<positions.length;i++){
      positions[i]=max(edge,positions[i]);
      edge=positions[i]+h*.32;
    }
    const selector='.intro h1,.intro p,.intro .actions,.base .settings,.tech,.section-title,.work-index,.story,.summary,#steps,#contact .wrap,footer';
    copy=[...document.querySelectorAll(selector)].map(el=>{
      const r=el.getBoundingClientRect();
      return {x:r.left,r:r.right,y:r.top+scrollY,b:r.bottom+scrollY};
    });
    if(!N||w!==W||abs(h-H)>max(100,H*.17)){
      release();
      initial[0]=initial[1]=0;initial[2]=1;
      build(w,h,scroll,bottom,positions);
      lastScroll=scroll;
    }else{
      // Changes to the accordion must not reset an airborne chain.
      for(let i=0;i<positions.length;i++){
        stops[2+2*i][0]=positions[i];
        if(i)stops[1+2*i][0]=mix(positions[i-1],positions[i],.49);
      }
    }
    const scale=min(devicePixelRatio||1,gl?2:1.15,sqrt((gl?3100000:1160000)/(w*h)));
    screenW=Math.round(w*scale);screenH=Math.round(h*scale);
    if(canvas.width!==screenW)canvas.width=screenW;
    if(canvas.height!==screenH)canvas.height=screenH;
    canvas.style.visibility='visible';
    dirty=true;
    wake();
  }
  function request(){
    if(!pending&&!document.hidden&&!dialog.open)pending=requestAnimationFrame(animate);
  }
  function wake(){
    if(asleep)prevTime=0;
    asleep=false;still=0;request();
  }
  function simulate(dtFrame,y){
    accumulator+=dtFrame;
    const steps=Math.floor(accumulator/dt);
    if(!steps)return;
    accumulator-=steps*dt;
    const delta=(y-lastScroll)/steps;
    for(let i=1;i<=steps;i++)step(lastScroll+i*delta,delta);
    lastScroll=y;
  }
  function animate(now){
    pending=0;
    if(document.hidden||dialog.open||!N)return;
    if(!dirty&&now-frameTime<13.2){request();return}
    const y=scrollPosition(),stop=paused();
    const elapsed=prevTime?clamp(.001*(now-prevTime),0,1/15):1/60;
    prevTime=frameTime=now;
    if(!stop)simulate(elapsed,y);else lastScroll=y;
    draw(layout(y),null);
    dirty=false;
    const moving=energy>.95||abs(driving)>.0005||y!==lastScroll;
    still=moving?0:still+elapsed;
    asleep=stop||(!fingers&&still>.22);
    if(!asleep)request();
  }

  function hit(x,y,target){
    if(!N||paused()||dialog.open||target.closest('a,button:not(.work),input,select,textarea,summary,header,.btn,.art,[role=button]'))return null;
    let chosen=null,best=Infinity;
    for(const b of links){
      const dist=hypot(x-b.sx,y-b.sy),radius=max(17,S*b.scale*.44);
      if(dist<radius&&dist<best){best=dist;chosen=b}
    }
    return chosen;
  }
  function pick(x,y,target,id){
    if(fingers)return false;
    const b=hit(x,y,target);
    if(!b)return false;
    const u=clamp(.5+((x-b.sx)*b.axis[0]+(y-b.sy)*b.axis[1])/(b.scale*L),.12,.88);
    const origin=vec();
    for(let k=0;k<3;k++)origin[k]=mix(b.a.p[k],b.b.p[k],u);
    fingers={link:b,u,goal:origin.slice(),origin,id,x,y,twist:b.angle,moved:false,work:target.closest('.work')};
    document.body.classList.add('chain-drag');
    wake();return true;
  }
  function move(x,y){
    const {origin,link:b}=fingers,dx=x-fingers.x,dy=y-fingers.y,r=hypot(dx,dy);
    if(r>4)fingers.moved=true;
    const z=origin[2]+min(2.4*S,r*.54,span*.22);
    const scale=1-z/F;
    const px=W*.5+(origin[0]-W*.5)/(1-origin[2]/F)+dx;
    const py=H*.5+(origin[1]-H*.5)/(1-origin[2]/F)+dy;
    const goal=fingers.goal;
    goal[0]=W*.5+(px-W*.5)*scale;goal[1]=H*.5+(py-H*.5)*scale;goal[2]=z;
    // Keep an unreachable grab compliant rather than tearing hinges apart.
    for(let i=0;i<2;i++){
      const reach=((i?N-b.index-fingers.u:b.index+fingers.u)+.8)*L;
      const anchor=pull[i].p,frac=min(1,reach/max(.001,gap(anchor,goal)));
      for(let k=0;k<3;k++)goal[k]=mix(anchor[k],goal[k],frac);
    }
    fingers.twist=clamp((dy*b.axis[0]-dx*b.axis[1])/(2*S),-.95,.95);
    wake();
  }
  function release(e){
    if(e?.pointerId!==undefined&&fingers?.id!==e.pointerId)return;
    if(fingers){
      const {link:b,moved,work}=fingers;
      if(!moved&&e&&['touchend','pointerup'].includes(e.type)){
        // A tap gives one short kick, not a continuous procedural oscillation.
        b.a.v[2]+=S*4;b.b.v[2]+=S*4;b.omega+=3.8;
      }
      if(moved&&work){
        const block=evt=>{evt.preventDefault();evt.stopPropagation()};
        work.addEventListener('click',block,{capture:true,once:true});
        setTimeout(()=>work.removeEventListener('click',block,true),300);
      }
      wake();
    }
    fingers=null;hover=null;
    document.body.classList.remove('chain-drag','chain-hover');
  }
  document.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'||!e.isPrimary||e.button!==0)return;
    if(pick(e.clientX,e.clientY,e.target,e.pointerId)){
      e.preventDefault();e.target.setPointerCapture(e.pointerId);
    }
  });
  document.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch')return;
    if(fingers){if(e.pointerId===fingers.id)move(e.clientX,e.clientY);return}
    const b=hit(e.clientX,e.clientY,e.target);
    if(b!==hover){
      hover=b;document.body.classList.toggle('chain-hover',!!b);
      if(b){
        // A moving pointer transfers a bounded impulse on first contact.
        const x=clamp(e.movementX||0,-25,25)*6,y=clamp(e.movementY||0,-25,25)*6;
        b.a.v[0]+=x;b.b.v[0]+=x;b.a.v[1]+=y;b.b.v[1]+=y;
        b.omega+=clamp((y*b.axis[0]-x*b.axis[1])/90,-1.7,1.7);
      }
      wake();
    }
  });
  // Cancel native panning only for a deliberate grab on the metal.
  // Everywhere else—including links and buttons—scrolling stays native.
  document.addEventListener('touchstart',e=>{
    if(e.touches.length!==1){release();return}
    const t=e.touches[0];
    if(e.cancelable&&pick(t.clientX,t.clientY,e.target,'touch'))e.preventDefault();
  },{passive:false});
  document.addEventListener('touchmove',e=>{
    if(fingers?.id!=='touch'||e.touches.length!==1)return;
    if(e.cancelable)e.preventDefault();
    move(e.touches[0].clientX,e.touches[0].clientY);
  },{passive:false});
  for(const name of ['touchend','touchcancel'])addEventListener(name,e=>{
    if(fingers?.id==='touch')release(e);
  },{passive:true});
  for(const name of ['pointerup','pointercancel','lostpointercapture','blur'])addEventListener(name,release);
  addEventListener('scroll',()=>{if(hover&&!fingers)release();wake()},{passive:true});

  // Orbit the original GLB assembly. Input stays within the modal, so page
  // scrolling and dragging the background cannot move this camera.
  function inspect(){
    release();canvas.style.visibility='hidden';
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
      draw(model.nodes.length,ctx,w,h,focal);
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


  const observer=new ResizeObserver(measure);
  observer.observe(track);observer.observe(stage);
  sections.forEach(el=>observer.observe(el));
  addEventListener('resize',measure);
  addEventListener('pageshow',measure);
  document.addEventListener('visibilitychange',()=>{
    release();prevTime=0;accumulator=0;
    if(!document.hidden)wake();
  });
  dialog.addEventListener('close',()=>{prevTime=0;measure()});
  new MutationObserver(()=>{
    if(paused())release();
    prevTime=0;accumulator=0;wake();
  }).observe(hero,{attributeFilter:['class']});
  canvas.addEventListener('webglcontextlost',event=>event.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{draw=gpu(gl);measure()});
  measure();
  if(dialog.querySelector('#metal'))inspect();
})();
