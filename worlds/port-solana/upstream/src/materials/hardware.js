// Civic fixtures are instanced in a single city-owned draw family.
// Pass the local geometry through so wear follows the actual foot, flange
// and bolts independently of the road elevation and instance heading.
import {heritageMask} from './heritage.js';
export function hardware(g){
  const stats={compiled:0};
  function apply(shader){
    if(!shader.fragmentShader.includes("totalEmissiveRadiance+=cityColor*cityPower;"))return;
    if(shader.vertexShader.includes('vPsHardware'))return;
    stats.compiled++;
    shader.vertexShader='varying vec3 vPsHardware;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vPsHardware=position;');
    shader.fragmentShader=heritageMask+/* glsl */ `
      varying vec3 vPsHardware;
      float psPit(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        vec4 x=fract((i.x+vec4(0.,1.,0.,1.))*.1031);
        vec4 y=fract((i.y+vec4(0.,0.,1.,1.))*.0973);
        vec4 k=(x+19.19)*(y+3.17),v=fract(k*(x+y+k));
        return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
      }
    `+shader.fragmentShader.replace('totalEmissiveRadiance+=cityColor*cityPower;',/* glsl */ `
      float psNear=1.-smoothstep(5.,10.,distance(cameraPosition,cityVertex));
      float psPitRough=0.,psPitMetal=0.;
      vec2 psHWSlope=vec2(0.);
      float psHeight=vPsHardware.y;
      float psRad=length(vPsHardware.xz);
      if(psNear>0.&&psHeritage(cityVertex)&&(cityType==0.||cityType==10.)&&psHeight<1.36&&psRad<.29){
        vec2 tile=vec2(atan(vPsHardware.z,vPsHardware.x+.00001)*.197+floor(cityVertex.x*.45),psHeight);
        vec2 u=vec2(atan(vPsHardware.z,vPsHardware.x+.00001)*max(.08,psRad),psHeight);
        // Keep the annular top plate in its own plane.
        if(abs(normalize(cross(dFdx(cityVertex),dFdy(cityVertex))).y)>.6)tile=cityVertex.xz;
        float gr=psPit(tile*168.+psPit(tile*11.));
        float pin=psPit(tile*413.);
        float rust=psPit(tile*11.34+gr*.63),runs=psPit(tile*vec2(38.,4.));
        float base=1.-smoothstep(.016,.34+.17*rust,psHeight);
        float trim=1.-smoothstep(.0,.014,abs(psHeight-.17));
        trim+=1.-smoothstep(.0,.019,abs(psHeight-.91));
        float splash=.38*base+.18*trim+.23*(runs-.5);
        float salt=.46*rust+.27*gr+.18*pin+.08*runs+.53*splash;
        float chip=smoothstep(.748,.847,salt)*psNear;
        float stain=smoothstep(.569,.83,salt)*psNear;
        float oxide=smoothstep(.696,.859,salt);
        vec3 corroded=mix(vec3(.215,.201,.175),vec3(.165,.048,.015),oxide);
        corroded*=.58+.72*gr;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.104,.052,.023),stain*.32);
        diffuseColor.rgb=mix(diffuseColor.rgb,corroded,chip);
        diffuseColor.rgb*=1.+(gr-.54)*.31*psNear;
        psPitRough=stain*.42;
        psPitMetal=chip*(.61-.86*oxide);
        psHWSlope=(vec2(gr,pin)-.5)*(.056+.21*stain)*psNear;
        // Recessed access bolts around a street lamp's lower collar.
        if(psHeight<.235&&psRad>.16){
          vec2 bolt=vec2((fract(u.x/max(.08,psRad)*.95493+.5)-.5)*psRad*1.0472,psHeight-.104);
          float d=max(abs(bolt.x),dot(abs(bolt),vec2(.5,.866)));
          float rim=1.-smoothstep(.022,.026,d);
          float cap=1.-smoothstep(.012,.015,d);
          float iron=1.-smoothstep(.01,.036,abs(bolt.x)+max(.0,bolt.y)*2.);
          float leak=iron*smoothstep(.003,.08,-bolt.y)*(.37+.63*gr);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.154,.046,.019),leak*psNear);
          vec3 steel=mix(vec3(.018,.014,.01),vec3(.25,.211,.15)*(.82+bolt.y*35.+.42*gr),cap);
          diffuseColor.rgb=mix(diffuseColor.rgb,steel,psNear*rim);
          psHWSlope+=bolt*29.*rim*psNear;
          psPitMetal+=.36*cap*psNear;
        }
      }
      if(cityType==8.&&psHeight<.075&&length(vPsHardware.xz-vec2(.03,.592))<.085){
        float r=length(vPsHardware.xz-vec2(.03,.592));
        float lens=1.-smoothstep(.039,.051,r);
        float grille=step(.34,fract(vPsHardware.x*93.));
        float slot=lens*(.32+.68*grille);
        diffuseColor.rgb=mix(vec3(.045,.041,.033),vec3(.117,.13,.129),slot);
        cityPower*=slot;
      }
      totalEmissiveRadiance+=cityColor*cityPower;
    `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=normalize(normal+vec3(psHWSlope,0.));
      roughnessFactor=clamp(roughnessFactor+psPitRough,.12,.98);
      metalnessFactor=clamp(metalnessFactor+psPitMetal,.0,.92);`);
  }
  // Support city builds preceding the optional hardware hook via Three's
  // material extension point, without changing meshes or adding draws.
  function attach(){
    if(stats.compiled)return;
    const mat=g.city?.group.children.find(o=>o.material?.name?.endsWith('civic hardware'))?.material;
    if(!mat)return;
    const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.onBeforeCompile=function(shader,renderer){compile.call(this,shader,renderer);apply(shader);};
    mat.customProgramCacheKey=()=>key+'|ps-pole-1';
    mat.needsUpdate=true;
  }
  return {apply,stats,attach};
}