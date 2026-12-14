// I ponti del Passo Sera. All eleven spans are authored against the same
// elevation, heading and bank survey as the drive. See art/Viaducts.blend.
import * as T from 'three'
import {asset,binary} from './asset.js'
import {bridges,roadPoint} from './route.js'
import {common} from './light.js'

const bridgeVertex=/*glsl*/`
  uniform float passId;
  attribute vec4 packedNormal, finish;
  varying vec3 P,N;
  varying vec2 uv0;
  varying vec4 pigment;
  varying float lampPool;
  flat varying float kind;
  void main(){
    // The below-deck faces must not obscure the mirrored sky or pylons in
    // the wet asphalt. The main and cubemap cameras still see the soffits.
    kind=mod(packedNormal.w,32.);
    N=normalize(mat3(modelMatrix)*packedNormal.xyz);
    // Interpolate camera-relative metres so wet relief and derivatives
    // retain millimetre precision even at the last kilometre marker.
    P=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
    float mark=floor(finish.a*255.+.5);
    float axis=floor(mark/64.);
    pigment=vec4(finish.rgb,mod(mark,64.)/63.);
    lampPool=0.;
    if(kind==3.){
      lampPool=finish.b*2.-1.;
      // The paver courses follow each two-metre bay of curved footway.
      uv0=vec2(2.,1.)*finish.xy;
      pigment.rgb=vec3(.596078,.556863,.494118);
    }else if(kind<8.){
      // These planar projections use the same local datum and physical
      // repeat distances as the surface layers in Viaducts.blend.
      const float repeatM[8]=float[8](4.47,3.98,2.426,2.408,3.117,2.1,2.552,2.121);
      vec3 local=vec3(position.x,-position.z,position.y);
      uv0=vec2(axis<.5?local.y:local.x,axis>1.5?local.y:local.z)/repeatM[int(kind)];
    }else{
      uv0=finish.xy;
      if(kind<24.)pigment.rgb=vec3(finish.z);
      if(kind==24.)pigment.rgb=vec3(1.,.817,.513);
    }
    vec4 view=modelViewMatrix*vec4(position,1.);
    if(kind==5.&&finish.r>.632){
      // A distant braided stay would fall between samples on every second
      // scanline. Maintain one pixel of coverage at a 720p panel.
      float radius=finish.r>.83?.077:.067;
      float extra=clamp(-view.z*.002137/projectionMatrix[1][1]-radius,0.,.196);
      view.xyz+=mat3(viewMatrix)*N*extra;
    }
    gl_Position=projectionMatrix*view;
    if(packedNormal.w>=32.&&passId==1.)gl_Position=vec4(3.,3.,3.,1.);
  }
`
const bridgeFragment=/*glsl*/`
  uniform sampler2D crossings, chip;
  uniform float lampsOn,brakePower,damp;
  uniform vec4 crashLight;
  varying vec3 P,N;
  varying vec2 uv0;
  varying vec4 pigment;
  varying float lampPool;
  flat varying float kind;

  // Upper rows of the atlas are tileable binder, relief and weathering maps.
  // Lower rows are paint masks, local enamel signs, the clock and the crest.
  vec3 bridgeAtlas(vec2 p,float tile,vec2 du,vec2 dv){
    vec2 offset=vec2(mod(tile,4.),3.-floor(tile*.25))*.25;
    float margin=min(.049,.416*max(length(du),length(dv)));
    vec2 f=clamp(p,vec2(margin),vec2(1.-margin));
    vec2 coord=offset+(f*376.+4.)/1536.;
    return textureGrad(crossings,coord,clamp(du,-.111,.111)*.24479167,clamp(dv,-.111,.111)*.24479167).rgb;
  }
  vec3 perturbed(vec3 n,float h,float amp){
    vec3 dp1=dFdx(P),dp2=dFdy(P);
    vec3 a=cross(dp2,n),b=cross(n,dp1);
    float det=dot(dp1,a);
    float dx=dFdx(h),dy=dFdy(h);
    vec3 slope=dx*a+dy*b;
    return safeNorm(n-slope*(sign(det)*amp/max(abs(det),1.e-10)));
  }
  vec3 passingLight(vec3 world,float enamel){
    vec3 delta=world-playerPos;
    float along=dot(delta,playerDir);
    float lateral=abs(dot(delta.xz,vec2(-playerDir.z,playerDir.x)))-.724;
    float lift=max(0.,abs(delta.y-.643)-.318);
    float f=max(along-1.11,0.);
    float beam=smoothstep(.42,3.,f)*(1.-smoothstep(8.,42.,f));
    beam*=exp(-sq(lateral)/(.48+.044*sq(f))-sq(lift)/(.451+.008*sq(f)));
    vec3 head=vec3(1.,.945,.799)*(.031+.691*lampsOn)*beam*(1.+enamel*1.54);
    float brake=(.017+.143*brakePower+.026*dusk)/(.354+sq(lateral)+sq(delta.y-.668)+sq(along+2.25));
    vec3 glow=head+vec3(1.,.046,.018)*brake;
    if(crashLight.w>0.){
      vec3 q=crashLight.xyz-world;
      glow+=vec3(1.,.317,.059)*(.63*crashLight.w/(.31+dot(q,q)));
    }
    return glow;
  }
  void main(){
    vec3 n=safeNorm(N);
    vec3 world=P+cameraPosition;
    if(passId>2.5&&world.y<.012)discard;
    vec3 ray=-P;
    float dist=length(ray);
    vec3 v=ray/max(dist,.001);
    if(dot(n,v)<0.)n=-n;
    vec3 paint=pigment.rgb;
    float shelter=pigment.a;
    vec3 col=paint;
    float sh=surfaceLight(world,n);
    float metal=0.;
    float reflectivity=0.;
    vec3 inlay=vec3(0.);
    vec2 dx=dFdx(uv0),dy=dFdy(uv0);
    if(kind<8.){
      vec3 atlas=bridgeAtlas(fract(uv0),kind,dx,dy);
      vec2 uv1=world.xz*.147+vec2(world.y*.067,world.y*.272);
      vec2 uv2=(world.xz+world.yy*vec2(.71,-.684))*.493;
      vec3 dirt=texture2D(fields,uv1).rgb;
      float grain=texture2D(chip,uv2).b-.5;
      float porosity=atlas.r-.5;
      float age=atlas.b-.5;
      // The lower courses of stone darken and green at the waterline.
      float base=1.-smoothstep(.0,2.61,world.y+dirt.x*.713);
      float runoff=smoothstep(.514,.796,dirt.z+.087*age);
      float tone=1.+1.492*porosity+.113*grain+.17*(dirt.x-.5);
      if(kind==2.){
        metal=.63;
        float rust=clamp((atlas.b-.428)*1.55,0.,.772);
        rust*=.376+.621*smoothstep(.193,.756,dirt.g);
        col=mix(col,vec3(.471,.242,.112),rust*.642);
        tone*=1.-.19*rust-.057*runoff;
      }else if(kind==4.){
        metal=.58;
        col=mix(vec3(.408,.274,.14),col,smoothstep(.071,.519,atlas.b));
      }else if(kind==5.)metal=1.;
      else if(kind==1.||kind==7.){
        col+=age*vec3(.144,.075,-.063);
        col=mix(col,vec3(.111,.162,.09),base*.78);
        tone*=1.-runoff*.13;
      }else if(kind==6.)col+=age*vec3(.162,-.047,-.098);
      else if(kind==0.)tone*=1.-runoff*.177;
      col*=tone;
      float amplitude=mix(.007,.0015,metal);
      if(kind==1.||kind==6.)amplitude=.026;
      vec3 bumped=perturbed(n,atlas.g+grain*.049,amplitude*(1.-smoothstep(42.,71.,dist)));
      if(dist<71.)n=bumped;
      reflectivity=mix(.061,.55,metal);
      if(kind==3.){
        reflectivity=.072+damp*(.121+.146*dirt.y);
        col*=1.-damp*(.058+.049*grain);
        vec3 wash=lampPool>0.?vec3(.236,.137,.052):vec3(.129,.14,.146);
        inlay=wash*abs(lampPool)*(.218+.826*dusk)*tone;
      }
    }else if(kind<24.){
      float tile=kind-8.;
      vec2 f=uv0;
      if(kind<20.){
        f.y=1.-(4.+(1.-f.y)*118.+mod(tile,3.)*125.)/376.;
        tile=8.+floor(tile/3.);
        dx.y*=.31383;dy.y*=.31383;
      }
      vec3 enamel=bridgeAtlas(f,tile,dx*.813,dy*.813);
      // Retain the warm white enamel around the dark lettering panels.
      if(kind<20.)enamel=pow(enamel,vec3(1.43));
      col*=enamel;
      reflectivity=.142;
      if(kind==20.)inlay=enamel*vec3(.189,.163,.116)*(.84+dusk);
      if(kind==21.){
        float gilding=smoothstep(.04,.31,enamel.r-enamel.b);
        inlay=gilding*vec3(.322,.211,.079)*(.791+.562*dusk);
        reflectivity+=gilding*.291;
      }
    }
    float nl=sat(dot(n,sun));
    vec3 amb=ambientLight(n,world)*(.862+.118*sat(n.y));
    if(kind==5.&&paint.r>.632){
      // A subpixel cable shows its whole curved surface at once. Replace
      // rotating pin glints with the angular average on the distant spans.
      float thin=smoothstep(29.,119.,dist);
      amb=mix(amb,bounce*.829,thin);
      nl=mix(nl,.242,thin);
      reflectivity*=1.-.91*thin;
    }
    if(metal>.5)sh=mix(.392,sh,smoothstep(.021,.196,nl));
    vec3 key=keyLight*(.084+nl*.861)*sh;
    float inscribed=step(7.5,kind)*(1.-step(19.5,kind));
    amb+=inscribed*vec3(.359);
    vec3 R=reflect(-v,n);
    float ndv=sat(dot(v,n));
    float fres=pow(1.-ndv,4.);
    float highlight=pow(sat(dot(R,sun)),mix(32.,134.,metal));
    vec3 sky=mix(vec3(.138,.153,.143),bounce*1.632,smoothstep(-.228,.639,R.y));
    vec3 local=vec3(0.);
    if(dist<54.)local=passingLight(world,inscribed);
    col*=amb*shelter+key*mix(.406,1.,shelter)+local*.814;
    col+=local*(.093+reflectivity*.425);
    float gloss=reflectivity*(1.-metal*.65*smoothstep(42.,163.,dist));
    col+=gloss*(highlight*sh*keyLight+sky*(.145+.37*fres))*shelter+inlay;
    if(kind==24.){
      // Opal panes darken at the clips. A warm filament comes through the
      // diffuser in the evening, within the same opaque lighting pass.
      vec2 q=uv0-.5;
      float rim=smoothstep(.262,.53,max(abs(q.x),abs(q.y)));
      float core=exp2(-18.4*dot(q,q));
      float bloom=(.384+.72*core*ndv)*(1.-.77*rim);
      col=col*(.411-.193*rim)+paint*bloom*(.768+.991*dusk);
      col+=core*vec3(1.,.859,.602)*(.138+.472*dusk);
    }else if(kind>24.){
      float emission=(.476+dusk*.922)*(1.-.674*smoothstep(82.,246.,dist));
      if(kind==26.)emission=.34+1.63*smoothstep(.31,.97,sin(clock*4.76));
      if(kind==27.)emission=.519+dusk*.351;
      col+=paint*emission;
    }
    gl_FragColor=vec4(aerial(col,world),1.);
  }
`

// PNT5 is the compact survey exported by art/bridges.py. Each independently
// culled section has one vertex stream and three prefixes of one index list.
// The lowest two tiers omit small fasteners, trim and subpixel masonry faces.
function unpackPositions(packed,slots,ids){
  // The byte planes encode position deltas in 1/1024 m. A palette lets a
  // sharp edge carry several normals and finishes at a common position.
  const table=new Int32Array(slots*3)
  for(let axis=0;axis<3;axis++){
    let position=0
    const base=axis*4*slots
    for(let i=0;i<slots;i++){
      const a=base+i
      const delta=packed[a]|(packed[a+slots]<<8)|(packed[a+2*slots]<<16)|(packed[a+3*slots]<<24)
      position=(position+delta)|0
      table[i*3+axis]=position
    }
  }
  const position=new Float32Array(ids.length*3)
  for(let k=0,ptr=0;k<ids.length;k++){
    ptr=(ptr+ids[k])&65535
    const j=ptr*3
    position[k*3]=table[j]/1024
    position[k*3+1]=table[j+1]/1024
    position[k*3+2]=table[j+2]/1024
  }
  return position
}
function unpackIndices(deltas){
  const indices=new Uint16Array(deltas.length)
  for(let i=0,k=0;i<indices.length;i++)indices[i]=k=(k+deltas[i])&65535
  return indices
}
export function readSurvey(buffer,material){
  const root=new T.Group()
  root.name='I ponti'
  const view=new DataView(buffer)
  if(view.getUint32(0,true)!==0x35544e50)throw Error('Unsupported bridge mesh data')
  const count=view.getUint32(4,true)
  const rows=bridges.map(([a,b])=>{
    const span=new T.Group()
    span.name='Viaduct '+a
    span.visible=false
    root.add(span)
    // The survey increases monotonically toward -Z. A small allowance covers
    // both the average slope of a bend and the width of the pedestrian deck.
    const z0=roadPoint(a).z,z1=roadPoint(b).z
    const arcAt=z=>a+(b-a)*((z-z0)/(z1-z0))
    return {a,b,span,arcAt,blocks:[]}
  })
  let offset=8
  for(let i=0;i<count;i++){
    const a=view.getFloat32(offset,true),b=view.getFloat32(offset+4,true)
    const row=rows.find(item=>item.a===a&&item.b===b)
    if(!row)throw Error('Bridge survey does not match route')
    const center=new T.Vector3().fromArray(new Float32Array(buffer,offset+8,3))
    const geo=new T.BufferGeometry()
    const min=new T.Vector3().fromArray(new Float32Array(buffer,offset+20,3))
    const max=new T.Vector3().fromArray(new Float32Array(buffer,offset+32,3))
    geo.boundingBox=new T.Box3(min,max)
    geo.boundingSphere=geo.boundingBox.getBoundingSphere(new T.Sphere())
    const n=view.getUint32(offset+44,true),full=view.getUint32(offset+48,true),slots=view.getUint32(offset+52,true)
    const low=view.getUint16(offset+56,true),medium=view.getUint16(offset+58,true)
    offset+=60
    const packed=new Uint8Array(buffer,offset,slots*12);offset+=packed.length
    // Copy the short attribute planes so the decompressed survey buffer
    // can be released at the end of this load.
    const normal=new Int8Array(buffer,offset,n*4).slice();offset+=n*4
    const colour=new Uint8Array(buffer,offset,n*4).slice();offset+=n*4
    const ids=new Uint16Array(buffer,offset,n);offset+=n*2
    const index=unpackIndices(new Uint16Array(buffer,offset,full));offset+=full*2
    if((n+full)&1)offset+=2
    geo.setIndex(new T.BufferAttribute(index,1))
    geo.setAttribute('position',new T.BufferAttribute(unpackPositions(packed,slots,ids),3))
    geo.setAttribute('packedNormal',new T.BufferAttribute(normal,4))
    geo.setAttribute('finish',new T.BufferAttribute(colour,4,true))
    const mesh=new T.Mesh(geo,material)
    mesh.position.copy(center)
    mesh.updateMatrix()
    mesh.matrixAutoUpdate=false
    mesh.name='Bridge '+a+' / '+(row.span.children.length+1)
    mesh.renderOrder=1
    row.span.add(mesh)
    const start=row.arcAt(max.z+center.z)-6,end=row.arcAt(min.z+center.z)+6
    row.blocks.push({start,end,full,low,medium,mesh})
  }
  if(offset!==buffer.byteLength)throw Error('Invalid bridge data length')
  return {
    root,
    update(d,view,around=false){
      const ahead=view?view.ahead-50:702,back=around&&view?view.back-18:228
      const factor=view?Math.max(1,view.verge*.89):1
      for(const row of rows){
        row.span.visible=d>=row.a-ahead-58&&d<=row.b+back+40
        if(!row.span.visible)continue
        for(const q of row.blocks){
          const dist=Math.max(q.start-d,d-q.end)
          q.mesh.visible=d>=q.start-ahead&&d<=q.end+back
          q.mesh.geometry.drawRange.count=dist>372*factor?q.low:dist>189*factor?q.medium:q.full
        }
      }
    }
  }
}

export async function loadBridges(u){
  const [buffer,atlas]=await Promise.all([
    binary('./models/bridges.bin').then(async response=>{
      if(!response.ok)throw Error('Bridge geometry unavailable')
      const data=await response.arrayBuffer()
      if(new Uint8Array(data)[0]!==31)return data
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
      return new Response(stream).arrayBuffer()
    }),
    new T.TextureLoader().loadAsync(asset('./surface/bridges.webp'))
  ])
  atlas.name='Ponti / dressed masonry and weathering'
  atlas.anisotropy=4
  const material=new T.ShaderMaterial({
    name:'Ponti / civil works',
    uniforms:{...u,crossings:{value:atlas}},
    vertexShader:bridgeVertex,fragmentShader:common+bridgeFragment,
    side:T.DoubleSide
  })
  return readSurvey(buffer,material)
}
