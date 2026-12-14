// Rocca dell'Airone. One indexed mesh, shared by the road, the mirrored
// views and the lake's separate low-frequency reflection camera.
import * as T from 'three'
import {asset,binary} from './asset.js'
import {common} from './light.js'

async function readFort() {
  const response=await binary('./models/forte.bin')
  if(!response.ok)throw Error('Could not read the island survey')
  let buffer=await response.arrayBuffer()
  if(new Uint8Array(buffer)[0]===31){
    const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
    buffer=await new Response(stream).arrayBuffer()
  }
  const header=new DataView(buffer)
  if(header.getUint32(0,true)!==0x31524f46)throw Error('Unknown island model')
  const size=header.getUint32(4,true)
  const data=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size)))
  let offset=8+size
  function take(Type,count) {
    const view=new Type(buffer,offset,count)
    offset+=view.byteLength
    return view
  }
  const {count,indexCounts,positionUnits,uvUnits}=data
  const p=take(Int16Array,count*3),xyz=new Float32Array(count*3)
  for(let i=0;i<xyz.length;i++)xyz[i]=p[i]/positionUnits
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(xyz,3))
  g.setAttribute('profile',new T.BufferAttribute(take(Int8Array,count*4),4))
  g.setAttribute('finish',new T.BufferAttribute(take(Uint8Array,count*4),4))
  g.setAttribute('course',new T.BufferAttribute(take(Int16Array,count*2),2))
  const indices=take(Uint16Array,indexCounts[2])
  g.setIndex(new T.BufferAttribute(indices,1))
  const tier=new Uint8Array(count)
  for(let i=indexCounts[0];i<indices.length;i++)tier[indices[i]]=i<indexCounts[1]?1:2
  g.setAttribute('tier',new T.BufferAttribute(tier,1))
  if(offset!==buffer.byteLength)throw Error('Invalid island stream length')
  g.computeBoundingSphere()
  g.boundingSphere.radius+=1.2
  return {geometry:g,ranges:indexCounts,site:data.site,dial:data.dial,uvScale:1/uvUnits}
}

const vertex=/*glsl*/`
  uniform float clock,dusk,uvScale;
  uniform vec2 dial;
  uniform vec4 hands;
  uniform vec3 coverage;
  attribute vec4 profile,finish;
  attribute vec2 course;
  attribute float tier;
  varying vec2 metric;
  varying vec3 P,N,ink;
  varying vec4 paint;
  void main(){
    vec3 local=position,normal0=profile.xyz/127.;
    metric=course*uvScale;
    float code=profile.w;
    if(code>63.5){
      // A soft heave and pitch about the mooring, in metres.
      code-=64.;
      float rock=.0089*sin(clock*1.178+.83)+.0036*sin(clock*1.712);
      local.y+=.047*sin(clock*1.834)+(local.x-34.84)*rock;
      local.x-=local.y*rock;
      local.z+=local.y*.0068*cos(clock*1.321);
    }
    if(code==44.){
      // Billow from the hoist, leaving the full attachment edge still.
      float q=metric.x;
      float wave=19.*q+3.1*metric.y-clock*4.12+local.y*.127;
      local.z+=q*(.387*sin(wave)+.147*sin(wave*1.92));
      local.y+=q*(.124*sin(7.*q-clock*2.6)+.041*sin(wave*2.15));
      normal0.x-=q*.36*cos(wave);
    }else if(code==22.||code==23.){
      vec2 phase=code==22.?hands.xy:hands.zw;
      mat2 spin=mat2(phase.x,-phase.y,phase.y,phase.x);
      local.xy=dial+spin*(local.xy-dial);
      normal0.xy=spin*normal0.xy;
    }
    P=(modelMatrix*vec4(local,1.)).xyz;
    N=mat3(modelMatrix)*normal0;
    float bits=finish.a;
    float day=mod(floor(bits/64.),2.);
    float evening=step(128.,bits);
    float visibility=tier<.5?coverage.x:tier<1.5?coverage.y:coverage.z;
    ink=vec3(mod(bits,64.)/63.,mix(day,evening,dusk),visibility);
    paint=vec4(finish.rgb/255.,code);
    gl_Position=projectionMatrix*(viewMatrix*vec4(P,1.));
  }
`

const fragment=/*glsl*/`
  uniform sampler2D forteMap;
  varying vec2 metric;
  varying vec3 P,N,ink;
  varying vec4 paint;
  vec4 surface(float k){
    // Measure derivatives before wrapping the four by four sheet so thin
    // edges sample the correct finish, even when a course spans a seam.
    vec2 dx=dFdx(metric),dy=dFdy(metric);
    float footprint=max(length(dx),length(dy))*372.;
    float limitGrad=min(1.,23.4/max(.001,footprint));
    float edge=clamp(footprint-3.,0.,19.8)/372.;
    vec2 local=k<8.?fract(metric):metric;
    vec2 tile=vec2(mod(k,4.),3.-floor(k*.25))*.25;
    vec2 sampleUV=tile+(6.+372.*clamp(local,edge,1.-edge))/1536.;
    return textureGrad(forteMap,sampleUV,dx*(.2421875*limitGrad),dy*(.2421875*limitGrad));
  }
  void main(){
    vec3 v=P-eyePos;
    float dist=length(v);
    vec3 dir=v/max(.01,dist);
    float code=floor(paint.w+.5);
    float k=mod(code,32.);
    vec4 texel=k<16.?surface(k):vec4(1.);
    vec2 coord=vec2(P.x-P.z*.71,P.y+(P.x+P.z)*.18);
    vec4 stain=texture2D(fields,coord*vec2(.042,.039));
    vec3 dx=dFdx(P),dy=dFdy(P);
    vec2 height=vec2(dFdx(texel.a),dFdy(texel.a));
    if(P.y<.012)discard;
    if(ink.z<.9999){
      float rank=fract(52.982*.9999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(rank>ink.z)discard;
    }
    if(k>=8.&&k<16.&&texel.a<(k<13.?.114:.321))discard;
    vec3 n=normalize(N);
    if(dot(n,dir)>.0)n=-n;
    vec3 pigment=texel.rgb*paint.rgb;
    float ao=.508+.504*ink.x;
    float visibility=ink.y;
    float low=1.-smoothstep(.064,1.922,P.y+.476*stain.y);
    vec3 glow=vec3(0.);
    float gloss=.038;
    float duskLight=smoothstep(.243,.971,dusk+.235*rainCloud);
    if(k<8.){
      if(dist<431.&&passId<.5){
        vec3 a=cross(dy,n),b=cross(n,dx);
        float det=dot(dx,a);
        vec3 grad=sign(det)*(height.x*a+height.y*b)/max(abs(det),.00001);
        n=normalize(n-grad*(k==5.?.224:.093));
      }
      float grime=smoothstep(.274,.743,stain.x+.161*stain.z-.096);
      pigment*=.842+.193*stain.y+.081*stain.w;
      if(k<4.||k==5.){
        float age=grime*(1.-smoothstep(6.,49.,P.y));
        pigment*=1.-vec3(.273,.204,.35)*age;
        pigment*=1.-vec3(.398,.308,.181)*low;
      }
      if(k==4.)pigment*=vec3(1.11,1.066,.983);
      if(k==6.)gloss=.249;
      gloss+=low*.177+rainCloud*.071;
    }else if(k<11.){
      float glass=smoothstep(.298,.607,texel.a);
      if(code>31.)glow+=vec3(1.,.624,.236)*glass*(.084+1.22*duskLight);
      gloss+=.241*glass;
    }else if(k==12.){
      glow+=pigment*vec3(.318,.229,.124)*sunShaft(dir);
    }else if(k>=13.&&k<16.){
      // Fir and ivy clusters have their own painted canopy occlusion.
      float tip=metric.y;
      ao=mix(.57,1.072,tip);
      vec3 canopy=vec3(metric.x-.5,.82*tip-.196,.146);
      n=normalize(n*.446+canopy);
      visibility=.37+.41*tip;
      glow+=keyLight*vec3(.124,.118,.043)*sunShaft(dir)*tip;
      gloss=.0;
    }else if(k==17.){
      gloss=.311;
    }else if(k==18.){
      glow=pigment*(.691+1.295*duskLight);
    }else if(k>=20.){
      gloss=.193;
      if(k>20.)glow+=pigment*(.244+.551*duskLight);
    }
    float lambert=max(0.,dot(n,sun));
    float rim=max(0.,dot(-n,sun));
    float shine=pow(max(0.,dot(reflect(dir,n),sun)),47.);
    vec3 fill=bounce*(.869+.226*n.y+.055*n.x)*ao;
    vec3 warm=vec3(.098,.073,.048)*(.227+.773*rim)*(.87+.43*dusk)*(1.-rainCloud);
    vec3 direct=keyLight*(.056+.815*lambert*visibility)*(.61+.39*ao);
    vec3 c=pigment*(fill+direct+warm*ao)+glow;
    c+=keyLight*(visibility*shine*gloss);
    // Distance extinction follows the open shore, including in its
    // reflection. A low bank of rain closes the view in storm weather.
    float haze=1.-exp(-dist*(.00059+rainCloud*.0045));
    float glint=sunShaft(dir);
    c+=vec3(1.,.721,.357)*glint*glint*(.018+.031*dusk)*(1.-rainCloud);
    gl_FragColor=vec4(mix(c,fogTint(dir),haze),1.);
  }
`

export async function loadForte(u) {
  const [kit,map]=await Promise.all([
    readFort(),
    new T.TextureLoader().loadAsync(asset('./surface/forte.webp'))
  ])
  const {site,dial,geometry,ranges,uvScale}=kit
  const root=new T.Group()
  root.name="Rocca dell'Airone"
  root.position.set(site[0],0,-site[1])
  root.rotation.y=site[2]
  root.visible=false
  const hands=new T.Vector4(1,0,1,0)
  const coverage=new T.Vector3(1,1,1)
  map.name='Rocca • masonry, shutters and planting'
  const material=new T.ShaderMaterial({
    uniforms:{...u,forteMap:{value:map},dial:{value:new T.Vector2(...dial)},uvScale:{value:uvScale},
      hands:{value:hands},coverage:{value:coverage}},
    vertexShader:vertex,fragmentShader:common+fragment,side:T.DoubleSide
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Isola / fort, terraces and harbour'
  mesh.layers.set(6)
  mesh.layers.enable(5)
  mesh.layers.enable(1)
  mesh.renderOrder=15
  root.add(mesh)
  root.updateMatrixWorld(true)
  root.matrixAutoUpdate=mesh.matrixAutoUpdate=false
  const centre=new T.Vector3(site[0],38,-site[1])
  const eye=new T.Vector3()
  const fade=(a,b,x)=>1-T.MathUtils.smoothstep(x,a,b)
  mesh.onBeforeRender=(_r,_scene,camera)=>{
    const dist=eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(centre)
    const main=camera.layers.isEnabled(7)
    const level=!main||dist>=699?0:dist>=395?1:2
    coverage.set(fade(1224,1510,dist),fade(627,699,dist),fade(328,395,dist))
    geometry.setDrawRange(0,ranges[level])
  }
  function update(d,time=0) {
    root.visible=d>=1688&&d<=4992
    if(!root.visible)return
    const minutes=(time/60+120*u.dusk.value)%720
    const angle=Math.PI*minutes/360
    hands.set(Math.cos(angle),Math.sin(angle),Math.cos(12*angle),Math.sin(12*angle))
  }
  return {root,update}
}
