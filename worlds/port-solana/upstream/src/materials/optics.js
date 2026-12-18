// Surface responses evaluated before Three's physical lighting. All colours
// here are linear. No scene-colour copy or extra transparent render pass.
export const foundations=/* glsl */ `
varying vec3 psFPosition;
uniform vec3 psFAccent;
uniform vec4 psFParams;
uniform float psFSize;
`;
export const setup=/* glsl */ `
  vec2 uvF=vMapUv;
  vec3 P=psFPosition;
  float shade=psSolarNight;
  float phase=psMeridian(P);
  float style=psFParams.x;
  float wear=psFParams.y;
  float brightness=psFParams.z;
  float t=psSignalClock;
  float distanceF=length(vViewPosition);
  float nearF=1.-smoothstep(3.,10.,distanceF);
  vec3 eyeF=normalize(vViewPosition);
  #ifdef FLAT_SHADED
    vec3 baseF=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
  #else
    vec3 baseF=normalize(vNormal);
  #endif
  float facing=clamp(abs(dot(baseF,eyeF)),.0,1.);
  float rimF=pow(1.-facing,3.);
  vec3 lightF=vec3(0.);
  vec2 slopeF=vec2(0.);
  float finishF=roughness;
  float metalF=metalness;
  float alphaF=1.;
  vec3 bodyF=diffuseColor.rgb;
  vec3 accentF=psFAccent;
  float aaF=max(.00005,.52*length(fwidth(uvF)));
  float grainF=texture2D(roughnessMap,uvF*3.71).a-.5;
  float coatF=psFNoise(uvF*5.83);
  float dustF=smoothstep(.48,.92,.41*coatF+.59*psFNoise(uvF*51.6)+.33*grainF)*nearF;
  float faultF=0.;
  if(nearF>.001){
    // A smear of skin oil on a lateral grip, and fine directional wipe marks.
    vec2 smudge=fract(uvF*2.+.69)-.5;
    smudge.x+=smudge.y*.31;
    float touch=length(smudge*vec2(1.,.62));
    float printF=(1.-smoothstep(.059,.108,touch))*(.68+.32*cos(452.*touch+coatF*9.));
    float scratch=psFNoise(uvF*vec2(9.,812.)+.17*coatF);
    faultF=wear*nearF*(.61*printF+.42*smoothstep(.81,.988,scratch)*(1.-smoothstep(.0003,.005,aaF)));
  }
`;
export const finish=/* glsl */ `
  float residue=clamp(wear*dustF*.21+faultF*.16,.0,.6);
  bodyF=mix(bodyF,vec3(.34,.306,.243),residue*.61);
  finishF=clamp(finishF+faultF*.31+dustF*wear*.27+grainF*.071*nearF,.037,.987);
  diffuseColor.rgb=clamp(bodyF,vec3(.0007),vec3(.985));
  diffuseColor.a*=alphaF;
  totalEmissiveRadiance+=lightF*brightness*(1.-residue);
`;

export const finishes=[
/* 0 Smart and deep compute glass */ `
  if(style<.5){
    psSmart(uvF,P,bodyF,finishF,lightF);
    float ink=psMessage(fract(uvF));
    bodyF=mix(bodyF,accentF,.66*ink);
    lightF+=accentF*ink*(1.09+1.85*shade);
    float interference=.5+.5*sin(t*.73+uvF.x*6.+coatF*4.);
    alphaF=clamp(.67+.2*interference+.32*phase+.38*ink+.3*rimF,.0,1.);
    float energy=psFNoise(uvF*8.+vec2(.0,t*.16));
    slopeF=.023*vec2(energy-.5,coatF-.5);
    bodyF=mix(bodyF,accentF,.061*phase+.033*interference);
  }else{
    vec3 axisX=dFdx(-vViewPosition),axisY=dFdy(-vViewPosition);
    vec2 a=dFdx(uvF),b=dFdy(uvF);
    vec3 T=axisX*b.y-axisY*a.y,B=axisY*a.x-axisX*b.x;
    float hand=sign(a.x*b.y-a.y*b.x);
    vec2 slope=hand*vec2(dot(eyeF,T)/max(1.e-10,length(T)),dot(eyeF,B)/max(1.e-10,length(B)));
    psCompute(uvF,P,slope/max(.48,facing),bodyF,finishF,lightF);
    float seal=psFLine(fract(uvF.x*3.)-.02,.008,aaF*3.);
    bodyF+=vec3(.047,.079,.083)*seal;
    finishF+=seal*.16;
  }
`,
/* 1 Dielectric enamel and deposited oxide. Interference uses the native
   GGX thin-film BRDF. Phase advances with optical thickness and angle. */ `
  float nacre=psFNoise(uvF*vec2(17.,46.)+.13*coatF);
  float shell=psFNoise(uvF*vec2(39.,16.)-.16*nacre);
  float alignment=.55*coatF+.19*nacre+.26*shell;
  float thicknessF=mix(psFParams.w*.89,psFParams.w*1.12,alignment);
  if(style<.5){
    bodyF*=.908+.18*alignment;
    vec3 nacreTint=mix(vec3(1.045,.916,.81),vec3(.67,1.08,1.17),smoothstep(.15,.72,1.-facing));
    bodyF=mix(bodyF*nacreTint,accentF,.18*rimF+.056*(nacre-.35));
    finishF+=.055*(alignment-.5);
  }else{
    // The vapour deposit follows a broad, continuous thickness gradient.
    // Microscopic flakes move the phase a few nm, never a whole hue band.
    vec2 flow=mat2(.832,.555,-.555,.832)*uvF;
    float coatFlow=sin(5.4*flow.x+1.24*sin(flow.y*5.1))+.57*cos(7.18*flow.y);
    thicknessF=psFParams.w+48.*coatFlow+6.*(nacre-.5)+22.*faultF;
    bodyF*=.955+.077*shell;
  }
  slopeF=vec2(nacre-.5,shell-.5)*(style<.5?.021:.004);
`,
/* 2 Laminated transparent alloy, liquid chrome and two fibre matrices. */ `
  if(style<.5){
    vec2 p=abs(fract(uvF)-.5);
    float edge=smoothstep(.459,.494,max(p.x,p.y));
    bodyF=mix(bodyF,bodyF*vec3(.42,.86,.91),edge);
    alphaF=clamp(.58+.98*rimF+edge*.63+faultF,.0,2.);
    finishF+=edge*.06;
    slopeF=.13*sign(fract(uvF)-.5)*edge;
  }else if(style<1.5){
    vec2 q=uvF*vec2(7.,3.);
    float flow=psFNoise(q+vec2(t*.128,.23*sin(t*.51)));
    float wave=psFNoise(q.yx+1.13*flow+.107*t);
    slopeF=.168*vec2(flow-.5,wave-.5);
    bodyF*=.974+.046*wave;
    finishF+=.021*(flow-.5);
  }else{
    vec2 q=mat2(.8,-.6,.6,.8)*(uvF*(style<2.5?53.:33.));
    vec2 cell=floor(q),f=fract(q);
    float crossing=step(1.5,mod(cell.x-cell.y,4.));
    float x=mix(f.x,f.y,crossing),y=mix(f.y,f.x,crossing);
    float bundle=sin(3.14159*x),under=sin(3.14159*y);
    float aaWeave=length(fwidth(q));
    float fiber=sin(x*37.699)*(1.-smoothstep(.031,.23,aaWeave));
    float resolved=1.-smoothstep(.32,1.31,aaWeave);
    float shadeF=.51+.45*pow(max(bundle,.0),.42)+.06*fiber+.086*under;
    shadeF*=mix(.72,1.21,crossing);
    bodyF*=mix(.86,shadeF,resolved);
    float slope=cos(x*3.14159)*.28+fiber*.08;
    slopeF+=mat2(.8,.6,-.6,.8)*mix(vec2(slope,0.),vec2(0.,slope),crossing)*resolved;
    finishF+=resolved*(.079*(.6-bundle)+.065*(crossing-.5));
  }
`,
/* 3 Accretion and biological networks. */ `
  if(style<.5){
    vec2 q=uvF*vec2(5.,3.);
    float island=psFNoise(q*.68);
    float vortex=psFNoise(q*1.91+island);
    float bend=uvF.y+.326*island+.104*vortex+.027*coatF+.073*uvF.x;
    float strata=.5+.5*cos(51.*bend);
    float thin=psFLine(fract(bend*13.16)-.5,.053,aaF*16.);
    vec2 grain=floor(uvF*99.+vec2(vortex,island));
    float facet=psFHash(grain);
    float grit=psFNoise(uvF*93.+3.73*vortex);
    float glint=smoothstep(.77,.96,facet)*nearF;
    float joint=abs(vortex+.166*coatF-.59);
    float vein=psFLine(joint,.016,aaF*5.8);
    float healing=.5+.5*sin(t*.6+island*31.);
    bodyF*=.68+.21*strata+.25*coatF+.16*grit-.164*thin;
    bodyF=mix(bodyF,accentF,.45*thin+vein*(.66+.25*healing));
    vec3 quartz=vec3(.84,.89,.84);
    bodyF=mix(bodyF,quartz,smoothstep(.51,.74,island+.154*grit)*(.26+.47*strata));
    bodyF+=glint*.035;
    lightF+=accentF*vein*(.057+.073*healing)*shade;
    finishF-=.26*glint+.22*vein;
    slopeF=vec2(facet-.5,psFHash(grain.yx)-.5)*.13*nearF+vec2(.0,.072)*(strata-.5);
  }else{
    // Recursive riblets bifurcate away from the central vascular bundle.
    vec2 q=fract(uvF)-.5;
    float d=abs(q.x+.052*sin(q.y*5.));
    float trunk=psFLine(d,.012,aaF);
    float s=q.y-.44*d-.053*sin(d*13.)+.046*coatF+.032*psFNoise(q*3.2);
    s+=.096*sin(q.y*5.4+.84)*d;
    float branch=psFLine(fract(s*7.)-.5,.041,aaF*8.);
    float capillary=psFLine(fract((d+s*.75)*24.)-.5,.054,aaF*27.);
    float spores=smoothstep(.743,.922,psFNoise(uvF*72.))*(1.-smoothstep(.006,.022,aaF));
    float vessels=trunk+.68*branch+.21*capillary+.87*spores;
    bodyF*=.7+.51*coatF+.17*grainF;
    bodyF=mix(bodyF,accentF,.17*vessels);
    // Thin vascular tissue transmits more incident sun at grazing angles.
    // This component tints reflected light. Daytime self-emission stays zero.
    bodyF*=mix(vec3(1.),vec3(1.17,1.34,.89),rimF*(.47+.43*coatF));
    float signal=.66+.34*cos(18.*d+5.*q.y-t*1.17);
    float glow=smoothstep(.42,.94,shade)*(.019+.84*vessels*signal+.21*rimF+.093*pow(coatF,2.));
    lightF+=accentF*min(glow,1.5);
    slopeF=vec2(.16*sign(q.x)*trunk,.083*branch);
    finishF+=.09*(vessels-.4);
  }
`,
/* 4 Collimator, cylindrical lane beacon and protective membrane. */ `
  vec2 p=fract(uvF)-.5;
  float r=length(p),aa=aaF;
  if(style<.5){
    float groove=psFLine(fract(r*37.)-.5,.126,aa*37.);
    float aperture=1.-smoothstep(.036,.057+aa,r);
    float collar=psFLine(r-.303,.013,aa);
    float lens=1.-smoothstep(.296,.342,r);
    bodyF=mix(bodyF,accentF,(.026+.12*groove)*lens);
    bodyF+=vec3(.078,.085,.082)*collar;
    lightF+=accentF*(aperture*6.43+collar*1.84+.22*groove*lens+.31*exp(-r*14.))*(.76+.24*shade);
    slopeF=p*(.23+.27*groove)*lens;
    finishF+=.11*groove;
  }else if(style<1.5){
    float spine=psFLine(p.y,.017,aa);
    float focus=psFLine(abs(p.y)-.144,.007,aa);
    float fin=psFLine(fract(uvF.x*36.)-.5,.13,aa*36.);
    float band=1.-smoothstep(.05,.17,abs(p.y));
    bodyF=mix(bodyF,accentF,.16*band);
    slopeF.y=.23*sign(p.y)*band;
    finishF+=.09*fin;
    lightF+=accentF*(spine*(.89+.24*phase)*18.1+.39*focus+band*(.39+.35*fin));
  }else{
    vec2 edge=.5-abs(p);
    float frame=psFLine(min(edge.x,edge.y)-.016,.003,aa);
    float phaseF=length(p*vec2(.94,1.17)+vec2(.17,.32));
    float ripple=psFLine(fract(phaseF*14.-t*.51)-.5,.052,aa*16.);
    float grain=psFLine(fract((p.y+.07*sin(p.x*7.+t))*93.)-.5,.16,aa*93.);
    float focus=(.12+.88*smoothstep(.31,.82,coatF))*ripple;
    float energy=frame*.89+focus*.51+rimF*.55+phase*.41+.067*grain;
    alphaF=clamp(.31+1.72*energy,.06,2.8);
    lightF+=accentF*(.31+1.14*shade)*energy;
    slopeF=vec2(.009*grain,.019*ripple);
  }
`,
/* 5 Landing composite. Symmetric paint meets non-symmetric heat staining. */ `
  vec2 deck=fract(uvF)-.5;
  float rad=length(deck);
  float aa=aaF;
  vec2 uvTile=abs(fract(uvF*8.+.5)-.5);
  float expansion=psFLine(min(uvTile.x,uvTile.y),.012,aa*8.);
  float shingle=psFHash(floor(uvF*8.));
  float worn=psFNoise(uvF*83.)*.56+.31*coatF+.13*(.5+grainF);
  vec2 skid=mat2(.985,.172,-.172,.985)*deck;
  float touchdown=psFLine(abs(skid.x)-.142,.028,aa+.012)*(1.-smoothstep(.14,.31,abs(skid.y+.06)));
  float rubber=touchdown*(.243+.46*psFNoise(skid*vec2(437.,11.)));
  float burn=length(abs(skid)-vec2(.16,.12));
  float scorch=(1.-smoothstep(.018,.137,burn+.111*(worn-.5)))*.67;
  float heat=psFLine(burn-.102,.02,aa+.018);
  float outer=psFLine(rad-.413,.006,aa)+.63*psFLine(rad-.427,.0017,aa);
  float circle=psFLine(rad-.268,.008,aa);
  float spoke=psFLine(min(abs(deck.x),abs(deck.y)),.012,aa)*smoothstep(.291,.297,rad)*(1.-smoothstep(.39,.403,rad));
  float theta=atan(deck.x,deck.y+.000001);
  float blast=psFNoise(deck/max(.073,rad)*46.+rad*3.);
  float wash=smoothstep(.22,.36,rad)*(1.-smoothstep(.366,.481,rad))*(.12+.29*blast);
  bodyF=mix(bodyF,vec3(.38,.308,.241),wash*wear);
  finishF+=.11*wash;
  float ladder=psFLine(rad-.356,.014,aa)*psFLine(fract(theta*17.1887)-.5,.138,aa*51.)*step(.74,abs(sin(theta*2.)));
  float coat=clamp(spoke+circle+ladder+outer,.0,1.)*(1.-smoothstep(.63,.9,worn)*wear);
  bodyF*=.81+.32*shingle+.45*grainF;
  bodyF=mix(bodyF,mix(vec3(.8,.775,.665),accentF,clamp(outer+ladder,0.,1.)),coat);
  bodyF*=1.-expansion*.68;
  bodyF=mix(bodyF,vec3(.127,.071,.036),heat*.36*wear);
  bodyF*=1.-min(.85,wear*(scorch+rubber*.67));
  finishF+=.12*expansion-.19*rubber*wear+.14*scorch*wear-.17*coat;
  slopeF=vec2(uvTile.x<uvTile.y?1.:0.,uvTile.y<uvTile.x?1.:0.)*expansion*.21;
  lightF+=accentF*spoke*(.13+shade*.82+phase*.59);
`];