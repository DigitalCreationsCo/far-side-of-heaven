import * as T from 'three';
import {attachSteam} from './steam.js';
import {prepare} from './common.js';

// The ignition clock drives the pad, the audio event and the condensing wake.
// The craft remains clamped until the hold-down ends.
export const hold=1.36;
const deck=14.92;
export function positionAt(t,v){
  const s=Math.max(0,t-hold),e=Math.max(0,s-4.4),x=.335*e*e*e;
  return v.set(x,deck+4.83*s*s/(1+.017*s),x*.324);
}
const flightGLSL=`
  vec3 pathAt(float t){
    float s=max(0.,t-${hold}),e=max(0.,s-4.4),x=.335*e*e*e;
    return vec3(x,${deck}+4.83*s*s/(1.+.017*s),x*.324);
  }`;

// Three dense streams merge into a fourth, optically thin mixing layer.
// A cylinder bounds each one. Integrate a radial Gaussian along the view
// chord, then perturb the shear layer in convecting 3D noise coordinates.
export function exhaust(game,uniform,volume,length){
  const material=prepare(game,new T.ShaderMaterial({
    uniforms:{age:uniform,plumeLength:length,flowField:{value:volume}},
    depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`
      varying float path,face,outer,sideJet,slot;
      varying vec3 coord;
      uniform float age,plumeLength;
      void main(){
        float t=.5-position.y;
        slot=float(gl_InstanceID);
        outer=step(2.5,slot);
        float x=instanceMatrix[3].x;
        sideJet=step(1.,abs(x));
        float l=plumeLength*(1.-.165*sideJet+.21*outer);
        float d=t*l*(1.+.019*sin(37.*age+slot*3.1));
        float w=mix(5.32,3.55,sideJet)+d*(.07+.039*t);
        w=mix(w,13.+.144*d,outer);
        float a=d*.266-age*16.+slot*3.2;
        vec2 curl=vec2(sin(a*.63),cos(a*.87))+.53*vec2(cos(a*1.71),sin(a*1.92));
        vec3 p=vec3(position.x*w,-d-.715,position.z*w);
        p.x-=x*smoothstep(.035,.68,t)*.93;
        p.xz+=curl*(.041+t*t*2.76);
        vec4 pos=modelViewMatrix*instanceMatrix*vec4(p,1.);
        vec3 ray=normalize(-pos.xyz)*mat3(modelViewMatrix);
        face=clamp(dot(normalize(ray.xz+vec2(.00001)),normal.xz),0.,1.);
        path=t;
        coord=p;
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:`
      precision highp sampler3D;
      uniform sampler3D flowField;
      varying float path,face,outer,sideJet,slot;
      varying vec3 coord;
      uniform float age;
      void main(){
        float fire=smoothstep(.0,.19,age);
        float cold=1.-smoothstep(.35,1.,path);
        if(fire*cold*face<.001)discard;
        vec3 xyz=coord*vec3(.049,.014,.049);
        xyz.y+=age*1.74;
        vec4 n=texture(flowField,xyz+vec3(slot*.29,slot*.57,age*.28));
        vec4 m=texture(flowField,xyz*1.68+.19*n.bgr+vec3(0.,age*.34,-age*.49));
        float n1=dot(n-.5,vec4(.57,.54,.36,.24));
        float n2=dot(m-.5,vec4(.46,.31,.34,.23));
        float depth=face*face;
        float radius=sqrt(max(0.,1.-depth));
        float q=radius*max(.42,1.+(.39+path*.8)*n1+(.32+.46*path)*n2);
        float seconds=age*72.+slot*3.9;
        float phase=coord.y*.42/(1.+.24*path)+slot*.7+n1*.43+.12*sin(seconds*.44);
        float cell=abs(fract(phase*.16)*2.-1.);
        float compression=exp(-abs(cell-q*1.77)*7.)*(1.-smoothstep(.04,.58,path));
        float hotLength=mix(.595,.449,sideJet);
        float fraction=1.-smoothstep(.026,hotLength,path+(.08+path*.33)*n1+.16*n2);
        float hot=exp(-q*q*(18.2+path*21.4))*(.86+.19*cos(phase)+.31*compression);
        float halo=exp(-q*q*3.82)*clamp(1.05+n1*.61+n2*.98,.08,2.);
        float pulse=.96+.053*sin(seconds)+.033*sin(seconds*.53)+.024*sin(seconds*1.36);
        vec3 rgb=hot*vec3(24.,34.,46.)*fraction*fraction*(1.+.23*n2);
        rgb+=halo*vec3(.066,.73,2.72)*(.32+.66*fraction+.42*compression);
        rgb+=vec3(.34,.86,1.75)*compression*halo;
        rgb+=vec3(28.,35.,42.)*exp(.5*coord.y-q*q*4.);
        if(outer>.5){
          float fold=smoothstep(-.65,.44,n1+n2*.7);
          float mixZone=.09+smoothstep(.04,.39,path)*.76;
          rgb=mix(vec3(.011,.037,.134),vec3(.215,.98,1.97),fold)*mixZone*halo;
          rgb+=vec3(.068,.27,.72)*exp(coord.y*.05)*depth;
        }
        gl_FragColor=vec4(rgb,fire*depth*cold*pulse);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));
  const jets=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,24,96,true),material,4);
  for(let i=0;i<4;i++)jets.setMatrixAt(i,new T.Matrix4().makeTranslation(i===3?0:(i-1)*7.2,0,0));
  jets.frustumCulled=false;jets.renderOrder=6;jets.name='Peregrine expansion fans';return jets;
}

// Six staggered packets in each trench outlet. Inner layers stay low and
// hot, then turn upward under colder high-velocity spray rolling over them.
// Birth kinematics are evaluated on the GPU so camera cuts do not reset it.
const steam=384,trail=550;
export function deluge(game,api,age){
  const base=api.vfx.pool.mesh.material.uniforms;
  const mat=prepare(game,new T.ShaderMaterial({
    uniforms:{...base,age,stride:{value:1},nearBank:{value:0}},defines:base.sceneDepth?{HAS_DEPTH:1}:{},depthTest:!base.sceneDepth,
    transparent:true,depthWrite:false,vertexShader:`
    uniform float age,stride,nearBank;uniform vec2 wind;
    varying vec4 billow,normalRot;
    varying vec2 local;
    varying vec3 steamLight;
    float rand(float v){return fract(sin(v*1.312+1.5)*7131.97);}
    ${flightGLSL}
    void main(){
      // Keep opposite outlets paired when thinning this sprite impostor.
      float id=float(gl_InstanceID),i=floor(id*.5)*2.*stride+mod(id,2.);
      // The high arc is a continuous ribbon. Its sample interval must not
      // grow with range or individual puffs separate during acceleration.
      if(id>=${steam}./stride)i=${steam}.+id-${steam}./stride;
      float seed=i+1.;
      float r=rand(seed*11.3),v=rand(seed*3.76),u=rand(seed*.85),j=rand(seed*5.17),phase=r*6.283185;
      float birth=0.,size=1.,opacity=0.,life=1.,glow=0.,aspect=1.;
      vec3 p=vec3(0.);steamLight=vec3(0.);
      if(i<${steam}.){
        float packet=floor(i/64.),side=sign(mod(i,2.)-.5);
        // Paired moving fronts vent from the two deflector mouths. Each
        // keeps a dense foot near the deck and a faster rising, curling head.
        float group=floor(mod(i,64.)/8.);
        float roll=rand((group+packet*9.)*9.781+side*12.);
        float lift=fract(group*.381966+roll*.29+packet*.177);
        float crown=smoothstep(.06,.98,lift);
        birth=packet*.812+v*.52-.058;
        float t=max(0.,age-birth);
        life=17.6+v*11.+3.7*crown;
        float drag=t/(1.+.45*t);
        float width=1.-exp(-t*.66);
        float turn=1.-exp(-t*.82);
        float front=1.-packet*.124;
        float reach=(31.+roll*12.+6.*j)*front*drag;
        float angle=phase+3.24*log(1.+t);
        float swell=(4.2+v*11.)*width;
        float offset=sin(phase*2.+packet*1.4);
        float height=143.*(1.-exp(-t*.237))*turn;
        float elevation=3.1+u*2.7+height*mix(.031,.98,crown)*(.78+front*.31);
        p.x=side*(9.+reach+swell*cos(angle)+8.*turn*crown);
        p.z=(r-.5)*(11.+width*(21.+packet*5.))+offset*(1.+width*9.);
        p.y=max(2.2,elevation+swell*sin(angle)+min(t,19.)*.95);
        p.xz+=wind*max(0.,t-1.4)*(.38+.28*r);
        size=(5.+(21.+j*23.)*width+min(t,16.)*(1.1+u*.71))*(.83+.36*crown);
        aspect=.82+.38*r;
        float ageNorm=t/life;
        opacity=(.49+.36*v)*smoothstep(.0,.22,age-birth)*(1.-smoothstep(.35,1.,ageNorm));
        // Single scattering from the passing plume. The luminous column
        // extends almost to the trench even after the ship has lifted.
        float nearJet=length(vec2(p.x*.85,p.z))+.67*max(0.,p.y-pathAt(age).y);
        glow=(1.-smoothstep(4.55,8.37,age))*exp(-.042*nearJet)*smoothstep(.01,.27,age);
        steamLight=vec3(1.,clamp((p.y-3.)/(10.+height*.83),0.,1.),ageNorm);
      }else{
        birth=${hold}+1.+(i-${steam}.)*.056;
        float t=max(0.,age-birth);
        life=63.+19.*v;p=pathAt(birth);
        float altitude=smoothstep(36.,280.,p.y);
        float shear=.32+min(1.9,p.y*.00068);
        vec2 breeze=wind*(t*shear)+vec2(sin(p.y*.027+.17*t),cos(p.y*.019+.15*t))*(2.+t*.23);
        p.xz+=breeze+vec2(cos(phase),sin(phase))*(r*4.+t*.26);
        p.y+=t*(.81+v*.38)+min(t,8.)*3.5*(1.-altitude);
        size=14.+birth*1.41+min(12.,t)*2.01+t*(1.97+v);
        float delay=mix(1.73,.18,smoothstep(3.,16.,birth));
        opacity=.35*smoothstep(delay*.31,delay,age-birth)*(1.-smoothstep(.12,1.,t/life));
        // Exhaust near the trench breaks up in seconds. The high
        // condensation trail retains its full size and long lifetime.
        size*=mix(.54,1.,altitude);
        opacity*=mix(.38*(1.-smoothstep(2.,7.,t)),1.,altitude);
        glow=.23*exp(-t*5.);
      }
      float t=max(0.,age-birth);
      if(i<${steam}.){
        size*=pow(stride,.152);
        opacity=min(.89,opacity*pow(stride,.676))*(1.-nearBank*.98);
      }
      float angle=phase+t*(v-.54)*.59,ca=cos(angle),sa=sin(angle);
      vec4 view=modelViewMatrix*vec4(p,1.);
      local=uv;normalRot=vec4(ca,sa,glow,mod(i,4.));
      billow=vec4(opacity,min(6.999,t*7./life),-view.z,size);
      view.xy+=mat2(ca,sa,-sa,ca)*position.xy*vec2(1.,aspect)*size;
      gl_Position=opacity>.001?projectionMatrix*view:vec4(-4.,-4.,1.,1.);
    }`,
    fragmentShader:`
    uniform sampler2D atlas;uniform vec3 sun,solar,ambient;
    #ifdef HAS_DEPTH
      uniform sampler2D sceneDepth;
      uniform vec2 screen,lens;
    #endif
    varying vec4 billow,normalRot;varying vec2 local;
    varying vec3 steamLight;
    void main(){
      vec2 lookup=(vec2(floor(billow.y),normalRot.w)+.012+local*.976)*vec2(.125,.25);
      vec4 vol=mix(texture2D(atlas,lookup),texture2D(atlas,lookup+vec2(.125,0.)),fract(billow.y));
      float alpha=billow.x*vol.a*smoothstep(.2,billow.w*.49,billow.z);
      #ifdef HAS_DEPTH
        float raw=texture2D(sceneDepth,gl_FragCoord.xy/screen).x;
        float z=lens.x*lens.y/(lens.y-raw*(lens.y-lens.x));
        alpha*=smoothstep(-billow.w*.17,billow.w*.31,z-billow.z);
      #endif
      if(alpha<.002)discard;
      vec2 xy=mat2(normalRot.x,normalRot.y,-normalRot.y,normalRot.x)*(vol.rg*2.-1.);
      vec3 N=normalize(vec3(xy,sqrt(max(.02,1.-dot(xy,xy)))));
      float lit=.55+.45*dot(N,mat3(viewMatrix)*sun);
      vec3 color=(ambient*(.48+.37*vol.b)+solar*(.064+.21*lit))*(.71+.33*lit);
      color*=mix(.38,.88,lit)*mix(.64,1.05,vol.b);
      if(steamLight.x>.5){
        float radius=length(local-.5)*2.;
        alpha*=1.-smoothstep(.63,1.,radius);
        alpha*=mix(.64,1.14,vol.b);
        // The atlas stores the column integral and a front normal. The
        // thick foot loses more skylight than the exposed upper lobes.
        float altitude=steamLight.y;
        float rim=clamp(dot(N,mat3(viewMatrix)*sun)*.55+.55,0.,1.);
        float top=clamp(.49+.55*N.y+.24*(vol.b-.5),0.,1.);
        float trans=exp(-1.55*vol.a*(1.07-.66*top)*(1.-.42*altitude));
        float loft=clamp(.65*altitude+.56*top-.24*vol.a,0.,1.);
        vec3 sky=ambient*vec3(.65,.78,.96)*(.48+.46*top);
        vec3 litSteam=solar*(.048+.274*rim*rim)*(.48+.83*trans);
        color=(sky+litSteam)*(.54+.63*loft)*(.75+.38*vol.b);
        color+=vec3(.08,.1,.14)*(.62+.52*loft);
        float scatter=normalRot.z*(1.43-.61*loft)*(.6+.73*vol.b);
        color+=vec3(1.81,4.53,7.24)*scatter+vec3(5.1,4.9,4.1)*scatter*scatter;
      }else{
        color=mix(color,color*vec3(1.32,1.52,1.71)+vec3(.14,.16,.19),normalRot.z<.23?smoothstep(14.,36.,billow.w):0.);
        color+=vec3(1.37,2.53,4.88)*normalRot.z;
      }
      gl_FragColor=vec4(color,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})); 
  const g=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1);
  g.index=quad.index;g.setAttribute('position',quad.attributes.position);g.setAttribute('uv',quad.attributes.uv);
  g.instanceCount=steam+trail;
  const cloud=new T.Mesh(g,mat);cloud.userData.outletCount=steam;cloud.frustumCulled=false;cloud.renderOrder=7;cloud.name='Deluge and wind shear';
  attachSteam(game,cloud,api.vfx.pool.volume);
  return cloud;
}
