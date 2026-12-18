import {Vector4} from 'three';

// Feed the six closest planted beds to both the glazing and the adjacent
// sill material. Selection is in world space and only changes after travel.
// No new surface maps or per-building draw state.
const capacity=6,cell=48;
export function beds(game){
  const sites=new Map(),centres=[],axes=[];
  const next=Array(capacity),costs=new Float32Array(capacity);
  const count={value:0};
  let lx=Infinity,ly=Infinity,lz=Infinity;
  for(let i=0;i<capacity;i++){centres.push(new Vector4());axes.push(new Vector4());}
  const key=(x,z)=>Math.floor(x/cell)+256*Math.floor(z/cell);
  function build(){
    for(const group of [game.buildings?.skyGardens,game.buildings?.gardens]){
      for(const p of group??[]){
        const radius=4+(p.width??1)*.5;
        for(let i=Math.floor((p.x-radius)/cell);i<=Math.floor((p.x+radius)/cell);i++)
        for(let j=Math.floor((p.z-radius)/cell);j<=Math.floor((p.z+radius)/cell);j++){
          const id=i+256*j;
          if(!sites.has(id))sites.set(id,[]);
          sites.get(id).push(p);
        }
      }
    }
    update();
  }
  function update(){
    const {x,y,z}=game.camera.position;
    if((x-lx)**2+(y-ly)**2+(z-lz)**2<36)return;
    lx=x;ly=y;lz=z;costs.fill(Infinity);next.fill(null);
    let used=0;
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){
      const bucket=sites.get(key(x+i*cell,z+j*cell));
      if(!bucket)continue;
      for(const p of bucket){
        if(Math.abs(y-p.y)>35)continue;
        const dx=x-p.x,dz=z-p.z,nx=p.nx??0,nz=p.nz??1;
        const a=Math.max(0,Math.abs(dx*nz-dz*nx)-(p.width??1)*.5);
        const b=Math.max(0,Math.abs(dx*nx+dz*nz)-(p.depth??1)*.5);
        const cost=a*a+b*b+(y-p.y)**2;
        if(cost>1225||cost>=costs[capacity-1]||next.includes(p))continue;
        let at=Math.min(used,capacity-1);
        while(at>0&&cost<costs[at-1]){
          costs[at]=costs[at-1];next[at]=next[at-1];at--;
        }
        costs[at]=cost;next[at]=p;used=Math.min(used+1,capacity);
      }
    }
    for(let i=0;i<used;i++){
      const p=next[i];
      centres[i].set(p.x,p.y,p.z,(p.width??1)*.5);
      axes[i].set(p.nx??0,p.nz??1,(p.depth??1)*.5,p.width?2.2:3.1);
    }
    count.value=used;
  }
  const remove=game.events.on('ready',build);
  return {update,uniforms:{psBedOrigin:{value:centres},psBedPlane:{value:axes},psBedCount:count},
    dispose(){remove();sites.clear();}};
}

export const deposits=/* glsl */ `
uniform vec4 psBedOrigin[6],psBedPlane[6];
uniform int psBedCount;
float psPlanted(vec3 P){
  float fade=1.-smoothstep(11.,24.,length(P-cameraPosition));
  if(fade<=.0)return 0.;
  float exposure=0.;
  for(int i=0;i<6;i++){
    if(i>=psBedCount)break;
    vec4 bed=psBedOrigin[i],plane=psBedPlane[i];
    vec3 v=P-bed.xyz;
    vec2 q=abs(vec2(dot(v.xz,plane.yx*vec2(1.,-1.)),dot(v.xz,plane.xy)));
    vec2 outside=max(vec2(.0),q-vec2(bed.w,plane.z));
    float runoff=1.-smoothstep(.26,plane.w,abs(v.y+.31));
    exposure=max(exposure,runoff*(1.-smoothstep(.26,3.6,length(outside))));
  }
  return exposure*fade;
}
// Capillary deposit on the top face of ceramic returns and exposed bronze.
// Salt follows the bay wind and falls with elevation above the spray line.
float psBrine(vec3 P,vec3 N){
  float wind=P.x<810.?smoothstep(280.,514.,P.x)*N.x:
    (P.x<1050.?-(1.-smoothstep(905.,1031.,P.x))*N.x:smoothstep(1050.,1198.,P.x)*N.x);
  return max(0.,wind)*(1.-smoothstep(3.,25.,P.y));
}
void psLedge(vec3 P,vec3 N,float footprint,inout vec3 colour,inout float gloss){
  float localWeight=psExposureWear*(1.-smoothstep(.023,.129,footprint));
  if(localWeight<=0.)return;
  float horizontal=smoothstep(.64,.97,N.y);
  float grain=psFNoise((P.xz+P.y*.82)*8.63);
  float broad=psFNoise((P.xz+P.y*.42)*.88);
  float grit=localWeight*horizontal*(.044+.111*grain+.044*broad);
  float salt=localWeight*psBrine(P,N)*smoothstep(.53,.91,.47*grain+.53*broad);
  float green=localWeight*psPlanted(P)*(.18+.82*max(0.,-N.z))*smoothstep(.38,.84,.57*grain+.43*broad);
  colour=mix(colour,vec3(.516,.422,.291),grit);
  colour=mix(colour,vec3(.76,.708,.579),.131*salt);
  colour=mix(colour,vec3(.069,.074,.027),.23*green);
  gloss=min(1.,gloss+.82*grit+.143*salt+.182*green);
}
`;
