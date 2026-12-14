// Lago di Sera towns. The authored kit and its atlas live in art/Villages.blend.
// Each street block has one draw per pass. Merge the models on demand so the
// rest of the 24 km drive never pays for a full town's detailed geometry.
import * as T from 'three'
import {asset,binary} from './asset.js'
import {towns,heading,curve,grade,bank,roadPoint,random,clamp} from './route.js'
import {common} from './light.js'

const V=T.Vector3, cm=(r,g=r,b=r)=>[r,g,b]
const STONE=1, LIMESTONE=2, COBBLES=3, IRON=7, PLATFORM=57
const lightStone=cm(.922,.928,.935), mortar=cm(.74,.736,.716), coal=cm(.115,.11,.103)
const uvScale=512, rgbaScale=220
const MAP_W=2048, MAP_H=4096, PAVING_Y=2224

function villageSurface(u,atlas,shelter){
  atlas.anisotropy=4
  atlas.name='Case di lago'
  return new T.ShaderMaterial({
    name:'Lago / painted lime, timber and masonry',
    uniforms:{...u,village:{value:atlas},shadowAtlas:{value:shelter}},
    vertexShader:`
      attribute vec4 info;
      attribute vec2 uvShelter;
      uniform float clock;
      varying vec3 P,N,Tint;
      varying vec2 repeatUV,shadeUV;
      flat varying float tile,occupied;
      varying float localLamp;
      void main(){
        shadeUV=uvShelter/vec2(16384.,32768.);
        vec3 p=position;
        N=normal;
        Tint=info.rgb/220.;
        tile=mod(info.a,64.);
        occupied=step(128.,info.a);
        repeatUV=uv/512.;
        localLamp=0.;
        if(info.a==67.){
          localLamp=info.b/255.;
          Tint.b=Tint.g;
        }else if(info.a==66.){
          float phase=clock*2.16+dot(p.xz,vec2(.457,.923));
          float edge=step(.16,repeatUV.y);
          p.z+=edge*.103*(sin(phase)+.154*sin(phase*3.1));
          p.y+=edge*.032*cos(phase*2.);
        }
        P=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*(modelViewMatrix*vec4(p,1.));
      }`,
    fragmentShader:common+`
      uniform sampler2D village,shadowAtlas,luce,tramonto;
      varying vec3 P,N,Tint;
      varying vec2 repeatUV,shadeUV;
      flat varying float tile,occupied;
      varying float localLamp;
      void main(){
        vec2 st=vec2(mod(tile,8.),7.-floor(tile*.125))*.125;
        vec2 dx=dFdx(repeatUV),dy=dFdy(repeatUV);
        // Keep derivatives continuous over tile repetitions. Tighten distant
        // samples to avoid reading the neighbouring shop signs in small mips.
        float spread=min(.065,.416*max(length(dx),length(dy)));
        vec2 f=clamp(fract(repeatUV),vec2(spread),vec2(1.-spread));
        vec2 uv0=st+(f*376.+4.)/3072.;
        vec4 im=textureGrad(village,uv0,clamp(dx,-.133,.133)*.12239583,clamp(dy,-.133,.133)*.12239583);
        vec3 n=safeNorm(N);
        vec3 V=safeNorm(cameraPosition-P);
        vec3 wall=im.rgb*(tile==14.?mix(vec3(1.),Tint,1.-im.a):Tint);
        float shelter=texture2D(shadowAtlas,shadeUV).r;
        float shade=surfaceLight(P,n);
        if(passId<.5 && tile<8.5){
          // Recover shallow relief from the masonry joints and timber grain.
          // Keep the geometric normal for the stable shadow receiver above.
          vec3 a=dFdx(P),b=dFdy(P);
          vec3 rx=cross(b,n),ry=cross(n,a);
          float det=dot(a,rx);
          float value=dot(im.rgb,vec3(.39,.5,.11));
          vec3 slope=(dFdx(value)*rx+dFdy(value)*ry)*sign(det)/max(abs(det),.0000001);
          float strength=tile==1.?.021:tile==3.?.017:tile==4.?.013:.006;
          strength*=1.-smoothstep(33.,89.,distance(cameraPosition,P));
          n=safeNorm(n-clamp(strength*slope,vec3(-.175),vec3(.175)));
        }
        float nl=sat(dot(n,sun));
        vec3 weather=texture2D(fields,P.xz*.052+P.y*vec2(.017,.113)).rgb;
        float wear=(weather.x-.5)*.177+(weather.z-.5)*.095;
        if(tile==0. && repeatUV.y<.56){
          vec3 mineral=texture2D(fields,vec2(P.x+P.z,P.y*.326)*.637).rgb;
          float waterline=repeatUV.y+.152*(mineral.r-.5)+.08*(weather.x-.5);
          float grime=1.-smoothstep(.119,.376,waterline);
          wall*=1.-grime*(.125+.173*mineral.g);
          wall+=vec3(.068,.063,.054)*grime*smoothstep(.525,.758,mineral.b);
        }
        vec3 fill=ambientLight(n,P)+vec3(.064,.046,.023)*(1.-max(0.,n.y));
        vec3 beam=keyLight*(.118+.712*nl)*shade;
        vec3 col=wall*(fill*mix(.124,1.,shelter)+beam*mix(.511,1.,shelter))*(.982+wear);
        if(tile==3.){
          float wet=smoothstep(.285,.623,weather.g*.65+weather.r*.35);
          float ground=smoothstep(.1,.77,n.y);
          col*=.842+.094*weather.z-.117*wet;
          vec3 R=reflect(-V,n);
          col+=.165*wet*ground*bounce*shade*shelter*(.55+.45*sunShaft(R));
          col+=wall*vec3(.454,.286,.121)*localLamp*dusk*shelter;
        }
        if(tile==9. || tile==10. || tile==11. || tile==15. || tile==17.){
          // Reflections are view dependent. Frames, curtain folds and display
          // shelving use the opaque portion of the atlas mask.
          vec3 R=reflect(-V,n);
          vec3 sky=bounce*smoothstep(-.32,.623,R.y)*(.251+.71*pow(1.-sat(dot(V,n)),4.));
          vec2 pano=vec2(atan(R.x,-R.z)*.15915494+.5,(asin(clamp(R.y,-.99,.99))+.045)*.619);
          vec3 glassSky=mix(texture2D(luce,pano).rgb,texture2D(tramonto,pano).rgb,dusk);
          sky+=glassSky*(.131+.217*sat(R.y))*smoothstep(-.13,.185,R.y);
          vec3 inside=vec3(.758,.436,.154)*(tile==11.?.231+.634*dusk:dusk*occupied);
          col+=(sky+inside)*(1.-im.a);
          col+=max(0.,.425-im.a)*.561*wall;
        }
        if(tile==7. || tile==20. || tile==47. || tile==62. || tile==3.){
          vec3 r=reflect(-V,n);
          float spec=pow(sat(dot(r,sun)),tile==3.?27.:65.);
          col+=spec*shade*keyLight*(tile==3.?.255:.43);
        }
        if(tile==63.)col=wall*(.753+.542*dusk);
        gl_FragColor=vec4(aerial(col,P),1.);
      }`
  })
}

// SER1 is written from Blender's evaluated triangle, vertex, and UV data.
// Position and UV are signed 16-bit fixed point, normals signed 8-bit.
async function unpack(buffer){
  const dv=new DataView(buffer),decode=new TextDecoder()
  if(decode.decode(new Uint8Array(buffer,0,4))!=='SER1')throw new Error('Unsupported village model data')
  const kit=new Map(),num=dv.getUint32(4,true)
  const shorts=new Int16Array(buffer,0,buffer.byteLength>>>1),bytes=new Uint8Array(buffer),norms=new Int8Array(buffer)
  let offset=8
  for(let i=0;i<num;i++){
    const name=decode.decode(bytes.subarray(offset,offset+32)).split('\0')[0]
    const count=dv.getUint32(offset+32,true),n=dv.getUint32(offset+36,true)
    offset+=40
    const points=new Float32Array(count*3),normal=new Int8Array(count*3),uv=new Int16Array(count*2),data=new Uint8Array(count*4)
    for(let k=0;k<count;k++,offset+=18){
      const o=offset>>>1
      points[k*3]=shorts[o]/512
      points[k*3+1]=shorts[o+1]/512
      points[k*3+2]=shorts[o+2]/512
      uv[k*2]=shorts[o+3];uv[k*2+1]=shorts[o+4]
      normal[k*3]=norms[offset+10];normal[k*3+1]=norms[offset+11];normal[k*3+2]=norms[offset+12]
      data[k*4+3]=bytes[offset+13]+128*bytes[offset+17]
      data[k*4]=bytes[offset+14];data[k*4+1]=bytes[offset+15];data[k*4+2]=bytes[offset+16]
    }
    const indices=new Uint16Array(buffer,offset,n)
    kit.set(name,{points,normal,uv,data,indices,count})
    offset+=n*2
  }
  const ao=new Uint8Array(MAP_W*MAP_H).fill(255)
  if(offset+12<buffer.byteLength&&typeof DecompressionStream!=='undefined'){
    const rows=dv.getUint32(offset+4,true),width=dv.getUint32(offset+8,true)
    if(decode.decode(bytes.subarray(offset,offset+4))!=='AOM1'||rows!==PAVING_Y||width!==MAP_W)throw new Error('Unsupported village lighting data')
    const stream=new Blob([bytes.subarray(offset+12)]).stream().pipeThrough(new DecompressionStream('deflate'))
    const baked=await new Response(stream).arrayBuffer()
    let o=0
    for(const obj of kit.values()){
      obj.shelter=new Uint16Array(baked,o,2*obj.count).slice()
      o+=obj.count*4
    }
    ao.set(new Uint8Array(baked,o))
  }
  return {kit,ao}
}

// All dimensions are local to the front entrance of the Blender object.
// The lateral axis follows the street, depth goes into the building.
const widths={
  Luna:12.15,Fiori:8.73,Albergo:16.7,Stella:11.15,Belvedere:14.12,Cicli:9.38,Sole:11.35,
  Gelato:10.61,Pane:8.91,Castello:10.28,Rocca:14.07,Libri:12.35,Alba:13.49,Rosa:9.56,
  Pineta:10.45,SanLuca:9.5,Bottega:10.28,DuePini:13.42
}
const region=[
  ['Luna','Rosa','Gelato','Belvedere','Cicli','Alba','Sole','Fiori','Pane'],
  ['DuePini','Bottega','Castello','Albergo','Sole','Rosa','Belvedere','Cicli','Fiori'],
  ['Libri','Fiori','Luna','SanLuca','Albergo','Castello','Cicli','Pane','Sole','Rosa','Bottega','Alba','Gelato','DuePini'],
  ['Stella','Cicli','Luna','Belvedere','Pineta','Castello','Fiori','Rosa','Libri'],
  ['Alba','DuePini','Libri','Pineta','Pane','Belvedere','Stella','Castello','Rosa','Fiori','Sole'],
  ['Stella','Castello','Cicli','Rocca','Pineta','Sole','Rosa','Pineta'],
  ['Rocca','Stella','Pineta','Cicli','Castello','Rosa','Stella','Pineta'],
  ['Rocca','Pineta','Castello','Stella','Cicli','Pineta'],
  ['Albergo','Bottega','Gelato','Alba','Rosa','Sole','Castello','DuePini','Luna','Libri','Pane','Belvedere'],
  ['Fiori','Belvedere','Rosa','Alba','DuePini','Pane','Luna','Sole','Gelato']
]
const closeOnly=new Set(['menu','bicycle','market','cafe','planter','bench','leaves','drain'])
const plaza=[null,{d:3361,side:1,tower:true},{d:8217,side:-1,chapel:true,tower:true},null,
  {d:10921,side:1,chapel:true},null,null,null,{d:21772,side:-1,tower:true},null]
const gateway=[null,null,8417,null,null,null,null,null,null,null]
const marketPlots=[2245,3359,8127,8318,10796,21665]
const density=[.43,.58,.72,.44,.53,.27,.25,.19,.52,.33]
const pavement=l=>.124+clamp((Math.abs(l)-4.616)*.037,0,.202)
const tintOptions=[cm(1),cm(.923,.976,.998),cm(.998,.912,.832),cm(.846,.861,.875),cm(1.034,.976,.963),cm(.961,.914,.889)]
const sideHeading=(d,side)=>heading(d)+side*Math.PI*.5

class StreetBlock {
  constructor(start,end){
    this.start=start;this.end=end
    this.center=roadPoint((start+end)*.5)
    this.items=[];this.faces=[]
    this.mesh=null;this.near=false
  }
  object(id,d,l,h,a,tone=cm(1),sx=1,sy=1,sz=1){
    const p=roadPoint(d,l,h).sub(this.center)
    const flat=id==='drain'||id==='leaves',side=Math.sign(l)
    const tx=flat?-side*(grade(d)+l*(bank(d+.5)-bank(d-.5)))/(1-l*curve(d)):0
    const ty=flat?side*bank(d)+.037:0
    this.items.push({id,p,d,l,si:Math.sin(a),co:Math.cos(a),tone,sx,sy,sz,tx,ty})
  }
  surface(a,b,c,d,slot,tone,w=1,h=1,off=0,detail=false){
    const n=c.clone().sub(a).cross(d.clone().sub(b)).normalize().multiplyScalar(127)
    this.faces.push({points:[a,b,c,d],n,slot,tone,w,h,off,detail})
  }
  *assemble(kit,near){
    let nv=0,ni=0
    const surfaces=this.faces.filter(f=>near||!f.detail)
    // Only the active approaches need curb and paving vertices. Keep the
    // full-route CPU data to plot transforms, lamp positions and cable runs.
    const deck={start:this.start,end:this.end,faces:surfaces,surface:this.surface}
    for(const side of [-1,1])yield* paving(deck,side,this)
    const parts=[]
    for(const obj of this.items){
      if(!near&&closeOnly.has(obj.id))continue
      const model=kit.get(obj.id+(near?'':'.far'))
      if(!model)throw new Error('Missing village model '+obj.id)
      parts.push([obj,model])
      nv+=model.count;ni+=model.indices.length
    }
    nv+=4*surfaces.length;ni+=6*surfaces.length
    const points=new Float32Array(nv*3),normal=new Int8Array(nv*3)
    const uv=new Int16Array(nv*2),info=new Uint8Array(nv*4),shelter=new Uint16Array(nv*2)
    const indices=nv<65536?new Uint16Array(ni):new Uint32Array(ni)
    let v=0,i=0,next=640,radius2=0
    for(const [obj,model] of parts){
      const {p,si,co,tone,sx,sy,sz,tx,ty}=obj
      const {points:xyz,normal:n,data,count,indices:idx}=model
      uv.set(model.uv,v*2)
      if(model.shelter)shelter.set(model.shelter,v*2)
      for(let j=0;j<idx.length;j++)indices[i++]=v+idx[j]
      for(let j=0;j<count;j++,v++){
        if(v>=next){next+=640;yield}
        const a=j*3,b=v*3,c=j*4,k=v*4
        const x=xyz[a]*sx,y=xyz[a+1]*sy
        points[b]=p.x+co*x+si*y
        points[b+1]=p.y+xyz[a+2]*sz+tx*x+ty*y
        points[b+2]=p.z+si*x-co*y
        radius2=Math.max(radius2,points[b]*points[b]+(points[b+1]-4)**2+points[b+2]*points[b+2])
        normal[b]=Math.round(co*n[a]+si*n[a+1])
        normal[b+1]=n[a+2]
        normal[b+2]=Math.round(si*n[a]-co*n[a+1])
        info[k]=data[c]*tone[0]
        info[k+1]=data[c+1]*tone[1]
        info[k+2]=data[c+2]*tone[2]
        info[k+3]=data[c+3]
      }
    }
    const center=this.center
    for(const f of surfaces){
      if(v>=next){next+=640;yield}
      indices[i++]=v;indices[i++]=v+1;indices[i++]=v+2
      indices[i++]=v+2;indices[i++]=v+3;indices[i++]=v
      if(f.shelter)shelter.set(f.shelter,v*2)
      for(let j=0;j<4;j++,v++){
        const p=f.points[j],b=v*3,c=v*4
        points[b]=p.x-center.x;points[b+1]=p.y-center.y;points[b+2]=p.z-center.z
        radius2=Math.max(radius2,points[b]*points[b]+(points[b+1]-4)**2+points[b+2]*points[b+2])
        normal[b]=Math.round(f.n.x);normal[b+1]=Math.round(f.n.y);normal[b+2]=Math.round(f.n.z)
        uv[v*2]=((j===1||j===2?f.w:0)+f.off)*uvScale
        uv[v*2+1]=(j>=2?f.h:0)*uvScale
        info[c]=f.tone[0]*rgbaScale;info[c+1]=f.tone[1]*rgbaScale;info[c+2]=f.tone[2]*rgbaScale
        info[c+3]=f.slot
        if(f.light){info[c+2]=Math.round(255*f.light[j]);info[c+3]=67}
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(points,3))
    g.setAttribute('normal',new T.BufferAttribute(normal,3,true))
    g.setAttribute('uv',new T.BufferAttribute(uv,2))
    g.setAttribute('info',new T.BufferAttribute(info,4))
    g.setAttribute('uvShelter',new T.BufferAttribute(shelter,2))
    g.setIndex(new T.BufferAttribute(indices,1))
    // Include the gust displacement of the pennant tips.
    g.boundingSphere=new T.Sphere(new V(0,4,0),Math.sqrt(radius2)+.152)
    return g
  }
  prepare(kit,near,deadline){
    if(!this.staging||this.staging.near!==near){
      this.staging={near,work:this.assemble(kit,near),ready:null}
    }
    const job=this.staging
    if(job.ready)return true
    do{
      const result=job.work.next()
      if(result.done){job.ready=result.value;job.work=null;return true}
    }while(performance.now()<deadline)
    return false
  }
  activate(kit,material,near,root){
    // A direct camera jump may request a block that has never been near the car.
    this.prepare(kit,near,Infinity)
    const g=this.staging.ready
    this.staging=null
    if(this.mesh){this.mesh.geometry.dispose();this.mesh.geometry=g}
    else{
      this.mesh=new T.Mesh(g,material)
      this.mesh.name='Case di lago • '+Math.round(this.start)+' m'
      this.mesh.position.copy(this.center)
      this.mesh.updateMatrix()
      this.mesh.matrixAutoUpdate=false
      root.add(this.mesh)
    }
    this.near=near
  }
  dispose(){
    if(this.staging){this.staging.ready?.dispose();this.staging=null}
    if(!this.mesh)return
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh=null;this.near=false
  }
}

function* paving(block,side,source){
  const n=Math.ceil((block.end-block.start)/2)
  const step=(block.end-block.start)/n
  for(let i=0;i<n;i++){
    if(i%4===0)yield
    const d=block.start+i*step
    function band(l0,h0,l1,h1,tile,tint,repeat=2.14,fine=false){
      const a=roadPoint(d,side*l0,h0),b=roadPoint(d+step,side*l0,h0)
      const c=roadPoint(d+step,side*l1,h1),e=roadPoint(d,side*l1,h1)
      const w=step/repeat,h=Math.hypot(l1-l0,h1-h0)/repeat
      const u=(d/repeat)%1
      if(side<0)block.surface(a,b,c,e,tile,tint,w,h,u,fine)
      else block.surface(e,c,b,a,tile,tint,w,h,u,fine)
      if(h0>.11&&h1>.11&&h0<.363&&h1<.363){
        const face=block.faces.at(-1)
        const left=side<0?l0:l1,right=side<0?l1:l0
        const paths=[d,left,d+step,left,d+step,right,d,right]
        const y=source.oy+(side>0?58:0)
        face.shelter=paths.map((v,k)=>Math.round(8*(k%2?y+2+(v-4.25)*8:source.ox+(v-block.start)*8)))
        if(tile===COBBLES){
          const lights=source.lights.filter(o=>o.l*side>0&&Math.abs(o.d-d)<11)
          if(lights.length){
            face.light=[0,2,4,6].map(k=>{
              const dx=paths[k+1]-4.617
              let sum=0
              for(const l of lights){
                const dz=l.d-paths[k]
                sum+=1/(1+(dx*dx+dz*dz)*.206)**1.644
              }
              return Math.min(1,sum)
            })
          }
        }
      }
    }
    if(side<0){
      band(4.35,-.061,4.35,.105,LIMESTONE,mortar)
      band(4.35,.105,4.616,.124,PLATFORM,lightStone,2.77)
    }
    band(4.596,.123,5.119,pavement(5.119),COBBLES,mortar)
    band(5.119,pavement(5.119),5.24,pavement(5.24),LIMESTONE,lightStone)
    band(5.24,pavement(5.24),7.38,pavement(7.38),COBBLES,lightStone)
    band(7.38,pavement(7.38),9.68,pavement(9.68),COBBLES,lightStone)
    band(9.68,pavement(9.68),9.876,pavement(9.876),LIMESTONE,mortar)
    band(9.876,pavement(9.876),11.23,pavement(11.23),COBBLES,lightStone)
    // Mortared lake edge and coping stones carry the promenade along steep banks.
    band(11.23,.319,11.23,-8.238,STONE,mortar,2.45)
    if(side<0){
      band(10.731,.319,10.731,.981,STONE,lightStone,2.37)
      band(10.703,.973,10.703,1.139,LIMESTONE,lightStone)
      band(10.703,1.139,11.27,1.139,PLATFORM,lightStone,1.81)
      band(11.27,1.139,11.27,.974,LIMESTONE,lightStone)
      band(11.23,.981,11.23,.319,STONE,lightStone,2.37)
    }
  }
}

function cap(block,d,first,s){
  function end(l0,l1,y0,y1,tone,tile,y2=y1){
    const a=roadPoint(d,s*l0,y0),b=roadPoint(d,s*l1,y0)
    const c=roadPoint(d,s*l1,y2),e=roadPoint(d,s*l0,y1)
    const w=(l1-l0)/2.15,h=(.5*(y1+y2)-y0)/2.15
    if(first===(s>0))block.surface(a,b,c,e,tile,tone,w,h)
    else block.surface(b,a,e,c,tile,tone,w,h)
  }
  end(4.616,9.876,-8.238,.124,mortar,STONE,pavement(9.876))
  end(9.876,11.23,-8.238,pavement(9.876),mortar,STONE,pavement(11.23))
  if(s<0){
    end(10.731,11.23,.311,.979,lightStone,STONE)
    end(10.703,11.27,.974,1.139,lightStone,LIMESTONE)
  }
}
function cable(block,a,b,sag,flags=false){
  const length=a.distanceTo(b),n=Math.ceil(length/1.49)
  const dir=b.clone().sub(a).normalize()
  const at=t=>{
    const v=a.clone().lerp(b,t)
    v.y-=4*t*(1-t)*sag
    return v
  }
  const up=(v,h)=>new V(v.x,v.y+h,v.z)
  const bias=dir.clone().cross(new V(0,1,0)).multiplyScalar(.013)
  for(let i=0;i<n;i++){
    const p=at(i/n),q=at((i+1)/n)
    const w=length/n
    block.surface(p,q,up(q,.022),up(p,.022),IRON,coal,w,.04)
    block.surface(q,p,up(p,.022),up(q,.022),IRON,coal,w,.04)
    block.surface(p.clone().sub(bias),q.clone().sub(bias),q.clone().add(bias),p.clone().add(bias),IRON,coal,w,.026,0,true)
  }
  if(!flags)return
  const fabric=[cm(.227,.522,.444),cm(1,.907,.718),cm(.884,.292,.195)]
  for(let j=0;j<21;j++){
    const k=(j+1)/22
    const a=at(k-.016),b=at(k+.016),e=at(k)
    e.y-=.406+.094*Math.cos(j*.466)
    e.addScaledVector(bias,5.3*Math.sin(j*1.823))
    const c=e.clone().addScaledVector(dir,.018),d=e.clone().addScaledVector(dir,-.018)
    block.surface(a,b,c,d,66,fabric[j%3],.24,.31)
    block.surface(b,a,d,c,66,fabric[j%3],.24,.31)
  }
}

// Reserve the church square, gateway and route marker before dividing plots.
// Compensate for the shorter inside arc at the BACK of the houses, so corners
// stay apart even on the two tight bends in Passo delle Aquile.
function roadside(start,end,id){
  const count=Math.ceil((end-start)/80),width=(end-start)/count
  const blocks=Array.from({length:count},(_,i)=>new StreetBlock(start+i*width,start+(i+1)*width))
  const block=d=>blocks[clamp(Math.floor((d-start)/width),0,count-1)]
  const rng=random(0x5a4a1+id*173)
  const pick=list=>list[Math.floor(rng()*list.length)]
  const church=plaza[id],gate=gateway[id]
  const neighbors=[]
  const festoon={0:2266,2:8182,4:10803,8:21664}[id]
  const beforeGate=(d,margin)=>gate&&Math.abs(gate-d)<margin
  const marker=(d,s,margin)=>s===1&&Math.abs(8000-d)<margin
  const place=(name,d,s,l,h=pavement(l),a=0,tone=cm(1),sx=1,sy=1,sz=1)=>
    block(d).object(name,d,l*s,h,sideHeading(d,s)-a,tone,sx,sy,sz)
  const tree=(d,s,l=9.11)=>{
    const size=.792+rng()*.467
    place('cypress',d,s,l,pavement(l),rng()*6,cm(.853+rng()*.264),size,size,size)
  }
  for(const s of [-1,1]){
    cap(blocks[0],start,true,s);cap(blocks.at(-1),end,false,s)
    const roofs=region[id],used=[]
    const aroundChurch=(d,margin)=>church&&church.side===s&&Math.abs(d-church.d)<margin
    let d=start+9.3
    while(d<end-10){
      const choose=roofs.filter(v=>!used.includes(v))
      const distinct=choose.filter(v=>!neighbors.some(n=>n.name===v&&Math.abs(n.d-d)<64))
      const name=pick(distinct.length?distinct:choose.length?choose:roofs)
      const span=widths[name],sx=.953+rng()*.09
      const clearance=span*.5*sx/Math.max(.69,1.-Math.max(0,curve(d)*s)*19)
      const center=d+clearance
      const edge=center+clearance
      if(edge>end-7.5)break
      if(beforeGate(center,clearance+5.33)){d=gate+5.37;continue}
      if(aroundChurch(center,clearance+17.6)){d=church.d+17.7;continue}
      const l=8.324+rng()*1.752
      const zone=Math.floor((center-start)/49)
      const leftChance=density[id]+.241*Math.sin(zone*1.19+id)
      const build=s>0?rng()>.083:rng()<leftChance
      if(build){
        const shade=pick(tintOptions)
        const sy=.943+.139*rng(),sz=.914+.148*rng()
        const gradeLift=Math.abs(grade(center))*span*.121
        place(name,center,s,l,.137+gradeLift,(rng()-.5)*.032,shade,sx,sy,sz)
        neighbors.push({name,d:center})
        used.push(name)
        if(used.length>Math.min(5,roofs.length-2))used.shift()
        if(!marker(center,s,span*.55+1.6)){
          // Furniture sits against the actual facade, leaving a clear path between it and the lamps.
          const local=x=>center-x*s/(1-s*curve(center)*l)
          const decor=(prop,x,depth,angle=0)=>{
            const p=local(x)
            place(prop,p,s,l-depth,pavement(l-depth)+.012,angle)
          }
          if(name==='Bottega'||name==='Pane'||name==='Fiori'){
            decor('market',-span*.327,1.377)
            decor('menu',span*.341,1.773,.741*s)
          }else if(name==='Luna'||name==='DuePini'||name==='Gelato'){
            decor('cafe',-span*.31,1.499,.031)
            decor('menu',span*.378,1.536,.847*s)
          }else if(name==='Cicli'){
            decor('bicycle',-2.057,.784,-.187)
            decor('bicycle',.37,.881,-.341)
          }else if(name==='Albergo'||name==='Alba'){
            decor('planter',-span*.307,1.717)
            decor('planter',span*.307,1.717)
          }else if(rng()<.543){
            decor('planter',-span*.386,.721)
          }
        }
      }else if(!marker(center,s,5)){
        if(s<0){
          const kiosk=marketPlots.some(at=>Math.abs(center-at)<3.65)
          const seat=rng()<.714
          if(seat||kiosk)place(kiosk?'kiosk':'bench',center,s,kiosk?8.766:9.23)
          else place('hortus',center,s,9.611)
          if(rng()<.493)tree(center-(kiosk||!seat?4.142:3.277),s,9.534)
          if(rng()<.311&&(kiosk||seat))place('planter',center+(kiosk?2.59:1.594),s,9.357)
        }else{
          tree(center,s,9.853)
          tree(center-2.742,s,10.051)
          place('bench',center+2.357,s,9.786)
        }
      }
      const gap=(s===1?2.19:2.86)+rng()*(id===2?2.471:4.335)
      if(build&&gap>3.64&&!beforeGate(edge,7.44)&&!marker(edge,s,4.77)&&!aroundChurch(edge,20.72)){
        tree(edge+gap*.5,s,9.197)
      }
      d=edge+gap
    }
    let previous=null
    const wireSide=s===1&&id!==1&&id!==4&&id!==8
    for(let d=start+7.82+(s<0?4.71:0);d<end-4.9;d+=21.476+rng()*4.563){
      if(beforeGate(d,4.1)||marker(d,s,3)||festoon&&[0,1,2].some(k=>Math.abs(festoon+k*9.161-d)<2.132)){
        previous=null;continue
      }
      const post=wireSide
      if(post){
        place('pole',d,s,5.638)
        if(previous&&d-previous<31&&!beforeGate((previous+d)*.5,17.4)){
          for(const y of [5.232,6.055]){
            const a=roadPoint(previous,y,pavement(5.638)+6.721)
            const b=roadPoint(d,y,pavement(5.638)+6.721)
            cable(block(d),a,b,.652)
          }
        }
        previous=d
      }else previous=null
      if(!post)place((id===0||id===2||id===4||id===8)&&Math.sin(d)>.046?'lanterna':'lamp',d,s,5.417)
    }
    const detail=random(0xb738+id*332+s)
    for(let d=start+(s>0?7:13);d<end-3;d+=21+detail()*6){
      place('drain',d,s,4.876,pavement(4.876)+.002)
      if(detail()>.124){
        const q=d+1.231+detail()*1.421
        const reach=4.972+detail()*.31
        place('leaves',q,s,reach,pavement(reach)+.004,0,cm(.709+detail()*.37),.73+detail()*.52)
      }
    }
  }
  if(church){
    const {d,side:s}=church
    if(church.chapel){
      place('Cappella',d,s,9.587,.071)
      for(const j of [-1,1])place('moor',d+j*4.716,s,6.574)
    }
    if(church.tower)place('Torre',d+(church.chapel?8.952:1.174),s,9.147,.145)
    place('basin',d-(church.chapel?8.773:4.562),s,8.225)
    place('bench',d-12.181,s,8.815)
    if(!church.chapel)place('bench',d+5.872,s,9.636)
    tree(d-14.272,s,9.71)
    tree(d+13.291,s,9.644)
    if(s===1&&!church.chapel)tree(d+10.918,s,9.492)
  }
  if(gate){
    block(gate).object('Porta',gate,0,.117,heading(gate))
    for(const s of [-1,1])for(const j of [-1,1])place('moor',gate+j*3.186,s,5.612)
  }
  if(festoon){
    for(let i=0;i<3;i++){
      const d=festoon+i*9.161
      for(const s of [-1,1])place('pole',d,s,5.97)
      cable(block(d),roadPoint(d,-5.97,6.719+pavement(5.97)),roadPoint(d,5.97,6.719+pavement(5.97)),.687,true)
    }
  }
  return blocks
}

export async function loadVillages(u,renderer){
  const [buffer,atlas]=await Promise.all([
    binary('./models/villages.bin').then(r=>{
      if(!r.ok)throw new Error('Village models unavailable')
      return r.arrayBuffer()
    }),new T.TextureLoader().loadAsync(asset('./surface/villages.webp'))
  ])
  const {kit,ao}=await unpack(buffer)
  const blocks=towns.flatMap(([a,b],i)=>roadside(a,b,i))
  const shelter=streetShadows(blocks,ao)
  const plots=[]
  for(const block of blocks)for(const obj of block.items){
    const width=widths[obj.id]||{Torre:4.315,Cappella:11.647}[obj.id]
    if(width)plots.push({d:obj.d,l:obj.l,width:width*obj.sx,depth:7.08*obj.sz})
  }
  const material=villageSurface(u,atlas,shelter)
  renderer?.initTexture(atlas);renderer?.initTexture(shelter)
  const root=new T.Group()
  root.name='Case di lago'
  let last=-Infinity,warming=false
  function update(d){
    if(!warming&&Math.abs(d-last)<.71)return
    last=d
    const sight=clamp(u.sight.value,350,1420)
    let next=null,lod=false,need=Infinity
    for(const b of blocks){
      const behind=d-b.end
      const dist=Math.max(b.start-d,behind)
      if(dist>sight+171||behind>317){b.dispose();continue}
      const near=dist<109||(b.near&&dist<206)
      const visible=dist<sight&&behind<206
      if(visible&&(!b.mesh||b.near!==near))b.activate(kit,material,near,root)
      if(b.mesh)b.mesh.visible=visible
      // Only assemble one future block at a time. This leaves 100 m of
      // lead-in for high detail and 170 m for the coarse silhouette.
      const wanted=b.mesh?(!b.near&&dist<226&&b.start>d):true
      if(!wanted||b.staging?.ready)continue
      const due=dist-(b.mesh?109:behind>0?206:sight)
      if(due<need){next=b;need=due;lod=!!b.mesh}
    }
    warming=!!next
    if(next)next.prepare(kit,lod,performance.now()+.46)
  }
  function dispose(){
    for(const b of blocks)b.dispose()
    material.dispose();atlas.dispose();shelter.dispose();kit.clear();root.removeFromParent()
  }
  return {root,update,dispose,plots}
}

// Orthographic footprints on the two cobbled walks. They live at 8 texels/m
// in the unused bottom rows of the R8 wall atlas. Their shadowing remains in
// place during probe, mirror and main passes without extra scene objects.
const foot={
  lamp:[.128,.128,.26,.74],lanterna:[.128,.128,.26,.74],pole:[.118,.118,.218,.76],
  hortus:[2.244,.337,.496,.781],moor:[.178,.178,.24,.733],
  cypress:[.479,.479,.493,.81],bench:[.811,.228,.341,.67],
  bicycle:[.802,.107,.177,.66],market:[1.074,.304,.414,.79],
  planter:[.194,.194,.233,.786],menu:[.277,.144,.186,.644],
  cafe:[.811,.314,.271,.593],basin:[.83,.83,.496,.733],kiosk:[1.417,.443,.657,.819]
}
function streetShadows(blocks,pixels){
  const items=blocks.flatMap(b=>b.items)
  const lamps=items.filter(o=>o.id==='lamp'||o.id==='lanterna')
  if(PAVING_Y+Math.ceil(blocks.length/3)*116>MAP_H)throw new Error('Contact shadow atlas full')
  for(let i=0;i<blocks.length;i++){
    const b=blocks[i],ox=(i%3)*680+4,oy=PAVING_Y+Math.floor(i/3)*116
    b.lights=lamps.filter(o=>o.d>b.start-10&&o.d<b.end+10)
    b.ox=ox;b.oy=oy
    const n=Math.ceil((b.end-b.start)*8)+3
    function stamp(s,d,l,rx,ry,radius,strength){
      const x=(d-b.start)*8,y=2+(l-4.25)*8
      const y0=oy+(s>0?58:0)
      const k=curve(d)*s,travel=Math.max(.721,1.-k*l)
      const xMin=Math.max(-2,Math.floor(x-8*(rx+3.45*radius)/travel))
      const xMax=Math.min(n,Math.ceil(x+8*(rx+3.45*radius)/travel))
      const yMin=Math.max(0,Math.floor(y-8*(ry+3.45*radius)-6))
      const yMax=Math.min(58,Math.ceil(y+8*(ry+3.45*radius)+6))
      const inv=1/(radius*radius)
      for(let j=xMin;j<xMax;j++){
        const a=(j+.5-x)*.125
        const dx=Math.max(0,Math.abs(a)*travel-rx)
        const lateral=y-.5*k*a*a*8
        for(let v=yMin;v<yMax;v++){
          const dy=Math.max(0,Math.abs((v+.5-lateral)*.125)-ry)
          const light=1.-strength/(1.+inv*(dx*dx+dy*dy))
          const at=(y0+v)*MAP_W+ox+j
          pixels[at]=Math.min(pixels[at],255*light)
        }
      }
    }
    for(const obj of items){
      const {id,d,l,sx,sy}=obj
      if(d<b.start-20||d>b.end+20||id==='drain'||id==='leaves')continue
      const s=Math.sign(l),q=Math.abs(l)
      if(id==='Porta'){
        for(const j of [-1,1])stamp(j,d,6.752,1.664,1.118,.821,.781)
      }else if(foot[id]){
        const [rx,ry,r,p]=foot[id]
        stamp(s,d,q,rx*sx,ry*sy,r,p)
      }else{
        const w=(widths[id]||{Torre:4.315,Cappella:11.647}[id])*sx
        stamp(s,d,q+3.4,w*.5,3.54,.79,.819)
        if(id==='Albergo'||id==='Alba')stamp(s,d,q-.226,w*.47,1.064,.546,.671)
        if(id==='Cappella')stamp(s,d,q-.324,3.133,1.31,.478,.747)
      }
    }
    for(let k=0;k<n;k++){
      for(let j=49;j<58;j++){
        const at=(oy+j)*MAP_W+ox+k
        pixels[at]=Math.min(pixels[at],255-101/(1+Math.pow((j-53.9)*.39,2)))
      }
    }
  }
  const tex=new T.DataTexture(pixels,MAP_W,MAP_H,T.RedFormat)
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.name='Façade & pavement occlusion';tex.needsUpdate=true
  return tex
}
