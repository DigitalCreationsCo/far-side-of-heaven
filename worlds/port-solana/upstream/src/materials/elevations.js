import * as T from 'three';

// Local reflection geometry for flat street glass. Twelve low-cost slab
// tests against the actual survey leave far and curved glazing on probes.
// Rebuild the list only after travelling a block. Selection is independent
// of the viewing direction, so panning cannot change the reflected scene.
const limit=12;
export function elevations(game){
  const bounds=Array.from({length:limit},()=>new T.Vector4());
  const frames=bounds.map(()=>new T.Vector4());
  const uniforms={
    psStreetBoxes:{value:bounds},psStreetAxes:{value:frames},psStreetCount:{value:0},
    psStreetSun:game.uniforms.uSunDir,psStreetKey:game.uniforms.uSunColor,
    psStreetSky:game.uniforms.uSkyAmbient
  };
  const list=[],scores=new Float32Array(limit),ids=new Uint16Array(limit);
  let lastX=Infinity,lastZ=Infinity,enabled=true;
  function build(towers){
    const skip=new Set(towers.map(p=>p.lot.id));
    function item(p,width,depth,tone){
      const {x,z,rotY,baseY=0}=p,height=p.height??p.h;
      if(!(height>7&&width>3&&depth>3&&Number.isFinite(rotY)))return;
      list.push({x,z,w:width*.5,d:depth*.5,c:Math.cos(rotY),s:Math.sin(rotY),baseY,height,tone});
    }
    for(const p of towers)item(p,p.w*.91,p.d*.94,p.tone);
    for(const f of game.buildings.footprints){
      if(skip.has(f.lotId)||f.height>465)continue;
      item(f,f.w*.96,f.d*.96,6);
    }
  }
  function update(){
    const {x,y,z}=game.camera.position;
    if(!enabled||y>113){
      uniforms.psStreetCount.value=0;
      lastX=Infinity;
      return;
    }
    if((lastX-x)**2+(lastZ-z)**2<17*17)return;
    lastX=x;lastZ=z;
    scores.fill(Infinity);
    let n=0;
    for(let i=0;i<list.length;i++){
      const p=list[i],a=x-p.x,b=z-p.z;
      if(Math.abs(a)>264||Math.abs(b)>264)continue;
      const u=Math.max(0,Math.abs(p.c*a-p.s*b)-p.w);
      const v=Math.max(0,Math.abs(p.s*a+p.c*b)-p.d);
      const score=(u*u+v*v)*(p.tone===6?1:.35);
      if(score>=scores[limit-1])continue;
      let j=Math.min(limit-1,n);
      while(j>0&&score<scores[j-1]){
        ids[j]=ids[j-1];scores[j]=scores[j-1];j--;
      }
      scores[j]=score;ids[j]=i;n=Math.min(limit,n+1);
    }
    for(let i=0;i<n;i++){
      const p=list[ids[i]];
      bounds[i].set(p.x,p.z,p.w,p.d);
      frames[i].set(p.c,p.s,p.baseY,p.height);
    }
    uniforms.psStreetCount.value=n;
  }
  return {uniforms,build,update,get enabled(){return enabled;},set enabled(v){enabled=!!v;}};
}

export const reflectedElevation=/* glsl */ `
uniform vec4 psStreetBoxes[12],psStreetAxes[12];
uniform int psStreetCount;
uniform vec3 psStreetSun,psStreetKey,psStreetSky;
void psStreetReflection(vec3 P,vec3 R,float night,float blend,inout vec4 local){
  if(blend<.002||psStreetCount==0)return;
  float closest=238.;
  vec2 uv=vec2(0.);
  vec2 outward=vec2(0.);
  float fade=0.,seed=0.;
  for(int i=0;i<12;i++){
    if(i>=psStreetCount)break;
    vec4 box=psStreetBoxes[i],axis=psStreetAxes[i];
    mat2 turn=mat2(axis.x,axis.y,-axis.y,axis.x);
    vec2 o=turn*(P.xz-box.xy),v=turn*R.xz;
    // Signed entry into the surveyed rectangle. Exclude the receiver's
    // own parcel, parallel misses and any hit above the roof.
    vec2 inv=mix(vec2(-1.),vec2(1.),step(vec2(0.),v))/max(abs(v),vec2(.00001));
    vec2 p=-o*inv,r=box.zw*abs(inv);
    vec2 entry=p-r,exitT=p+r;
    float hit=max(entry.x,entry.y);
    float h=P.y+hit*R.y-axis.z;
    if(hit<=5.||hit>=min(closest,min(exitT.x,exitT.y))||h<0.||h>axis.w)continue;
    vec2 q=o+hit*v;
    bool side=entry.x>entry.y;
    float end=side?box.w-abs(q.y):box.z-abs(q.x);
    vec2 norm=side?vec2(sign(q.x),0.):vec2(0.,sign(q.y));
    outward=norm*turn;
    uv=vec2(side?q.y:-q.x,h);
    seed=fract(dot(box.xy,vec2(.07821,.1937)));
    fade=smoothstep(0.,1.2,min(end,axis.w-h))*smoothstep(5.,12.,hit);
    closest=hit;
  }
  if(fade<=0.)return;
  // Keep the probe's broad radiance and put the building's angular
  // detail back at the hit point. A slight blur scales with travel.
  vec2 bay=uv/vec2(2.63,3.75)+vec2(seed,.1);
  vec2 m=abs(fract(bay+.5)-.5)*vec2(2.63,3.75);
  float blur=.043+.00136*closest;
  float floorBand=1.-smoothstep(.13,.32+blur,m.y);
  float bar=1.-smoothstep(.027,.079+blur,m.x);
  float blade=1.-smoothstep(.061,.184+blur,abs(mod(bay.x+2.,4.)-2.)*2.63);
  float stripe=1.-smoothstep(.062,.23+blur,abs(mod(bay.y+2.,4.)-2.)*3.75);
  float frame=clamp(.69*floorBand+.49*bar+.72*blade+.82*stripe,0.,1.);
  vec2 cell=floor(bay);
  float suite=fract(dot(floor(cell*vec2(.39,1.)),vec2(.218,.747))+seed);
  float pane=fract(dot(cell,vec2(.418,.157))+seed);
  float sun=max(.0,dot(outward,psStreetSun.xz));
  vec3 light=psStreetSky*.72+psStreetKey*(.281*sun);
  vec3 sash=mix(vec3(.426,.234,.134),vec3(.49,.55,.548),smoothstep(.28,.55,seed));
  vec3 glazing=mix(vec3(.147,.222,.287)*light,local.rgb,.43*local.a);
  glazing*=.62+.26*suite+.13*pane;
  glazing+=mix(vec3(.61,.337,.158),vec3(.306,.48,.526),step(.916,suite))
      *night*smoothstep(.661,.83,suite)*(.23+.62*pane);
  vec3 detail=mix(glazing,sash*light,frame);
  float strength=blend*fade*(1.-smoothstep(137.,238.,closest));
  local=mix(local,vec4(detail,1.),strength);
}
`;