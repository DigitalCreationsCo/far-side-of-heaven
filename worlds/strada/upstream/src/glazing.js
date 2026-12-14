import {Vector3,Vector4} from 'three'
import {makeGrip} from './cockpit-hands.js'

// All points in shell space, in metres. The three pairs of aperture
// slopes were measured on the bonded panes of the full STR1 shells.
// The steering wheel uses the same pivot, inclination and reduction as the
// moving column in the first-person model.
export const cabins=[
  {rail:[.785,.416,1.233,.876],rake:[.719,1.515,1.541,3.095],helm:[.813,-.306,.272,9.52],rest:.132},
  {rail:[.734,.487,1.159,.835],rake:[.754,1.198,1.931,3.126],helm:[.805,-.296,.233,7.37],rest:.112},
  {rail:[.741,.345,1.199,.825],rake:[.667,1.057,1.826,2.046],helm:[.803,-.318,.321,10.8],rest:.093}
]

export function attachCabin(params,id){
  const {rail,rake,helm,rest}=cabins[id]
  const [y,z,angle,ratio]=helm
  params.cabinRail={value:new Vector4(...rail)}
  params.cabinRake={value:new Vector4(...rake)}
  params.cabinColumn={value:new Vector4(y,z,Math.tan(angle),rest)}
  const motion=new Vector4(1,0,0,0)
  params.cabinMotion={value:motion}
  // Use the cockpit solver for sliding grip, including the square yoke
  // and flat-bottom rim. Resolve the two contact frames once per change.
  const grip=makeGrip(),contact=new Vector3()
  const palms=[new Vector4(),new Vector4()]
  const reach=new Vector4(Math.cos(angle),Math.sin(angle),0,0)
  params.cabinLeft={value:palms[0]}
  params.cabinRight={value:palms[1]}
  params.cabinReach={value:reach}
  let previous
  function poseCabin(steer=0,pitch=0,roll=0){
    const a=Math.max(-4.43,Math.min(4.43,-steer*ratio))
    // Give the helmet a few millimetres of movement relative to the seat.
    motion.z=Math.max(-.014,Math.min(.014,roll*.22))
    motion.w=Math.max(-.013,Math.min(.013,pitch*.23))
    if(previous===a)return
    previous=a
    motion.x=Math.cos(a)
    motion.y=Math.sin(a)
    grip.pose(id,a)
    for(let i=0;i<2;i++){
      const q=grip.uniforms.palms.value[i]
      contact.set(i?-.043:.043,.054,-.074).applyQuaternion(q).add(grip.uniforms.wrists.value[i])
      palms[i].set(contact.x,contact.y,2*(q.x*q.y-q.z*q.w),1-2*(q.x*q.x+q.z*q.z))
      reach.setComponent(i+2,contact.z)
    }
  }
  poseCabin()
  return poseCabin
}

// The painted canopy is a structural, closed skin under the glass.
// Trace from each real pane inwards in its own frame. Keep the opaque
// depth and the original heater, seal, wiper and damaged glass draws.
export const glazing=/*glsl*/`
#ifndef LITE
uniform mat4 modelMatrix;
uniform vec4 cabinRail, cabinRake, cabinColumn, cabinMotion;
uniform vec4 cabinLeft, cabinRight, cabinReach;

// Exact entry distance in a unit ball scaled to the upholstery.
// Store the material and local coordinates only at the nearest entry.
void cushion(vec3 p,vec3 ray,vec3 size,float tag,inout vec2 hit,inout vec3 local){
  vec3 o=p/size,d=ray/size;
  float a=dot(d,d),b=dot(o,d);
  float disc=b*b-a*(dot(o,o)-1.);
  if(disc>0.){
    float t=(-b-sqrt(disc))/a;
    if(t>0.&&t<hit.x){
      hit=vec2(t,tag);
      local=o+d*t;
    }
  }
}

// A head restraint has a flatter face than the bolsters. Intersect the
// outer box first, then fit a single curved pad at the point of entry.
// The local roll radius rounds the top and the vertical stitched edges.
void headPad(vec3 p,vec3 ray,bool vintage,inout vec2 hit,inout vec3 local){
  vec3 size=vec3(.138,cabinColumn.w,.078);
  vec3 nearFace=(-sign(ray)*p-size)/max(abs(ray),vec3(.0001));
  float t=max(max(nearFace.x,nearFace.y),nearFace.z);
  vec3 q=p+ray*t;
  if(t>0.&&t<hit.x&&all(lessThanEqual(abs(q),size+.0001))){
    vec3 roll=vintage?vec3(.052,.046,.078):vec3(.07,.077,.078);
    vec3 core=size-roll;
    cushion(p-clamp(q,-core,core),ray,roll,3.,hit,local);
  }
}

float piping(float x,float halfWidth){
  return 1.-smoothstep(halfWidth*.56,halfWidth,abs(x));
}

// Project through the far window, retaining the dark pillars, headliner
// and transmission tint of the second pane. Probe sampling is confined
// to the actual opening and uses explicit LOD to soften distant scenery.
vec3 farWindow(vec3 p,vec3 ray,vec3 view){
  bool back=ray.z>0.;
  float slope=back?cabinRake.w:cabinRake.z;
  float edge=back?cabinRake.y:cabinRake.x;
  float side=(cabinRail.x-sign(ray.x)*p.x-cabinRail.y*(p.y-1.))
             /max(.001,abs(ray.x)+cabinRail.y*ray.y);
  float end=(edge-sign(ray.z)*p.z-slope*(p.y-1.))
            /max(.001,abs(ray.z)+slope*ray.y);
  vec3 q=p+clamp(min(side,end),.055,3.)*ray;
  float h=cabinRail.z;
  float margin;
  if(side<end){
    float sill=cabinRail.w+.076*q.z;
    float front=h+.118+.724*q.z;
    float rear=h+.179-.39*q.z;
    margin=min(q.y-sill,min(h,min(front,rear))-q.y);
    margin=min(margin,abs(q.z-.49-.157*(q.y-1.))-.021);
  }else{
    float width=back?.505-.064*float(wheelFinish.w==1.):.602;
    margin=min(width-abs(q.x)-.123*(q.y-1.),min(q.y-(back?.941:.814),h+.023-q.y));
  }
  float aperture=smoothstep(.001,.022,margin);
  float edgeLight=piping(margin+.021,.015);
  vec3 lining=vec3(.066,.074,.086)*(.49+.76*sat((q.y-.7)*2.)+.82*edgeLight);
  if(aperture>0.){
    vec3 outside=textureLod(probe,-view,1.83).rgb;
    vec3 transmitted=vec3(.116,.139,.149)+outside*vec3(.363,.381,.406);
    lining=mix(lining,transmitted,aperture);
  }
  return lining;
}

// Coordinates in the tilted column frame. The knuckles track the rim,
// while the sleeve always leads from the cuff to the lower armrest.
void glove(vec3 p,vec3 d,vec4 frame,float depth,float side,inout vec2 hit,inout vec3 uvw){
  vec3 grip=vec3(frame.xy,depth);
  vec2 along=frame.zw,across=vec2(along.y,-along.x)*side;
  vec3 v=p-grip;
  vec3 fist=vec3(dot(v.xy,across),dot(v.xy,along),v.z)-vec3(.008,.009,.006);
  vec3 r=vec3(dot(d.xy,across),dot(d.xy,along),d.z);
  cushion(fist,r,vec3(.038,.062,.046),13.,hit,uvw);
  vec3 wrist=grip+vec3(.027*across-.032*along,.051);
  vec3 elbow=vec3(side*.223,-.222,.354);
  vec3 arm=p-.5*(elbow+wrist);
  vec2 slope=(elbow.xy-wrist.xy)/(elbow.z-wrist.z);
  arm.xy-=slope*arm.z;
  d.xy-=slope*d.z;
  cushion(arm,d,vec3(.058,.061,.5*(elbow.z-wrist.z)+.032),11.,hit,uvw);
}

// Signed distance to the hoop centreline in its rotating frame.
// The Corsa bottom flattens over the last 18 mm. Fit the Falco's
// asymmetric superellipse with a fourth power and a corner correction.
float hoop(vec2 at,bool vintage,bool track){
  if(track){
    float v=at.y*at.y/max(dot(at,at),.0001);
    vec2 q=vec2(at.x,(at.y-v*(at.y<0.?.008:.015))*(at.y<0.?1.22963:1.11409));
    q*=q;
    return sqrt(sqrt(dot(q,q)))*(1.+.082*v*(1.-v))-.166;
  }
  if(vintage)return length(at)-.178;
  float arc=length(at*vec2(1.04094,1.))-.178;
  if(at.y>=-.126)return arc;
  float w=min(at.x*at.x*68.2,1.);
  return max(arc,(-.143-at.y+.017*w*w*w)*.87);
}

void cabinParts(vec3 p,vec3 d,bool vintage,bool track,inout vec2 hit,inout vec3 uvw){

  // The parcel shelf and the stitched upper dash sit at different
  // heights. The lower parts of the seats naturally disappear behind them.
  if(d.y<-.001){
    float t=(.933-p.y)/d.y;
    float z=p.z+d.z*t;
    if(t>0.&&t<hit.x&&z>.693&&z<1.53){
      hit=vec2(t,8.);
      if(d.z<=0.)return; // shelf ahead of every interior fitting
    }
    t=(.762-p.y)/d.y;
    z=p.z+d.z*t;
    if(t>0.&&t<hit.x&&z<-.543&&z>-1.108){
      hit=vec2(t,6.);
      if(d.z>=0.&&z<-.81)return;
    }
  }

  // Tilt both buckets about their shoulders. Each bolster spans the
  // back pad and the narrower head restraint, with room for a helmet.
  vec3 seat=p;
  seat.z-=.237*(p.y-.921);
  vec3 recline=d;
  recline.z-=.237*d.y;
  for(int row=0;row<2;row++){
    float x=row==0?-.345:.345;
    cushion(seat-vec3(x,.692,.464),recline,vec3(.229,.325,.103),1.,hit,uvw);
    cushion(seat-vec3(x,.863,.436),recline,
            vec3(track?.265:.246,vintage?.116:.138,.138),2.,hit,uvw);
    headPad(seat-vec3(x,1.061,.451),recline,vintage,hit,uvw);
  }

  // The rear camera often sees only the backs. Even at full travel,
  // the helmet stops at z = .384 and the forearms end well before it.
  if(d.z<0.&&hit.y>0.&&p.z+d.z*hit.x>.388)return;

  // Closed helmet, racing suit, and two sleeved forearms. Rotate the
  // steering index about the actual inclined steering-column pivot.
  vec3 centre=vec3(-.345+cabinMotion.z,1.062,.232+cabinMotion.w);
  cushion(p-centre,d,vec3(.113,.136,.139),5.,hit,uvw);
  cushion(p-centre+vec3(0,.067,.067),d,vec3(.098,.061,.098),14.,hit,uvw);
  cushion(p-vec3(-.345,.754,.203),d,vec3(.226,.239,.123),4.,hit,uvw);
  cushion(p-vec3(-.345,.736,-.626),d,vec3(.261,track?.15:.172,.173),7.,hit,uvw);
  vec3 j=p-vec3(-.345,cabinColumn.xy);
  mat2 tilt=mat2(cabinReach.x,cabinReach.y,-cabinReach.y,cabinReach.x);
  j.yz=tilt*j.yz;
  vec3 course=vec3(d.x,tilt*d.yz);
  glove(j,course,cabinLeft,cabinReach.z,-1.,hit,uvw);
  glove(j,course,cabinRight,cabinReach.w,1.,hit,uvw);
  if(abs(course.z)>.035){
    float t=-j.z/course.z;
    if(t>0.&&t<hit.x){
      vec2 uv=j.xy+course.xy*t;
      vec2 at=mat2(cabinMotion.x,-cabinMotion.y,cabinMotion.y,cabinMotion.x)*uv;
      if(max(abs(at.x),abs(at.y))<.2){
        float thickness=hoop(at,vintage,track);
        if(abs(thickness)<.019||dot(at,at)<.004356||abs(at.y)<.022&&abs(at.x)<.17){
          uvw=vec3(at,thickness);
          hit=vec2(t,9.);
        }
      }
    }
  }
  // Passenger-side instrument on the Corsa, twin gauges in the classic.
  if(!track)cushion(p-vec3(.014,.773,-.694),d,vec3(vintage?.112:.051,.078,.096),12.,hit,uvw);

  // Suspended mirror and stem. The exterior roof pressing constrains
  // its mounting height, especially under the Falco's lower header.
  float z=d.z-.228*d.x;
  if(abs(z)>.04){
    float t=(-.236-p.z+.228*(p.x+.047))/z;
    if(t>0.&&t<hit.x){
      vec2 q=p.xy+t*d.xy-vec2(-.047,cabinRail.z-.012);
      vec2 edge=max(abs(q)-vec2(.094,.021),vec2(0.));
      if(dot(edge,edge)<.000173||(abs(q.x)<.0095&&q.y>.02&&q.y<.103)){
        uvw=vec3(q,0.);
        hit=vec2(t,10.);
      }
    }
  }

}

vec3 cabinView(vec3 p,vec3 view,vec3 reflected,float shade){
  // The body transform is rigid. Row multiplication by the rotation is
  // its inverse, so heading, road banking, pitch and roll all cancel.
  vec3 d=(-view)*mat3(modelMatrix);
  bool vintage=wheelFinish.w>1.5;
  bool track=wheelFinish.w==1.;
  vec3 uvw=vec3(0.);
  vec2 hit=vec2(4.,0.);
  cabinParts(p,d,vintage,track,hit,uvw);
  vec3 trim=track?vec3(.436,.094,.045):vintage?vec3(.332,.202,.117):vec3(.389,.310,.193);
  vec3 hide=track?vec3(.118,.124,.132):vintage?vec3(.209,.149,.111):vec3(.19,.178,.166);
  vec3 ink=vec3(.052,.058,.068);
  vec3 material;
  vec3 q=p+d*hit.x;
  vec3 n=uvw;
  float sky=.52+.47*sat(.28+n.y);
  float grazing=1.-sat(abs(dot(n,d)));
  float sheen=grazing*grazing;
  int shape=int(hit.y+.5);
  if(shape==0){
    material=farWindow(p,d,view);
  }else if(shape<=3){
    // Fluted upholstery, raised seams and cut-outs for a pair of belts.
    vec2 leather=shape==3?vec2((abs(q.x)-.345)/.138,(q.y-1.061)/cabinColumn.w):n.xy;
    float edge=abs(leather.x)+.193*abs(leather.y);
    float welt=piping(edge-(shape==3?.867:.723),.048);
    float gather=shape==1?piping(abs(leather.x)-.411,.063):piping(leather.y+.043,.074);
    vec3 back=track?vec3(.091,.102,.127):hide*.641;
    material=mix(hide,back,smoothstep(.15,.43,n.z))*(sky-.127*gather);
    // Contrast piping faces the occupants. The rear moulding carries
    // a dark turned seam.
    float face=1.-smoothstep(-.523,.263,n.z);
    material+=trim*welt*(track?.631:.327)*(.145+.855*face);
    if(!vintage&&shape==2){
      float pass=length(vec2((abs(n.x)-.423)*1.46,(n.y-.459)*1.91));
      material+=vec3(.071+.049*face)*piping(pass-.237,.067);
      material=mix(ink*.497,material,smoothstep(.143,.217,pass));
    }
    if(vintage)material*=1.-.205*piping(abs(leather.y)-.54,.073);
    material+=vec3(.057,.066,.081)*sheen;
    // Crease shadow beneath the head restraint and gentle falloff
    // towards the footwell keep the uprights seated in the cabin.
    float neck=1.-smoothstep(.088,.163,abs(abs(q.x)-.345));
    material*=(.73+.27*smoothstep(.686,1.023,q.y))*(1.-.249*neck*piping(q.y-.96,.061));
  }else if(shape==5||shape==14){
    // Both the crown and the projecting chin share one shell finish.
    // The smoke shield narrows at its pivots, with a curved upper lip.
    vec3 h=(q-vec3(-.345+cabinMotion.z,1.062,.232+cabinMotion.w))/vec3(.113,.136,.139);
    float brow=.176+.136*sat(-h.z)-.081*h.x*h.x;
    float width=.072+.184*smoothstep(-.07,.862,-h.z);
    float bezel=max(abs(h.y-brow)-width,h.z-.139+1.93*(h.y-.153)*(h.y-.153));
    float visor=1.-smoothstep(-.024,.029,bezel);
    material=vec3(.093,.101,.116)*sky;
    float vent=piping(h.y+.408-.164*abs(h.x),.039)*piping(h.x,.468)*step(h.z,0.);
    material*=1.-.708*vent;
    float strip=piping(h.y-.367+.107*h.x+.124*h.x*h.x,.036);
    vec3 shield=vec3(.023,.031,.042)+reflected*(.039+.05*sheen);
    shield+=vec3(.069,.085,.106)*strip;
    material=mix(material,shield,visor);
    material*=1.-.57*piping(bezel,.046);
    material+=vec3(.105,.121,.138)*piping(bezel-.059,.018)*smoothstep(.102,.387,h.y);
    float hinge=length(h.zy-vec2(.124,.157));
    material+=vec3(.114)*piping(hinge-.064,.035);
    material+=vec3(.077,.092,.113)*sheen*sheen;
  }else if(shape==4||shape==11||shape==13){
    material=vec3(.066,.077,.089)*sky;
    if(shape==4){
      float strap=piping(abs(n.x)-.514-.121*n.y,.107)*smoothstep(.32,.68,-n.z);
      material+=vec3(.064,.067,.073)*strap;
    }else if(shape==13){
      // Stitched knuckles and three creases separating the fingers.
      float seam=piping(n.x-.32+.152*n.y*n.y,.061);
      float folds=piping(min(abs(n.y),abs(abs(n.y)-.331)),.048);
      material=vec3(.105,.114,.122)*(.898+.232*seam-.321*folds);
    }
    material+=vec3(.039,.042,.047)*sheen;
  }else if(shape==6||shape==8){
    float x=abs(q.x);
    float panel=shape==6?-.784:1.027;
    float groove=piping(q.z-panel-.126*q.x*q.x,.0068);
    float speaker=length(vec2(x-.459,(q.z-panel)*1.638));
    material=shape==6&&vintage?hide*.612:vec3(.144,.151,.163);
    material*=.794+.254*groove-.214*step(speaker,.127)-.229*piping(speaker-.116,.011);
  }else if(shape==7||shape==12){
    material=vec3(.086,.092,.099)*sky+vec3(.124)*sheen;
    material+=trim*.134*piping(q.z+.641,.008);
  }else if(shape==9){
    material=vintage?hide*.58:ink;
    material*=.63+.37*piping(n.z,.019);
    material+=vec3(.059)*piping(n.z-.008,.005);
    if(!vintage&&n.y>.13)material+=trim*piping(n.x,.009);
  }else{
    material=ink+.111*reflected*float(abs(n.y)<.032);
    material+=vec3(.17)*piping(n.y-.027,.004);
  }
  // Diffuse sky fill plus a subdued contribution from direct light.
  // Glancing sky and rain are added on the outside of this laminate.
  vec3 light=vec3(.348)+.877*bounce+.286*shade*keyLight;
  float shadeBand=1.-.247*smoothstep(cabinRail.z-.104,cabinRail.z+.014,p.y);
  return vec3(.012,.017,.024)+material*light*shadeBand*vec3(.912,.969,1.)*(1.-.497*under);
}
#endif
`
