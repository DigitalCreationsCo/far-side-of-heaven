// Near-side albedo in orthographic disc coordinates. Irregular basalt
// plains against anorthosite, overprinted by bright impact ejecta. No map
// fetches. Fine industrial features are filtered to the pixel footprint.
export const lunar=/* glsl */`
  float mare(vec2 p,float x,float y,float a,float b) {
    vec2 v=(p-vec2(x,y))/vec2(a,b);
    return 1.-smoothstep(.48,1.32,length(v));
  }
  float ejecta(vec2 p,vec2 center,float scale,float reach) {
    vec2 d=p-center;
    float r=length(d)/scale;
    vec2 strand=normalize(d+1.e-5);
    float filament=pow(valueNoise(strand*22.+center*67.),4.);
    float ring=exp(-abs(r-1.)*6.);
    float slope=dot(strand,vec2(.55,.82));
    float dust=.095*valueNoise(strand*9.)+.71*filament;
    float breaks=.13+.53*valueNoise(p*41.)+.51*nebula(p*22.5+3.);
    float ray=dust*exp(-r/reach)*breaks*mix(1.,.56,smoothstep(3.,29.,r));
    if(reach>15.){
      // Tycho's rays cross the southern highlands. Multiple narrow
      // striae sit within each broader plume of pulverised material.
      float v=atan(strand.y,strand.x);
      float streaks=pow(max(0.,cos(21.*v+2.2*valueNoise(strand*4.))),16.);
      float plume=pow(max(0.,cos(8.*v+2.7)),4.);
      float strands=pow(max(0.,cos(65.*v+.7*valueNoise(strand*11.))),7.);
      ray+=((.33*streaks+.074*plume)+(.28*plume+.065)*strands)*breaks*exp(-r/22.);
      ray+=.38*ring-.20*exp(-abs(r-1.39)*9.);
    }
    return ray+.32*(1.-smoothstep(.28,1.,r))+.42*ring-.29*ring*slope;
  }
  vec3 lunarLights(vec2 p,float aa){
    // Sparse arcologies follow a few basin rims. Connect industrial ports
    // with short launch rails, offset from the occupied perimeter.
    vec3 light=vec3(0.);
    vec2 q=p*5.2;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 cell=floor(q)+vec2(i,j);
      float seed=hash(cell+8.);
      if(seed<.46)continue;
      vec2 d=q-(cell+.17+.66*vec2(hash(cell-8.),hash(cell+33.)));
      float a=hash(cell-.62)*6.283185;
      vec2 local=mat2(cos(a),sin(a),-sin(a),cos(a))*d;
      float r=length(local);
      if(r>.94)continue;
      float feather=max(.0016,aa*1.13);
      float branch=exp(-abs(local.y-.037*sin(8.*local.x+seed*8.)-.13*local.x)/feather);
      float arc=exp(-abs(r-(.09+.17*seed))/feather)*smoothstep(-.08,.19,local.x);
      float lane=exp(-abs(local.y+.067)/feather)*smoothstep(.0,.1,local.x)*(1.-smoothstep(.44,.78,local.x));
      float lit=hash(floor(p*285.)+cell);
      vec3 hue=mix(vec3(1.,.48,.18),vec3(.38,.69,1.),step(.67,seed));
      float port=exp(-r*r*4050.);
      float district=exp(-r*r*128.)*pow(lit,11.);
      float towers=exp(-abs(r-.076)/feather)*step(.57,lit);
      float skyway=(branch+arc)*(.017+.79*pow(lit,3.))*exp(-r*3.3);
      light+=hue*(port*1.16+skyway*.86+towers*.26+district*.47);
      if(seed>.72)light+=vec3(.48,.68,.93)*lane*(.16+.56*step(.83,fract(local.x*29.)));
    }
    return light;
  }
  vec3 moon(vec3 dir) {
    float ds=distance(dir,uMoonDir);
    float illuminated=.5-.5*dot(uMoonDir,uSunDir);
    vec3 halo=vec3(.008,.013,.022)*(exp(-ds*12.)+1.8*exp(-ds*47.))*illuminated;
    const float radius=.009;
    if(ds>radius+.001) return halo;
    vec3 right=normalize(cross(uMoonDir,vec3(0.,1.,0.)));
    vec3 up=cross(right,uMoonDir);
    vec2 p=vec2(dot(right,dir),dot(up,dir))/radius;
    float mu=sqrt(max(0.,1.-dot(p,p)));
    vec3 normal=right*p.x+up*p.y-uMoonDir*mu;
    float cosine=dot(normal,uSunDir);
    float aa=clamp(fwidth(ds)/radius,.0006,.16);
    float pebbles=nebula(p*66.)-.5;
    float relief=nebula(p*19.+4.)-.5;
    vec2 ridges=vec2(nebula(p*5.+37.),nebula(p*6.))-.5;
    vec2 warp=ridges*.123+vec2(relief,nebula(p*13.8)-.5)*.056+pebbles*.017;
    vec2 q=p+warp;
    float maria=mare(q,-.24,.51,.325,.264); // Imbrium
    maria=max(maria,mare(q,-.61,.26,.226,.398)); // Procellarum
    maria=max(maria,mare(q,-.47,.028,.25,.15));
    maria=max(maria,mare(q,-.28,-.18,.22,.123)); // Nubium
    maria=max(maria,mare(q,-.55,-.31,.11,.106)); // Humorum
    maria=max(maria,mare(q,.276,.42,.196,.20)); // Serenitatis
    maria=max(maria,mare(q,.50,.143,.225,.172)); // Tranquillitatis
    maria=max(maria,mare(q,.77,.295,.091,.112)); // Crisium
    maria=max(maria,mare(q,.722,-.13,.14,.175)); // Fecunditatis
    maria=max(maria,mare(q,.55,-.252,.09,.095)); // Nectaris
    maria=max(maria,mare(q,-.072,.801,.43,.056)); // Frigoris
    maria=max(maria,mare(q,.06,.19,.127,.069));
    maria=clamp(maria*(.89+.24*nebula(p*9.))+.24*relief+.11*pebbles,0.,1.);
    float rays=ejecta(p,vec2(-.141,-.69),.026,23.) // Tycho
              +ejecta(p,vec2(-.338,.168),.028,7.) // Copernicus
              +ejecta(p,vec2(-.708,.404),.014,7.) // Aristarchus
              +ejecta(p,vec2(.528,.676),.016,7.)
              +ejecta(p,vec2(.730,-.50),.012,6.);
    // Near the terminator, inward-facing rims catch the key while the
    // raised opposite side casts a crescent shadow into the crater floor.
    float craters=0.,incidence=0.;
    vec2 incoming=vec2(dot(right,uSunDir),dot(up,uSunDir));
    float grazing=1.-smoothstep(.08,.64,abs(cosine));
    for(int i=0;i<3;i++){
      float ringAngle=1.73*float(i)+.53;
      mat2 rotate=mat2(cos(ringAngle),sin(ringAngle),-sin(ringAngle),cos(ringAngle));
      vec2 g=(rotate*p)*vec2(1.,1.08)*(8.+float(i)*float(i+1)*8.6)+warp*.91;
      vec2 cell=floor(g);
      vec2 d=fract(g)-.25-.5*vec2(hash(cell+3.),hash(cell-.2));
      if(hash(cell+.235)<.43)continue;
      float rad=.068+.167*pow(hash(cell+vec2(.55)),1.65);
      float r=length(d)/rad;
      float facing=dot(d/max(.0001,length(d)),rotate*incoming);
      float wall=exp(-abs(r-.82)*5.9);
      float lip=exp(-abs(r-1.065)*9.);
      float bowl=1.-smoothstep(.38,.995,r);
      float reliefWeight=(.97-.51*maria)*mix(1.,.59,float(i)*.5);
      craters+=reliefWeight*(.091*lip-.083*bowl-.078*wall*facing);
      incidence+=reliefWeight*((lip-.93*wall)*facing*.52-bowl*max(0.,.18+.24*facing));
    }
    float slope=relief*.063+pebbles*.078+incidence*(.31+.69*grazing);
    float phase=smoothstep(-.023,.042,cosine+slope);
    float basalt=mix(.412,.136,maria);
    float albedo=clamp(basalt*(1.+.47*relief+.30*pebbles)+craters+rays*.82,.052,1.05);
    // Lunar soil backscatters. Earthshine stays cool and faint on the
    // dark side, so unlit terrain still reads behind the settlements.
    float lit=max(.0,cosine+slope);
    float ls=lit/max(.05,lit+mu);
    vec3 sun=vec3(1.,.972,.924)*albedo*(.157+.74*ls+.23*lit);
    vec3 earth=vec3(.007,.009,.012)*albedo*(.71+.8*(1.-illuminated));
    float area=1.-smoothstep(.008,.058,aa);
    vec3 lamps=vec3(0.);
    if(phase<.999 && area>.0)lamps=lunarLights(p,aa)*area*mu;
    vec3 disc=mix(earth+lamps,sun,phase);
    return mix(disc,halo,smoothstep(1.-aa,1.+aa,ds/radius));
  }
`;
