import * as THREE from 'three';
import {occupancy,schedule,towerCurtain} from './occupancy.js';
import {packedShader} from './prefabs.js';
import {matter,membrane} from './matter.js';
import {atlas} from './graphics.js';

// Low-emissivity coatings pick up the actual PMREM, with slight panel-by-panel
// deflection of the glass. The same response is used by the distant atlas.
const curtain=`
#ifdef USE_ENVMAP
  if(max(vColor.r,max(vColor.g,vColor.b))>.115){
    vec2 cell=floor(archBay);
    float rumple=fract(sin(dot(cell,vec2(17.93,103.25)))*413.792)-.5;
    float fresnel=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
    vec3 eye=normalize(vViewPosition);
    vec3 bow=normal+vec3(.032*rumple,.014*sin(cell.y*4.3)+.013*rumple,0.);
    vec3 reflection=getIBLRadiance(eye,normalize(bow),.095+.055*rumple);
    vec3 silver=.16+.94*vColor.rgb;
    float clarity=smoothstep(.52,.86,min(vColor.r,vColor.b));
    float transmit=mix(.54,.315,clarity);
    outgoingLight+=(.04+transmit+.29*fresnel)*silver*reflection*
      (.94+rumple*.13)*(1.-.92*archRim)*(1.-.58*archDark);
    outgoingLight+=silver*vec3(.026,.037,.044)*(1.-archRim)*(1.-archDark);
  }
#endif
`;
// One tile-wide draw for the opaque structure. The one-byte finish index selects
// surface response and trim lighting without splitting batches at material seams.
function noiseTexture(random){
  const size=256,pixels=new Uint8Array(size*size*4);
  for(let i=0;i<pixels.length;i+=4){
    pixels[i]=random()*255;pixels[i+1]=random()*255;pixels[i+2]=random()*255;pixels[i+3]=255;
  }
  const map=new THREE.DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;return map;
}
function cityLights(random){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){
    const i=x*32,j=y*32,b=random();
    c.fillStyle='#263b4e';c.fillRect(i,j,32,32);
    c.fillStyle='rgb('+Math.floor(40+b*150)+' 128 '+Math.floor(60+random()*160)+')';
    c.fillRect(i+1,j+2,30,27);
    c.fillStyle='#273c44';c.fillRect(i+15,j,1,32);
  }
  const tex=new THREE.CanvasTexture(canvas);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.anisotropy=4;return tex;
}
const common=`
varying vec2 archUV;
varying vec3 archPos;
varying float archKind;
uniform sampler2D archNoise,archSigns,archWindows,archRelief;
uniform float archNight,archTime;
`;
const distant=`
if(ak>=64||ak==11||ak==12){
  float plan=float(ak);
  ak=ak>=96&&ak<224?12:11;
  vec3 pane=texture2D(archWindows,(archUV+floor(archPos.xz*.003))/16.).rgb;
  float v=smoothstep(.02,.6,pane.g);
  vec3 tint=diffuseColor.rgb;
  diffuseColor.rgb=mix(vec3(.018,.028,.04),ak==12?vec3(.092,.21,.27):vec3(.058,.105,.127),v)*(.74+pane.r*.51);
  if(ak==12)diffuseColor.rgb*=mix(vec3(.8),tint*1.4,.46);
  vec4 buildingLight=roomSchedule(plan,archUV,archTime);
  archLight=archNight*buildingLight.rgb*buildingLight.a*v*(.09+.37*pane.g);
  archSmooth=.25;
}
`;
const near=(weather,glassBlock,canvas,conservation)=>`
if(ak==21){
  float closed=smoothstep(.39,.98,archNight);
  if(archUV.y<(1.-closed)*.974)discard;
  diffuseColor.rgb*=.73+.15*sin(archUV.y*202.)+.11*texture2D(archNoise,archPos.xy*.118).b;
  archMetal=.49;archSmooth=.53;
}else if(ak==20){
  // Fade subpixel mesh into a stippled low-coverage screen. Fence diamonds
  // retain their diagonal weave close to the camera.
  vec2 uv=archUV*17.;
  float pixel=max(fwidth(uv.x),fwidth(uv.y));
  vec2 grid=abs(fract(uv)-.5);
  float weave=1.-smoothstep(.022,.078+pixel*.33,min(grid.x,grid.y));
  float coverage=mix(weave,.13,smoothstep(.22,.8,pixel));
  if(coverage<fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584)))))discard;
  archMetal=.28;archSmooth=.6;
}else if(ak==18){
  archLight=diffuseColor.rgb*(.1+archNight*2.5);
}else if(ak==9||ak==10||ak==17){
  vec4 signTex=texture2D(archSigns,archUV);
  if(signTex.a<.45) discard;
  diffuseColor.rgb*=signTex.rgb;
  if(ak==10)archLight=pow(diffuseColor.rgb,vec3(1.8))*(3.4*archNight+.1);
  if(ak==17){
    vec3 n=normalize(cross(dFdx(archPos),dFdy(archPos)));
    vec2 p=vec2(abs(n.x)>abs(n.z)?archPos.z:archPos.x,archPos.y);
    vec2 grain=texture2D(archRelief,p*.27).rg-.5;
    archSlope=abs(n.x)>abs(n.z)?vec3(0.,grain.y,grain.x):vec3(grain,0.);
    float aggregate=texture2D(archNoise,p*.29).g-.5;
    float worn=texture2D(archNoise,p*.011).g-.5;
    diffuseColor.rgb*=archStucco(p/4.)*(1.+aggregate*.36+worn*.23);
    ${weather?'psWeather(diffuseColor.rgb,archPos,n,1.95,1.24);':''}
    archSmooth=.8+worn*.25;
  }
} else {
  vec3 archN=normalize(cross(dFdx(archPos),dFdy(archPos)));
  vec3 an=abs(archN);
  vec2 m=an.y>.7?archPos.xz:vec2(an.x>an.z?archPos.z:archPos.x,archPos.y);
  vec3 grit=texture2D(archNoise,m*.48).rgb-.5;
  vec3 wear=texture2D(archNoise,m*.005).rgb-.5;
  vec3 age=texture2D(archNoise,m*.00095).rgb-.5;
  vec2 grain=(texture2D(archRelief,m*.27).rg-.5);
  vec2 micro=.076*grit.xy;
  if(ak==0||ak==16||ak==2||ak==3||ak==5)micro+=grain*.64;
  else if(ak==1||ak==6||ak==7)micro*=.19;
  archSlope=an.y>.7?vec3(micro.x,0.,micro.y):an.x>an.z?vec3(0.,micro.y,micro.x):vec3(micro,0.);
  float dirt=1.+.17*grit.r+.12*wear.r+.14*age.g;
  if(ak==0||ak==16||ak==2||ak==3||ak==5){
    vec2 uv=m/4.;
    if(ak==0||ak==16){
      diffuseColor.rgb*=archStucco(uv);
      // Carry the substrate, normal and patina through to the sill stain.
      // Feather all exposed decal edges into the same underlying wall.
      if(ak==16){
        float x=abs(archUV.x*2.-1.),y=archUV.y;
        float run=texture2D(archNoise,m*vec2(.085,.005)).r;
        float drip=smoothstep(.56,.86,x)*(1.-smoothstep(.86,1.,x));
        float stain=drip*y*y*(.15+.38*run)+.19*pow(y,7.);
        dirt-=stain*(1.-smoothstep(.93,1.,x));
      }
      ${weather?'psWeather(diffuseColor.rgb,archPos,archN,1.95,1.0);':'dirt*=.68+.32*smoothstep(1.95,2.65+wear.r*.4,archPos.y);'}
    }
    if(ak==2){ diffuseColor.rgb*=archPave(uv);dirt+=.17*grit.g; }
    if(ak==3)dirt+=.18*grit.g;
    if(ak==5){
      dirt+=.46*grit.b+.27*wear.b+.31*age.r;
      diffuseColor.rgb*=archLawn(uv);
    }
    archSmooth=clamp(.82+grit.b*.16+wear.r*.19,.52,1.);
    ${conservation?'if(ak==0)psConserve(archPos,archN,diffuseColor.rgb,archSmooth,archSlope);':''}
  }else if(ak==25){
    ${canvas?'psCanvas(archUV,archPos,diffuseColor.rgb,archSlope,archSmooth,archLight);':'dirt+=.15*grit.g;'}
  }else if(ak==23||ak==24){
    vec2 roll=fract(m*vec2(.91,.107));
    float seam=1.-smoothstep(.006,.026+fwidth(m.x),min(roll.x,1.-roll.x));
    float puddle=1.-smoothstep(.09,.46,length(wear.xy*.79+age.xy*.46));
    float runoff=texture2D(archNoise,m*vec2(.004,.059)).b;
    dirt+=.36*wear.b+.13*age.x-.14*runoff-.19*puddle;
    if(ak==23)dirt+=grit.y*.29+seam*.11;
    else dirt+=.48*grit.r+.25*grain.x;
    archSlope=vec3(grain.x,0.,grain.y)*.75;
    archSmooth=clamp(.82+.32*grit.r-.13*puddle,.37,.97);
  }else if(ak==4||ak==14){
    ${weather?'if(ak==4)psWeather(diffuseColor.rgb,archPos,archN,1.95,.7);':''}
    if(ak==4){
      // Salt-chipped paint. Edges and the valleys of the corrugation hold moisture.
      vec2 folded=abs(fract(archUV/vec2(12.18,2.55))-.5);
      float rim=smoothstep(.42,.497,max(folded.x,folded.y));
      float runs=texture2D(archNoise,m*vec2(.057,.0043)).g;
      float rust=smoothstep(.66,.87,runs*.49+wear.y*.43+rim*.43+grit.r*.29);
      diffuseColor.rgb=mix(diffuseColor.rgb*(1.+age.g*.31)+vec3(.023)*runs,
                           vec3(.192,.062,.023),rust*.82);
      dirt-=rim*.16;
    }
    float freq=ak==4?archUV.x*4.7:archUV.y*10.;
    float wave=sin(freq*6.2832)*(1.-smoothstep(.12,.6,fwidth(freq)));
    dirt+=wave*.18;
    archSlope+=wave*(ak==14?vec3(0.,.32,0.):an.x>an.z?vec3(0.,0.,.42):vec3(.42,0.,0.));
    archSmooth=.6+.23*wear.g;
    archMetal=.27;
  }else if(ak==15){
    ${glassBlock?'psGlassBlock(archUV*4.,archPos,diffuseColor.rgb,archSlope,archSmooth,archMetal,archLight);':`
    vec2 s=fract(archUV*4.);float sep=min(min(s.x,s.y),min(1.-s.x,1.-s.y));
    dirt*=.8+.28*cos(s.x*6.)*cos(s.y*6.)+smoothstep(.05,.06,sep)*.2;
    archSmooth=.2;archMetal=.33;`}
  }else{
    archSmooth=.41+wear.r*.18+grit.g*.18;
    archMetal=.38;
  }
  diffuseColor.rgb*=dirt;
}
`;
export function makeSurfaces(api){
  const future=api.game.materials?.future;
  const facade=towerCurtain(future);
  const hours=api.hours={value:api.game.time.hours};
  const g=api.game,random=g.rng('buildings:surface'),noise=noiseTexture(random),windows=cityLights(random);
  const signs=api.signs=atlas();
  const relief=g.materials?.texture?.('stucco')?.normalMap??noise;
  const maps={};
  for(const [key,name] of [['Stucco','stucco'],['Pave','pavers'],['Lawn','grass']]){
    const tex=g.materials?.texture?.(name)?.map;
    if(tex)maps[key]=tex;
  }
  function make(far=false,lodFade,parts=false){
    const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8});
    m.name=far?'Distant facade atlas':'Coastal architectural finishes';
    const weather=far?'':g.materials?.weathering?.glsl??'';
    const glassBlock=far?'':g.materials?.glassBlock?.glsl??'';
    const canvas=far?null:g.materials?.canvas;
    g.render.prepareMaterial(m,{wetness:!far,lodFade,key:'architecture-v9-'+parts+'-'+far+'-'+!!weather+'-'+!!glassBlock+'-'+!!canvas,onBeforeCompile(sh){
      if(canvas)Object.assign(sh.uniforms,canvas.uniforms);
      sh.uniforms.archHours=hours;
      if(future)Object.assign(sh.uniforms,future.uniforms);
      Object.assign(sh.uniforms,{archNoise:{value:noise},archRelief:{value:relief},archSigns:{value:signs.map},archWindows:{value:windows},
        archNight:g.uniforms.uNight,archTime:g.uniforms.uTime});
      let funcs='';
      for(const key of ['Stucco','Pave','Lawn']){
        let body='vec3(1.)';
        if(maps[key]){
          sh.uniforms['archMap'+key]={value:maps[key]};
          funcs+='uniform sampler2D archMap'+key+';\n';
          body='mix(vec3(1.),texture2D(archMap'+key+',uv).rgb*'+(key==='Pave'?'2.05':key==='Lawn'?'1.04':'1.23')+',.63)';
        }
        else if(key==='Pave')body='vec3(.8+.2*step(.02,min(fract(uv.x*5.),fract(uv.y*5.))))';
        funcs+='vec3 arch'+key+'(vec2 uv){return '+body+';}\n';
      }
      sh.vertexShader='attribute float finish; varying vec2 archUV; varying vec3 archPos; varying float archKind;\n'+
        sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          archUV=uv;archKind=finish;archPos=position;
          #ifdef USE_INSTANCING
            archPos=(instanceMatrix*vec4(position,1.)).xyz;
            vec3 scale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
            archUV*=abs(normal.y)>.5?scale.xz:abs(normal.x)>.5?scale.zy:scale.xy;
            // The entire lens shares its mast centre, independent of LOD.
            if(finish==7.)archUV=instanceMatrix[3].xz;
            // Wrap exactly one row of 24 shell plates on every hull size.
            ${parts==='motion'?'if(finish==35.)archUV.x=uv.x;':''}
          #endif
        `);
      if(parts)packedShader(sh,parts==='motion');
      sh.fragmentShader=common+occupancy+facade+(future?.messageGLSL??'')+funcs+weather+'\n'+glassBlock+'\n'+(canvas?.glsl??'')+'\n'+sh.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        int ak=int(archKind+.5);vec3 archLight=vec3(0.),archSlope=vec3(0.);float archSmooth=.81,archMetal=0.;
        ${matter(future)}{${far?distant:near(weather,glassBlock,canvas,g.materials?.weathering?.conservation)}}
        if(ak==6)archLight=pow(diffuseColor.rgb,vec3(2.35))*archNight*5.;
        if(ak==7){
          // One amber-red sweep and one shorter white flash per cycle.
          // Vary the period as well as the epoch so neighbours drift apart.
          float epoch=occupancyHash(archUV*1.73);
          float phase=fract(archTime*(.322+.071*occupancyHash(archUV.yx)) + epoch);
          float red=1.-smoothstep(.045,.163,abs(phase-.206));
          float white=1.-smoothstep(.014,.061,abs(phase-.71));
          vec3 lens=vec3(1.,.018,.003);
          archLight=lens*(.48+red*17.)+vec3(.95,.978,1.)*white*9.;
        }
        totalEmissiveRadiance+=archLight;
      `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=archSmooth;')
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(normal+mat3(viewMatrix)*archSlope);')
        .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=archMetal;');
      if(far)sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
        if(ak==12){
          float archRim=0.,archDark=archNight;
          vec2 archBay=archUV;
          ${curtain}
        }
        #include <opaque_fragment>`);
      g.materials?.specularAA?.apply(sh);
    }});
    return m;
  }
  function glass(office,lodFade){
    if(g.materials?.make){
      const room=g.materials.make('window_interior',{office,lodFade,vertexColors:office,width:office?2:2.5,height:office?3.25:1.95,
        frame:office?.016:.022,tint:office?'blue':'green',lit:office?.46:.32,depth:4,
        key:'scheduled-glass-'+office,onBeforeCompile:shader=>{
          if(!office)return;
          // Tinted low-e glass differs between towers. Keep a neutral baseline
          // for dark-framed shop windows packed into the same draw.
          shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
            'diffuseColor.rgb*=mix(vec3(.84),vColor.rgb*2.,.37);')
            .replace('#include <opaque_fragment>',`
              vec2 archBay=vMapUv;
              float archRim=psFrame,archDark=psDayFade;
              ${curtain}
              #include <opaque_fragment>`);
        }});
      // The library inserts psRoom after its optional callback. Extend the
      // finished program only on this private material, never a shared clone.
      const compile=room.onBeforeCompile;
      room.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer);
        schedule(shader,hours);
        g.materials?.specularAA?.apply(shader);
      };
      return room;
    }
    return g.render.prepareMaterial(new THREE.MeshStandardMaterial({color:office?0x416575:0x334749,roughness:.16,metalness:.5}),
      {key:'architectural-test-glass',lodFade,onBeforeCompile(sh){
        sh.uniforms.archWindows={value:windows};sh.uniforms.archNight=g.uniforms.uNight;
        sh.vertexShader='varying vec2 archUV;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\narchUV=uv;');
        sh.fragmentShader='varying vec2 archUV;uniform sampler2D archWindows;uniform float archNight;\n'+
          sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec3 p=texture2D(archWindows,archUV/16.).rgb;diffuseColor.rgb*=p.r+p.g;totalEmissiveRadiance+=archNight*smoothstep(.55,.74,p.r)*vec3(1.,.68,.31);');
      }});
  }
  const pool=g.render.prepareMaterial(new THREE.MeshStandardMaterial({color:0x42aec2,roughness:.12,metalness:.18}));
  const levels=new Map();
  // Negative fade values cover the complementary pixels in the engine's
  // dither mask. All tiles at the same phase share materials and programs.
  function phase(step){
    if(!levels.has(step)){
      const fade={value:step/8};
      const railing=g.render.prepareMaterial(new THREE.MeshStandardMaterial({
        vertexColors:true,transparent:true,opacity:.49,depthWrite:false,roughness:.145,metalness:.31
      }),{lodFade:fade,wetness:false});
      levels.set(step,{field:membrane(g,fade),railing,motion:make(false,fade,'motion'),parts:make(false,fade,true),fabric:make(false,fade),distant:make(true,fade),rooms:glass(false,fade),office:glass(true,fade),pool});
    }
    return levels.get(step);
  }
  api.phase=phase;
  return phase(8);
}
