import {Color,DataTexture,FloatType,RGBAFormat,Vector3,PointLight,SpotLight} from 'three';

// 256² cells of 16 m, 4 RGBA index texels per cell. Each candidate points to
// a contiguous three-texel HDR record. A range sign bit marks powered fixtures.
const width=1024,offset=256*256*4;
export const fixtureGLSL=`
uniform highp sampler2D psFixtures;
uniform float psLightNight;
uniform bool psFixturesOn;
uniform int psFixtureBlocks;
vec4 psFetch(int i){return texelFetch(psFixtures,ivec2(i&1023,i>>10),0);}
vec3 psLocalLighting(vec3 w,vec3 n,float rough,out vec3 spec){
  spec=vec3(0.);
  if(!psFixturesOn)return vec3(0.);
  ivec2 cell=ivec2(floor(w.xz/16.))+128;
  if(any(lessThan(cell,ivec2(0)))||any(greaterThan(cell,ivec2(255))))return vec3(0.);
  int addr=(cell.y*256+cell.x)*4;
  vec3 result=vec3(0.);
  bool omni=dot(n,n)<.1;
  vec3 viewDir=normalize(cameraPosition-w);
  float alpha=max(.007,rough*rough);
  float a2=alpha*alpha;
  for(int block=0;block<psFixtureBlocks;block++){
    ivec4 ids=ivec4(psFetch(addr+block));
    for(int j=0;j<4;j++){
      int id=ids[j];if(id==0)return result;
      vec4 pr=psFetch(id);
      vec3 delta=pr.xyz-w;
      float d2=dot(delta,delta);
      float ratio=d2/(pr.w*pr.w);
      if(ratio>=1.)continue;
      vec3 dir=delta*inversesqrt(max(.0001,d2));
      float f=omni?1.:max(0.,dot(dir,n));
      float edge=1.-ratio*ratio;
      f*=edge*edge/max(d2,.19);
      if(pr.w<0.)f*=psLightNight;
      vec4 col=psFetch(id+1);
      if(col.w>=-1.){
        vec4 beam=psFetch(id+2);
        f*=smoothstep(col.w,beam.w,dot(-dir,beam.xyz));
      }
      result+=col.xyz*f;
      if(!omni&&rough<.72&&f>.0001){
        vec3 h=normalize(dir+viewDir);
        float nh=max(dot(h,n),0.);
        float nv=max(.04,dot(n,viewDir));
        float nl=max(.04,dot(n,dir));
        float fresnel=.04+.96*pow(1.-clamp(dot(viewDir,h),0.,1.),5.);
        float denom=1.+(a2-1.)*nh*nh;
        float visibility=.5/max(.0001,nl*mix(nv,1.,alpha)+nv*mix(nl,1.,alpha));
        float d=a2/(3.14159*denom*denom);
        spec+=col.xyz*f*min(8.,visibility*fresnel*d);
      }
    }
  }
  return result;
}
vec3 psLightIrradiance(vec3 w,vec3 n){vec3 unused;return psLocalLighting(w,n,1.,unused);}
`;
function asVector(a){return a?.x!=null?new Vector3().copy(a):new Vector3().fromArray(a)}
export function createLights(game){
  const records=new Map(),pool=[];
  const uniforms={psLightNight:game.uniforms.uNight,psFixtures:{value:null},psFixturesOn:{value:false},psFixtureBlocks:{value:0}};
  let serial=0,dirty=true,dayLights=0;
  function rebuild(){
    dirty=false;dayLights=0;
    const height=Math.ceil((offset+records.size*3)/width);
    let tex=uniforms.psFixtures.value;
    if(!tex||height>tex.image.height){
      tex?.dispose();
      tex=new DataTexture(new Float32Array(width*(height+16)*4),width,height+16,RGBAFormat,FloatType);
      tex.name='Port Solana · light cells';
      uniforms.psFixtures.value=tex
    }
    const data=tex.image.data;data.fill(0,0,offset*4);
    const weights=new Float32Array(offset*4);
    // Bound the shader by occupied RGBA blocks. A literal outer bound
    // encourages D3D shader compilation to inline all sixteen light evaluations.
    let next=offset,occupied=0;
    for(const l of records.values()){
      const {x,y,z}=asVector(l.position),r=Math.max(l.range||12,.01);
      const color=new Color(l.color??0xfff0dc).multiplyScalar(l.intensity??1);
      const cone=l.spot,angle=cone?.angle??Math.PI/3;
      const dir=asVector(cone?.direction??[0,-1,0]).normalize();
      const outside=cone?Math.cos(angle):-2;
      const inside=Math.max(outside+.00001,Math.cos(angle*(1-(cone?.penumbra??.2))));
      data.set([x,y,z,l.nightOnly?-r:r,color.r,color.g,color.b,outside,dir.x,dir.y,dir.z,inside],next*4);
      if(!l.nightOnly)dayLights++;
      for(let j=Math.max(0,128+Math.floor((z-r)/16));j<=Math.min(255,128+Math.floor((z+r)/16));j++)
      for(let i=Math.max(0,128+Math.floor((x-r)/16));i<=Math.min(255,128+Math.floor((x+r)/16));i++){
        const base=(j*256+i)*16;
        const dx=(i-127.5)*16-x,dz=(j-127.5)*16-z;
        let score=(l.intensity??1)/(1+dx*dx+dz*dz+Math.min(100,y*y)),id=next;
        for(let n=base;n<base+16;n++){
          if(!data[n]){data[n]=id;weights[n]=score;occupied=Math.max(occupied,n-base+1);break}
          if(score<=weights[n])continue;
          const old=data[n],oldScore=weights[n];data[n]=id;weights[n]=score;id=old;score=oldScore
        }
      }
      next+=3
    }
    uniforms.psFixtureBlocks.value=Math.ceil(occupied/4);
    tex.needsUpdate=true
  }
  function create(spot){
    const light=spot?new SpotLight(0xffffff,0,1):new PointLight(0xffffff,0,1);
    game.scene.add(light);if(spot)game.scene.add(light.target);
    const slot={light,spot,used:false};
    pool.push(slot);return slot
  }
  return {
    glsl:fixtureGLSL,uniforms,
    get size(){return records.size},
    reserve(spot,count){
      let have=pool.filter(p=>p.spot===spot).length;
      while(have++<count&&pool.length<12)create(spot)
    },
    addStatic(info){dirty=true;records.set(++serial,info);return serial},
    removeStatic(id){if(records.delete(id))dirty=true},
    acquireDynamic(priorityFn,kind='point'){
      const spot=(kind?.type??kind)==='spot'||!!kind?.spot||priorityFn?.type==='spot';
      let slot=pool.find(s=>s.spot===spot&&!s.used);
      if(!slot){
        if(pool.length===12){
          const spare=pool.find(s=>!s.used);if(!spare)return null;
          spare.light.removeFromParent();spare.light.target?.removeFromParent();pool.splice(pool.indexOf(spare),1)
        }
        slot=create(spot)
      }
      const {light}=slot;
      light.color.set(0xffffff);light.intensity=0;light.distance=0;light.decay=2;light.visible=true;
      if(spot){light.angle=Math.PI/3;light.penumbra=0}
      slot.used=true;slot.priorityFn=priorityFn;
      let active=true;
      return {light,release(){
        if(!active)return;
        active=slot.used=false;slot.priorityFn=null;
        light.intensity=0;light.distance=.001;light.visible=true;
        if(light.parent!==game.scene)game.scene.add(light);
        if(spot&&light.target.parent!==game.scene)game.scene.add(light.target)
      }}
    },
    update(){
      if(dirty)rebuild();
      uniforms.psFixturesOn.value=records.size>0&&(dayLights>0||game.uniforms.uNight.value>.001)
    }
  }
}
