// Punta Stella • final approach, lookout and rotating Fresnel lantern.
// The meshes and hand-drawn atlas are built by art/stella.py in Blender.
import * as T from 'three'
import {asset,binary} from './asset.js'
import {heading,roadPoint} from './route.js'
import {common} from './light.js'

const FINISH=24000
const ROTATION_RATE=2*Math.PI/10.8

// STL1 batches retain their positions in the local finish tangent frame.
// Swapping the two vertical axes and negating Y keeps the original winding.
function decodeSite(buffer){
  const words=new DataView(buffer),decode=new TextDecoder()
  const bytes=new Uint8Array(buffer),normal=new Int8Array(buffer),shorts=new Int16Array(buffer)
  if(decode.decode(bytes.subarray(0,4))!=='STL1')throw new Error('Unsupported Punta Stella mesh')
  const count=words.getUint32(4,true)
  const pivot=new T.Vector3(words.getFloat32(8,true),words.getFloat32(16,true),-words.getFloat32(12,true))
  const batches=[]
  let pos=20
  for(let batch=0;batch<count;batch++){
    const name=decode.decode(bytes.subarray(pos,pos+8)).split('\0')[0]
    const n=words.getUint32(pos+8,true),ni=words.getUint32(pos+12,true)
    pos+=16
    const points=new Float32Array(3*n),norms=new Int8Array(3*n),uv=new Int16Array(2*n),tint=new Uint8Array(4*n)
    for(let i=0;i<n;i++,pos+=18){
      const o=pos>>>1
      points[i*3]=shorts[o]/256;points[i*3+1]=shorts[o+2]/256;points[i*3+2]=-shorts[o+1]/256
      norms[i*3]=normal[pos+10];norms[i*3+1]=normal[pos+12];norms[i*3+2]=-normal[pos+11]
      uv[i*2]=shorts[o+3];uv[i*2+1]=shorts[o+4]
      tint[i*4]=bytes[pos+14];tint[i*4+1]=bytes[pos+15];tint[i*4+2]=bytes[pos+16];tint[i*4+3]=bytes[pos+13]
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(points,3))
    geometry.setAttribute('normal',new T.BufferAttribute(norms,3,true))
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
    geometry.setAttribute('pigment',new T.BufferAttribute(tint,4))
    geometry.setIndex(new T.BufferAttribute(new Uint16Array(buffer,pos,ni),1))
    geometry.computeBoundingSphere()
    batches.push({name,geometry})
    pos+=ni*2
  }
  const paving=new T.DataTexture(new Uint8Array(buffer,pos,128*1024*2),128,1024,T.RGFormat)
  paving.name='Stella / contact shade and lamp pools'
  paving.minFilter=T.LinearMipmapLinearFilter
  paving.magFilter=T.LinearFilter
  paving.generateMipmaps=true
  paving.needsUpdate=true
  return {pivot,batches,paving}
}

function finishMaterial(u,atlas,paving,foliage=false){
  return new T.ShaderMaterial({
    name:foliage?'Stella / cypress sprays and oleander':'Stella / masonry, limewash, enamel and copper',
    uniforms:{...u,stella:{value:atlas},contactMap:{value:paving}},
    defines:foliage?{BOUGHS:1}:{},
    side:T.DoubleSide,
    vertexShader:`
      attribute vec4 pigment;
      varying vec3 P,N,tint,site;
      varying vec2 repeatUV;
      flat varying float tile;
      uniform float clock,wind;
      void main(){
        vec3 p=position;
        repeatUV=uv/256.;
        tint=pigment.rgb/220.;
        tile=pigment.a;
        if(tile==32.){
          float span=repeatUV.x;
          float roll=span*10.4-clock*(3.25+wind)+repeatUV.y*.94;
          p.z+=span*(.278*sin(roll)+.106*sin(roll*1.912));
          p.y+=span*(.132*cos(roll*.51)+.047*cos(roll*1.729));
        }
        #ifdef BOUGHS
        float phase=clock*2.35+dot(p.xz,vec2(.75,.393));
        p.z+=repeatUV.y*(.031+.036*wind)*(sin(phase)+.253*cos(phase*3.1));
        p.x+=repeatUV.y*(.021+.025*wind)*cos(phase*.75);
        #endif
        site=p;
        N=mat3(modelMatrix)*normal;
        P=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*(modelViewMatrix*vec4(p,1.));
      }`,
    fragmentShader:common+`
      uniform sampler2D stella,contactMap,schist,slate;
      uniform float damp;
      varying vec3 P,N,tint,site;
      varying vec2 repeatUV;
      flat varying float tile;
      void main(){
        float id=mod(tile,16.);
        vec2 st=vec2(mod(id,4.),3.-floor(id*.25))*.25;
        vec2 dx=dFdx(repeatUV),dy=dFdy(repeatUV);
        float spread=min(.065,.432*max(length(dx),length(dy)));
        vec2 f=clamp(fract(repeatUV),vec2(spread),vec2(1.-spread));
        vec2 uv0=st+(f*504.+4.)/2048.;
        vec4 im=textureGrad(stella,uv0,clamp(dx,-.097,.097)*.24609375,clamp(dy,-.097,.097)*.24609375);
        #ifdef BOUGHS
        vec2 pad=min(repeatUV,vec2(1.)-repeatUV);
        if(im.a*smoothstep(.004,.072,min(pad.x,pad.y))<.361)discard;
        #endif
        vec3 n=safeNorm(N);
        vec3 V=safeNorm(cameraPosition-P);
        float range=length(cameraPosition-P);
        float shade=surfaceLight(P,n);
        vec3 base=im.rgb*tint;
        if(tile==12. || tile==28. || tile==15. || tile==31.){
          if(tile==31.)base=mix(base,vec3(base.r*.877,base.g*1.07,base.r*.904),smoothstep(.045,.327,base.r-base.g));
          // Tip translucency lets the last sun come through the trees.
          float wrap=sat(dot(n,sun)*.537+.56);
          float tips=tile==28.?0.:1.;
          float edge=pow(sat(dot(-V,sun)),6.)*tips;
          vec3 beam=keyLight*(.72*wrap+.318*edge)*mix(.17,1.,shade);
          vec3 col=base*(ambientLight(n,P)+beam);
          gl_FragColor=vec4(aerial(col,P),1.);
          return;
        }
        if(tile==16. || tile==21. || tile==29.){
          float l=tile==21.?1.75:tile==16.?1.:.671;
          float fresnel=tile==16.?.72+.28*cos(site.y*75.):1.;
          vec3 warm=vec3(1.47,.964,.436)*l*fresnel;
          if(tile==29.)warm*=.613+.439*pow(abs(dot(n,V)),3.);
          vec3 col=warm*(.419+1.12*dusk+.53*rainCloud);
          gl_FragColor=vec4(aerial(col,P),1.);
          return;
        }
        n*=dot(n,V)<0.?-1.:1.;
        vec3 noise=texture2D(fields,P.xz*.052+P.y*vec2(.023,.126)).rgb;
        if(passId<.5 && range<94. && (tile<=6. || tile==8. || tile==11.)){
          // Shallow relief on split rock, roof tiles, mortar beds and treads.
          vec3 rx=cross(dFdy(P),n),ry=cross(n,dFdx(P));
          float det=dot(dFdx(P),rx);
          float value=dot(im.rgb,vec3(.39,.5,.11));
          vec3 slope=(dFdx(value)*rx+dFdy(value)*ry)*sign(det)/max(abs(det),.0000001);
          float relief=tile==11.?.094:tile==1.?.026:tile==8.?.019:tile==3.?.017:.007;
          relief*=1.-smoothstep(42.,94.,range);
          n=safeNorm(n-clamp(relief*slope,vec3(-.2),vec3(.2)));
        }
        if(tile==27. || tile==33.){
          vec2 uv=vec2(site.z+.283*site.x,site.y+.222*site.x);
          vec4 fine=texture2D(schist,uv*.546);
          vec4 seams=texture2D(slate,uv*vec2(.159,.196));
          vec3 moss=mix(vec3(.096,.117,.037),vec3(.307,.342,.109),seams.a+.49*noise.r-.269);
          float detail=seams.b*.581+fine.b*.352+noise.y*.23-.577;
          if(tile==27.){
            vec3 granite=mix(vec3(.223,.227,.232),vec3(.574,.503,.412),seams.a);
            granite+=detail*.647;
            float cover=smoothstep(.48,.92,n.y+.29*(seams.a-.5)+.37*(noise.r-.5));
            base=mix(base,mix(granite,moss,cover),.603);
            n=safeNorm(n+vec3(fine.r-.5,seams.g-.5,seams.r-.5)*.947);
          }else{
            float trace=smoothstep(.51,.89,seams.a*.653+noise.b*.322+detail*.217);
            base=mix(base*(.899+.367*detail),moss,trace*.751);
            n=safeNorm(n+vec3(fine.r-.5,seams.g-.5,seams.r-.5)*.493);
          }
        }
        vec3 R=reflect(-V,n);
        float nl=sat(dot(n,sun));
        float grit=dot(noise-.5,vec3(.183,.07,.092));
        vec3 fill=ambientLight(n,P)+vec3(.089,.069,.042)*(1.-max(0.,n.y));
        vec3 beam=keyLight*(.102+.758*nl)*shade;
        vec3 col=base*(fill+beam)*(.987+grit);
        if(tile==0.){
          // Salt streaks follow the tower. Sky bounce lights the shaded face.
          vec3 crust=texture2D(fields,vec2(P.x+P.z,P.y*.233)*.628).rgb;
          float leak=smoothstep(.55,.925,crust.r*.67+noise.b*.33);
          col*=1.-.196*leak;
          col+=base*vec3(.132,.129,.124);
          if(length(site.xz-vec2(-41.6,-67.2))<3.6){
            vec2 uv=vec2(P.x-.463*P.z,P.y*.06);
            vec4 fleck=texture2D(schist,uv*.342);
            float run=smoothstep(.425,.713,.65*fleck.a+.35*crust.r);
            float rim=1.-smoothstep(.0,1.82+run,12.541-site.y);
            col*=1.-.113*run-.224*rim*(.35+run);
            col+=vec3(.075,.052,.026)*smoothstep(.642,.75,fleck.b*.68+crust.b*.32);
          }
        }
        if(tile==32.){
          float fold=.88+.16*cos(repeatUV.x*10.4-clock*3.25+repeatUV.y*.94);
          col=fold*base*(fill+.392*keyLight);
        }
        if(tile==7.){
          float occupied=step(.24,hash21(floor(site.xz*.13)));
          vec3 inside=vec3(1.29,.692,.238)*dusk*(.331+.553*occupied);
          vec3 sky=bounce*smoothstep(-.32,.623,R.y)*(.251+.71*pow(1.-sat(dot(V,n)),4.));
          col+=(sky+inside)*(1.-im.a);
        }
        if(tile==8.){
          float puddle=smoothstep(.27,.649,noise.g*.53+noise.r*.47)*damp;
          col*=.89-.183*puddle;
          col+=puddle*sat(n.y)*bounce*shade*(.203+.13*sunShaft(R));
          if(site.x> -16.){
            vec2 pool=texture2D(contactMap,vec2((site.x+16.)/16.,(82.-site.z)/190.)).rg;
            col+=base*vec3(.474,.265,.089)*pool.y*(dusk+.39*rainCloud);
            col*=1.-pool.x;
          }else{
            float rho=length(site.xz-vec2(-41.6,-67.2));
            col*=.51+.49*smoothstep(3.76,5.93,rho);
            col*=1.-.43*smoothstep(14.68,16.76,rho);
          }
        }
        if(tile==9. || tile==10. || tile==14.){
          // Slightly brighter enamel makes the landmark legible at speed.
          col+=base*vec3(.26,.26,.27);
        }
        if(tile==4. || tile==5. || tile==13. || tile==8. || tile==9. || tile==10.){
          float spec=pow(sat(dot(R,sun)),tile==8.?26.:71.);
          col+=spec*shade*keyLight*(tile==8.?.251:.68);
          float grazing=pow(1.-sat(dot(V,n)),4.);
          col+=bounce*grazing*.164*smoothstep(-.134,.45,R.y);
        }
        if(tile==11.)col*=.729+.437*noise.r;
        gl_FragColor=vec4(aerial(col,P),1.);
      }`
  })
}

function lanternGlow(u){
  // Two translucent light shafts plus a small halo. The view-facing edges
  // are extruded around the rotating optical axis in world space. Keep the
  // near end inside the lamp room so the mullions break up the beam.
  const geometry=new T.BufferGeometry(),corners=[],indices=[]
  for(const z of [-1,1,0]){
    const i=corners.length/3
    corners.push(0,-1,z,1,-1,z,1,1,z,0,1,z)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(corners,3))
  geometry.setIndex(indices)
  const material=new T.ShaderMaterial({
    name:'Stella / Fresnel lantern haze',uniforms:{...u},
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 coord;
      varying float facing,range;
      flat varying float glow;
      void main(){
        glow=1.-abs(position.z);
        vec3 center=modelMatrix[3].xyz;
        vec3 eye=cameraPosition-center;
        range=length(eye);
        eye/=max(.1,range);
        vec3 dir=normalize(mat3(modelMatrix)*vec3(1.,0.,0.));
        vec3 axis=normalize(dir*position.z-vec3(0.,.042,0.));
        facing=abs(dot(eye,dir));
        vec3 p;
        if(glow>.5){
          vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
          vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          coord=vec2(2.*position.x-1.,position.y);
          p=center+eye*2.319+(right*coord.x+up*coord.y)*5.128;
        }else{
          coord=position.xy;
          vec3 side=cross(axis,eye);
          side*=inversesqrt(max(.00001,dot(side,side)));
          float lengthM=min(83.,range*.753);
          float disp=1.893+lengthM*position.x;
          p=center+axis*disp+side*position.y*(.669+.053*disp);
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      varying float facing,range;
      flat varying float glow;
      uniform float dusk,rainCloud;
      void main(){
        float flash=smoothstep(.907,.997,facing);
        float airFactor=.192+.673*dusk+.56*rainCloud;
        float visibility=exp(-range*(.0011+.0051*rainCloud));
        float a;
        if(glow>.5){
          float r=length(coord);
          float lens=exp(-r*r*14.5)+.277*exp(-r*r*5.2);
          float star=exp(-abs(coord.y)*38.)*exp(-abs(coord.x)*3.2);
          a=(.238+.527*flash)*lens+.231*star;
        }else{
          float profile=exp(-coord.y*coord.y*4.44);
          float along=(1.-coord.x)*exp(-coord.x*1.666);
          a=.243*profile*along*(.66+.431*flash);
        }
        gl_FragColor=vec4(1.,.693,.317,a*airFactor*visibility);
      }`
  })
  const glow=new T.Mesh(geometry,material)
  glow.name='Stella / twin beams'
  glow.layers.set(4)
  glow.frustumCulled=false
  glow.renderOrder=5
  return glow
}

export async function loadStella(u){
  const [atlas,data]=await Promise.all([
    new T.TextureLoader().loadAsync(asset('./surface/stella.webp')),
    binary('./models/stella.bin').then(response=>{
      if(!response.ok)throw new Error('Punta Stella geometry missing')
      return response.arrayBuffer()
    })
  ])
  const {pivot,batches,paving}=decodeSite(data)
  atlas.name='Punta Stella';atlas.anisotropy=4
  const root=new T.Group(),near=new T.Group(),far=new T.Group(),rotor=new T.Group()
  root.name='Belvedere di Punta Stella'
  root.position.copy(roadPoint(FINISH))
  root.rotation.y=-heading(FINISH)
  root.add(near,far)
  rotor.name='Stella / lantern bearing'
  rotor.position.copy(pivot)
  rotor.add(lanternGlow(u))
  near.add(rotor)
  const solid=finishMaterial(u,atlas,paving),leaves=finishMaterial(u,atlas,paving,true)
  for(const {name,geometry} of batches){
    const green=name==='Green'
    const mesh=new T.Mesh(geometry,green?leaves:solid)
    mesh.name='Stella / '+name
    mesh.matrixAutoUpdate=false
    if(green)mesh.layers.set(4)
    if(name==='Rotor')rotor.add(mesh)
    else (name==='Far'?far:near).add(mesh)
  }
  root.visible=false
  function update(d,time=0){
    root.visible=d>=FINISH-773
    if(!root.visible)return
    near.visible=d>=FINISH-248
    far.visible=!near.visible
    if(near.visible)rotor.rotation.y=-1.52+(time%10.8)*ROTATION_RATE
  }
  return {root,update}
}
