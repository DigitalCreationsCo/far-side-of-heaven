// Porto di San Luca. The island, bridge and fleet share one indexed draw.
// See art/porto.py for the waterline survey and named, editable boats.
import * as T from 'three'
import {binary} from './asset.js'
import {common} from './light.js'

const vertex=/*glsl*/`
  uniform float clock;
  uniform vec3 moorings[9];
  attribute vec4 finish;
  attribute vec4 rig;
  varying vec3 P,N,Q,paint;
  varying float kind;

  void main(){
    paint=finish.xyz;
    kind=finish.w*255.;
    vec3 tide=moorings[int(rig.z+.5)];
    bool pennant=abs(kind-10.)<.1;
    float weight=rig.w/255.;
    // Each line inherits the motion of the cleat at the hull. Its other
    // end is pinned to a stationary bollard on the stone or timber apron.
    float follow=pennant?1.:weight;
    vec2 tilt=tide.yz*follow;
    vec3 p=position;
    p.y+=tide.x*follow+dot(rig.xy/256.,tilt);
    p.xz-=tilt*(position.y-.26);
    if(pennant){
      float wave=position.x*2.7-position.z+clock*4.48;
      p.z+=weight*(.144*sin(wave)+.074*sin(wave*1.63));
      p.y+=weight*.053*cos(wave);
    }
    vec3 n=normal;
    n.y+=dot(normal.xz,tilt);
    n.xz-=normal.y*tilt;
    N=mat3(modelMatrix)*n;
    P=(modelMatrix*vec4(p,1.)).xyz;
    Q=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`

const fragment=/*glsl*/`
  uniform sampler2D schist;
  varying vec3 P,N,Q,paint;
  varying float kind;

  void main(){
    if(P.y<.012)discard;
    vec3 V=safeNorm(cameraPosition-P);
    vec3 n=safeNorm(N);
    if(dot(n,V)<0.)n=-n;
    int id=int(kind+.5);
    vec2 uv=Q.xz+Q.y*vec2(.747,-.692);
    vec4 wear=texture2D(fields,uv*.0843,-.24);
    vec3 col=paint*(.936+.108*wear.y+.024*wear.a);
    float dry=smoothstep(.02,.63,P.y+wear.a*.232-.22);
    float shine=0.;
    if(id==1){ // salt-washed timber
      float grain=texture2D(fields,uv*vec2(.038,.344)).g;
      col*=mix(.45,1.,dry)*(.876+.219*grain);
    }else if(id==2){
      vec4 stone=texture2D(schist,uv*.189);
      col*=mix(.426,1.,dry)*(.689+.535*stone.b+.139*wear.b);
      n=safeNorm(n+vec3(stone.x-.5,.0,stone.y-.5)*.381);
    }else if(id==3){
      // Ridges on the two pitched roofs run in different directions.
      vec2 ridge=(Q.x>7.72?Q.zx:Q.xz)*vec2(1.69,2.52);
      float lod=1.-smoothstep(.247,.846,max(fwidth(ridge.x),fwidth(ridge.y)));
      float roll=.5+.5*cos(ridge.y*6.2832);
      float bands=1.-smoothstep(.02,.21,fract(ridge.x));
      col*=mix(.95,.804+.236*roll-.129*bands+.115*wear.r,lod);
    }else if(id==4){
      shine=.927;
    }else if(id==5){
      shine=.596;
      col*=mix(.661,1.,dry);
    }else if(id==7){
      vec3 reflected=reflect(-V,n);
      float sky=smoothstep(-.223,.32,reflected.y);
      col=mix(col*.321,mist*.77,sky);
      shine=1.278;
    }else if(id==9){
      col*=.828+.319*wear.g;
    }
    float direct=max(0.,dot(n,sun));
    float face=max(0.,dot(n,V));
    // Broad sky bounce and a small reflected fill from the lake.
    vec3 result=col*(bounce*(1.119+.237*n.y)+keyLight*(.041+.536*direct));
    result+=col*vec3(.034,.079,.096)*(1.-n.y)*exp(-.397*max(P.y,0.));
    if(shine>.01){
      float spec=pow(sat(dot(n,safeNorm(sun+V))),72.);
      float grazing=sq(1.-face);
      result+=shine*(.731*spec*keyLight+.344*grazing*mist);
    }
    if(id==8)result+=vec3(1.,.559,.194)*(.299+.952*dusk+.143*rainCloud);
    if(id==7)result+=vec3(.786,.389,.136)*dusk*(.282+.213*wear.r);
    if(id==9||id==10)result+=col*keyLight*(.13+.277*sunShaft(-V));
    gl_FragColor=vec4(aerial(result,P),1.);
  }
`

function readPort(data){
  const view=new DataView(data)
  if(view.getUint32(0,true)!==0x31545250)throw Error('Missing Porto di San Luca header')
  const count=view.getUint32(4,true),indices=view.getUint32(8,true)
  const east=view.getFloat32(12,true),north=view.getFloat32(16,true),angle=view.getFloat32(20,true)
  if(view.getUint32(24,true)!==8||data.byteLength!==28+20*count+indices*2)throw Error('Invalid Porto di San Luca mesh')
  const bytes=new Uint8Array(data),normals=new Int8Array(data),shorts=new Int16Array(data)
  const points=new Float32Array(count*3),norm=new Int8Array(count*3)
  const tint=new Uint8Array(count*4),rig=new Int16Array(count*4)
  // Blender Z up, local Y inland. Keep the keel coordinates at 1 / 256 m.
  for(let i=0,p=28;i<count;i++,p+=20){
    const j=p>>>1,k=i*3,h=i*4
    points[k]=shorts[j]/256
    points[k+1]=shorts[j+2]/256
    points[k+2]=-shorts[j+1]/256
    norm[k]=normals[p+6]
    norm[k+1]=normals[p+8]
    norm[k+2]=-normals[p+7]
    tint[h]=bytes[p+10];tint[h+1]=bytes[p+11];tint[h+2]=bytes[p+12];tint[h+3]=bytes[p+9]
    rig[h]=shorts[j+8];rig[h+1]=-shorts[j+9];rig[h+2]=bytes[p+13];rig[h+3]=bytes[p+14]
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(points,3))
  geometry.setAttribute('normal',new T.BufferAttribute(norm,3,true))
  geometry.setAttribute('finish',new T.BufferAttribute(tint,4,true))
  geometry.setAttribute('rig',new T.BufferAttribute(rig,4))
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(data,28+20*count,indices),1))
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=.55
  return {geometry,east,north,angle}
}

export async function loadPorto(u){
  const res=await binary('./models/porto.bin')
  if(!res.ok)throw Error('Could not read the San Luca boatyard')
  const {geometry,east,north,angle}=readPort(await res.arrayBuffer())
  const motions=Array.from({length:9},()=>new T.Vector3())
  const material=new T.ShaderMaterial({
    name:'San Luca / enamel, stone and varnish',
    uniforms:{...u,moorings:{value:motions}},
    side:T.DoubleSide,vertexShader:vertex,fragmentShader:common+fragment,
  })
  const root=new T.Group()
  root.name='Porto di San Luca'
  root.position.set(east,0,-north)
  root.rotation.y=angle
  root.visible=false
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Cantieri e pontili'
  mesh.layers.set(6)
  mesh.renderOrder=17
  root.add(mesh)
  root.updateMatrixWorld(true)
  root.matrixAutoUpdate=mesh.matrixAutoUpdate=false
  function update(d,time=0){
    root.visible=d>=8380&&d<=9320
    if(!root.visible)return
    for(let i=1;i<=8;i++){
      const a=i*2.38+time*(1.296+i*.049)
      const b=i*.931-time*(.921+i*.057)
      const k=i>=7?1.57:i===3?.69:1.
      motions[i].set(k*(.065*Math.sin(a)+.018*Math.cos(b)),k*.009*Math.cos(a+.44),k*.013*Math.sin(b))
    }
  }
  return {root,update}
}
