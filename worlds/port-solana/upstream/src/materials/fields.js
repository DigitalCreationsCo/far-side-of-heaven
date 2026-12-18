// Periodic functions: all lattice periods are integer-valued. Work in artist
// sRGB for pigment mixing, convert to linear for the sRGB framebuffer attachment.
export const fields = /* glsl */ `
precision highp float;
precision highp int;
in vec2 tex;
layout(location=0) out vec4 pigment;
layout(location=1) out vec4 surface;
uniform int kind;
uniform highp sampler2D grain;
float sat(float x) {return clamp(x,0.,1.);}
vec3 rnd(vec2 p) {
  return texelFetch(grain,ivec2(p)&ivec2(1023),0).rgb;
}
float n(vec2 p, vec2 f) {
  vec2 i=floor(p*f), a=fract(p*f); a=a*a*(3.-2.*a);
  vec4 c=vec4(rnd(mod(i,f)).x,rnd(mod(i+vec2(1,0),f)).x,
              rnd(mod(i+vec2(0,1),f)).x,rnd(mod(i+1.,f)).x);
  return mix(mix(c.x,c.y,a.x),mix(c.z,c.w,a.x),a.y);
}
float n(vec2 p,float f){ return n(p,vec2(f)); }
float fb(vec2 p, float f) {
  return n(p,f)*.50+n(p,f*2.)*.28+n(p,f*4.)*.14+n(p,f*8.)*.08;
}
// F1, F2-F1 and cell id. Warping before the query gives chipped edges.
vec3 cell(vec2 p, vec2 f) {
  vec2 i=floor(p*f), a=fract(p*f);
  vec3 res=vec3(8.,8.,0.);
  for(int j=-1;j<=1;j++) for(int k=-1;k<=1;k++){
    vec2 off=vec2(j,k);
    vec3 q=rnd(mod(i+off,f));
    vec2 d=off+.08+.84*q.xy-a;
    float l=dot(d,d);
    if(l<res.x) res=vec3(l,res.x,q.z);
    else res.y=min(res.y,l);
  }
  return vec3(sqrt(res.x),sqrt(res.y)-sqrt(res.x),res.z);
}
float fissure(vec2 p, float size, float w, float amount) {
  vec3 c=cell(p,vec2(size));
  return (1.-smoothstep(.0,w,c.y))*smoothstep(.35,.54,amount);
}
void main(){
  vec2 p=tex;
  float a=fb(p,3.), b=fb(p+.37,13.), c=fb(p,56.);
  vec3 seed=rnd(floor(p*1024.));
  float dust=seed.x-.5;
  float grit=(c-.5)+dust*.55;
  float age=(a-.5)*.6+(b-.5)*.34+(c-.5)*.25;
  vec2 warp=vec2(b-.5,c-.5)*vec2(.044,.019)+vec2(a-.5,n(p,7.)-.5)*.055;
  vec2 q=p+warp;
  float pore=smoothstep(.63,.85,n(q,187.)+dust*.28);
  vec3 col=vec3(.91+age*.13+grit*.045);
  float h=.5+grit*.14,ao=1.,r=.76+age*.24+grit*.15,m=0.,alpha=1.;
#if FAMILY == 0
  if(kind==0||kind==32){ // rolled asphalt, broken aggregate, bitumen repairs
    vec3 f=cell(p+warp*.045,vec2(278.));
    float chips=(1.-smoothstep(.28,.54,f.x))*(f.z-.38);
    float oil=smoothstep(.59,.8,fb(q+.23,4.)+.2*(c-.5));
    float split=fissure(p+warp*1.19,4.,.022+.012*c,b*.51+a*.47-.056);
    float tar=fissure(p+warp*.52,3.,.045+.019*b,.965-a*.68-b*.42);
    col=vec3(.309,.288,.259)+age*.143+grit*.123+chips*.189-pore*.052;
    col+=vec3(.008,.004,-.005)*f.z;
    col*=1.-.43*split-.24*tar-.17*oil;
    h=.44+chips*.27+grit*.19-.29*split+.095*tar-.06*pore;
    r=.826+age*.23+grit*.167-.17*tar-.135*oil;
    ao-=.45*split+.14*pore;
    if(kind==32){
      // Dark binder, flatter pores and faint paving machine roll lines.
      float tracks=n(p,vec2(4.,118.))-.5;
      col=vec3(.226,.211,.189)+grit*.119+age*.103+chips*.118+tracks*.017;
      h=.51+chips*.21+grit*.158-.06*pore;
      ao=1.-.16*pore;
      r=.631+tracks*.074+age*.17+grit*.16;
    }
  }else if(kind==1||kind==2){ // trowel ridges, pores, secondary cracking
    float drag=n(p+warp*.045,vec2(17.,478.))-.5;
    float stain=smoothstep(.57,.74,a+(b-.5)*.4+grit*.19);
    float hair=fissure(p+warp*.85,3.,.017,b*.64+(1.-a)*.35-.091);
    col=vec3(.627,.608,.577)+age*.188+grit*.108+drag*.055-.091*pore-.107*stain;
    h+=drag*.044-.13*pore+age*.14-.17*hair;
    col*=1.-.36*hair; ao-=.23*hair+.14*pore;
    if(kind==2) {
      vec2 g=p*2.;
      vec2 d=abs(fract(g+.002*warp)-.5);
      float joint=.5-max(d.x,d.y)+grit*.0022-pore*.006;
      float groove=1.-smoothstep(.001,.006,joint);
      float edging=1.-smoothstep(.020,.023,joint);
      float gum=smoothstep(.87,.975,n(p,208.)+dust*.045)*smoothstep(.55,.7,b);
      h-=.24*(1.-smoothstep(.002,.009,joint))+.075*groove;
      col+=vec3(.043,.051,.062)*(rnd(floor(g)).z-.45)+edging*.024;
      col-=.096*(1.-smoothstep(.0,.022,joint))+.25*groove+.27*gum;
      ao-=.52*groove+.12*gum;
    }
    r=.818+age*.25+grit*.105;
  }
#elif FAMILY == 1
  if(kind==3||kind==6||kind==7||kind==16){ // running bonds
    vec2 f=kind==6?vec2(16.,48.):kind==7?vec2(10.,20.):kind==3?vec2(10.,16.):vec2(13.,22.);
    vec2 g=(p+warp*.018)*f;
    g.x+=.5*mod(floor(g.y),2.);
    vec2 d=(.5-abs(fract(g)-.5))/f;
    vec3 id=rnd(mod(floor(g),f));
    float seam=min(d.x,d.y)+grit*.0013-pore*.0006;
    float brick=smoothstep(.0005,.0024,seam);
    float lip=smoothstep(.0006,.004,seam);
    vec3 body;
    vec3 mortar=vec3(.65,.63,.58);
    if(kind==3){
      body=mix(vec3(.53,.45,.379),vec3(.749,.689,.6),id.x);
      mortar=vec3(.37,.34,.29);
    }else if(kind==6){
      body=mix(vec3(.44,.252,.174),vec3(.74,.45,.326),id.x);
      body+=.097*(id.z-.45);
    }else if(kind==7){
      body=vec3(.955+(id.z-.5)*.053); mortar=vec3(.83);
    }else{
      body=mix(vec3(.24,.22,.197),vec3(.436,.411,.391),id.x);
      mortar=vec3(.183);
    }
    col=mix(mortar,body,brick)+age*.21+grit*.139-.084*pore;
    h=.22+lip*(.29+.061*id.x)+grit*.136-pore*.067;
    ao-=.31*(1.-lip);
    if(kind==16) { h+=.16*fract(g.y);col*=.72+.28*smoothstep(.0,.51,fract(g.y)); }
    r=.81+grit*.18+(id.y-.5)*.12;
  }else if(kind==4||kind==14||kind==17){
    vec3 stone=cell(p+warp*.063,vec2(kind==17?116.:165.));
    float k=stone.z;
    if(kind==4){
      vec3 glass=mix(vec3(.338,.317,.302),vec3(.86,.76,.63),k);
      float chip=1.-smoothstep(.115,.173,stone.y);
      col=mix(glass,vec3(.75,.713,.631),chip)+grit*.061;
      r=.324+age*.18+grit*.093; h=.52+grit*.032;
    }else if(kind==14){
      col=vec3(.83+.21*(k-.46)+.09*grit); r=.47+age*.4+.17*k;
      h=.47+k*.028+grit*.047;
    }else{
      float lip=smoothstep(.0,.19,stone.y);
      col=vec3(.58,.568,.531)+age*.39+grit*.174+.204*(k-.5)-.119*(1.-lip);
      h=.29+lip*.236+k*.115+grit*.189; ao-=.27*(1.-lip);
    }
  }else if(kind==5||kind==8){
    // Knockdown stucco. Sand inclusions leave shallow pits under flattened
    // islands of plaster and narrow ragged edges left by the float.
    float floatMark=n(p+warp*.167,vec2(46.,137.));
    float pebble=n(p,412.);
    float sand=smoothstep(.51,.82,pebble+dust*.39);
    float wetMix=n(p+warp*.057,178.)*.47+.23*pebble+.21*c+.09*floatMark+dust*.16;
    float fill=smoothstep(.402,.555,wetMix);
    float pocket=1.-smoothstep(.24,.377,wetMix+.067*dust);
    float rake=n(p+warp*.08,vec2(89.,508.));
    float streak=n(p+warp*.063,vec2(70.,3.));
    float damp=smoothstep(.56,.77,a*.76+.24*streak+(b-.5)*.48);
    col=vec3(.936+age*.126+grit*.069-.092*pocket+.035*fill-.068*damp-.043*pore);
    h=.31+.186*fill+.104*sand+.082*grit+.043*rake-.096*pocket-.054*pore;
    ao-=pocket*.19+pore*.081;
    if(kind==8){
      float damage=fb(q,5.)+.31*(c-.5)+.105*grit;
      float rim=smoothstep(.62,.65,damage);
      float peel=smoothstep(.65,.67,damage);
      col=mix(col,vec3(.56,.511,.443)+grit*.32,peel)-.19*(rim-peel);
      h-=peel*.26; ao-=.23*rim;
    }
    r=.842+age*.184+grit*.154+.136*pocket-.091*fill+.069*sand;
  }
#elif FAMILY == 2
  if(kind==9){ // deck grain follows V
    vec2 g=p*vec2(22.,2.);
    g.y+=rnd(vec2(floor(g.x),3.)).z;
    vec2 e=(.5-abs(fract(g)-.5))/vec2(22.,2.);
    vec3 key=rnd(mod(floor(g),vec2(22.,2.)));
    float cut=smoothstep(.0,.0021,min(e.x,e.y)+grit*.0007);
    vec2 knot=(fract(g)-vec2(.23+.5*key.x,.22+.52*key.y))*vec2(1.,6.4);
    float burl=exp(-13.*dot(knot,knot));
    vec2 uv=p+vec2(.0019*burl+warp.x*.073,.0);
    float fiber=n(uv,vec2(438.,6.))-.5;
    float rings=sin(uv.x*1910.0883+6.*n(uv,vec2(94.,5.))+burl*13.);
    float patina=.43*fb(uv,6.)+.57*n(uv,vec2(52.,4.))+(key.z-.5)*.39;
    col=mix(vec3(.367,.23,.126),vec3(.73,.673,.595),sat(patina*.83+.083));
    float ink=1.-smoothstep(.0,.13,abs(sin(length(knot)*39.+fiber*1.8)));
    col-=ink*burl*.192;
    float check=smoothstep(.783,.895,n(uv,vec2(256.,6.))+.12*dust)*smoothstep(.21,.69,a);
    col-=check*.151;
    col+=fiber*.137+rings*.027+grit*.074-burl*.14;
    float pin=(1.-smoothstep(.0008,.0016,length(e-vec2(.006,.012))));
    h=.19+.31*cut+fiber*.105+rings*.024+grit*.072-.12*pin;
    ao-=.51*(1.-cut)+pin*.3;
    col*=.45+.55*cut-.35*pin;
    r=.748+fiber*.22+(key.z-.5)*.16;
  }else if(kind==10||kind==11||kind==12||kind==13){
    float brushed=n(p,vec2(7.,752.))-.5;
    float scuff=n(p,vec2(96.,4.));
    float streak=smoothstep(.71,.87,scuff+grit*.15);
    float flake=smoothstep(.64,.72,fb(q,6.)+grit*.32);
    float rust=kind==12?smoothstep(.34,.67,a+.27*(scuff-.5)+.29*grit):
                 kind==13?.77*flake*streak:kind==10?flake*.25:0.;
    col=vec3(.966+age*.099+grit*.031-.104*streak);
    if(kind==11) col+=brushed*.095;
    if(kind==12) col*=vec3(.57,.57,.553);
    if(kind==12){
      float bleed=smoothstep(.4,.78,fb(p+vec2(.0,.089),4.)+.24*(scuff-.5));
      float runoff=bleed*smoothstep(.51,.79,n(p+warp*.031,vec2(238.,3.))+.11*grit);
      rust=sat(rust+.54*runoff);
    }
    col=mix(col,mix(vec3(.263,.127,.058),vec3(.681,.357,.163),b+grit*.71),rust);
    h=.5+grit*.039+brushed*(kind==11?.047:.009)+rust*grit*.176;
    if(kind==13){
      float rib=smoothstep(.13,.326,abs(fract(p.x*15.)-.5));
      h+=.314*(rib-.5); ao-=.168*(1.-rib); col-=.064*(1.-rib);
    }
    r=(kind==11?.334:.442)+age*.265+grit*.078+.11*streak+.36*rust; m=rust;
  }else if(kind==15){
    vec2 g=(p+.002*warp)*vec2(20.,12.);
    vec3 id=rnd(mod(floor(g),vec2(20.,12.)));
    float row=fract(g.y), u=fract(g.x)-.5;
    // Cross section of a fired Spanish S-tile. Keep a rounded crest and
    // a separate concave pan, with a heavy overlapping lip at the eaves.
    float crest=sqrt(max(.0,1.-(u*u*10.262)));
    float pan=1.-sqrt(max(.0,1.-pow(min(1.,(.5-abs(u))*4.85),2.)));
    float arc=.76*crest+.24*pan;
    float ridge=smoothstep(.001,.062,row);
    float lip=smoothstep(.012,.045,row)-smoothstep(.05,.131,row);
    float edge=1.-smoothstep(.009,.035,.5-abs(u));
    float valley=1.-smoothstep(.001,.62,arc);
    float leak=n(p+warp*.031,vec2(89.,6.));
    float growth=.44*a+.29*leak+.17*c+.1*b+.23*valley+.084*grit;
    float mildew=smoothstep(.631,.857,growth)*(.71+.29*leak);
    float moss=smoothstep(.724,.889,growth+.155*grit+.207*(c-.5)+.13*dust);
    float lichen=smoothstep(.772,.904,c+.21*dust+.17*grit)*smoothstep(.51,.77,growth);
    col=mix(vec3(.491,.217,.121),vec3(.812,.472,.276),id.z);
    col+=vec3(.022,.049,.044)*(id.y-.5)+age*.163+grit*.089;
    col*=.628+.372*smoothstep(.0,.27,row)+.063*lip-.132*edge;
    col*=(.81+.19*arc)*(1.-.54*mildew);
    col=mix(col,vec3(.212,.233,.119)+grit*.21,moss*.81);
    col=mix(col,vec3(.681,.633,.424)+grit*.26,lichen*.76);
    h=.178+.598*arc+.192*ridge-.152*row+grit*.015+.039*lip-.061*edge+.033*lichen+.033*moss;
    ao-=.32*(1.-ridge)+.16*valley+.13*edge;
    r=.681+grit*.18+age*.16+.16*mildew+.121*lichen;
  }else if(kind==18||kind==19){
    float smear=smoothstep(.53,.79,fb(p+warp*.14,6.)*.56+.44*n(p,vec2(31.,4.)));
    col=vec3(.979-.056*smear-.019*pore);
    h=.48+age*.013+grit*.002;
    r=.119+smear*.075+grit*.012;
    if(kind==19){
      vec2 e=abs(fract(p*10.)-.5);
      float joint=smoothstep(.446,.491,max(e.x,e.y));
      col=mix(vec3(.86+age*.24+grit*.099),vec3(.628),joint);
      h=.388+b*.26+.055*grit-.22*joint; r=.198+.32*joint+grit*.113;
    }
  }
#elif FAMILY == 3
  if(kind==20){
    float wind=sin(6.2831853*(p.y*18.+b*.53+a*1.76));
    float shell=smoothstep(.759,.922,n(p,157.)+dust*.147);
    float gritDot=smoothstep(.73,.94,n(p,259.)+dust*.154);
    col=vec3(.782,.703,.563)+age*.21+grit*.126+.117*shell+wind*.017-gritDot*.114;
    h=.481+grit*.122+age*.131+.093*shell+.06*wind;
    r=.821+grit*.174+age*.214;
  }else if(kind==21||kind==22){
    // Opposed bent stems and desiccated shoots above a lower thatch.
    vec2 curl=sin(p.yx*6.2831853*vec2(9.,12.)+6.28*a)*.0027;
    float blades=n(p+curl+warp*.1,vec2(641.,89.))-.5;
    float stem=n(p+curl.yx+warp*.071,vec2(124.,522.))-.5;
    float straw=smoothstep(.63,.79,blades+stem*.57+.31*b);
    float mulch=blades*.52+stem*.47+.46*grit;
    vec3 lo=kind==21?vec3(.208,.303,.099):vec3(.34,.263,.194);
    vec3 hi=kind==21?vec3(.552,.587,.291):vec3(.625,.507,.383);
    col=mix(lo,hi,sat(.42+age*1.17+mulch*.57))+mulch*.237+vec3(.28,.198,.092)*straw;
    h=.5+mulch*.467+age*.296; ao-=.25*sat(-mulch*2.);
    r=.865+mulch*.192;
  }else if(kind==23||kind==24){
    bool palm=kind==24;
    vec2 f=p+warp*vec2(.34,.38);
    float grain=n(f,vec2(121.,9.));
    float split=cell(f,vec2(36.,7.)).y;
    float band=fract(f.y*14.+n(p,vec2(4.,13.))*.26);
    float groove=palm?1.-smoothstep(.01,.147,band):1.-smoothstep(.0,.14,split);
    col=mix(vec3(.256,.187,.115),vec3(.63,.538,.421),a+grit*.42+grain*.28-.18);
    col+=.1*float(palm)+.08*(grain-.5)-.129*groove;
    h=.395+.138*grain+age*.222+grit*.156-.19*groove;
    if(palm) {
      float fray=n(p+warp*.046,vec2(393.,47.));
      float bleached=1.-smoothstep(.18,.57,band);
      float scar=smoothstep(.63,.88,fray+.31*grit)*smoothstep(.5,.94,band);
      float lichen=smoothstep(.51,.73,b+.33*(c-.5)+dust*.19);
      col=mix(col,vec3(.598,.585,.519)+grit*.171,bleached*.61);
      col+=vec3(.17,.125,.052)*lichen+.076*(fray-.5)-.163*scar;
      h+=.133*band+fray*.091-.15*scar;
    }
    ao-=.39*groove;
  }else if(kind==25){
    float v=p.y,u=abs(p.x-.5+.036*sin(v*6.28318));
    float shape=.438*pow(max(.0,sin(v*3.14159)),.714)*(.773+.38*v);
    alpha=smoothstep(-.002,.002,shape-u);
    float vein=1.-smoothstep(.002,.013,u);
    float rib=1.-smoothstep(.01,.08,abs(fract((v-u*.529)*17.)-.5));
    col=mix(vec3(.156,.293,.083),vec3(.548,.657,.233),sat(.43+age+grit*.21+.23*v-u*.4));
    col+=.132*vein+.061*rib;
    h=.54-u*.35+.163*vein+.039*rib+grit*.034; r=.492+grit*.16+age*.25;
  }
#elif FAMILY == 4
  if(kind==26){
    float fold=cell(q,vec2(169.)).y;
    col-=.13*(.5-fold); h=.459+grit*.137+.111*fold;
    r=.694+age*.24+.21*grit;
  }else if(kind==27||kind==29){
    vec2 g=p*(kind==27?336.:122.);
    float parity=mod(floor(g.x)+floor(g.y),2.);
    vec2 threads=sin(fract(g)*3.14159265);
    float loopH=mix(threads.x,threads.y,parity);
    h=.366+.155*loopH+.087*grit;
    col=vec3((kind==27?.813:.145)+.151*loopH+grit*.082-(kind==29?.096*parity:0.));
    r=(kind==27?.848:.313)+.109*loopH+grit*.081;
  }else if(kind==28){
    float sparkle=pow(seed.x,6.);
    col=vec3(.931+sparkle*.068+grit*.028);
    h=.473+.076*sparkle+.035*(c-.5)+.06*(n(p,91.)-.5);
    r=.278+grit*.104-.075*sparkle;
  }else if(kind==30){
    // Glass-beaded thermoplastic film stretched over coarse road aggregate.
    vec3 stone=cell(p+warp*.043,vec2(143.));
    float aggregate=(1.-smoothstep(.166,.59,stone.x))*(stone.z-.41);
    float abrasion=smoothstep(.52,.84,b+.27*grit+.14*(a-.5));
    float pit=smoothstep(.68,.88,n(q,223.)+.27*dust+.184*abrasion);
    float breakUp=smoothstep(.694,.917,n(q,91.)+.22*grit+.194*abrasion);
    float beads=pow(seed.y,8.);
    col=vec3(.947+age*.113+grit*.082+.071*aggregate-.102*abrasion-.122*pit-.094*breakUp+.032*beads);
    alpha=1.-.52*pit-.28*breakUp-.153*abrasion;
    h=.471+.226*aggregate+grit*.114-.072*pit-.051*breakUp+.028*beads;
    r=.593+grit*.154+.089*abrasion+.067*pit-.19*beads;
  }else if(kind==33){
    // Four continuous channels and staggered shoulders. V follows roll.
    float centre=p.x-.5;
    float lane=abs(centre)*10.;
    float channel=min(abs(lane-1.14),abs(lane-2.93));
    float groove=1.-smoothstep(.087,.159,channel);
    float sipes=abs(fract(p.y*14.+abs(centre)*2.9+.19*sign(centre))-.5);
    float inner=smoothstep(.057,.099,abs(centre));
    float diagonal=(1.-smoothstep(.029,.081,sipes))*inner;
    float incision=max(diagonal,groove);
    float shoulder=smoothstep(.391,.5,abs(centre));
    col=vec3(.155,.154,.15)+grit*.046+age*.079-incision*.07-shoulder*.036;
    h=.58-incision*.294-shoulder*.25+grit*.046;
    r=.646+age*.193+incision*.21+grit*.114;
    ao-=incision*.48;
  }
#elif FAMILY == 5
  if(kind==34){
    // Coquina outcrop with stratified shell fragments and dissolution pits.
    vec2 strata=p+warp;
    float bed=sin(strata.y*75.3982+a*4.2);
    vec3 outcrop=cell(strata,vec2(4.,7.));
    float plane=smoothstep(.0,.226,outcrop.y);
    float hole=smoothstep(.62,.79,fb(strata,48.)+.316*grit);
    float crust=smoothstep(.54,.83,b+age*.53+.15*dust);
    col=mix(vec3(.383,.322,.259),vec3(.743,.688,.552),a+age*.46);
    col+=bed*.024+.061*plane+grit*.169-.186*hole+vec3(.071,.081,.106)*crust;
    h=.346+.132*plane+.054*bed+age*.41+grit*.184-.186*hole;
    ao=1.-.238*(1.-plane)-.235*hole;r=.83+.18*grit+.117*age;
  }else if(kind==35){
    // Flakes of bark at two oblique angles.
    vec3 flake=cell(vec2(p.x+p.y,p.y-p.x)+warp*.05,vec2(42.,144.));
    vec3 chip=cell(p+warp*.081,vec2(145.,43.));
    vec3 piece=chip.x<flake.x?chip:flake;
    float lip=smoothstep(.0,.19,piece.y);
    col=mix(vec3(.217,.118,.08),vec3(.569,.361,.211),piece.z)+age*.316+grit*.105;
    col*=.62+.38*lip;
    h=.286+lip*.171+piece.z*.244+grit*.138;ao=.63+lip*.37;
  }else if(kind==36){
    float strip=fract(p.x*4.);
    float joint=1.-smoothstep(.001,.014,strip);
    float weld=1.-smoothstep(.012,.021,abs(strip-.089));
    float water=smoothstep(.558,.663,fb(q,3.)+grit*.127);
    col=vec3(.615,.626,.622)+age*.254+grit*.097-.128*joint+.04*weld-.124*water;
    h=.451-.112*joint+.072*weld+.11*strip+grit*.113;
    r=.743+.124*grit-.136*water;
  }else if(kind==37){
    vec3 leaf=cell(p+warp*.136,vec2(43.,52.));
    float centre=smoothstep(.0,.207,leaf.y);
    float cluster=sat(.51+age*1.14+grit*.32+.51*(leaf.z-.5));
    col=mix(vec3(.081,.211,.074),vec3(.449,.604,.168),cluster)*(.66+.34*centre);
    h=.284+centre*.182+age*.472+grit*.132+leaf.z*.125;
    r=.579+.213*grit+.121*age;ao=.74+.26*centre;
  }
  if(kind==31){
    // Pool fallback when nature's dynamic water module is absent.
    vec3 foam=cell(p+warp,vec2(13.));
    float wave=1.-smoothstep(.004,.112,foam.y);
    h=.449+age*.271+.113*n(q,12.)+.047*wave;
    col=vec3(.594,.772,.839)+age*.369+.217*wave;
    r=.098+grit*.053;
  }
#endif
  pigment=vec4(pow(clamp(col,.018,1.),vec3(2.2)),alpha);
  bool metal=(kind>=10&&kind<=14)||kind==18||kind==19||kind==28||kind==29||kind==31;
  surface=vec4(sat(ao),clamp(r,.044,1.),metal?1.-sat(m):0.,sat(h));
}`;