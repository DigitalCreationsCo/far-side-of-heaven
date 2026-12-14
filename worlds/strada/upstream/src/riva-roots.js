// An irregular moss cushion, flared roots and a few folded rosettes.
// Every socket is taken from the road worker's existing tree placements.
// At run time the feet follow the actual soil lattice beneath each vertex.
import * as T from 'three'
import {CHUNK,LENGTH,TAU,heading,random,roadPoint,bridges,tunnels,ranges} from './route.js'
import {STRIDE} from './scatter.js'
import {signPocket} from './sign-sites.js'
import {soilGLSL} from './soil-view.js'
import {common} from './light.js'

const {cos,sin,abs,min,max,floor,hypot}=Math
const broad=[17.37,18.54,16.42,11.125,3.957]
const widthLimit=1.69,slots=80

function buttress(){
  const pos=[],uv=[],life=[],ix=[]
  const rng=random(0x5bcf2)
  function vertex(x,y,z,u,v,material,ao,tone,group){
    pos.push(x,y,z)
    uv.push(u,v)
    life.push(material,ao,tone,group)
    return pos.length/3-1
  }
  function quad(a,b,c,d){ix.push(a,b,c,b,d,c)}
  // Taper the ground skirt beneath grade on every side. Offset the
  // outer rings so the basal mound has no radial symmetry.
  const sides=13
  const centre=vertex(0,.222,0,0,0,0,.47,.77,0)
  for(let ring=0;ring<4;ring++){
    for(let i=0;i<sides;i++){
      const a=i*TAU/sides+ring*.078
      const r=[.229,.516,.801,1.043][ring]*(.813+.208*rng()+.127*cos(3*a+.574))
      const x=cos(a)*r+.069*ring,z=sin(a)*r*.876
      const h=[.189,.137,.061,-.171][ring]+.062*sin(3*a+.23*ring)+.065*(rng()-.5)
      const n=vertex(x,h,z,x,z,0,.537+.13*ring+.088*rng(),.81+.31*rng(),0)
      const m=i<sides-1?n+1:n+1-sides
      if(!ring)ix.push(centre,m,n)
      else quad(n-sides,m-sides,n,m)
    }
  }
  // Principal roots splay and dive. A fork starts just inside the
  // parent's exposed shoulder so it stays connected on a steep slope.
  function root(a,base,len,girth,sweep,group,fork=0){
    const steps=fork?4:6
    for(let j=0;j<steps;j++){
      const t=j/(steps-1),q=base+len*t
      const ang=a+sweep*(.49*sin(t*4.68)+t)+fork*t
      const width=girth*(1.-.756*t)
      const top=fork?.138*(1.-t)+.088*sin(3.4*t):
        .508*(1.-t)**3+.092+.071*sin(t*3.86)
      const h=top-.139*t**5
      for(let k=0;k<4;k++){
        const side=[-1,-.38,.29,1][k],edge=k===0||k===3
        const rise=edge?min(-.068,h-.148):h+width*(k===1?.26:.35)
        const x=cos(ang)*q-sin(ang)*side*width
        const z=sin(ang)*q+cos(ang)*side*width
        const n=vertex(x,rise,z,side*.084+.4,q*.332,1,edge?.51:.834+.139*t,.74+rng()*.181,group)
        if(k&&j)quad(n-5,n-4,n-1,n)
      }
    }
  }
  root(.18,.041,1.047,.212,.314,1)
  root(1.465,.061,.874,.141,-.175,2)
  root(2.538,.042,1.294,.188,.169,3)
  root(3.987,.087,.914,.213,-.19,4)
  root(5.113,.06,1.154,.159,.26,5)
  root(2.69,.448,.68,.092,.03,3,.329)
  root(5.314,.41,.553,.116,.13,5,-.35)

  // Each pair of blades has a raised midrib, an asymmetric tip and its
  // own color. Lower leaves curl outward along the moss.
  for(const [x,z,r,group] of [[-.397,.619,.438,6],[.51,-.293,.39,7],[-.736,-.289,.321,8]]){
    for(let k=0;k<7;k++){
      const a=k*2.399+group
      const l=r*(.628+.54*rng()),w=l*(.101+.099*rng())
      const reach=l*(.407+.523*k/7),tip=l*(1.07-.667*k/7)
      const tone=.743+.439*rng()
      function leaf(u,h,v,shade){
        return vertex(x+cos(a)*u-sin(a)*v,h,z+sin(a)*u+cos(a)*v,
          .5+v/w*.5,u/reach,2,shade,tone,group)
      }
      const foot=leaf(0,-.045,0,.365)
      const left=leaf(.47*reach,.127+.61*tip,-w,.758)
      const keel=leaf(.533*reach,.112+.603*tip,0,.651)
      const right=leaf(.476*reach,.131+.611*tip,w,.81)
      const end=leaf(reach,tip+.054,w*.27,1.)
      ix.push(foot,keel,left,foot,right,keel,left,keel,end,keel,right,end)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('life',new T.Float32BufferAttribute(life,4))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  return geo
}

// Recover the longitudinal coordinate from actual root XZ, including
// the slight lateral movement of a road triangle around a bend.
function sockets(index,packet){
  const first=index*CHUNK,points=[],p=new T.Vector3(),v=new T.Vector3()
  for(let j=0;j<packet.length;j+=STRIDE){
    const kind=packet[j+19],proxy=kind===17&&packet[j+11]>.5
    if(kind>4&&!proxy)continue
    p.fromArray(packet,j+12)
    let d=first+CHUNK*.5
    for(let i=0;i<5;i++){
      const a=heading(d)
      roadPoint(d,0,0,v)
      d+=(p.x-v.x)*sin(a)-(p.z-v.z)*cos(a)
    }
    if(d< -62||d>LENGTH||ranges(d,bridges,28)||ranges(d,tunnels,24))continue
    roadPoint(d,0,0,v)
    const a=heading(d),l=(p.x-v.x)*cos(a)+(p.z-v.z)*sin(a)
    // Keep inside the 32 m lateral coverage of the ground sampler.
    if(abs(l)<5.96||abs(l)>28.8||p.y<1)continue
    const id=proxy?floor(packet[j+7]*.25):kind
    const width=proxy?packet[j]/broad[id]:hypot(packet[j],packet[j+2])
    const rng=random(Math.round(p.x*283.43+p.z*367.723))
    const turn=rng()*TAU
    const fence=max(5.067,.1+signPocket(d,Math.sign(l)*.1,2.77,0))
    const scale=min(.543+.9*width,(abs(l)-fence-.124)/widthLimit)
    if(scale<.374)continue
    const u=scale*(.783+.217*rng()),w=scale*(.8+.2*rng())
    const h=(.636+.512*scale)*(.881+.238*rng())
    const extent=widthLimit*scale,far=21.426+3.1*rng()
    points.push(cos(turn)*u,0,-sin(turn)*u,far,
      0,h,0,rng()*TAU,sin(turn)*w,0,cos(turn)*w,id,
      p.x,p.y,p.z,.757+.336*rng(),extent)
  }
  return new Float32Array(points)
}

export class RootBeds{
  constructor(u){
    const mat=new T.ShaderMaterial({uniforms:{...u},side:T.DoubleSide,
      vertexShader:rootVertex,fragmentShader:common+soilGLSL+rootFragment})
    const mesh=new T.InstancedMesh(buttress(),mat,slots)
    mesh.layers.set(7)
    mesh.frustumCulled=false
    mesh.name='Radici • moss and root flares'
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.renderOrder=1
    mesh.count=0
    mesh.visible=false
    this.draw=mesh
    this.patches=new WeakMap()
    this.bound=new T.Sphere()
  }
  update(nature,eye,clip){
    const mesh=this.draw
    mesh.visible=false
    mesh.count=0
    if(!nature.landscape||nature.last>LENGTH+48)return
    const mid=floor(nature.last/CHUNK)
    const gain=min(1.,.616+.384*(nature.density??1))
    const attr=mesh.instanceMatrix,out=attr.array
    for(let chunk=mid-1;chunk<=mid+1;chunk++){
      if(chunk< -1||chunk*CHUNK>LENGTH)continue
      const rows=nature.landscape.get('grove',chunk)
      let sites=this.patches.get(rows)
      if(!sites){
        sites=sockets(chunk,rows)
        this.patches.set(rows,sites)
      }
      for(let i=0;i<sites.length&&mesh.count<slots;i+=17){
        const x=sites[i+12]-eye.x,z=sites[i+14]-eye.z
        const reach=sites[i+3]*gain
        if(x*x+z*z>(reach+4.4)**2)continue
        if(clip){
          this.bound.center.fromArray(sites,i+12)
          this.bound.radius=sites[i+16]+8.98
          if(!clip.intersectsSphere(this.bound))continue
        }
        const offset=mesh.count++*16
        for(let k=0;k<16;k++)out[offset+k]=sites[i+k]
        out[offset+3]=reach
      }
    }
    if(mesh.count){
      mesh.visible=true
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,mesh.count*16)
      attr.needsUpdate=true
    }
  }
}

const rootVertex=/*glsl*/`
  uniform vec3 playerPos;
  uniform sampler2D soilMap;
  uniform vec4 soilFrame;
  uniform float clock;
  attribute vec4 life;
  varying vec3 P,N;
  varying vec2 coord;
  varying vec4 tissue;
  void main(){
    vec3 anchor=instanceMatrix[3].xyz;
    float reach=instanceMatrix[0].w;
    float seed=instanceMatrix[1].w;
    float species=instanceMatrix[2].w;
    float dist=length(anchor.xz-playerPos.xz);
    float amount=1.-smoothstep(.668*reach,reach,dist);
    if(amount<.003){gl_Position=vec4(3.,3.,3.,1.);return;}
    mat3 m=mat3(instanceMatrix);
    float form=sin(life.w*3.47+seed);
    vec3 q=m*position;
    // The branch and its fork have the same seed. Shorten both in
    // unison. Give different clumps different heights and cover.
    q.xz*=1.+.117*form;
    q.y*=1.+.124*form;
    if(life.x>1.5){
      q.y*=.922+.303*form;
      q.xz+=vec2(.031,.017)*sin(seed+1.97*clock+life.w)*q.y;
    }
    vec2 xz=anchor.xz+q.xz;
    vec2 adr=(xz*soilFrame.z-soilFrame.xy+.5)*soilFrame.w;
    float ground=dot(textureLod(soilMap,adr,0.).rg,vec2(510.,1.9921875))-64.;
    // Keep the footprint pinned as distance increases. The last part
    // of the geometry retreats through the soil before CPU culling.
    P=vec3(xz.x,ground+q.y*amount-.167*(1.-amount),xz.y);
    N=m*normal;
    coord=uv+vec2(seed*.157+life.w*.239,.121*species);
    tissue=vec4(life.x,life.y,life.z*instanceMatrix[3].w,form);
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(P-cameraPosition),1.);
  }`

const rootFragment=/*glsl*/`
  uniform sampler2D bark,schist;
  varying vec3 P,N;
  varying vec2 coord;
  varying vec4 tissue;
  void main(){
    vec3 face=safeNorm(cross(dFdx(P),dFdy(P)));
    vec3 n=safeNorm(N);
    if(dot(face,n)<0.)n=-n;
    n=safeNorm(n+.619*face);
    vec4 bed=groundContact(P);
    vec3 dye=texture2D(fields,P.xz*.541+P.y*vec2(.162,.091)).rgb;
    float light=surfaceLight(P,n);
    float gleam=0.;
    vec3 base;
    if(tissue.x<.5){
      vec4 grain=texture2D(schist,P.xz*.717+P.y*vec2(.514,.129));
      float humus=smoothstep(.147,.751,dye.g*.521+grain.b*.346+.183*n.y);
      base=mix(vec3(.124,.077,.043),vec3(.143,.191,.054),humus);
      base*=.378+.853*grain.b+.341*dye.r;
      n=safeNorm(n+vec3(grain.r-.5,.0,grain.g-.5)*.81);
    }else if(tissue.x<1.5){
      vec4 flutes=texture2D(bark,coord);
      float green=smoothstep(.221,.747,.46*dye.g+.315*flutes.g+.226*n.y);
      base=mix(vec3(.226,.129,.072),vec3(.107,.141,.04),green*.81);
      base*=.476+.87*flutes.b+.187*dye.r;
      n=safeNorm(n+vec3(flutes.r-.5,.0,flutes.g-.5)*.763);
    }else{
      base=mix(vec3(.091,.186,.061),vec3(.339,.349,.117),.5+.49*tissue.w);
      base*=.716+.487*dye.g;
      gleam=.087*sunShaft(safeNorm(P-cameraPosition));
    }
    float soilShade=1.-smoothstep(.014,.232,bed.x);
    vec3 diffuse=bounce*(.672+.283*n.y)+keyLight*(.079+sat(dot(n,sun))*.733)*light;
    float dark=1.-soilShade*(.214+.19*bed.y+.114*bed.z);
    vec3 col=(diffuse*base+gleam*keyLight*light)*tissue.y*tissue.z*dark;
    gl_FragColor=vec4(aerial(col,P),1.);
  }`

