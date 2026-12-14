// Sample the scene on a moving subpixel lattice but reconstruct on an
// unjittered grid. A texel at the desired centre is weighted more than one
// skimming the neighbouring cell. Panels, landscape, moving traffic and
// distant sky do not have the same transform between successive frames.
export const reconstruct=/*glsl*/`
  vec4 reconstructScene(){
    vec2 sampleUV=uv0-jitter.xy;
    vec2 cell=floor(sampleUV/px);
    vec2 center=(cell+.5)*px;
    vec2 delta=(sampleUV-center)/px;
    vec4 raw=textureLod(mainColor,center,0.);
    float z=textureLod(zBuffer,center,0.).x;
    vec4 clip=toClip(sampleUV,z);
    bool sky=z>=1.,body=raw.a<.39;
    vec4 prev=sky?skyFlow*clip:body?bodyFlow*clip:worldFlow*clip;
    float invW=1./max(.00001,prev.w);
    vec2 old=.5+prev.xy*(.5*invW)+jitter.zw;
    vec4 then=textureLod(accumulated,old,0.);
    vec3 C=raw.rgb;
    vec2 h=vec2(px.x,0.),v=vec2(0.,px.y);
    vec3 N=textureLod(mainColor,center+v,0.).rgb;
    vec3 S=textureLod(mainColor,center-v,0.).rgb;
    vec3 E=textureLod(mainColor,center+h,0.).rgb;
    vec3 W=textureLod(mainColor,center-h,0.).rgb;
    vec3 lower=min(C,min(min(N,S),min(E,W)));
    vec3 upper=max(C,max(max(N,S),max(E,W)));
    vec3 mid=.5*(lower+upper);
    vec3 radius=.523*(upper-lower)+.012;
    float motion=length((old-uv0)/px);
    float near=encodeDepth(prev.z*invW*.5+.5);
    float diff=abs(near-then.a);
    float trust=1.-smoothstep(.004+near*.018,.022+near*.056,diff);
    trust*=sat(min(min(old.x,1.-old.x),min(1.-old.y,old.y))*90.);
    if(body&&carry>.0){
      then.rgb=mix(then.rgb,lacquerHistory(old),.927);
    }else if(raw.a<.95)trust*=.454;
    if(sky)trust*=1.-.86*smoothstep(.03,.16,abs(lum(C-then.rgb)));
    vec3 sampleDiff=then.rgb-mid;
    vec3 scale=abs(sampleDiff)/radius;
    float error=max(max(scale.x,scale.y),scale.z);
    vec3 prior=mid+sampleDiff/max(1.,error);
    trust*=1.-.534*smoothstep(1.452,4.,error);
    float radiusSquared=dot(delta,delta);
    float weight=exp2(-6.23*radiusSquared);
    float history=carry*min(1.17,1.228-.488*weight)*trust;
    history*=1.-.125*smoothstep(2.,16.,motion);
    // Fill an exposed edge immediately with the current bilinear sample.
    // Once there is history, use the actual measured colour of this tap.
    vec3 linear=textureLod(mainColor,sampleUV,0.).rgb;
    vec3 current=mix(linear,C,sat(.23+.56*trust+.23*weight)*smoothstep(.0,.47,carry));
    return vec4(mix(current,prior,history),encodeDepth(z));
  }
`
export function outputExtent(w,h,cssW,cssH,dpr,adaptive){
  if(!adaptive)return [w,h]
  // Hold a stable presentation size on a given display as the shading
  // grid changes. Never try to reconstruct more than 1.53x in one axis.
  const scale=Math.min(1.53,Math.sqrt(1190000/(w*h)),dpr*cssW/w,dpr*cssH/h)
  if(scale<1.089)return [w,h]
  return [Math.round(w*scale),Math.round(h*scale)]
}
