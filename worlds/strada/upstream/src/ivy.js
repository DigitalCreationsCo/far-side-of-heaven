// Passo • Edera e sassifraga
// The same four host transforms used by Nature carry stems, lobed blades
// and joint grasses. A short index buffer selects individual patches.
// The vertex data stays on the GPU for the entire drive.
import * as T from 'three'
import {binary} from './asset.js'
import {blend,forests,heading,roadPoint,smooth,terrainHeight} from './route.js'
import {common} from './light.js'
import {cuts} from './scatter.js'

const COPIES=8,HOSTS=4,MAX_TRIANGLES=17000

async function archive(){
  const resource=await binary('./models/ivy.bin')
  if(!resource.ok)throw Error('Missing Passo plants')
  let buffer=await resource.arrayBuffer()
  if(new Uint8Array(buffer)[0]===31){
    const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
    buffer=await new Response(stream).arrayBuffer()
  }
  const header=new DataView(buffer)
  if(header.getUint32(0,true)!==0x31595649)throw Error('Unknown ivy archive')
  const size=header.getUint32(4,true)
  const data=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size)))
  let offset=8+size
  function take(Type,count){
    const view=new Type(buffer,offset,count)
    offset+=view.byteLength
    return view
  }
  const g=new T.BufferGeometry()
  const n=data.vertices
  function expand(name,Type,components,normalized=false){
    const template=take(Type,n*components)
    const array=new Type(template.length*COPIES)
    for(let i=0;i<COPIES;i++)array.set(template,i*template.length)
    g.setAttribute(name,new T.BufferAttribute(array,components,normalized))
  }
  expand('position',Int16Array,3)
  expand('blade',Int16Array,3)
  expand('profile',Int8Array,4)
  expand('pigment',Uint8Array,4,true)
  expand('anatomy',Int8Array,2)
  const rig=new Uint8Array(n*COPIES)
  const triangles=take(Uint16Array,data.indices)
  if(offset!==buffer.byteLength)throw Error('Incomplete ivy archive')
  for(const [id,host] of data.hosts.entries()){
    if(host.id!==5+id||host.parts.length!==11)throw Error('Unknown ivy support')
    for(let i=0;i<COPIES;i++){
      const start=i*n+host.first
      rig.fill(id*COPIES+i,start,start+host.count)
    }
    for(const part of host.parts){
      const [first,count]=part.indices
      const segment=triangles.subarray(first,first+count)
      part.draw=Array.from({length:COPIES},(_,i)=>{
        const ids=new Uint32Array(count)
        const base=i*n
        for(let j=0;j<count;j++)ids[j]=base+segment[j]
        return ids
      })
      part.centre=part.centre.map(v=>v/data.anchor)
      part.bounds=part.bounds.map(v=>v/data.anchor)
      part.support=part.support.map(v=>v/127)
    }
  }
  g.setAttribute('ivyRig',new T.BufferAttribute(rig,1))
  g.setIndex(new T.BufferAttribute(new Uint32Array(MAX_TRIANGLES*3),1).setUsage(T.DynamicDrawUsage))
  g.setDrawRange(0,0)
  g.boundingSphere=new T.Sphere(new T.Vector3(),1.)
  return {data,geometry:g}
}


export async function loadIvy(u){
  const {data,geometry}=await archive()
  const rigs=new Float32Array(HOSTS*COPIES*16)
  const ivyUnits=new T.Vector2(1/data.anchor,1/data.offset)
  const material=new T.ShaderMaterial({
    uniforms:{...u,ivyRigs:{value:rigs},ivyUnits:{value:ivyUnits}},
    vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide
  })
  const root=new T.Group()
  root.name='Passo / growth on stone'
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Edera • saxifrage and ivy'
  mesh.frustumCulled=false
  mesh.layers.set(7)
  mesh.renderOrder=4
  root.add(mesh)
  root.visible=false

  const active=[]
  const cache=new Map()
  const project=basis()
  const used=new Uint8Array(HOSTS)
  const previousEye=new T.Vector3()
  let previousSurvey=-Infinity,previousOrbit=false,previousDensity=1,cycle=0
  const closest=(a,b)=>a.distance-b.distance
  function update(nature,d,orbit=false){
    const eye=u.eyePos.value
    const density=Math.min(1,Math.max(.7,nature.density??1))
    if(d>14960&&d<19860){
      root.visible=false
      geometry.setDrawRange(0,0)
      previousSurvey=-Infinity
      cache.clear()
      return
    }
    const around=!!orbit
    if(previousSurvey===nature.last&&previousOrbit===around&&density===previousDensity&&
       previousEye.distanceToSquared(eye)<2.689)return
    previousEye.copy(eye)
    previousSurvey=nature.last
    previousOrbit=around
    previousDensity=density
    cycle++
    active.length=0
    const a=heading(d),fx=Math.sin(a),fz=-Math.cos(a)
    for(let id=0;id<HOSTS;id++){
      const group=nature.sets[id+5],host=data.hosts[id]
      const m=group.instanceMatrix.array
      const count=group.total??group.count
      for(let j=0;j<count;j++){
        const i=j*16
        const x=m[i+12],y=m[i+13],z=m[i+14]
        const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z
        const r2=dx*dx+dy*dy+dz*dz
        if(r2>835)continue
        const ahead=dx*fx+dz*fz
        if(!around&&(ahead< -.31||Math.abs(dx*fz-dz*fx)>Math.max(0,ahead)*1.681+5.73))continue
        const key=Math.round(z*64)*2097152+Math.round(x*64)*4+id
        let rock=cache.get(key)
        if(!rock){
          const seed=Math.imul(Math.round(z*128),0x6ab7f51d)^Math.imul(Math.round(x*128),0x25ae912b)^id
          rock={frame:{},test:{},seed,id,mask:0}
          project(x,z,d,rock.frame)
          rock.mask=fit(rock,host,m,i,project,u.sun.value)
          cache.set(key,rock)
        }
        rock.seen=cycle
        if(!rock.mask||r2>(rock.reach*density+1.903)**2)continue
        rock.distance=r2
        rock.index=j
        active.push(rock)
      }
    }
    for(const [key,rock] of cache)if(rock.seen!==cycle)cache.delete(key)

    // One static copy for each simultaneously visible host of a given
    // shape. Empty patches require no indices or extra draw calls.
    used.fill(0)
    active.sort(closest)
    const index=geometry.index
    let size=0
    for(const rock of active){
      const id=rock.id,group=nature.sets[id+5]
      const copy=used[id]
      if(copy>=COPIES)continue
      const at=(id*COPIES+copy)*16
      const matrix=group.instanceMatrix.array,i=rock.index*16
      for(let j=0;j<16;j++)rigs[at+j]=matrix[i+j]
      // Nature uses the usual affine top three rows. The fourth row,
      // absent from the position multiplication, carries plant variation.
      rigs[at+3]=rock.gain
      rigs[at+7]=sample(rock.seed,24)*6.2831853
      rigs[at+11]=(.971+.206*sample(rock.seed,25))*group.instanceColor.array[rock.index*3+1]
      rigs[at+15]=rock.reach*density
      for(const part of data.hosts[id].parts){
        if(!(rock.mask&(1<<part.type)))continue
        const ids=part.draw[copy]
        if(size+ids.length>index.count)continue
        index.array.set(ids,size)
        size+=ids.length
      }
      used[id]++
    }
    geometry.setDrawRange(0,size)
    root.visible=size>0
    if(size){
      index.clearUpdateRanges()
      index.addUpdateRange(0,size)
      index.needsUpdate=true
    }
  }
  return {root,update}
}

const vertex=/*glsl*/`
  uniform mat4 ivyRigs[__COUNT__];
  uniform vec2 ivyUnits;
  uniform float clock,rain;
  attribute float ivyRig;
  attribute vec4 profile,pigment;
  attribute vec3 blade;
  attribute vec2 anatomy;
  varying vec3 P,N,C;
  varying vec4 leaf;

  void main(){
    mat4 transform=ivyRigs[int(ivyRig+.5)];
    mat3 m=mat3(transform);
    vec3 surface=transform[3].xyz;
    float phase=transform[1].w;
    float end=transform[3].w;
    float range=length(surface-cameraPosition);
    float growth=1.-smoothstep(end*.736,end,range);
    vec3 anchor=position*ivyUnits.x;
    vec3 offset=blade*(ivyUnits.y*transform[0].w*growth);
    P=m*(anchor+offset)+surface;
    vec3 scale=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
    N=normalize(m*(profile.xyz/scale));

    // The branch and all of its petioles remain pinned to their rock.
    // Flexible tips catch the same gust with a small spatial phase shift.
    float pulse=sin(dot(P.xz,vec2(.543,.813))+clock*2.613+phase);
    float wave=sin(P.y*6.28+clock*3.4-phase*.6);
    float lift=pigment.a*growth*(.0079+.0041*rain);
    P.xz+=vec2(.73*pulse+.39*wave,.511*pulse-.27*wave)*lift;
    P.y+=.397*wave*lift;
    vec2 uv0=anatomy*.01;
    float hue=sin(phase);
    vec3 tone=vec3(1.+.129*hue,1.+.037*hue,1.-.142*hue);
    C=pigment.rgb*tone*transform[2].w;
    leaf=vec4(uv0,profile.w,pigment.a);
    gl_Position=projectionMatrix*(viewMatrix*vec4(P,1.));
  }
`.replace('__COUNT__',String(HOSTS*COPIES))

const fragment=common+/*glsl*/`
  uniform float damp;
  varying vec3 P,N,C;
  varying vec4 leaf;
  void main(){
    vec3 n=normalize(N);
    vec3 view=safeNorm(cameraPosition-P);
    if(dot(view,n)<0.)n=-n;
    float kind=floor(leaf.z+.5);
    float x=abs(leaf.x),y=leaf.y;
    vec3 c=C;
    float vein=0.,gloss=.011;
    float ao=.722+.213*leaf.w;
    float edge=0.;
    if(kind==1.){
      // A pale midrib divides the folded blade. Two lateral pairs of
      // veins run out to its terminal lobes. Widen only at subpixel scale.
      float rib=min(x,min(abs(y-.646*x-.029),abs(y+.336*x-.014)));
      float fw=clamp(fwidth(rib),.002,.145);
      vein=1.-smoothstep(.007,.026+fw,rib);
      vein*=.027/(.026+fw);
      c=mix(c,vec3(.511,.593,.281),.48*vein);
      ao+=.093+.084*y;
      edge=max(x*1.516,y*.902);
      gloss=.114+.327*damp;
    }else if(kind==2.||kind==3.){
      c*=.93+.131*x;
      edge=.378*y;
      ao=.571+.46*y;
      gloss=kind==2.?.032:.144;
    }else if(kind>3.){
      ao=1.167;
    }else{
      ao=.617;
    }
    float shade=surfaceLight(P,n*.712+vec3(0.,.368,0.));
    float diff=dot(n,sun);
    float through=sunShaft(-view);
    float light=.147+.671*max(0.,diff)+.376*abs(diff)+.287*through;
    vec3 ambient=bounce*(.897+.173*n.y);
    vec3 direct=keyLight*(shade*light);
    vec3 colour=c*(ambient+direct)*ao;
    float shine=pow(max(0.,dot(n,safeNorm(view+sun))),29.);
    colour+=keyLight*(shade*(shine*gloss+.097*through*edge));
    colour+=vec3(.039,.042,.016)*vein*shade;
    gl_FragColor=vec4(aerial(colour,P),1.);
  }
`

function sample(seed,id){
  let h=seed^Math.imul(id+17,0x85157af5)
  h=Math.imul(h^(h>>>16),0x7feb352d)
  h=Math.imul(h^(h>>>15),0x846ca68b)
  return ((h^(h>>>16))>>>0)/4294967296
}

function season(d,wood){
  // Sparse growth near exposed coastlines, with a continuous retreat
  // below both snow lines. The shade under old trees favours longer vines.
  const temperate=1-smooth(13810,14910,d)+smooth(19910,20590,d)
  const banks=d<3990?.797:d<8280?.692:d<14000?.697:.451
  return temperate*Math.min(.937,banks+.238*wood)
}

function basis(){
  const centre=new T.Vector3()
  let ax=1,az=0
  return function project(x,z,seed,frame){
    let d=seed
    // Restore chainage from the host, independent of the current view.
    // A bend can place two neighbouring boulders on different headings.
    for(let i=0;i<4;i++){
      roadPoint(d,0,0,centre)
      const a=heading(d)
      ax=Math.cos(a);az=Math.sin(a)
      d+=(x-centre.x)*az-(z-centre.z)*ax
    }
    d=Math.round(d*32)/32
    roadPoint(d,0,0,centre)
    const a=heading(d)
    frame.ax=Math.cos(a)
    frame.az=Math.sin(a)
    frame.d=d
    frame.l=(x-centre.x)*frame.ax+(z-centre.z)*frame.az
    return frame
  }
}

// A patch's support box includes full blade extension at the largest
// botanical scale. Test its nearest edge against the road's cross section.
function clearEdge(part,m,i,frame,side){
  const b=part.bounds
  let l=frame.l*side
  for(let j=0;j<3;j++){
    const dx=m[i+j*4],dz=m[i+j*4+2]
    const axis=side*(dx*frame.ax+dz*frame.az)
    l+=axis*(axis>=0?b[j]:b[j+3])
  }
  return l>4.862
}

function pocketHeight(d,l){
  // Use the two actual terrain triangles beside the road. On a sharp
  // slope their join can differ from the unmeshed profile by half a metre.
  const s=Math.sign(l),a=Math.abs(l),d0=Math.floor(d*.5)*2
  let i=0
  while(i<cuts.length-2&&cuts[i+1]<a)i++
  const j=s>0?i:i+1,k=j+s
  const v=(a-cuts[j])/(cuts[k]-cuts[j]),w=(d-d0)*.5
  const b=terrainHeight(d0,s*cuts[k]),e=terrainHeight(d0+2,s*cuts[j])
  if(v+w<1)return terrainHeight(d0,s*cuts[j])*(1-v-w)+b*v+e*w
  return terrainHeight(d0+2,s*cuts[k])*(v+w-1)+b*(1-w)+e*(1-v)
}

function fit(rock,host,m,i,project,sun){
  const {frame:f,test:t,seed}=rock
  const side=Math.sign(f.l)
  const wood=blend(f.d,forests,76)
  const lush=season(f.d,wood)
  if(lush<.001||sample(seed,1)>lush)return 0
  const h2=m[i+4]**2+m[i+5]**2+m[i+6]**2
  const w2=m[i]**2+m[i+1]**2+m[i+2]**2
  const d2=m[i+8]**2+m[i+9]**2+m[i+10]**2
  if(h2<.24||w2<.144)return 0
  const tall=h2>6.36&&w2>4.
  const big=tall||h2>2.
  const radius=Math.sqrt(Math.max(w2,h2,d2))
  rock.gain=Math.min(1.21,Math.max(.45,3.051/radius))
  rock.reach=(big?23.971:21.11)+1.823*sample(seed,2)
  const x=m[i+12],y=m[i+13],z=m[i+14]
  let first=-1,second=-1,grass=-1
  let score=-1,next=-1,tuft=-1
  for(const part of host.parts){
    const j=part.type
    if(!clearEdge(part,m,i,f,side))continue
    const a=part.support
    const u=a[0]/w2,v=a[1]/h2,w=a[2]/d2
    const nx=m[i]*u+m[i+4]*v+m[i+8]*w
    const ny=m[i+1]*u+m[i+5]*v+m[i+9]*w
    const nz=m[i+2]*u+m[i+6]*v+m[i+10]*w
    const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz)
    const road=-side*(f.ax*nx+f.az*nz)*inv
    const approach=(nz*f.ax-nx*f.az)*inv
    const view=.817*road+.598*approach
    if(view<.213)continue
    const exposure=Math.max(0,(nx*sun.x+ny*sun.y+nz*sun.z)*inv)
    const p=part.centre
    const cx=x+m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]
    const cy=y+m[i+1]*p[0]+m[i+5]*p[1]+m[i+9]*p[2]
    const cz=z+m[i+2]*p[0]+m[i+6]*p[1]+m[i+10]*p[2]
    if(cy<.14)continue
    project(cx,cz,f.d,t)
    if(cy<terrainHeight(t.d,t.l)-.073)continue
    // A neighbouring bank can bury an otherwise exposed crease. Check
    // the growth point as well as the centre of its trailing foliage.
    const r=part.root
    const rx=x+m[i]*r[0]+m[i+4]*r[1]+m[i+8]*r[2]
    const ry=y+m[i+1]*r[0]+m[i+5]*r[1]+m[i+9]*r[2]
    const rz=z+m[i+2]*r[0]+m[i+6]*r[1]+m[i+10]*r[2]
    project(rx,rz,f.d,t)
    if(ry<pocketHeight(t.d,t.l)+.071)continue
    const weight=.663*sample(seed,j+5)+.484*view+.29*exposure
    if(j>=6){
      if(weight>tuft){tuft=weight;grass=j}
    }else if(weight>score){
      next=score;second=first
      score=weight;first=j
    }else if(weight>next){
      next=weight;second=j
    }
  }
  let mask=0
  if(first>=0&&(big||sample(seed,21)<.434+.082*wood))mask|=1<<first
  if(second>=0&&sample(seed,22)<(tall?.329:big?.062:.014)+.112*wood)mask|=1<<second
  if(grass>=0&&(!mask||sample(seed,23)<.377+.129*wood))mask|=1<<grass
  return mask
}
