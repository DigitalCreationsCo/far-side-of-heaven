import * as T from 'three';
import {prepare,primeComposite} from './common.js';

// Close to the port trace both steam banks in one local volume. March only
// the portion in front of the scene depth. The two banks share the existing
// tileable 64^3 velocity texture and the wake's atmospheric uniforms.
const vertexShader=`
  varying vec3 origin,ray;
  varying vec3 bounds;
  uniform vec2 wind;
  uniform float age;
  void main(){
    float t=max(0.,age);
    float spread=1.-exp(-.44*t);
    bounds=vec3(52.+141.*spread,19.+174.*spread,23.+55.*spread);
    vec3 drift=vec3(wind.x,0.,wind.y)*max(0.,t-1.4)*.46;
    vec3 p=position*bounds+vec3(0.,bounds.y,0.)+drift;
    origin=cameraPosition-modelMatrix[3].xyz;
    ray=p-origin;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`;
const fragmentShader=`
  precision highp sampler3D;
  uniform sampler3D flowField;
  uniform sampler2D sceneDepth;
  uniform vec3 sun,solar,ambient;
  uniform float age,nearBank;
  uniform vec2 lens,screen,wind;
  varying vec3 origin,ray,bounds;
  vec3 drift;
  float spread,reach,height,turn,vent;
  float lobe(vec3 p,vec3 r){
    p/=r;
    return 1.-dot(p,p);
  }
  // Each pressure wave has a ground-hugging tongue and a curling crown.
  // The outward jet stalls first. Condensation continues upwards in its wake.
  float shape(vec3 world){
    vec3 p=world-drift;
    p.x=abs(p.x);
    float k=sign(world.x);
    float base=lobe(p-vec3(15.+reach*.53,5.+turn*5.,0.),
      vec3(13.+reach*.67,4.2+12.*turn,5.5+16.*turn));
    float foot=lobe(p-vec3(11.+reach*.89,6.+height*.23,4.*k*turn),
      vec3(7.+30.*turn,4.+.41*height,6.+25.*turn));
    float shoulder=lobe(p-vec3(12.+reach*1.17,5.+height*.46,-7.*k*turn),
      vec3(5.+23.*turn,4.+.33*height,5.+23.*turn));
    float head=lobe(p-vec3(13.+reach*.98,7.+height*.78,-8.*turn),
      vec3(6.+26.*turn,3.+height*.28,4.+23.*turn));
    float tuft=lobe(p-vec3(11.+reach*.69,5.+height*.59,10.*turn),
      vec3(4.+18.*turn,3.+height*.24,4.+16.*turn));
    return max(max(base-vent*.83,foot),max(shoulder,max(head,tuft)));
  }
  float field(vec3 p,float shell){
    vec3 q=p-drift;
    float side=sign(q.x);
    // Advect the rolling centre as a whole. Stretching the noise by
    // height instead would turn its small eddies into parallel streaks.
    q.x-=side*reach*.71;
    q.y-=height*.52+min(14.,age)*1.8;
    float a=side*turn*1.52+age*.16;
    vec2 cs=vec2(cos(a),sin(a));
    q.xy=mat2(cs.x,cs.y,-cs.y,cs.x)*q.xy;
    vec3 st=q*.0136+vec3(.04*age,.18,-.036*age);
    vec4 curl=texture(flowField,st);
    vec4 waves=texture(flowField,st*2.29+.19*curl.bgr+vec3(0.,.07*age,.21));
    vec4 detail=texture(flowField,st*5.73+.14*waves.gbr-.09*curl.rgb);
    float eddy=dot(curl-.5,vec4(1.17,.88,.46,.22))+dot(waves-.5,vec4(.61,.42,.23,.15))
      +dot(detail-.5,vec4(.29,.19,.12,.07));
    return smoothstep(-.44,.75,shell+eddy*1.3);
  }
  float shadowAt(vec3 p){
    float s=shape(p);
    if(s< -1.53)return 0.;
    return field(p,s);
  }
  void main(){
    float t=max(0.,age);
    spread=1.-exp(-t*.44);
    turn=1.-exp(-t*.69);
    reach=43.*t/(1.+.378*t);
    height=138.*(1.-exp(-.248*t))*(1.-exp(-.83*t));
    vent=smoothstep(5.,13.,t);
    drift=vec3(wind.x,0.,wind.y)*max(0.,t-1.4)*.46;
    vec3 d=normalize(ray);
    vec3 lo=(drift+vec3(-bounds.x,0.,-bounds.z)-origin)/(d+vec3(1.e-7));
    vec3 hi=(drift+vec3(bounds.x,bounds.y*2.,bounds.z)-origin)/(d+vec3(1.e-7));
    vec3 a=min(lo,hi),b=max(lo,hi);
    float enter=max(0.,max(a.x,max(a.y,a.z)));
    float raw=texture2D(sceneDepth,gl_FragCoord.xy/screen).r;
    float sceneZ=lens.x*lens.y/(lens.y-raw*(lens.y-lens.x));
    float end=min(sceneZ/max(.001,-(mat3(viewMatrix)*d).z),min(b.x,min(b.y,b.z)));
    if(end<=enter)discard;
    float ds=(end-enter)/78.;
    vec3 hash=fract(gl_FragCoord.xyx*vec3(.1031,.11369,.13787));
    hash+=dot(hash,hash.yzx+19.19);
    float noise=fract((hash.x+hash.y)*hash.z);
    vec3 p=origin+d*(enter+ds*(.405+.19*noise));
    float trans=1.;
    vec3 color=vec3(0.);
    float plume=smoothstep(.01,.24,t)*(1.-smoothstep(4.51,8.21,t));
    float extinction=.122*(1.-smoothstep(9.,26.,t));
    float forward=pow(max(0.,dot(d,sun)),4.);
    for(int i=0;i<78;i++){
      float shell=shape(p);
      if(shell> -1.69){
        float body=field(p,shell);
        if(body>.001){
          float edge=smoothstep(.1,3.,p.y)*(1.-smoothstep(35.+118.*spread,58.+129.*spread,abs(p.x-drift.x)));
          float density=body*edge;
          float alpha=1.-exp(-density*ds*extinction);
          float block=shadowAt(p+sun*4.8)*1.3+shadowAt(p+sun*15.)*1.76;
          float light=exp(-block*1.1);
          float altitude=smoothstep(0.,88.,p.y);
          float sky=(.32+.51*altitude+.16*light)*(1.-.21*body);
          vec3 col=ambient*sky*vec3(.87,1.01,1.09);
          col+=solar*(.013+.022*altitude+(.205+.14*forward)*light);
          float radius=length(vec3(p.x,p.z,max(0.,p.y-15.-3.*t*t)));
          float bounce=exp(-.058*radius)*plume;
          col+=vec3(.38,1.62,3.69)*bounce*(1.33-.66*body);
          col+=vec3(1.66,2.54,3.83)*bounce*bounce;
          color+=trans*alpha*col;
          trans*=1.-alpha;
          if(trans<.014)break;
        }
      }
      p+=ds*d;
    }
    if(trans>.998)discard;
    gl_FragColor=vec4(color/(1.-trans),nearBank*(1.-trans));
  }`;

export function attachSteam(game,cloud,volume){
  const u=cloud.material.uniforms;
  if(!u.sceneDepth||!volume||game.render?.quality==='low')return;
  const mat=prepare(game,new T.ShaderMaterial({vertexShader,fragmentShader,
    uniforms:{...u,flowField:{value:volume}},transparent:true,side:T.BackSide,depthWrite:false,depthTest:false}));
  const banks=new T.Mesh(new T.BoxGeometry(2,2,2),mat);
  banks.frustumCulled=false;banks.name='Deluge scattering';banks.renderOrder=8;banks.visible=false;
  cloud.add(banks);primeComposite(game,banks);
  cloud.userData.banks=banks;
}
