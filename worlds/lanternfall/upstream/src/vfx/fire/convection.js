const varyings=/* glsl */`
  varying vec3 vEye;
  varying vec3 vWall;
  varying vec4 vParams;
  varying float vRadius;
  const float bound=1.69;
`;

export const vertexShader=/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 bubble;
attribute vec4 plume;
${varyings}
void main(){
  vRadius=bubble.w;
  vEye=-bubble.xyz/vRadius;
  vWall=position*bound;
  vParams=plume;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(bubble.xyz+vWall*vRadius,1.);
  #include <logdepthbuf_vertex>
}`;

export const fragmentShader=/* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform highp sampler3D uCells;
${varyings}
const vec3 sun=vec3(.6804,.4601,-.5704);
const mat3 tumble=mat3(.00,.80,.60, -.80,.36,-.48, -.60,-.48,.64);
vec4 cell(vec3 p) {
  return textureLod(uCells,p,0.)*2.-vec4(1.,1.,1.,1.40);
}

// A rising head, a rolling toroidal skirt and a stretched wake of ash.
// The inverse flow bends the eddies up through the centre and down the rim.
vec3 materialPoint(vec3 p,float age,float roll) {
  p.xz -= vec2(.11,-.065)*p.y*(.7+age);
  float r=length(p.xz);
  float d=r-.62;
  float b=p.y-.14;
  float turnover=roll*exp2(-3.8*(d*d+b*b));
  float c=cos(turnover), s=sin(turnover);
  float radial=c*d-s*b-d;
  p.y+=s*d+c*b-b;
  p.xz*=1.+radial/max(.25,r);
  return p;
}

float mass(vec3 p,float lift) {
  float radial=length(p.xz);
  float head=.97-length((p-vec3(.03,.08,0.))*vec3(1.,1.02,.97));
  float rim=.48-length(vec2(radial-.61,p.y-.21));
  float tail=.40-length(vec3(p.x+.08,(p.y+.47)*(.86-.32*lift),p.z));
  float lee=.55-length((p-vec3(-.68,.47,.19))*vec3(1.16,.94,1.));
  float cap=.61-length((p-vec3(.16,.71,-.13))*vec3(1.03,.88,.9));
  float tongue=.31-length((p-vec3(-.83,-.31,.23))*vec3(.83,1.27,.71));
  return max(max(head,max(mix(head,rim,.84),tail)),max(max(lee,cap),tongue));
}

// The coarse field is re-evaluated towards the key. This gives the ash a
// moving shadow as the hot root rolls into the colder upper lobes.
float obscurance(vec3 p,vec3 origin,float age,float lift) {
  vec3 v=p-vec3(0.,age*.27,0.);
  vec4 n=cell(v*.037+origin);
  vec4 n2=cell(v*.18+origin+n.xyz*.013);
  float shell=mass(p+n.xyz*.28,lift)+.16*n.x+.19*n2.w+.11*n2.y;
  return smoothstep(-.12,.21,shell);
}
float directLight(vec3 p,vec3 origin,float age,float lift,float soot) {
  float q=obscurance(p+.13*sun,origin,age,lift)*.45
         +obscurance(p+.39*sun,origin,age,lift)*.78;
  #if FULL_DETAIL
    q+=obscurance(p+.83*sun,origin,age,lift)*.85;
  #endif
  return exp2(-q*(2.5+soot));
}

vec3 incandescence(float heat) {
  // Soot transitions from deep red to hot golden cores. Preserve separate
  // RGB shoulders for the ACES output and leave pure white to the flash.
  float h=clamp(heat,0.,1.);
  float h2=h*h;
  return vec3(h2*(4.7+5.3*h),h2*h2*(.61+3.76*h),h2*h2*h2*(.037+.84*h));
}
void main(){
  #include <logdepthbuf_fragment>
  vec3 ray=normalize(vWall-vEye);
  float axial=dot(vEye,ray);
  float perpendicular2=dot(cross(vEye,ray),cross(vEye,ray));
  float span2=bound*bound-perpendicular2;
  if(span2<=0.)discard;
  float halfSpan=sqrt(span2);
  float a=max(.0,-axial-halfSpan), b=-axial+halfSpan;
  if(b<=a)discard;
  float ds=(b-a)/float(MC_STEPS);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float start=a+ds*(.12+.76*jitter);
  float age=vParams.x, scale=vParams.w;
  vec3 origin=fract(vParams.y*vec3(53.71,97.13,7.7));
  float lift=smoothstep(.04,1.1,age);
  float roll=1.65*(1.-exp(-age*1.68));
  float decay=.29*smoothstep(.014,.32,age)+.66*smoothstep(.38,1.53,age);
  float power=1.-smoothstep(.34,1.59,age);
  float front=0., left=1.;
  vec3 sum=vec3(0.);
  for(int stepIndex=0;stepIndex<MC_STEPS;stepIndex++){
    float travel=start+float(stepIndex)*ds;
    vec3 p=vEye+ray*travel;
    float r2=dot(p,p);
    if(r2>2.34)continue;
    vec3 q=materialPoint(p,age,roll);
    // Each octave is carried by the larger one, with a small residual slip.
    q.y-=age*.27;
    vec4 n=cell(q*.037+origin);
    vec3 warped=p+n.xyz*.36;
    float shape=mass(warped,lift)+.16*n.x;
    if(shape<-.37) continue;
    vec3 w=q*.18+origin+n.xyz*.013;
    vec4 m=cell(w);
    vec3 curl=tumble*(w*1.98)+m.zxy*.013+age*.027;
    vec4 s=cell(curl);
    vec4 g=cell(tumble*(curl*2.07)+s.yzx*.009-age*.06);
    float grit=.43*g.w+.22*g.y;
    #if FULL_DETAIL
      vec4 fine=cell(curl*4.27+g.yzx*.014+age*.12);
      grit+=.21*fine.w+.11*fine.z;
    #endif
    float foam=m.w+.73*s.w+1.31*grit;
    float d=shape+.206*m.w+.11*m.y+.132*s.w+.059*s.z+.107*grit;
    float rho=smoothstep(-.066,.19,d)*(1.-smoothstep(1.77,2.34,r2));
    if(rho<.002)continue;

    // Heat follows folded filaments as well as depth. Cooler, fuel-starved
    // pockets turn opaque first, breaking up the outline even at ignition.
    float heat=.53+.93*d+.53*n.z+.41*m.r+.17*s.b+.22*foam-decay;
    heat-=.53*max(0.,p.y+.16);
    float ash=smoothstep(-.18,.69,p.y-.31*p.x-.41*n.y+.24*m.g)*smoothstep(.025,.15,age);
    heat-=.32*ash;
    float soot=1.-smoothstep(.09,.63,heat);
    float tau=rho*ds*mix(5.3,13.2,soot)*min(1.,scale);
    float alpha=1.-exp(-tau);
    float visibility=directLight(p,origin,age,lift,soot);
    float edge=pow(max(.0,dot(ray,sun)),5.);
    vec3 fill=mix(vec3(.029,.034,.044),vec3(.089,.119,.16),smoothstep(-1.,.9,p.y));
    vec3 shade=fill+vec3(.46,.381,.292)*visibility*(.73+edge*.84);
    shade*=1.-.72*ash;
    float scatter=power*exp2(-2.6*r2)*(.24+rho*.7);
    shade+=vec3(.51,.105,.015)*scatter*scale*(1.-.85*ash);
    vec3 radiance=mix(shade,shade*.15,1.-soot)+incandescence(heat)*scale*power;
    if(front==0.&&alpha>.012)front=travel;
    sum+=left*alpha*radiance;
    left*=1.-alpha;
    if(left<.009)break;
  }
  float coverage=1.-left;
  if(coverage<.002)discard;

  // Depth-test the leading smoke against the stack and foreground fighter.
  // Using the back of the proxy box would erase the entire volume on impact.
  float z=max(.0001,-(mat3(viewMatrix)*ray).z*(front>0.?front:start)*vRadius);
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    gl_FragDepth=log2(1.+z)*logDepthBufFC*.5;
  #else
    vec4 projected=projectionMatrix*vec4(0.,0.,-z,1.);
    gl_FragDepth=.5+.5*projected.z/projected.w;
  #endif
  gl_FragColor=vec4(sum/max(.0001,coverage),coverage*vParams.z);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <premultiplied_alpha_fragment>
}`;
