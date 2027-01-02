import {geometry,config} from './link-form.js';
// A smaller depth-buffered mesh keeps the model draggable without WebGL.
export function software(ctx,studio){
  const {data,indices,centers,release}=geometry(config,130,76);
  const target=new Float32Array(data.length);
  const source=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(2,2):document.createElement('canvas'),s=source.getContext('2d');
  const N=source.width=studio.width;source.height=N*2;
  s.drawImage(studio,0,0);
  const palette=s.getImageData(0,0,N,N*2).data;
  const {min,max,cos,abs,ceil}=Math;
  const bounce=new Float32Array(data.length/3);
  const grooves=new Float32Array(4096);
  for(let i=0;i<4096;i++){
    const t=i*Math.PI/2048,edge=abs(cos(t));
    grooves[i]=edge>.415&&edge<.88?.79+.19*cos(t*120):abs(edge-.92)<.008?.46:1;
  }
  let frame,zBuffer;
  return (m,zoom,width,returned,phase=0)=>{
    const w=width||ctx.canvas.width;
    if(!w)return;
    if(zBuffer?.length!==w*w)zBuffer=new Float32Array(w*w);
    if(ctx&&frame?.width!==w)frame=ctx.createImageData(w,w);
    const pixels=ctx?frame.data:(returned?.length===w*w*4?returned:new Uint8ClampedArray(w*w*4));
    const scale=zoom*w;
    pixels.fill(0);zBuffer.fill(-4);
    for(let j=0;j<data.length;j+=9){
      const x=data[j],y=data[j+1],z=data[j+2],a=data[j+3],b=data[j+4],c=data[j+5];
      target[j]=w*.5+(m[0]*x+m[1]*y+m[2]*z)*scale;
      target[j+1]=w*.5-(m[3]*x+m[4]*y+m[5]*z)*scale;
      target[j+2]=m[6]*x+m[7]*y+m[8]*z;
      const nz=m[6]*a+m[7]*b+m[8]*c;
      target[j+3]=.5+.499*(m[0]*a+m[1]*b+m[2]*c);
      target[j+4]=.5-.499*(m[3]*a+m[4]*b+m[5]*c);
      target[j+5]=data[j+6];
      target[j+6]=1-.8*data[j+8];
      target[j+7]=data[j+7];
      const id=j/3;
      let hit=8,contact=-1;
      if(nz>-.025){
        const u=2*nz*a-m[6],v=2*nz*b-m[7],q=2*nz*c-m[8];
        const from=data[j+7]===0?108:0;
        for(let l=from;l<from+108;l+=3){
          const dx=centers[l]-x,dy=centers[l+1]-y,dz=centers[l+2]-z;
          const depth=u*dx+v*dy+q*dz;
          if(depth<0)continue;
          const det=depth*depth+.0835-dx*dx-dy*dy-dz*dz;
          if(det<0)continue;
          const d=depth-Math.sqrt(det);
          if(d>0&&d<hit){contact=l;hit=d}
        }
        if(contact!==-1){
          const pre=contact===from?contact+105:contact-3,post=contact===from+105?from:contact+3;
          const ax=centers[post]-centers[pre],ay=centers[post+1]-centers[pre+1],az=centers[post+2]-centers[pre+2];
          let nx=x+hit*u-centers[contact],ny=y+hit*v-centers[contact+1],nw=z+hit*q-centers[contact+2];
          const along=(ax*nx+ay*ny+az*nw)/(ax*ax+ay*ay+az*az);
          nx-=ax*along;ny-=ay*along;nw-=az*along;
          const dot=2*(nx*u+ny*v+nw*q)/(nx*nx+ny*ny+nw*nw);
          const ru=u-dot*nx,rv=v-dot*ny,rw=q-dot*nw;
          const rz=m[6]*ru+m[7]*rv+m[8]*rw;
          const shrink=.5/Math.sqrt(max(.02,.5+.5*rz));
          const sx=max(0,min(N-1,N*(.5+.5*shrink*(m[0]*ru+m[1]*rv+m[2]*rw))|0));
          const sy=max(0,min(N-1,N*(.5-.5*shrink*(m[3]*ru+m[4]*rv+m[5]*rw))|0));
          const red=data[j+7],sample=(sx+N*(sy+(1-red)*N))*4;
          const gain=.91-.18*min(1,hit*.64);
          target[j+8]=gain;
          bounce[id]=palette[sample]*gain*(red?.50:.59);
          bounce[id+1]=palette[sample+1]*gain*(red?.135:.59);
          bounce[id+2]=palette[sample+2]*gain*(red?.135:.59);
          continue;
        }
      }
      target[j+8]=bounce[id]=bounce[id+1]=bounce[id+2]=0;
    }
    for(let f=0;f<indices.length;f+=3){
      const i=indices[f]*9,j=indices[f+1]*9,k=indices[f+2]*9;
      const x=target[i],y=target[i+1],dx=target[j]-x,dy=target[j+1]-y,ex=target[k]-x,ey=target[k+1]-y;
      const area=dx*ey-dy*ex;
      if(area>-.00001)continue;
      const left=max(0,ceil(x+min(0,dx,ex))),right=min(w-1,x+max(0,dx,ex)|0);
      const top=max(0,ceil(y+min(0,dy,ey))),bottom=min(w-1,y+max(0,dy,ey)|0);
      const du=ey/area,dv=-dy/area,red=target[i+7];
      const bi=i/3,bj=j/3,bk=k/3;
      const ta=target[i+5],tb=target[j+5]-ta,tc=target[k+5]-ta;
      const aa=min(1,max(.25,1.66-28*(abs(du*tb+dv*tc)+abs((dx*tc-ex*tb)/area))));
      for(let l=top;l<=bottom;l++){
        let u=du*(left-x)-ex*(l-y)/area,v=dv*(left-x)+dx*(l-y)/area;
        for(let p=left;p<=right;p++,u+=du,v+=dv){
          const t=1-u-v;
          if(u<0||v<0||t<0)continue;
          if(phase>0&&t*release[i/9]+u*release[j/9]+v*release[k/9]<phase)continue;
          const idx=w*l+p,z=t*target[i+2]+u*target[j+2]+v*target[k+2];
          if(zBuffer[idx]>z)continue;
          zBuffer[idx]=z;
          const sx=(t*target[i+3]+u*target[j+3]+v*target[k+3])*N|0;
          const sy=(t*target[i+4]+u*target[j+4]+v*target[k+4])*N|0;
          const mat=(sx+N*(sy+red*N))*4;
          const angle=ta+u*tb+v*tc;
          const groove=1-aa*(1-grooves[(angle*651.899)&4095]);
          const gain=(t*target[i+6]+u*target[j+6]+v*target[k+6])*groove;
          const mirror=t*target[i+8]+u*target[j+8]+v*target[k+8],mult=(1-mirror)*gain;
          const r=idx*4;
          pixels[r]=palette[mat]*mult+gain*(t*bounce[bi+0]+u*bounce[bj+0]+v*bounce[bk+0]);
          pixels[r+1]=palette[mat+1]*mult+gain*(t*bounce[bi+1]+u*bounce[bj+1]+v*bounce[bk+1]);
          pixels[r+2]=palette[mat+2]*mult+gain*(t*bounce[bi+2]+u*bounce[bj+2]+v*bounce[bk+2]);
          pixels[r+3]=255;
        }
      }
    }
    if(ctx)ctx.putImageData(frame,0,0);
    return pixels;
  };
}


// Do expensive CPU rasterisation away from native page scrolling on devices
// without GPU support. The main thread submits just the latest requested pose.
if(typeof document==='undefined'){
  let draw;
  self.onmessage=({data})=>{
    if(data.light){
      draw=software(null,data.light);
      data.light.close();self.postMessage({ready:true});
      return;
    }
    // One recyclable RGBA buffer. At most one frame can be in flight, even
    // when the user jumps through several scenes on a slow phone.
    const pixels=draw(data.matrix,data.zoom,data.size,data.pixels,data.phase);
    self.postMessage({pixels,size:data.size},[pixels.buffer]);
  };
}
