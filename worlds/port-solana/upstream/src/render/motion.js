import {Matrix4,Vector4} from 'three';

// Project the visible surface back through its rigid object's previous pose.
// On a re-sorted instanced fleet the same slot can represent a different car
// each frame. Key poses by vehicle identity, never by gl_InstanceID.
const capacity=6,slots=()=>Array.from({length:capacity},()=>new Matrix4());
export function objectMotion(g,uniforms){
  const prev=new WeakMap(),inverse=new Matrix4(),temp=new Vector4();
  const selected=new Array(capacity),distance=new Float32Array(capacity);
  const local=slots(),oldClip=slots(),size=local.map(()=>new Vector4());
  const bounds=local.map(()=>new Vector4());
  const count={value:0},stats={active:0,tracked:0,maxSpeed:0};
  Object.assign(uniforms,{moving:count,toBody:{value:local},lastBody:{value:oldClip},
    bodyHalf:{value:size},bodyRect:{value:bounds}});
  let tick=0;
  function update(vp,old,valid){
    tick++;let n=0;
    count.value=stats.active=0;
    if(g.params.vectors==='0'||!g.vehicles)return;
    const eye=g.camera.position,proj=g.camera.projectionMatrix.elements;
    for(const v of g.vehicles.list){
      if(!v.object?.visible||!v.spec)continue;
      const d=v.position.distanceToSquared(eye);
      if(d>120*120||d<.05)continue;
      const {width,length,height}=v.spec;
      if(!(length>0&&width>0&&height>0))continue;
      temp.set(v.position.x,v.position.y+height*.5,v.position.z,1).applyMatrix4(vp);
      const r=.55*Math.hypot(width,length,height);
      if(temp.w+r<=0||Math.abs(temp.x)>temp.w+r*(1+proj[0])||Math.abs(temp.y)>temp.w+r*(1+proj[5]))continue;
      const key=v.directed?-2:g.player?.vehicle===v?-1:d;
      let i=n;
      while(i>0&&key<distance[i-1])i--;
      if(i===capacity)continue;
      for(let j=Math.min(capacity-1,n);j>i;j--){selected[j]=selected[j-1];distance[j]=distance[j-1]}
      selected[i]=v;distance[i]=key;n=Math.min(n+1,capacity)
    }
    if(!n)return;
    inverse.copy(vp).invert();
    for(let i=0;i<n;i++){
      const v=selected[i],matrix=v.object.matrix;
      let history=prev.get(v);
      if(!history){history={matrix:new Matrix4(),tick:-1};prev.set(v,history)}
      if(valid&&history.tick===tick-1&&!history.matrix.equals(matrix)){
        const k=count.value++,spec=v.spec;
        local[k].copy(matrix).invert().multiply(inverse);
        oldClip[k].multiplyMatrices(old,history.matrix);
        // Wings, undercarriage and glass fit inside the local hull envelope.
        size[k].set(.5*spec.width+.14,.5*spec.height+.28,.5*spec.length+.18,.5*spec.height);
        const b=size[k],r=Math.hypot(b.x,b.y,b.z);
        temp.set(0,b.w,0,1).applyMatrix4(matrix).applyMatrix4(vp);
        const z=Math.max(.001,temp.w),near=Math.max(.001,z-r),x=temp.x/z,y=temp.y/z;
        bounds[k].set(x,y,r*(proj[0]+Math.abs(x))/near,r*(proj[5]+Math.abs(y))/near);
        stats.maxSpeed=Math.max(stats.maxSpeed,Math.abs(v.speed||0))
      }
      history.matrix.copy(matrix);history.tick=tick
    }
    stats.active=count.value;stats.tracked+=count.value
  }
  return {update,stats}
}

export const motionGLSL=`
uniform int moving;
uniform mat4 toBody[6],lastBody[6];
uniform vec4 bodyHalf[6],bodyRect[6];
bool followsBody=false;
vec4 reproject(vec4 clip){
  for(int i=0;i<6;i++){
    if(i>=moving)break;
    vec4 box=bodyRect[i];
    if(any(greaterThan(abs(clip.xy-box.xy),box.zw)))continue;
    vec4 body=toBody[i]*clip;
    vec4 halfSize=bodyHalf[i];
    vec3 p=body.xyz-vec3(0.,halfSize.w*body.w,0.);
    if(all(lessThan(abs(p),halfSize.xyz*body.w))){
      followsBody=true;
      return lastBody[i]*body;
    }
  }
  return reprojection*clip;
}`;
