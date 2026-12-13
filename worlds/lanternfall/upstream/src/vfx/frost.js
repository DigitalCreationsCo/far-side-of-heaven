import * as THREE from 'three';
import {makeShutter,velocityGLSL} from './shutter.js';
import { shower,noise3 } from './batches.js';

// Directionally coherent veins of ejecta around a ballistic shell. At a vent the
// origin moves with the parent and new crystals condense throughout the release.
const eject=`
  const vec3 sun=vec3(.6804,.4601,-.5704);
  vec3 particleVelocity;
  vec4 flight(int id, out float fade) {
    bool ice=KIND<.5;
    bool vent=KIND>.5 && KIND<1.5;
    int lane=id%23;
    initStream(lane+9001);
    vec3 scatter=unitDir();
    float speed=.5+rand1()*.93;
    initStream(id);
    float grain=rand1();
    float birth=(vent ? .75*SPAN : .036)*rand1();
    float life=max(0.,AGE-birth);
    float rim=(ice?.51:vent?.47:.13)+grain*.43;
    vec3 dir=normalize(scatter+unitDir()*(.08+rand1()*.46));
    if(vent)dir=normalize(normalAge.xyz+dir*(.11+rand1()*.32));
    if(KIND==2.)dir=normalize(dir+normalAge.xyz*.94);
    float offset=ice?(.04+.43*rand1()):0.;
    vec3 xyz=worldOrigin()+dir*R*(offset+life*speed*rim*(ice?5.4:vent?1.4:3.7));
    particleVelocity=motion.xyz+dir*R*speed*rim*(ice?5.4:vent?1.4:3.7);
    fade=(1.-smoothstep(.76,1.,U))*smoothstep(0.,ice?.032:.084,life)*ENERGY;
    return vec4(xyz,grain);
  }
`;
function chips(n) {
  return shower({name:'Rime • fracture planes',base:new THREE.DodecahedronGeometry(1),count:n,capacity:3,
    vertex:eject+`
      varying vec3 P,N,V;
      varying float hue;
      void main(){
        float fade;
        int id=gl_InstanceID%NPER;
        vec4 centre=flight(id,fade);
        float big=pow(rand1(),4.);
        float r=(.005+.117*big)*R*sqrt(fade)*(1.-.76*centre.w);
        // The ricochet peels a second, smaller spray up through the far
        // side of the ice, apart from the radial granulated ejecta.
        if(id%9==2) {
          vec3 splinter=unitDir();
          centre.xyz=worldOrigin()+R*(.13+AGE*3.8)*vec3(.62+.37*splinter.x,.27+.53*splinter.y,.38*splinter.z);
          r*=1.54;
        }
        mat3 turn=rotation(unitDir(),rand1()*6.28+AGE*(rand1()-.5)*11.);
        vec3 a=vec3(1.28,.29+rand1()*.51,.11+rand1()*.53);
        vec3 shape=position;
        // A stable radial cut per shared vertex, so neighbouring faces agree.
        float split=fract(sin(dot(position,vec3(72.4,11.2,6.536))+rand1()*4.)*531.51);
        shape*=.62+split*.61;
        shape.xy+=shape.zx*vec2(.33,.14);
        vec3 offset=turn*(shape*a*r);
        P=shape*1.6;
        N=turn*(normal/a);
        hue=rand1();
        V=cameraPosition-centre.xyz-offset;
        vec4 view=modelViewMatrix*vec4(centre.xyz,1.);
        view.xyz+=mat3(modelViewMatrix)*offset;
        gl_Position=projectionMatrix*view;
        #include <logdepthbuf_vertex>
      }`,
    fragment:noise3+`
      varying vec3 P,N,V;
      varying float hue;
      const vec3 sun=vec3(.6804,.4601,-.5704);
      vec4 surface(){
        vec3 v=normalize(V);
        vec3 n=normalize(cross(dFdy(V),dFdx(V)));
        n*=sign(dot(n,v));
        float f=pow(1.-clamp(dot(n,v),0.,1.),3.);
        vec3 p=P+22.*hue;
        float bubbles=detail(p*7.+noise3(p*3.)*.85);
        float facet=abs(fract(dot(p,vec3(.96,-1.2,1.07))+.16*detail(p*3.))-.5);
        float fracture=(1.-smoothstep(.001,.015,facet))*(1.-smoothstep(.02,.16,length(fwidth(p))));
        float frost=smoothstep(.43,.76,bubbles)*.46+fracture*.45;
        vec3 refl=reflect(-v,n);
        float lit=max(0.,dot(sun,n));
        float trans=pow(max(0.,dot(-n,sun)),2.)*(.3+hue);
        float spec=pow(max(0.,dot(sun,refl)),110.)*8.;
        vec3 shade=mix(vec3(.014,.063,.146),vec3(.066,.34,.43),hue);
        vec3 c=shade*(.5+lit+trans)+vec3(.75,.86,1.)*(frost*(lit+.45)+f*.51+lit*.3)+vec3(1,.87,.7)*spec;
        return vec4(c,1.);
      }`
  });
}
function litter(count,capacity) {
  return shower({name:'Rime • specular dust',base:new THREE.PlaneGeometry(2,2),count,capacity,additive:true,
    vertex:eject+velocityGLSL+`
      varying vec2 q;
      varying vec3 rad;
      void main(){
        int id=gl_InstanceID%NPER+1511;
        float fade;
        vec4 centre=flight(id,fade);
        vec3 v=normalize(cameraPosition-centre.xyz);
        float orientation=dot(v,unitDir());
        float phase=rand1()*6.28318+(5.+rand1()*8.)*AGE+orientation*4.;
        float pick=rand1();
        float glint=pow(.5+.5*cos(phase),14.)*pow(pick,3.);
        float cut=rand1();
        vec4 view=modelViewMatrix*vec4(centre.xyz,1.);
        float r=R*(.00084+.008*cut*cut)*(1.+glint*3.7)*(KIND<.5?1.:.67);
        float minSize=max(1.e-6,-view.z*.0027/projectionMatrix[1][1]);
        float energy=fade*(.15+pick*.38+glint*28.)*min(1.,pow(r/minSize,.95));
        rad=mix(vec3(.17,.66,1.28),vec3(1.,.93,.76),rand1()*.65)*(energy*(.42+.55*abs(dot(sun,v))));
        q=position.xy;
        float len=min(max(minSize,r),minSize*16.);
        float ang=rand1()*6.28+AGE*1.5;
        if(tapStep>0.){
          vec2 delta=displacement(centre.xyz,particleVelocity,view.xyz);
          float gain;
          view.xy+=integrateSpot(q,len,delta,gain);
          rad*=gain;
        } else {
          view.xy+=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*q*len*vec2(1.,.47+glint*.52);
        }
        gl_Position=projectionMatrix*view;
        #include <logdepthbuf_vertex>
      }`,
    fragment:`
      varying vec2 q;
      varying vec3 rad;
      vec4 surface(){
        vec2 p=abs(q);
        float r=dot(q,q);
        float core=exp(-10.*r)+.06*exp(-4.*r);
        float sparkle=.47*exp(-30.*min(p.x,p.y)-5.*r);
        return vec4(rad*(core+sparkle),1.);
      }`
  });
}
function haze(count,capacity) {
  return shower({name:'Rime • condensed exhaust',base:new THREE.PlaneGeometry(2,2),count,capacity,additive:true,order:8,
    vertex:eject+`
      varying vec2 q;
      varying vec3 rad;
      varying vec3 seed;
      void main(){
        float fade;
        int id=gl_InstanceID%NPER+19217;
        vec4 c=flight(id,fade);
        float vent=KIND==1.?1.:0.;
        float s=(.075+rand1()*.23)*R;
        float r=s*(.45+min(AGE,1.)*1.9)*mix(1.,.34,vent);
        vec4 view=modelViewMatrix*vec4(c.xyz,1.);
        q=position.xy;
        seed=vec3(rand1()*30.,rand1()*18.,AGE*.22);
        float f=1./(1.+AGE*(KIND<.5?4.:1.1));
        rad=vec3(.34,.6,.84)*((KIND<.5?.095:KIND==1.?.109:.086)*fade*f*smoothstep(0.,r*1.5,-view.z));
        vec2 axis=(mat3(modelViewMatrix)*normalAge.xyz).xy;
        float projected=length(axis);
        if(projected>.001){
          axis/=projected;
          view.xy+=(axis*q.x*(1.+vent*projected*2.18)+vec2(-axis.y,axis.x)*q.y)*r;
        } else view.xy+=q*r;
        gl_Position=projectionMatrix*view;
        #include <logdepthbuf_vertex>
      }`,
    fragment:noise3+`
      varying vec2 q;
      varying vec3 rad;
      varying vec3 seed;
      vec4 surface(){
        float r=dot(q,q);
        if(r>=1.)discard;
        float density=detail(seed+vec3(q*vec2(2.,4.6),0.));
        return vec4(rad*(1.-r)*(1.-r)*(.08+1.62*density*density),1.);
      }`
  });
}
export function createFrost(ctx){
  const object=new THREE.Group();
  const high=ctx.quality==='final', chipsLayer=chips(high?430:255);
  const ice=[chipsLayer,litter(high?9860:5220,3),haze(84,3)];
  const vent=[litter(high?2680:1490,32),haze(84,32)];
  const small=[litter(high?180:96,192),haze(9,192)];
  for(const layer of [...ice,...vent,...small])object.add(layer.object);
  const shutter=makeShutter();
  for(const group of [ice,vent,small]){
    const dust=group[group.length-2];
    dust.object.material.uniforms=group===ice?shutter.uniforms:makeShutter().uniforms;
  }
  const a=[],b=[],c=[];
  function update(active,t,camera) {
    a.length=b.length=c.length=0;
    for(const e of active){
      if(e.type==='ice')a.push(e);
      else if(e.type==='vent'||(e.type==='explosion' && e.air<=.5))b.push(e);
      else if(e.air<=.5)c.push(e);
    }
    shutter.set(t,camera,a.length&&a[0].age<.55?1/1200:0);
    for(const l of ice)l.update(a);
    for(const l of vent)l.update(b);
    for(const l of small)l.update(c);
  }
  return {object,update};
}
