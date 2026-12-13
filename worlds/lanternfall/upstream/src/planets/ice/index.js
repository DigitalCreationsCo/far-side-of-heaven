import { random } from '../layout.js';

// Cleave an irregular block with offset planes, then scallop, pit and split the
// surviving volume. Work in rock coordinates so tumbling never slides the frost.
function block(T, index, detail, seed) {
  const rng = random(seed ^ Math.imul(index + 117, 3946973));
  const vec = () => new T.Vector3(rng()-.5, rng()-.5, rng()-.5).normalize();
  const planes = Array.from({length: 14}, () => vec().multiplyScalar(.84 + .63*rng()));
  const grain = vec(), split = vec(), step = rng()*.51-.255, offset = rng()*100;
  const ratios = new T.Vector3(1+.15*rng(), .61+.4*rng(), .81+.3*rng());
  const pits = Array.from({length: 14}, () => ({core:vec(), r:.04+.23*rng()**2}));
  // An independent erosion volume breaks up the clipped surfaces. Escarpments
  // follow a warped fracture and not the repeating period of a sine wave.
  const lattice=Float32Array.from({length:16**3},()=>2*rng()-1);
  function erosion(x,y,z) {
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    const f=x-i,g=y-j,h=z-k;
    const sx=f*f*(3-2*f),sy=g*g*(3-2*g),sz=h*h*(3-2*h);
    const a=i&15,b=(i+1)&15,c=(j&15)*16,d=((j+1)&15)*16;
    const e=(k&15)*256,l=((k+1)&15)*256;
    const lo=((1-sx)*lattice[a+c+e]+sx*lattice[b+c+e])*(1-sy)
            +((1-sx)*lattice[a+d+e]+sx*lattice[b+d+e])*sy;
    const hi=((1-sx)*lattice[a+c+l]+sx*lattice[b+c+l])*(1-sy)
            +((1-sx)*lattice[a+d+l]+sx*lattice[b+d+l])*sy;
    return lo+sz*(hi-lo);
  }
  const n1=1.32+1.04*rng(),n2=3.7+2.4*rng(),n3=8.1+4.7*rng();
  const penetration=.045+.048*rng();
  // IcosahedronGeometry contains three copies per triangle. Join them to
  // interpolate normals across erosion ridges, without UV seams at the poles.
  const source = new T.IcosahedronGeometry(1,detail);
  const p = source.attributes.position, ids = new Map(), xyz=[], ao=[], faces=[];
  const u = new T.Vector3();
  for(let j=0;j<p.count;++j){
    u.fromBufferAttribute(p,j).normalize();
    const key=(Math.round(u.x*8192)*32768+Math.round(u.y*8192))*32768+Math.round(u.z*8192);
    if(ids.has(key)){faces.push(ids.get(key));continue;}
    const i=ids.size;
    ids.set(key,i);faces.push(i);
    let support=.856;
    for(const plane of planes) support=Math.max(support,plane.dot(u));
    const {x,y,z}=u;
    const ridge=erosion(n1*x+offset,n1*y,n1*z);
    const ripple=erosion(n2*y+ridge*.47,n2*z+offset,n2*x);
    const flake=erosion(n3*z+ripple*.35,n3*x,n3*y+offset);
    let depth=0;
    if(detail>4){
      for(const {core,r} of pits){
        const d = (2-2*core.dot(u))/(r*r);
        if(d<1.8)depth+=r*(.32*Math.max(1-d,0)-.045*Math.max(0,1-Math.abs(d-1)*2));
      }
    }
    const d=u.dot(split)+step+.031*ripple+.011*flake;
    const offsetSide=penetration*Math.tanh(d*21);
    const seam=Math.max(0,1-Math.abs(d)*12)**1.4;
    const gouge=seam*(.18+.07*ridge)*Math.max(.08, .45+u.dot(grain));
    const scale=(1+.158*ridge+.074*ripple+.031*flake+offsetSide-depth-.74*gouge)/support;
    xyz.push(x*scale*ratios.x,y*scale*ratios.y,z*scale*ratios.z);
    ao.push(Math.max(.11,Math.min(1,1.-gouge*3.6-depth*3.9+.14*ridge+.15*ripple)));
  }
  source.dispose();
  const geom=new T.BufferGeometry();
  geom.setIndex(faces);
  geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geom.setAttribute('cleavage',new T.Float32BufferAttribute(ao,1));
  geom.computeBoundingSphere();
  const k=1/geom.boundingSphere.radius;
  geom.translate(-geom.boundingSphere.center.x, -geom.boundingSphere.center.y,-geom.boundingSphere.center.z);
  geom.scale(k,k,k);
  geom.computeVertexNormals();
  return geom;
}

function frostMap(T,seed){
  const rnd=random(seed ^ 0x6fa919bd);
  const bytes = new Uint8Array(64**3*4);
  for(let i=0;i<bytes.length;++i)bytes[i]=rnd()*256;
  // Trilinearly filter surface gradients in the rock's rest frame. Screen
  // derivatives of sub-mm displacement used to leave 2x2 stair steps here.
  const slopes=new Uint8Array(bytes.length);
  const sample=(i,j,k)=>bytes[4*((i&63)+64*(j&63)+4096*(k&63))];
  for(let k=0,p=0;k<64;k++)for(let j=0;j<64;j++)for(let i=0;i<64;i++){
    slopes[p++]=128+.5*(sample(i+1,j,k)-sample(i-1,j,k));
    slopes[p++]=128+.5*(sample(i,j+1,k)-sample(i,j-1,k));
    slopes[p++]=128+.5*(sample(i,j,k+1)-sample(i,j,k-1));
    slopes[p++]=255;
  }
  function tex(data){
    const lut=new T.Data3DTexture(data,64,64,64);
    lut.format=T.RGBAFormat;
    lut.wrapS=lut.wrapT=lut.wrapR=T.RepeatWrapping;
    lut.minFilter=lut.magFilter=T.LinearFilter;
    lut.needsUpdate=true;
    return lut;
  }
  return {frost:{value:tex(bytes)},slopeMap:{value:tex(slopes)}};
}

const vert = /*glsl*/`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute float cleavage;
  attribute vec4 drift;
  uniform float elapsed;
  varying vec3 facet, eyeRay, outward;
  varying vec2 tone;
  varying vec3 localPoint, localEye;
  varying float scale;
  varying mat3 iceFrame;
  void main(){
    vec3 axis = drift.xyz;
    float seed=drift.w;
    float size=length(instanceMatrix[0].xyz);
    float angle=elapsed*(seed-.5)*.41/(.6+sqrt(size));
    float c=cos(angle),s=sin(angle);
    mat3 spin=mat3(c)+outerProduct(axis,axis)*(1.-c)
           +mat3(0.,axis.z,-axis.y,-axis.z,0.,axis.x,axis.y,-axis.x,0.)*s;
    mat3 rotation=mat3(instanceMatrix)*spin/size;
    vec3 world=instanceMatrix[3].xyz+rotation*(position*size);
    facet=rotation*normal;
    outward=rotation*position;
    eyeRay=cameraPosition-world;
    tone=vec2(seed,cleavage);
    vec3 tangent=normalize(cross(axis,abs(axis.y)<.92?vec3(0.,1.,0.):vec3(1.,0.,0.)));
    mat3 mineral=mat3(tangent,axis,cross(tangent,axis));
    iceFrame=rotation*mineral;
    localPoint=(position*mineral)*size;
    localEye=eyeRay*iceFrame;
    scale=size;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    #include <logdepthbuf_vertex>
  }
`;

const frag = /*glsl*/`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 sunDir;
  varying vec3 facet,eyeRay,outward;
  varying vec2 tone;
    uniform highp sampler3D frost;
    uniform highp sampler3D slopeMap;
    varying mat3 iceFrame;
    varying vec3 localPoint,localEye;
    varying float scale;
    vec4 field(vec3 p){
      vec3 f=fract(p);
      return textureLod(frost,(floor(p)+f*f*(3.-2.*f)+.5)/64.,0.)-.5;
    }
    vec3 slope(vec3 p){
      return textureLod(slopeMap,(p+.5)/64.,0.).xyz-.5;
    }
  #ifdef BOULDER
    // F2 minus F1 in a warped lattice. Cells stay on real fracture planes
    // when two differently lit faces of a boulder meet.
    float rift(vec3 p,out vec3 across){
      vec3 f=fract(p), ip=floor(p);
      vec2 pair=vec2(9.);
      vec3 nearest=vec3(0.),nextBest=vec3(0.);
      for(int i=0;i<8;i++){
        vec3 corner=vec3(i&1,(i>>1)&1,(i>>2)&1);
        vec3 jitter=texelFetch(frost,ivec3(ip+corner)&ivec3(63),0).rgb-.5;
        vec3 d=f-corner-jitter*.64;
        float d2=dot(d,d);
        if(d2<pair.x){nextBest=nearest;nearest=d;}
        else if(d2<pair.y)nextBest=d;
        pair=vec2(min(pair.x,d2),min(max(pair.x,d2),pair.y));
      }
      across=nextBest*inversesqrt(pair.y+.00001)-nearest*inversesqrt(pair.x+.00001);
      return sqrt(pair.y)-sqrt(pair.x);
    }
    float ridge(float d,float width,float px){
      return (1.-smoothstep(.0,width+px,d))*min(1.,width/max(.0001,px));
    }

  #endif
  vec3 relief(vec3 base,vec3 gradient){
    vec3 g=iceFrame*gradient;
    g-=base*dot(base,g);
    return normalize(base-g*inversesqrt(1.+3.6*dot(g,g)));
  }
  void main(){
    #include <logdepthbuf_fragment>
    vec3 V=normalize(eyeRay),radial=normalize(outward);
    vec3 dx=-dFdx(eyeRay),dy=-dFdy(eyeRay);
    vec3 plane=normalize(cross(dx,dy));
    vec3 L=sunDir;
    float seed=tone.x;
    float occlusion=tone.y;
    float snow=.31+.43*seed;
    float core=0.,fissure=0.,rough=.41,shards=0.;
    vec3 N=normalize(mix(plane,facet,.37));
    vec3 P=localPoint+vec3(34.13,7.8,2.2)*seed;
    float px=max(length(dFdx(localPoint)),length(dFdy(localPoint)));
    #ifdef BOULDER
      // On sloping facets use the minor footprint for the frost coat,
      // integrating across the long axis so grazing faces keep fine relief.
      vec3 pxX=dFdx(localPoint),pxY=dFdy(localPoint);
      vec3 major=dot(pxX,pxX)>dot(pxY,pxY)?pxX:pxY;
      float minor=length(cross(pxX,pxY))/max(px,.000001);
      float angled=(1.-smoothstep(.003,.012,minor))*smoothstep(1.4,3.,px/max(minor,.000001));
      px=mix(px,max(px*.25,minor),angled);
      vec4 d=field(P*.74);
      vec4 a=field(P*2.9+d.xyz*.42);
      vec4 b=field(P*10.+a.zwy*.46);
      vec4 c=field(P*33.+b.zxy*.64);
      vec4 e=field(P*127.+c.zyx*.3);
      vec4 m=field(P*486.);
      // Fade each octave before the projected pixel spans a lattice cell.
      float l1=1.-smoothstep(.052,.22,px);
      float l2=1.-smoothstep(.013,.054,px);
      float l3=1.-smoothstep(.003,.015,px);
      float l4=1.-smoothstep(.00081,.0037,px);
      float l5=1.-smoothstep(.00018,.00097,px);
      float cloud=d.x+.56*a.w*l1+.45*b.y*l2+.36*c.y*l3+.29*e.z*l4+.2*m.z*l5;
      vec3 warped=P+.24*d.yzw+.072*a.xyz+.024*b.xyz+.005*c.xyz;
      float spacing=(.69+scale*.15)*mix(.76,1.42,seed);
      vec3 across, chips, unused;
      float edge=rift(warped/spacing,across);
      float width=max(.0001,px/spacing);
      float stress=.16+.84*smoothstep(-.21,.18,d.w+.47*a.g+.23*b.r);
      float shallow=ridge(edge,.046,width)*stress;
      core=ridge(edge,.013,width)*stress;
      float chip=rift(warped*vec3(3.25,4.1,1.6)+c.yzw*.045,chips);
      float flakes=ridge(chip,.034,px*3.);
      float lamina=abs(fract(dot(warped,vec3(.93,2.15+2.36*seed,-1.1))+a.z*.47+.035*b.y)-.5);
      float vein=ridge(lamina,.028,px*3.5);
      vec3 internal=warped/spacing-.12*normalize(localEye);
      float inner=ridge(rift(internal,unused),.038,width)*stress;
      float contour=abs(a.x+.33*b.z*l2+.14*c.x*l3+.06*e.x*l4);
      float spall=ridge(contour,.044,px*12.);
      float granules=smoothstep(.12,.48,e.y)*l4+.38*smoothstep(.22,.47,m.w)*l5;
      vec4 dust=field(P*214.+e.xyz*.69);
      float dustWeight=1.-smoothstep(.0011,.0043,px);
      vec3 powder=slope(P*214.+e.xyz*.69);
      if(angled>.001){
        vec4 blur=vec4(0.);
        vec3 fineSlope=vec3(0.);
        for(int tap=0;tap<4;tap++) {
          vec3 pos=(P+major*(float(tap)*.25-.375))*214.+e.xyz*.69;
          blur+=field(pos);
          fineSlope+=slope(pos);
        }
        dust=mix(dust,blur*.25,angled);
        powder=mix(powder,fineSlope*.25,angled);
      }
      float gleam=pow(clamp((.5+dust.z)*(.96+.42*m.b),0.,1.),9.)*dustWeight;
      fissure=shallow*.53+flakes*.35+vein*.38+spall*.46;
      snow=clamp(snow+.90*cloud+.62*fissure+.32*granules-.59*core,.025,1.);
      snow*=1.-.27*dustWeight*(.5+dust.x);
      occlusion*=1.-.22*gleam;
      occlusion*=1.-.5*core-.14*flakes;
      shards=inner*(1.-snow)*.52+granules*.25+.55*gleam;
      float shoulder=smoothstep(.002,.016,edge)*(1.-smoothstep(.016,.069,edge));
      vec3 slopeField=.45*slope(P*2.9+d.xyz*.42)*l1+.52*slope(P*10.+a.zwy*.46)*l2+
                      .49*slope(P*33.+b.zxy*.64)*l3+.41*slope(P*127.+c.zyx*.3)*l4;
      slopeField+=across*(.28*shoulder*stress*(1.-smoothstep(.009,.047,width)));
      slopeField+=chips*(.21*flakes*l3)+dustWeight*powder*(.59+.35*angled);
      N=relief(normalize(mix(plane,facet,.75)),slopeField);
      rough=clamp(.208+snow*.396+.104*b.z*l2+.049*c.z*l3+fissure*.04,.181,.705);
    #else
      // Fragments keep a scale-dependent frost coat and blue cleavages.
      // Work in body radii so even sub-metre spalls have several visible faces.
      float span=px/scale;
      vec3 uv=localPoint/scale+vec3(19.4,51.2,12.7)*seed;
      vec4 large=field(uv*2.3);
      vec4 small=field(uv*6.8+large.gbr*.64);
      float gross=1.-smoothstep(.091,.43,span);
      float fine=1.-smoothstep(.023,.145,span);
      float crack=abs(large.a+.27*small.g*fine);
      float rimlet=(1.-smoothstep(.017,.074+span,crack))*fine;
      float freeze=smoothstep(-.48,.42,.42*(seed-.5)+large.r+.58*small.b*fine);
      snow=mix(snow,.09+.87*freeze,gross);
      snow=clamp(snow+.21*rimlet,0.,1.);
      occlusion*=1.-.37*(1.-smoothstep(.0,.027,crack))*fine;
      vec3 g=slope(uv*2.3)*(.68*gross)+slope(uv*6.8+large.gbr*.64)*(.81*fine);
      N=relief(normalize(mix(plane,facet,.77)),g);
      rough=.245+.31*snow;
    #endif

    float mu=dot(L,N),nl=max(0.,mu),nv=clamp(dot(N,V),.001,1.);
    float visibility=smoothstep(-.37,.13,dot(radial,L));
    float rim=pow(1.-nv,3.);
    float hot=clamp(dot(-V,L),0.,1.);
    float scattering=.22+.78*hot*hot;
    float thickness=clamp(.12+.88*dot(radial,V),0.,1.);
    vec3 albedo=mix(vec3(.023,.153,.254),vec3(.81,.91,.97),snow);
    albedo=mix(albedo,albedo*vec3(1.08,.84,.69),smoothstep(.83,1.,seed)*.73);
    vec3 through=mix(vec3(.007,.19,.48),vec3(.22,.66,.84),snow);
    through*=scattering*(.11+.99*exp(-thickness*3.3))*(.69+.94*shards);
    vec3 ambient=vec3(.039,.068,.116)+max(0.,N.y)*vec3(.067,.118,.163);
    ambient+=vec3(.19,.104,.062)*max(0.,dot(N,vec3(-.32,-.18,-.93)));
    vec3 direct=vec3(1.33,1.23,1.13)*visibility*nl;
    vec3 H=normalize(V+L);
    float nh=clamp(dot(N,H),0.,1.);
    float vh=clamp(dot(V,H),0.,1.);
    float a2=rough*rough*rough*rough;
    float f=nh*nh*(a2-1.)+1.;
    float D=a2/max(.000001,PI*f*f);
    float F=.018+.982*pow(1.-vh,5.);
    float Smith=.5/max(.01,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
    vec3 spec=direct*min(5.5,PI*D*F*Smith);
    vec3 reflected=mix(vec3(.12,.19,.31),vec3(.38,.63,.86),.5+.5*reflect(-V,N).y);
    vec3 ice=(albedo*(ambient+direct)+through)*occlusion
             +spec+reflected*(.026+rim*.39)+shards*vec3(.18,.48,.73);
    gl_FragColor=vec4(ice,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The central cavity follows the ship, the tracking camera and the oblique
// sightline from the high camera back to the fighter after its braking burn.
function onTrack(x,y,z,r){
  if(z< -565||z>1150)return false;
  if(Math.hypot(x,y)<r+19)return true;
  if(z<220){
    const d=Math.max(0,z+464);
    if(Math.hypot(x-d*.241,y-d*.218)<r+20+d*.074)return true;
    return x>0&&Math.hypot(x-13,y-10)<r+16;
  }
  if(z<686)return Math.hypot(x-8,y-6)<r+14;
  return Math.hypot(x-23,y-Math.max(9,(z-697)*.093))<r+22;
}

export function makeIce({THREE:T,quality,seed,sun,strike}){
  const object=new T.Group();
  object.name='Ice / ballistics and shear';
  const rng=random(seed ^ 0xac38625e);
  const uniforms={sunDir:{value:sun},elapsed:{value:0},...frostMap(T,seed)};
  const materials=[false,true].map(fine=>new T.ShaderMaterial({
    name:fine?'Glacial faults / hoarfrost':'Ice fragments / far',
    defines:fine?{BOULDER:1}:{},uniforms,vertexShader:vert,fragmentShader:frag
  }));
  const s=strike;
  const near=[
    // Opening pair, lower glacial shard, then the walls of the threading path.
    [-27,11,-30,11.5], [16,-16,-55,9.65], [-59,-24,-51,8.6],
    [-48,23,-114,12], [-4,-29,-177,8.3], [21,-21,-160,10],
    [-99,-11,-225,12.5], [-31,19,-266,11], [-12,-29,-294,8],
    [41,-8,-328,11],[-35,12,-354,8.7],[-12,-29,-411,12],
    [25,-14,-462,10],[-52,29,-508,17],[31,14,-560,10],
    // Closing pass. These share the same orbital phase at the loop point.
    [-25,-2,41,9], [28,21,93,8.1], [-28,-12,119,12],
    [-13,25,176,8.1], [23,-21,232,11], [-21,7,293,8.7],
    [-32,-9,363,11], [26,-14,391,8.3],[-28,12,450,12],
    [-36,2,506,13], [24,-19,544,9.9],[-27,-13,600,11],
    [-36,26,686,15],[-21,-8,750,8],[17,-23,815,9],
    [-34,19,890,12],[-66,4,967,16], [40,-28,1032,14]
  ];
  const [x,y,z,radius]=near[0];

  const middle=[],small=[],distant=[];
  const gaussian=()=>rng()+rng()+rng()+rng()-2;
  const pow=(r0,r1,alpha)=>{const u=rng(); return (r0**alpha*(1-u)+r1**alpha*u)**(1/alpha)};
  const safe=(x,y,z,r)=>!onTrack(x,y,z,r)&&
    Math.hypot(x-s.x,y-s.y,z-s.z)>r+s.r+2&&
    (Math.abs(x)>155||near.every(([a,b,c,w])=>(x-a)**2+(y-b)**2+(z-c)**2>(w+r+.35)**2));
  // The most recent breakups leave irregular trains of smaller spalls.
  for(const [a,b,c,w] of near){
    const vx=2*rng()-1,vy=2*rng()-1;
    for(let j=0;j<33;j++){
      const d=w*(1.4+3.6*rng()),k=rng()>.66?-1:1;
      const x=a+d*(vx*k+.41*gaussian()),y=b+d*(vy*k+.27*gaussian()),z=c+d*(k+.25*gaussian());
      const r=pow(.065,1.59,-.85);
      if(safe(x,y,z,r)) (r>.5?middle:small).push([x,y,z,r]);
    }
  }
  // Density waves in the plane, with a thinner sorted population around it.
  for(let i=0;i<6300;i++){
    const x=gaussian()*377,z=3400*rng()-1590;
    const y=gaussian()*(24+52*rng())-.08*x+8*Math.sin(x*.017+z*.012);
    const r=pow(.33,8.4,-1.01);
    if(!safe(x,y,z,r))continue;
    (r>1.7?middle:small).push([x,y,z,r]);
  }
  for(let i=0;i<24400;i++){
    const x=rng()*7700-3850,z=rng()*7900-3950;
    const k=x+.285*z+34*Math.sin(z*.006);
    if(Math.abs(x)<327&&Math.abs(z)<1600||rng()>.74+.16*Math.cos(k*.012)+.12*Math.cos(k*.049))continue;
    const fade=T.MathUtils.smoothstep(Math.hypot(x,z),375,2850);
    const y=(.361*x-.09*z)*fade+gaussian()*(19+109*rng())+15*Math.sin(z*.003);
    const r=pow(1.06,14,-.87);
    if(!safe(x,y,z,r))continue;
    (r>6.8&&Math.hypot(x,z)<1750?middle:r>4.6?small:distant).push([x,y,z,r]);
  }
  const scale = new T.Vector3(), pos=new T.Vector3(), q=new T.Quaternion();
  const matrix = new T.Matrix4(), axis=new T.Vector3();
  function batch(rows,count,level,base,fine=false){
    let mesh;
    for(let j=0;j<count;j++){
      const n=Math.ceil((rows.length-j)/count);
      const geom=block(T,j+base,level,seed);
      mesh=new T.InstancedMesh(geom,materials[Number(fine)],n);
      const drift=new Float32Array(n*4);
      for(let i=0;i<n;i++){
        const [x,y,z,r]=rows[i*count+j];
        q.setFromEuler(new T.Euler(rng()*6.283,Math.asin(rng()*2-1),rng()*6.283));
        matrix.compose(pos.set(x,y,z),q,scale.setScalar(r));
        mesh.setMatrixAt(i,matrix);
        axis.set(rng()-.5,rng()-.5,rng()-.5).normalize().toArray(drift,i*4);
        drift[i*4+3]=rng();
      }
      geom.setAttribute('drift',new T.InstancedBufferAttribute(drift,4));
      mesh.name='Ice / '+(j+base);
      object.add(mesh);
    }
    return mesh;
  }
  const detail=quality==='final'?31:22;
  const target=batch([[s.x,s.y,s.z,s.r]],1,detail,115,true);
  target.name='Ice / missile target';
  batch(near,near.length,detail,1,true);
  // Measure the actual crust along the chosen closeup axis, not the larger
  // collision bound. At frame zero the GPU tumble is the identity.
  const position=new T.Vector3(x,y,z);
  const axisView=new T.Vector3(.613,.48,.725).normalize();
  const probe=new T.Raycaster(position.clone().addScaledVector(axisView,radius+1),axisView.negate());
  const hit=probe.intersectObject(object.children[1]).find(h=>h.instanceId===0);
  object.userData.closeup={position,radius:hit?radius+1-hit.distance:radius};
  batch(middle,7,3,45,true);
  batch(small,6,1,55);
  batch(distant,4,0,65);
  function update(t){
    const phase=t>=41?t-48:t;
    uniforms.elapsed.value=phase;
    target.visible=phase<s.t;
  }
  return {object,update};
}
