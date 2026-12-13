import * as THREE from 'three';
import { shower,noise3 } from './batches.js';

// Curtain elements are ballistic trajectories in a fan around the entry point.
// A connected tongue turns into separate streamers as its thickness falls.
const ejection=`
  varying vec3 local;
  varying float hotness;
  varying float time;
  varying float lip;
  varying float strength;
  varying vec3 rel;
  const float g=1.8;
  const float fullTurn=6.283185307;
  vec3 fan(int id,float w,float h,out float launch,out float a){
    int bank=id/31;
    initStream(id+79201);
    a=(float(id%31)+rand1()*.88)*(fullTurn/31.);
    float width=(.065+.2*rand1())*(bank==0?1.4:.68);
    float spread=rand1();
    float reach=rand1();
    float sine=sin(a);
    float boost=.84+.24*cos(3.*a)-.26*sine;
    launch=rand1()*.09+float(bank)*.05;
    float dt=max(0.,AGE-launch);
    float angle=a+w*width*(1.-.68*h) + h*.23*(spread-.5);
    float az=.8*spread+.45;
    // Slower, lacy material at the base. Narrow fingers outrun it.
    float v=(.49+.91*reach+float(bank)*.29);
    float rag=sin(17.*angle+rand1()*6.)*.1+cos(47.*angle)*.069+sin(100.*angle)*.042;
    float vY=(h*(1.13+rag)*v+.13*h*h)*boost;
    float vX=(az+rag*.43)*(.58+h*.65);
    float reachX=(.12+spread*.18)+dt*vX;
    vec3 dst=vec3(cos(angle)*reachX,dt*vY,sin(angle)*reachX);
    // The incoming craft contributes a long, trailing lip on the downrange side.
    dst.x+=dt*.13*h;
    dst.z-=dt*(.22+.98*h);
    dst.y-=.007+.5*g*dt*dt/R;
    return dst;
  }
`;
const lavaColour=noise3+`
  varying vec3 local;
  varying float hotness;
  varying float time;
  varying float lip;
  varying float strength;
  varying vec3 rel;
  vec3 radiance(float heat,float crust,float rim) {
    vec3 c=mix(vec3(.016,.009,.009),vec3(.21,.013,.003),heat);
    c+=vec3(1.6,.105,.003)*pow(heat,2.) + vec3(4.2,1.82,.136)*pow(heat,5.);
    c+=vec3(4.,3.6,1.34)*pow(heat,11.);
    return c*mix(.014,1.,crust)*strength + rim*vec3(.083,.037,.038);
  }
`;

function curtain(){
  return shower({name:'Melt • tearing curtains',base:new THREE.PlaneGeometry(2,1,32,32),side:THREE.DoubleSide,count:62,capacity:3,
    vertex:ejection+`
      void main(){
        int id=gl_InstanceID%NPER;
        float w=position.x, h=uv.y;
        float launch,angle;
        vec3 delta=fan(id,w,h,launch,angle);
        float t=max(0.,AGE-launch);
        time=t;
        float rise=smoothstep(0.,.16,t);
        float edge=1.-w*w;
        delta.y*=.4+.65*edge;
        delta.xz*=.59+.41*rise;
        delta.y-=smoothstep(.83,1.,U)*2.7;
        lip=h+.24*w*w;
        hotness=rand1();
        strength=ENERGY;
        local=vec3(w*1.67,h*4.+2.4*t,angle*2.);
        vec3 world=place.xyz+R*delta;
        rel=cameraPosition-world;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragment:lavaColour+`
      vec4 surface(){
        vec3 p=local*.87;
        float vein=detail(p*vec3(2.4,1.,1.)+detail(p)*.95);
        float jets=detail(p*vec3(10.,1.3,2.)-1.35*vein);
        float hole=vein*.67+jets*.33;
        float erosion=.045+.46*lip+.16*time;
        float thickness=hole-erosion;
        if(thickness<0.||time<=0.)discard;
        vec3 normal=normalize(cross(dFdx(rel),dFdy(rel)));
        float rim=abs(dot(normal,normalize(rel)));
        float edge=1.-smoothstep(.0,.022,thickness);
        float cracks=detail(p*9.+jets)*.62+vein*.38;
        float plate=smoothstep(.39,.57,cracks-.084*time+.225*(hotness-.43)+.035);
        plate=mix(plate,1.,edge*.73);
        float heat=clamp(.86+.42*hotness-.32*time-.11*lip-.24*vein+.31*edge+.085*jets,.08,1.);
        vec3 colour=radiance(heat,plate,1.-rim);
        return vec4(colour,1.);
      }`});
}

function beads(quality){
  return shower({name:'Melt • basalt and spatter',base:new THREE.IcosahedronGeometry(1,1),count:quality==='preview'?3400:8460,capacity:3,
    vertex:ejection+`
      varying vec3 N;
      void main(){
        int id=gl_InstanceID%NPER;
        initStream(831+id);
        float q1=rand1(),q2=rand1(),q3=rand1();
        float launch,angle;
        float h=.33+q1*1.15;
        vec3 front=fan(id%62,q2*2.-1.,h,launch,angle);
        initStream(id+511439);
        float dt=max(0.,AGE-launch-.11*rand1());
        front+=unitDir()*(.022+dt*(.045+.43*pow(q3,3.)));
        float stretch=.1+rand1()*.73;
        float size=R*(.00085+.0085*pow(rand1(),5.))*(id%19==0?3.35:1.);
        mat3 transform=rotation(unitDir(),dt*(.4+13.4*rand1()));
        vec3 axis=vec3(stretch,1.,1.+rand1()*1.62);
        float isBorn=smoothstep(0.,.059,dt)*(1.-smoothstep(.85,1.,U));
        vec3 P=transform*(axis*position)*size*isBorn;
        N=transform*(normal/axis);
        vec3 world=place.xyz+R*front;
        rel=cameraPosition-world-P;
        vec4 view=modelViewMatrix*vec4(world,1.);
        view.xyz+=mat3(modelViewMatrix)*P;
        strength=ENERGY;
        hotness=rand1();
        time=dt;
        lip=id%19==0?.18:rand1();
        local=position;
        gl_Position=projectionMatrix*view;
        #include <logdepthbuf_vertex>
      }`,
    fragment:lavaColour+`
      varying vec3 N;
      vec4 surface(){
        float p=abs(dot(normalize(rel),normalize(N)));
        float veins=detail(local*2.+hotness*8.);
        float temp=clamp(.51+.56*hotness-.34*time+.31*(1.-p)+veins*.31,.03,1.);
        float crust=smoothstep(.36,.53,lip+.36*veins-.17*time);
        return vec4(radiance(temp,crust,1.-p),1.);
      }`});
}
// The cooled skin of the pool rafts outward before the spray. Shadowed
// plates below the crown leave a darker patch even against an open fissure.
function raft(){
  return shower({name:'Melt • displaced lake skin',base:new THREE.PlaneGeometry(2,2,80,80),side:THREE.DoubleSide,count:1,capacity:3,
    vertex:noise3+`
      varying vec3 p;
      varying float depth;
      void main(){
        float progress=smoothstep(0.,.34,AGE);
        vec2 uvw=position.xy;
        float radius=length(uvw);
        float expansion=R*(.27+1.17*sqrt(AGE))*progress;
        p=vec3(uvw*7.8,AGE*.35);
        float f=detail(p);
        float rim=exp(-44.*pow2(radius-.59-f*.21));
        depth=.12+.042*rim*R*(.33+f);
        vec3 w=place.xyz+vec3(uvw.x*expansion,depth,uvw.y*expansion*1.17-AGE*R*.19);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragment:noise3+`
      varying vec3 p;
      varying float depth;
      vec4 surface(){
        float r=length(p.xy)/7.8;
        float f=detail(p);
        float m=detail(p*4.6+f*2.);
        if(r>.45+.66*f+.18*m)discard;
        float crevice=1.-smoothstep(.008,.046,abs(f-.4+m*.12));
        float rim=smoothstep(.53,.84,r);
        float heat=pow(clamp(.58*m+.48*f+.21*rim,0.,1.),4.);
        vec3 rock=vec3(.014,.008,.012)+vec3(.032,.021,.022)*m;
        vec3 c=rock+vec3(.98,.117,.005)*(heat+crevice*.54)*depth;
        return vec4(c,1.);
      }`});
}

export function createLava(ctx){
  const sheet=curtain(), spray=beads(ctx.quality), skin=raft(), object=new THREE.Group();
  object.add(sheet.object,spray.object,skin.object);
  return {object,update(events){ sheet.update(events);spray.update(events);skin.update(events); }};
}
