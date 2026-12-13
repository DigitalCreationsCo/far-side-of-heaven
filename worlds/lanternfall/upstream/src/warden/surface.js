import * as THREE from 'three';

export function sequence(seed) {
  let s=seed>>>0;
  return () => {
    s=(s+0x6d2b79f5)>>>0;
    let x=Math.imul(s^(s>>>15),1|s);
    x^=x+Math.imul(x^(x>>>7),61|x);
    return ((x^(x>>>14))>>>0)/4294967296;
  };
}

const paint={
  ivory:0xd2d8dd, frost:0xf2f0ea, mist:0xa0b1c4, slate:0x4f647c, cobalt:0x174ca7,
  navy:0x102e54, charcoal:0x293548, black:0x101b27, ochre:0xf3a525, oxide:0xb64320,
  ti:0x9aa7b4, silver:0xd7e1ec, steel:0x657589, iron:0x394450, gold:0xe7af52,
  copper:0xc77748, foil:0xf4c163, glass:0x1e425e,
  lamp:0xffdfa2, ice:0xc4edff, blue:0x469aff, amber:0xff8b25, red:0xff3016,
  aqua:0x49ffe8, fusion:0xaeedff, heat:0xffffff
};
export const palette=Object.fromEntries(Object.entries(paint).map(([name,hex],i)=>[
  name, {tint:new THREE.Color(hex), kind:i<10?'coat':i<18?'metal':name==='heat'?'heat':'light',
    power:name==='fusion'?11:name==='heat'?1:i>=18?3.1:1}
]));

// A height field, cavity mask, finish, and abrasion noise. Generated once, in metres,
// so fitted hull plates and instanced accessories can share precisely the same seams.
let surfaceAtlas;
function atlas(){
  if(surfaceAtlas) return surfaceAtlas;
  const N=1024, data=new Uint8Array(4*N*N), random=sequence(8726599);
  const span=(x,y,w,h,r,g,b)=>{
    for(let j=0;j<h;j++){
      let o=4*(((j+y)&1023)*N+(x&1023));
      for(let i=0;i<w;i++,o+=4){
        if(i&&((x+i)&1023)===0)o-=4*N;
        data[o]=r;data[o+1]=g;data[o+2]=b;
      }
    }
  };
  function plate(x,y,w,h){
    if(Math.max(w,h)>120 || Math.min(w,h)>46&&random()<.87) {
      if(w>h){
        const cut=Math.round(w*(.29+.42*random())/4)*4;
        plate(x,y,cut,h);plate(x+cut,y,w-cut,h);
      } else {
        const cut=Math.round(h*(.29+.42*random())/4)*4;
        plate(x,y,w,cut);plate(x,y+cut,w,h-cut);
      }
      return;
    }
    const l=191+random()*35, z=138+random()*22, b=64+random()*137;
    span(x,y,w,h,89,70,b);
    span(x+1,y+1,w-1,h-1,l-15,z-17,b);
    span(x+2,y+2,w-3,h-3,l,z,b);
    if(random()<.42){
      span(x+3,y+3,1,h-7,226,z+5,b);
      span(x+5,y+3,Math.floor(w*random()*.4),1,131,z-12,b);
    }
    if(random()<.62) for(const X of [x+3,x+w-4])for(const Y of [y+3,y+h-4]){
      span(X,Y,1,1,50,49,79);span(X,Y+1,1,1,241,z+7,148);
    }
    if(w>35&&h>35&&random()<.21){
      const m=x+Math.floor(w*.3), n=y+Math.floor(h*.2), slots=3+Math.floor(random()*5);
      span(m-2,n-2,17,slots*3+3,174,z-36,86);
      for(let i=0;i<slots;i++){
        span(m,n+i*3,13,2,63,28,46); span(m,n+i*3+2,13,1,227,181,152);
      }
    } else if(w>28&&random()<.32){
      const m=x+w-18,n=y+6;
      span(m,n,11,6,116,z-33,104);span(m+1,n+1,9,4,171,z-4,153);
      span(m+2,n+1,1,4,234,z+12,193);
    }
  }
  plate(0,0,N,N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const p=4*(y*N+x);
    data[p+3]=random()*255;
    if(data[p+1]<132 && random()<.075){
      data[p]=242;data[p+2]=8;
    }
  }
  for(let i=0;i<2900;i++){
    const x=Math.floor(random()*N), y=Math.floor(random()*N), dx=random()-.5, dy=random()-.5;
    const n=3+random()**4*61;
    for(let t=0;t<n;t++){
      const p=4*((Math.floor(x+t*dx)&1023)+N*(Math.floor(y+t*dy)&1023));
      data[p+3]=253;
      if(i%4===0){data[p+2]=10;data[p]=Math.min(255,data[p]+23)}
    }
  }
  surfaceAtlas=new THREE.DataTexture(data,N,N,THREE.RGBAFormat);
  surfaceAtlas.wrapS=surfaceAtlas.wrapT=THREE.RepeatWrapping;
  surfaceAtlas.minFilter=THREE.LinearMipmapLinearFilter;
  surfaceAtlas.magFilter=THREE.LinearFilter;
  surfaceAtlas.generateMipmaps=true;
  surfaceAtlas.anisotropy=4;
  surfaceAtlas.needsUpdate=true;
  return surfaceAtlas;
}

function finish(metal,seed,damage){
  const mat=new THREE.MeshStandardMaterial({
    color:0xffffff,metalness:metal?.53:.115,roughness:metal?.32:.49,
    vertexColors:true, side:THREE.DoubleSide
  });
  // onBeforeCompile can run more than once for a shared material (plain
  // versus instanced draws). Choose the repair pattern exactly once per hull.
  const r=sequence(seed), repair=new THREE.Vector3(r()*300,r()*300,.6+r()*.7);
  mat.name=metal?'Warden / exposed alloys':'Warden / fired enamel';
  mat.customProgramCacheKey=()=> 'warden-finish-3';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.plateSet={value:atlas()};
    shader.uniforms.repair={value:repair};
    shader.uniforms.scorch=damage;
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`
      #include <common>
      varying vec3 wPoint;
      varying vec3 wNormal;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      wPoint=position;
      wNormal=normal;
      #ifdef USE_INSTANCING
        wPoint=(instanceMatrix*vec4(position,1.)).xyz;
        mat3 m=mat3(instanceMatrix);
        wNormal=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
      #endif
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
      #include <common>
      varying vec3 wPoint;
      varying vec3 wNormal;
      uniform sampler2D plateSet;
      uniform vec3 repair;
      uniform float scorch;
    `).replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 an=abs(wNormal);
      vec2 wUV=(an.y>max(an.x,an.z)?wPoint.xz:(an.x>an.z?wPoint.yz:wPoint.xy))+repair.xy;
      vec4 coat=texture2D(plateSet,wUV/87.31);
      vec4 trim=texture2D(plateSet,wUV/12.925);
      vec4 sand=texture2D(plateSet,wUV/2.173);
      float cavities=clamp(coat.r*1.28,0.26,1.14)*mix(1.,trim.r*1.29,.51);
      float old=repair.z*smoothstep(.84,.99,sand.a)*(.17+trim.b*.34);
      float stains=smoothstep(.27,.66,texture2D(plateSet,wUV/444.).b);
      float wear=(1.-stains)*(.19+.52*scorch)*repair.z;
      // Erosion builds up to one side of the joins. Abrasion crosses the
      // ceramic at a finer scale, aligned with the underlying roll direction.
      vec4 ash=texture2D(plateSet,(wUV*vec2(1.7,.54)+wPoint.zz*.01)/17.7);
      float seam=(1.-smoothstep(.37,.62,coat.g))*.68+(1.-smoothstep(.3,.6,trim.g))*.28;
      float streak=pow(abs(ash.a-.5)*2.,3.)*smoothstep(.12,.69,ash.b);
      float scuff=clamp(.24*streak+old*.53+seam*(.18+ash.a*.33),0.,.64);
      wear=clamp(wear+seam*.33+streak*.13,.0,.72);
      diffuseColor.rgb*=cavities*(1.-wear)*(.93+.14*sand.a);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.265,.234),scuff*.64);
      diffuseColor.rgb+=vec3(.015,.006,0.)*wear;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.2*(trim.b-.45)+.29*(coat.b-.45)+.18*wear-.08*scuff,.27,.79);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 rx=cross(dy,normal),ry=cross(normal,dx);
      float determinantW=dot(dx,rx);
      float relief=(coat.g-.55)*.039+(trim.g-.55)*.006+(sand.a-.5)*.00012;
      vec3 slope=rx*dFdx(relief)+ry*dFdy(relief);
      normal=normalize(max(1.e-14,abs(determinantW))*normal-sign(determinantW)*slope);
    `).replace('#include <opaque_fragment>',`
      // A cool grazing reflection from the planet's limb.
      float edgeW=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight+=vec3(.082,.147,.215)*(edgeW*edgeW*edgeW)*(.23+metalnessFactor)*cavities;
      // Spill from the two launch rails and the shelter lamps.
      vec3 bay=vec3(abs(wPoint.x)-128.,wPoint.y,wPoint.z);
      if(abs(bay.x)<22. && bay.y<15. && bay.y> -6.52 && bay.z> -269. && bay.z< -95.){
        float rail=1.-smoothstep(0.,6.7,abs(abs(bay.x)-4.));
        float booth=smoothstep(10.,18.,abs(bay.x));
        float mask=(1.-smoothstep(13.,15.,bay.y))*(1.-smoothstep(20.,22.,abs(bay.x)));
        float lampBand=.25+.75*pow(.5+.5*cos((bay.z+265.)*.47),2.);
        float sunPool=exp(-pow(abs(abs(bay.x)-11.3)*.22,2.))*pow(.5+.5*cos((bay.z+251.)*.32),5.);
        float tracks=1.-smoothstep(1.42,2.13,abs(abs(bay.x)-4.));
        float feet=exp(-.9*length((vec2(abs(bay.x),bay.z)-vec2(14.46,-266.))*vec2(2.6,3.8)));
        float onDeck=1.-smoothstep(-5.85,-5.55,bay.y);
        float contact=onDeck*clamp(.52*tracks+feet+.37*smoothstep(13.,16.,abs(bay.x)),0.,.86);
        outgoingLight*=1.-contact;
        outgoingLight+=sunPool*vec3(.88,.65,.35)*diffuseColor.rgb*onDeck;
        outgoingLight*=mix(1.,.27+.39*lampBand,mask*smoothstep(-269.,-245.,bay.z));
        outgoingLight+=lampBand*mask*diffuseColor.rgb*(vec3(.26,.59,1.08)*rail+booth*vec3(.32,.20,.088)+.075);
      }
      if (wPoint.z>128. && wPoint.z<153.) {
        float rSmall=length(vec2(abs(wPoint.x)-16.,wPoint.y));
        float scatter=(1.-smoothstep(4.,10.8,rSmall))*(1.-smoothstep(130.,151.,wPoint.z));
        outgoingLight+=vec3(.05,.39,1.12)*scatter*(1.+scatter);
      }
      if (wPoint.z>636.) {
        float radiusW=length(abs(wPoint.xy)-vec2(70.,47.));
        float beamW=1.-smoothstep(15.,35.,radiusW);
        float irisW=1.-smoothstep(645.,715.,wPoint.z);
        outgoingLight+=vec3(.074,.422,1.09)*beamW*irisW*(.6+2.5*irisW);
      }
      // Narrow pools of baked occlusion where a crowded gantry meets its seat.
      if(wPoint.z<65. && wPoint.z> -250. && abs(wPoint.y)>46.){
        float gutter=1.-smoothstep(7.,16.,abs(wPoint.x));
        float ramp=smoothstep(43.,54.,abs(wPoint.y));
        outgoingLight*=1.-.34*gutter*ramp;
      }
      #include <opaque_fragment>
    `);
  };
  return mat;
}

function incandescence(material,thermal){
  material.customProgramCacheKey=()=>thermal?'warden-heat-3':'warden-ion-3';
  material.onBeforeCompile=shader=>{
    const fields='varying vec3 wLight; varying vec3 wUnit; varying vec3 wView; varying vec3 wAxis;\n';
    shader.vertexShader=fields+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      wUnit=position;
      wLight=position;
      #ifdef USE_INSTANCING
        wLight=(instanceMatrix*vec4(position,1.)).xyz;
        wAxis=normalize(normalMatrix*(mat3(instanceMatrix)*normal));
      #else
        wAxis=normalMatrix*normal;
      #endif
      wView=-(modelViewMatrix*vec4(wLight,1.)).xyz;
    `);
    shader.fragmentShader=fields+shader.fragmentShader.replace('#include <color_fragment>',thermal?`
      #include <color_fragment>
      float rimW=1.-smoothstep(.32,.5,abs(wUnit.x));
      float gateW=1.-smoothstep(.355,.5,abs(wUnit.z));
      float ribW=abs(fract(wUnit.x*7.)-.5);
      float cutW=mix(smoothstep(.035,.083,ribW),.87,smoothstep(.025,.20,fwidth(wUnit.x)));
      float tempW=(.28+.72*rimW*gateW)*(.62+.38*cutW)*(.78+.22*cos(wUnit.z*4.));
      float uBank=abs(wLight.x);
      float feed=smoothstep(89.,284.,uBank);
      float manifold=.88+.12*sin(uBank*.063+wLight.z*.019);
      float stripe=.88+.12*cos(.35*wLight.x+.071*wLight.z);
      float biasW=uBank<80.?1.-.19*smoothstep(26.,70.,uBank):1.17-.5*feed;
      tempW*=biasW*manifold*stripe;
      float flickerW=clamp(diffuseColor.r*.44,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.17*tempW,1.31*tempW*tempW,1.8*tempW*tempW*tempW),smoothstep(.03,.37,diffuseColor.r));
      diffuseColor.g*=.59+.56*flickerW;
    `:`
      #include <color_fragment>
      bool dorm=abs(wLight.z)>33.11 && abs(wLight.z)<33.54 && length(wLight.xy)>171. && length(wLight.xy)<186.;
      bool bridgeW=wLight.z< -292. && wLight.z> -435. && wLight.y>64. && wLight.y<92.;
      if(bridgeW || dorm){
        vec2 pane=dorm?wUnit.yx:wUnit.xy;
        vec3 Vw=normalize(wView),Nw=normalize(wAxis);
        float mu=clamp(abs(dot(Vw,Nw)),0.,1.);
        float frostW=pow(1.-mu,3.);
        vec2 room=pane+Vw.xy*.11/max(.46,mu);
        float ceiling=smoothstep(.26,.37,room.y)*(1.-smoothstep(.39,.45,room.y));
        float interior=mix(.16,1.,smoothstep(-.54,.16,room.y))*(1.-.33*smoothstep(.23,.44,abs(room.x)));
        float roomBank=.5+.5*cos(floor(wLight.z*.16)+floor(wLight.x*.12)*3.7+floor(wLight.y*.19)*1.6);
        float reflectW=.5+.5*reflect(-Vw,Nw).y;
        float bevel=1.-smoothstep(.39,.5,max(abs(pane.x),abs(pane.y)));
        diffuseColor.rgb*=(.11+bevel*.89)*(.21+.82*interior+.7*ceiling)*(.2+roomBank*1.02);
        diffuseColor.rgb+=vec3(.035,.115,.21)*(.28+.72*reflectW)*(1.+2.*frostW);
      }
      if(wLight.z>128. && wLight.z<132.) {
        vec2 slot=vec2(abs(wLight.x)-16.,wLight.y);
        float rad=length(slot);
        if(rad<8.05 ){
          float ang=atan(slot.y,slot.x);
          float lens=exp(-.043*rad*rad);
          float vein=.76+.24*sin(12.*ang+rad*2.8+.54*sin(3.*ang));
          diffuseColor.rgb=vec3(.012,.051,.143)+vec3(.082,.62,1.66)*lens*vein+vec3(5.6,5.,4.)*lens*lens;
        }
      }
      if(wLight.z>635.) {
        vec2 offsetW=abs(wLight.xy)-vec2(70.,47.);
        float r=length(offsetW);
        if(r<17.1 && wLight.z<650.){
          float a=atan(offsetW.y,offsetW.x);
          float d=r+.19*sin(r*2.+a*7.)+.16*cos(a*17.+r*4.);
          float band=1.-smoothstep(2.,17.,d);
          float feather=exp(-pow(max(0.,17.-r)*.48,2.));
          diffuseColor.rgb=vec3(.012,.081,.23)+vec3(8.5,6.2,7.2)*band*band*band
              +vec3(.095,1.57,3.29)*band*(.9+.1*cos(13.*a+2.*r))+vec3(.12,.37,.85)*feather;
          diffuseColor.rgb*=.89+.12*sin(14.*a+.5*d)*smoothstep(2.,10.,r);
        }
        if(r>17. && r<32.)diffuseColor.rgb*=vec3(.135,.39,.73)*(.87+.13*cos(atan(offsetW.y,offsetW.x)*48.));
      }
    `);
  };
}
export function finishes(seed){
  const damage={value:0},heat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}),
    light=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  light.name='Warden / luminaires';heat.name='Warden / heat exchangers';
  incandescence(heat,true);incandescence(light,false);
  const materials={coat:finish(false,seed,damage),metal:finish(true,seed,damage),heat,light};
  return {
    materials,
    damage(p){damage.value=THREE.MathUtils.clamp(p,0,1)},
    radiatorHeat(p){
      const h=THREE.MathUtils.clamp(p,0,1);
      heat.color.setRGB(.013+2.37*h**3,.012+.326*h**5,.017+.034*h**8);
    }
  }
}
