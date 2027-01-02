// Two closed sweeps. The cross section twists as it travels along each rail.
const {abs,sin,cos,sqrt,PI,min,max,hypot}=Math, TAU=2*PI;
const add=([x,y,z],[a,b,c])=>[x+a,y+b,z+c], sub=([x,y,z],[a,b,c])=>[x-a,y-b,z-c];
const unit=p=>mul(p,1/hypot(...p)),mul=([x,y,z],t)=>[x*t,y*t,z*t];
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const mix=(p,q,t)=>add(mul(p,cos(t)),mul(q,sin(t)));
const rad=PI/180;
export function matrix(pitch,yaw,roll){
  const c=cos(pitch),s=sin(pitch),d=cos(yaw),r=sin(yaw),f=cos(roll),g=sin(roll);
  return [d*f-s*r*g,-c*g,f*r+s*d*g,d*g+s*r*f,c*f,g*r-s*d*f,-c*r,s,c*d];
}
export const apply=(m,[x,y,z])=>[m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
export const config={a:1.04,b:.92,span:1.16,dip:.078,angle:46,twist:.765,width:.37,depth:.283,power:2.85,arch:.08,lean:0};
function rail(u,i,c){
  const side=i===0?-1:1;
  const x=c.a*cos(u)*(1+c.arch*sin(u)**2),y=c.b*sin(u),z=c.dip*sin(2*u);
  return apply(matrix(side*c.angle*rad,0,c.lean*side*rad),[side*c.span*.5+x,y,z]);
}
function frame(u,i,c){
  const tangent=unit(sub(rail(u+.001,i,c),rail(u-.001,i,c)));
  const axis=apply(matrix((i===0?-1:1)*c.angle*rad,0,(i===0?-1:1)*c.lean*rad),[0,0,1]);
  const normal=unit(cross(tangent,axis)),up=cross(normal,tangent);
  const twist=c.twist*sin(2*u-.4)+(i?.12:-.12);
  return [rail(u,i,c),mix(normal,up,twist),mix(up,normal,-twist)];
}
export function geometry(c=config,res=200,count=112){
  const data=new Float32Array(2*(res+1)*(count+1)*9), indices=new Uint32Array(2*res*count*6);
  let p=0,j=0;
  const profile=Array.from({length:count},(_,k)=>{
    const angle=k*TAU/count,ca=cos(angle),sa=sin(angle);
    const f=(abs(ca)**c.power+abs(sa)**c.power)**(-1/c.power);
    return [ca*c.width*f,sa*c.depth*f,angle];
  });
  const centers=[];
  for(let i=0;i<2;i++)for(let n=0;n<36;n++)centers.push(...rail(n*TAU/36,i,c));
  for(let i=0;i<2;i++){
    const ring=Array.from({length:res},(_,n)=>{
      const [o,x,y]=frame(TAU*n/res,i,c);
      return profile.map(([a,b])=>add(o,add(mul(x,a),mul(y,b))));
    });
    for(let n=0;n<=res;n++)for(let k=0;k<=count;k++){
      const row=ring[n%res], point=row[k%count];
      const dv=sub(row[(k+1)%count],row[(k+count-1)%count]);
      const du=sub(ring[(n+1)%res][k%count],ring[(n+res-1)%res][k%count]);
      const normal=unit(cross(du,dv));
      let occ=0;
      for(let f=(1-i)*108;f<(2-i)*108;f+=3){
        const x=centers[f]-point[0],y=centers[f+1]-point[1],z=centers[f+2]-point[2];
        const d2=x*x+y*y+z*z;
        const nd=x*normal[0]+y*normal[1]+z*normal[2];
        if(nd>0)occ=max(occ,nd/(d2*sqrt(d2)));
      }
      const idx=p/9;
      data[p++]=point[0];data[p++]=point[1];data[p++]=point[2];
      data[p++]=normal[0];data[p++]=normal[1];data[p++]=normal[2];
      data[p++]=k/count*TAU;data[p++]=i;data[p++]=min(1.0,occ*.226);
      if(n<res&&k<count){
        indices[j++]=idx;indices[j++]=idx+count+1;indices[j++]=idx+1;
        indices[j++]=idx+1;indices[j++]=idx+count+1;indices[j++]=idx+count+2;
      }
    }
  }
  const release=new Float32Array(data.length/9);
  for(let i=0;i<release.length;i++)release[i]=fracture(data[9*i],data[9*i+1],data[9*i+2]);
  return {data,indices,release,centers:new Float32Array(centers)};
}

// A travelling fracture, defined in object space so the grain follows the metal.
export function fracture(x,y,z){
  const fold=sin(5*x+3*y+sin(7*z))*.047+sin(14*y-9*z+4*x)*.024;
  return max(.022,min(.56,.29+.103*x+.083*y-.045*z+fold+.032*sin(73*x+117*y+93*z)));
}

// A repeatable cloud sampled from the two actual link surfaces. Reversing
// phase retraces every trajectory. No simulation or texture readback at rest.
export function createDust(){
  const {data}=geometry(config,156,80);
  const N=data.length/9,seed=new Float32Array(N*6);
  let state=18731;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<N;i++){
    const j=i*9,k=i*6;
    seed[k]=fracture(data[j],data[j+1],data[j+2]);
    for(let n=1;n<6;n++)seed[k+n]=rand();
  }
  let frame;
  return function dust(ctx,m,zoom,phase){
    const w=ctx.canvas.width;
    if(frame?.width!==w)frame=ctx.createImageData(w,w);
    const buf=frame.data,scale=w*zoom/1.6;
    buf.fill(0);
    for(let i=0;i<N;i++){
      const j=i*9,k=i*6;
      const t=(phase-seed[k])/(.32+.23*seed[k+1]);
      if(t<0||t>=1)continue;
      const a=seed[k+2],b=seed[k+3],c=seed[k+4],g=seed[k+5];
      const x=data[j],y=data[j+1],z=data[j+2];
      const nx=data[j+3],ny=data[j+4],nz=data[j+5];
      const face=nx*m[6]+ny*m[7]+nz*m[8];
      if(face<-.18&&g<.8)continue;
      const flow=sin(3*x-2*y+z+3*t),thrust=t*(.28+1.6*c);
      const X=x+thrust*(nx*.61+x*.42+1.08*(a-.5))-.49*t*y;
      const Y=y+thrust*(ny*.61+y*.42+1.08*(b-.5))+.49*t*x;
      const Z=z+thrust*(nz*.59+z*.55+g-.5);
      const depth=m[6]*X+m[7]*Y+m[8]*Z;
      const distance=scale*(1+.11*depth*t);
      const px=w*.5+distance*(m[0]*X+m[1]*Y+m[2]*Z+t*(.49*flow+.21));
      const py=w*.5-distance*(m[3]*X+m[4]*Y+m[5]*Z+t*(.65*t+.3*cos(x*4+y*3+5*t)));
      const r=max(.52,w*.00083*(.55+1.18*g*g)*(1-.56*t)*(1+.12*depth));
      const power=min(1,(1-t)*2.1)*(.46+.51*g+.24*sin(19*t+33*a))*(face<-.18?.38:1);
      const red=data[j+7]>.5,hot=g>.95;
      const R=red?255:224,G=red?(hot?158:34+45*a):232,B=red?(hot?95:27+27*a):252;
      const l=max(0,Math.floor(px-r)),u=max(0,Math.floor(py-r));
      for(let v=u;v<=py+r&&v<w;v++)for(let q=l;q<=px+r&&q<w;q++){
        const d=(v-py)**2+(q-px)**2;
        const alpha=power*min(1,max(0,r+.52-sqrt(d)));
        const idx=(v*w+q)*4;
        if(buf[idx+3]>=alpha*255)continue;
        buf[idx]=R;buf[idx+1]=G;buf[idx+2]=B;buf[idx+3]=255*alpha;
      }
    }
    ctx.putImageData(frame,0,0);
  };
}
