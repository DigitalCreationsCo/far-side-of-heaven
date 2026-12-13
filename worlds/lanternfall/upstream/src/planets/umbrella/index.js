// A fan of ballistic trajectories. All distances are in metres, not scene units.
// The sheets sample launch angle, azimuth and true anomaly. Their density
// patterns travel in time of flight, including the deceleration at the apex.
const g = 1.8;
const tau = Math.PI * 2;

function orbit(R, top, speed) {
  const u = R / (R + top);
  const radial = Math.sqrt(2*g*top*u - speed*speed*(1-u*u));
  const sweep = Math.atan2(radial*speed, g*R-speed*speed);
  // The orbit has its apoapsis at the specified height. The other apsis
  // lies inside the moon, so only the arc between surface crossings is used.
  const e = 1 - speed*speed / (g*(R+top));
  const a = (R+top) / (1+e);
  const n = Math.sqrt(g*R*R / (a*a*a));
  const E = Math.acos((R/a-1)/e);
  const limit = E + e*Math.sin(E);
  return {sweep,e,a,n,limit,E};
}

function emitters(T, R, random, high) {
  const origin = new T.Vector3(0,R,-900);
  // The far plume sits on the basalt-filled patera near the eastern limb.
  const rim = new T.Vector3(1071.473,416.666,-1398.011).setLength(R);
  const axes = [origin, rim];
  const sheets = high ? 16 : 10;
  const arcs = high ? 56 : 38;
  const meridians = high ? 160 : 96;
  const count = (arcs+1)*(meridians+1)*sheets*2;
  const xyz = new Float32Array(count*3), path = new Float32Array(count*4);
  const veil = new Float32Array(count*2);
  const indices = new Uint32Array(2*arcs*meridians*sheets*6);
  const dustCount = high ? 14400 : 6400;
  const apex = new Float32Array(dustCount*3), tangent = new Float32Array(dustCount*3);
  const elements = new Float32Array(dustCount*4), initial = new Float32Array(dustCount*2);
  let i=0, j=0, k=0;
  const axis = new T.Vector3(), side = new T.Vector3();
  const heading = new T.Vector3();
  for (let v=0; v<2; ++v) {
    const base=axes[v];
    const polar=base.clone().normalize();
    const east=new T.Vector3().crossVectors(polar,new T.Vector3(0,0,1)).normalize();
    const south=new T.Vector3().crossVectors(east,polar);
    const energy = v===0 ? 300000 : 211000;
    const phase = random()*tau;
    const R0=base.length();
    // Coherent changes in fracture width vary the outflow by azimuth.
    // Stronger lateral launches spend a larger fraction of the energy
    // spreading the canopy, producing the dilute falling skirt beneath it.
    function flow(phi, r, ripple) {
      const direction=phi+phase;
      const jet=0.59+0.23*Math.cos(direction*3+Math.sin(direction*4))
        +.16*Math.sin(direction*7+.4)+.13*Math.sin(direction*14+r*3)
        +.08*Math.sin(direction*23+r*6);
      const spread=1+.105*Math.sin(direction*3)+.056*Math.cos(direction*7+r*3)
        +.021*Math.sin(direction*13+r*8);
      const speed=(4+531*r)*spread*Math.sqrt(energy/300000);
      // The nearly vertical trajectories converge over the vent. Azimuthal
      // scatter is proportional to the transverse speed and strongest far out.
      const warp=.988+r*(-.103+.079*Math.cos(direction*2)+.033*Math.cos(direction*4+1.1)
        +.017*Math.sin(direction*9+r*4));
      const h=energy*(r===0?1:Math.min(1,warp*(1-.49*r*r)+ripple*(.38+r)));
      const o=orbit(R0,h,speed);
      heading.copy(east).multiplyScalar(Math.cos(phi)).addScaledVector(south,Math.sin(phi));
      axis.copy(polar).multiplyScalar(Math.cos(o.sweep)).addScaledVector(heading,Math.sin(o.sweep));
      side.copy(heading).multiplyScalar(Math.cos(o.sweep)).addScaledVector(polar,-Math.sin(o.sweep));
      return {o,jet};
    }
    for (let layer=0;layer<sheets;++layer) {
      const r=layer/(sheets-1);
      const seedAngle=random()*tau;
      const heightBias=(random()-.5)*.078;
      for (let row=0;row<=meridians;++row) {
        const phi=tau*row/meridians;
        const {o,jet}=flow(phi,r,heightBias+.013*Math.sin(seedAngle+10*phi));
        const {e,a,n,limit}=o;
        const width=a*Math.sqrt(1-e*e);
        const strength=(v===0?1:.82)*(16/sheets)*(.4+jet*jet*1.3);
        for (let s=0;s<=arcs;++s) {
          const E=o.E*(2*s/arcs-1);
          const t=(E+e*Math.sin(E)+limit)/n;
          const x=a*(e+Math.cos(E)), y=width*Math.sin(E);
          xyz[3*i]=x*axis.x+y*side.x;
          xyz[3*i+1]=x*axis.y+y*side.y;
          xyz[3*i+2]=x*axis.z+y*side.z;
          path[4*i]=row/meridians;
          path[4*i+1]=t;
          path[4*i+2]=s/arcs;
          path[4*i+3]=r;
          veil[2*i]=strength;
          veil[2*i+1]=seedAngle;
          if(row<meridians && s<arcs) {
            const b=i+arcs+1;
            indices[j++]=i; indices[j++]=b; indices[j++]=b+1;
            indices[j++]=i; indices[j++]=b+1; indices[j++]=i+1;
          }
          ++i;
        }
      }
    }
    // Resolved clusters follow independent orbits between the density sheets.
    for (let p=0;p<dustCount/2;++p,++k) {
      const {o}=flow(random()*tau,random(),.13*(random()-.55));
      axis.toArray(apex,k*3);
      side.toArray(tangent,k*3);
      elements[4*k]=o.a;
      elements[4*k+1]=o.e;
      elements[4*k+2]=o.limit;
      elements[4*k+3]=o.n;
      initial[2*k]=random(); initial[2*k+1]=random();
    }
  }
  const skin=new T.BufferGeometry(), grains=new T.BufferGeometry();
  const attr=(array,size)=>new T.BufferAttribute(array,size);
  skin.setAttribute('position',attr(xyz,3));
  skin.setAttribute('path',attr(path,4));
  skin.setAttribute('veil',attr(veil,2));
  skin.setIndex(attr(indices,1));
  // In the ring shots an entire plume is only a few pixels wide. Keep all
  // launch directions in depth, but decimate the trajectory tessellation.
  const stride=high?4:2;
  const small=new Uint32Array(indices.length/(stride*stride));
  let q=0;
  for(let layer=0;layer<2*sheets;++layer){
    const start=layer*(arcs+1)*(meridians+1);
    for(let az=0;az<meridians;az+=stride){
      for(let s=0;s<arcs;s+=stride){
        const a=start+az*(arcs+1)+s, b=a+(arcs+1)*stride;
        small[q++]=a; small[q++]=b; small[q++]=b+stride;
        small[q++]=a; small[q++]=b+stride; small[q++]=a+stride;
      }
    }
  }
  grains.setAttribute('position',attr(apex,3));
  grains.setAttribute('along',attr(tangent,3));
  grains.setAttribute('orbitData',attr(elements,4));
  grains.setAttribute('epoch',attr(initial,2));
  skin.boundingSphere=new T.Sphere(new T.Vector3(),R+300100);
  grains.boundingSphere=skin.boundingSphere.clone();
  return {skin,grains,farIndex:attr(small,1)};
}

const vertexShader=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 path;
  attribute vec2 veil;
  varying vec4 trajectory;
  varying vec2 profile;
  varying vec3 eye,offset;
  void main(){
    trajectory=path;
    profile=veil;
    vec4 w=modelMatrix*vec4(position,1.);
    eye=cameraPosition-w.xyz;
    offset=mat3(modelMatrix)*position;
    gl_Position=projectionMatrix*viewMatrix*w;
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D flux;
  uniform float elapsed,R;
  uniform vec3 sunlight;
  varying vec4 trajectory;
  varying vec2 profile;
  varying vec3 eye,offset;
  void main(){
    #include <logdepthbuf_fragment>
    float height=length(offset)-R;
    vec3 v=normalize(eye);
    float layer=trajectory.w;
    float a=trajectory.x;
    float u=trajectory.z;
    float age=trajectory.y-elapsed;
    // Azimuth wraps exactly at the seam. Time runs along the trajectories
    // so the fast ascending spray and slow glinting arch have distinct rates.
    vec4 broad=texture2D(flux,vec2(a,.000036*age)+vec2(.0,.054*layer));
    vec4 ripples=texture2D(flux,vec2(a*2.,.000197*age)+.022*broad.ba+profile.y);
    vec4 laces=texture2D(flux,vec2(a*7.,.00043*age)+.008*ripples.rb+.07*layer);
    vec4 fine=texture2D(flux,vec2(a*19.,.0026*age)+.019*laces.rg);
    float stream=broad.r*.33+ripples.g*.32+laces.b*.23+fine.r*.12;
    float streak=.18+1.93*smoothstep(.32,.72,stream);
    float corona=exp(-49.*(u-.5)*(u-.5));
    float ascent=exp(-7.*u);
    vec3 crossSection=cross(dFdx(offset),dFdy(offset));
    float slant=abs(dot(normalize(crossSection+1.e-9*offset),v));
    float pathLength=inversesqrt(.058+slant*slant);
    float column=(.015+.062*ascent)*(.79+.25*layer)*(1.-.72*corona);
    float curtain=1.-smoothstep(.91,1.,u);
    float low=smoothstep(1450.,7900.,height)*smoothstep(1200.,4500.,length(eye));
    // From inside the rising column the individual sheets would collapse
    // onto one line of sight. The dispersed grain volume dominates there.
    float above=dot(v,normalize(offset));
    float offAxis=1.-.93*smoothstep(.49,.93,above);
    float density=profile.x*pathLength*column*streak*low*curtain*offAxis;
    // Finite disk eclipse. The cyan cast is stronger for the fine grains
    // aloft, while large crystals and warm reflected light color the stem.
    float approach=max(0.,-dot(offset,sunlight));
    float impact=length(offset+sunlight*approach)-R;
    float lit=smoothstep(-.0092*approach-25.,.0092*approach+25.,impact);
    float forward=clamp(dot(-v,sunlight),-1.,1.);
    float scatter=.58+.23*forward*forward+.25/pow(max(.125,1.42-1.29*forward),1.5);
    vec3 frost=mix(vec3(.99,.772,.53),vec3(.334,.696,1.175),
                   smoothstep(10000.,97000.,height));
    frost=mix(frost,vec3(.88,.91,1.03),.39*ripples.z+.24*corona);
    vec3 light=frost*(scatter*lit*(1.16-.14*layer)+vec3(.06,.093,.15));
    light+=vec3(.72,.12,.021)*exp(-height*.000053)*ascent;
    gl_FragColor=vec4(light,1.-exp(-max(0.,density)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const grainVS=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 along;
  attribute vec4 orbitData;
  attribute vec2 epoch;
  uniform float elapsed,R;
  uniform vec3 sunlight;
  #ifdef SPREAD
    uniform float bufferH,weight;
  #endif
  varying vec4 glint;
  void main(){
    float a=orbitData.x,e=orbitData.y,limit=orbitData.z,n=orbitData.w;
    float mean=(fract(epoch.x+elapsed*n/(2.*limit))*2.-1.)*limit;
    float E=mean/(1.+e);
    for(int j=0;j<3;++j) E-=(E+e*sin(E)-mean)/(1.+e*cos(E));
    vec3 p=a*((cos(E)+e)*position+sqrt(1.-e*e)*sin(E)*along);
    vec4 w=modelMatrix*vec4(p,1.);
    vec3 d=w.xyz-cameraPosition;
    float range=length(d);
    float strength=smoothstep(2000.,18000.,range)*(1.-smoothstep(450000.,3900000.,range));
    strength*=smoothstep(2400.,23000.,length(p)-R);
    vec3 offset=mat3(modelMatrix)*p;
    float impact=length(offset+sunlight*max(0.,-dot(offset,sunlight)))-R;
    strength*=.12+.88*smoothstep(-17000.,17000.,impact);
    float flicker=.5+.5*cos(dot(normalize(d),along)*38.+epoch.y*475.+elapsed*(.66+1.63*epoch.y));
    float peak=pow(flicker,21.);
    vec4 mv=viewMatrix*w;
    gl_Position=projectionMatrix*mv;
    #ifdef SPREAD
      // Each unresolved cloudlet represents a distribution of velocities.
      // Its dispersion grows with flight time. Project the physical radius
      // and conserve flux as the footprint shrinks to a single pixel.
      float age=(mean+limit)/n;
      float radius=4900.+age*(16.+epoch.y*10.);
      float projected=bufferH*projectionMatrix[1][1]*radius/max(1.,-mv.z);
      gl_PointSize=clamp(projected,1.,100.);
      float fluxFactor=min(1.,projected*projected)*(1.-smoothstep(81.,280.,projected));
      float height=length(p)-R;
      float halo=smoothstep(3100.,79000.,height);
      float fall=1.-smoothstep(.61,1.,mean/limit);
      float visible=smoothstep(5000.,26000.,height)*fall*(.13+.87*smoothstep(-17000.,17000.,impact));
      float density=(.015+.025*halo)*weight*fluxFactor*visible;
      float fwd=max(0.,dot(normalize(d),sunlight));
      vec3 frost=mix(vec3(.83,.68,.47),vec3(.44,.69,.99),halo);
      glint=vec4(frost*(.9+.89*pow(fwd,5.)),density);
    #else
      glint=vec4(vec3(.52,.72,1.)*(.42+4.8*peak),strength*(.13+.68*epoch.y*epoch.y));
      gl_PointSize=clamp((.83+peak*.64)*sqrt(840000./max(2000.,range)),1.,3.7);
    #endif
    #include <logdepthbuf_vertex>
  }
`;
const grainFS=/* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec4 glint;
  void main(){
    #include <logdepthbuf_fragment>
    vec2 p=2.*gl_PointCoord-1.;
    gl_FragColor=vec4(glint.rgb,glint.a*max(0.,exp(-dot(p,p)*3.9)-.02025));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeUmbrella({THREE:T,quality,seed=73193,sun,radius}) {
  let state=(seed^0x73345ab1)>>>0;
  const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
  const object=new T.Group();
  const {skin,grains,farIndex}=emitters(T,radius,random,quality==='final');
  const detailIndex=skin.index;
  const values=Uint8Array.from({length:256*256*4},()=>random()*256);
  const noise=new T.DataTexture(values,256,256);
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  noise.minFilter=T.LinearMipmapLinearFilter;
  noise.magFilter=T.LinearFilter;
  noise.generateMipmaps=true;
  noise.needsUpdate=true;
  const uniforms={
    elapsed:{value:0}, R:{value:radius}, sunlight:{value:sun}, flux:{value:noise}
  };
  object.name='Sulphur dioxide umbrella plumes';
  const sheets=new T.Mesh(skin,new T.ShaderMaterial({
    name:'Ballistic dust curtains',uniforms,vertexShader,fragmentShader,
    transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true
  }));
  const dust=new T.Points(grains,new T.ShaderMaterial({
    name:'Entrained ice crystals',uniforms,vertexShader:grainVS,fragmentShader:grainFS,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false
  }));
  const mist=new T.Points(grains,new T.ShaderMaterial({
    name:'Velocity dispersion of plume fines',
    uniforms:{...uniforms,bufferH:{value:1350},weight:{value:quality==='final'?1:2.25}},
    defines:{SPREAD:1},vertexShader:grainVS,fragmentShader:grainFS,
    transparent:true,depthWrite:false
  }));
  const size=new T.Vector2();
  mist.onBeforeRender=renderer=>{
    mist.material.uniforms.bufferH.value=renderer.getDrawingBufferSize(size).y;
  };
  sheets.renderOrder=4;
  mist.renderOrder=5;
  dust.renderOrder=6;
  object.add(sheets,mist,dust);
  return {object,update(t,cameraPos) {
    // Time is continuous at the film loop. The far side of the cut is
    // occupied by the ocean world, where the plumes are out of view.
    uniforms.elapsed.value=((t%48+72)%48)-24;
    const distance=object.position.length();
    skin.setIndex(distance>radius*14?farIndex:detailIndex);
    dust.visible=distance<radius+4300000;
    mist.visible=distance<radius*14;
  }};
}
