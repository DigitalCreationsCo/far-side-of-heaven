import * as T from 'three'
import {binary} from './asset.js'
import {bridges,ranges} from './route.js'
import {common,skyFunctions} from './light.js'

const vertex=/*glsl*/`
  varying vec3 P,N,base;
  varying float kind;
  attribute vec4 finish;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    P=p.xyz;N=normal;
    base=finish.xyz;kind=finish.w*255.;
    if(kind>10.){
      float dx=(finish.x*255.-128.)/12.;
      p.z+=dx;
      vec2 right=normalize(vec2(cameraPosition.z-p.z,p.x-cameraPosition.x));
      p.xz+=right*dx;
      base.x=step(.0,dx);
      P=p.xyz;
    }
    gl_Position=projectionMatrix*(viewMatrix*p);
  }
`
const fragment=/*glsl*/`
  varying vec3 P,N,base;
  varying float kind;
  uniform sampler2D schist;
  uniform sampler2D botany,groves;
  vec3 slopes(vec3 n,vec3 p){
    vec2 h=p.xz+vec2(.31,-.23)*p.y;
    vec4 area=texture2D(fields,h*.00181);
    vec4 detail=texture2D(fields,h*.00837);
    vec2 bedding=vec2(p.z*.00658-p.x*.00312,p.y*.0094+p.x*.0011);
    vec4 fold=texture2D(schist,bedding+.025*area.xy+.009*detail.zw);
    float exposure=smoothstep(.273,.73,area.g+detail.a*.22-.126);
    float rock=smoothstep(.221,.594,1.-n.y+.235*(area.b-.5)+.182*(detail.b-.5));
    float meadow=smoothstep(.536,.816,area.a+detail.b*.173-.138);
    vec2 ground=vec2(-p.z+p.x*.362,p.y-p.x*.797)*.00186;
    // R direct and canopy shadow, G species, B ambient occlusion, A height.
    vec4 cover=texture2D(groves,ground,-.41);
    vec4 small=texture2D(groves,ground.yx*1.61,-.3);
    vec3 canopy=mix(vec3(.132,.178,.166),vec3(.385,.41,.178),cover.g);
    canopy=mix(canopy,vec3(.38,.337,.15),meadow*.65);
    canopy*=.68+detail.g*.432+area.b*.39;
    canopy*=.39+cover.b*.432+.54*cover.a+.255*small.b;
    float stratum=clamp(fold.b*1.44+.191*detail.a+.241*area.b,0.,1.);
    vec3 stone=mix(vec3(.217,.239,.251),vec3(.511,.482,.432),stratum);
    stone*=.485+.818*fold.b+.237*detail.r;
    vec3 normal=normalize(n+vec3(fold.r-.5,0.,fold.g-.5)*rock);
    float lit=max(.012,dot(sun,normal));
    float shade=smoothstep(.192,.683,area.r+.256*(detail.a-.5));
    vec3 ambient=bounce*(.699+.21*n.y+.142*shade);
    vec3 direct=keyLight*(.051+lit)*(.104+shade*.711);
    vec3 c=mix(canopy,stone,rock);
    c*=ambient+direct;
    c*=mix(.221+cover.r*1.33+small.r*.414,.711+.264*detail.a,rock);
    c+=vec3(.264,.229,.075)*smoothstep(.648,.919,cover.r)*cover.b*(1.-rock);
    float shore=1.-smoothstep(.02,1.237,P.y+.9*detail.r);
    return mix(c,vec3(.419,.411,.351)*(.73+.375*detail.a),shore);
  }
  vec3 paint(vec3 n,int id,vec3 dir,float dist){
    vec3 c=base;
    float direct=max(0.,dot(n,sun));
    c*=bounce*(.907+.183*n.y)+keyLight*(.02+direct*.352);
    if(id==1){
      vec2 uv=vec2(dot(P.xz,vec2(n.z,-n.x))*.288,P.y*.294);
      vec2 m=abs(fract(uv)-.5);
      float windows=(1.-smoothstep(.176,.332,m.x))*(1.-smoothstep(.23,.36,m.y));
      float seed=hash21(floor(uv));
      vec3 glass=vec3(.101,.123,.119)+.068*seed;
      float lamp=smoothstep(.42,.91,dusk)*step(.83,seed);
      glass+=vec3(1.,.616,.213)*.858*lamp;
      c=mix(c,glass,windows);
    }
    if(id==3)c*=.776+.314*max(n.y,0.);
    if(id==7)c+=vec3(1.,.61,.292)*(1.+dusk);
    if(id==5)c+=vec3(.25,.242,.204)*sunShaft(dir);
    return c;
  }
  void main(){
    if(P.y<.016)discard;
    vec3 ray=P-eyePos;
    float dist=length(ray);
    vec3 dir=ray/max(dist,.001);
    float edge=smoothstep(2720.,5854.,dist);
    if(dist>5900.)discard;
    int id=int(kind+.5);
    vec3 n=normalize(N);
    vec3 facen=normalize(cross(dFdx(P),dFdy(P)));
    if(dot(facen,n)<0.)facen=-facen;
    vec3 c;
    if(id>10){
      vec2 uv=vec2(float(id-11),.0)*.25+base.rg*.245+.0025;
      vec4 tree=texture2D(botany,uv,-.41);
      if(tree.a<.32)discard;
      c=tree.rgb*(.619+.437*base.b)*bounce*mix(.44,1.47,base.g);
    }else if(id==9)c=slopes(n,P)*(base*2.);
    else c=id==0?slopes(n,P):paint(facen,id,dir,dist);
    float peak=sunShaft(dir);
    float low=1.-smoothstep(20.,342.,P.y);
    float haze=1.-exp(-dist*(.000163+.000045*low+.000031*peak));
    vec3 misty=mix(vec3(.45,.658,.788),vec3(.646,.431,.402),dusk)+vec3(.152,.109,.081)*peak;
    float fog=texture2D(fields,P.zy*vec2(.000917,.00286)+vec2(.783+clock/2048.,0.)).y;
    float rising=smoothstep(.452,.799,fog)*.374*exp(-abs(P.y-118.)*.0124)*smoothstep(311.,1757.,dist);
    vec3 outColor=mix(c,misty,haze+rising*(1.-haze));
    outColor+=vec3(1.,.761,.372)*peak*peak*(.023+.041*dusk);
    outColor=mix(outColor,mist,rainCloud*.896*(1.-exp(-dist*.00237)));
    if(edge>0.)outColor=mix(outColor,atmosphere(dir),edge);
    gl_FragColor=vec4(outColor,1.);
  }
`

function parse(buffer,material){
  const tiles=[],view=new DataView(buffer)
  let p=0
  function uint(){const r=view.getUint32(p,true);p+=4;return r}
  const bytes=n=>{const a=new Uint8Array(buffer,p,n);p+=n;return a}
  if(uint()!==0x4f47414c)throw Error('Lake survey header missing')
  const count=uint()
  for(let i=0;i<count;i++){
    const pole=uint()|0
    const parts=uint(),list=[]
    let vertices=0,indices=0
    for(let j=0;j<parts;j++){
      const n=uint(),k=uint()
      const xyz=new Int16Array(bytes(n*6).slice().buffer)
      const normal=new Int8Array(buffer,p,n*3);p+=n*3
      const color=bytes(n*4)
      const idx=new Uint16Array(bytes(k*2).slice().buffer)
      list.push({n,k,xyz,normal,color,idx})
      vertices+=n;indices+=k
    }
    const coords=new Float32Array(vertices*3),normals=new Int8Array(vertices*3),colours=new Uint8Array(vertices*4),faces=new Uint16Array(indices)
    let v=0,f=0
    for(const {n,k,xyz,normal,color,idx} of list){
      for(let j=0;j<n*3;j++)coords[3*v+j]=xyz[j]*.125
      normals.set(normal,v*3);colours.set(color,v*4)
      for(let j=0;j<k;j++)faces[f+j]=idx[j]+v
      v+=n;f+=k
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(coords,3))
    g.setAttribute('normal',new T.BufferAttribute(normals,3,true))
    g.setAttribute('finish',new T.BufferAttribute(colours,4,true))
    g.setIndex(new T.BufferAttribute(faces,1))
    g.computeBoundingSphere()
    const m=new T.Mesh(g,material)
    m.position.set(-2048,0,-pole)
    m.name='Lago / '+pole
    m.layers.set(6)
    m.renderOrder=18
    m.updateMatrixWorld(true)
    m.matrixWorldAutoUpdate=m.matrixAutoUpdate=false
    tiles.push(m)
  }
  if(p!==buffer.byteLength)throw Error('Lake survey data is truncated')
  return tiles
}

// Silhouette refresh distance, squared. The projected chart remains
// stable between updates. The shortest interval is for passing piers.
export function reflectionBudget(d,view,around){
  const close=!!ranges(d,bridges,108)
  const crossings=close||!!ranges(d,bridges,526)
  const level=view?.probe??256
  const width=level>420?1056:level>340?884:level>285?736:level<224?392:524
  const height=Math.round(width*.51)
  return {crossings,width,height,threshold:close?(around?1.69:12.96):crossings?121:351}
}

class Basin{
  constructor(buf,u,cape){
    this.u=u
    this.material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:common+skyFunctions+fragment,side:T.DoubleSide,uniforms:u})
    const root=this.root=new T.Group()
    root.name='Shores of Lago di Sera'
    this.tiles=[...parse(buf,this.material),...parse(cape,this.material)]
    for(const tile of this.tiles)root.add(tile)
    this.target=new T.WebGLRenderTarget(524,258,{depthBuffer:true})
    this.target.texture.name='Lago / east bank reflection'
    this.cam=new T.PerspectiveCamera()
    this.cam.layers.set(6)
    this.temp=new T.Vector3()
    this.frame=0
    this.lastPos=new T.Vector3()
    this.q=new T.Quaternion()
    u.lagoMap={value:this.target.texture}
    u.lagoVP={value:new T.Matrix4()}
  }
  update(r,camera,force,all,view){
    const c=this.cam,eye=camera.position,u=this.u
    this.root.visible=all||u.under.value<.9
    if(!this.root.visible)return
    const p=camera.getWorldDirection(this.temp)
    for(const mesh of this.tiles){
      const dz=mesh.position.z-eye.z-320
      mesh.visible=(all||dz<944||p.z>-.54)&&Math.abs(dz)<6450
    }
    // A lower-frequency planar reflection is sufficient at this distance.
    // The projected UVs use the stored pass camera, even between refreshes.
    const delta=eye.distanceToSquared(this.lastPos)
    const similarity=Math.abs(camera.quaternion.dot(this.q))
    const q=reflectionBudget(u.odometer.value,view,all)
    const resize=q.width!==this.target.width||q.height!==this.target.height
    const fovChanged=Math.abs(c.fov-camera.fov-14)>1.52||Math.abs(c.aspect-camera.aspect)>.021
    if(!force&&!resize&&!fovChanged&&this.drawSpans===q.crossings&&delta<q.threshold&&similarity>.9987)return
    if(resize)this.target.setSize(q.width,q.height)
    this.drawSpans=q.crossings
    this.q.copy(camera.quaternion);this.lastPos.copy(eye)
    c.position.copy(eye);c.position.y*=-1
    c.up.set(0,1,0).applyQuaternion(camera.quaternion)
    c.up.y*=-1
    p.y*=-1
    c.lookAt(p.add(c.position))
    c.fov=camera.fov+14;c.aspect=camera.aspect;c.near=8;c.far=camera.far
    c.view=camera.view
    c.updateProjectionMatrix();c.updateMatrixWorld()
    u.lagoVP.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    r.setRenderTarget(this.target)
    const clear=r.autoClear,alpha=r.getClearAlpha(),pass=u.passId.value
    try{
      r.setClearAlpha(0)
      r.render(this.root,c)
      if(this.crossings&&q.crossings){
        // Share the depth attachment with the headland and its islands.
        // Leave the actual viaducts in the main scene graph. The reflected
        // camera clips their foundations at the waterline in bridgeFragment.
        r.autoClear=false
        c.layers.set(0)
        u.passId.value=3
        r.render(this.crossings,c)
      }
    }finally{
      r.autoClear=clear
      r.setClearAlpha(alpha)
      c.layers.set(6)
      u.passId.value=pass
    }
    this.frame++
  }
}

async function chart(name){
  const res=await binary('./models/'+name+'.bin')
  if(!res.ok)throw Error('Could not read the lake tiles')
  const data=await res.arrayBuffer()
  if(new Uint8Array(data)[0]!==31)return data
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

export async function loadBasin(u){
  const [lake,cape]=await Promise.all([chart('lago'),chart('promontorio')])
  return new Basin(lake,u,cape)
}
