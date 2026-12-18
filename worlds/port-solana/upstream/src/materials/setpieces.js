// Inherit owner shaders, transforms, colour IDs, shadow batches and LODs.
// Metre coordinates are taken before instancing so wear travels with each lift.
const varying='varying vec3 psCasting;\n';
const grain=/* glsl */ `
float psCastHash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.14369,.17951,.12731));
  q+=dot(q,q.yzx+19.73);
  return fract((q.x+q.y)*q.z);
}
float psCastNoise(vec2 p){
  vec2 a=floor(p),t=fract(p);
  t=t*t*(3.-2.*t);
  return mix(mix(psCastHash(a),psCastHash(a+vec2(1,0)),t.x),
             mix(psCastHash(a+vec2(0,1)),psCastHash(a+1.),t.x),t.y);
}
// Surface gradient of a relief in metres. Clamp the steepest chip walls.
// Differentiate the view position, avoiding lost precision far from origin.
vec3 psCastBump(vec3 n,vec3 eye,float h){
  vec3 dx=dFdx(eye),dy=dFdy(eye);
  vec3 a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  vec3 grad=a*dFdx(h)+b*dFdy(h);
  return normalize(n-sign(det)*grad/max(max(abs(det),1.e-10),1.52*length(grad)));
}
`;

const ruin=/* glsl */ `
  {
    vec3 p=psCasting;
    vec3 face=normalize(cross(dFdx(p),dFdy(p)));
    vec3 axis=abs(face);
    vec2 wall=vec2(p.x+.71*p.z,p.y);
    vec2 uv=axis.y>max(axis.x,axis.z)?p.xz:(axis.x>axis.z?p.zy:p.xy);
    float px=max(.0004,max(length(dFdx(p)),length(dFdy(p))));
    float fine=1.-smoothstep(.007,.03,px);
    float flake=psCastNoise(uv*vec2(4.6,6.3));
    float flint=psCastNoise(uv*29.1+.42*flake);
    float grit=mix(.5,psCastNoise(uv*94.),fine);
    float mortar=flint*.69+grit*.31;
    float chip=smoothstep(.54,.69,mortar)*fine;
    float pit=smoothstep(.69,.82,1.-mortar)*fine;
    // Exposure on the shaded sides of the piers. The trapped basin sits
    // below the first lift of concrete and extends behind the low sill.
    float pool=1.-smoothstep(.87,1.13,length((p.xz-vec2(-1,4.2))/vec2(9.44,5.47)));
    float level=p.y-psWaterline+.049*(flake-.5)+.019*(grit-.5);
    float seep=pool*(1.-smoothstep(.012,.23+flake*.23,level));
    float salt=pool*(1.-smoothstep(.005,.037+px,abs(level-.155-.033*flint)));
    float wet=pool*(1.-smoothstep(.026,.135,level));
    float shade=clamp(.51+.26*face.y-.33*face.z,0.,1.);
    float streak=psCastNoise(wall*vec2(8.5,.47)+.14*flake);
    float damp=clamp(.48*seep+.42*shade+.39*streak,0.,1.);
    float green=smoothstep(.625,.745,.4*damp+.28*flake+.23*flint+.09*grit);
    float chalk=smoothstep(.698,.755,.41*flake+.24*damp+.35*flint)*(.2+.8*fine);
    // Fractures open from the strangler roots on the piers and shelves.
    // A lower-frequency warp supplies the branch, grit breaks the lip.
    vec2 tree=p.xz-(p.x< -12.?vec2(-14.32,5.16):p.x< -5.?vec2(-8.87,.07):
                    p.x<6.?vec2(-1.,.38):vec2(14.4,-.12));
    float reach=1.-smoothstep(.7,3.2,length(tree));
    float split=axis.y>.65?tree.x+.49*tree.y:tree.x+.61*tree.y+.186*(p.y-3.7);
    float fork=split+.32*(psCastNoise(uv*1.57)-.5)+.076*(flake-.5)+.027*(grit-.5);
    float line=min(abs(fork),abs(fork+.43*(p.y+tree.y-3.96))+.005);
    float fissure=reach*(1.-smoothstep(.004,.017+px,line))*min(1.,.023/px);
    float lip=reach*(1.-smoothstep(.012,.053+.036*flint+px,line));
    // Bleed starts below cut rods along the broken slab edges and at the
    // three sheared heads. Downward capillary fans taper into sparse tails.
    vec3 head=p.x<3.?vec3(-.755,6.93,.08):p.x<11.?vec3(6.61,1.73,.15):vec3(14.21,5.46,-.17);
    float cap=1.-smoothstep(.7,1.34,distance(p.xz,head.xz));
    float ledge=p.y>4.58?7.92:4.08;
    float fall=mix(ledge,head.y,cap)-p.y;
    float bank=mix(1.-smoothstep(1.47,2.23,abs(p.z-.45)),1.,cap);
    float run=psCastNoise(vec2((wall.x+.023*(flake-.5))*17.6,fall*.69));
    float rust=bank*(1.-axis.y)*smoothstep(-.14,.14,fall)*(1.-smoothstep(.21,1.8,fall));
    rust*=smoothstep(.41,.77,.61*run+.26*streak+.13*grit);
    vec3 base=diffuseColor.rgb;
    base*=1.+.29*chip-.45*pit+.28*(grit-.5);
    base=mix(base,vec3(.246,.191,.127)*(.48+grit),chip*.29);
    base=mix(base,vec3(.071,.104,.024)*(.42+flint),green*.62);
    base=mix(base,vec3(.267,.296,.162)*(.47+grit),chalk*.42);
    base=mix(base,vec3(.203,.055,.013)*(.34+.84*grit),.79*rust);
    base=mix(base,vec3(.332,.292,.191),salt*.28);
    diffuseColor.rgb=base*(1.-.29*seep-.16*wet)*(1.-.77*fissure)*(1.-.24*lip);
    roughnessFactor=mix(min(.97,roughnessFactor+.12*pit+.09*green),.177,wet*.83+.13*seep);
    float relief=.0017*chip-.0026*pit+.00065*(grit-.5)+.0018*green-.007*lip-.008*fissure;
    normal=psCastBump(normal,-vViewPosition,relief);
  }
`;

const trench=/* glsl */ `
  // The moving access arms share the rail's material. They must not
  // inherit the marks on the stationary concrete directly beneath them.
  #ifndef USE_INSTANCING
  {
    vec3 p=psCasting,a=abs(p);
    float px=max(.0005,max(length(dFdx(p)),length(dFdy(p))));
    // The plinth, platform and galleries are merged into this same draw.
    // Use the existing valve and handrail colours, including their light IDs.
    float deck=step(10.02,p.y);
    if(p.y<13.94 && a.x<30.74 && (a.z>9.81 || deck>.5) &&
       (a.z<31.62 || (a.z<34.45 && p.x< -7.5))){
      vec3 axis=abs(normal*mat3(viewMatrix));
      vec2 st=axis.y>.68?p.xz:(axis.x>.68?p.zy:p.xy);
      float nearDetail=1.-smoothstep(.014,.114,px);
      float grit=mix(.5,psCastNoise(st*24.7),nearDetail);
      float castTone=psCastNoise(st*.762+.153*grit);
      float wash=psCastNoise(st*vec2(3.19,.238)+.047*grit);
      vec3 col=diffuseColor.rgb;
      float coating=smoothstep(.054,.17,col.r-col.b);
      float cement=smoothstep(.007,.023,col.g-col.b)*smoothstep(.105,.18,col.g)*(1.-coating);
      float splash=(1.-smoothstep(.33,2.95,p.y+.59*(wash-.5)));
      float lip=1.-smoothstep(.022,.089+px,abs(p.y-8.68));
      float drip=smoothstep(.474,.86,wash*.68+.32*grit)*(1.-axis.y);
      float carbon=(1.-smoothstep(9.6,13.1,a.z))*(.18+.24*drip);
      float stair=step(30.61,a.z)*step(p.x,-7.5)*smoothstep(.66,.86,axis.y);
      float nose=abs(fract((p.x+15.375)/.30833+.5)-.5)*.30833;
      float tread=(1.-smoothstep(.007,.026+px,nose))*stair*min(1.,.05/px);
      float flint=cement*smoothstep(.595,.79,grit);
      float fade=.09+.24*splash+.31*lip;
      col*=1.+.27*(castTone-.5)+.16*(grit-.5)-.26*splash-.37*flint-.27*drip-carbon;
      col=mix(col,vec3(.122,.053,.024)*(.56+grit),fade*drip*(1.-cement));
      diffuseColor.rgb=mix(col,vec3(.295,.29,.251),tread*.66);
      roughnessFactor=clamp(mix(.464,.832,cement)+.14*(grit-.5)+.16*drip-.157*tread,.19,.961);
      metalnessFactor=mix(.687,.032,max(cement,coating))+.143*tread;
      normal=psCastBump(normal,-vViewPosition,nearDetail*(mix(.00085,.0029,cement)*grit-.0022*flint-.0019*tread));
    }else if(p.y<10.02 && a.z<14.4){
      float up=abs((normal*mat3(viewMatrix)).y);
      vec2 uv=up>.68?p.xz:p.xy;
      float fine=1.-smoothstep(.018,.094,px);
      float grit=mix(.5,psCastNoise(uv*45.),fine);
      float stone=psCastNoise(uv*6.9+.36*grit);
      float drift=psCastNoise(uv*vec2(.43,.61));
      // Each diverter vane carries a different temper front. Keep the
      // mineral walls, angled fences and metal separate in the same draw.
      float mouth=9.43+.413*max(0.,a.x-28.);
      // The current inner steel liner terminates at |Z| = 9.575 m.
      float inside=1.-smoothstep(mouth+.17,mouth+.38,a.z);
      float fence=step(26.38,a.x)*(1.-smoothstep(.42,.79,abs(a.z-mouth+.15*p.y-.46)));
      float vane=step(.74,p.y)*step(a.x,13.52)*step(a.z,8.37);
      float steel=max(vane,fence);
      float cover=max(steel,inside*(1.-smoothstep(8.51,9.99,p.y)));
      // The outboard engines sit 7.2 m either side of the ridge. Measure
      // distance along the incline, not across the horizontal projection.
      // Anchor the worn lip to each real vane's top face (0.097 m thick
      // above its centre). Stagger the butt welds on adjacent courses.
      float lateral=up>.68?p.z:p.y;
      float along=(a.x-.667)/.755;
      float row=floor(along+.5);
      float crossSeam=abs(fract(along)-.5)*.815;
      float stagger=psCastHash(vec2(row,sign(p.x)));
      float joint=p.z/2.73+.92*stagger;
      vec2 cell=vec2(row,floor(joint));
      float plate=psCastHash(cell+vec2(37.,9.))-.5;
      float weld=abs(fract(joint+.5)-.5)*2.73;
      float seam=min(crossSeam,weld);
      float bevel=(1.-smoothstep(.014,.042+px,crossSeam))*min(1.,.062/px);
      float bead=(1.-smoothstep(.006,.021+px,weld))*min(1.,.036/px);
      float edge=(1.-smoothstep(.018,.134+px,seam))*vane;
      float jet=smoothstep(.1,1.95,psLaunchTime-a.x*.031);
      float charred=smoothstep(.4,4.52,psLaunchTime-a.x*.037);
      float grain=psCastNoise(uv*vec2(1.37,1.8)+.38*drift);
      float haze=.52*(drift-.5)+.31*(grain-.5)+.17*(stone-.5);
      float range=length(vec2((a.x-7.2)*1.08,p.z));
      // Heat diffuses across the weld and is lost at the exposed edges.
      // Old temper survives cooling. A fresh launch broadens the hot zone.
      float radius=range+1.38*haze+.54*plate+.32*edge-.31*bead+.14*bevel;
      radius+=.58*(1.-jet);
      vec3 tint=vec3(.371,.369,.349);
      tint=mix(tint,vec3(.395,.321,.201),1.-smoothstep(4.11,5.32,radius));
      tint=mix(tint,vec3(.271,.152,.067),1.-smoothstep(2.67,3.91,radius));
      tint=mix(tint,vec3(.137,.086,.111),1.-smoothstep(1.58,2.57,radius));
      tint=mix(tint,vec3(.039,.072,.124),1.-smoothstep(.79,1.56,radius));
      float mill=mix(.5,psCastNoise(vec2(a.x*51.,p.z*2.7)),fine);
      vec3 temper=tint*(1.+.19*plate+.12*(mill-.5)+.23*haze);
      temper*=1.-.33*bevel+.18*bead;
      // Carbon travels outward along the two cuts. Narrow parallel
      // deposits spread into a broken fan downstream of each hot spot.
      float run=a.x-7.2;
      float span=1.+.064*clamp(run,0.,15.);
      float track=lateral/span+.19*drift+.039*grain;
      float streak=psCastNoise(vec2(a.x*.21,track*2.96));
      float trace=psCastNoise(vec2(a.x*.54,track*11.8+.29*streak));
      float dust=.42*streak+.28*trace+.18*grain+.12*stone;
      float trail=smoothstep(-.85,4.9,run+1.2*haze)*(1.-smoothstep(9.,33.,run));
      float column=1.-smoothstep(.52,3.34,abs(track)+.63*(dust-.5));
      float deposit=smoothstep(.235,.73,dust);
      float soot=trail*(.34+.66*charred)*column*(.25+.71*deposit);
      // A separate lower tide of soot settles on the refractory walls.
      float roll=1.-smoothstep(.6,7.37,p.y+1.44*haze);
      float wall=(1.-step(.68,up))*(1.-vane);
      soot=max(soot,wall*roll*(.23+.49*charred+.21*dust));
      float carbon=clamp(soot+.076*edge*deposit,0.,.94);
      vec3 cement=vec3(.176,.164,.146)*(.77+.25*stone+.28*(grit-.5)+.19*drift);
      vec3 base=mix(cement,temper,steel);
      // Small islands of oxidised scale break away at overheated lips.
      // The exposed steel and blackened rim use the same broken contour.
      float decay=.52*grain+.21*stone+.17*grit+.1*streak;
      float islands=smoothstep(.59,.73,decay+.044*plate);
      float scar=edge*islands*(1.-smoothstep(3.6,6.35,range))*fine;
      float chip=smoothstep(.58,.84,scar);
      base=mix(base,vec3(.052,.024,.009),smoothstep(.06,.44,scar));
      base=mix(base,vec3(.304,.288,.248)*(.65+.53*grit),chip);
      base=mix(base,vec3(.012,.011,.009)*(.61+.67*stone),carbon);
      // Most water sheets off the slope. Only local hollows, depressed
      // joints and the lower lip of each strip can hold a reflective film.
      float liquid=smoothstep(-.2,.87,psLaunchTime)*(1.-smoothstep(19.,92.,psLaunchTime));
      float lowered=psCastNoise(uv*vec2(.94,.67)+.18*grain);
      float low=.48*lowered+.31*drift+.16*grain+.05*stone;
      vec2 slabJoint=abs(fract(uv/vec2(3.73,2.97)+.5)-.5)*vec2(3.73,2.97);
      float crack=1.-smoothstep(.007,.039+px,min(slabJoint.x,slabJoint.y));
      float pocket=1.-smoothstep(.009,.072+px,min(abs(fract(along+.5)-.953)*.815,weld));
      float basin=mix(low+.172*crack,low-.166+.292*pocket,vane);
      float water=step(.68,up)*smoothstep(.634,.706,basin-.22*(1.-liquid))*liquid;
      float rough=mix(.802,.476,steel)+.077*(stone-.5)+.088*plate*steel;
      rough=mix(rough,.921,carbon)+.069*scar-.1*chip;
      float metal=.793*steel*(1.-carbon)*(1.-.48*scar+.44*chip);
      base*=1.-.46*water;
      diffuseColor.rgb=mix(diffuseColor.rgb,base,cover);
      metalnessFactor=mix(metalnessFactor,mix(metal,.078,water),cover);
      roughnessFactor=mix(roughnessFactor,mix(min(.98,rough),.064,water),cover);
      float plateH=.00084*mill+.0028*bead-.003*bevel-.0044*scar+.0016*chip;
      float castH=.003*grit+.0046*stone-.003*crack;
      float relief=mix(castH,plateH,steel)*cover*fine*(1.-.94*water);
      normal=psCastBump(normal,-vViewPosition,relief);
    }
  }
  #endif
`;

const slab=/* glsl */ `
  {
    vec3 p=psCasting;
    vec2 uv=vec2(p.x+.21*p.z,p.y);
    float px=max(.0004,max(length(dFdx(p)),length(dFdy(p))));
    float fine=1.-smoothstep(.012,.064,px);
    float grainID=psCastHash(vec2(floor(psBay+.5),97.7));
    uv+=vec2(grainID*7.21,grainID*2.78);
    float drag=psCastNoise(uv*vec2(55.,1.7));
    float brush=mix(.5,psCastNoise(uv*vec2(19.,236.)),fine);
    float rubbed=smoothstep(.69,.89,drag)*fine;
    float x=abs(p.x);
    float lift=smoothstep(.08,1.7,p.y)*(1.-smoothstep(9.82,11.36,p.y));
    float piston=step(.514,x)*step(.938,abs(p.z))*lift;
    float slide=(.11+.19*drag+.34*rubbed)*piston;
    // Preserve the copper collars, machined rods and off-white crown.
    vec3 old=diffuseColor.rgb;
    float ceramic=step(11.35,p.y)*smoothstep(.41,.69,old.g);
    float copperID=smoothstep(.046,.22,old.r-old.b);
    float silver=smoothstep(.22,.39,old.g)*(1.-smoothstep(.48,.64,old.g));
    vec3 oxide=vec3(.014,.023,.031)+vec3(.074,.106,.133)*old.g;
    oxide*=.59+.27*brush+.18*drag+.29*grainID;
    oxide+=vec3(.084,.088,.097)*rubbed*lift*step(.48,x);
    oxide+=vec3(.28,.254,.209)*slide;
    vec3 casting=mix(oxide,old,.47*silver);
    casting=mix(casting,old,max(copperID,ceramic));
    // Narrow recessed return channel alongside the ceramic service plate.
    // The two real lamp strips on either flank supply the primary light.
    float bezel=abs(max(abs(p.x+.148)-.298,abs(p.y-6.87)-3.18));
    float front=smoothstep(1.11,1.15,abs(p.z));
    float cut=front*(1.-smoothstep(.009,.016+px,bezel))*min(1.,.048/px);
    float trace=front*(1.-smoothstep(.002,.006+px,bezel))*min(1.,.018/px);
    float key=fract((p.y-3.27)/1.248);
    float join=smoothstep(.028,.076,key)*(1.-smoothstep(.94,.986,key));
    float contact=1.-smoothstep(.008,.106,abs(p.x-.386));
    float bleed=contact*lift*smoothstep(1.06,1.18,abs(p.z));
    // Recessed fasteners frame the independent hydraulic return plate.
    // The stripped phosphate at each concentric washer catches skylight.
    vec2 local=vec2(p.x+.148,p.y-6.87);
    float cap=length(abs(local)-vec2(.226,3.085));
    float fastener=front*(1.-smoothstep(.023,.031+px,cap))*min(1.,.051/px);
    float socket=front*(1.-smoothstep(.012,.014+px,cap))*min(1.,.025/px);
    float inset=abs(max(abs(local.x)-.157,abs(local.y+2.716)-.104));
    float latch=front*(1.-smoothstep(.005,.009+px,inset))*min(1.,.017/px);
    float plate=step(abs(local.x),.287)*step(abs(local.y),3.16)*front;
    casting*=1.-.34*plate;
    casting+=vec3(.21,.246,.256)*fastener;
    diffuseColor.rgb=casting*(1.-.68*cut)*(1.-.87*socket)*(1.-.83*latch);
    float coat=mix(.303,.184,slide)+.135*(brush-.5)+.104*cut+.1*plate-.073*fastener;
    roughnessFactor=mix(coat,.48,ceramic);
    metalnessFactor=mix(.724+.16*slide,.15,ceramic);
    totalEmissiveRadiance+=vec3(1.,.276,.039)*(.64*bleed+trace*(.18+1.81*join));
    normal=psCastBump(normal,-vViewPosition,.00061*brush-.005*cut+.004*fastener-.003*latch-.008*socket);
  }
`;

const effects={ruin,trench,slab};
const marker='#include <lights_physical_fragment>';
const aaMarker='float psPixelMetres=';
export function setpieces(game,aa){
  const applied={ruin:0,trench:0,slab:0};
  const bound=new WeakSet();
  // The gantry is added to the scene before the launcher API is published.
  // Look up its existing uniform at draw time, including paused photo mode.
  const clock={get value(){return game.gameplay?.life?.launcher?.age?.value??-5;}};
  function bind(m,kind,options={}){
    if(!m?.isMeshStandardMaterial||bound.has(m)||!Object.hasOwn(effects,kind))return m;
    bound.add(m);
    const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
    const age=options.age??clock;
    const waterline={value:options.waterline??.248};
    m.userData.psSetpiece=kind;
    m.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      const anchor=shader.fragmentShader.includes(aaMarker)?aaMarker:marker;
      let uniforms='';
      if(kind==='ruin'){
        uniforms='uniform float psWaterline;\n';
        shader.uniforms.psWaterline=waterline;
      }
      if(kind==='trench'){
        uniforms='uniform float psLaunchTime;\n';
        shader.uniforms.psLaunchTime=age;
      }
      const vary=kind==='slab'?varying+'varying float psBay;\n':varying;
      const bay=kind==='slab'?`
        #ifdef USE_INSTANCING
          psBay=float(gl_InstanceID);
        #else
          psBay=0.;
        #endif
      `:'';
      shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npsCasting=position;'+bay);
      shader.fragmentShader=vary+uniforms+grain+shader.fragmentShader.replace(anchor,effects[kind]+anchor);
      aa?.apply(shader,'setpiece');
    };
    m.customProgramCacheKey=()=>key+'|ps-setpiece-'+kind;
    m.needsUpdate=true;
    applied[kind]++;
    return m;
  }
  // Only these complete groups are published by Gameplay. Bind the
  // existing owner material once before prewarm. Both slab banks share it.
  function attach({child}){
    if(child.name==='Breakwater magnetic rail'){
      bind(child.children[0]?.material,'trench');
    }else if(child.name==='Boulevard seam 1'||child.name==='Boulevard seam 2'){
      bind(child.children[0]?.material,'slab');
    }
  }
  const detach=()=>game.scene?.removeEventListener('childadded',attach);
  game.scene?.addEventListener('childadded',attach);
  game.events.on('ready',detach);
  return {bind,applied,detach};
}
