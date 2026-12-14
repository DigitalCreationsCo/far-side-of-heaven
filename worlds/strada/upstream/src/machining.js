// Player-only detailing, in metres in the original wheel master. Use the
// modelled embossing, drill ports and hard edges as masks. All coordinates
// rotate with the unsprung assembly except the light and fixed liner.
export const machining=/*glsl*/`
#ifndef LITE
uniform vec4 wheelWell;

vec3 archLiner(vec3 c,vec3 ambient){
  float x=abs(vLocal.x);
  if(x<.468||vLocal.y<.122||vLocal.y>.766)return c;
  bool front=vLocal.z<0.;
  float radius=front?wheelWell.z:wheelFinish.y;
  float z=vLocal.z-(front?wheelWell.x:wheelWell.y);
  float gap=length(vec2(z,max(0.,vLocal.y-radius)))-radius;
  // Follow the folded arch return and felt wheelhouse in the sprung
  // shell. Darken the recessed wall where it meets the undertray.
  float liner=1.-smoothstep(.018,.035,abs(gap-.0235));
  float edge=smoothstep(-.166,.149,x-wheelWell.w);
  float rib=inkBand(x-wheelWell.w,.066,.007,.004);
  return mix(c,c*(.32+.41*edge)+ambient*(.009+.027*edge+.022*rib),liner);
}

#ifndef COACH_SKIN
// Six small mould inserts cast the nominal section and aspect ratio on
// either side of the wheel. An insert is 14 mm wide, with 2.2 mm strokes.
float sizeStamp(vec2 p,float aa){
  bool classic=wheelFinish.w>1.5;
  float cell=floor((p.x+.042)/.014);
  float x=p.x+.035-cell*.014-p.y*.117;
  if(cell==3.)return inkBand(x-.37*p.y,0.,.0011,aa);
  int mask=cell<.5?91:cell<1.5?(classic?109:111):cell<2.5?109:
           cell<4.5?(classic?102:79):(classic?109:63);
  int crossbar=abs(p.y)<.00355?64:p.y>0.?1:8;
  int upright=p.y>0.?(x>0.?2:32):(x>0.?4:16);
  float a=(mask&crossbar)!=0?abs(p.y-(crossbar==1?.0071:crossbar==8?-.0071:0.)):.02;
  float b=(mask&upright)!=0?abs(abs(x)-.0043):.02;
  return inkBand(min(max(a,abs(x)-.0037),b),0.,.0011,aa);
}

vec3 radialTyre(vec3 c,int m,vec3 ambient,vec3 reflection,float shade,float r,float aa){
  float lip=wheelFinish.x,radius=wheelFinish.y,width=wheelFinish.z;
  float wall=smoothstep(.807*width,.978*width,vLocal.x);
  float wet=sat(.71*damp+.67*rain);
  vec3 gum=ambient*(.024+.033*wall)+reflection*(.009+.039*wet*wall);
  float pixel=max(aa,.46*max(fwidth(vLocal.y),fwidth(vLocal.z)));
  float stopped=1.-smoothstep(.00024,.028,vWheel.x);
  float detail=stopped*(1.-smoothstep(.0018,.0068,pixel));
  float raised=float(m==3&&r<radius-.019);
  // Sipes and lettering have their own physical mesh. Match the rest
  // of the rubber at speed so tiny strokes don't flicker as they revolve.
  if(m==3)c+=ambient*.051;
  float lanes=1.-smoothstep(.66*width,.814*width,abs(vLocal.x));
  float channel=lanes*(1.-smoothstep(radius-.007,radius-.001,r));
  c=(c+gum)*(1.-.56*channel-.61*detail*float(m==3)*(1.-raised));
  if(wall<.001)return c;
  float centre=.5*(lip+radius-.009);
  float t=r-centre;
  float relief=inkBand(r,lip+.014,.0021,aa);
  float edge=inkBand(abs(t),.0163,.0014,aa)-.86*inkBand(abs(t),.0138,.0013,aa);
  float shoulder=inkBand(r,radius-.027,.0015,aa)-inkBand(r,radius-.023,.0012,aa);
  vec3 light=ambient+.095*shade*keyLight;
  c+=wall*light*(.079*relief+.059*edge+.043*shoulder)*(1.-smoothstep(.0024,.008,aa));
  if(detail>.001&&abs(t)<.017&&wall>.85){
    float theta=atan(vLocal.y>=0.?-vLocal.z:vLocal.z,max(abs(vLocal.y),.00001));
    float u=theta*centre,s=abs(u);
    // Radial fluting between VELOCE and the two mould-release stamps.
    float rib=abs(fract((s+.293*t)/.0095)-.5);
    float panel=inkBand(s,.264,.063,pixel)*inkBand(t,0.,.009,pixel);
    float hatch=(1.-smoothstep(.07,.38,rib))*panel*(1.-smoothstep(.001,.0035,pixel));
    float arrow=inkBand(abs(s-.077)+.72*t,.008,.0019,pixel)*inkBand(t,0.,.009,pixel);
    float mark=0.;
    if(abs(u-.144)<.042&&abs(t)<.009)
      mark=sizeStamp(vec2(u-.144,t),pixel)*(1.-smoothstep(.0016,.0038,pixel));
    // The paint balance dot sits beside the modelled valve stem.
    float valve=wheelFinish.w==1.?1.3007963:1.1787963;
    float dotR=length(vec2(u-valve*centre,t));
    float dotMask=float(vLocal.y>0.)*(1.-smoothstep(.0047-pixel,.0047+pixel,dotR));
    c+=detail*(light*(.219*raised+.132*arrow+.194*mark+.067*hatch-.021*panel)
                +reflection*.032*raised+vec3(.263,.145,.024)*dotMask);
  }
  return c;
}

// Local tangent distance to the nearest repeated feature. The phase
// matches the authored wheel, where the lathe starts at local -Z.
float pitchOffset(float count,float phase,float r){
  float z=abs(vLocal.z)<.000001?.000001:-vLocal.z;
  float turn=(atan(vLocal.y,z)-phase)*.159154943;
  return (fract(turn*count+.5)-.5)*(6.283185307*r/count);
}

vec3 brakeSteel(vec3 c,int m,vec3 light,vec3 reflection,float r,float aa,float detail){
  float R=wheelFinish.x*.782,u=r/R;
  // The wear face picks up a broad anisotropic reflection of the sky.
  // It depends on height above the spindle, independent of wheel spin.
  float axis=sat(abs(vWheel.y)/r);
  float streak=axis*axis;
  float lap=smoothstep(.492,.581,u)*(1.-smoothstep(.902,.977,u));
  float broad=cos(r*392.)*(1.-smoothstep(.002,.0048,aa));
  float fine=cos(r*1594.)*(1.-smoothstep(.00045,.0013,aa));
  vec3 iron=vec3(.313,.296,.278)*light+reflection*.124;
  iron*=.815+.168*lap+.497*streak*streak+.052*broad+.045*fine;
  iron*=.32+.927*vFinish.y;
  if(m==17)iron=mix(c,iron,.739);
  // A small bevel catches the light on the four staggered rows of
  // drilled ports. At speed the openings average into the wear face.
  else if(detail>.001){
    vec2 row=u<.626?vec2(.571,0.):u<.729?vec2(.681,.081):
             u<.829?vec2(.777,.162):vec2(.881,.243);
    vec2 bore=vec2(pitchOffset(14.,row.y,r),r-R*row.x);
    float d=length(bore);
    float cut=1.-smoothstep(.0028-aa,.0036+aa,d);
    float glint=inkBand(d,.00396,.0008,aa)*sat(.65+bore.y*109.);
    iron=iron*(1.-.895*detail*cut)+light*(.169*detail*glint);
  }
  return iron;
}

void forgedParts(inout vec3 c,int m,vec3 ambient,vec3 reflection,float shade,float r,float aa){
  float lip=wheelFinish.x,width=wheelFinish.z;
  float R=lip*.782,x=vLocal.x;
  vec3 light=ambient+.16*keyLight*shade;
  float detail=(1.-smoothstep(.0011,.0058,aa))*(1.-smoothstep(.0007,.087,vWheel.x));
  if((m==17||m==3)&&x<.05){
    c=brakeSteel(c,m,light,reflection,r,aa,detail);
    return;
  }
  if(m==15){
    if(x>.02&&x<.044&&r>.967*R&&r<1.01*R){
      // Vent windows between the two iron plates, with narrow solid
      // cheek walls. The dark annulus persists at high angular speed.
      float slot=.723;
      if(detail>.001){
        float s=pitchOffset(36.,0.,r)+.32*(x-.033);
        slot=mix(slot,inkBand(s,0.,.061*R,aa),detail);
      }
      c=c*(1.-.819*slot*inkBand(x,.0325,.0058,aa))
         +light*.126*inkBand(abs(x-.0325),.008,.0015,aa);
      return;
    }
    if(x>.042&&x<.056&&r>.346*R&&r<.50*R&&detail>.001){
      // The brake bell is retained by ten shouldered bobbins.
      float d=length(vec2(pitchOffset(10.,.15,r),r-.432*R));
      c+=light*detail*(.311*inkBand(d,.0062,.0021,aa)-.09*inkBand(d,0.,.004,aa));
    }
    if(r>lip-.026&&x<width*.763)c*=.61;
  }
  if(m==17&&wheelFinish.w!=1.&&detail>.001){
    // Socket recesses in five lug screws, and in the 25 small screws
    // around the separate dish on the Strale. Leave the axle emblem lit.
    bool dish=x<.1;
    float core=dish?.19:.045;
    vec2 delta=abs(vec2(pitchOffset(dish?25.:5.,dish?0.:.62831853,r),r-core));
    float hex=max(delta.x,dot(delta,vec2(.5,.8660254)));
    float size=dish?.0027:.0043;
    c=c*(1.-.793*detail*inkBand(hex,0.,size,aa))
        +light*.349*detail*inkBand(hex,size+.0013,.0013,aa);
  }else if(m==16){
    float key=float(vLocal.y>0.)*inkBand(vLocal.z,0.,.0021,aa);
    c+=light*(vec3(.12,.012,.003)+.461*detail*key);
    c*=1.-.336*inkBand(r,.036,.0016,aa);
  }else if(r>lip-.018&&x>width*.874){
    float rim=inkBand(r,lip-.002,.0017,aa)-.73*inkBand(r,lip-.009,.0014,aa);
    c+=light*.19*rim*(1.-smoothstep(.002,.006,aa));
  }else if((m==4||m==13||m==17)&&r>.068){
    // Narrow turned grain on machined flats, filtered before it becomes
    // smaller than a pixel. The paint still colours the bevel beneath.
    float cut=cos(r*1397.)*(1.-smoothstep(.00045,.0015,aa));
    c+=light*(.078+.029*cut)*abs(vFace.x);
  }
  c=max(c,vec3(.002));
}
#endif
#endif
`
