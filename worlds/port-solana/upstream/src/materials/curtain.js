import {suites} from './suites.js';
import {deposits} from './deposits.js';

// The exterior ring's horizontal UV is measured around the base section.
// Absolute storeys stay registered even at a garden, a setback or an LOD seam.
export const curtain=suites+/* glsl */ `
uniform float psFacadeHour;
uniform float psInteriorAmount,psExposureWear;
${deposits}
#ifndef PS_SPEC_SWITCH
#define PS_SPEC_SWITCH
uniform float psSpecFilter;
#endif
void psCurtain(vec2 uv,vec3 P,vec3 N,float address,inout vec3 rgb,inout vec3 slope,
               inout float rough,inout float metal,inout vec3 glow){
  vec3 V=normalize(cameraPosition-P);
  vec3 T=normalize(vec3(N.z+.00001,0.,-N.x));
  float cosV=abs(dot(N,V));
  vec2 parallax=clamp(vec2(dot(T,V),V.y)/(.23+cosV),vec2(-2.),vec2(2.));
  // The recessed concourse side lights start above a stone plinth.
  // The other three faces have a full-height room from pavement level.
  float sill=P.y-uv.y;
  bool raised=sill>3.91&&sill<4.84;
  float floorY=raised?4.34:1.96;
  float hallH=raised?9.13:8.34;
  float lobby=1.-step(floorY+hallH,P.y);
  float storey=(P.y+.5)/3.75;
  if(lobby>.5)storey=(P.y-floorY)/hallH;
  else if(P.y<14.5)storey=3.+(P.y-floorY-hallH)/(14.5-floorY-hallH);
  vec2 q=vec2(.38*uv.x,storey);
  vec2 cell=floor(q),f=fract(q),aa=max(vec2(.0001),fwidth(q)*.53);
  float nearPane=1.-smoothstep(.13,.66,max(aa.x,aa.y));
  // A pressure cap can straddle several pixels at low viewing angles.
  // Integrate its high-contrast finish across a broader projected footprint.
  aa*=1.+.78*psSpecFilter*smoothstep(.012,.061,max(aa.x,aa.y));
  int family=int(mod(address-46.,6.));
  float level=floor(q.y/30.);
  float phase=psFHash(vec2(level,address+31.));
  float zone=psFHash(vec2(floor(cell.x*.25)+13.*address,level));
  float pane=psFHash(cell+address);
  float row=psFHash(vec2(cell.y,address));
  float spacer=mod(q.y,30.);
  float plant=1.-smoothstep(.68,.79+aa.y,abs(spacer-28.85));
  float atrium=1.-smoothstep(.91,1.12+aa.y,abs(mod(q.y,40.)-31.1));
  float louver=psFLine(fract(q.y*9.)-.5,.22,9.*aa.y);
  float cap=psFLine(fract(q.y+.5)-.5,mix(.065,.016,lobby),aa.y);
  float joint=psFLine(fract(q.x+.5)-.5,.018,aa.x);
  float period=phase>.61?4.:phase>.25?3.:2.;
  float dx=mod(q.x+floor(phase*6.)+.5*period,period)-.5*period;
  float fin=psFLine(dx,.052+.036*phase,aa.x);
  float bevel=psFLine(dx-.052,.021,aa.x);
  float rail=psFLine(spacer-28.,.087,aa.y)+psFLine(mod(q.y,40.)-30.,.123,aa.y);
  float screen=(step(.75,zone)*step(1.2,spacer)+.53*plant)*(1.-lobby);
  float skin=clamp(screen,0.,1.);
  float frame=clamp(max(cap,joint)+.61*fin+.76*plant+.61*rail,0.,1.);
  // Ceramic frit thins out across the transition from slab to vision glass.
  float margin=min(f.y,1.-f.y);
  float edgeInset=mix(.104,.032,lobby);
  float spandrel=1.-smoothstep(edgeInset-.006,edgeInset+.015+aa.y,margin);
  float holes=1.-smoothstep(edgeInset+.009,edgeInset+.105-.064*lobby+aa.y,margin);
  vec2 dots=fract(q*vec2(69.,99.))-.5;
  float printed=1.-smoothstep(.11,.161+.214*holes,length(dots));
  float frit=holes*mix(.265,printed,1.-smoothstep(.0012,.004,max(aa.x,aa.y)));
  float vent=step(.969,pane)*step(.41,row)*nearPane*(1.-frame);
  float flap=vent*smoothstep(.41,.47+aa.y,f.y);
  float cavity=vent*psFLine(f.y-.489,.042,aa.y);
  float fins=psFLine(fract(q.x*2.+.5)-.5,.067,aa.x*2.);
  float weave=psFLine(fract((q.x+q.y*.81)*.25)-.5,.019,(aa.x+aa.y)*.25)
    +psFLine(fract((q.x-q.y*.81)*.25)-.5,.019,(aa.x+aa.y)*.25);
  float ribbon=psFLine(mod(q.y+2.,4.)-2.,.269,aa.y);
  float bus=psFLine(mod(q.x+1.,5.)-1.,.028,aa.x);
  float crown=psFNoise(q*vec2(4.3,7.41)+address);
  float bloom=psFNoise(q*vec2(.76,1.98)+.24*crown);
  float canopy=smoothstep(.39,.71,bloom+.25*crown)*step(.54,zone)
    *(1.-smoothstep(.13,.49,mod(q.y,3.)+.17*crown));

  // Ion-exchanged replacements in small runs. A maintenance carriage
  // leaves two slightly clearer paths where the rollers pass the gasket.
  vec2 repairCell=floor((q+vec2(phase*4.,0.))/vec2(2.,3.));
  float patched=step(.956,psFHash(repairCell+address));
  float site=psFNoise(P.xz*.032+address);
  float drift=.66*psFNoise(q*vec2(.055,.026)+address)+.34*site;
  float drips=psFNoise(q*vec2(11.,.23)+address);
  float roll=abs(mod(q.x+.025*sin(q.y*.63),4.)-2.);
  float clean=psFLine(roll-.87,.064,aa.x)*smoothstep(.41,.69,drift);
  float salts=(drips-.43)*nearPane*(1.-clean)*(.18+.82*f.y*f.y);
  vec3 glass=vec3(.205,.252,.287);
  if(family==1)glass=vec3(.204,.118,.077);
  if(family==2)glass=vec3(.231,.352,.364);
  if(family==3)glass=vec3(.037,.065,.094);
  if(family==4)glass=vec3(.109,.244,.181);
  if(family==5)glass=vec3(.281,.359,.392);
  glass=mix(glass,rgb,.136);
  glass*=1.-.54*spandrel-.67*cavity;
  glass+=vec3(.14,.151,.158)*frit;
  glass*=mix(vec3(.54,.71,.84),vec3(1.26,1.14,.94),drift);
  glass=mix(glass,glass*vec3(1.31,1.1,.87),patched*nearPane);
  glass*=(.92+.22*phase+.27*nearPane*(pane-.5)+.26*salts)*(1.-.3*skin);
  rgb=mix(glass,vec3(.026,.048,.053),frame*.88);
  rgb+=vec3(.075,.082,.084)*louver*plant;
  rgb+=vec3(.19,.201,.193)*fin+vec3(.29,.236,.158)*bevel+.16*rail;
  // GGX and Schlick Fresnel are evaluated by the shared physical shader
  // against the live, prefiltered sky. A restrained bow bends each lite.
  // A sealed unit flexes at its centre and sits at its own small angle.
  // Bound the combined angular variation to 0.3 degrees at all azimuths.
  vec2 oil=vec2(pane,psFHash(cell+address+92.))-.5;
  oil+=.58*(f-.5)*sin(3.141593*f.y)*sin(3.141593*f.x);
  oil*=.005236*nearPane/max(.51,length(oil));
  slope=T*(oil.x-.098*fin+.187*bevel)
       +vec3(0.,oil.y+.052*cap+.093*plant*louver-.195*flap,0.);
  rough=clamp(.096+.043*pane+.041*salts+.16*frame-.041*clean+.151*spandrel,.063,.42);
  metal=.74+.12*fin-.17*plant;
  float mask=(1.-.91*frame)*(1.-.73*spandrel)*(1.-cavity);
  float f0=.35;
  if(family==0){
    float porcelain=max(cap,.68*fin);
    rgb=mix(rgb,vec3(.473,.522,.519),porcelain);
    rough+=.075*porcelain;
  }else if(family==1){
    rgb=mix(rgb,vec3(.365,.159,.052),fins);
    slope+=T*fins*.208;
    mask*=1.-fins*.92;
    f0=.295;
  }else if(family==2){
    float net=min(1.,weave);
    rgb=mix(rgb,vec3(.795,.788,.687),net);
    metal-=net*.45;rough+=net*.127;
    mask*=1.-net*.96;
  }else if(family==3){
    rgb*=.61+.71*bus;rough*=.8;f0=.214;
  }else if(family==4){
    rgb=mix(rgb,vec3(.071,.189,.046)*(.53+crown),canopy);
    rough+=canopy*.41;metal*=1.-canopy*.83;
    mask*=1.-canopy*.93;
  }else{
    rgb=mix(rgb,vec3(.619,.688,.708),ribbon);
    metal=mix(metal,.955,ribbon);
    rough=mix(rough,.069,ribbon);
    mask=max(mask,ribbon);f0=.481+.276*ribbon;
  }

  // Filter subpixel returns before sampling local reflections. The same
  // uniform controls GGX filtering on the lit base and coat in specular.js.
  float footprintM=max(length(dFdx(P)),length(dFdy(P)));
  float narrow=psSpecFilter*smoothstep(.046,.436,footprintM);
  slope*=1.-.845*narrow;
  mask*=1.-narrow*(.042+.54*frame);
  // An exposed cap collects dust. On glass, mineral trails originate at
  // sill corners and fade below the fastener, with clear tracks at rollers.
  float residue=0.;
  float nearFilm=psExposureWear*(1.-smoothstep(.018,.139,footprintM));
  if(nearFilm>.001){
    float shade=.23+.77*max(0.,-N.z);
    float anchor=min(f.x,1.-f.x);
    float fall=max(.0,(1.-f.y-edgeInset)*mix(3.75,hallH,lobby));
    float run=psFNoise(vec2(q.x*43.+.39*crown,q.y*1.3)+address);
    float mist=psFNoise(P.xz*7.6+P.y*vec2(.8,1.2));
    float mark=psFLine(anchor-.056-.013*run,.013+.011*fall,aa.x);
    float track=exp(-fall*(1.06+pane))*(mark*(.32+.33*run)+.62*smoothstep(.56,.97,run+.13*mist));
    float salt=psBrine(P,N);
    float brine=salt*smoothstep(.52,.88,mist+.27*drips)*(.23+.77*holes);
    float greenery=max(psPlanted(P),family==4?canopy:.0);
    float film=greenery*shade*smoothstep(.54,.84,crown*.52+run*.27+.31*bloom)*(.18+.82*holes);
    float dust=max(max(0.,N.y),.31*cap+.41*rail)*(.34+.66*mist);
    float wet=nearFilm*(1.-clean);
    rgb*=1.-wet*vec3(.162,.189,.213)*track;
    rgb=mix(rgb,vec3(.046,.089,.031),.28*film*wet);
    rgb+=wet*(vec3(.072,.064,.051)*dust+vec3(.081,.092,.093)*brine);
    residue=clamp(wet*(.129*track+.17*film+.171*dust+.244*brine),0.,.43);
    rough+=residue;
    mask*=1.-residue;
  }

  // The wave reaches a tower along the boulevard, then ascends its risers.
  // Use the same distance clock on both sides of the eight-second wrap.
  #ifdef PS_FACADE_PULSE
    float delay=psFacadeDelay(P);
    float front=psFacadeBand(delay,P.y);
  #else
    float delay=4000.*(fract(psWaveOrigin.w-(length(P.xz-psWaveOrigin.xz)+max(0.,P.y-psWaveOrigin.y))*.00025+.5)-.5);
    float front=exp(-abs(delay)*.094);
  #endif
  float impulse=exp(-abs(delay)*.42)+.20*exp(-abs(delay-12.)*.78);
  vec2 channels=q*vec2(.66,.095);
  float footprint=max(.001,aa.x*.66+aa.y*.095);
  float veins=psLayerTrace(channels+parallax*.083,footprint,address)
       +.48*psLayerTrace(channels*1.38+.197*parallax+.73,footprint*1.38,address+31.);
  glow=vec3(.19,.78,1.)*veins*(.116+.89*skin)*(.62+psSolarNight*.37);
  if(family==3)glow+=vec3(.09,.61,.821)*(bus*.51+veins*.38)*(.61+psSolarNight);
  // Lead the pulse through the fins, frit and data lines. An occupied
  // window retains most of its contrast as the front passes over it.
  float signalStrip=clamp(.67*skin+.62*fin+.51*cap+.61*spandrel+.42*veins,0.,1.);
  float beam=front*(.058+.66*signalStrip)+impulse*(.084+.71*signalStrip);
  glow+=vec3(.19,.78,1.)*min(1.41,beam);
#ifdef PS_DISTRICT_MAP
  // Clear showroom glass has a low dielectric return. Compress only
  // the near night reflection, leaving the veil and lobby lighting intact.
  float clearHall=psSolarNight*(1.-smoothstep(19.,71.,length(cameraPosition-P)));
  float coating=mix(f0,.047,clearHall*mix(.53,.93,lobby));
  vec3 reflected=vec3(0.);
  psLocalSpecular(P,normalize(N+slope),psDistrictSite(P),mask,coating,psSolarNight,rgb,reflected);
  float peak=max(reflected.x,max(reflected.y,reflected.z));
  glow+=reflected/(1.+clearHall*peak*mix(2.8,9.6,lobby));
#endif
  glow+=vec3(1.,.59,.23)*rail*(.096+.29*psSolarNight);

  // Near and distant lighting share exactly the same address and clocks.
  // Align lease boundaries to integer mullions, never through a pane.
  float visit=psInteriorAmount*(1.-smoothstep(.048,.145,footprintM));
  vec2 dU=vec2(dFdx(uv.x),dFdy(uv.x));
  float orientation=dot(dU,vec2(dot(dFdx(P),T),dot(dFdy(P),T)))<0.?-1.:1.;
  if((psSolarNight>.002||visit>.001)&&abs(N.y)<.55){
    float suiteWidth=mix(2.+floor(row*3.5),3.,lobby);
    float lease=(q.x+floor(row*6.))/suiteWidth;
    vec2 unit=vec2(floor(lease),cell.y)+address;
    float suite=psFHash(unit),tenant=psFHash(unit+42.);
    float bank=psFHash(vec2(floor(unit.x*.5),floor(q.y*.25))+address);
    float hour=psFacadeHour<9.?psFacadeHour+24.:psFacadeHour;
    float residential=step(.49,bank)*(1.-lobby);
    float closing=mix(18.64+4.2*tenant,21.65+5.1*tenant,residential);
    float busy=smoothstep(16.,19.2+suite*2.9,hour)*(1.-smoothstep(closing-.28,closing+.52,hour));
    float service=step(.94,bank)*.48+.44*step(.947,tenant);
    float power=(service+busy*smoothstep(.28,.7,suite)*step(.17,row))*(1.-.84*skin);
    // The staffed podium keeps task lights when the upper tenants go home.
    float duty=1.-smoothstep(23.,25.1+tenant,hour);
    duty=max(duty,smoothstep(28.1,31.2,hour));
    power=mix(power,.48+.43*duty+.12*suite,lobby);
    vec3 c=mix(vec3(1.,.395,.119),vec3(1.,.742,.463),tenant);
    c=mix(c,vec3(.46,.777,.98),(1.-residential)*(.41+.54*row));
    if(tenant>.947)c=vec3(.215,.685,.764);
    c=mix(c,mix(vec3(1.,.563,.266),vec3(1.,.864,.636),tenant),lobby);
    float shutter=step(.47,pane)*smoothstep(.34+.51*tenant,.4+.51*tenant+aa.y,f.y)*(1.-lobby);
    vec2 behind=f-parallax*vec2(.25,.16);
    float strip=psFLine(behind.y-.79,.054,aa.y);
    float backlight=smoothstep(.17,.96,behind.y+.15*tenant);
    float depth=mix(.386,.059+.41*backlight+.57*strip,nearPane);
    float light=power*depth*(1.-.85*shutter*nearPane)*(.193+.87*pane)*(.31+.52*row)*(.58+.81*site);
    vec3 interior=c*psSolarNight*light;
    if(visit>.001&&margin>edgeInset-.006&&frame<.999){
      float height=mix(3.75,hallH,lobby)*(1.-2.*edgeInset);
      vec2 st=vec2(fract(lease),clamp((f.y-edgeInset)/(1.-2.*edgeInset),.0,1.));
      vec3 span=vec3(suiteWidth/.38,height,4.71+1.27*tenant+3.25*lobby);
      vec2 viewRay=-vec2(dot(T,V)*orientation,V.y)/max(.027,cosV);
      vec3 room=psSuite(st,viewRay,span,suite,tenant,pane,lobby,residential,footprintM,vec2(f.x,st.y));
      vec3 ambient=mix(vec3(.067,.076,.088),vec3(.019,.024,.036),psSolarNight);
      vec3 powered=power*c*(.034+psSolarNight*(.61+.44*row-.29*lobby));
      float clearPane=(1.-.93*spandrel)*(1.-cavity)*(1.-residue)*(1.-.51*frit);
      interior=mix(interior,room*(ambient+powered)*clearPane,visit);
    }
    vec3 garden=mix(vec3(.239,.59,.428),vec3(1.,.63,.28),zone);
    glow+=(interior+psSolarNight*garden*atrium*(.056+.236*strip+.113*pane))
        *(1.-.97*frame)*(.155+.845*cosV);
  }
}
`;
