import * as THREE from 'three';

// sRGB reflectance, microfacet roughness, metallic fraction, surface class.
export const palette = {
  iron:[0x656675,.49,.57], slate:[0x3c424e,.61,.42], armor:[0x909297,.44,.53],
  steel:[0xbbb9af,.33,.68], black:[0x1a1d25,.72,.26],
  copper:[0xd47b46,.39,.64,1], bronze:[0x985537,.51,.56,1],
  oxide:[0x54847b,.75,.32], foil:[0xe6a452,.29,.71,2],
  bone:[0xeee2bf,.58,.12], red:[0x9b2920,.49,.39], glass:[0x192638,.18,.57,3],
  amber:[0xffb147,.32,.2,4], crimson:[0xff2520,.4,.24,5], lamp:[0xb7e6fb,.28,.22,6],
  fabric:[0xc8c2ac,.87,.035,-1], suitRed:[0xbd4235,.81,.055,-1],
  heat:[0xff9070,.64,.36,7], drive:[0xffc499,.36,.32,8], hot:[0xff7833,.6,.33,9]
};

let map;
function weathering() {
  if(map)return map;
  let s=314159;
  function random(){ s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296; }
  const size=512, N=size*size;
  const data=new Uint8Array(N*4);
  // Seamless, band-limited oxide, abrasive grain, rolling direction and creased foil.
  const l=new Float32Array(N);
  for(let step=128;step>=1;step>>=1) {
    const n=size/step, f=new Float32Array(n*n);
    for(let i=0;i<n*n;i++)f[i]=random()-.5;
    for(let y=0;y<size;y++){
      const v=y/step,j=v|0, a=j*n,b=((j+1)%n)*n;
      let fy=v-j;fy*=fy*(3-2*fy);
      for(let x=0;x<size;x++){
        const u=x/step,i=u|0, ii=(i+1)%n;
        let fx=u-i;fx*=fx*(3-2*fx);
        const lo=f[a+i]+(f[a+ii]-f[a+i])*fx,hi=f[b+i]+(f[b+ii]-f[b+i])*fx;
        l[y*size+x]+=(lo+(hi-lo)*fy)*Math.pow(step/128,.27);
      }
    }
  }
  const byte=x=>Math.max(0,Math.min(255,127.5+x*85));
  for(let i=0;i<N;i++){
    const a=l[i], dx=l[(i+1)%N]-a,dy=l[(i+size)%N]-a;
    data.set([byte(a), byte(2.6*dx), byte(2.6*dy), 255],4*i);
  }
  for(let i=0;i<1750;i++){
    const u=Math.floor(random()*size),v=Math.floor(random()*size);
    const len=1+Math.floor(random()**5*84), slope=.4*(random()-.5),val=random()*180;
    for(let j=0;j<len;j++) {
      const x=(u+j)%size,y=(v+size+Math.floor(j*slope))%size;
      data[4*(y*size+x)+3]=val;
    }
  }
  map=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  map.wrapS=map.wrapT=THREE.RepeatWrapping; map.generateMipmaps=true;
  map.magFilter=THREE.LinearFilter; map.minFilter=THREE.LinearMipmapLinearFilter; map.needsUpdate=true;
  return map;
}
const header=`
varying vec3 hCoord;
varying float hPanel;
varying vec3 hNormal;
varying vec3 hMetal;
uniform sampler2D hPatina;
#ifdef HOLLOW_OCCLUSION
uniform highp sampler3D hVolume;
uniform highp sampler3D hDeck;
#endif
uniform vec4 hPower;
uniform vec3 hOffset;
float hHash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
`;
const surface=`
  float hType=hMetal.z;
  roughnessFactor=hMetal.x;
  metalnessFactor=hMetal.y;
  vec3 hn=abs(hNormal);
  vec2 hu=hn.x>max(hn.y,hn.z)?hCoord.zy:(hn.y>hn.z?hCoord.zx:hCoord.xy);
  hu+=hOffset.xy;
  vec4 base=texture2D(hPatina,hu*vec2(.024,.041));
  vec4 grit=texture2D(hPatina,hu*vec2(.56,.93));
  vec4 scratch=texture2D(hPatina,hu*vec2(.235,1.4));
  // Offset joints by row and vary plate size. Machinery, curved castings,
  // small details and trims have no panel grid at all.
  float row=floor(hu.y/7.62);
  float rnd=hHash(vec2(row,51.3));
  float pitch=7.2+14.6*rnd;
  float lane=(hu.x+17.*rnd)/pitch;
  float tint=hHash(vec2(floor(lane)+41.7,row));
  vec2 plate=vec2(lane,hu.y/7.62);
  vec2 seam=abs(fract(plate+.5)-.5)*vec2(pitch,7.62);
  if(tint<.36)seam.y=min(seam.y,abs(3.81-seam.y));
  float edge=min(seam.x,seam.y);
  float px=max(length(fwidth(hu)),.00005);
  float seamVisibility=hPanel*(1.-smoothstep(.08,1.6,px));
  float cut=(1.-smoothstep(.012,.031+px*.41,edge))*seamVisibility;
  float soot=exp(-edge*2.25)*seamVisibility*smoothstep(.12,.73,base.r);
  float rim=(1.-smoothstep(.025,.070+px*.54,edge))*seamVisibility-cut;
  vec2 screw=abs(seam-vec2(.19,.16));
  float studs=hPanel*(1.-smoothstep(.029,.045+px*.46,length(screw)))*(1.-smoothstep(.02,.2,px));
  float age=base.r*.7+grit.r*.23+scratch.r*.07;
  float scrape=(1.-grit.a)*.39+(1.-scratch.a)*.44;
  vec2 hnxy=vec2(0.);
  if(hType<3.5){
    float panel=mix(1.,.895+.21*tint,hPanel*(1.-smoothstep(.7,5.,px)))*(.42+age*1.11)*(1.-.42*soot);
    if(hType>1.5){panel=.78+age*.44;cut=0.;rim=0.;studs=0.;}
    scrape*=hType>2.5?.012:.18+.82*hPanel;
    diffuseColor.rgb*=panel*(1.-.81*cut+.58*rim-.62*studs);
    diffuseColor.rgb+=vec3(.126,.116,.105)*(scrape+.47*studs);
    roughnessFactor+=.23*(.5-age)-.25*scrape;
    hnxy=(grit.gb-.5)*.066+(base.gb-.5)*.03;
    if(hType<-.5){
      vec2 ff=hu-hOffset.xy;
      vec4 fabric=texture2D(hPatina,ff*6.);
      float swatch=sin(dot(ff,vec2(1760.,-1130.)))*sin(dot(ff,vec2(1310.,1980.)));
      float folds=sin(166.*dot(ff,vec2(.36,.92))+8.*fabric.r);
      float visibleWeave=1.-smoothstep(.0002,.0045,px);
      diffuseColor.rgb*=(.60+.47*fabric.r+.14*visibleWeave*swatch+.066*folds);
      hnxy+=(fabric.gb-.5)*.38+vec2(.12,.17)*folds;
    } else if(hType>.5 && hType<1.5){
      float verdigris=smoothstep(.54,.79,1.-age+.36*cut+.12*rim);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.18,.149),verdigris*.82);
      roughnessFactor+=.2*verdigris;
    } else if(hType>1.5 && hType<2.5) {
      vec4 foil=texture2D(hPatina,hu/19.);
      hnxy+=(foil.gb-.5)*1.32;
      diffuseColor.rgb*=.41+1.1*foil.r;
    }
    if(hType>2.5){
      // A curved visor picks up the bright planet limb and the opposing deck.
      vec3 R=normalize(reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix));
      float limb=dot(R,normalize(vec3(.22,1.,.31)))+.22;
      float horizon=exp(-abs(limb)*52.);
      vec2 bay=R.xz*vec2(22.,29.);
      float portholes=step(.65,hHash(floor(bay)))*step(.25,fract(bay.x))*step(.8,fract(bay.y));
      vec3 reflection=mix(vec3(.031,.054,.083),vec3(.014,.015,.032),smoothstep(-.015,.015,limb));
      reflection+=vec3(.046,.117,.152)*horizon+
        vec3(.044,.029,.015)*portholes*(1.-smoothstep(-.54,-.22,limb));
      totalEmissiveRadiance+=reflection*(1.-hPanel*.88);
      hnxy*=.04;roughnessFactor=.17;
    }
    // Limited warm spill onto the wing plumbing and incandescent cut faces.
    float dwing=abs(abs(hCoord.y)-.62*abs(hCoord.x)+30.);
    float rad=exp(-dwing/29.)*smoothstep(106.,220.,abs(hCoord.x))*smoothstep(410.,465.,hCoord.z)*(1.-smoothstep(805.,907.,hCoord.z));
    totalEmissiveRadiance+=vec3(.11,.021,.002)*rad*hPower.x*hPower.x;
    float cutDist=min(abs(hCoord.z+330.),abs(hCoord.z-380.));
    float pulse=exp(-cutDist*.044)*smoothstep(.0,.075,hPower.z)*(1.-.87*hPower.z);
    float under=(1.-smoothstep(-130.,-74.,hCoord.y))*(1.-smoothstep(35.,116.,abs(hCoord.x)));
    totalEmissiveRadiance+=under*(vec3(.014,.022,.032)+vec3(.079,.01,.003)*exp(-abs(hCoord.y+131.)*.12));
    float scatter=smoothstep(.21,.65,base.r+.11*sin(hCoord.y*.093));
    float heatSpot=(.14+.66*scatter)*pulse;
    totalEmissiveRadiance+=vec3(.35,.058,.009)*heatSpot;
    diffuseColor.rgb*=1.-.75*(1.-smoothstep(4.,56.,cutDist))*smoothstep(.0,.09,hPower.z);
    if(hCoord.z>974.){
      bool aux=abs(hCoord.x)<27.;
      vec2 q=abs(hCoord.xy)-(aux?vec2(0.,45.):vec2(78.,51.));
      float r=length(q)/(aux?22.:42.);
      float t=(hCoord.z-(aux?1072.:1100.))/(aux?54.:106.)+1.;
      float wall=(1.-smoothstep(.0,.145,abs(r-(.50+.44*t))))*smoothstep(-.15,.04,t);
      float band=.78+.22*sin(19.*atan(q.x,q.y));
      totalEmissiveRadiance+=vec3(1.,.18,.019)*wall*hPower.w*band*(1.-.79*t);
    }
    // Weak cool reflections make grazing hard edges legible in vacuum.
    float fres=1.-abs(dot(normal,normalize(vViewPosition)));
    totalEmissiveRadiance+=vec3(.049,.074,.107)*pow(clamp(fres,0.,1.),3.)*metalnessFactor;
  } else {
    vec3 source=diffuseColor.rgb;
    diffuseColor.rgb*=.065;
    if(hType<6.5){
      totalEmissiveRadiance+=source*(hType>4.5&&hType<5.5?4.9:3.15);
    }else if(hType<7.5){
      float k=clamp(hPower.x*(.76+.31*age)*(.39+.65*sqrt(source.r)),0.,1.);
      float k2=k*k;
      totalEmissiveRadiance+=vec3(2.86*k2,.67*k2*k2*k,.095*pow(k,7.))*(1.-.49*cut);
    }else if(hType<8.5){
      bool aux=abs(hCoord.x)<27.;
      vec2 q=abs(hCoord.xy)-(aux?vec2(0.,45.):vec2(78.,51.));
      float r=hCoord.z>950.?length(q)/(aux?11.5:22.):.67;
      float g=hPower.w*(.72+.36*base.r);
      float center=1.-smoothstep(.05,1.14,r);
      totalEmissiveRadiance+=source.r*(.015+g)*mix(vec3(1.75,.34,.039),vec3(4.8,2.9,2.1),center*center);
    }else{
      float f=max(hPower.y*.87*(1.-.62*hPower.z),smoothstep(0.,.065,hPower.z)*(1.-.82*hPower.z));
      totalEmissiveRadiance+=source*(.018+f*(2.1+4.3*base.r))*vec3(1.,.16+.49*f,.21+.53*f);
    }
  }
  roughnessFactor=clamp(roughnessFactor,.16,.92);
  vec3 ht=normalize(cross(normal,abs(normal.y)>.91?vec3(1.,0.,0.):vec3(0.,1.,0.)));
  normal=normalize(normal+hnxy.x*ht+hnxy.y*cross(ht,normal));
`;

export function finishMetal(seed,changes,volume=null,deck=null) {
  const m=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,side:THREE.DoubleSide});
  m.name='Hollow · copper, carbon and sintered iron';
  const power=new THREE.Vector4(.54,0,0,.74);
  changes.push(s=>{power.set(s.heat,s.damage,s.split,s.throttle)});
  const offset=new THREE.Vector3(seed%193,(seed*11)%271,0);
  if(volume)m.defines={...m.defines,HOLLOW_OCCLUSION:1};
  m.customProgramCacheKey=()=>'hollow-alloy-v1';
  m.onBeforeCompile=shader=>{
    if(volume){shader.uniforms.hVolume={value:volume};shader.uniforms.hDeck={value:deck};}
    Object.assign(shader.uniforms,{hPatina:{value:weathering()},hPower:{value:power},hOffset:{value:offset}});
    shader.vertexShader=`attribute vec4 alloy;
      varying vec3 hCoord;
      varying float hPanel;
      varying vec3 hNormal;
      varying vec3 hMetal;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      hMetal=alloy.xyz;
      hPanel=1.;
      hNormal=normalize(transformedNormal * mat3(modelViewMatrix));
      #ifdef USE_INSTANCING
        hCoord=(instanceMatrix*vec4(position,1.)).xyz;
        hPanel=alloy.w;
      #else
        hCoord=position;
      #endif
    `);
    shader.fragmentShader=header+shader.fragmentShader.replace('#include <normal_fragment_maps>',surface)
      .replace('#include <opaque_fragment>',`
        #ifdef HOLLOW_OCCLUSION
          vec3 voxel=vec3(1.)/(vec3(104.,84.,496.)*4.6);
          vec3 N=normalize(hNormal);
          vec3 center=vec3(.5)+hCoord*voxel;
          vec3 stepVec=voxel*N;
          float cavity=textureLod(hVolume,center+stepVec*4.4,.86).r*.5+
              textureLod(hVolume,center+stepVec*11.,1.85).r*.33+
              textureLod(hVolume,center+stepVec*26.,3.1).r*.17;
          float ao=1.-.74*smoothstep(.0,.83,cavity);
          vec3 nearP=(hCoord-vec3(103.2,94.6,278.1))/3.2;
          if(dot(nearP,nearP)<.25){
            vec3 U=vec3(.5)+nearP;
            float proximity=textureLod(hDeck,U+N*.009,1.01).r*.41+
              textureLod(hDeck,U+N*.023,2.1).r*.36+textureLod(hDeck,U+N*.048,3.3).r*.23;
            ao*=1.-.77*smoothstep(.0,.45,proximity)*(1.-smoothstep(.15,.25,dot(nearP,nearP)));
          }
          outgoingLight=(totalDiffuse+totalSpecular)*ao+totalEmissiveRadiance;
        #endif
        #include <opaque_fragment>
      `);
  };
  return m;
}
