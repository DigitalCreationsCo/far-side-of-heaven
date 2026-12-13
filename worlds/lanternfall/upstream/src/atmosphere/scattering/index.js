import * as THREE from 'three';

// Kilometres. Integrate optical columns to space once for the stellar ray.
// Warp the lower rows to resolve the maritime aerosol layer. Measure zenith
// from the local horizon at each height to keep the shadow edge texel-sharp.
const R=6200, H=100, W=224, N=112;
function opticalColumns(){
  const data = new Uint16Array(W*N*4);
  for(let j=0;j<N;j++){
    const h=H*(j/(N-1))**2, r=R+h;
    const horizon = -Math.sqrt(h*(2*R+h))/r;
    for(let i=0;i<W;i++){
      const mu=horizon+(1-horizon)*(i/(W-1))**2;
      const q=r*mu;
      const distance=Math.sqrt(q*q+(H-h)*(2*R+H+h))-q;
      let rayleigh=0, mie=0, ozone=0;
      const count=100;
      for(let k=0;k<count;k++){
        const t=(k+.5)*distance/count;
        const y=Math.sqrt(r*r+t*(t+2*q))-R;
        rayleigh+=Math.exp(-y/8);
        mie+=Math.exp(-y/1.23);
        ozone+=Math.max(0,1-Math.abs(y-25)/15);
      }
      const p=4*(j*W+i);
      data[p]=THREE.DataUtils.toHalfFloat(rayleigh*distance/count);
      data[p+1]=THREE.DataUtils.toHalfFloat(mie*distance/count);
      data[p+2]=THREE.DataUtils.toHalfFloat(ozone*distance/count);
      data[p+3]=THREE.DataUtils.toHalfFloat(1);
    }
  }
  const lut=new THREE.DataTexture(data,W,N,THREE.RGBAFormat,THREE.HalfFloatType);
  lut.magFilter=lut.minFilter=THREE.LinearFilter;
  lut.needsUpdate=true;
  lut.name='Stellar transmittance columns';
  return lut;
}

const vertexShader = /* glsl */`
  uniform mat4 invP;
  varying vec3 worldRay;
  void main() {
    worldRay=mat3(inverse(viewMatrix))*(invP*vec4(position.xy,1.,1.)).xyz;
    gl_Position=vec4(position.xy,1.,1.);
  }
`;
const fragmentShader = /* glsl */`
  uniform sampler2D columns;
  uniform vec3 origin,sunDir;
  uniform float storm,flash;
  varying vec3 worldRay;
  const float R=6200., H=100.;
  const vec3 rayCoeff=vec3(.005802,.013558,.033100);
  const vec3 ozCoeff=vec3(.000650,.001881,.000085);
  const vec3 solar=vec3(20.8,19.5,17.9);
  vec3 tau(vec3 d,float mie) {return d.x*rayCoeff + (d.y*mie) + d.z*ozCoeff;}
  vec3 transmittance(float h,float mu,float mie){
    float hz=-sqrt(h*(2.*R+h))/(R+h);
    vec2 f=sqrt(clamp(vec2((mu-hz)/(1.-hz),h/H),0.,1.));
    vec2 dims=vec2(${W}.,${N}.);
    vec3 od=texture2D(columns,(.5+f*(dims-1.))/dims).rgb;
    return exp(-tau(od,mie))*smoothstep(-.0092,.0092,mu-hz);
  }
  void main(){
    vec3 rd=normalize(worldRay);
    float r=length(origin),alt=max(.001,r-R), b=dot(origin,rd);
    float topD=b*b+(H-alt)*(2.*R+H+alt);
    if(topD<=0.) discard;
    float leg=sqrt(max(topD,0.));
    float a=max(0.,-b-leg);
    float end=-b+leg;
    if(end<=a) discard;
    float surfD=b*b-alt*(2.*R+alt);
    bool hitGround=b<0. && surfD>=0.;
    if(hitGround) end=-b-sqrt(surfD);
    float cosine=dot(rd,sunDir);
    float phaseR=.0596831*(1.+cosine*cosine);
    float g=.795;
    float phaseM=phaseR*(1.-g*g)*2./(2.+g*g)*pow(max(.038,1.+g*g-2.*g*cosine),-1.5);
    float mie=.006+.007*storm;
    vec3 sumR=vec3(0.),sumM=vec3(0.),tr=vec3(1.);
    float last=a;
    // With a low observer bias bins toward the camera. With a high observer
    // and downward ray bias toward the ground. Chord rays sample both sides.
    float bias=hitGround?-1.:max(0.,1.-smoothstep(0.,24.,alt));
    for(int i=1;i<=N_STEPS;i++){
      float u=float(i)/float(N_STEPS);
      float next=mix(a,end,u+u*(u-1.)*bias);
      float ds=next-last;
      vec3 loc=origin+rd*((last+next)*.5);
      last=next;
      float height=max(0.,length(loc)-R);
      vec3 d=vec3(exp(-height/8.),exp(-height/1.23),max(0.,1.-abs(height-25.)/15.));
      float mu=dot(loc,sunDir)/(R+height);
      vec3 stellar=transmittance(height,mu,mie);
      vec3 dt=tau(d,mie)*ds;
      vec3 kt=exp(-dt);
      vec3 binWeight=tr*(1.-kt)/max(dt,vec3(.000001))*ds;
      // Approximate second bounce from the lit hemisphere under the ray.
      vec3 fill=vec3(.042,.084,.151)*smoothstep(-.18,.32,mu)*exp(-height/20.);
      sumR+=(stellar+fill)*binWeight*d.x;
      sumM+=(stellar+fill*.37)*binWeight*d.y;
      tr*=kt;
      if(tr.r<.003) break;
    }
    vec3 radiance=solar*(sumR*rayCoeff*phaseR+sumM*phaseM*mie*.882);
    float low=1.-smoothstep(2.,29.,alt);
    // Shut out stars in daylight. The far image supplies the disc above the
    // stratosphere and the planet's surface underneath the optical column.
    float daylight=(1.-smoothstep(20.,56.,alt))*smoothstep(-.14,.16,dot(origin/r,sunDir));
    float alpha=1.-dot(tr,vec3(.213,.715,.072));
    float disc=1.-smoothstep(.0089,.0095,length(rd-sunDir));
    if(!hitGround){
      alpha=mix(alpha,1.,daylight);
      radiance+=solar*4.7*disc*tr*daylight;
      radiance+=vec3(.0018,.003,.013)*daylight;
    }else{
      float ocean=1.-smoothstep(3.,11.,alt);
      radiance+=vec3(.016,.17,.21)*tr*ocean;
      alpha=mix(alpha,1.,ocean);
    }
    float cover=low*storm;
    radiance=mix(radiance,vec3(.106,.186,.30)+flash*vec3(.17,.28,.45),cover*.69);
    alpha=mix(alpha,1.,cover*.69);
    // Match the long tangential path at the edge of the local ocean.
    float lowMist = (1.-smoothstep(1.,4.,alt))*(1.-smoothstep(.002,.105,abs(rd.y+sqrt(2.*alt/R))));
    vec3 seaAir = mix(vec3(.72,.947,1.14),vec3(.106,.186,.30),storm*.69);
    radiance = mix(radiance,seaAir,lowMist);
    alpha = mix(alpha,1.,lowMist);
    float handoff=1.-smoothstep(23.,60.,alt);
    gl_FragColor=vec4(radiance/max(alpha,.00001),clamp(alpha,0.,1.)*handoff);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
export function createScattering(ctx){
  const u={
    columns:{value:opticalColumns()},invP:{value:new THREE.Matrix4()},origin:{value:new THREE.Vector3(0,R,0)},
    sunDir:{value:new THREE.Vector3(.68,.46,-.57).normalize()},storm:{value:0},flash:{value:0}
  };
  const geom=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const object=new THREE.Mesh(geom,new THREE.ShaderMaterial({
    name:'Molecular and aerosol scattering',uniforms:u,vertexShader,fragmentShader,
    defines:{N_STEPS:ctx.quality==='final'?20:12},
    transparent:true,depthTest:true,depthWrite:false
  }));
  object.name='Spherical atmosphere'; object.renderOrder=-1000; object.frustumCulled=false;
  object.onBeforeRender=(_,__,cam)=>u.invP.value.copy(cam.projectionMatrixInverse);
  function update(s){
    object.visible=s.altitude<60000;
    u.origin.value.set(s.cameraPos.x*.001,R+s.altitude*.001,s.cameraPos.z*.001);
    u.sunDir.value.copy(s.sunDir);
    u.storm.value=s.storm; u.flash.value=s.flash;
  }
  // Diffuse hemispheric probe. No renderer readback needed by the sea and
  // distant forests, or when Film samples the sky for ambient illumination.
  function skyColor(dir){
    const h=Math.max(0,u.origin.value.length()-R);
    const mu=THREE.MathUtils.clamp(dir.dot(u.sunDir.value),-1,1);
    const day=THREE.MathUtils.smoothstep(u.sunDir.value.y,-.14,.16);
    const tangent=dir.y+Math.sqrt(2*h/R);
    const haze=Math.exp(-4.5*Math.abs(tangent)-h/22);
    const col=new THREE.Color(.069,.193,.441).multiplyScalar(Math.exp(-h/8)).lerp(new THREE.Color(.72,.947,1.14),haze);
    col.multiplyScalar(day*(1+.4*mu*mu));
    col.lerp(new THREE.Color(.106,.186,.30).multiplyScalar(1+u.flash.value*1.6),u.storm.value*.69*(1-THREE.MathUtils.smoothstep(h,2,29)));
    return col;
  }
  return {object,update,skyColor};
}