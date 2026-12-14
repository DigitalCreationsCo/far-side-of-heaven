// Riva • Lago di Sera to Punta Stella. Three layers use the game's original
// Blender scree and foliage swatches. A fourth draw fits the tree bases
// to the relief beneath the car.
import * as T from 'three'
import {common} from './light.js'
import {soilGLSL} from './soil-view.js'
import {roadPoint} from './route.js'
import {SITE,rivaSites,shoreEnd} from './riva-sites.js'
import {RootBeds} from './riva-roots.js'
import {capacity,lowerSite} from './riva-records.js'

// Three sprays rise from a single root. Give each a different spread,
// inclination and twist so they read as a thicket from above the bank.
function branches(){
  const pos=[],uv=[],faces=[],fan=[]
  for(let i=0;i<3;i++){
    const yaw=[0,1.083,2.073][i]
    for(let j=0;j<3;j++){
      const t=[0,.449,.91][j],a=yaw+t*(i===0?-.293:.213)
      const lean=t*t*[.271,-.223,.192][i]
      const width=.5-.064*t*t
      const n=pos.length/3
      for(const s of [-1,1]){
        pos.push(s*width*Math.cos(a)+lean*Math.sin(a),t*(1.-.078*i),
          -s*width*Math.sin(a)+lean*Math.cos(a))
        uv.push(.5+.5*s,t)
        const branch=i*2.345
        fan.push(Math.cos(branch),Math.sin(branch),.584+.126*i)
      }
      if(j)faces.push(n-2,n-1,n,n-1,n+1,n)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('fan',new T.Float32BufferAttribute(fan,3))
  g.setIndex(faces)
  g.setAttribute('normal',new T.Float32BufferAttribute(pos,3))
  g.normalizeNormals()
  return g
}

const names=['Scogli • broken rock','Ginestra • lakeside brush','Ginepro • wooded slopes']
const variants=['RIVA_ROCK','RIVA_BRUSH','RIVA_TREE']
export class Riva{
  constructor(habitat,u,survey){
    this.root=new T.Group()
    this.root.name='Riva • Lago di Sera'
    this.regional=!!survey
    this.sites=survey??rivaSites()
    this.depth={value:new T.Vector2()}
    const geometry=[habitat[9],branches(),new T.PlaneGeometry(1,1).translate(0,.5,0)]
    this.meshes=geometry.map((g,i)=>{
      const material=new T.ShaderMaterial({
        uniforms:{...u,rivaDepth:this.depth},side:i===0?T.FrontSide:T.DoubleSide,
        defines:{[variants[i]]:1},vertexShader:vertex,fragmentShader:common+soilGLSL+fragment
      })
      // Preallocate only the largest contiguous viewing window. The
      // complete coast survey is immutable and shared on the CPU.
      const count=survey?capacity(this.sites[i],2200):this.sites[i].length/SITE
      const mesh=new T.InstancedMesh(g,material,count)
      mesh.name=names[i]
      mesh.layers.set(7)
      mesh.count=0
      mesh.visible=false
      mesh.frustumCulled=false
      mesh.renderOrder=i===0?0:4
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.root.add(mesh)
      return mesh
    })
    this.roots=new RootBeds(u)
    this.root.add(this.roots.draw)
    this.player=u.playerPos
    this.eye=new T.Vector3()
    this.p=new T.Vector3()
    this.bounds=new T.Sphere()
    this.frustum=new T.Frustum()
    this.previous=new T.Frustum()
    this.vp=new T.Matrix4()
    this.last=-Infinity
  }
  unchanged(){
    // At 600 m even a small turn changes the projected width of a
    // cliff. Allow proportional angular movement in the survey margin.
    for(let k=0;k<6;k++){
      const a=this.previous.planes[k],b=this.frustum.planes[k]
      if(Math.abs(a.distanceToPoint(this.eye)-b.distanceToPoint(this.eye))>4.25||
        a.normal.distanceToSquared(b.normal)>.0025)return false
    }
    return true
  }
  update(nature,all=false,force=false,camera=null){
    const {last:d,density=1}=nature
    const ahead=nature.view?.ahead??774,back=all?(nature.view?.back??467):74
    const forest=nature.view?.forest
    this.root.visible=this.regional||d<=shoreEnd+back
    if(!this.root.visible){
      this.last=-Infinity
      return
    }
    const p=this.p
    roadPoint(d,0,0,p)
    if(this.player&&p.distanceToSquared(this.player.value)<121)p.copy(this.player.value)
    if(camera)this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    if(!force&&this.last===d&&this.all===all&&this.clip===!!camera&&this.density===density&&
      this.ahead===ahead&&this.back===back&&this.forest===forest&&
      this.eye.distanceToSquared(p)<18.0625&&(!camera||this.unchanged()))return
    this.last=d
    this.all=all
    this.ahead=ahead
    this.forest=forest
    this.back=back
    this.clip=!!camera
    this.density=density
    this.eye.copy(p)
    if(camera)this.previous.copy(this.frustum)
    // A view change can happen on any frame. Leave room for the 5.5 m
    // refresh interval on either side of the drawn terrain boundaries.
    this.depth.value.set(ahead-21,back-16)
    const begin=d-back+7,end=d+ahead-12
    const near=.273+.727*density,far=.879+.121*density
    const distant=far*(ahead-21)/753,skyline=forest?forest/735:distant
    this.roots.update(nature,p,camera?this.frustum:null)
    for(let id=0;id<3;id++){
      const sites=this.sites[id],mesh=this.meshes[id]
      const attr=mesh.instanceMatrix,dst=attr.array
      let n=0
      const first=this.regional?lowerSite(sites,begin):0
      const last=this.regional?lowerSite(sites,end+.001):sites.length
      for(let k=first;k<last;k+=SITE){
        const station=sites[k+17]
        if(station<begin||station>end)continue
        const r=sites[k+3],span=r*(r>660?(id===2?skyline:distant):r>350?far:near)
        const x=sites[k+12]-p.x,z=sites[k+14]-p.z
        if(x*x+z*z>(span+4.32)**2)continue
        if(camera){
          const sphere=this.bounds
          sphere.center.fromArray(sites,k+12)
          sphere.radius=sites[k+16]+4.38+.051*sphere.center.distanceTo(p)
          if(!this.frustum.intersectsSphere(sphere))continue
        }
        for(let i=0;i<16;i++)dst[n+i]=sites[k+i]
        dst[n+3]=span
        n+=16
      }
      mesh.count=n/16
      mesh.visible=n!==0
      if(n){
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,n)
        attr.needsUpdate=true
      }
    }
  }
}

const vertex=/*glsl*/`
  uniform vec3 playerPos;
  uniform float clock,odometer;
  uniform vec2 rivaDepth;
  #ifdef RIVA_ROCK
    attribute vec4 info;
  #elif defined(RIVA_BRUSH)
    attribute vec3 fan;
  #endif
  varying vec3 P,N,tint;
  varying vec2 coord;
  varying vec2 blade;
  varying float range,coverage;
  void main(){
    vec3 anchor=instanceMatrix[3].xyz;
    mat3 m=mat3(instanceMatrix);
    float reach=instanceMatrix[0].w;
    float cell=floor(instanceMatrix[1].w);
    // Resolve the nearest period using the actual odometer. The
    // declared forward and rear ranges both stay below 1536 metres.
    float station=(fract(instanceMatrix[1].w)-.125)*4096.;
    float ahead=mod(station-odometer+1536.,3072.)-1536.;
    float hue=instanceMatrix[2].w;
    float value=instanceMatrix[3].w;
    range=length(anchor.xz-playerPos.xz);
    float edge=abs(ahead)/(ahead>0.?rivaDepth.x:rivaDepth.y);
    coverage=1.-smoothstep(.762,1.,max(edge,range/reach));
    if(coverage<.0001){gl_Position=vec4(3.,3.,3.,1.);return;}
    vec3 p;
    tint=value*vec3(hue,1.028-.028*hue,1.214-.214*hue);
    #ifdef RIVA_TREE
      vec2 dir=normalize(cameraPosition.xz-anchor.xz+vec2(.0001));
      vec2 across=vec2(dir.y,-dir.x);
      vec2 move=across*(position.x*m[0].x);
      p=vec3(move.x,position.y*m[1].y,move.y);
      N=vec3(dir.x,.02,dir.y);
      coord=(vec2(mod(cell,4.),4.-floor(cell/4.))+.0065+.987*uv)*vec2(.25,.2);
      blade=uv;
    #else
      vec3 local=position,axis=normal;
      #ifdef RIVA_BRUSH
        if(abs(cell-6.)<.1){
          // A fern tile contains a single frond. Bend its spine over the
          // edge of a bank, and stagger the pinnae around the rosette.
          float t=uv.y*1.099;
          float width=(uv.x-.5)*.443;
          float rise=t*(1.59-.49*fan.z)-t*t*(.427+.49*fan.z);
          vec2 offset=fan.xy*t*(fan.z*.792+.077*t)+vec2(-fan.y,fan.x)*width;
          local=vec3(offset.x,rise,offset.y);
          axis=vec3(fan.x*(t-.513),.822,fan.y*(t-.513));
        }
      #endif
      p=m*local;
      vec3 size=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
      N=normalize(m*(axis/size));
      #ifdef RIVA_BRUSH
        float gust=sin(dot(anchor.xz,vec2(.651,.159))+clock*1.35);
        float turn=sin(.591*p.x+1.422*p.z+anchor.y+clock*2.83);
        p.xz+=vec2(1.,.51)*(.026*gust+.0125*turn)*uv.y*uv.y;
        // A whole frond or sapling has a distinct pointed leader. Keep
        // the tip of its tile even where the meadow swatches are cropped.
        blade=vec2(uv.x,cell<6.5?min(1.,uv.y*1.098901):uv.y);
        coord=(vec2(mod(cell,4.),3.-floor(cell/4.))+.003+.994*blade)*.25;
      #else
        coord=vec2((cell+.5)/32.,position.y);
        blade=info.yz;
      #endif
    #endif
    #ifdef RIVA_ROCK
      // Keep the crest in place and let the stone settle into the
      // hillside. Its final millimetres contract below grade.
      float rise=length(vec3(m[0].y,m[1].y,m[2].y));
      p.xz*=smoothstep(.0,.591,coverage);
      p.y=p.y*coverage-.622*rise*(1.-coverage);
    #endif
    P=anchor+p;
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*((anchor-cameraPosition)+p),1.);
  }
`

const fragment=/*glsl*/`
  varying vec3 P,N,tint;
  varying vec2 coord,blade;
  varying float range,coverage;
  uniform sampler2D treeline,botany,schist,slate;
  uniform float damp;
  uniform vec2 canopySample;
  void main(){
    vec3 n=safeNorm(N);
    vec3 view=safeNorm(cameraPosition-P);
    float light=1.;
    vec3 col;
    #ifdef RIVA_ROCK
      // The joints cut obliquely to the strata, independent of how each
      // slab is rolled. This keeps the seams continuous over the scree.
      vec2 uv=vec2(.29*P.x+.536*P.z,.64*P.y+.319*P.x-.15*P.z);
      vec4 mica=texture2D(schist,uv*.61);
      vec4 split=texture2D(slate,uv*vec2(.491,.213)+(mica.rg-.5)*.064);
      vec4 bed=texture2D(fields,P.xz*.052+P.y*vec2(.028,.073));
      float heel=1.-smoothstep(-.26,.692,coord.y);
      float dampness=clamp((1.-smoothstep(0.,2.15,P.y))+.595*damp+.142*heel,0.,1.);
      float moss=smoothstep(.285,.682,.475*n.y+.339*bed.g+.275*mica.a-.145);
      float warmth=.311*bed.b+.479*split.b+.169*abs(coord.x);
      vec3 stone=mix(vec3(.217,.238,.239),vec3(.546,.463,.348),warmth);
      vec3 lichen=mix(vec3(.097,.139,.058),vec3(.323,.364,.152),bed.b);
      col=mix(stone,lichen,moss*.817);
      if(coord.x<0.){
        // A peat and moss skin follows the upper faces of the low ribs.
        // Leave the shadowed fractures underneath as bare stone.
        float cover=smoothstep(.102,.62,.411*n.y+.423*bed.b+.286*mica.b-.153);
        vec3 sod=mix(vec3(.113,.091,.058),vec3(.183,.221,.067),bed.g);
        col=mix(col*.776,sod,cover);
      }
      col*=.448+split.b*.621+mica.b*.438;
      col*=tint*(.423+.681*blade.x)*(.843+.217*blade.y);
      col*=(1.-.311*heel)*(1.-.266*dampness);
      vec3 flake=vec3(split.r-.5,mica.r-.5,split.g-.5);
      n=safeNorm(n+1.34*(flake-n*dot(n,flake)));
      if(range<74.)light=surfaceLight(P,n);
      float direct=sat(dot(n,sun));
      col*=bounce*(.747+.221*n.y)+keyLight*(.068+direct*.92)*light;
      float glint=pow(max(0.,dot(n,safeNorm(sun+view))),34.);
      col+=keyLight*(.031+.138*dampness)*glint*direct*light;
      if(P.y<.274)discard;
    #else
      #ifdef RIVA_TREE
        vec4 leaf=texture2D(treeline,coord,-.536);
        float edge=mix(.386,.287,smoothstep(92.,396.,range))+.512*canopySample.y;
        float flank=(blade.x-.5)*dot(vec2(n.z,-n.x),sun.xz);
      #else
        // Suppress streaks from very oblique fronds, whose longest
        // projected axis would otherwise sample a full row of the atlas.
        vec2 dx=dFdx(coord),dy=dFdy(coord);
        float ratio=abs(dx.x*dy.y-dx.y*dy.x)/max(1.e-10,dot(dx,dx)+dot(dy,dy));
        float oblique=1.-smoothstep(.019,.151,ratio);
        vec4 leaf=texture2D(botany,coord,-.317-.547*oblique);
        float edge=.399+.267*oblique+canopySample.y;
        float flank=dot(n,sun);
      #endif
      if(leaf.a<edge)discard;
      if(coverage<.99999){
        // Match the surrounding forest's screen-space coverage fade.
        // Tall trees hold their silhouettes through the whole transition.
        float pixel=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+canopySample.x);
        if(pixel>=coverage)discard;
      }
      float tip=smoothstep(.081,.894,blade.y);
      float shade=textureLod(fields,(P.xz+.282*P.y)*.037,2.).g;
      float sky=.26+.567*tip+.267*shade;
      float open=smoothstep(.216,.798,shade);
      float lower=(.275+.658*open)*(.242+.829*tip);
      if(range<70.){
        float nearSun=surfaceLight(P,vec3(0.,1.,0.));
        lower=mix(nearSun*(.674+.321*tip),lower,smoothstep(23.,70.,range));
      }
      float back=sunShaft(-view)*sat((leaf.g-leaf.b)*5.82);
      vec3 wrap=vec3(.369+.38*flank+.094*tip)+vec3(.584,.49,.221)*back;
      col=leaf.rgb*tint*(bounce*sky+keyLight*wrap*lower);
      col+=keyLight*.042*tip*back*lower;
    #endif
    // A tilted stone and the fronds overhanging its edges darken only
    // where they actually meet the sloped soil, even on the steep cut.
    if(range<30.){
      vec4 soil=groundContact(P);
      float contact=soil.w*(1.-smoothstep(.012,.196,soil.x));
      col*=1.-contact*(.24+.111*soil.y+.067*soil.z);
    }
    gl_FragColor=vec4(aerial(col,P),1.);
  }
`
