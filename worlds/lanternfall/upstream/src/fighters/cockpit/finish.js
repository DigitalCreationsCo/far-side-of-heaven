import * as THREE from 'three';

// Local-coordinate wear stays attached to the ship during a flip or a fold.
const noise = /* glsl */`
  varying vec3 lfPod;
  varying vec3 lfNormal;
  varying vec3 lfView;
  float lfHash(vec3 p) {
    p=fract(p*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
  }
  float lfNoise(vec3 p) {
    vec3 s=floor(p);
    vec3 f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(mix(lfHash(s),lfHash(s+vec3(1.,0.,0.)),f.x),
      mix(lfHash(s+vec3(0.,1.,0.)),lfHash(s+vec3(1.,1.,0.)),f.x),f.y),
      mix(mix(lfHash(s+vec3(0.,0.,1.)),lfHash(s+vec3(1.,0.,1.)),f.x),
      mix(lfHash(s+vec3(0.,1.,1.)),lfHash(s+vec3(1.)),f.x),f.y),f.z);
  }
`;

const worn = /* glsl */`
  float scaleLF = length(fwidth(lfPod));
  float fleckLF = lfNoise(lfPod*245.);
  float oxidLF = lfNoise(lfPod*37.);
  float patinaLF = lfNoise(lfPod*vec3(14.,11.,4.5));
  float scratchesLF = lfNoise(lfPod*vec3(451.,329.,14.));
  float rawLF = smoothstep(.715,.765,oxidLF*.37+.33*patinaLF+.30*fleckLF);
  rawLF += smoothstep(.815,.92,scratchesLF)*smoothstep(.59,.85,oxidLF);
  rawLF = clamp(rawLF,0.,1.)*(1.-smoothstep(.003,.017,scaleLF));
  diffuseColor.rgb *= .80+.16*patinaLF+.14*oxidLF+.08*fleckLF;
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.106,.088,.067),rawLF);
  roughnessFactor = clamp(roughnessFactor + .22*(oxidLF-.5) + .14*(patinaLF-.5) - rawLF*.10,.08,.95);
  metalnessFactor = mix(metalnessFactor,.78,rawLF);
`;

const weave = /* glsl */`
  float scaleLF=length(fwidth(lfPod));
  float fibrilLF=lfNoise(lfPod*vec3(344.,422.,346.));
  float foldLF=lfNoise(lfPod*vec3(38.,62.,35.));
  float stainLF=lfNoise(lfPod*vec3(11.,15.,9.));
  float threadLF=sin(dot(lfPod,vec3(1716.,1776.,-733.)))*sin(dot(lfPod,vec3(641.,1404.,1812.)));
  threadLF *= 1.-smoothstep(.001,.0045,scaleLF);
  float creaseLF=abs(lfNoise(lfPod*vec3(25.,53.,7.))-.444);
  float wearLF=.43+.40*stainLF+.42*foldLF+.47*(fibrilLF-.5)+.14*threadLF;
  diffuseColor.rgb *= wearLF*(.73+.27*smoothstep(.006,.058,creaseLF));
  roughnessFactor=clamp(roughnessFactor+.27*(fibrilLF-.5)+.21*(foldLF-.5),.4,.99);
`;

const brushed = /* glsl */`
  float oxLF=lfNoise(lfPod*vec3(28.,34.,26.));
  float scratchLF=lfNoise(lfPod*vec3(385.,245.,34.));
  float scaleLF=length(fwidth(lfPod));
  float roughLF=lfNoise(lfPod*vec3(251.,233.,245.));
  float hairLF=smoothstep(.78,.93,scratchLF)*smoothstep(.45,.86,oxLF)*(1.-smoothstep(.002,.012,scaleLF));
  diffuseColor.rgb *= .65+.42*oxLF+.20*roughLF;
  diffuseColor.rgb += vec3(.078,.071,.059)*hairLF;
  roughnessFactor=clamp(roughnessFactor+.26*(roughLF-.42)+.22*(oxLF-.42)-hairLF*.18,.135,.93);
`;

// Reflection lobes supply glints from the distant limb and nearby flight deck
// when the near scene contains lights but has no environment texture.
const optics = /* glsl */`
  vec3 eyeLF = normalize(vViewPosition);
  vec3 mirrorLF = inverseTransformDirection(reflect(-eyeLF,normal),viewMatrix);
  float angleLF = clamp(1.-abs(dot(eyeLF,normal)),0.,1.);
  float dustLF = lfNoise(lfPod*vec3(330.,340.,355.));
  float hazeLF = lfNoise(lfPod*vec3(68.,82.,62.));
  float horizonLF = dot(mirrorLF, normalize(vec3(.12,.86,.49))) + .19;
  float bandLF = lfNoise(mirrorLF*vec3(6.,10.,4.));
  float cloudLF = lfNoise(mirrorLF*vec3(30.,43.,25.));
  float atmosphereLF = exp(-abs(horizonLF)*16.);
  float lineLF = exp(-abs(horizonLF)*115.);
  vec3 limbLF = vec3(.042,.143,.22)*smoothstep(-.7,.01,-horizonLF)
    *(.25+.75*(bandLF+cloudLF)) + vec3(.58,.83,1.)*(.46*atmosphereLF+lineLF);
  float stripLF = exp(-abs(dot(mirrorLF,normalize(vec3(-.71,.42,.31)))+.29)*44.);
  float nebulaLF = exp(-abs(mirrorLF.z-.19+bandLF*.77)*5.);
  vec3 lightsLF = limbLF+vec3(.19,.09,.12)*(bandLF+.5*cloudLF)*nebulaLF
    +vec3(1.,.55,.19)*stripLF*.46;
`;

const glass = optics + /* glsl */`
  float edgeLF = pow(angleLF,3.45);
  // The film probe already contains the reflected sky. Fade out the fallback
  // environment and keep the primary reflection at glancing angles only.
  #ifdef USE_ENVMAP
    float skyWeightLF=.19+.42*edgeLF;
    outgoingLight*=.24+.50*edgeLF;
  #else
    float skyWeightLF=.78;
  #endif
  float dustAmtLF = smoothstep(.853,.963,dustLF)*smoothstep(.41,.76,hazeLF)
    *(1.-smoothstep(.002,.012,length(fwidth(lfPod))));
  float streaksLF = smoothstep(.76,.89,lfNoise(lfPod*vec3(192.,435.,5.)))*hazeLF;
  vec3 coatLF = .5+.5*cos(vec3(0.,2.,4.)+12.*angleLF+.40*bandLF);
  float skyLF = dot(mirrorLF, normalize(vec3(.33,1.,.09)));
  float wispLF = exp(-abs(skyLF-.78+.085*bandLF)*22.)*(.4+.6*cloudLF);
  float sideLF = exp(-abs(dot(mirrorLF,normalize(vec3(-.16,.63,.414)))-.51)*35.);
  float skyFillLF = smoothstep(.16,.98,skyLF)*(.15+.41*bandLF);
  outgoingLight += (lightsLF*(.71+.42*edgeLF)+vec3(.017,.039,.056))*skyWeightLF;
  outgoingLight += (vec3(.39,.63,.89)*(skyFillLF+.58*wispLF)+vec3(.51,.18,.081)*sideLF*.48)*skyWeightLF;
  outgoingLight += vec3(.063,.17,.234)*pow(1.0-angleLF,4.)*(.2+.36*cloudLF)*skyWeightLF;
  // A grazing band of reflected ring ice. The sky-dependent direction bends across the bubble.
  float trackLF=dot(mirrorLF,normalize(vec3(-.145,.9,.35)))+.098;
  float iceLF=exp(-abs(trackLF)*24.)*(.33+.45*cloudLF+.20*cos(trackLF*227.))
    + .15*exp(-abs(trackLF+.058)*151.)+.16*exp(-abs(trackLF-.026)*185.);
  outgoingLight+=vec3(.45,.47,.55)*iceLF*(.42+.36*edgeLF);
  outgoingLight += coatLF*edgeLF*.14 + dustAmtLF*vec3(.39,.33,.3);
  diffuseColor.a = clamp(.104+.10*skyWeightLF+.56*edgeLF+(.21*atmosphereLF+.092*stripLF+.084*wispLF)*skyWeightLF+
    .146*dustAmtLF+.13*iceLF+.06*streaksLF+.24*(1.-exp(-dot(totalSpecular,vec3(.21)))),.09,.94);
  outgoingLight=outgoingLight/(1.+.54*outgoingLight);
`;

const visor = optics + /* glsl */`
  // Gold and indigo interference coating, with a reflection of the consoles.
  float underLF = (1.-smoothstep(-.88,.11,mirrorLF.y));
  // Reflect the three instrument panels at their actual flight-deck angle.
  vec3 rLF = normalize(reflect(-normalize(lfView),normalize(lfNormal)));
  vec3 poleLF = vec3(0.,.576,.817);
  vec3 offsetLF = lfPod-vec3(0.,1.261,-4.291);
  float divisorLF = dot(rLF,poleLF);
  vec3 hitLF = offsetLF - rLF*dot(offsetLF,poleLF)/min(-.075,divisorLF);
  float rowLF = dot(hitLF,vec3(0.,.817,-.576));
  float colLF = mod(hitLF.x+.1525,.305)-.1525;
  float activeLF = 1.-smoothstep(.37,.46,abs(hitLF.x));
  float coverLF = 1.-smoothstep(.095,.132,max(abs(colLF),abs(rowLF)));
  float gaugeLF = abs(length(vec2(hitLF.x,rowLF))-.067);
  float bezelLF = exp(-gaugeLF*129.);
  float lineSetLF = .5+.5*cos(rowLF*188.);
  float uiLF = activeLF*coverLF*(.12+.31*lineSetLF+.65*bezelLF)*step(divisorLF,-.075);

  vec3 iridLF = .5+.5*cos(vec3(0.,1.75,3.2)+angleLF*6.+.95);
  outgoingLight *= .58;
  outgoingLight += mix(vec3(.12,.042,.005),vec3(.007,.014,.03),underLF)
    *(1.61-pow(angleLF,1.6))*(.44+.55*bandLF);
  outgoingLight += (lightsLF-vec3(1.,.55,.19)*stripLF*.41)*mix(vec3(.55,.37,.18),vec3(.21,.33,.62),underLF)
    +vec3(.046,.60,1.02)*uiLF + iridLF*angleLF*.093;
  float gasketLF=1.-smoothstep(.57,.97,angleLF);
  outgoingLight *= .34+.66*gasketLF;
  float glintLF = pow(max(0.,dot(mirrorLF,normalize(vec3(.13,.33,-.92)))),126.);
  outgoingLight += vec3(.53,.36,.20)*glintLF;
`;

// Baked local light lobes from the console displays, evaluated in module
// coordinates. No scene lights, global uniforms or frame state.
const displaySpill = /* glsl */`
  vec3 activeLightLF = vec3(0.,1.286,-4.32)-lfPod;
  float brightLF = clamp(dot(normalize(lfNormal),normalize(activeLightLF)),0.,1.);
  float reflectLF = dot(normalize(lfView),reflect(-normalize(activeLightLF),normalize(lfNormal)));
  float washLF = 1./(.31+dot(activeLightLF,activeLightLF)*2.45);
  washLF *= smoothstep(-4.45,-4.06,lfPod.z)*(1.-smoothstep(-3.75,-2.96,lfPod.z));
  washLF *= smoothstep(1.04,1.31,lfPod.y)*(1.-smoothstep(1.79,1.95,lfPod.y));
  outgoingLight += vec3(.004,.025,.048)*washLF*(.08+brightLF+.75*pow(max(0.,reflectLF),12.));
`;

// In the pressure capsule the seat, deep sill and pilot block most low-angle
// planetshine. Keep the directional sun and the renderer's real shadow map.
const capsuleLight = /* glsl */`
  float inPodLF = smoothstep(1.02,1.21,lfPod.y)*(1.-smoothstep(.59,.79,abs(lfPod.x)));
  inPodLF *= smoothstep(-5.48,-4.94,lfPod.z)*(1.-smoothstep(-2.98,-2.61,lfPod.z));
  float shadeLF = 1.;
  #if NUM_DIR_LIGHTS > 0
    shadeLF = smoothstep(.0,.72,dot(normal,directionalLights[0].direction));
  #endif
  reflectedLight.indirectDiffuse *= 1.-(.69-.28*shadeLF)*inPodLF;
  reflectedLight.indirectSpecular *= 1.-(.74-.26*shadeLF)*inPodLF;
  reflectedLight.directDiffuse *= 1.-.21*(1.-shadeLF)*inPodLF;
  totalEmissiveRadiance *= 1.-(.67-.31*shadeLF)*inPodLF;
`;

function treatment(material, type) {
  material.customProgramCacheKey = ()=>'lantern-cockpit-'+type;
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>',
      '#include <common>\nvarying vec3 lfPod;\nvarying vec3 lfNormal;\nvarying vec3 lfView;').replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlfPod=position;\nlfNormal=normal;\nlfView=-(modelViewMatrix*vec4(position,1.)).xyz*mat3(modelViewMatrix);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
      '#include <common>\n'+noise);
    const surface={enamel:worn,weave,brushed}[type];
    if(surface) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\n'+capsuleLight);
    shader.fragmentShader = surface ?
      shader.fragmentShader.replace('#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\n'+surface).replace('#include <opaque_fragment>',
          displaySpill+'\n#include <opaque_fragment>') :
      shader.fragmentShader.replace('#include <opaque_fragment>',
        (type === 'bubble' ? glass : visor)+'\n#include <opaque_fragment>');
  };
  return material;
}

export function finishes() {
  const make = (name,color,r,m,ambient=0,extra={}) => new THREE.MeshStandardMaterial({
    name, color, roughness:r, metalness:m, emissive:color, emissiveIntensity:ambient,
    side:THREE.DoubleSide,...extra
  });
  const cloth=(name,color,r,m,ambient)=>treatment(make(name,color,r,m,ambient),'weave');
  const metal=(name,color,r,m,ambient)=>treatment(make(name,color,r,m,ambient),'brushed');
  const ceramic = (name,color,r,m,ambient)=>treatment(make(name,color,r,m,ambient),'enamel');
  return {
    porcelain: ceramic('Ivory thermal ceramic',0xe7e3d7,.375,.19,.035),
    eggshell: ceramic('Ash thermal ceramic',0xb3b2a9,.47,.23,.04),
    cobalt: ceramic('Cobalt enamel',0x193969,.355,.27,.048),
    orange: ceramic('Release covers',0xe6521b,.42,.3,.052),
    seal: metal('Graphite pressure gaskets',0x141923,.58,.09,.05),
    graphite: metal('Oxide black structure',0x313b45,.39,.56,.07),
    gunmetal: metal('Ti nitride',0x5d6973,.35,.72,.068),
    steel: metal('Machined bevels',0xc4c8c9,.235,.82,.088),
    brass: metal('Latch plating',0xc68b40,.31,.71,.13),
    copper: metal('Copper braid',0x94562b,.4,.53,.11),
    leather: cloth('Seat bolsters',0x312b28,.75,.04,.065),
    pressure: cloth('Indigo pressure suit',0x243d57,.73,.02,.19),
    padding: cloth('Graphite flex joints',0x181f28,.78,.02,.08),
    webbing: cloth('Sand harness',0xbe9b70,.81,.065,.14),
    rescue: cloth('Marigold flotation gear',0xcf6721,.71,.04,.113),
    pearl: ceramic('Flight shell',0xc4c2b8,.375,.21,.124),
    glove: cloth('Reinforced fabric',0x686d72,.72,.045,.105),
    nubuck: cloth('Glove pads',0x373735,.79,.042,.15),
    piping: cloth('Flight suit seams',0x848b86,.65,.048,.11),
    black: make('Instrument bezel',0x070c11,.245,.32,.025),
    screen: make('Display substrate',0x063445,.22,.18,.68),
    cyan: make('Active phosphor',0x62e5ff,.265,.12,2.65),
    blue: make('Blue readouts',0x1681ce,.23,.15,1.72),
    amber: make('Amber lamps',0xff812f,.255,.12,2.55),
    red: make('Latch lamp',0xff3211,.24,.2,2.09),
    bubble: treatment(make('Silica laminate',0x366384,.152,.17,0,{
      transparent:true,opacity:.15,side:THREE.FrontSide,depthWrite:false
    }),'bubble'),
    visor: treatment(make('Dichroic sun visor',0x4d2e16,.142,.79,.065),'visor')
  };
}
