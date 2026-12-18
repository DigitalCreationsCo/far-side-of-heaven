import * as T from 'three';
import { Form,V,dir,TAU } from './mesh.js';

// One seven-port rose per instance. Primary streams share the cheap distant
// draw. One additional near draw contains the strands, crowns and spray.
// All vertices in a quad carry the same trajectory seed.
function rose(spray,random){
  const strands=7,segments=39,crownSides=44,crownRows=3,sprites=764,streamSteps=36;
  const vertices=7*(spray?strands*(segments+1)*2+(crownSides+1)*(crownRows+1)+sprites*4:(streamSteps+1)*2);
  const faces=7*(spray?strands*segments+crownSides*crownRows+sprites:streamSteps);
  const pos=new Float32Array(vertices*3),seed=spray?new Float32Array(vertices*4):null;
  const indices=new Uint16Array(faces*6);
  let cursor=0,index=0;
  for(let k=0;k<7;k++){
    const a=k*TAU/7;
    function strip(type,n,m,lo,hi){
      const x=random(),y=random(),z=random();
      for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
        const v=cursor++;
        pos[v*3]=a;pos[v*3+1]=lo+(hi-lo)*i/n;pos[v*3+2]=type===2?j/m:2*j/m-1;
        if(spray){
          seed[v*4]=x;seed[v*4+1]=y;seed[v*4+2]=z;seed[v*4+3]=type;
        }
        if(i&&j){
          indices[index++]=v-m-2;indices[index++]=v-1;indices[index++]=v;
          indices[index++]=v-m-2;indices[index++]=v;indices[index++]=v-m-1;
        }
      }
    }
    if(!spray){strip(0,streamSteps,1,0,1);continue;}
    for(let i=0;i<strands;i++)strip(1,segments,1,.16+.18*random(),.89+.11*random());
    strip(2,crownSides,crownRows,0,TAU);
    for(let i=0;i<sprites;i++)strip(i<476?3:i<667?4:i<699?5:6,1,1,-1,1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  if(spray)g.setAttribute('droplet',new T.BufferAttribute(seed,4));
  g.setIndex(new T.BufferAttribute(indices,1));
  return g;
}
const common=`
uniform float uTime,uNight;
uniform vec3 uSunColor,uSunDir,uSkyAmbient;
varying vec3 wPos;
#ifndef SPRAY
  varying vec3 streamAxis;
#endif
varying vec2 layer;
varying vec4 detail; // primitive, coverage, flow coordinate, noise seed
`;
const vertexShader=common+`
#ifdef SPRAY
  attribute vec4 droplet;
  uniform vec2 uWind;
#else
  const vec4 droplet=vec4(0.);
#endif
void main(){
  vec3 origin=instanceMatrix[3].xyz;
  float scale=instanceMatrix[0].x,reach=instanceMatrix[1].y;
  vec3 D=vec3(cos(position.x),0.,sin(position.x));
  vec3 T=vec3(-D.z,0.,D.x),Y=vec3(0.,1.,0.);
  float phase=position.x*6.+origin.x*1.48+origin.z*.71;
  float start=.055+.199*scale,range=reach-.135*scale;
  float flight=sqrt(.816*scale);
  float kind=droplet.w,x=droplet.x,y=droplet.y,z=droplet.z;
  float nearLod=1.-smoothstep(30.,46.,length(cameraPosition-origin));
  float t=position.y,life=0.;
  vec3 path,velocity=D;
  vec2 size=vec2(0.);
  layer=position.yz;
  detail=vec4(kind,1.,phase,nearLod);
  #ifdef SPRAY
    detail.y=nearLod;
    detail.w=z;
    vec3 radial=D*cos(x*56.+phase)+T*sin(x*56.+phase);
    path=origin+D*reach;
    if(kind==2.){
      float a=position.y,f=position.z;
      vec3 side=T*sin(a)+D*cos(a);
      float peak=.5+.5*sin(13.*a+phase+7.*uTime+1.9*sin(5.*a-17.*uTime));
      float rough=.5+.5*sin(7.*a-25.*uTime+sin(6.*a+7.*uTime));
      float r=.031+f*(.046+.085*rough+.018*peak);
      path+=scale*(side*r+Y*(f*(.031+.103*peak*peak+.034*rough)-.007));
      detail.z=a*1.273+phase;
    }else if(kind==4.){
      float h=.013+.202*y*y*y;
      life=fract(x+uTime*inversesqrt(.816*scale*h));
      float spread=.088+.24*z+.12*y;
      path+=scale*(radial*(.04+life*spread)+Y*(4.*h*life*(1.-life)));
      velocity=radial*spread+Y*(4.*h*(1.-2.*life));
      size=vec2(.0015+.0038*z*z,.004+.012*abs(2.*life-1.));
      detail.y*=.54+.43*z;
    }else if(kind==5.){
      life=fract(x+uTime*(.67+.62*y));
      path+=scale*(radial*(.08+.37*life)+Y*(.054+life*(.17+.49*z)));
      path.xz+=uWind*.056*life;
      size=vec2(.09+life*.18);
      detail.y*=.138*sin(life*3.141593);
    }else if(kind==3.||kind==6.){
      float begin=kind==3.?.319:.046,span=kind==3.?.681:.52;
      // Seed the launch delay independently of azimuth. Reusing x
      // here phase-locks the drops into a visible helix.
      life=fract(x*3.73+y*52.9+z*29.63+uTime/(flight*span));
      t=begin+span*life;
      detail.y*=smoothstep(0.,.12,life)*(.59+.37*z);
      if(kind==6.)detail.y*=1.-smoothstep(.68,1.,life);
    }
    if(kind==1.||kind==3.||kind==6.){
  #endif
    // Retard pressure by the time of flight. Ripples and the surrounding
    // streaks now follow the same parcel of water through the apex.
    float clock=uTime-flight*t;
    float h=scale*(1.01+.071*sin(phase+1.87*clock)+.024*cos(3.8*clock+phase*2.5));
    float flow=phase-44.*clock;
    float swell=.54*sin(flow)+.31*sin(1.679*flow+phase)+.15*sin(flow*3.21);
    path=origin+D*(.135*scale+range*t)+Y*((start+4.*h*t)*(1.-t));
    velocity=D*range+Y*(4.*h*(1.-2.*t)-start);
    vec3 tangent=normalize(velocity);
    vec3 side=cross(tangent,cameraPosition-path);
    side=normalize(side+T*.0001);
    path+=T*(.016*scale*(swell+.6*sin(21.*t+phase+5.*uTime))*t);
    detail.z=flow;
    #ifdef SPRAY
      float spread=.021+.088*smoothstep(.34,.96,t);
      vec3 crossFlow=normalize(cross(T,tangent));
      float angle=34.*x+phase+.56*sin(flow*.37+17.*y);
      vec3 scatter=T*cos(angle)+crossFlow*sin(angle);
      if(kind==1.){
        path+=scale*scatter*spread*(.37+.56*y+.22*sin(flow*.63+24.*z));
        path+=side*position.z*scale*(.002+.005*y)*(.91+.41*sin(flow*1.6+x*38.));
        detail.y*=.69*smoothstep(.29,.51,t)*(1.-smoothstep(.79,1.03,t));
      }else{
        float width=kind==3.?spread*(.054+pow(y,1.71)*1.49):(.019+.115*y*y*life);
        path+=scale*scatter*width;
        size=vec2(.00091+.00275*z*z,.0021+(.0034+.012*x*x)*length(velocity)*.38);
        size*=mix(.48,1.,smoothstep(.39,1.49,length(cameraPosition-path)));
      }
    #else
      streamAxis=tangent;
      float radius=.024*scale*(1.+(.17+.38*t)*swell+.26*sin(t*3.14159));
      path+=side*position.z*radius;
    #endif
  #ifdef SPRAY
    }
    if(kind>2.){
      vec3 facing=normalize(cameraPosition-path);
      vec3 right=normalize(cross(velocity,facing)+T*.0001);
      vec3 up=cross(facing,right);
      float projected=length(cross(normalize(velocity),facing));
      size.y=mix(size.x,size.y,projected);
      path+=scale*(size.x*right*position.y+size.y*up*position.z);
      detail.z=x+life*3.;
    }
    detail.y*=smoothstep(.26,1.16,length(cameraPosition-path));
  #endif
  wPos=path;
  gl_Position=projectionMatrix*viewMatrix*vec4(path,1.);
}`;
const fragmentShader=common+`
uniform sampler2D ripple;
#ifndef SPRAY
  uniform samplerCube skyRadiance;
  uniform float useSky;
#endif
void main(){
  vec3 V=normalize(cameraPosition-wPos);
  float forwardLight=pow(max(0.,dot(-V,uSunDir)),7.);
  vec3 diffuse=.51*uSkyAmbient+uSunColor*(.151+.36*forwardLight)+vec3(.14,.54,.61)*uNight;
  vec3 color=diffuse;
  float opacity=detail.y;
  #ifdef SPRAY
    if(detail.x>2.5){
      float r=dot(layer,layer);
      if(detail.x>4.5 && detail.x<5.5){
        float haze=texture2D(ripple,layer*.14+vec2(.12*detail.z,detail.w)).a;
        opacity*=max(0.,1.-r)*max(0.,1.-r)*haze*(.83+1.8*forwardLight);
      }else{
        float spec=.5+.5*sin(28.*detail.z+detail.w*52.);
        float sparkle=smoothstep(.902,1.,spec);
        // Refracted undersides stay visible in front of a bright basin.
        float flash=smoothstep(.24,.71,spec+.21*layer.x);
        color=diffuse*(.082+1.18*flash)+uSunColor*(.43+.83*forwardLight)*sparkle;
        opacity*=1.-smoothstep(.04,1.,r);
      }
    }else if(detail.x>1.5){
      vec4 f=texture2D(ripple,vec2(detail.z*.09,.34*layer.y-uTime*.62));
      float spray=clamp(f.a+f.r*.36-.47*layer.y,.0,1.);
      color*=.063+1.22*f.g*f.g+.79*f.b;
      opacity*=smoothstep(.06,.57,spray)*(.93-.31*layer.y)*(.72+.22*f.g);
    }else{
      vec4 f=texture2D(ripple,vec2(detail.z*.043,layer.y*.051+detail.w));
      opacity*=smoothstep(.27,.65,f.a+.3*f.r-.25*(layer.x-.35))*(1.-smoothstep(.21,1.,abs(layer.y)));
      color*=.08+1.29*smoothstep(.21,.87,f.g)+.41*f.b;
    }
  #else
    float t=layer.x,edge=abs(layer.y);
    float foam=1.-smoothstep(.03,.51,t);
    float fine=detail.w;
    if(fine>.0){
      vec4 f=texture2D(ripple,vec2(detail.z*.036,layer.y*.062+detail.z*.003));
      vec4 b=texture2D(ripple,vec2(detail.z*.091+.39,layer.y*.21-t*.31));
      // Reconstruct the round cross-section in the view plane. White
      // entrained air shows through a thin, moving, reflective skin.
      float s=clamp(layer.y+.19*(f.r-.5)+.12*(b.r-.5),-.999,.999);
      vec3 axis=normalize(streamAxis);
      vec3 across=normalize(cross(axis,V)+vec3(.0001));
      vec3 face=cross(across,axis);
      vec3 N=normalize(face*sqrt(1.-s*s)+across*s+(.34+.51*t)*(f.rga-.5)+.22*(b.gra-.5));
      vec3 R=reflect(-V,N);
      vec3 sky=useSky>.5?textureLod(skyRadiance,vec3(R.x,abs(R.y),R.z),1.4).rgb:uSkyAmbient;
      float rim=pow(1.-min(1.,abs(dot(N,V))),2.);
      float bubbles=.48*f.a+.35*b.r+.17*b.b;
      float cut=smoothstep(.26,.71,bubbles+.24*f.g-.18*edge+.058*foam);
      float torn=1.-smoothstep(.37,.65,t+.21*(.53-f.a)+.23*(.5-b.r));
      opacity*=mix(1.,torn*(.38+.59*cut),fine);
      edge+=fine*(.24+.59*t)*(f.g-.51);
      float air=smoothstep(.15,.76,cut*.52+(1.-abs(s))*(.31+.53*foam)+.21*b.b);
      vec3 skin=sky*(.085+.44*rim)+diffuse*(.045+.17*b.r);
      vec3 head=diffuse*(.44+.83*bubbles+.31*f.g);
      float glint=pow(max(0.,dot(R,uSunDir)),75.)+.31*smoothstep(.84,1.1,b.b+.22*f.g);
      color=mix(diffuse,mix(skin,head,air)+uSunColor*.82*glint,fine);
    }
    opacity*=(1.-smoothstep(.58,1.,edge))*(.72+.17*foam);
  #endif
  gl_FragColor=vec4(color,opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Three ribbons wrap the vertical stain, the coping and the splash apron.
// Column lengths hold the surveyed half-spans. Column Y selects the profile.
function spill(root,capacity,uniforms){
  const verts=[],tri=[];
  for(let s=0;s<3;s++)for(let i=0;i<=4;i++){
    const a=i===1||i===2?1:-1,b=i===2||i===3?1:-1;
    const j=verts.length/3;
    verts.push(a,s*2,b,a,s*2+1,b);
    if(i)tri.push(j-2,j-1,j,j,j-1,j+1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(tri);
  const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`varying vec3 p; varying vec3 belt;
      void main(){
        bool core=instanceMatrix[1].y>1.5;
        float h=core?.0505:.0875;
        float lo=core?-.006:-.106,hi=core?.165:.104;
        float t=mod(position.y,2.);
        float margin=lo;
        float wall=0.;
        if(position.y<1.5){wall=1.;h=mix(.0005,h-.002,t);}
        else if(position.y<3.5)margin=mix(lo,hi,t);
        else {margin=hi+t*.8;h=core?-.148:-.12;}
        vec3 U=instanceMatrix[0].xyz,V=instanceMatrix[2].xyz;
        p=instanceMatrix[3].xyz+position.x*(U+normalize(U)*margin)+position.z*(V+normalize(V)*margin);
        p.y+=h;
        belt=vec3(margin,wall,t);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 p; varying vec3 belt;
      uniform sampler2D ripple;uniform samplerCube skyRadiance;uniform vec3 uSunDir,uSunColor,uFogColor;
      uniform float useSky,uTime;
      void main(){
        vec3 V=normalize(cameraPosition-p);
        vec4 a=texture2D(ripple,p.xz*1.03);
        vec4 b=texture2D(ripple,p.zx*.41+uTime*.002);
        float wet=1.-smoothstep(.04,.53,belt.x-.46*(b.a-.5)-.11*a.a);
        vec3 R=reflect(-V,normalize(vec3(.088*(a.r-.5),1.,.088*(a.g-.5))));
        vec3 sheen=useSky>.5?textureLod(skyRadiance,R,1.8).rgb:uFogColor;
        float gloss=pow(1.-abs(V.y),3.);
        vec3 film=sheen*(.047+gloss*.41)+2.7*uSunColor*pow(max(0.,dot(R,uSunDir)),222.);
        float coverage=.42*wet;
        if(belt.y>.5){
          coverage=.69*(1.-smoothstep(.19,.94,belt.z+.38*(a.a-.5)));
          film=vec3(.009,.015,.016)+.027*sheen;
        }
        gl_FragColor=vec4(film,coverage);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const mesh=new T.InstancedMesh(geo,mat,capacity);
  mesh.name='Fountains · wet stone';mesh.userData.shadow='none';mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);return mesh;
}

// The street kit provides the bronze body. A machined lip and the
// dark interior at each outlet separate the metal from the clear column.
function fittings(game,root,capacity){
  const f=new Form(),up=V(0,1,0);
  function ring(p,N,R,size,color,steps=42){
    const U=V().crossVectors(N,V(.28,0,1)).normalize(),W=V().crossVectors(N,U);
    for(let i=0;i<=steps;i++){
      const a=TAU*i/steps;
      const out=U.clone().multiplyScalar(Math.cos(a)).addScaledVector(W,Math.sin(a));
      for(let j=0;j<=6;j++){
        const t=TAU*j/6;
        const q=p.clone().addScaledVector(out,R+size*Math.cos(t)).addScaledVector(N,size*Math.sin(t));
        const k=f.point(q,color,0,i/steps,j/6);
        if(i&&j)f.face(k-8,k-1,k,k-7);
      }
    }
  }
  ring(V(0,.069,0),up,.239,.007,0x524238);
  ring(V(0,.075,0),up,.238,.004,0xf1cb8b);
  ring(V(0,.172,0),up,.173,.005,0xdfba7e);
  ring(V(0,.196,0),up,.151,.004,0x99734b);
  for(let j=0;j<7;j++){
    const a=TAU*j/7,axis=dir(a,.049,.074).normalize();
    const lip=dir(a,.135,.214);
    f.tube(lip,lip.clone().addScaledVector(axis,.0028),.031,.03,0x272621,0,18,true);
    ring(lip.clone().addScaledVector(axis,.002),axis,.029,.0041,0xedbb6b,18);
    const stud=dir(a+TAU/14,.193,.147);
    f.tube(stud,stud.clone().addScaledVector(up,.004),.008,.006,0xb59466,0,6,true);
  }
  const mat=new T.MeshStandardMaterial({name:'Fountain · outlet collars',vertexColors:true,
    roughness:.26,metalness:.72,side:T.DoubleSide});
  game.render.prepareMaterial(mat,{wetness:false});
  const mesh=new T.InstancedMesh(f.geometry(),mat,capacity);
  mesh.frustumCulled=false;mesh.name='Bronze overflow seals';mesh.receiveShadow=true;
  mesh.userData.shadow='receive';mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(mesh);return mesh;
}

// compileAsync links the material, but the first draw also binds the real
// vertex layout and may finalize a driver pipeline. Exercise precisely these
// four meshes on the first HDR frame, with the final lights and shadow map.
// An inactive batch submits one clipped triangle, then immediately restores
// its empty range. No permanent render callbacks or duplicate shader meshes.
function primeFountains(game,meshes){
  for(const m of meshes)game.render.uploads?.mesh(m);
  if(!game.events||!game.onBeforeRender)return;
  const hidden=new T.Matrix4().makeTranslation(0,-100000,0);
  function finish(renderer,scene,camera){
    if(camera!==game.camera||scene!==game.scene)return;
    this.count=0;this.visible=false;
    this.geometry.setDrawRange(0,Infinity);
    this.boundingSphere?.center.set(0,0,0);
    this.onAfterRender=T.Object3D.prototype.onAfterRender;
  }
  function prepare(){
    const off=game.onBeforeRender(()=>{
      off();
      for(const m of meshes){
        if(m.visible&&m.count)continue;
        m.setMatrixAt(0,hidden);m.instanceMatrix.needsUpdate=true;
        m.count=1;m.visible=true;
        m.geometry.setDrawRange(0,3);
        m.onAfterRender=finish;
      }
    });
  }
  game.events.on('ready',prepare);
  game.events.on('render:restored',prepare);
}

// Bake the survey once, together with the shared particles. Travelling only
// packs rows from these tables into the fixed GPU buffers at LOD changes.
function surveyRows(sites,mode){
  const rows=new T.InstancedBufferAttribute(new Float32Array(sites.length*16),16);
  const pose=new T.Matrix4();
  for(let i=0;i<sites.length;i++){
    const f=sites[i],s=f.scale;
    if(mode==='edge'){
      const u=f.ux,v=f.uz,w=f.w*.5,d=f.d*.5;
      pose.set(u*w,0,-v*d,f.x, 0,f.core?2:1,0,f.y, v*w,0,u*d,f.z, 0,0,0,1);
    }else if(mode==='trim')pose.makeScale(s,s,s).setPosition(f.x,f.y+.055,f.z);
    else pose.makeScale(s,f.reach,s).setPosition(f.x,f.y,f.z);
    pose.toArray(rows.array,i*16);
  }
  return rows;
}

export function jetField(game,root,jets,uniforms,edges=jets){
  const rng=game.rng('fountains');
  const wet=spill(root,edges.length,uniforms),trim=fittings(game,root,jets.length);
  const batch=(spray)=>{
    const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,defines:spray?{SPRAY:1}:{},
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
    const mesh=new T.InstancedMesh(rose(spray,rng),mat,jets.length);
    mesh.name=spray?'Droplets':'Laminar fountain jets';
    mesh.userData.shadow='none';mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.renderOrder=spray?3:2;
    root.add(mesh);return mesh;
  };
  const jets3d=batch(false),drops=batch(true),last=new T.Vector3(1e6,0,0);
  const streams=surveyRows(jets,'jet'),lips=surveyRows(jets,'trim'),rims=surveyRows(edges,'edge');
  primeFountains(game,[jets3d,drops,wet,trim]);
  return function refresh(){
    const pos=game.camera.position;
    if(last.distanceToSquared(pos)<1.56)return;
    last.copy(pos);
    let n=0,m=0,q=0,r=0;
    for(let i=0;i<jets.length;i++){
      const f=jets[i],d=(f.x-pos.x)**2+(f.y-pos.y)**2+(f.z-pos.z)**2;
      if(d>158*158)continue;
      jets3d.instanceMatrix.copyAt(n++,streams,i);
      if(d<48*48){
        drops.instanceMatrix.copyAt(m++,streams,i);
        wet.instanceMatrix.copyAt(r++,rims,i);
      }
      if(d<18*18)trim.instanceMatrix.copyAt(q++,lips,i);
    }
    // The first rows of edges match the fountain survey. The two extra
    // reflecting pools have no jet and use a wider range for their long rims.
    for(let i=jets.length;i<edges.length;i++){
      const f=edges[i];
      const range=48+.5*Math.max(f.w,f.d);
      if((f.x-pos.x)**2+(f.y-pos.y)**2+(f.z-pos.z)**2>=range*range)continue;
      wet.instanceMatrix.copyAt(r++,rims,i);
    }
    wet.count=r;wet.visible=r>0;
    if(r)wet.instanceMatrix.needsUpdate=true;
    trim.count=q;trim.visible=q>0;
    if(q)trim.instanceMatrix.needsUpdate=true;
    jets3d.count=n;drops.count=m;
    jets3d.visible=n>0;drops.visible=m>0;
    if(n)jets3d.instanceMatrix.needsUpdate=true;
    if(m)drops.instanceMatrix.needsUpdate=true;
  };
}
