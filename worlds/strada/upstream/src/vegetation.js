import * as T from 'three'
import {alpineSurface} from './alpine.js'
import {common} from './light.js'
import {cragVertex} from './falesia.js'
import {soilGLSL} from './soil-view.js'
import {grainGLSL} from './bosco.js'

const vertex=/*glsl*/`
attribute vec4 info;
varying vec3 P,N,Vcolor;
varying vec2 coord;
varying vec4 vMode;
varying float keep;
uniform float clock,passId,woodScale,woodRear,odometer;
uniform vec3 playerPos;
uniform vec2 woodAnchor;
uniform vec4 woodRange;
void main(){
  coord=uv;
  vMode=info;
  Vcolor=instanceColor;
  vec3 p=position;
  vec3 q=instanceMatrix[3].xyz;
  vec3 local;
  mat3 m=mat3(instanceMatrix);
  keep=1.;
  #ifdef ROCK
    float span=instanceMatrix[0].w;
    if(span>1.){
      // Low stone clusters taper into a point below the soil. No part
      // crosses the shoulder or jumps to a new shape as the view changes.
      float grow=1.-smoothstep(.644*span,span,length(playerPos.xz-q.xz));
      if(grow<.0001){
        gl_Position=vec4(3.,3.,3.,1.);
        return;
      }
      p*=grow;
      coord=vec2(instanceMatrix[2].w,grow);
    }else if(span< -1.){
      // Reflections use the lighter guide surface and have a shorter
      // catchment. Its trailing edge used to jump in the road puddles.
      // Keep every sample tied to the car rather than the survey anchor.
      float edge=passId>.5?53.*woodScale:-span;
      // Lower a distant rock into the slope over the last part of its
      // visible range. The anchored base never slides along the bank.
      float bury=smoothstep(.731*edge,edge,length(playerPos.xz-q.xz));
      if(bury>.999){
        gl_Position=vec4(3.,3.,3.,1.);
        return;
      }
      p.y-=bury*.98;
      p*=1.-bury;
    }
    if(instanceMatrix[1].w>.5&&passId<.5){
      gl_Position=vec4(3.,3.,3.,1.);
      return;
    }
  #endif
  bool proxy=info.x>4.5;
  #ifndef ROCK
  if(proxy||info.x<2.5){
    bool distant=instanceMatrix[2].w>.5;
    float radial=length(woodAnchor-q.xz);
    // Keep a single set of branches in the shadow and reflection views.
    // The driver sees two short, complementary dissolves: detailed twigs
    // to the same tree's structural mesh, then that mesh to the far crown.
    #ifdef DEPTH
      float handoff=step(32.*woodScale,radial);
      keep=proxy?max(float(distant),handoff):1.-handoff;
    #else
      float phase=instanceMatrix[0].w;
      float dist=length(playerPos.xz-q.xz);
      if(passId>.5){
        // A tree already present in the world must not suddenly acquire
        // a different silhouette in a puddle, side glass or rear mirror.
        float handoff=smoothstep(12.*woodScale,19.*woodScale,dist+.229*phase);
        float extent=passId>1.5?126.:woodRange.w;
        float fade=1.-smoothstep(.793*extent,extent,dist);
        keep=proxy?-max(float(distant),handoff)*fade:1.-handoff;
      }else{
        float farMix=smoothstep(woodRange.y,woodRange.z,dist+phase);
        if(proxy){
          float skyFade=1.-smoothstep(.824*woodRange.w,woodRange.w,dist);
          keep=-max(float(distant),farMix)*skyFade;
        }else{
          float kind=instanceMatrix[1].w;
          float closeMix=smoothstep(.706*woodRange.x,woodRange.x,dist+.39*phase);
          keep=kind>1.5?1.-closeMix:kind>.5&&closeMix<1.?-closeMix:1.-farMix;
        }
      }
      if(proxy){
        // A forest around a switchback can be much closer in a straight
        // line than its station suggests. Let its leading edge emerge
        // continuously, even when the next packet is already nearby.
        float delta=instanceMatrix[3].w-odometer;
        float edge=delta<0.?woodRear:woodRange.w;
        if(passId>1.5)edge=min(edge,126.);
        float fade=1.-smoothstep(.866*edge,edge,abs(delta));
        keep=max(keep,-fade);
      }
    #endif
    if(abs(keep)<.00001){
      gl_Position=vec4(3.,3.,3.,1.);
      return;
    }
  }else if(info.x>3.5&&instanceMatrix[0].w>1.){
    float range=instanceMatrix[0].w;
    keep=1.-smoothstep(.72*range,range,length(playerPos.xz-q.xz));
    if(keep<.00001){
      gl_Position=vec4(3.,3.,3.,1.);
      return;
    }
  }
  if(proxy){
    float tile=instanceMatrix[1].w;
    vec2 grid=vec2(mod(tile,4.),4.-floor(tile*.25));
    // Measured living extents for all four directions of each species.
    // Clip transparent sky around the leaders before rasterisation.
    float broad=uv.y<.01?.268:uv.y<.17?.305:uv.y<.49?1.:uv.y<.78?.973:.741;
    float fir=uv.y<.01?.344:uv.y<.17?1.:uv.y<.49?.953:uv.y<.78?.771:.335;
    float column=uv.y<.01?.315:uv.y<.17?.724:uv.y<.49?.667:uv.y<.78?.591:.452;
    float breadth=tile>=16.?column:tile>=12.?fir:broad;
    // At very small scales the mip hierarchy retains a wider fringe.
    breadth=mix(breadth,1.,smoothstep(185.,517.,length(cameraPosition.xz-q.xz)));
    p.x*=breadth;
    vec2 sampleUV=vec2(.5+p.x,uv.y);
    coord=(grid+sampleUV*.987+.0065)*vec2(.25,.2);
    vec2 toward=normalize(cameraPosition.xz-q.xz);
    vec2 right=vec2(toward.y,-toward.x);
    vec2 delta=right*(p.x*m[0].x);
    local=vec3(delta.x,p.y*m[1].y-.84*m[2].z,delta.y);
    N=vec3(toward.x,.1,toward.y);
    vMode.y=sampleUV.y;vMode.z=sampleUV.x;
  }else{
    if(info.w>0.&&abs(info.x-3.)>.21){
      float a=sin(dot(q.xz,vec2(.651,.159))+clock*1.35)+.5*sin(q.z*.13-clock*2.83);
      float b=sin(dot(position,vec3(.385,1.28,.627))+clock*1.31);
      p.x+=(a*.021+b*.011)*info.w;
      p.z+=(a*.011-b*.008)*info.w;
    }
  #endif
    local=m*p;
    vec3 scale=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
    N=normalize(m*(normal/scale));
  #ifndef ROCK
  }
  #endif
  P=q+local;
  #ifdef ROCK
    // Keep host surfaces and their pinned ivy on the same transform.
    gl_Position=projectionMatrix*(viewMatrix*vec4(P,1.));
  #else
    // Preserve the smaller branch motion even 24 km from the origin.
    vec3 eyeRelative=mat3(viewMatrix)*((q-cameraPosition)+local);
    gl_Position=projectionMatrix*vec4(eyeRelative,1.);
  #endif
}`
const varying=/*glsl*/`
varying vec3 P,N,Vcolor;
varying vec2 coord;
varying vec4 vMode;
varying float keep;
uniform sampler2D botany,treeline;
`
const natureFrag=soilGLSL+/*glsl*/`
uniform sampler2D bark;
uniform vec2 canopySample;
uniform float damp;
void main(){
  vec3 col;
  if(abs(keep)<.99999){
    // Overlap for just the centre of the transition. Both species passes
    // use exactly complementary masks so no second layer of dots shows.
    float coverage=abs(keep);
    float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+canopySample.x);
    if((keep<0.?noise:1.-noise)>=coverage)discard;
  }
  if(vMode.x>4.5){
    // Branch and leaf masks are cut from the same material as the near
    // sprays. Protect the small gaps between them down to the coarser mips.
    vec4 leaf=texture2D(treeline,coord,-.673);
    if(leaf.a<.395+canopySample.y*.64)discard;
    float tf=smoothstep(.15,.927,vMode.y);
    if(passId>.5){
      col=leaf.rgb*(bounce*(.614+.315*tf)+keyLight*(.12+.33*tf));
      gl_FragColor=vec4(aerial(col*Vcolor,P),1.);
      return;
    }
    vec3 V=normalize(cameraPosition-P);
    float over=sunShaft(-V);
    // The light and the eye see the same canopy along different axes.
    // Sampling its flat, sun-facing depth card on the eye-facing card
    // used to put a perfectly straight shadow line through its trunk.
    // Reconstruct a sunward volume and use world-fixed sky visibility.
    vec2 sideAxis=vec2(N.z,-N.x);
    vec2 bulb=(vMode.zy-vec2(.5,.621))*vec2(2.12,2.7);
    vec2 lightUV=(P.xz+P.y*vec2(.367,.543))*.029;
    vec2 grove=textureLod(fields,lightUV,2.).gb;
    float tissue=sat((leaf.g-leaf.b)*5.31);
    float radial=sqrt(max(.0,1.-dot(bulb,bulb)));
    vec3 surface=vec3(sideAxis.x*bulb.x,bulb.y,sideAxis.y*bulb.x)+N*radial;
    float face=dot(surface,sun);
    float free=smoothstep(.253,.768,grove.x*.64+.36*grove.y+.189*face);
    float sh=(.232+.579*free)*(.117+.818*tf);
    float through=tissue*(.089+.255*over)*(.557+.537*tf);
    vec3 amb=bounce*(.582+.346*tf+.064*sh);
    vec3 lit=keyLight*(.245+.193*tf+.342*sat(face)+through*vec3(1.13,1.05,.683))*sh;
    col=leaf.rgb*(amb+lit);
    col+=keyLight*(.041*tf*over*over*sh*tissue);
  }else if(vMode.x>1.5){
    // The projected UV ellipse collapses on edge-on sprays. A coarse mip
    // otherwise joins adjacent leaflets into a visibly solid sheet. Thin
    // that edge while keeping the full blade on face-on sprays.
    float edge=0.;
    if(passId<.5){
      vec2 dx=dFdx(coord),dy=dFdy(coord);
      float aspect=2.*abs(dx.x*dy.y-dx.y*dy.x)/max(1.e-10,dot(dx,dx)+dot(dy,dy));
      edge=1.-smoothstep(.038,.342,aspect);
    }
    bool low=vMode.x>3.5;
    float bias=low?-.201:-.619;
    vec4 leaf=texture2D(botany,coord,bias-.491*edge);
    float threshold=low?.412+.214*edge:.401+.286*edge;
    if(leaf.a<threshold+canopySample.y)discard;
    vec3 n=normalize(N);
    vec3 V=normalize(cameraPosition-P);
    float over=sunShaft(-V);
    float sh=surfaceLight(P,n*.321+vec3(0.,.646,0.));
    float incidence=dot(n,sun);
    float ao=vMode.y;
    if(low){
      float diff=.187+.233*abs(incidence)+.389*max(0.,incidence);
      float back=over*(.358+.254*max(0.,-incidence));
      vec3 amb=bounce*(.807+.186*n.y+.1*sh)*(.42+.594*ao);
      vec3 key=keyLight*(diff+back*vec3(1.19,1.08,.67))*sh*ao;
      vec3 base=mix(leaf.rgb,vec3(dot(leaf.rgb,vec3(.267,.621,.112))),.148);
      col=base*(amb+key)*vMode.z;
      col+=vec3(.04,.033,.011)*sh*over*over*ao*(1.-rainCloud);
      col*=.804+.107*vMode.w;
      if(passId<.5)col*=.813+.318*texture2D(fields,P.xz*.08).y;
    }else{
      // The blue underside receives diffuse skylight. Light through the
      // thinner parts of the blade turns yellow-green, leaving the woody
      // petiole and veins in relief. Pigment is authored per leaflet.
      float tissue=sat((leaf.g-leaf.b)*5.31);
      float front=sat(incidence),back=sat(-incidence);
      float lamina=tissue*(.494+.506*ao);
      float through=(.177*back+over*(.299+.397*back))*lamina;
      vec3 amb=bounce*(.906+.198*n.y+.069*sh)*(.413+.608*ao);
      vec3 key=keyLight*(.201+.626*front+.169*back+through*vec3(1.26,1.057,.469))*sh*ao;
      col=leaf.rgb*(amb+key)*vMode.z;
      col+=keyLight*(sh*over*over*lamina*.064);
    }
  }else{
    // Mix furrows with a finer layer of cracked bark. Integral U periods
    // close the cylinder seam. Birch carries horizontal papery scars.
    vec2 wood=coord+vec2(.317,2.251)*vMode.z;
    vec4 tex=texture2D(bark,wood);
    bool birch=vMode.x>.5;
    vec4 fine=tex;
    if(passId<.5){
      vec2 pore=birch?wood.yx*vec2(6.32,2.):wood*vec2(4.,4.18);
      fine=texture2D(bark,pore+(tex.ab-.5)*vec2(.034,.12));
    }
    vec3 n=normalize(N);
    float sh=surfaceLight(P,n);
    vec3 tangent=safeNorm(vec3(n.z,0.,-n.x));
    vec2 grooves=birch?(tex.rg-.5)*.49+(fine.gr-.5)*.687:
                      (tex.rg-.5)*1.287+(fine.rg-.5)*.612;
    n=normalize(n+tangent*grooves.x+cross(n,tangent)*grooves.y);
    float root=sat(1.67*(1.-vMode.y));
    float relief=1.+.791*(tex.b-.48)+.684*(fine.b-.48);
    vec3 c=mix(vec3(.213,.179,.146),vec3(.393,.346,.281),tex.a);
    if(birch){
      float paper=smoothstep(.217,.441,fine.b+.307*(tex.a-.55)-.263*root);
      c=mix(vec3(.169,.146,.136),vec3(.702,.681,.637),paper);
      relief=mix(relief,1.,.41);
    }
    float lichen=smoothstep(.596,.821,.64*fine.a+.36*tex.b+.207*root);
    c=mix(c,vec3(.347,.368,.236),lichen*.641);
    if(passId<.5){
      vec4 foot=groundContact(P);
      // The rough buttress disappears into the mulch. Moisture rises
      // along the furrows and lichen follows the dripping side.
      float base=1.-smoothstep(.043,.702,foot.x+.307*(tex.a-.47)+.233*(fine.b-.47));
      base*=foot.w;
      c=mix(c,vec3(.143,.148,.068)*(.6+.963*fine.b),base*(.427+lichen*.414)*forest);
      root=max(base,root);
      c*=1.-base*(.227+.183*foot.y);
    }
    c*=relief*(1.-root*damp*.16)*vMode.y*vMode.z;
    col=c*(ambientLight(n,P)+keyLight*(sat(dot(n,sun))+.094)*sh);
  }
  col*=Vcolor;
  // Preserve the leaf hue when the sun and the autumn tint coincide.
  float peak=max(col.r,max(col.g,col.b));
  float high=max(0.,peak-.591);
  col*=(min(peak,.591)+high/(1.+high*2.85))/max(peak,.0001);
  gl_FragColor=vec4(aerial(col,P),1.);
}`
const cliffFrag=grainGLSL+soilGLSL+alpineSurface+/*glsl*/`
uniform sampler2D schist,slate;
uniform float damp;
void main(){
  // Coverage and projections use one continuous outward normal. Per-face
  // derivatives would redraw every edge of the source triangulation in snow.
  vec3 n=safeNorm(N);
  float alpine=highPass(P);
  if(passId>.5){
    vec4 stone=texture2D(slate,vec2(.119*(.45*P.x+.893*P.z),.254*dot(P,vec3(.358,1.,.197))));
    float mask=smoothstep(.293,.682,n.y*.456+.131*forest+.137*(1.-vMode.y)+.457*(stone.a-.5))*(1.-.79*alpine);
    vec3 rock=mix(vec3(.402,.377,.343),vec3(.236,.252,.132),mask);
    rock*=(.957+(stone.b-.553)*1.13)*sat(.131+.95*vMode.y)*vMode.z;
    if(alpine>.04)rock=mix(rock,firn(stone.b,.52),snowDepth(P,n,alpine,stone.b,.054));
    rock*=ambientLight(n,P)+keyLight*(sat(dot(n,sun))+.071)*surfaceLight(P,n);
    gl_FragColor=vec4(aerial(rock*Vcolor,P),1.);
    return;
  }
  vec3 view=safeNorm(cameraPosition-P);
  float shade=dot(n,sun);
  vec4 foot=groundContact(P);

  // Local dip and strike, in metres. A common folded bed cuts through
  // adjacent outcrops and continues across the smaller pieces of scree.
  const vec3 across=vec3(.893,0.,-.45);
  const vec3 along=vec3(.45,0.,.893);
  const vec3 plane=vec3(.358,1.,.197);
  vec2 h=vec2(dot(across,P),dot(along,P));
  float dip=dot(plane,P);
  vec4 bed=texture2D(fields,vec2(h.y*.053+h.x*.023,P.y*.047+h.x*.031));
  float slip=smoothstep(.472,.548,bed.a+.172*(bed.r-.5));
  float level=dip+.638*(bed.g-.5)+.284*slip;
  vec3 axis=vec3(dot(across,n),n.y,dot(along,n));
  vec3 tr=axis*axis*(.35+.65*abs(axis));
  tr/=max(.001,tr.x+tr.y+tr.z);
  vec3 p=vec3(.134*h.x,.254*dip,.119*h.y)+.018*(bed.bgr-.5);
  vec4 a=texture2D(slate,p.zy);
  vec4 b=texture2D(slate,p.xz+vec2(.341,.238));
  vec4 c=texture2D(slate,p.xy+vec2(.193,.693));
  vec4 t=a*tr.x+b*tr.y+c*tr.z;

  // Silty laminae weather much faster than the blue-grey quartzite.
  // Elongate their grain along strike. Runoff instead follows gravity.
  vec4 fine=texture2D(schist,vec2(.459*h.x+.74*h.y,dip*1.873)+.081*(bed.ba-.5));
  vec4 seam=texture2D(fields,vec2(.173*h.y+.067*h.x,.031*P.y)+vec2(.038,.106)*(bed.rg-.5));
  float channel=smoothstep(.489,.719,.69*seam.r+.231*seam.a+.079*fine.a);
  float joint=1.-smoothstep(.153,.416,t.b+.084*(fine.a-.5));
  float basin=foot.x+.177*(t.a-.53)+.251*(fine.b-.57)+.194*(seam.b-.53);
  float growth=(1.-smoothstep(.047,.42+.161*forest,basin))*foot.w;
  float dampFoot=(1.-smoothstep(.02,.211,basin))*foot.w;

  // A filtered comparison on a long steep face can hit the same face
  // one texel uphill. Bound the filter footprint in metres along n for
  // the 110 x 66 m orthographic shadow map. Retain tight soil contacts.
  vec2 slopeXY=(mat3(shadeVP)*n).xy*vec2(55.,33.);
  vec2 texel=slopeXY*(vec2(110.,105.6)*shadePixel);
  float span=max(abs(dot(texel,vec2(.749,.36))),abs(dot(texel,vec2(-.36,.749))));
  span+=.939*(abs(texel.x)+abs(texel.y));
  float bias=clamp(span-.033-.034*shade,0.,.062)*(1.-.681*dampFoot-.16*growth);
  float sh=surfaceLight(P+n*bias,n);

  // Calcite tends to fill one side of the joint, leaving a dark recessed
  // lip opposite it. Use the projected footprint of the bed to filter both
  // edges before the hairline fractures shrink below a pixel.
  float width=min(.26,.65*fwidth(level)+.003);
  vec2 band=fract(level*vec2(1.317,4.217)+vec2(.17,.61)+
                  vec2(.234*bed.r+.051*t.a,.357*seam.g+.093*fine.a))-.5;
  float bedDetail=1.-smoothstep(.034,.144,width);
  float bands=bedDetail*smoothstep(.323,.618,bed.r+.12*(fine.a-.5));
  float split=bands*(1.-smoothstep(.006,.057+width,abs(band.x+.035)));
  float quartz=bands*(1.-smoothstep(.0,.032+width,abs(band.x-.021)));
  float lamina=(1.-smoothstep(.009,.051,width))*(1.-smoothstep(.0,.112+width,abs(band.y)));
  lamina*=smoothstep(.387,.619,.526*bed.b+.474*seam.b);
  // Cross joints split selected beds into angular plates. The edge
  // above a flaked plate catches the sun, its recessed seam stays wet.
  const vec3 cleave=vec3(.606,-.278,.719);
  float fault=dot(P,cleave)*.777+.436*bed.r-.327*bed.g+.103*slip+.071*t.a;
  float footprint=.003+min(.138,.583*fwidth(fault));
  float edge=fract(fault)-.5;
  float recess=smoothstep(.392,.628,.556*seam.r+.253*bed.a+.191*t.a)*(1.-smoothstep(.032,.122,footprint));
  float notch=recess*(1.-smoothstep(.001,.024+footprint,abs(edge+.014)));
  float flank=recess*(1.-smoothstep(.027,.164+footprint,abs(edge-.073)));
  float shelf=bedDetail*(1.-smoothstep(.084,.267,abs(band.x-.14)))*smoothstep(.348,.633,bed.b+.264*(seam.g-.5));
  float slab=smoothstep(.379,.583,.412*bed.a+.335*seam.g+.253*t.a+.134*shelf-.101*flank);
  float jointWet=sat(.66*joint+.76*split+.61*notch+.42*(1.-vMode.y));
  float wet=sat(damp*(.274+.436*channel+.236*jointWet+.219*dampFoot)+.51*coord.x);

  // Bluish fresh cleavages, rusty inclusions and pale carbonate shelves.
  // Break up the fine dark cracks, exposing some broad quiet slabs.
  float carbonate=sat(.47+1.714*(bed.b-.5)+.548*(t.a-.5)+.383*(fine.a-.5));
  float stain=smoothstep(.531,.769,.72*bed.g+.28*seam.b+.146*channel);
  float bleach=sat(.534*n.y+.716*shade)*sh*(1.-wet)*(.439+.561*bed.r);
  float rough=smoothstep(.232,.729,.593*bed.a+.407*seam.g);
  vec3 granite=mix(vec3(.242,.266,.291),vec3(.575,.544,.495),carbonate);
  granite=mix(granite,vec3(.179,.211,.242),slab*.412);
  granite=mix(granite,vec3(.473,.338,.24),stain*.477);
  granite=mix(granite,vec3(.319,.343,.332),coord.x*.652);
  granite*=max(.186,1.023+(.484+.452*rough)*(t.b-.558)+.649*(fine.b-.529)+.195*(seam.g-.5));
  granite*=max(.147,1.-.109*channel-.137*joint-.165*wet-.443*split-.217*lamina-.394*notch);
  granite+=vec3(.216,.219,.205)*(quartz*(.546+.876*fine.b)+.573*bleach+.274*flank);

  // Dark olive moss spreads out from sheltered seams, ledges and banks.
  // Sparse lichens survive higher up the dry, exposed face.
  float heel=1.-smoothstep(.196,.653,vMode.w);
  float ledge=.389*n.y+.311*(t.a-.5)+.306*(bed.r-.5)+.352*(fine.a-.5);
  ledge+=.123*forest+.143*channel+.111*heel+.168*jointWet+.219*growth-.129*bleach;
  // Cool wall fissures trap a few moist cushions of moss, broken
  // into individual patches by the grit on their margins.
  float pockets=notch*smoothstep(.351,.599,bed.b+.291*(fine.a-.5));
  float shelter=.57*(1.-smoothstep(.271,.791,vMode.y))+.381*jointWet+.307*pockets+.153*channel;
  float colonies=smoothstep(.341,.596,shelter+.46*(fine.a-.5)+.37*(t.a-.5)+.123*(1.-sh));
  float mask=max(smoothstep(.329,.596,ledge),.894*colonies)*(1.-.799*alpine);
  float lichen=smoothstep(.559,.704,.41*seam.g+.427*fine.a+.163*bed.b+.082*joint);
  vec3 moss=mix(vec3(.112,.129,.054),vec3(.289,.346,.109),sat(.67*fine.a+.33*bed.r));
  moss=mix(moss,vec3(.153,.177,.084),colonies*.594);
  moss*=1.+.794*(fine.b-.529)+.416*(seam.b-.5)-.147*wet;
  vec3 col=mix(granite,moss,.918*mask+.266*lichen*(1.-mask));
  float living=forest*.535+.285*mask+.172*damp+.096*(1.-alpine);
  vec3 shale=mossAndGravel(vec3(.172,.156,.121),vec3(.328,.302,.273),P,fine.b,bed.b,
                           .571+.43*(t.a-.5),living);
  col=mix(col,shale,growth*(.52+.457*foot.z)*(1.-.7*alpine));
  vec3 splinters;
  float dist=length(P-cameraPosition);
  vec4 mica=bedGrains(P,n,view,(bed.ba-.5)*.19,dist,1.,splinters);
  // Exposed clefts take a polished edge, while mineral fragments
  // collected in the shadows of the face retain softer, damp highlights.
  float flakes=(1.-smoothstep(8.,22.,dist))*(.236+.503*growth+.129*mask);
  float fissure=1.-smoothstep(.096,.311,mica.b+.155*seam.r);
  float exposed=mica.b-.51-.112*fissure+.19*(mica.a-.57);
  col*=1.+flakes*(exposed*1.347);
  float strand=mask*smoothstep(.57,.846,seam.a+.416*exposed);
  col=mix(col,col*vec3(1.35,1.47,.847),strand*.693);
  float snow=snowField(P,n,alpine,t.b,.054,.691*fine.a+.309*seam.g);
  col=mix(col*(1.-.263*snow),firn(fine.b,sh),snow);

  // Project the layered normal map onto the local tangent plane. This
  // retains the broad silhouette without cutting hard facets into the light.
  vec3 slopes=across*((b.r-.5)*tr.y+(c.r-.5)*tr.z)+
              along*((a.r-.5)*tr.x+(b.g-.5)*tr.y)+plane*((a.g-.5)*tr.x+(c.g-.5)*tr.z);
  slopes*=(.496+.36*rough)*(1.-.224*slab);
  slopes+=cleave*(.193*flank-.299*notch)+plane*(.127*shelf-.091*slab);
  slopes+=vec3(.744,0.,.451)*((fine.r-.5)*.409)+
          plane*((fine.g-.5)*.638+.237*quartz-.291*split-.139*lamina);
  slopes+=splinters*flakes*1.172;
  slopes-=n*dot(n,slopes);
  n=safeNorm(n+slopes*(1.042-.841*snow));
  float diff=sat(dot(n,sun))*smoothstep(-.216,.056,shade);
  float spec=pow(sat(dot(n,safeNorm(sun+view))),32.);
  float occlusion=mix(sat(.131+.95*vMode.y),.951,snow*.391);
  occlusion*=1.-dampFoot*(.171+.163*foot.y)-.086*growth;
  col*=1.-coord.x*(.129+.164*(1.-smoothstep(.108,.873,vMode.w)));
  col*=(ambientLight(n,P)+keyLight*(diff+.073)*sh)*occlusion;
  float sheen=pow(1.-sat(dot(view,n)),3.)*.081+.032;
  float lobe=sq(sq(sq(spec)));
  col+=keyLight*(.51+.693*rainCloud)*sh*lobe*wet*(1.-.747*mask);
  col+=keyLight*(spec*sh*wet*(.127+.164*channel+.394*coord.x)*(1.-.691*mask)*(1.-.844*snow));
  col+=bounce*sheen*wet*(.579+.74*sh)*(.68+.911*coord.x)*(.75+.4*n.y);
  gl_FragColor=vec4(aerial(col*Vcolor*vMode.z,P),1.);
}`
const depthFrag=/*glsl*/`
  void main(){
    if(vMode.x>4.5){
      if(texture2D(treeline,coord,-.26).a<.32)discard;
    }else if(vMode.x>1.5&&abs(vMode.x-3.)>.21&&texture2D(botany,coord).a<.42)discard;
    gl_FragColor=vec4(1.);
  }
`
export function plantMaterials(u){
  const conf={vertexShader:vertex,side:T.DoubleSide,uniforms:{...u,woodScale:{value:1},woodRear:{value:125},woodAnchor:{value:new T.Vector2()},woodRange:{value:new T.Vector4(17,34,53,520)}}}
  return {
    depth:new T.ShaderMaterial({...conf,colorWrite:false,defines:{DEPTH:1},fragmentShader:varying+depthFrag}),
    mat:new T.ShaderMaterial({...conf,fragmentShader:common+varying+natureFrag}),
    escarpmentDepth:new T.ShaderMaterial({...conf,colorWrite:false,vertexShader:cragVertex,fragmentShader:'void main(){gl_FragColor=vec4(0.);}' }),
    crag:new T.ShaderMaterial({...conf,vertexShader:cragVertex,fragmentShader:common+varying+cliffFrag}),
    rock:new T.ShaderMaterial({...conf,defines:{ROCK:1},fragmentShader:common+varying+cliffFrag})
  }
}
