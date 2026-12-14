// STRADA • Gallerie del Passo Sera
// The artist file stores each tunnel against the same survey used for
// driving. GAL1 encodes the unrolled (lateral, station, height) vertices
// of those Blender meshes in millimetre-scale fixed point.
import * as T from 'three'
import {asset,binary} from './asset.js'
import {tunnels,roadPoint,heading,grade,bank} from './route.js'
import {common} from './light.js'
import {tunnelLampColors} from './tunnels-light.js'

// Cache a metre table per bore while decoding. Each survey is sampled by
// linear interpolation, exactly like the Blender source and the live road.
// Transform a shared position only once, regardless of split UVs or normals.
function sampleBore(a,b,origin){
  const frames=new Float64Array((b-a+33)*8)
  const p=new T.Vector3()
  for(let d=a-16,i=0;d<=b+16;d++,i+=8){
    roadPoint(d,0,0,p).sub(origin).toArray(frames,i)
    const yaw=heading(d)
    frames[i+3]=yaw
    frames[i+4]=grade(d)
    frames[i+5]=bank(d)
    frames[i+6]=Math.sin(yaw)
    frames[i+7]=Math.cos(yaw)
  }
  return frames
}
function coordinates(stream,slots){
  const raw=new Int32Array(3*slots)
  for(let j=0;j<3;j++){
    let x=0
    const base=4*slots*j
    for(let i=0;i<slots;i++){
      const n=base+i
      const delta=stream[n]|(stream[n+slots]<<8)|(stream[n+slots*2]<<16)|(stream[n+slots*3]<<24)
      raw[i*3+j]=x=(x+delta)|0
    }
  }
  return raw
}
function placePalette(raw,frames,slots){
  const buffer=new ArrayBuffer(slots*22)
  const point=new Float32Array(buffer,0,slots*3)
  const datum=new Int16Array(buffer,slots*12,slots*4)
  const tilt=new Int8Array(buffer,slots*20,slots*2)
  let min=Infinity,max=-Infinity
  for(let i=0;i<slots;i++){
    const j=i*3, l=raw[j]/1024, t=raw[j+1]/1024
    min=Math.min(min,t);max=Math.max(max,t)
    const k=Math.floor(t),f=t-k,w=1-f,b=(k+16)*8
    const a=frames[b+3]*w+frames[b+11]*f
    const slope=frames[b+4]*w+frames[b+12]*f
    const roll=frames[b+5]*w+frames[b+13]*f
    // Interpolate the unit tangent between metre samples. Even on the
    // tightest surveyed bend this changes a curb point by under 0.2 mm.
    point[j]=frames[b]*w+frames[b+8]*f+l*(frames[b+7]*w+frames[b+15]*f)
    point[j+1]=frames[b+1]*w+frames[b+9]*f+l*roll+raw[j+2]/1024
    point[j+2]=frames[b+2]*w+frames[b+10]*f+l*(frames[b+6]*w+frames[b+14]*f)
    datum[4*i]=raw[j]
    datum[4*i+1]=Math.round(t*64)
    datum[4*i+2]=raw[j+2]
    datum[4*i+3]=Math.round(a*16384)
    tilt[2*i]=Math.round(slope*768)
    tilt[2*i+1]=Math.round(roll*1536)
  }
  const gauge=new Uint32Array(buffer,slots*12,slots*2)
  const rake=new Uint16Array(buffer,slots*20,slots)
  return {point,gauge,rake,min,max}
}
function expand(block,refs){
  const n=refs.length,data=new ArrayBuffer(22*n)
  const position=new Float32Array(data,0,n*3)
  const station=new Uint32Array(data,n*12,n*2)
  const tilt=new Uint16Array(data,n*20,n)
  const {point,gauge,rake}=block
  for(let i=0,slot=0;i<n;i++){
    slot=(slot+refs[i])&65535
    const dst=i*3,src=slot*3
    position[dst]=point[src]
    position[dst+1]=point[src+1]
    position[dst+2]=point[src+2]
    station[2*i]=gauge[2*slot]
    station[2*i+1]=gauge[2*slot+1]
    tilt[i]=rake[slot]
  }
  return {position,survey:new Int16Array(data,n*12,n*4),rake:new Int8Array(data,n*20,n*2)}
}
function unpackIndices(deltas){
  const index=new Uint16Array(deltas.length)
  for(let i=0,id=0;i<deltas.length;i++)index[i]=id=(id+deltas[i])&65535
  return index
}
function unpackBlock(buffer,offset,span){
  const header=new DataView(buffer,offset,20)
  const vertexCount=header.getUint32(4,true),full=header.getUint32(8,true)
  const slots=header.getUint16(12,true),far=header.getUint16(14,true),mid=header.getUint16(16,true)
  offset+=20
  const stream=new Uint8Array(buffer,offset,12*slots)
  offset+=stream.byteLength
  const block=placePalette(coordinates(stream,slots),span.frames,slots)
  const start=span.a+block.min,end=span.a+block.max
  const box=new T.Box3().setFromArray(block.point)
  // Release the decompressed byte stream after loading, keeping only the GPU
  // buffers and the ranges that are needed to change the detail in motion.
  const normal=new Int8Array(buffer,offset,4*vertexCount).slice();offset+=normal.byteLength
  const tint=new Uint8Array(buffer,offset,4*vertexCount).slice();offset+=tint.byteLength
  const uv=new Int16Array(buffer,offset,2*vertexCount).slice();offset+=uv.byteLength
  const refs=new Uint16Array(buffer,offset,vertexCount);offset+=refs.byteLength
  const index=unpackIndices(new Uint16Array(buffer,offset,full));offset+=index.byteLength
  if(offset%4)offset+=2
  const {position,survey,rake}=expand(block,refs)
  const g=new T.BufferGeometry()
  g.setIndex(new T.BufferAttribute(index,1))
  g.setAttribute('position',new T.BufferAttribute(position,3))
  g.setAttribute('survey',new T.BufferAttribute(survey,4))
  g.setAttribute('rake',new T.BufferAttribute(rake,2))
  g.setAttribute('packedNormal',new T.BufferAttribute(normal,4))
  g.setAttribute('finish',new T.BufferAttribute(tint,4,true))
  g.setAttribute('metres',new T.BufferAttribute(uv,2))
  g.boundingBox=box.expandByScalar(.002)
  g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere())
  const mesh=new T.Mesh(g,span.material)
  mesh.name='Tunnel '+span.a+' / '+(span.blocks.length+1)
  mesh.position.copy(span.origin)
  // Draw the shell before terrain or foliage behind it.
  mesh.renderOrder=-2
  mesh.updateMatrix()
  mesh.matrixAutoUpdate=false
  span.group.add(mesh)
  span.blocks.push({start,end,far,mid,full,mesh})
  return offset
}

export function readTunnelSurvey(buffer,materials=[]){
  const root=new T.Group()
  root.name='Gallerie'
  const view=new DataView(buffer)
  if(view.getUint32(0,true)!==0x314c4147)throw Error('Unsupported tunnel survey')
  const count=view.getUint32(4,true)
  const spans=tunnels.map(([a,b],i)=>{
    const group=new T.Group()
    group.name='Galleria '+a
    group.visible=false
    root.add(group)
    const origin=roadPoint((a+b)*.5)
    return {a,b,group,origin,frames:sampleBore(a,b,origin),blocks:[],material:materials[i]}
  })
  let offset=8
  for(let i=0;i<count;i++){
    const a=view.getUint16(offset,true),b=view.getUint16(offset+2,true)
    const span=spans.find(q=>q.a===a&&q.b===b)
    if(!span)throw Error('Tunnel does not match the current road survey')
    offset=unpackBlock(buffer,offset,span)
  }
  if(offset!==buffer.byteLength)throw Error('Invalid tunnel data length')
  for(const span of spans)span.frames=null
  return {
    root,
    update(d,view,around=false){
      const ahead=view?view.ahead-42:728,back=around&&view?view.back-15:226
      const factor=view?Math.max(1,view.verge*.98):1
      for(const row of spans){
        row.group.visible=d>row.a-ahead-36&&d<row.b+back+29
        if(!row.group.visible)continue
        for(const q of row.blocks){
          const near=Math.max(q.start-d,d-q.end)
          q.mesh.visible=d>q.start-ahead&&d<q.end+back
          q.mesh.geometry.drawRange.count=near>151*factor?q.far:near>61*factor?q.mid:q.full
        }
      }
    }
  }
}

export async function loadTunnels(u){
  const [buffer,atlas]=await Promise.all([
    binary('./models/tunnels.bin').then(async response=>{
      if(!response.ok)throw Error('Tunnel survey unavailable')
      const data=await response.arrayBuffer()
      if(new Uint8Array(data)[0]!==31)return data
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
      return new Response(stream).arrayBuffer()
    }),
    new T.TextureLoader().loadAsync(asset('./surface/tunnels.webp'))
  ])
  atlas.name='Gallerie • architectural finishes and enamel signs'
  atlas.anisotropy=4
  const materials=tunnels.map(([a,b],i)=>new T.ShaderMaterial({
    name:'Galleria '+a,
    uniforms:{...u,gallerie:{value:atlas},lampTint:{value:new T.Vector3(...tunnelLampColors[i])},lengthM:{value:b-a}},
    vertexShader:vertex,fragmentShader:common+fragment,
    side:T.DoubleSide
  }))
  return readTunnelSurvey(buffer,materials)
}

const vertex=/*glsl*/`
  attribute vec4 packedNormal, finish, survey;
  attribute vec2 rake, metres;
  varying vec3 P,N,station;
  varying vec4 pigment, basis;
  varying vec2 uv0;
  flat varying float code;
  void main(){
    code=packedNormal.w;
    N=normalize(mat3(modelMatrix)*packedNormal.xyz);
    P=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
    pigment=finish;
    uv0=metres/1536.;
    station=survey.xyz/vec3(1024.,64.,1024.);
    float a=survey.w/16384.;
    basis=vec4(cos(a),sin(a),rake.x/768.,rake.y/1536.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`


const fragment=/*glsl*/`
  uniform sampler2D gallerie, chip;
  uniform vec3 lampTint, axes[6];
  uniform vec4 cars[6],crashLight;
  uniform float lengthM,lampsOn,brakePower,damp;
  varying vec3 P,N,station;
  varying vec4 pigment,basis;
  varying vec2 uv0;
  flat varying float code;
  const vec3 orange=vec3(1.,.303,.086);
  const vec3 emerald=vec3(.143,1.,.584);

  vec3 layer(float kind,vec2 du,vec2 dv){
    float cell=kind;
    vec2 p=uv0;
    if(kind<12.){
      p=fract(uv0);
    }else if(kind<24.){
      p.y=1.-(5.+(1.-p.y)*114.+mod(kind,4.)*124.)/496.;
      cell=12.+floor((kind-12.)*.25);
      du.y*=.22984;dv.y*=.22984;
    }else{
      p=vec2(4.+p.x*240.+mod(kind,2.)*248.,492.-(1.-p.y)*240.-floor((kind-24.)*.5)*248.)/496.;
      cell=15.;
      du*=.48387;dv*=.48387;
    }
    vec2 sheet=vec2(mod(cell,4.),3.-floor(cell*.25))*.25;
    vec2 uv=sheet+(p*496.+8.)/2048.;
    return textureGrad(gallerie,uv,clamp(du,-.109,.109)*.2421875,clamp(dv,-.109,.109)*.2421875).rgb;
  }
  vec3 relief(vec3 n,float h,float amp){
    vec3 dp=dFdx(P),dq=dFdy(P);
    vec3 x=cross(dq,n),y=cross(n,dp);
    float det=dot(dp,x);
    vec3 slope=dFdx(h)*x+dFdy(h)*y;
    return safeNorm(n-sign(det)*amp*slope/max(abs(det),1.e-10));
  }

  // The nearest two luminaires form a continuously overlapping pool.
  // Limit both position and falloff to the actual fixture centres so the
  // last bay does not project an imaginary light into the open valley.
  float opal(vec3 n,vec3 r,float dt){
    vec3 f=r+vec3(basis.y,basis.z,-basis.x)*dt;
    float rr=max(dot(f,f),.001);
    vec3 dir=f*inversesqrt(rr);
    float cut=1.-smoothstep(.42,7.58,abs(dt));
    float cone=.043+.957*smoothstep(.126,.806,dir.y);
    float present=step(.01,station.y+dt)*step(station.y+dt,lengthM-.01);
    return cut*cone*present*(.171+.829*sat(dot(n,dir)))*13.87/(7.3+rr);
  }

  // Reflect the two rows in wet brushed metal and glazed wall tiles.
  // The reflected ray is projected onto the banked lighting plane so
  // glints stay in the correct direction in the mirror and cubemap too.
  float lensTrace(vec3 r,float blur){
    float across=dot(r.xz,basis.xy);
    float forward=dot(r.xz,vec2(basis.y,-basis.x));
    float up=r.y-across*basis.w-forward*basis.z;
    float trip=(6.28-station.z)/max(.002,up);
    float y=station.y+trip*forward;
    float x=abs(station.x+trip*across);
    float d=abs(mod(y,8.)-4.);
    float w=.074+blur*min(31.,abs(trip));
    vec2 hit=max(vec2(0.),vec2(abs(x-2.42),d)-vec2(.132,1.128));
    float visible=step(.01,up)*step(.0,trip)*step(.0,y)*step(y,lengthM);
    return visible*exp2(-dot(hit,hit)/(w*w))/(1.+1.41*w);
  }
  // Project the closest diffuser into the viewing ray. This small, local
  // scattering halo is driven by fixture dimensions and the actual bank.
  // Capping its extent keeps the light from leaking around a bend.
  float opalHalo(vec3 view,float dist){
    float across=dot(view.xz,basis.xy);
    float forward=dot(view.xz,vec2(basis.y,-basis.x));
    float up=view.y-across*basis.w-forward*basis.z;
    float trip=(station.z-6.28)/max(.002,-up);
    float y=station.y+trip*forward;
    float x=abs(station.x+trip*across);
    float avail=step(.02,-up)*step(.0,y)*step(y,lengthM);
    avail*=1.-smoothstep(6.6,15.,abs(trip));
    vec2 d=max(vec2(0.),vec2(abs(x-2.42)-.143,abs(mod(y,8.)-4.)-1.13));
    d.y*=max(.119,-up);
    float radius=.119+.0028*min(dist,45.);
    float q=dot(d,d)/(radius*radius);
    return avail*(.194*exp2(-q)+.067*exp2(-.179*q));
  }

  vec3 vehicle(vec3 p,vec3 car,vec3 axis,float brake,float lamps){
    vec3 v=p-car;
    float t=dot(v,axis);
    float dx=abs(dot(v.xz,vec2(-axis.z,axis.x)))-.75;
    float y=v.y-.687;
    float a=max(t-.518,0.);
    float cone=smoothstep(.57,2.88,a)*(1.-smoothstep(12.,44.,a));
    float excess=max(.0,y-.167);
    float hot=cone*exp2(-sq(dx)/(.459+sq(a)*.045)-sq(excess)/(.592+.006*sq(a)));
    float red=(.069+.693*brake)/(1.31+sq(dx)+sq(y)+sq(t+2.03));
    return vec3(1.,.051,.023)*red+vec3(1.,.935,.788)*hot*(.06+.744*lamps);
  }
  vec3 runningLights(vec3 p,float dist){
    vec3 illumination=vehicle(p,playerPos,playerDir,brakePower,lampsOn);
    if(passId<.5&&dist<62.){
      for(int i=0;i<6;i++){
        vec3 delta=p-cars[i].xyz;
        if(dot(delta,delta)<1296.)illumination+=vehicle(p,cars[i].xyz,axes[i],cars[i].w,under)*.69;
      }
    }
    if(crashLight.w>0.){
      vec3 v=p-crashLight.xyz;
      illumination+=vec3(1.,.309,.047)*crashLight.w*.768/(.31+dot(v,v));
    }
    return illumination;
  }

  void main(){
    float dist=length(P);
    vec3 v=-P/max(.001,dist);
    vec3 n=safeNorm(N);
    if(dot(n,v)<0.)n=-n;
    vec3 world=P+cameraPosition;
    float kind=mod(code,32.);
    bool exterior=code>=32.;
    float t=station.y;
    float z=station.z;
    float edge=min(t,lengthM-t);
    float inBore=exterior?0.:smoothstep(-2.2,6.8,edge);
    float shelter=pigment.a;
    vec3 paint=pigment.rgb;
    vec2 dx=dFdx(uv0),dy=dFdy(uv0);
    float metal=0.;
    float gloss=.038;
    float signEdge=0.;
    vec3 emission=vec3(0.);
    if(kind<12.){
      vec3 m=layer(kind,dx,dy);
      vec3 grime=texture2D(fields,vec2(t*.038+station.x*.052,z*.062+station.x*.037)).rgb;
      float grain=texture2D(chip,vec2(t+station.x,z+.14*t-.37*station.x)*.711).b-.5;
      float runoff=smoothstep(.517,.864,grime.y+.128*(m.b-.5));
      float reliefM=.008;
      float tone=1.+1.51*(m.x-.5)+.13*grain+.107*(grime.g-.5);
      if(!exterior&&abs(station.x)>5.27&&z<3.36){
        // Salt bloom, oil film and rain tracks under the electrical tray.
        // Small variations stay in survey metres as the tunnel turns.
        float rim=exp2(-sq(z-2.65)*14.);
        float soot=smoothstep(.444,.875,grime.y+.147*grime.x);
        float ageing=.6+.271*sin(t*.0973)+.18*grime.g;
        float scar=texture2D(fields,vec2(t*.404,z*.098)).x;
        float chalk=smoothstep(.55,.771,scar+.089*grain);
        float dampWall=soot*ageing*(.051+.334*rim+.256*chalk);
        tone*=1.-dampWall-.188*rim;
        tone+=chalk*grime.r*.064;
        paint=mix(paint,vec3(.317,.244,.134),dampWall*.373);
      }
      if(kind==5.||kind==4.){
        metal=kind==5.?1.:.48;
        reliefM=.0024;
        gloss=kind==5.?.454:.253;
        if(kind==4.){
          float rust=smoothstep(.39,.91,m.z)*(.246+.646*grime.y);
          paint=mix(paint,vec3(.376,.187,.116),rust*.607);
        }
        tone*=1.-runoff*.125;
      }else if(kind==7.){
        gloss=.176;
        reliefM=.0046;
        tone*=1.-runoff*.192;
      }else if(kind==1.||kind==2.||kind==10.){
        reliefM=kind==10.?.143:.029;
        paint+=vec3(.102,.063,-.051)*(m.z-.5);
        float moss=smoothstep(.491,.818,grime.z+m.z*.214);
        if(kind==10.)paint=mix(paint,vec3(.182,.208,.093),moss*.774);
        else paint*=1.-moss*.153;
        tone*=1.-runoff*.129;
      }else if(kind==11.){
        metal=.362;gloss=.128;
        reliefM=.017;
      }else{
        tone*=1.-.199*runoff;
        if(kind==3.)gloss=.093;
        if(kind==8.)tone*=1.-.113*m.z;
      }
      float grimeLine=1.-smoothstep(.067,.81,z+.144*grime.r-.077*m.z);
      tone*=1.-.27*grimeLine;
      paint*=max(.021,tone);
      n=relief(n,m.y,reliefM*(1.-smoothstep(29.,94.,dist)));
    }else if(kind<28.){
      vec3 decal=layer(kind,dx,dy);
      paint=decal;
      if(kind<=21.)paint=pow(paint,vec3(1.328));
      if(kind<24.||kind==27.)signEdge=1.;
      if(kind==22.||kind==23.)emission=decal*(.992+.129*dusk);
      if(kind==24.)emission=decal*.218;
      if(kind==25.)emission=decal*lampTint*.242;
      if(kind==26.){
        emission=decal*vec3(.176,.13,.084);
        gloss=.258;metal=.59;
      }else gloss=.098;
    }else{
      if(kind==28.){
        vec2 uv=abs(uv0-.5);
        float rim=smoothstep(.33,.51,max(uv.x,uv.y));
        float hot=.5+.5*cos(uv.x*21.);
        emission=lampTint*(1.145+.133*hot-.316*rim)*shelter;
        emission+=vec3(.11,.092,.057)*(1.-rim);
      }else if(kind==29.)emission=paint*(.801+.229*dusk+.163*inBore);
      else if(kind==30.)emission=paint*(.383+.506*inBore+.127*dusk);
      else emission=paint*1.038;
      paint*=.177;
    }
    vec3 r=reflect(-v,n);
    float grazing=pow(1.-sat(dot(v,n)),4.);
    float shine=0.;
    vec3 day=vec3(0.);
    if(inBore<.999){
      float vis=staticShadow(world+n*.039+sun*.036);
      float facing=sat(dot(n,sun));
      day=bounce*(.867+.247*n.y+.056*n.x)+keyLight*(.134+.857*facing)*vis;
      if(exterior&&kind<10.)day+=lampTint*vec3(.102,.098,.088)*(1.-.86*vis);
      shine=pow(sat(dot(r,sun)),mix(42.,139.,metal))*vis;
      vec3 sky=mix(vec3(.092,.091,.088),bounce*1.17,smoothstep(-.12,.64,r.y));
      emission+=gloss*(keyLight*shine+sky*(.166+.534*grazing))*(1.-inBore)*shelter;
    }
    vec3 glow=vec3(0.);
    if(!exterior){
      float dt=mod(t-4.,8.);
      float offset=sign(station.x)*2.42-station.x;
      vec3 side=vec3(basis.x,basis.w,basis.y)*offset;
      side.y+=6.28-z;
      float direct=opal(n,side,-dt)+opal(n,side,8.-dt);
      float high=smoothstep(3.39,6.92,z);
      // The opaque housing cuts most of the uplight. The ceiling sees
      // broad interreflection from the walls, with a much fainter rhythm
      // than the pools cast onto the walking surface below.
      float vault=smoothstep(2.42,4.87,z);
      float upLight=(.062+.041*sq(cos(.392699082*(t-4.))))*exp2(-sq(offset)*1.13)*high;
      float ambient=.165+.073*n.y+.066*vault-.011*high;
      direct=mix(direct,.119-.074*high,vault*.937);
      float spill=exp2(-.158*max(.0,edge));
      glow=lampTint*(direct+ambient+upLight)+bounce*(.069+spill*.376);
      // Emergency exits and the intercom cabinet cast distinct soft washes
      // on their returns. Use the same rounded station grid as the mesh.
      float count=floor(lengthM/82.+.5);
      float bay=clamp(floor(t*count/lengthM),0.,count-1.);
      float target=8.*floor((bay+.5)*lengthM/count/8.+.5)-8.*sign(station.x);
      float area=exp2(-.46*sq(t-target)-.777*sq(z-2.238));
      if(abs(station.x)>3.46)glow+=area*(station.x>0.?emerald:orange)*.243;
      if(gloss>.1){
        float trace=lensTrace(r,.071-.037*metal);
        emission+=lampTint*gloss*trace*(.653+.621*grazing)*shelter;
      }
      emission+=gloss*(.063+.167*grazing)*glow;
      if(z>5.46&&dist<74.&&kind<28.){
        float halo=opalHalo(v,dist)*(1.-smoothstep(52.,74.,dist));
        emission+=lampTint*halo;
      }
    }
    vec3 irradiance=mix(day,glow,inBore);
    irradiance+=signEdge*vec3(.336);
    vec3 local=vec3(0.);
    if(dist<71.)local=runningLights(world,dist)*(1.-smoothstep(56.,71.,dist));
    vec3 color=paint*irradiance*shelter+emission;
    color+=local*(.118+.361*gloss+paint*(.693+1.12*signEdge));
    vec3 air=aerial(color,world);
    if(!exterior){
      float smoke=1.-exp2(-dist*.00237);
      vec3 haze=lampTint*(.238+.061*dusk)+bounce*.077;
      air=mix(air,mix(color,haze,smoke),inBore*(.318+.682*under));
    }
    gl_FragColor=vec4(air,1.);
  }
`
