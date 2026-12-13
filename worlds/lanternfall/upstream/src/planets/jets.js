import {random} from './layout.js';

// Below 10 km the dusty jets are optically thick. Integrate scattering through
// a conical volume, using the rays from the throat as material coordinates.
// The high-altitude canopy is a separate ballistic shell.
export function makeJets({THREE:T,quality,seed,sun,vents}){
  const rng=random(seed^0x358ca);
  const object=new T.Group();
  object.name='Frost and silicate jets';
  const data=new Uint8Array(64**3*4);
  for(let i=0;i<data.length;i++)data[i]=rng()*256;
  const lookup=new T.Data3DTexture(data,64,64,64);
  lookup.format=T.RGBAFormat;
  lookup.magFilter=lookup.minFilter=T.LinearFilter;
  lookup.wrapR=lookup.wrapS=lookup.wrapT=T.RepeatWrapping;
  lookup.needsUpdate=true;
  const time={value:0};
  const material=new T.ShaderMaterial({
    side:T.BackSide,transparent:true,depthWrite:false,
    uniforms:{clock:time, source:{value:sun},gas:{value:lookup}},
    defines:{SAMPLES:quality==='final'?24:15},
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 ori,ray;
      varying float seed;
      void main(){
        ori=cameraPosition-modelMatrix[3].xyz;
        ray=position-ori;
        seed=fract(modelMatrix[3].x*.173)*53.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:/* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float clock;
      uniform highp sampler3D gas;
      uniform vec3 source;
      varying vec3 ori,ray;
      varying float seed;
      vec4 noise3(vec3 p){return texture(gas,p*(1./64.))-.5;}
      void main(){
        // Clip the interval analytically against both throat and nozzle exit.
        vec3 d=normalize(ray);
        const float spread=.221;
        float nozzle=27.+ori.y*spread;
        float a=dot(d.xz,d.xz)-d.y*d.y*spread*spread;
        float b=dot(ori.xz,d.xz)-d.y*spread*nozzle;
        float c=dot(ori.xz,ori.xz)-nozzle*nozzle;
        float delta=b*b-a*c;
        if(delta<=0.)discard;
        vec2 ts=(-b+vec2(-1.,1.)*sqrt(delta))/a;
        vec2 cap=(vec2(.1,12000.)-ori.y)/(abs(d.y)<1.e-6?1.e-6:d.y);
        float start=max(min(cap.x,cap.y),0.);
        float end=max(cap.x,cap.y);
        if(a>0.){
          start=max(start,ts.x);end=min(end,ts.y);
        }else if(d.y>0.)start=max(start,ts.x);
        else end=min(end,ts.y);
        if(end<=start)discard;
        float ds=(end-start)/float(SAMPLES);
        float dz=.19+.62*fract(52.982*fract(dot(vec2(.06711,.00584),gl_FragCoord.xy)));
        float first=start;
        float energy=1.;
        vec3 amount=vec3(0.);
        vec2 lean=vec2(sin(seed),cos(seed))*(.14+.175*sin(4.34*seed));
        float phase=.56+.23*dot(source,d)*dot(source,d)+1.31*pow(max(dot(d,source),0.),8.);
        for(int j=0;j<SAMPLES;j++) {
          float t=start+ds*(float(j)+dz);
          vec3 p=ori+t*d;
          float size=27.+p.y*spread;
          vec2 axis=p.xz/size;
          float jet=log(1.+p.y*.009)*2.2;
          vec2 bent=axis-lean*(p.y/(p.y+86.));
          float radius=length(bent);
          // Dilution along diverging streamlines and progressive condensation.
          vec3 f=vec3(bent*3.1,jet-clock*.57)+seed;
          vec4 broad=noise3(f);
          vec4 s=noise3(f*vec3(2.82,2.82,.84)+.57*broad.xyz);
          vec4 cuts=noise3(f*vec3(6.81,6.81,2.37)+.85*s.gba);
          vec4 threads=noise3(f*vec3(22.31,22.31,5.3)+cuts.agr);
          float cone=exp(-5.8*radius*radius)*(1.-smoothstep(.67,1.,length(axis)));
          float streaks=.43+2.04*broad.x+1.99*s.z+1.55*cuts.x+1.21*threads.w;
          float density=cone*max(.008,streaks);
          vec2 split=vec2(cos(seed*4.),sin(seed*4.));
          float duct=length(bent+.26*broad.xy+.12*s.xy+.049*cuts.xy);
          float secondary=length(bent+.23*split+.15*broad.zw+.09*s.zw);
          float shoulder=length(bent-.38*split+.19*s.yw+.077*cuts.xy);
          float ejection=.62+.45*cos(seed+.85*clock-jet*2.4);
          density+=ejection*exp(-57.*duct*duct)+.79*exp(-104.*secondary*secondary)
                  +.62*exp(-96.*shoulder*shoulder);
          density*=1.-smoothstep(.81,1.,length(axis));
          density*=pow(27./size,1.81)*(1.-smoothstep(4100.,12000.,p.y));
          float extinction=1.-exp(-ds*.21*density);
          float bright=smoothstep(-.62,.55,dot(source.xz,axis)*1.18+broad.a*.31+cuts.x*.16);
          vec3 key=mix(vec3(.057,.11,.228),vec3(1.29,1.076,.83),bright);
          vec3 frost=mix(key,vec3(.41,.746,1.04),.13+.26*smoothstep(80.,720.,p.y));
          vec3 flame=vec3(3.25,.623,.105)*exp(-p.y*.028)*(.92+s.a);
          vec3 col=phase*frost+flame;
          amount+=energy*extinction*col;energy*=1.-extinction;
          if(energy>.96)first=t;
          if(energy<.009)break;
        }
        if(energy>.998)discard;
        #include <logdepthbuf_fragment>
        #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
          float z=(viewMatrix*vec4(d,0.)).z;
          gl_FragDepth=log2(1.+max(.001,-first*z))*logDepthBufFC*.5;
        #endif
        gl_FragColor=vec4(amount/max(1.-energy,.0001),1.-energy);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const proxy=new T.CylinderGeometry(2790,29,12000,20,1,false);
  proxy.translate(0,6000,0);
  for(const v of vents){
    const cone=new T.Mesh(proxy,material);
    cone.position.set(v.x,0,v.z);cone.renderOrder=3;
    object.add(cone);
  }
  // A slower secondary population separates into thin, rippled ballistic
  // sheets. Particles are sampled at random ages on each trajectory, so the
  // density rises naturally as the vertical speed approaches zero.
  const N=(quality==='final'?26000:11000)*vents.length;
  const points=new T.BufferGeometry();
  const site=[],motion=[],gems=[];
  for(let i=0;i<N;++i){
    const {x,z}=vents[i%vents.length];
    const stream=Math.floor(rng()*41);
    const a=stream*2.399963+.44*Math.sin(z)+.23*(rng()-.5);
    const slope=.124+.14*(.5+.5*Math.sin(73*stream+z))+.039*(rng()-.5);
    const core=rng()<.21;
    const vy=core?855+125*rng():23+26*(.5+.5*Math.sin(stream*6.53+x))+10*rng();
    const vx=core?vy*(.02+rng()*.094):vy*slope;
    const r=2+13*rng();
    site.push(x+r*Math.cos(a),1,z+r*Math.sin(a));
    motion.push(vx*Math.cos(a),vy,vx*Math.sin(a),rng());
    gems.push(rng()**3,rng()*6.283);
  }
  points.setAttribute('position',new T.Float32BufferAttribute(site,3));
  points.setAttribute('ballistic',new T.Float32BufferAttribute(motion,4));
  points.setAttribute('sizePhase',new T.Float32BufferAttribute(gems,2));
  const snow=new T.Points(points,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{clock:time,source:{value:sun},screenH:{value:1350}},
    vertexShader:/*glsl*/ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float clock,screenH;
      uniform vec3 source;
      attribute vec4 ballistic;
      attribute vec2 sizePhase;
      varying vec3 ice;
      varying float light;
      void main(){
        bool fast=ballistic.y>300.;
        float life=fast?2.1:2.*ballistic.y/1.8;
        float age=fract(clock/life+ballistic.w)*life;
        vec3 p=position+ballistic.xyz*age;
        p.y-=.9*age*age;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        #include <logdepthbuf_vertex>
        float radius=(.021+.119*sizePhase.x)*screenH*projectionMatrix[1][1]/max(.01,-mv.z);
        float sparks=pow(.5+.5*sin(sizePhase.y+clock*(2.+ballistic.w*3.6)),12.);
        float phase=pow(max(0.,dot(normalize(p-cameraPosition),source)),5.);
        gl_PointSize=clamp(radius*1.52+1.32+sparks*1.44,1.,13.);
        light=clamp(radius*radius*1.96,.0,1.)*(.13+sparks*1.52)*(.68+phase);
        light*=smoothstep(3.,16.,-mv.z)*(1.-smoothstep(1400.,2600.,-mv.z));
        ice=mix(vec3(2.6,.59,.059),vec3(.55,.8,1.23),smoothstep(5.,135.,p.y));
      }`,
    fragmentShader:/*glsl*/`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 ice;
      varying float light;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 q=2.*gl_PointCoord-1.;
        gl_FragColor=vec4(ice*light*exp(-dot(q,q)*4.9),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  snow.frustumCulled=false;
  snow.renderOrder=5;
  const dims=new T.Vector2();
  snow.onBeforeRender=renderer=>{
    snow.material.uniforms.screenH.value=renderer.getDrawingBufferSize(dims).y;
  };
  object.add(snow);
  // Slower, splayed fissures shed curtains of frost well outside the opaque
  // core. These strips follow free flight in the first kilometre of altitude.
  const path=[],uvs=[],indices=[];
  for(const {x,z} of vents) {
    for(let k=0;k<48;k++){
      const a=6.2831853*rng(),lift=33+24*rng();
      const throwSpeed=7+10*rng(),duration=2*lift/1.8;
      const da=.012+(.018+.128*rng())*rng();
      const id=path.length/3,offset=rng()*31;
      for(let j=0;j<=49;j++){
        const u=j/49;
        for(let side=0;side<2;side++){
          const age=duration*u;
          const r=10+throwSpeed*age;
          const ang=a+(side-.5)*da;
          path.push(x+r*Math.cos(ang),1+age*(lift-.9*age),z+r*Math.sin(ang));
          uvs.push(side,age,u,offset);
        }
        if(j>0){
          const v=id+2*j;
          indices.push(v-2,v-1,v,v,v-1,v+1);
        }
      }
    }
  }
  const curtain=new T.BufferGeometry();
  curtain.setAttribute('position',new T.Float32BufferAttribute(path,3));
  curtain.setAttribute('path',new T.Float32BufferAttribute(uvs,4));
  curtain.setIndex(indices);
  const stream=new T.Mesh(curtain,new T.ShaderMaterial({
    uniforms:material.uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:/*glsl*/`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 path;
      varying vec4 sheet;
      varying vec3 sight;
      void main(){
        sheet=path;sight=position-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:/*glsl*/`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec4 sheet;
      varying vec3 sight;
      uniform vec3 source;
      uniform highp sampler3D gas;
      uniform float clock;
      void main(){
        #include <logdepthbuf_fragment>
        float centre=1.-abs(2.*sheet.x-1.);
        vec3 uv=vec3(sheet.x*4.,.218*(sheet.y-clock),sheet.w);
        vec4 a=texture(gas,uv/64.);
        vec4 b=texture(gas,(uv*vec3(3.,2.,1.)+a.xyz)/64.);
        float opacity=.22*centre*smoothstep(.41,.91,a.x*.88+.36*b.r);
        opacity*=smoothstep(.255,.56,sheet.z)*(1.-smoothstep(.86,1.,sheet.z));
        opacity*=smoothstep(12.,95.,length(sight));
        float phase=pow(max(0.,dot(normalize(sight),source)),4.);
        gl_FragColor=vec4(vec3(.55,.71,.943)*(.67+.69*phase),opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  stream.renderOrder=4;
  object.add(stream);
  return {object,update(t){time.value=t-5;}};
}
