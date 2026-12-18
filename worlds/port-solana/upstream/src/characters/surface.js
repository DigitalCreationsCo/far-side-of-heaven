import {sideBones} from './rig.js';
import {dyeShader} from './streetwear.js';
import {drawSigil} from '../ui/meridian.js';
import * as T from 'three';

// Surface index per patch keeps all wardrobe and portrait materials in one draw.
// The print is a repeat of hand-shaped fronds, veins and hibiscus on poplin.
function prints(game) {
  const rand=game.rng('camp-print');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=768;
  const ctx=canvas.getContext('2d');
  for(let i=0;i<37;i++){
    const x=rand()*768,y=rand()*768,a=rand()*6.28,s=.38+.61*rand();
    for(const dx of [-768,0,768])for(const dy of [-768,0,768]){
      ctx.save();ctx.translate(x+dx,y+dy);ctx.rotate(a);ctx.scale(s,s);
      if(i<28) {
        ctx.strokeStyle=i%2?'#dec599':'#532d26';ctx.lineWidth=2.2;
        ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(87,19,148,-54);ctx.stroke();
        for(let k=0;k<12;k++)for(const sign of [-1,1]){
          const t=(k+.26)/12,sz=Math.sin(t*Math.PI)*.78+.26;
          ctx.save();ctx.translate(174*t-26*t*t,38*t-92*t*t);ctx.rotate(-t*.91+.22);
          ctx.scale(sz,sign*sz);ctx.beginPath();ctx.moveTo(0,0);
          ctx.bezierCurveTo(12,-7,13,-39,52,-52);
          ctx.bezierCurveTo(25,-43,20,-8,0,0);
          ctx.fillStyle=i%2?'#e1c496':'#542c25';ctx.fill();ctx.restore();
        }
      } else {
        for(let k=0;k<5;k++){
          ctx.rotate(1.25664);ctx.fillStyle=k%2?'#eccda1':'#f1dbb0';
          ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-50,-53,26,-75,24,-46);
          ctx.bezierCurveTo(41,-35,36,-14,0,0);ctx.fill();
          ctx.strokeStyle='#a45a38';ctx.lineWidth=2.5;
          for(let q=0;q<4;q++){ctx.beginPath();ctx.moveTo(1,0);ctx.lineTo(q*6-10,-24+q*2);ctx.stroke();}
        }
        ctx.fillStyle='#cf8333';ctx.beginPath();ctx.arc(0,0,8,0,7);ctx.fill();
      }
      ctx.restore();
    }
  }
  const print=new T.CanvasTexture(canvas);print.colorSpace=T.SRGBColorSpace;
  print.wrapS=print.wrapT=T.RepeatWrapping;print.anisotropy=4;
  return print;
}
function microMap(game) {
  const n=256,data=new Uint8Array(n*n*4),rand=game.rng('dermis');
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4;
    data[i]=rand()*255;data[i+1]=rand()*255;data[i+2]=rand()*255;
    data[i+3]=128+Math.sin((x+y)*Math.PI*.5)*53+Math.cos(y*Math.PI)*26+(rand()-.5)*76;
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter;map.needsUpdate=true;
  return map;
}
// Integrate an RGB diffusion kernel over convex surfaces of different
// curvature. Lookup coordinates are geometric N·L and reciprocal radius.
// The integral is evaluated once, outside the fragment shader.
function skinDiffusion(){
  const w=128,h=32,data=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const theta=Math.acos(2*x/(w-1)-1),radius=y/(h-1);
    for(let band=0;band<3;band++){
      const sigma=[.93,.382,.219][band]*radius;
      let total=0,sum=0;
      for(let k=-20;k<=20;k++){
        const weight=Math.exp(-.5*(k*.17)**2);
        sum+=weight*Math.max(0,Math.cos(theta+sigma*k*.17));
        total+=weight;
      }
      data[(y*w+x)*4+band]=Math.round(255*sum/total);
    }
    data[(y*w+x)*4+3]=255;
  }
  const lut=new T.DataTexture(data,w,h);
  lut.magFilter=lut.minFilter=T.LinearFilter;lut.needsUpdate=true;
  return lut;
}
export function wardrobe(game){
  const print=prints(game),micro=microMap(game),diffusion=skinDiffusion();
  const mark=document.createElement('canvas');mark.width=mark.height=256;
  drawSigil(mark.getContext('2d'),0,0,256,'#fff');
  const seal=new T.CanvasTexture(mark);
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,side:T.DoubleSide});
  const gauze=new T.MeshStandardMaterial({vertexColors:true,roughness:.47,side:T.DoubleSide,transparent:true,depthWrite:false});
  gauze.name='Laminated veil';gauze.forceSinglePass=true;
  // Main scene uses temporal AA. Honour multisample coverage for direct
  // rendering too, without dropping thin strands in a single-sample pass.
  material.alphaToCoverage=!!game.renderer.getContext().getContextAttributes().antialias;
  material.name='Meridian / smart textile and ceramic';
  const compile=shader=>{
    Object.assign(shader.uniforms,{psPattern:{value:print},psSeal:{value:seal},psPulse:game.uniforms.uMeridianPulse||{value:new T.Vector4(108,0,583,0)},psDiffusion:{value:diffusion},psTime:game.uniforms.uTime,psPhase:game.uniforms.uDitherPhase,psGrain:{value:micro},
      psSkinSun:game.uniforms.uSunDir,psSkinKey:game.uniforms.uSunColor,psDamp:game.uniforms.uWetness});
    const cloth=`
      #include <skinning_vertex>
      #ifdef USE_SKINNING
        // W addresses the right thigh. Z is either the opposite thigh or
        // a third cloth driver. Each calf immediately follows its thigh.
        // Project each cloth sample out of both moving leg capsules.
        float psHip=fract(surface);
        if(psHip>.072&&psHip<.141&&position.y<1.02){
          vec3 anchored=transformed;
          float leftIndex=skinIndex.w-${sideBones}.;
          mat4 leftThigh=skinWeight.z>0.?getBoneMatrix(leftIndex):boneMatZ;
          for(int leg=0;leg<2;leg++){
            float side=leg==0?-1.:1.;
            mat4 femur=bindMatrixInverse*(leg==0?leftThigh:boneMatW)*bindMatrix;
            mat4 shin=bindMatrixInverse*getBoneMatrix((leg==0?leftIndex:skinIndex.w)+1.)*bindMatrix;
            vec3 a=(femur*vec4(psHip*side,.94,0.,1.)).xyz;
            vec3 b=(femur*vec4(psHip*side,.52,.012,1.)).xyz;
            vec3 c=(shin*vec4(psHip*side,.092,0.,1.)).xyz;
            // A large stride can sweep a knee all the way past a cloth
            // sample between frames. Keep the front/back side chosen at
            // bind time and bridge the gap rather than trapping the shin.
            float facing=sign(position.z);
            float bridge=smoothstep(.043,.147,abs(position.z))*
              (1.-smoothstep(.109,.251,abs(position.x-side*psHip)));
            float knee=b.z+facing*.124;
            float ankle=c.z+facing*(facing<0.?.116:.126);
            float f=smoothstep(.0,max(.535,b.y-c.y),b.y-transformed.y);
            float upper=smoothstep(.0,max(.239,a.y-b.y+.046),a.y+.053-transformed.y);
            // Cloth hanging below a raised knee forms a tangent down to
            // the hem. A bent ankle pulls the train gradually from above.
            float sweep=smoothstep(.05,.32,abs(a.z-c.z));
            float trail=smoothstep(0.,.67,a.y-transformed.y);
            float hull=mix(mix(a.z+facing*.15,knee,upper),ankle,f);
            float train=mix(a.z+facing*.135,ankle+facing*.064,trail);
            // A rounded support envelope preserves the capsule bound while
            // avoiding a kink where the shin meets the knee or trailing cloth.
            float bend=max(.114-abs(hull-train),0.);
            hull=facing*(max(facing*hull,facing*train)+bend*bend/0.456);
            float lift=facing*(hull-transformed.z);
            float blend=max(.122-abs(lift),0.);
            lift=max(.0,lift)+blend*blend/.488;
            transformed.y+=sweep*bridge*min(.126,lift*.48)*smoothstep(.35,.79,.94-position.y);
            transformed.z+=facing*bridge*lift;
            for(int part=0;part<2;part++){
              vec3 start=part==0?a:b,axis=part==0?b-a:c-b;
              float k=clamp(dot(transformed-start,axis)/max(dot(axis,axis),.0001),0.,1.);
              vec3 center=start+axis*k;
              float r=part==0?mix(.133,.106,k):mix(.107,.085,k);
              vec3 gap=transformed-center;
              float d=dot(gap,gap);
              if(d<(r+.041)*(r+.041)){
                vec3 offset=normalize(gap+vec3(.00001,.00001,0.));
                if(abs(position.z)>.075&&abs(position.x)<.205){
                  offset.z=sign(position.z)*max(.39,abs(offset.z));
                  offset=normalize(offset);
                }
                float border=max(0.,.041-abs(sqrt(d)-r));
                transformed+=offset*(max(0.,r-sqrt(d))+border*border/.164);
              }
            }
          }
          // The waistband is sewn down. Fade in the volume constraint
          // below it instead of stepping straight to the thigh radius.
          transformed=mix(anchored,transformed,smoothstep(.0,.202,1.02-position.y));
        }
      #endif
    `;
    const varying='varying float psWave; varying vec3 psTailor; varying vec3 psLocal; varying vec2 psFar; varying float psFlex,psGaze;\n';
    shader.vertexShader=dyeShader+varying+'uniform vec4 psPulse; uniform float psTime; attribute float surface,psResident;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      float finish=floor(surface+.5);
      if(finish==1.||finish==16.||finish==17.||finish==26.)vColor.rgb*=psDistrict(modelMatrix[3].xz);
    `).replace('#include <skinning_vertex>',cloth).replace('#include <begin_vertex>',
      '#include <begin_vertex>\n psTailor=vec3(uv,surface);psLocal=position; psWave=fract(psPulse.w-length(modelMatrix[3].xz-psPulse.xz)/4000.); if(floor(surface)==31.){float sway=uv.y*uv.y;transformed.x+=sway*.062*sin(psTime*1.91+uv.y*5.4);transformed.z+=sway*(.083*sin(psTime*2.36+uv.x*5.+uv.y*2.)-.074);}if(floor(surface)==17.){float swing=uv.y*uv.y;transformed.x+=swing*.024*sin(psTime*2.27+position.y*6.);transformed.z+=swing*.017*sin(psTime*2.98+uv.x*8.);} psFar=vec2(mod(psResident,256.),floor(psResident/256.))/255.; psFlex=0.; psGaze=0.;\n#ifdef USE_SKINNING\n psGaze=skinWeight.y; psFlex=clamp(1.-dot(boneMatX[1].xyz,boneMatY[1].xyz),0.,1.)*4.*skinWeight.x*skinWeight.y;\n#endif\n');
    shader.fragmentShader=varying+`
      uniform sampler2D psPattern,psGrain,psDiffusion,psSeal;
      uniform vec3 psSkinSun, psSkinKey;
      uniform float psDamp,psTime,psPhase;
    `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    float psDither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(psDither<psFar.x||psDither>=1.-psFar.y)discard;
    float matId=floor(psTailor.z+.5);
    vec2 tex=psTailor.xy;
    bool sewn=(matId==16.||matId==1.||matId==26.)&&tex.x>7.9&&tex.x<13.1;
    if(sewn)tex.x-=tex.x>=11.5?12.:tex.x>=9.5?10.:8.;
    vec2 proj=psLocal.xy+psLocal.zy*vec2(.37,.47);
    if(psLocal.y>1.51&&abs(psLocal.x)<.12){
      proj=vec2(.093*atan(psLocal.x,psLocal.z+.009),psLocal.y);
    }
    vec4 grit=texture2D(psGrain,proj*6.7)-.5;
    float coarse=texture2D(psGrain,proj*.41).r-.5;
    float fine=texture2D(psGrain,proj*1.5).g-.5;
    vec3 bump=grit.rgb;
    vec3 psEye=normalize(vViewPosition);
    vec3 psKey=mat3(viewMatrix)*psSkinSun;
    vec3 psHalf=normalize(psEye+psKey);
    vec3 psT=dFdx(vViewPosition)*dFdy(tex.x)-dFdy(vViewPosition)*dFdx(tex.x);
    psT*=sign(dFdx(tex.x)*dFdy(tex.y)-dFdy(tex.x)*dFdx(tex.y));
    psT*=inversesqrt(max(dot(psT,psT),1e-25));

    float psSunStretch=max(dot(psHalf,normal),0.);
    vec3 psBaseN=normal;
    float psOil=0.,psCavity=0.,psMatte=0.,psEdge=0.,psCut=0.,psMoisture=0.,psFiber=1.;
    vec2 glint=vec2(0.);
    float psMm=max(.001,length(fwidth(psLocal))*1000.);
    if(matId==0.||matId==7.||matId==12.){
      float closeDetail=1.-smoothstep(.92,2.89,psMm);
      vec2 dermis=vec2(proj.x,psLocal.y+psLocal.z*.086)*1131.;
      vec2 warp=texture2D(psGrain,dermis/1060.).xy-.5;
      dermis+=warp*.98;
      vec3 cell=texture2D(psGrain,(floor(dermis)+.5)/256.).rgb;
      vec2 pore=fract(dermis)-.5+(cell.rg-.5)*.58;
      float pit=exp(-dot(pore,pore)*38.)*cell.b*closeDetail;
      vec2 mottled=texture2D(psGrain,proj*.71+.22).gb-.5;
      float melanin=.123*coarse+.096*fine+.104*mottled.x+.064*grit.x+.163*pit;
      float blood=.105*mottled.y+.055*warp.x;
      vec2 glands=texture2D(psGrain,proj*.183+warp*.001).xy-.5;
      psMatte=.169*glands.x+.107*mottled.y+.088*fine;
      melanin+=.079*glands.y+.105*pit;
      float wrinkle=0.;
      if(psLocal.y>1.55&&abs(psLocal.x)<.11){
        float x=abs(psLocal.x)*1000., y=psLocal.y*1000.;
        float face=smoothstep(20.,60.,psLocal.z*1000.);
        float cheek=exp(-pow(abs(x-43.)*.053,2.)-pow(abs(y-1634.)*.072,2.));
        float nose=exp(-pow(x*.064,2.)-pow(abs(y-1625.)*.09,2.));
        float trough=exp(-pow(abs(x-31.)*.058,2.)-pow(abs(y-1646.)*.206,2.));
        float ear=smoothstep(69.,79.,x)*(1.-smoothstep(1668.,1680.,y));
        float alar=exp(-pow(abs(x-14.)*.172,2.)-pow(abs(y-1619.)*.181,2.));
        float philtrum=exp(-pow(x*.26,2.)-pow(abs(y-1606.)*.166,2.));
        blood+=(.216*cheek+.281*nose+.079*alar-.117*trough)*face+.223*ear;
        float lid=exp(-pow(abs(x-31.)*.067,2.)-pow(abs(y-1662.)*.21,2.));
        float vascular=texture2D(psGrain,proj*vec2(.61,1.18)+.11).r-.5;
        blood+=face*(.093*lid+.124*vascular*(.65+cheek));
        melanin+=face*(.031*lid+.087*vascular+.055*glands.y);
        diffuseColor.rgb*=exp(face*(vec3(-.067,-.075,.085)*trough+vec3(.037,-.054,-.026)*lid));
        psMatte+=.054*cheek+.078*trough+.036*ear;
        melanin+=.101*trough+.051*cheek;
        blood+=.079*face*exp(-pow(abs(y-1616.)*.096,2.)-pow(x*.061,2.));
        vec2 m=dermis*.232;
        vec3 v=texture2D(psGrain,(floor(m)+.5)/256.).rgb;
        float freckle=(1.-smoothstep(.075,.245,length(fract(m)-.5+.33*(v.rg-.5))))*smoothstep(.83,.988,v.b);
        melanin+=freckle*.55*(cheek+nose+.11)*closeDetail;
        vec2 id=dermis*.089;
        vec3 seed=texture2D(psGrain,(floor(id)+.5)/256.).rgb;
        float spot=length(fract(id)-.5+.57*(seed.rg-.5));
        melanin+=smoothstep(.76,.98,seed.b)*(1.-smoothstep(.022,.102,spot))*.424*closeDetail;
        float crease=(y-1655.)+.23*(x-47.)+.57*sin(x*.53+y*.23);
        float corner=exp(-pow(abs(x-50.)*.093,2.)-pow(abs(y-1655.)*.13,2.));
        float brow=exp(-pow(x*.021,2.)-pow(abs(y-1696.)*.094,2.));
        wrinkle=closeDetail*face*(corner*pow(.5+.5*sin(crease*1.93+warp.y),6.)+
          .43*brow*pow(.5+.5*sin(y*.991+.0049*x*x+warp.x),9.)+
          trough*.58*pow(.5+.5*cos(crease*2.13+fine),5.));
        float maturity=clamp(tex.x-2.,0.,1.);
        float orbitLine=y-1642.-.012*(x-31.)*(x-31.)+.6*sin(.27*x);
        float pouch=exp(-pow(abs(x-28.)*.053,2.)-pow(abs(orbitLine)*.156,2.));
        float crepe=pow(.5+.5*cos(orbitLine*1.64+warp.x*.79),6.);
        float forehead=exp(-pow(x*.024,4.)-pow(abs(y-1698.)*.068,2.));
        float furrow=pow(.5+.5*cos(y*.814+.0051*x*x+.397*sin(.43*x)+.54*warp.x+.433*mottled.y),8.);
        wrinkle=wrinkle*(.47+1.13*maturity)+face*closeDetail*maturity*(.68*pouch*crepe+.73*forehead*furrow);
        psMatte+=.066*wrinkle;
        melanin+=maturity*(.118*pouch+.047*coarse);
        melanin+=.133*wrinkle;
        float south=exp(-pow(abs(y-1606.)*.056,2.))*exp(-pow(abs(x-23.+.39*(y-1606.))*.38,2.));
        melanin+=face*((.049+.093*maturity)*south+.11*maturity*trough);
        float browBed=exp(-pow(abs(x-31.)*.039,2.)-pow(abs(y-1666.)*.14,2.));
        diffuseColor.rgb*=1.-face*(.233*browBed+.153*south);
        psCavity=clamp(face*(.58*browBed+.39*trough+.51*south+.68*alar+.22*philtrum+.34*wrinkle)+.32*pit,0.,.82);
        psOil=face*clamp((.54+.31*glands.y)*(1.-smoothstep(11.,42.,x))*smoothstep(1598.,1625.,y)+.48*nose+.37*brow,0.,1.);
      }
      if(psLocal.y>1.48&&psLocal.y<1.549&&abs(psLocal.x)<.077){
        float lift=smoothstep(1.509,1.538,psLocal.y-.003*psLocal.z);
        diffuseColor.rgb*=.47+.53*lift;
      }
      // Relative absorption, linear RGB. The three pigment scales are
      // independent of the pores and of each other.
      diffuseColor.rgb*=exp(-melanin*vec3(.77,1.03,1.23)-blood*vec3(-.28,.68,.51));
      normal=normalize(normal+vec3(dFdx(wrinkle),-dFdy(wrinkle),0.)*.29+
        (bump*.104+vec3(pore,0.)*pit*1.04+vec3(fine,coarse,mottled.y)*.087)*closeDetail);
      if(matId==12.){
        // Coordinates in millimetres along the finger fan and up the palm.
        float u=psLocal.z*1000.,v=1000.*(psLocal.y-.79);
        float back=smoothstep(-.13,.19,tex.x);
        float spread=mix(1.,.54,smoothstep(14.,100.,v));
        float tendon=cos((u/spread-10.5)*.3222);
        float extensor=pow(.5+.5*tendon,5.)*smoothstep(0.,27.,v)*(1.-smoothstep(62.,94.,v));
        float track=(u-.41*v+21.+sin(v*.16)*1.89);
        float vein=exp(-.27*track*track)*smoothstep(23.,45.,v)*(1.-smoothstep(78.,93.,v));
        float d1=v-33.+u*.18+.004*u*u;
        float d2=v-45.-u*.23+sin(u*.12)*2.;
        float d3=u-12.+.012*(v-54.)*(v-54.);
        float crease=exp(-d1*d1*1.4)+exp(-d2*d2*1.3)+exp(-d3*d3*1.4)*smoothstep(22.,52.,v)*(1.-smoothstep(66.,86.,v));
        float joint=exp(-pow(abs(v-21.)*.109,2.))*(.46+.54*pow(.5+.5*tendon,2.));
        float pad=exp(-pow(abs(v+9.)*.202,2.))+.68*exp(-pow(abs(v+38.)*.184,2.));
        diffuseColor.rgb*=exp(vec3(.096,-.139,-.127)*(.84*joint+.39*pad));
        psCavity=clamp(.31*crease+.197*joint,0.,.49);
        float relief=mix(-.27*crease,.32*extensor+.18*vein,back);
        normal=normalize(normal+vec3(dFdx(relief),-dFdy(relief),0.)*.68);
        diffuseColor.rgb*=mix(vec3(1.04,1.,.98)*(1.-.155*crease),vec3(1.)-vec3(.14,.032,.011)*vein,back);
      }
      roughnessFactor=clamp((matId==7.?.449:.622-.206*psOil)+psMatte+.138*grit.y+.08*coarse+.12*pit+.112*psCavity-.13*psDamp,.295,.91);
      // The broad grain remains readable after individual pores filter out.
      float street=smoothstep(1.6,4.,psMm)*(1.-smoothstep(14.,28.,psMm));
      vec3 grain=texture2D(psGrain,proj*.294).rgb-.5;
      normal=normalize(normal+street*.125*grain);
      if(matId==7.){
        // Lip furrows fan out from the midline and disappear at the
        // commissures. A thinner liquid film coats the wet inner margin.
        float x=psLocal.x*1000.,y=psLocal.y*1000.-1591.5;
        float width=1.-smoothstep(15.,27.,abs(x));
        float fullness=smoothstep(.026,.19,tex.y)*(1.-smoothstep(.63,.98,tex.y));
        float furrow=x*(3.15-.027*abs(y))+.23*sin(y*.82+x*.48)+mottled.x*.86+1.71*sin(.69*x);
        float line=pow(.5+.5*cos(furrow),6.)*(1.-smoothstep(.89,2.28,psMm))*fullness;
        psMoisture=width*fullness*(.67+.24*grit.x+.18*coarse)*(1.-.47*line);
        diffuseColor.rgb*=vec3(1.022,.941,.973)*(1.-.14*line);
        normal=normalize(normal+.163*vec3(dFdx(line),-dFdy(line),.0)+.052*bump);
        roughnessFactor=clamp(.476-.302*psMoisture+.071*line+.092*glands.x,.226,.62);
      }
    }else if(matId==10.){
      roughnessFactor=.105+.036*grit.x;
    }else if(matId==3.||matId==11.||matId==15.||matId==27.||matId==28.){
      if(matId==27.||matId==28.){
        float roots=texture2D(psGrain,vec2(tex.x*2.41+.014*sin(tex.y*18.),tex.y*.091)).g;
        float falloff=matId==27.?.123:.286;
        float cover=smoothstep(.0,falloff,tex.y+falloff*(roots-.5)*.67);
        psFiber=cover;
      }
      if(matId==15.||matId==11.){
        float width=max(.032,min(.35,fwidth(tex.x)*.46));
        float coverage=1.-smoothstep(.318-width,.496+width,abs(tex.x-.5));
        if(matId==15.)coverage*=1.-smoothstep(.62,1.,tex.y);
        else {
          float strand=texture2D(psGrain,vec2(tex.x*.074+.003*sin(tex.y*3.3+tex.x*7.),tex.y*.011)).g;
          coverage*=smoothstep(.056,.37,strand)*smoothstep(.0,.15,tex.y)*(1.-smoothstep(.63,1.,tex.y));
        }
        psFiber=coverage;
      }
      #ifdef ALPHA_TO_COVERAGE
        diffuseColor.a=psFiber;
      #else
        if(psFiber<fract(52.982*fract(dot(gl_FragCoord.xy+psPhase,vec2(.06711056,.00583715)))))discard;
      #endif
      float strand=texture2D(psGrain,vec2(tex.x*(matId==11.?.076:4.2),tex.y*.061)).r-.5;
      normal=normalize(normal+bump*.112);
      if(matId==27.||matId==28.){
        float wisps=texture2D(psGrain,vec2(tex.x*3.63+.014*sin(6.34*tex.y+8.1*tex.x),tex.y*.053)).g-.5;
        diffuseColor.rgb*=.912+wisps*.431;
      }
      diffuseColor.rgb*=1.+strand*.74+.19*fine;
      roughnessFactor=.673+.183*strand-.12*psDamp;
      float strandBias=.32*sin(37.*tex.x+sin(26.*tex.y))+.68*sin(128.*tex.x+sin(15.*tex.y)+2.47*strand);
      diffuseColor.rgb*=1.+.078*strandBias;
    }else if(matId==5.){
      // Refract through the corneal surface onto the iris behind the pupil
      // plane. Recover a view-space tangent frame in millimetres of iris UV.
      vec2 tx=dFdx(tex),ty=dFdy(tex);
      float orientation=sign(tx.x*ty.y-tx.y*ty.x);
      vec3 horizontal=normalize(dFdy(vViewPosition)*tx.y-dFdx(vViewPosition)*ty.y)*orientation;
      vec3 vertical=normalize(dFdx(vViewPosition)*ty.x-dFdy(vViewPosition)*tx.x)*orientation;
      vec3 ray=refract(-psEye,normal,.729);
      float beat=psTime*1.42+psGaze*27.;
      float tick=floor(beat),blend=smoothstep(.014,.092,fract(beat));
      vec2 gaze=mix(sin(vec2(3.45,1.42)*tick),sin(vec2(3.45,1.42)*(tick+1.)),blend)*vec2(.76,.39);
      vec2 xy=tex+vec2(dot(ray,horizontal),dot(ray,vertical))*1.63-gaze;
      float d=length(xy), iris=1.-smoothstep(5.87,6.27,d);
      float angle=atan(xy.y,xy.x)/6.283185+.5;
      float fibres=texture2D(psGrain,vec2(angle,d*.0022)).r;
      float rays=.59+.72*fibres+.22*sin(angle*327.+d*.81)+.144*cos(angle*642.-d*.61);
      vec3 hazel=mix(vec3(.096,.041,.018),vec3(.207,.103,.041),.5+.5*cos(angle*54.+d))*rays;
      hazel*=1.-.82*smoothstep(4.39,5.84,d);
      hazel*=.79-.25*xy.y/6.;
      hazel=mix(vec3(.005,.002,.002),hazel,smoothstep(2.1,2.53,d+.25*fibres));
      float capillary=.23*smoothstep(8.,14.,d)*smoothstep(.8,.99,sin(tex.y*5.8+2.*sin(tex.x*.7)+fine));
      diffuseColor.rgb.gb*=1.-capillary;
      diffuseColor.rgb=mix(diffuseColor.rgb,hazel,iris);
      roughnessFactor=.127+.033*grit.y;
      glint=xy-vec2(-1.62,1.92)-vec2(dot(psKey,horizontal),dot(psKey,vertical))*1.24;
    }else if(matId==16.||matId==17.||matId==23.){
      float incidence=abs(dot(normal,psEye));
      vec2 warp=vec2(tex.x*244.,psLocal.y*457.);
      float seam=pow(abs(sin(tex.x*31.416)),34.);
      float weave=texture2D(psGrain,warp/256.).a-.5;
      float pleat=.53+.47*sin(psLocal.y*235.+psLocal.z*53.+3.*sin(psLocal.x*39.+psFlex));
      float tension=psFlex*pleat*pleat;
      vec3 film=.5+.5*cos(vec3(2.2,4.15,6.2)+incidence*7.8+fine*.24+.841*sin(.442*psTime+psLocal.y*1.4));
      if(matId==16.)diffuseColor.rgb*=.838+.36*film;
      diffuseColor.rgb*=1.+.23*weave+.067*fine-.157*tension-.14*seam;
      vec3 warpNormal=texture2D(psGrain,vec2(tex.x*1.27,psLocal.y*.548)).rgb-.5;
      normal=normalize(normal+grit.rgb*.104+.128*warpNormal+vec3(dFdx(tension),-dFdy(tension),0.)*.52);
      if(matId==23.){
        float ribs=.5+.5*sin((psLocal.y+psLocal.z*.24)*946.);
        diffuseColor.rgb*=.78+.25*ribs;roughnessFactor=.615+.118*coarse;
      }else{
        float layer=matId==17.?.58:.269;
        diffuseColor.rgb*=mix(vec3(1.),.64+.78*film,layer);
        metalnessFactor=.208+.14*(1.-incidence);
        roughnessFactor=.403+.16*weave+.04*coarse;
        if(matId==17.){
          float density=.38+.38*(1.-incidence)+.09*seam+.063*weave;
          diffuseColor.a=mix(density,.88,smoothstep(.962,.996,tex.y));
        }
      }
    }else if(matId==18.||matId==19.||matId==22.||matId==25.){
      float grazing=1.-abs(dot(normal,psEye));
      float dirt=smoothstep(.24,.57,coarse+.31*fine);
      float polish=.5+.5*cos(proj.x*2470.+sin(proj.y*419.));
      float graze=texture2D(psGrain,proj*vec2(.44,5.3)).b;
      float score=smoothstep(.82,.989,graze)*smoothstep(.034,.44,coarse);
      if(matId==18.||matId==25.){
        metalnessFactor=matId==25.?.035:.146;
        roughnessFactor=.284+.093*coarse+.079*fine+.088*dirt;
        diffuseColor.rgb*=1.+.024*grit.x+.038*coarse;
        if(matId==25.){
          float edge=1.-smoothstep(.021,.055,min(min(tex.x,tex.y),min(1.-tex.x,1.-tex.y)));
          float scuff=smoothstep(.66,.9,graze)*edge;
          float skinRipples=texture2D(psGrain,proj*2.39).g-.5;
          vec2 pad=(proj-vec2(.041,2.343))*vec2(93.,69.);
          float ridges=.52+.48*cos(length(pad)*172.+sin(13.*pad.x));
          float smudge=exp(-dot(pad,pad))*ridges;
          roughnessFactor+=.13*smudge+.12*scuff+.048*skinRipples;
          diffuseColor.rgb*=1.-.103*scuff;
          normal=normalize(normal+.022*vec3(dFdx(skinRipples),dFdy(skinRipples),.0));
        }
        diffuseColor.rgb*=mix(vec3(1.),vec3(.86,1.037,1.081),grazing*grazing);
      }else if(matId==19.){
        roughnessFactor=.286+.094*fine+.092*graze;
        metalnessFactor=.79;diffuseColor.rgb*=.94+.072*polish+.091*fine;
      }else {roughnessFactor=.108+.059*coarse;metalnessFactor=.411;}
      normal=normalize(normal+(.019+score*.11)*bump);
      diffuseColor.rgb*=1.-.079*dirt+.228*score;
      roughnessFactor+=.193*score+(matId==25.?.069:0.);
    }else if(matId==32.){
      // Milling follows each plate's local UV, including curved forearms.
      float edge=min(min(tex.x,tex.y),min(1.-tex.x,1.-tex.y));
      psEdge=1.-smoothstep(.009,.039,edge);
      vec2 feed=vec2(tex.x,tex.y+.056*tex.x+.013*sin(tex.x*6.28));
      vec3 grain=texture2D(psGrain,feed*vec2(.119,3.08)).rgb-.5;
      float fineLine=sin(1393.*feed.y+grain.x*1.89)*exp(-688.*fwidth(feed.y));
      vec2 worn=vec2(tex.x-.32*tex.y,tex.y+.32*tex.x);
      float mark=texture2D(psGrain,worn*vec2(.233,2.92)).r;
      psCut=smoothstep(.785,.973,mark)*smoothstep(.021,.37,.183+grain.g);
      float bead=1.-smoothstep(.002,.011,abs(edge-.053));
      diffuseColor.rgb*=1.08+.203*grain.y+.079*fineLine+.71*psEdge+.378*psCut-.323*bead;
      metalnessFactor=.872;
      roughnessFactor=clamp(.423+.162*grain.r+.089*coarse-.174*psEdge+.129*psCut,.18,.68);
      normal=normalize(normal+psT*(.049*grain.y+.012*fineLine)+.051*bump+.117*vec3(dFdx(psCut),-dFdy(psCut),0.));
    }else if(matId==30.||matId==31.){
      float panel=tex.x*6.+psLocal.y*1.487;
      float bias=sin(panel*3.14159265);
      vec2 warp=vec2(proj.x+proj.y,proj.x-proj.y)*539.;
      float thread=cos(warp.x*6.28)*cos(warp.y*6.28)*exp(-length(fwidth(warp))*1.72);
      float nap=texture2D(psGrain,warp/244.).a-.5;
      float channel=1.-smoothstep(.04,.091,abs(bias));
      float rolled=1.-smoothstep(.09,.24,abs(bias));
      diffuseColor.rgb*=.89+.08*thread+.125*rolled-.32*channel+.276*fine;
      normal=normalize(normal+grit.rgb*.19+vec3(dFdx(bias),dFdy(bias),0.)*.14*rolled);
      roughnessFactor=matId==30.?clamp(.862+.105*coarse+.083*nap-.081*rolled,.68,.981):.62+.123*coarse-.165*rolled;
      if(matId==30.)diffuseColor.rgb*=.862+.38*nap+.31*thread;
      if(matId==31.)diffuseColor.a=.812-.26*tex.y+.113*rolled;
    }else if(matId==26.){
      float nap=texture2D(psGrain,proj*9.4).b-.5;
      float tension=psFlex*(.5+.5*sin(psLocal.y*238.+.96*sin(psLocal.x*36.)));
      float welt=1.-smoothstep(.0,.024,abs(fract(tex.x*8.)-.5));
      diffuseColor.rgb*=.86+.16*nap+.19*fine-.176*tension-.19*welt;
      roughnessFactor=.502+.19*nap+.106*coarse+.164*tension;
      normal=normalize(normal+grit.rgb*.141+vec3(dFdx(tension),-dFdy(tension),0.)*.38);
    }else if(matId==29.){
      float rim=pow(1.-abs(dot(psEye,normal)),3.);
      float smoke=texture2D(psGrain,proj*.54).b;
      diffuseColor.a=.33+.47*rim+.042*smoke;
      metalnessFactor=.75;roughnessFactor=.101+.069*smoke;
      normal=normalize(normal+grit.rgb*.009);
    }else if(matId==21.){
      float d=length(tex),a=atan(tex.y,tex.x);
      float leaf=fract(a*1.27324-d*.149+.061*sin(psTime*.46));
      float groove=smoothstep(.012,.055,leaf);
      vec3 shutter=mix(vec3(.008,.013,.016),vec3(.122,.149,.146),leaf)*groove;
      vec3 lens=vec3(.009,.037,.054)*(.63+.37*sin(4.1*a+d*12.));
      diffuseColor.rgb=mix(lens,shutter,smoothstep(.317,.364,d));
      diffuseColor.rgb+=vec3(.101,.191,.163)*(1.-smoothstep(.003,.028,abs(d-.679)));
      roughnessFactor=.158+.033*grit.x;metalnessFactor=.614;
    }else if(matId==20.||matId==24.){
      if(matId==24.&&texture2D(psSeal,tex).a<.46)discard;
      metalnessFactor=.21;roughnessFactor=.29;
    }else if(matId==8.){
      roughnessFactor=.143+.064*coarse;metalnessFactor=.28;
    }else if(matId==6.){
      metalnessFactor=.91;roughnessFactor=.25+.13*coarse;
    }else{
      if(matId==4.){
        vec4 petals=texture2D(psPattern,tex*vec2(2.17,1.75));
        diffuseColor.rgb=mix(diffuseColor.rgb,petals.rgb,petals.a*.91);
      }
      if(matId==13.){
        float band=fract((psLocal.y+.0018*sin(17.*psLocal.x+18.*psLocal.z))*20.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.705,.58),smoothstep(.37,.408,band)*(1.-smoothstep(.92,.96,band)));
      }
      if(matId==14.){
        float u=fract(tex.x*33.);
        float line=1.-smoothstep(.021,.064,abs(abs(u-.5)-.121));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.732,.62),line*.81);
      }
      vec4 yarn=texture2D(psGrain,proj*4.3);
      float folds=sin(80.*psLocal.y+sin(psLocal.x*27.)*1.6+sin(psLocal.z*22.));
      diffuseColor.rgb*=1.+.21*(yarn.a-.5)+.12*coarse+.06*fine+.018*folds-.16*psDamp;
      // Skin influence overlap measures compression around rotating joints.
      // Fine, diagonal puckers settle down as a knee or elbow straightens.
      float y=psLocal.y,sideMask=smoothstep(.128,.211,abs(psLocal.x));
      float elbow=sideMask*exp(-pow(abs(y-1.152)*16.,2.));
      float waist=(1.-sideMask)*exp(-pow(abs(y-1.101)*11.,2.));
      float knee=exp(-pow(abs(y-.51)*13.,2.));
      float amount=(.15+psFlex*1.89)*(elbow+waist*.9+knee);
      float pinch=sin(y*269.+sin(psLocal.z*34.)*2.6+sin(psLocal.x*27.)*2.4+psFlex*1.28);
      float seam=(.5+pinch*.5);
      float tuck=.5+.5*cos(y*119.+3.4*sin(psLocal.x*21.+psFlex)+psLocal.z*28.);
      float depression=(seam*seam*seam+.72*tuck*tuck)*amount;
      normal=normalize(normal+vec3(dFdx(depression),-dFdy(depression),0.)*.51);
      diffuseColor.rgb*=1.-.195*min(depression,1.4);
      if(matId==2.){
        // Double topstitching follows the leg's angular coordinate. The pockets,
        // yoke and fly use bind-space landmarks so they stay fixed to the cloth.
        vec2 xy=vec2(abs(psLocal.x),psLocal.y);
        float side=abs(abs(tex.x-.5)-.25)*.44;
        float thread=abs(side-.0025);
        float fade=1.-smoothstep(.00055,.0031,fwidth(side));
        float stitch=smoothstep(.35,.55,fract(xy.y*216.));
        float wash=1.-smoothstep(.02,.09,abs(xy.x-.094));
        float wear=(.20+.15*cos(xy.y*13.))*wash*smoothstep(.023,.09,psLocal.z);
        float joint=exp(-pow(abs(xy.y-.505)*15.,2.))+exp(-pow(abs(xy.y-.815)*21.,2.));
        float wrinkle=sin(xy.y*181.+sin(36.*xy.x)*1.7+fine*.33);
        diffuseColor.rgb*=1.+.021*folds+.11*fine+.19*grit.a+wear+.062*joint*wrinkle;
        diffuseColor.rgb*=1.-.35*(1.-smoothstep(0.,.004,side));
        if(xy.y>.802){
          float edge;
          if(psLocal.z<0.){
            vec2 q=vec2(xy.x-.085,xy.y-.918);
            float hem=.056-abs(q.x)*.37;
            float pocket=max(abs(q.x)-.053,max(-q.y-hem,q.y-.041+.12*q.x));
            float yoke=abs(xy.y-.974-.13*xy.x);
            edge=min(abs(pocket),yoke);
            diffuseColor.rgb*=1.-.10*(1.-smoothstep(-.006,.0,pocket));
            stitch=smoothstep(.29,.67,fract((xy.x+xy.y)*216.));
          }else{
            float fly=length(vec2(xy.x,max(.92-xy.y,0.)));
            float facing=abs(length(vec2(xy.x-.182,xy.y-1.042))-.099);
            edge=min(facing,psLocal.x>0.?abs(fly-.027)+max(0.,.903-xy.y):1.);
            edge=min(edge,fly);
          }
          thread=min(thread,abs(edge-.0026));
          diffuseColor.rgb*=1.-.29*(1.-smoothstep(.0005,.004,edge));
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.19,.09),
          .64*fade*(.52+.48*stitch)*(1.-smoothstep(.0002,.00128,thread)));
      }
      roughnessFactor=.81+.12*coarse+.19*grit.b-.18*psDamp;
      normal=normalize(normal+bump*.096+vec3(0.,.016*folds,0.));
    }
    if(sewn){
      // Evaluate the pattern in bind coordinates. Relative rotation
      // between the chest, clavicle and arm increases the compression.
      bool collar=psTailor.x>11.5,sleeve=psTailor.x>9.5&&!collar;
      float theta=abs(tex.x-.5)*6.283185,along=tex.y;
      float outside=min(theta,3.141593-theta);
      float dart=.69+.435*smoothstep(.0,.59,along)-.098*max(0.,2.*along-1.);
      float shoulder=outside-dart;
      float edge=shoulder*mix(.067,.176,smoothstep(.0,.43,along));
      float lengthwise=(1.499-psLocal.y)+.024*outside;
      float crease=0.,shade=1.;
      float armLift=min(1.,sqrt(max(0.,psFlex))*1.77);
      float bias=(psLocal.x<0.?-.61:.33);
      if(collar){
        edge=(tex.y-.339)*.064;
        lengthwise=theta*.062;
        float ridge=.5+.5*cos(181.*theta);
        shade*=.933+.128*ridge;
        crease=.00012*ridge;
      }else if(sleeve){
        edge=(theta-1.41)*.059;
        float bend=psLocal.y-1.286+.043*cos(1.36*theta+bias);
        float pinch=exp(-pow(abs(bend)*12.2,2.));
        float wave=sin(bend*147.+1.4*armLift+1.2*sin(theta*2.2));
        crease=(.0011+.0026*armLift)*wave*pinch;
        shade*=1.+wave*pinch*(.084+.145*armLift);
        // A second line turns around the cuff above the folded edge.
        // Approximate the length along the circumference in metres.
        if(psLocal.y>1.184&&psLocal.y<1.218&&along<.55){
          edge=psLocal.y-1.202;
          lengthwise=theta*.06;
        }
      }else{
        float collarShadow=1.-smoothstep(.009,.097,along);
        float armhole=smoothstep(.04,.35,along)*(1.-smoothstep(.67,.99,along));
        float pull=exp(-pow(abs(shoulder)*1.72,2.))*armhole;
        float clavicle=along-.316+.105*sin(theta)-.014*sin(8.*theta);
        float ridge=exp(-pow(abs(clavicle)*21.,2.))*smoothstep(.027,.32,outside);
        float hollow=exp(-pow(abs(clavicle-.067)*28.,2.))*smoothstep(.027,.32,outside);
        float pullY=along+.133*shoulder+.013*bias+.034*armLift;
        float tuck=exp(-pow(abs((pullY-.35-.037*sin(3.4*theta))*29.),2.));
        float fold=exp(-pow(abs((pullY-.438-.072*cos(4.2*theta+bias))*26.),2.));
        float under=exp(-pow(abs(along-.612+.20*shoulder-.032*armLift)*17.,2.));
        float tension=(.71+armLift)*pull;
        // A pair of unequal bias folds fan out from the collar fastening.
        // Keep both fadeouts soft where they meet the sternum and sleeve.
        float sweep=along-.117-.186*outside+.036*sin(4.7*theta+bias)+bias*.065;
        float gather=sin(48.*sweep+.8*armLift)*exp(-pow(abs(sweep)*10.9,2.));
        gather*=smoothstep(.11,.53,outside)*(1.-smoothstep(.94,1.48,outside));
        float pinch=tension*(fold-.81*tuck)+gather*(.68+.37*armLift);
        crease=.0019*ridge-.00121*hollow+.00214*pinch-.0031*under*pull;
        shade*=1.-.27*collarShadow+.056*ridge-.098*hollow+.157*pinch-.221*under*pull;
        shade*=1.-.12*smoothstep(.002,.012,edge);
      }
      // Both rows of backstitch follow the seam, with a depressed stitch
      // channel and a small raised binding on the outside of the sleeve.
      float channel=1.-smoothstep(.0003,.0017,abs(edge));
      float piping=1.-smoothstep(.00035,.00165,abs(edge-.00215));
      float thread=1.-smoothstep(.00018,.0008,abs(abs(edge)-.0041));
      thread*=smoothstep(.0,.133,fract(lengthwise*293.))*(1.-smoothstep(.62,.77,fract(lengthwise*293.)));
      float fineFade=1.-smoothstep(.00045,.00282,fwidth(edge));
      shade*=1.+fineFade*(.553*piping-.661*channel+.55*thread);
      diffuseColor.rgb+=vec3(.069,.054,.031)*fineFade*thread;
      crease+=fineFade*(.00114*piping-.001*channel+.00024*thread);
      float twill=sin(6130.*psLocal.y+2180.*psLocal.x+3320.*psLocal.z);
      shade+=.072*twill*(1.-smoothstep(.00026,.0015,fwidth(psLocal.y)));
      // Convert the millimetre relief to a view-space surface gradient.
      vec3 du=-dFdx(vViewPosition),dv=-dFdy(vViewPosition);
      vec3 a=cross(dv,psBaseN),b=cross(psBaseN,du);
      float det=dot(du,a);
      vec3 grad=(a*dFdx(crease)+b*dFdy(crease))*sign(det)/max(1.e-10,abs(det));
      normal=normalize(normal-grad*inversesqrt(max(1.,dot(grad,grad)*2.)));
      roughnessFactor=clamp(roughnessFactor+.09-.135*fineFade*piping,.282,.875);
      diffuseColor.rgb*=clamp(shade,.24,1.71);
    }
    `).replace('#include <opaque_fragment>',`
    if(matId==0.||matId==7.||matId==12.){
      float ndl=dot(psBaseN,psKey);
      vec3 locus=vec3(abs(psLocal.x),psLocal.y,psLocal.z)*1000.;
      float radius=.145+.149*smoothstep(87.,114.,locus.z)*exp(-pow(abs(locus.y-1628.)*.049,2.));
      radius+=.12*smoothstep(69.,78.,locus.x)*smoothstep(1565.,1616.,locus.y);
      vec3 integrated=texture2D(psDiffusion,vec2(.5+.5*ndl,radius)).rgb;
      vec3 spread=max(vec3(0.),integrated-max(0.,ndl));
      float exposure=length(reflectedLight.directDiffuse)/
        max(.001,.318*max(.087,ndl)*length(diffuseColor.rgb*psSkinKey));
      float keyVisibility=mix(.23,1.,smoothstep(.027,.57,exposure));
      outgoingLight+=diffuseColor.rgb*psSkinKey*spread*.38;
      float ear=smoothstep(.068,.081,abs(psLocal.x))*(1.-smoothstep(.024,.036,abs(psLocal.z)));
      float nose=smoothstep(.101,.117,psLocal.z)*(1.-smoothstep(.006,.017,abs(psLocal.y-1.622)));
      float rim=1.-clamp(dot(psEye,psBaseN),0.,1.);
      float transmitted=pow(max(0.,dot(-psKey,psEye)),2.)*(.16+.84*rim);
      float thin=max(ear,nose)*smoothstep(1.56,1.615,psLocal.y);
      outgoingLight+=psSkinKey*vec3(.132,.039,.017)*thin*(transmitted+.114*max(0.,-ndl));
      float lobe=max(0.,dot(psHalf,normal));
      float spec=(.005+.003*coarse)*pow(lobe,21.)+(.005+.021*psOil)*pow(lobe,127.);
      spec+=psMoisture*(.026*pow(lobe,49.)+.067*pow(lobe,186.));
      outgoingLight+=psMoisture*vec3(.033,.026,.023)*pow(max(0.,dot(psEye,normal)),14.);
      // Occlude microfacet reflections in the folds as well as the custom
      // oil lobes. Diffuse scattering can still reach those recesses.
      outgoingLight=max(vec3(0.),outgoingLight-psCavity*(reflectedLight.directSpecular+reflectedLight.indirectSpecular));
      outgoingLight+=psSkinKey*spec*keyVisibility*max(ndl,0.)*(1.-psCavity)*clamp(1.-psMatte*2.4,.46,1.45);
      // Backlit vellus fibres soften grazing angles.
      float down=texture2D(psGrain,proj*vec2(8.7,2.01)).r;
      float rimHair=.29+1.68*smoothstep(.27,.71,down);
      outgoingLight+=sqrt(diffuseColor.rgb)*psSkinKey*pow(rim,3.83)*(.016+.032*transmitted)*rimHair*(1.-psCavity);
    }
    if(matId==3.||matId==11.||matId==15.||matId==27.||matId==28.){
      // Two shifted longitudinal lobes, cuticle reflection and internal
      // transmission. Strand slope carries through the mid-distance cards.
      float slope=texture2D(psGrain,tex*vec2(.62,.043)).g-.5;
      float along=dot(psT,psHalf),bend=dot(psBaseN,psHalf);
      float first=along+(.091+.064*slope)*bend;
      float second=along-(.237+.105*slope)*bend;
      float keyLobe=exp(-104.*first*first),backLobe=exp(-31.*second*second);
      float direct=max(0.,dot(psBaseN,psKey));
      float weight=matId==15.?.004:matId==28.?.005:.012;
      vec3 tint=sqrt(max(diffuseColor.rgb,vec3(.001)));
      outgoingLight+=direct*psSkinKey*weight*(vec3(.98,.94,.90)*keyLobe+backLobe*tint*3.1);
      outgoingLight+=tint*.041*exp(-11.*pow(abs(dot(psT,psEye)+.136),2.))*(.41+.59*direct);
    }
    if(matId==10.) outgoingLight+=psSkinKey*(.014+.21*pow(psSunStretch,63.));
    if(matId==5.){
      float catchlight=1.-smoothstep(.22,.89,length(glint*vec2(1.,1.27)));
      float windowDot=1.-smoothstep(.06,.38,length(glint+vec2(-.92,.31)));
      outgoingLight+=vec3(1.,.953,.855)*(.91*catchlight+.47*windowDot)*min(1.,length(psSkinKey));
      outgoingLight+=vec3(.017,.023,.032)*smoothstep(-1.9,2.3,tex.y);
    }
    if(matId==25.){
      float thin=max(smoothstep(.043,.069,abs(psLocal.x))*(1.-smoothstep(1.65,1.76,psLocal.y)),1.-smoothstep(.87,.912,psLocal.y));
      float scatter=pow(max(0.,dot(-psKey,psEye)),2.)*.25+.087*max(0.,.4-dot(psKey,psBaseN));
      outgoingLight+=psSkinKey*vec3(.73,.54,.31)*thin*scatter;
      outgoingLight+=vec3(.043,.117,.118)*thin*pow(1.-abs(dot(psBaseN,psEye)),2.);
    }
    if(matId==22.){
      float f=1.-abs(dot(psBaseN,psEye));
      outgoingLight+=vec3(.069,.134,.172)*f*f;
    }
    if(matId==32.){
      vec3 tangent=normalize(psT+.00003*vec3(1.,0.,0.));
      vec3 across=cross(tangent,psBaseN);
      float l=dot(psHalf,tangent),w=dot(psHalf,across);
      float highlight=exp(-350.*l*l-17.*w*w)*max(.0,dot(psBaseN,psKey));
      float rim=pow(1.-abs(dot(psBaseN,psEye)),3.);
      outgoingLight+=psSkinKey*(.111*highlight+.044*psEdge)*(.84+.54*psCut)*max(0.,dot(psBaseN,psKey));
      outgoingLight+=vec3(.074,.097,.124)*psEdge*(.28+.72*rim);
    }
    if(matId==19.){
      float brushed=dot(psT,psHalf);
      outgoingLight+=psSkinKey*.017*exp(-80.*brushed*brushed)*max(0.,dot(normal,psKey));
    }
    if(matId==31.){
      float edge=1.-smoothstep(.0,.028,min(1.-tex.y,min(tex.x,1.-tex.x)));
      float thread=pow(abs(sin(tex.x*65.974)),43.);
      float wash=exp(-pow(abs(psWave-.061-tex.y*.057)*54.,2.));
      outgoingLight+=vec3(.86,.488,.15)*(.677*edge+.075*thread)*(1.+1.74*wash);
    }
    if(matId==20.||matId==24.)outgoingLight+=diffuseColor.rgb*(1.59+2.38*exp(-pow(abs(psWave-.08)*27.,2.)));
    if(matId==16.||matId==17.){
      float shine=exp(-pow(abs(psWave-.06-.049*tex.y)*79.,2.));
      outgoingLight+=vec3(.118,.213,.237)*shine*(.56+.44*sin(tex.x*427.));
    }
    if(matId==21.){
      float d=length(tex),beam=.51+.49*cos(atan(tex.y,tex.x)*8.+psTime*.72);
      outgoingLight+=vec3(.046,.256,.232)*beam*(1.-smoothstep(.013,.054,abs(d-.531)));
      outgoingLight+=vec3(.117,.225,.281)*(1.-smoothstep(.021,.166,length(tex-vec2(-.181,.243))));
    }
    if(matId==29.)outgoingLight+=vec3(.021,.058,.082)*pow(1.-abs(dot(normal,psEye)),1.596);
    #include <opaque_fragment>
    #ifdef ALPHA_TO_COVERAGE
      if(matId==11.||matId==15.||matId==27.||matId==28.)gl_FragColor.a=psFiber;
    #endif
    `);
  };
  material.gauze=game.render.prepareMaterial(gauze,{wetness:false,key:'ps-veil-10k',onBeforeCompile:compile});
  return game.render.prepareMaterial(material,{wetness:false,key:'ps-tailored-10k',onBeforeCompile:compile});
}
