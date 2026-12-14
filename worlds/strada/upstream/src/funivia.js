// Passo delle Aquile • detachable gondola. The .blend and the browser
// share one arc-length table. Nothing gets regenerated as the driver moves.
import * as T from 'three'
import {binary} from './asset.js'
import {roadPoint} from './route.js'
import {common} from './light.js'

function unpack(buffer) {
  const view=new DataView(buffer)
  if(view.getUint32(0,true)!==0x314c5141)throw Error('Unknown funivia model')
  const size=view.getUint32(4,true)
  const survey=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size)))
  let offset=8+size
  function take(Type,count){
    const data=new Type(buffer,offset,count)
    offset+=data.byteLength
    return data
  }
  survey.path=take(Float32Array,survey.samples*4)
  const parts={}
  for(const block of survey.blocks){
    const n=block.count
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(take(Float32Array,n*3),3))
    geometry.setAttribute('coat',new T.BufferAttribute(take(Int8Array,n*4),4))
    geometry.setAttribute('tint',new T.BufferAttribute(take(Uint8Array,n*4),4,true))
    geometry.setIndex(new T.BufferAttribute(take(Uint16Array,block.full),1))
    if(offset%4)offset+=2
    geometry.computeBoundingSphere()
    geometry.setDrawRange(0,block.full)
    parts[block.name]={geometry,block}
  }
  if(offset!==buffer.byteLength)throw Error('Invalid funivia stream length')
  return {survey,parts}
}

function motion(s) {
  const {path,runout,speed,stationSpeed,radius}=s
  const length=path[path.length-4]
  const ramp=2*runout/(speed+stationSpeed)
  const line=2*ramp+(length-2*runout)/speed
  const turn=Math.PI*radius/stationSpeed
  return {...s,length,ramp,line,turn,cycle:2*(line+turn)}
}

// q measures distance across the line, t is the horizontal chainage and
// h is measured relative to the first road crossing. Positive yaw turns
// the carrier left around a terminal wheel. All angles are in radians.
export function sampleCarrier(run,seconds,id,p={}) {
  const {cycle,phase,cabins,line,turn,path,radius,ramp,stationSpeed,speed,
         runout,length,supports}=run
  let u=(seconds+phase+id*cycle/cabins)%cycle
  if(u<0)u+=cycle
  const down=u>=line+turn
  if(down)u-=line+turn
  const side=down?-1:1
  let bank=0,pitch=0,wind=0
  if(u>=line){
    const theta=(u-line)*Math.PI/turn+(down?Math.PI:0)
    const start=down?0:path.length-4
    p.q=radius*Math.cos(theta)
    p.t=path[start+1]+radius*Math.sin(theta)
    p.h=path[start+2]
    p.grip=0
    p.yaw=theta
    p.speed=stationSpeed
    const blend=Math.min(1,(u-line)*1.74,(line+turn-u)*1.74)
    bank=blend*stationSpeed*stationSpeed/(9.81*radius)
  }else{
    // Friction tyres slow each carrier inside the station. The line
    // itself runs continuously, including over the curved roller trains.
    const k=Math.min(u,line-u)
    let distance=runout+(k-ramp)*speed
    p.speed=speed
    if(k<ramp){
      const a=(speed-stationSpeed)/ramp
      distance=k*(stationSpeed+.5*k*a)
      p.speed=stationSpeed+k*a
      pitch=(u>line*.5?1:-1)*.067*Math.min(1,k*1.86,(ramp-k)*1.48)
    }
    if((u>line*.5)!==down)distance=length-distance
    let lo=0,hi=path.length-4
    while(hi-lo>4){
      const i=((hi+lo)>>3)*4
      if(path[i]>distance)hi=i
      else lo=i
    }
    const f=(distance-path[lo])/(path[hi]-path[lo]),g=1-f
    p.q=radius*side
    p.t=path[lo+1]*g+path[hi+1]*f
    p.h=path[lo+2]*g+path[hi+2]*f
    p.grip=side*(path[lo+3]*g+path[hi+3]*f)
    p.yaw=down?Math.PI:0
    wind=Math.min(1,k*.17)
    // The rope pitches as it passes over a support. The hanging cabin
    // stays vertical, with a damped pendulum response after each saddle.
    for(let i=1;i<supports.length-1;i++){
      const dt=side*(p.t-supports[i].t)/speed
      if(dt>0&&dt<10) pitch+=.023*Math.sin(2.16*dt)*Math.exp(-dt*.482)
    }
  }
  p.roll=bank+wind*(.013*Math.sin(seconds*1.16+id*2.7)+.008*Math.cos(seconds*.803+p.t*.071))
  p.pitch=pitch+.008*wind*Math.cos(seconds*1.954+.851*id)
  return p
}

function carrierBatch(part,material,capacity) {
  const {geometry,block}=part
  const rig=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4)
  const colour=new T.InstancedBufferAttribute(new Uint8Array(capacity*3),3,true)
  rig.setUsage(T.DynamicDrawUsage)
  colour.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('hanger',rig)
  geometry.setAttribute('livery',colour)
  const mesh=new T.InstancedMesh(geometry,material,capacity)
  mesh.name='Aquile / '+block.name
  mesh.count=0
  mesh.frustumCulled=false
  // The scenery shadow map is cached for several frames. Excluding
  // moving carriers avoids leaving a stationary shadow of an old cabin.
  mesh.layers.set(5)
  mesh.layers.enable(1)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return {mesh,rig,colour}
}
function instance(batch,p,colour,id){
  const {mesh,rig}=batch
  const index=mesh.count++,slot=index*16
  const matrix=mesh.instanceMatrix.array
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  matrix[slot]=c
  matrix[slot+2]=-s
  matrix[slot+8]=s
  matrix[slot+10]=c
  matrix[slot+12]=p.q
  matrix[slot+13]=p.h
  matrix[slot+14]=-p.t
  rig.setXYZW(index,p.grip,p.pitch,p.roll,id+1)
  batch.colour.array.set(colour,index*3)
}
function detail(part,distance,near,medium){
  const {geometry,block}=part
  geometry.drawRange.count=distance<near?block.full:distance<medium?block.medium:block.far
}

export function readFunivia(buffer,u={}){
  const {parts,survey}=unpack(buffer)
  const run=motion(survey)
  const root=new T.Group()
  root.name='Funivia delle Aquile'
  root.position.copy(roadPoint(run.origin))
  root.rotation.y=run.yaw
  root.updateMatrix()
  root.matrixAutoUpdate=false
  root.visible=false
  const solid=new T.ShaderMaterial({
    name:'Aquile • galvanised steel, enamel and glass',uniforms:u,side:T.DoubleSide,
    vertexShader:vertex,fragmentShader:common+surface
  })
  const ropePixel={value:1/720},viewport=new T.Vector4()
  const cable=new T.ShaderMaterial({
    name:'Aquile • haul rope',uniforms:{...u,ropePixel},transparent:true,depthWrite:false,
    vertexShader:ropeVertex,fragmentShader:common+ropeSurface
  })
  const pylon=parts.pylons,summit=parts.summit,valley=parts.valley
  for(const part of [pylon,summit,valley,parts.rope]){
    const thread=part===parts.rope
    const m=part.mesh=new T.Mesh(part.geometry,thread?cable:solid)
    m.name='Aquile / '+part.block.name
    if(thread){
      m.layers.set(5)
      m.layers.enable(1)
      // The puddle, paint and driver cameras render at different resolutions.
      // Measure each target so the wire stays continuous in all three views.
      m.onBeforeRender=renderer=>{
        renderer.getCurrentViewport(viewport)
        ropePixel.value=1/Math.max(1,viewport.w)
      }
    }
    root.add(m)
  }
  const batches=['car.near','car.middle','car.far'].map(key=>{
    const batch=carrierBatch(parts[key],solid,run.cabins)
    root.add(batch.mesh)
    return batch
  })
  const cursor=new T.Vector3(),p={}
  const c=Math.cos(run.yaw),s=Math.sin(run.yaw)
  return {
    root,run,
    update(d,time=0){
      root.visible=d>run.origin-792&&d<run.origin+532
      if(!root.visible)return
      // Approximate the eye with the road centre for stable LOD choices
      // shared by the chase camera, puddle camera, mirrors and cubemap.
      roadPoint(d,0,2.1,cursor).sub(root.position)
      const x=cursor.x*c-cursor.z*s,t=-cursor.x*s-cursor.z*c,h=cursor.y
      const range=Math.hypot(x,Math.max(-25-t,t-108,0))
      detail(pylon,range,92,233)
      const upper=Math.hypot(x,t-214,h-54.8)
      detail(summit,upper,113,323)
      summit.mesh.visible=upper<678
      valley.mesh.visible=x*x+(t+488)**2+(h+336)**2<678**2
      for(const b of batches)b.mesh.count=0
      for(let i=0;i<run.cabins;i++){
        sampleCarrier(run,time,i,p)
        const r2=(p.q-x)**2+(p.t-t)**2+(p.h-h)**2
        if(r2>=669**2)continue
        const batch=r2<72*72&&batches[0].mesh.count<7?0:r2<208*208?1:2
        instance(batches[batch],p,run.colours[i%run.colours.length],i)
      }
      for(const b of batches){
        b.mesh.visible=b.mesh.count>0
        if(!b.mesh.visible)continue
        b.mesh.instanceMatrix.needsUpdate=true
        b.rig.needsUpdate=true
        b.colour.needsUpdate=true
      }
    }
  }
}

export async function loadFunivia(u){
  const response=await binary('./models/funivia.bin')
  if(!response.ok)throw Error('Missing Aquile lift model')
  const buffer=await response.arrayBuffer()
  if(new Uint8Array(buffer)[0]!==31)return readFunivia(buffer,u)
  const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
  return readFunivia(await new Response(stream).arrayBuffer(),u)
}

const vertex=/*glsl*/`
  attribute vec4 coat, tint;
  uniform float clock;
  varying vec3 P, N, Albedo, L;
  flat varying float finish, number;
  #ifdef USE_INSTANCING
    attribute vec4 hanger;
    attribute vec3 livery;
    mat2 spin(float a){
      float c=cos(a),s=sin(a);
      return mat2(c,s,-s,c);
    }
  #endif
  void main(){
    vec3 n=normalize(coat.xyz);
    finish=mod(coat.w,64.);
    number=0.;
    Albedo=tint.rgb;
    L=position;
    vec3 p=position;
    if(finish==13.||finish==14.){
      // Painted witness marks rotate on the sheaves. Circumferential
      // speed at the contact radius matches the haul rope in both lanes.
      float speed=5.85/(finish==13.?.259:3.35);
      float a=tint.a*6.283185307+speed*clock;
      Albedo=vec3(cos(a),sin(a),0.);
    }else if(finish==15.){
      float end=smoothstep(.71,4.13,-p.x);
      float phase=clock*2.824+p.x*1.418;
      p.y+=end*(.147*sin(phase)+.083*sin(clock*.933));
      p.z+=end*.182*sin(phase*.751);
    }
    #ifdef USE_INSTANCING
      number=hanger.w;
      if(finish==8.)Albedo=livery;
      if(coat.w>=64.){
        mat2 axle=spin(hanger.x);
        p.yz=axle*p.yz;
        n.yz=axle*n.yz;
      }else{
        mat2 pitch=spin(hanger.y),roll=spin(hanger.z);
        p.x-=.48;
        p.yz=pitch*p.yz;
        n.yz=pitch*n.yz;
        p.xy=roll*p.xy;
        n.xy=roll*n.xy;
        p.x+=.48;
      }
      p=(instanceMatrix*vec4(p,1.)).xyz;
      n=mat3(instanceMatrix)*n;
    #endif
    P=(modelMatrix*vec4(p,1.)).xyz;
    N=mat3(modelMatrix)*n;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`

// Camera-facing width compensation preserves subpixel wire coverage. The
// ring normal from the Blender rope supplies a radial offset, then alpha
// accounts for the projected area of the actual 68 mm diameter wire.
const ropeVertex=/*glsl*/`
  uniform float ropePixel;
  attribute vec4 coat;
  varying vec3 P,N;
  varying float coverage;
  void main(){
    vec3 n=normalize(coat.xyz);
    vec3 p=position;
    float depth=max(.01,-(modelViewMatrix*vec4(p,1.)).z);
    float radius=max(.034,2.13*depth*ropePixel/max(.42,projectionMatrix[1][1]));
    coverage=clamp(pow(.034/radius,.68),.217,1.);
    p+=n*(radius-.034);
    P=(modelMatrix*vec4(p,1.)).xyz;
    N=mat3(modelMatrix)*n;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`
const ropeSurface=/*glsl*/`
  varying vec3 P,N;
  varying float coverage;
  uniform float odometer;
  void main(){
    vec3 v=cameraPosition-P;
    float dist=length(v);
    vec3 n=safeNorm(N);
    float edge=abs(dot(n,v/max(dist,.001)));
    float a=coverage*(.368+.632*smoothstep(.13,.817,edge));
    a*=1.-smoothstep(432.,655.,dist);
    a*=smoothstep(16455.,16652.,odometer)*(1.-smoothstep(17606.,17761.,odometer));
    vec3 c=vec3(.118,.133,.137)*(bounce+keyLight*(.118+.831*sat(dot(n,sun))));
    c+=keyLight*.233*pow(sat(dot(reflect(-v/max(.001,dist),n),sun)),69.);
    gl_FragColor=vec4(aerial(c,P),a);
  }
`


// Loading the same panoramas as the sky keeps the moving glass coherent
// across time of day without a separate cube render for each carrier.
const surface=/*glsl*/`
  uniform sampler2D luce,tramonto,aretes;
  uniform float odometer;
  varying vec3 P,N,Albedo,L;
  flat varying float finish, number;

  vec3 glassSky(vec3 r){
    float u=atan(r.x,-r.z)*.15915494+.5;
    float angle=r.y*inversesqrt(max(.002,1.-r.y*r.y));
    vec2 uv=vec2(u,(asin(clamp(r.y,-.04,1.))+.045)*.618889);
    vec3 sky=mix(textureLod(luce,uv,2.).rgb,textureLod(tramonto,uv,2.).rgb,dusk);
    vec4 peak=textureLod(aretes,vec2(u+rangeShift*.15915494,(angle+.051)/.47),1.88);
    sky=mix(sky,peak.rgb*(1.-dusk*.354),peak.a*step(angle,.41));
    sky=mix(vec3(.267,.297,.257)*bounce,sky,smoothstep(-.196,.042,r.y));
    return mix(sky,mist,.663*rainCloud);
  }

  float serial(vec2 q){
    if(abs(q.x)>.205||abs(q.y)>.136)return 0.;
    int k=int(q.x<0.?floor(number*.1):mod(number,10.));
    const int glyphs[10]=int[10](63,6,91,79,102,109,125,7,127,111);
    vec2 p=vec2(q.x-sign(q.x)*.089,q.y);
    int segment;
    float distanceToStroke;
    if(abs(p.x)-.051>abs(abs(p.y)-.049)-.049){
      segment=p.x>0.?(p.y>0.?1:2):(p.y>0.?5:4);
      distanceToStroke=max(abs(abs(p.x)-.051),abs(abs(p.y)-.049)-.049);
    }else{
      segment=abs(p.y)<.049?6:(p.y>0.?0:3);
      distanceToStroke=max(min(abs(p.y),abs(abs(p.y)-.098)),abs(p.x)-.051);
    }
    if((glyphs[k]&(1<<segment))==0)return 0.;
    return 1.-smoothstep(.007,.019,distanceToStroke);
  }

  void main(){
    vec3 toCamera=cameraPosition-P;
    float dist=length(toCamera);
    float fade=smoothstep(16455.,16652.,odometer)*(1.-smoothstep(17606.,17761.,odometer));
    fade*=1.-smoothstep(449.,656.,dist);
    if(fade<1.&&fade<=hash21(floor(gl_FragCoord.xy)))discard;
    vec3 v=toCamera/max(.001,dist);
    vec3 n=safeNorm(N);
    if(dot(n,v)<0.)n=-n;
    vec3 r=reflect(-v,n);
    float grazing=pow(1.-sat(dot(v,n)),4.);
    float facing=sat(dot(n,sun));
    float vis=dist<138.?surfaceLight(P,n):1.;
    vec3 direct=keyLight*(.056+.763*facing)*vis;
    vec3 fill=ambientLight(n,P)+vec3(.049,.041,.035);
    vec3 col=Albedo;
    vec3 light=vec3(0.);
    vec2 axes=vec2(L.x+.683*L.z,L.y+.073*L.x);
    vec3 wear=texture2D(fields,axes*vec2(.242,.187)).rgb;
    float gloss=.027,shine=49.,shelter=1.;
    if(number>.5){
      // Dust on the rubber tray and contact shadow under the suspension.
      float floorShade=.66+.34*smoothstep(-4.66,-4.279,L.y);
      float armShade=1.-.313*exp2(-2.898*dot(L.xz,L.xz))*step(-2.03,L.y);
      shelter=floorShade*armShade;
    }else{
      shelter*=1.-.121*(wear.y-.31);
      // The unlit interior of the station sits deep under the pitched roof.
      float head=abs(L.z+212.64);
      float lintel=1.-smoothstep(6.6,8.923,abs(L.x));
      float side=1.-smoothstep(6.,9.2,head);
      float room=1.-smoothstep(55.8,58.4,L.y);
      shelter*=1.-.613*side*lintel*room;
    }
    if(finish==1.){
      // Zinc wash and narrow edge lights on the armature.
      col*=.887+.141*wear.z+.032*wear.x;
      gloss=.253;
      shine=78.;
      light+=bounce*(.054+.178*grazing)*smoothstep(-.13,.416,r.y);
      light+=keyLight*.066*vis*smoothstep(.945,.999,dot(sun,r));
    }else if(finish==2.||finish==8.){
      gloss=.296;
      shine=117.;
      light+=bounce*(.052+.236*grazing)*smoothstep(-.09,.61,r.y);
      if(finish==8.&&abs(L.z)>1.096&&dist<81.){
        float ink=serial(vec2(L.x*sign(L.z)-.447,L.y+4.16));
        col=mix(col,vec3(.956,.957,.932),ink);
      }
    }else if(finish==3.||finish==12.){
      gloss=.613;
      shine=136.;
      vec3 sky=glassSky(r);
      float strength=.253+.327*grazing;
      if(finish==3.){
        float edge=smoothstep(0.,.144,min(-2.237-L.y,L.y+3.683));
        float angle=max(abs(L.z)*1.13,abs(L.x));
        float interior=.521+.479*sat((-2.416-L.y)*1.573);
        float bench=1.-smoothstep(-3.42,-3.36,L.y+.166*(1.-smoothstep(.419,.773,angle)));
        col*=edge*interior;
        strength*=.66+.34*edge;
        light+=vec3(.042,.065,.069)*bench;
        light+=vec3(.861,.545,.264)*smoothstep(.45,1.,dusk)*edge*.178;
      }else{
        float blind=smoothstep(.817,.964,fract(L.y*3.13));
        col*=1.-.246*blind;
        light+=vec3(.778,.482,.256)*(.065+.48*dusk);
      }
      light+=sky*strength;
    }else if(finish==4.||finish==10.){
      vec2 course=vec2(L.x+L.z,L.y);
      if(finish==10.){
        course*=vec2(1.165,2.452);
        course.x+=.5*mod(floor(course.y),2.);
        vec2 mortar=abs(fract(course)-.5);
        float join=smoothstep(.439,.498,max(mortar.x,mortar.y));
        col*=.842+.271*hash21(floor(course))-.289*join;
      }else{
        vec2 seam=abs(fract(course*vec2(.821,1.73))-.5);
        col*=1.-.121*smoothstep(.482,.50,max(seam.x,seam.y));
      }
      col*=.775+.229*wear.z+.136*wear.y;
    }else if(finish==5.){
      float a=fract((L.x+L.z)*4.761);
      float grain=texture2D(fields,vec2((L.x+L.z)*2.481,L.y*.238)).x;
      col*=.739+.478*grain-.235*smoothstep(.871,.992,a)+.073*wear.y;
      gloss=.081;
    }else if(finish==6.){
      light+=col*(.76+.467*dusk);
    }else if(finish==7.){
      float cycle=fract(clock*.631+.007*L.z);
      float blink=smoothstep(.761,.97,cycle)*(1.-smoothstep(.973,1.,cycle));
      light+=col*(.497+1.62*blink);
    }else if(finish==11.){
      fill+=bounce*.316;
      col*=.946+.093*wear.x;
      gloss=.039;
    }else if(finish==13.){
      float r2=dot(Albedo.xy,Albedo.xy);
      col=mix(vec3(.113,.122,.128),vec3(.692,.724,.731),smoothstep(.083,.137,r2));
      float stripe=step(.31,Albedo.x)*(1.-smoothstep(.087,.156,abs(Albedo.y)));
      col=mix(col,vec3(.881,.226,.103),stripe*(1.-smoothstep(24.,65.,dist)));
      gloss=.183;
    }else if(finish==14.){
      float r2=dot(Albedo.xy,Albedo.xy);
      float ray=cos(10.*atan(Albedo.y,Albedo.x));
      float paint=max(smoothstep(.669,.739,r2),smoothstep(.814,.936,ray));
      col=mix(vec3(.104,.137,.15),vec3(.762,.151,.093),paint);
    }
    vec3 reflected=keyLight*vis*gloss*pow(sat(dot(r,sun)),shine);
    vec3 finalColour=col*(fill+direct)*shelter+light+reflected;
    gl_FragColor=vec4(aerial(finalColour,P),1.);
  }
`
