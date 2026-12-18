// A ray starts on the inside of a pane in metres. The suite spans several
// mullions, so a counter or partition seen through two panes stays continuous.
// Only the near LOD traces solids. This file adds no texture or vertex inputs.
export const suites=/* glsl */ `
float psPanel(vec2 delta,vec2 halfSize,float px){
  vec2 edge=abs(delta)-halfSize;
  return 1.-smoothstep(-px,px,max(edge.x,edge.y));
}
// Tight clip against the nearest surface already seen along this ray.
// The entry axis gives light on horizontal tops and shaded vertical returns.
void psSolid(vec3 origin,vec3 invRay,vec3 low,vec3 high,vec3 tint,
             inout float nearest,inout vec3 colour){
  vec3 a=(low-origin)*invRay,b=(high-origin)*invRay;
  vec3 enter=min(a,b),leave=max(a,b);
  float t=max(enter.x,max(enter.y,enter.z));
  if(t<.001||t>=nearest||t>min(leave.x,min(leave.y,leave.z)))return;
  nearest=t;
  vec3 hit=origin+t/invRay;
  vec3 face=min(high-hit,hit-low);
  float edge=t==enter.y?min(face.x,face.z):t==enter.x?min(face.y,face.z):min(face.x,face.y);
  float rim=1.-smoothstep(.0,.013,edge);
  colour=tint*(t==enter.y?1.46:t==enter.x?.58:1.)*(.54+.46*smoothstep(.0,.42,hit.y));
  colour+=rim*vec3(.033,.028,.021);
}
// A spray of tapered blades. Two offset sections, each clipped independently
// against the room, give a silhouette even when walking past at a grazing angle.
vec2 psBlades(vec2 q,float seed,float px){
  // Leaflets narrow at both ends. Curvature and pitch vary independently
  // across fronds, while the two leafy planes remain stable in room space.
  float r=length(q);
  float bend=.44*r*r*q.x+.061*sin(5.*r+seed);
  float branch=(atan(q.x,max(.0001,q.y))*.31831+.5)*10.+seed+bend;
  float id=floor(branch),k=psFHash(vec2(id,seed));
  float tip=.51+.478*k-.167*abs(q.x);
  float u=r/tip;
  float axis=fract(branch)-.5;
  float side=abs(axis);
  float arc=sin(3.14159*clamp((u-.138)*1.16,.0,1.));
  float width=(.26+.213*k)*sqrt(max(.0,arc));
  float v=side/max(.001,width);
  float node=(20.+6.*k)*r-.94*v-.27*sin(2.6*v)+k*9.+step(.0,axis)*.48;
  float leafSeed=psFHash(vec2(id+seed,floor(node)));
  float section=abs(fract(node)-.52);
  float outline=length(vec2((v-.45)*2.07,section*(4.36+leafSeed*2.7)));
  float blur=clamp(px*16.,.042,.31);
  float leaf=1.-smoothstep(.87-blur,1.+blur,outline);
  float spine=1.-smoothstep(.002+.0021*(1.-u),.0054+.67*px,side*r*.314);
  float mask=max(spine,leaf)*(1.-smoothstep(tip-.027,tip+px,r))*smoothstep(-.02,.024,q.y);
  float lightness=.56+.79*leafSeed+.29*step(.0,axis)+.32*(1.-smoothstep(.015,.14,section));
  return vec2(mask,mix(lightness,.67,spine));
}
vec3 psSuite(vec2 st,vec2 slope,vec3 span,float suite,float tenant,float pane,
             float lobby,float residential,float px,vec2 curtainUV){
  vec3 origin=vec3(st*span.xy,0.);
  vec3 ray=vec3(slope,1.);
  vec3 invRay=mix(vec3(-1.),vec3(1.),step(vec3(0.),ray))/max(vec3(.00001),abs(ray));
  vec3 walls=max(-origin*invRay,(span-origin)*invRay);
  float t=min(walls.x,min(walls.y,walls.z));
  vec3 h=clamp(origin+ray*t,vec3(0.),span);
  float w=span.x,height=span.y,z=span.z;
  bool side=t==walls.x;
  bool ceiling=t==walls.y&&ray.y>.0;
  bool floorHit=t==walls.y&&ray.y<=.0;
  vec2 q=side?h.zy:h.xy;
  float along=side?z:w;
  float b=max(.006,px*(1.+.15*t));
  float style=fract(tenant*4.657+suite*.79);
  float sx=w*(.33+.34*tenant),part=w*(.16+.67*step(.5,tenant));
  float counter=.765+.323*lobby,depth=z*(.41+.09*suite);
  float chair=sx+(suite<.5?1.59:-1.59);
  float pot=w*(tenant>.53?.148:.852);
  float size=.87+.57*lobby;
  vec3 stone=mix(vec3(.34,.321,.297),vec3(.293,.342,.37),tenant);
  vec3 oak=mix(vec3(.166,.085,.045),vec3(.32,.231,.138),suite);
  vec3 trim=vec3(.026,.023,.021);
  vec3 light=vec3(1.,.91,.73);
  vec3 colour;
  // Recessed linear lights in a coffered grid. Falloff on the walls uses
  // the same grid centre as the overhead emitter and its floor reflection.
  vec2 cell=vec2(w/4.,1.67);
  vec2 grid=abs(fract(h.xz/cell)-.5)*cell;
  if(ceiling){
    vec2 gap=cell*.5-grid;
    float seam=psFLine(min(gap.x,gap.y),.018,b);
    float channel=psPanel(grid,vec2(.106,.624),b);
    float diffuser=psPanel(grid,vec2(.061,.581),b);
    float lit=step(.12,psFHash(floor(h.xz/cell)+tenant));
    colour=stone*(.82-.47*seam-.67*channel);
    colour+=light*lit*(2.4*diffuser+.414*exp(-5.*length(grid*vec2(1.5,.49))));
  }else if(floorHit){
    vec2 joint=abs(fract(h.xz/1.28+.5)-.5);
    float seam=psFLine(min(joint.x,joint.y),.007,b);
    colour=mix(vec3(.135,.108,.09),vec3(.174,.194,.204),tenant)*(1.-.38*seam);
    colour+=light*(.052+.099*lobby)*exp(-3.*grid.x-.74*grid.y);
    colour*=.43+.57*smoothstep(.01,.71,min(z-h.z,min(h.x,w-h.x)));
    vec2 shadow=max(vec2(0.),abs(h.xz-vec2(sx,depth+.31))-vec2(1.43,.35));
    vec2 below=max(vec2(0.),abs(h.xz-vec2(chair,1.786))-vec2(.515,.385));
    float base=min(min(length(shadow),length(below)),max(.0,length(h.xz-vec2(pot,1.27))-.25));
    colour*=1.-.76*exp(-5.32*base);
    colour+=.018*psFNoise(h.xz*21.3);
    colour+=vec3(.052,.036,.017)*exp(-1.2*abs(h.x-sx))*exp(-.71*abs(h.z-depth));
  }else{
    float margin=min(q.x,along-q.x);
    float high=q.y/height;
    float lamp=fract(q.x/(side?cell.y:cell.x));
    float pool=1.-smoothstep(.01,.17+.89*(1.-high),abs(lamp-.5));
    colour=stone*(.31+.48*high+.82*pool*high*high);
    float oakZone=1.-smoothstep(.225,.23+b/along,abs(q.x/along-.74));
    float ribs=psFLine(fract(q.x*11.)-.5,.083,11.*b);
    colour=mix(colour,oak*(.57+.49*high+.29*pool-.25*ribs),oakZone);
    float doorH=2.27+.72*lobby;
    vec2 door=vec2(q.x-along*(.19+.15*suite),q.y-doorH*.5);
    float casing=psPanel(door,vec2(.784,doorH*.5+.07),b);
    float doors=psPanel(door,vec2(.713,doorH*.5),b);
    colour=mix(colour,trim,casing);
    colour=mix(colour,vec3(.165,.169,.163)*(.41+.53*lamp+.35*high)
             *(1.-.77*psFLine(door.x,.012,b)),doors);
    colour+=light*psPanel(door-vec2(.0,doorH*.5+.18),vec2(.218,.028),b);
    colour+=light*.79*psFLine(q.y-height+.188,.025,b);
    colour*=.26+.74*smoothstep(.0,.37,min(q.y,margin));
    colour*=.41+.59*smoothstep(.079,.129,q.y);
    // Art and a recessed wall wash above the waiting area.
    vec2 art=vec2(q.x-along*.748,q.y-(1.78+.43*lobby));
    float picture=psPanel(art,vec2(.966,.611),b);
    float sun=1.-smoothstep(.254,.254+b,length(art-vec2(-.34,.132)));
    vec3 mural=mix(vec3(.058,.123,.145),vec3(.337,.476,.424),smoothstep(-.12,.15,art.y-.23*sin(3.*art.x)));
    colour=mix(colour,mural+sun*vec3(.65,.29,.093),picture);
    colour+=light*.72*psPanel(art-vec2(.0,.661),vec2(.704,.018),b);
    // Fluted panels, perforated bronze side walls and stone inlay.
    // Keep the tall volume in scale with a second upper register.
    float line=psFLine(q.y-3.4,.027,b);
    float recessed=smoothstep(3.37,3.43+b,q.y)*lobby;
    float slats=psFLine(fract(q.x*5.73)-.5,.167,b*5.73);
    float flax=psFNoise(q*vec2(13.,.91));
    float pores=psFNoise(q*vec2(21.,8.));
    colour*=.951+.063*flax+.033*pores;
    colour=mix(colour,oak*(.53+.29*flax-.41*slats),.65*recessed);
    colour+=light*line*lobby*(.14+.63*style);
    if(side){
      float panel=psPanel(q-vec2(along*.74,1.754),vec2(1.62,1.49),b);
      vec3 copper=vec3(.118,.073,.039)*(.47+.34*flax+.39*pool-.31*slats);
      colour=mix(colour,copper,panel);
      colour*=.68;
    }else if(style>.39){
      vec2 motif=art*vec2(.73,1.);
      float radius=length(motif);
      float glyph=psFLine(radius-.35,.025,b)+psFLine(radius-.46,.008,b);
      glyph+=psFLine(motif.x,.018,b)*(1.-smoothstep(.412,.49,abs(motif.y)));
      glyph+=psFLine(motif.y,.012,b)*(1.-smoothstep(.426,.503,abs(motif.x)));
      vec3 darkStone=vec3(.034,.069,.076)*(.46+.38*pores+.26*flax);
      colour=mix(colour,darkStone+vec3(.62,.45,.226)*glyph,picture);
    }
  }
  // A full-height fluted room divider and a desk with a cantilevered top.
  // All solids are in the same space as the ceiling and the rear wall.
  psSolid(origin,invRay,vec3(part,0.,z*.56),vec3(part+.143,height,z),oak,t,colour);
  psSolid(origin,invRay,vec3(sx-1.28,.0,depth+.054),vec3(sx+1.28,.14,depth+.541),trim,t,colour);
  vec3 cladding=mix(oak,vec3(.062,.091,.084),smoothstep(.34,.77,style));
  psSolid(origin,invRay,vec3(sx-1.37,.14,depth),vec3(sx+1.37,counter,depth+.618),cladding*.86,t,colour);
  psSolid(origin,invRay,vec3(sx-1.51,counter,depth-.114),vec3(sx+1.51,counter+.077,depth+.695),stone*1.38,t,colour);
  vec3 p=origin+ray*t;
  if(abs(p.z-depth)<.002){
    colour*=.82+.24*psFNoise(p.xy*vec2(16.,1.2))-.33*psFLine(fract(p.x*13.)-.5,.124,13.*b);
    colour+=light*.216*exp(-7.*max(.0,counter-p.y));
    colour+=light*.83*psFLine(p.y-counter+.076,.017,b);
  }
  psSolid(origin,invRay,vec3(sx-.35,counter+.07,depth+.43),vec3(sx-.29,counter+.35,depth+.54),trim,t,colour);
  psSolid(origin,invRay,vec3(sx-.68,counter+.25,depth+.413),vec3(sx+.03,counter+.68,depth+.49),trim,t,colour);
  if(abs(origin.z+ray.z*t-depth-.413)<.002){
    vec2 panel=origin.xy+ray.xy*t-vec2(sx-.325,counter+.465);
    float slot=psPanel(panel-vec2(.0,.119),vec2(.198,.008),b);
    float led=psPanel(panel-vec2(.295,-.176),vec2(.012,.006),b);
    colour+=vec3(.023,.027,.033)*(.71+panel.y)-vec3(.014)*slot+vec3(.113,.476,.421)*led;
  }
  // Small working light, set back behind the stone lip.
  if(style>.33){
    float lampX=sx+.87;
    psSolid(origin,invRay,vec3(lampX-.149,counter+.077,depth+.26),vec3(lampX+.149,counter+.103,depth+.444),trim,t,colour);
    psSolid(origin,invRay,vec3(lampX-.026,counter+.073,depth+.33),vec3(lampX+.026,counter+.62,depth+.384),trim,t,colour);
    psSolid(origin,invRay,vec3(lampX-.196,counter+.471,depth+.23),vec3(lampX+.196,counter+.697,depth+.491),light*.86,t,colour);
  }
  // Upholstered seat and back on the public side of the counter.
  vec3 cloth=mix(vec3(.061,.105,.093),vec3(.202,.083,.045),tenant);
  psSolid(origin,invRay,vec3(chair-.526,.128,1.43),vec3(chair+.526,.456,2.119),cloth,t,colour);
  psSolid(origin,invRay,vec3(chair-.517,.41,1.99),vec3(chair+.517,.878,2.178),cloth*.86,t,colour);
  psSolid(origin,invRay,vec3(pot-.256,.0,1.02),vec3(pot+.256,.526*size,1.53),stone*.62,t,colour);
  if(lobby>.5||suite>.42){
    for(int i=0;i<2;i++){
      float zLeaf=1.126+.29*float(i);
      vec2 leaf=(origin.xy+slope*zLeaf-vec2(pot,.497*size))/size;
      if(t>zLeaf&&abs(leaf.x)<.95&&leaf.y<1.){
        vec2 blade=psBlades(leaf,8.*tenant+float(i)*7.,b);
        vec3 green=mix(vec3(.018,.043,.023),vec3(.076,.161,.045),leaf.y);
        colour=mix(colour,green*blade.y,blade.x);
        if(blade.x>.75)t=zLeaf;
      }
    }
  }
  // The fabric plane sits 9 cm behind the seals. Keep the motion of its
  // edge independent of both the rear wall and foreground furniture.
  vec2 front=curtainUV+slope*.09/vec2(2.63158,height);
  float blind=step(.54,pane)*smoothstep(.29+.62*tenant,.296+.62*tenant+px,front.y);
  float pleat=1.-smoothstep(.05+.129*pane,.057+.129*pane+px,min(front.x,1.-front.x)+.052*sin(front.y*3.14));
  pleat*=residential*step(.39,suite);
  float weave=1.-smoothstep(.005,.035,px);
  float fabric=.18+.088*weave*cos(131.*front.x);
  float slats=.186+.084*weave*cos(133.*front.y);
  float cover=mix(blind,pleat,residential);
  colour=mix(colour,vec3(.95,.893,.764)*mix(slats,fabric,residential),cover*(1.-lobby)*.9);
  return colour*(.61+.39*smoothstep(.0,.39,t));
}
`;
