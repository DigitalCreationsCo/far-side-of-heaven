// Passo delle Aquile, metre 18 234. A single batch with four articulated
// parts. The same pivot hierarchy is keyed in art/Osservatorio.blend.
import * as T from 'three'
import {binary} from './asset.js'
import {common} from './light.js'

const vertex=/*glsl*/`
  uniform vec3 obsRest;
  uniform vec2 obsLens;
  uniform vec4 obsDrive;
  uniform float obsShutter;
  attribute vec4 finish;
  varying vec3 P,N,Q,pigment;
  varying float surface;

  vec2 turn(vec2 v,vec2 cs){
    return vec2(dot(v,cs),v.y*cs.x-v.x*cs.y);
  }
  void main(){
    pigment=finish.rgb;
    surface=finish.w*255.;
    int joint=int(surface+.5)/16;
    vec3 p=position,n=normal;
    Q=p;
    if(joint>0){
      // Recover true azimuth coordinates from the static shadow pose.
      vec2 back=vec2(obsRest.x,-obsRest.y);
      p.xz=turn(p.xz,back);
      n.xz=turn(n.xz,back);
      p.y-=obsRest.z;
      Q=p;
      if(joint==2){
        Q.yz=turn(Q.yz,obsLens);
        p.yz=turn(p.yz,obsDrive.zw);
        n.yz=turn(n.yz,obsDrive.zw);
      }
      if(joint==3)p.x+=obsShutter;
      if(joint==4)p.x-=obsShutter;
      p.xz=turn(p.xz,obsDrive.xy);
      n.xz=turn(n.xz,obsDrive.xy);
      p.y+=obsRest.z;
    }
    P=(modelMatrix*vec4(p,1.)).xyz;
    N=mat3(modelMatrix)*n;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`

const fragment=/*glsl*/`
  uniform sampler2D schist;
  varying vec3 P,N,Q,pigment;
  varying float surface;

  float joints(vec2 uv){
    vec2 gap=abs(fract(uv)-.5);
    float aa=max(fwidth(uv.x),fwidth(uv.y));
    return smoothstep(.436-aa*.5,.485+aa*.5,max(gap.x,gap.y))*(1.-smoothstep(.221,.772,aa));
  }
  void main(){
    int code=int(surface+.5);
    int joint=code/16;
    int id=code-16*joint;
    vec3 V=safeNorm(cameraPosition-P);
    vec3 n=safeNorm(N);
    bool inner=dot(n,V)<0.;
    if(inner)n=-n;
    vec2 uv=Q.xz+Q.y*vec2(.749,-.488);
    vec4 wear=texture2D(fields,uv*.149,-.46);
    vec3 c=pigment*(.947+.067*wear.a+.041*wear.g);
    float ao=1.;
    if(joint==0){
      // Contact on the drum plinth, arcade soffits and the laboratory apron.
      float footprint=min(length(Q.xz)-6.319,
                          length(max(abs(Q.xz-vec2(8.037,-1.451))-vec2(3.588,5.271),vec2(0.))));
      vec2 porch=vec2(dot(Q.xz,vec2(.92388,-.382683)),dot(Q.xz,vec2(.382683,.92388)));
      footprint=min(footprint,max(abs(porch.x)-2.226,abs(porch.y-8.096)-1.38));
      ao*=.714+.286*smoothstep(.02,1.44,max(Q.y,footprint));
      ao*=1.-.235*(1.-smoothstep(.014,.655,abs(Q.y-7.81)))*(1.-smoothstep(6.766,7.613,length(Q.xz)));
    }
    if(joint==2)ao*=.392+.608*smoothstep(4.964,7.052,Q.z);
    if(joint>0&&joint!=2&&id==5&&inner)ao*=.189;
    float gloss=0.;
    if(id==1){
      vec4 stone=texture2D(schist,uv*.189,-.27);
      n=safeNorm(n+vec3(stone.r-.5,.0,stone.g-.5)*.241);
      c*=.775+.339*stone.b+.113*wear.g;
      if(Q.y<1.108){
        vec2 cell=vec2(Q.x*.771+Q.z*.516,Q.y*2.174);
        cell.x+=.5*mod(floor(cell.y),2.);
        c*=.864+.206*hash21(floor(cell))-.213*joints(cell);
      }
    }
    if(id==2||id==3||id==7)gloss=id==3?.414:.671;
    if(id==5){
      gloss=.597;
      if(joint==1&&Q.y>.289){
        // Compression joints across the standing seams of the zinc shell.
        float seam=atan(Q.y,Q.z)*3.18310;
        float aa=fwidth(seam);
        c*=1.-.183*(1.-smoothstep(.004,.033+aa*.51,abs(fract(seam+.5)-.5)))*(1.-smoothstep(.071,.274,aa));
      }
    }
    if(id==8){
      vec2 tile=Q.xz*vec2(2.34,3.015);
      c*=.972-.212*joints(tile)+.099*cos(tile.y*6.283)*(1.-smoothstep(.163,.714,fwidth(tile.y)));
      c=mix(c,vec3(.809,.843,.871),.64*smoothstep(.815,.971,wear.r+n.y*.236));
    }
    if(id==10)c*=.893+.174*texture2D(fields,uv*vec2(.376,.053)).r;
    if(id==11)ao*=.579;
    float sh=joint>0?1.:surfaceLight(P,n);
    float lit=max(0.,dot(n,sun))*sh;
    float face=max(0.,dot(n,V));
    float edge=sq(1.-face);
    vec3 reflected=reflect(-V,n);
    vec3 sky=mix(vec3(.184,.212,.235),mist,smoothstep(-.152,.249,reflected.y));
    vec3 direct=keyLight*(.033+.687*lit);
    vec3 color=c*(bounce*(1.042+.261*n.y)+direct);
    if(gloss>.001){
      float shine=sat(dot(n,safeNorm(sun+V)));
      float gleam=.326*pow(shine,32.)+.751*pow(shine,186.);
      float rim=.196*edge*sunShaft(-V);
      color+=gloss*(keyLight*(gleam+rim)*sh+sky*(.081+.41*edge));
    }
    if(id==4){
      color=mix(c*.427,sky,.263+.44*edge);
      color+=vec3(.882,.544,.236)*dusk*(.134+.313*wear.r);
    }
    if(id==6){
      // Blue lens coating and the soft internal reflection of the sky.
      float radius=length(Q.xy);
      vec2 offset=Q.xy-vec2(-.217+.135*V.x,.236+.18*V.y);
      color=mix(vec3(.147,.398,.531),vec3(.031,.041,.134),smoothstep(.043,.859,radius));
      color+=vec3(.608,.801,.947)*exp(-dot(offset,offset)*14.4);
      color+=sky*(.113+.381*edge);
    }
    if(id==9){
      float beacon=Q.y>11.19&&pigment.g<.5?smoothstep(.843,.997,cos(clock*2.521)):0.;
      color+=pigment*(.489+.706*dusk+.167*rainCloud+beacon);
    }
    gl_FragColor=vec4(aerial(color*ao,P),1.);
  }
`

function readSite(data){
  const words=new DataView(data)
  if(words.getUint32(0,true)!==0x3153424f)throw Error('Missing observatory header')
  const count=words.getUint32(4,true),indices=words.getUint32(8,true)
  const [east,north,elevation,azimuth,equator,base,pitch,slot]=new Float32Array(data,12,8)
  if(44+14*count+indices*2!==data.byteLength||slot<=1.5)throw Error('Invalid observatory mesh')
  const xyz=new Float32Array(count*3),normal=new Int8Array(count*3),paint=new Uint8Array(count*4)
  const bytes=new Uint8Array(data),signed=new Int8Array(data),shorts=new Int16Array(data)
  for(let i=0,p=44;i<count;i++,p+=14){
    const j=i*3,h=i*4,o=p>>>1
    xyz[j]=shorts[o]/256;xyz[j+1]=shorts[o+2]/256;xyz[j+2]=-shorts[o+1]/256
    normal[j]=signed[p+6];normal[j+1]=signed[p+8];normal[j+2]=-signed[p+7]
    paint[h]=bytes[p+10];paint[h+1]=bytes[p+11];paint[h+2]=bytes[p+12]
    paint[h+3]=bytes[p+9]+16*bytes[p+13]
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true))
  geometry.setAttribute('finish',new T.BufferAttribute(paint,4,true))
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(data,44+14*count,indices),1))
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=1.9
  return {geometry,east,north,elevation,azimuth,equator,base,pitch}
}

export async function loadObservatory(u){
  const res=await binary('./models/osservatorio.bin')
  if(!res.ok)throw Error('Could not read the astronomical station')
  const site=readSite(await res.arrayBuffer())
  const {geometry,base,pitch,equator}=site
  const rest=new T.Vector3(Math.cos(base),Math.sin(base),equator)
  const lens=new T.Vector2(Math.cos(pitch),-Math.sin(pitch))
  const drive=new T.Vector4(rest.x,rest.y,1,0)
  const shutter={value:0}
  const material=new T.ShaderMaterial({
    name:'Aquile / bronze, zinc, glass and limestone',
    uniforms:{...u,obsRest:{value:rest},obsLens:{value:lens},obsDrive:{value:drive},obsShutter:shutter},
    side:T.DoubleSide,vertexShader:vertex,fragmentShader:common+fragment,
  })
  const root=new T.Group()
  root.name='Osservatorio delle Aquile'
  root.position.set(site.east,site.elevation,-site.north)
  root.rotation.y=site.azimuth
  root.visible=false
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Cupola e belvedere'
  root.add(mesh)
  root.updateMatrixWorld(true)
  root.matrixAutoUpdate=mesh.matrixAutoUpdate=false
  function update(d,time=0){
    root.visible=d>=17720&&d<18720
    if(!root.visible)return
    // The azimuth takes 30 s. The paired shutters and altitude drive take 15 s.
    const a=time*Math.PI/15
    const yaw=base+.292*Math.sin(a)
    const tilt=.174*Math.sin(2*a)
    drive.set(Math.cos(yaw),Math.sin(yaw),Math.cos(tilt),Math.sin(tilt))
    shutter.value=.176*(1-Math.cos(2*a))
  }
  return {root,update}
}
