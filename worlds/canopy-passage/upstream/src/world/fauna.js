import * as THREE from 'three';
import { buildFireflies } from './fireflies.js';
import { canvas2d, canvasTexture, randomStream } from '../procedural.js';
import { pathX, terrainY, trailWidth } from './trail.js';

const tau=Math.PI*2;
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const color=hex=>new THREE.Color(hex);
const mix=(a,b,t)=>a.clone().lerp(b,t);
const ease=THREE.MathUtils.smoothstep;
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const skin=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.69,side:THREE.DoubleSide});
const feather=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.68,side:THREE.DoubleSide});
feather.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec4 plume; varying vec4 vPlume;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPlume=plume;');
  shader.fragmentShader=`varying vec4 vPlume;
    float barbWave(float phase) {
      return cos(6.2831853*phase)*(1.-smoothstep(.15,.59,fwidth(phase)));
    }
    float plumeHash(vec2 p) {return fract(sin(dot(p,vec2(63.91,125.37)))*7413.193);}
  `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float tract=vPlume.w, relief=0., satin=0.;
    if(tract>.5){
      float shaft, barb, shade;
      vec2 uv=vPlume.xy;
      if(tract<1.5){
        // Short overlapping tips on the continuous skin follow the local feather tract.
        float row=floor(uv.y), shift=mod(row,2.)*.5;
        float x=fract(uv.x+shift)-.5;
        float seed=plumeHash(vec2(floor(uv.x+shift),row));
        float tip=.78-.43*pow(abs(2.*x),1.65)+.09*(seed-.5);
        float d=fract(uv.y)-tip, aa=min(.45,fwidth(uv.y)+.24*fwidth(uv.x));
        float visible=1.-smoothstep(.29,.83,max(fwidth(uv.x),fwidth(uv.y)));
        float edge=(1.-smoothstep(.025,.105+aa,abs(d)))*visible;
        shaft=(1.-smoothstep(.012,.086+aa*.3,abs(x)))*visible;
        barb=barbWave(uv.y*6.7+abs(x)*4.6+seed);
        shade=1.+visible*((seed-.5)*.11-.21*edge+.035*shaft)+.039*barb;
        relief=visible*(.000065*shaft-.00013*edge);
      }else{
        // Each vane has a cambered rachis, two oppositely slanting webs and a free lip.
        float u=uv.x,t=uv.y,seed=vPlume.z;
        float aa=min(.62,fwidth(u));
        float detailed=1.-smoothstep(.43,1.1,aa);
        shaft=(1.-smoothstep(.025,.14+aa*.30,abs(u)))*detailed;
        float flight=step(2.5,tract);
        barb=barbWave(t*mix(7.,17.,flight)+abs(u)*(1.9+.7*t)+seed*2.4);
        float edge=smoothstep(.67,1.,abs(u))*smoothstep(.32,.85,t);
        shade=.87+.17*smoothstep(.10,.76,t)+.075*shaft+.043*barb+.038*u-.082*edge;
        relief=.000083*shaft+.000026*barb-.000062*edge;
        if(tract>3.5){
          float fleck=(1.-smoothstep(.40,1.,abs(u)))*smoothstep(.66,.86,t);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.067,.265,.285),.54*fleck);
        }
      }
      satin=smoothstep(.008,.055,diffuseColor.b-diffuseColor.r*.78);
      diffuseColor.rgb*=shade;
    }
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=tract<-.5?.18:(tract<.5?.48:mix(.80,.56,satin));`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
    vec3 crossX=cross(dpY,normal),crossY=cross(normal,dpX);
    float det=dot(dpX,crossX);
    normal=normalize(max(abs(det),1.e-13)*normal-sign(det)*(dFdx(relief)*crossX+dFdy(relief)*crossY));`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    outgoingLight+=satin*(.20+.80*grazing*grazing)*vec3(.002,.008,.014);
    if(tract<-.5){
      float reflectedSky=smoothstep(.24,.60,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
      outgoingLight+=.36*reflectedSky*diffuseColor.rgb;
    }
    #include <opaque_fragment>`);
};
const newBatch=()=>({positions:[],colors:[],indices:[]});
const plumageBatch=()=>({...newBatch(),plumes:[],tract:0});

function vertex(b,x,y,z,c,u=0,v=0,seed=0,tract=b.tract) {
  const i=b.positions.length/3;
  b.positions.push(x,y,z);b.colors.push(c.r,c.g,c.b);
  if(b.plumes)b.plumes.push(u,v,seed,tract);
  return i;
}
function body(b,sections,rings,pigment) {
  const first=b.positions.length/3;
  sections.forEach(([z,y,rx,ry,offsetX=0],j)=>{
    for(let i=0;i<rings;i++){
      const a=tau*i/rings,ny=Math.sin(a),nx=Math.cos(a);
      const c=pigment(j/(sections.length-1),ny,nx,z);
      vertex(b,offsetX+rx*nx,y+ry*ny,z,c);
      if(j>0){
        const a0=first+(j-1)*rings+i,a1=first+(j-1)*rings+(i+1)%rings;
        b.indices.push(a0,a1,a0+rings,a1,a1+rings,a0+rings);
      }
    }
  });
}
function bead(b,x,y,z,rx,ry,rz,c) {
  const slices=[];
  for(let i=0;i<9;i++){const a=-Math.PI/2+Math.PI*i/8;slices.push([z+rz*Math.sin(a),y,Math.max(rx*.005,rx*Math.cos(a)),Math.max(ry*.005,ry*Math.cos(a)),x]);}
  body(b,slices,12,()=>c);
}
function twig(b,points,radii,c,sides=7) {
  const first=b.positions.length/3;
  for(let j=0;j<points.length;j++){
    const p=points[j], d=points[Math.min(j+1,points.length-1)].clone().sub(points[Math.max(0,j-1)]).normalize();
    const a=V(0,0,1);if(Math.abs(a.dot(d))>.8)a.set(0,1,0);
    const side=a.cross(d).normalize(),up=d.clone().cross(side);
    for(let i=0;i<sides;i++){
      const angle=tau*i/sides,v=p.clone().addScaledVector(side,Math.cos(angle)*radii[j]).addScaledVector(up,Math.sin(angle)*radii[j]);
      vertex(b,v.x,v.y,v.z,c);
      if(j) {
        const a0=first+(j-1)*sides+i,a1=first+(j-1)*sides+(i+1)%sides;
        b.indices.push(a0,a1,a0+sides,a1,a1+sides,a0+sides);
      }
    }
  }
}
function vane(b,base,tip,width,across,c,shade=.17) {
  const first=b.positions.length/3;
  for(let i=0;i<=7;i++){
    const t=i/7, p=base.clone().lerp(tip,t),w=width*(.018+Math.sin(Math.PI*t)**.63)*(1.18-.4*t);
    for(let side=-1;side<=1;side++){
      const v=p.clone().addScaledVector(across,w*side);
      v.y+=w*(side===0?.19:0);
      const local=c.clone().multiplyScalar((side===0?1.05:side>0?.92:1)-t*shade);
      vertex(b,v.x,v.y,v.z,local,side,t,.5,3);
    }
    if(i)for(let k=0;k<2;k++){const a=first+(i-1)*3+k;b.indices.push(a,a+1,a+3,a+1,a+4,a+3);}
  }
}
function geometry(b) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(b.positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(b.colors,3));
  if(b.plumes)g.setAttribute('plume',new THREE.Float32BufferAttribute(b.plumes,4));
  g.setIndex(b.indices);g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}
function mesh(b,material=skin) {
  const m=new THREE.Mesh(geometry(b),material);m.castShadow=m.receiveShadow=true;return m;
}

function addPoses(m,poses) {
  const g=m.geometry;
  g.morphAttributes.position=[];
  g.morphAttributes.normal=[];
  for(const pose of poses){
    const shape=new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute(pose,3));
    shape.setIndex(g.index);shape.computeVertexNormals();
    g.morphAttributes.position.push(shape.attributes.position);
    g.morphAttributes.normal.push(shape.attributes.normal);
  }
  m.updateMorphTargets();g.computeBoundingSphere();
  return m;
}

// A smooth axial profile keeps the skin, orbital margins and contour feathers on the same surface.
function coatProfile(stations){
  return z=>{
    let row=1;while(row<stations.length-1&&z>stations[row][0])row++;
    const a=stations[row-1],b=stations[row],before=stations[Math.max(0,row-2)],after=stations[Math.min(stations.length-1,row+1)];
    const span=b[0]-a[0],t=THREE.MathUtils.clamp((z-a[0])/span,0,1),s=t*t;
    const field=k=>(2*s*t-3*s+1)*a[k]+(s*t-2*s+t)*span*(b[k]-before[k])/(b[0]-before[0])
      +(-2*s*t+3*s)*b[k]+(s*t-s)*span*(after[k]-a[k])/(after[0]-a[0]);
    return {cy:field(1),rx:field(2),ry:field(3)};
  };
}
function coatShell(batch,profile,start,end,rings,stacks,pigment,columns,pitch){
  const first=batch.positions.length/3,stride=rings+1;
  for(let j=0;j<=stacks;j++){
    const z=THREE.MathUtils.lerp(start,end,j/stacks),{cy,rx,ry}=profile(z);
    for(let i=0;i<=rings;i++){
      const az=tau*i/rings,nx=Math.cos(az),ny=Math.sin(az);
      vertex(batch,rx*nx,cy+ry*ny,z,pigment(z,ny,nx),i/rings*columns+.38*Math.sin(2*az+44*z),
        (end-z)/pitch+.95*ny+.31*Math.sin(az*3+29*z),0,1);
      if(j&&i){const q=first+j*stride+i;batch.indices.push(q-stride-1,q-stride,q-1,q-stride,q,q-1);}
    }
  }
}
function contourFeather(b,profile,z,az,length,sweep,halfWidth,lift,tone,seed){
  const first=b.positions.length/3;
  for(const [j,t] of [0,.32,.65,.88,1].entries()){
    const depth=z-length*t,{cy,rx,ry}=profile(depth),a=az+sweep*t;
    const width=halfWidth*(.015+Math.sin(Math.PI*t**.92)**.58)*(.85+.30*t);
    const arc=Math.max(.002,Math.hypot(rx*Math.sin(a),ry*Math.cos(a)));
    for(let u=-1;u<=1;u++){
      const theta=a+u*width/arc;
      const h=-.00010+lift*t**1.7+.00011*(1-Math.abs(u))*Math.sin(t*Math.PI);
      vertex(b,(rx+h)*Math.cos(theta),cy+(ry+h)*Math.sin(theta),depth,tone,u,t,seed,2);
    }
    if(j)for(let k=0;k<2;k++){
      const q=first+(j-1)*3+k;b.indices.push(q,q+3,q+1,q+1,q+3,q+4);
    }
  }
}

function shellIndicesFirst(batch){
  const shell=[],individualFeathers=[];
  for(let i=0;i<batch.indices.length;i+=3){
    const a=batch.indices[i],target=batch.plumes[4*a+3]<1.5?shell:individualFeathers;
    target.push(a,batch.indices[i+1],batch.indices[i+2]);
  }
  batch.indices=shell.concat(individualFeathers);
  return shell.length;
}

const eyeY=.0072,eyeZ=.0126;
function orbitalEye(b,profile,side,king){
  const width=.00368,height=.00312,rings=28;
  const surface=(u,v,h)=>{
    const z=eyeZ+u*width,y=eyeY+(v+.09*u)*height,{cy,rx,ry}=profile(z);
    return V(side*(rx*Math.sqrt(Math.max(.025,1-((y-cy)/ry)**2))+h),y,z);
  };
  const eyelid=color(king?0x5e6258:0x605c52),brow=color(king?0x384b4b:0x333e43);
  const irisLight=color(king?0x7b6749:0x806442),irisDark=color(0x443a2f);
  const limb=color(0x222522),pupil=color(0x111714),innerLid=color(0x918575);
  const disc=(layers,tract)=>{
    const first=b.positions.length/3;
    for(const [j,[r,h,pigment]] of layers.entries())for(let i=0;i<rings;i++){
      const az=tau*i/rings,up=Math.sin(az),front=Math.cos(az);
      const p=surface(r*front,r*up*(1-.13*Math.abs(front)),h);
      vertex(b,p.x,p.y,p.z,pigment(up,front),0,0,0,tract);
      if(j){const a=first+(j-1)*rings+i,n=first+(j-1)*rings+(i+1)%rings;
        if(side>0)b.indices.push(a,a+rings,n,n,a+rings,n+rings);
        else b.indices.push(a,n,a+rings,n,n+rings,a+rings);}
    }
  };
  disc([[1.39,.00012,()=>brow],[1.21,.00055,y=>mix(brow,eyelid,.54-.29*y)],
    [1.12,.00073,y=>mix(eyelid,innerLid,.37-.28*y)],[1.025,.00051,()=>limb]],0);
  const first=b.positions.length;
  disc([[1.045,.00049,()=>limb],[.89,.00086,()=>limb],[.785,.00103,y=>mix(irisDark,irisLight,.56-.40*y)],
    [.615,.00117,(y,x)=>mix(irisDark,irisLight,.56-.36*y+.06*x)],
    [.55,.00122,()=>pupil],[.015,.00140,()=>pupil]],-1);
  // A corneal reflection occupies a small, off-centre arc of the otherwise dark eye.
  for(const [u,v,w,h,tint] of [[.27,.41,.20,.125,0xd6ddcf],[.42,.29,.079,.057,0x98aca0],[-.48,-.30,.063,.039,0x756d5d]]){
    const center=surface(u,v,.00153),index=vertex(b,center.x,center.y,center.z,color(tint),0,0,0,-1);
    for(let k=0;k<=12;k++){
      const az=tau*k/12,p=surface(u+w*Math.cos(az),v+h*Math.sin(az),.00152);
      vertex(b,p.x,p.y,p.z,color(tint),0,0,0,-1);
      if(k)b.indices.push(index,index+k,index+k+1);
    }
  }
  return [first,b.positions.length,side];
}

function mandible(b,stations,upper,bill){
  const first=b.positions.length/3,rings=18;
  for(const [j,[z,seam,width,depth]] of stations.entries())for(let i=0;i<rings;i++){
    const az=tau*i/rings,c=Math.cos(az),s=Math.sin(az),outside=upper?s:-s;
    const relief=outside>0?Math.pow(outside,upper?1.55:.79)*depth:outside*.00028;
    const y=seam+(upper?relief:-relief);
    const tone=upper?mix(bill,color(0x526364),.59*Math.max(0,s)):mix(color(0x3d413a),color(0x737061),.34*(1-Math.abs(s)));
    vertex(b,c*width,y,z,outside<0?color(0x302821):tone);
    if(j){const a=first+(j-1)*rings+i,n=first+(j-1)*rings+(i+1)%rings;
      b.indices.push(a,n,a+rings,n,n+rings,a+rings);}
  }
}

function wingPlume(b,sign,profile,rootSpan,rootChord,endSpan,endChord,width,lift,tone,seed,kind=3){
  const first=b.positions.length/3;
  const A=profile(rootSpan),B=profile(endSpan),dz=B.lead-B.chord*endChord-A.lead+A.chord*rootChord;
  const dr=.130*(endSpan-rootSpan),len=Math.hypot(dr,dz)||1;
  for(const [j,t] of [0,.23,.49,.72,.90,1].entries()){
    const span=THREE.MathUtils.lerp(rootSpan,endSpan,t),u=THREE.MathUtils.lerp(rootChord,endChord,t);
    const p=profile(span),z=p.lead-p.chord*u;
    const half=width*(.02+Math.sin(Math.PI*t**.83)**.62)*(.87+.28*t);
    for(let k=-2;k<=2;k++){
      const v=k/2,r=span*.130-v*half*dz/len,depth=z+v*half*dr/len;
      const q=profile(THREE.MathUtils.clamp(r/.130,0,1)),chord=THREE.MathUtils.clamp((q.lead-depth)/Math.max(q.chord,.0001),0,1);
      const y=q.height+.0028*Math.sin(Math.PI*chord)+lift*(.40+.60*t)+.00038*(1-v*v)*Math.sin(t*Math.PI);
      vertex(b,sign*r,y,depth,tone,v,t,seed,kind);
    }
    if(j)for(let k=0;k<4;k++){
      const q=first+(j-1)*5+k;b.indices.push(q,q+1,q+5,q+1,q+6,q+5);
    }
  }
}

function perchFeet(anchor,yaw,crouch){
  const legs=newBatch(),axisY=V(0,1,0),grip=anchor.grip;
  const tangent=grip.tangent.clone().applyAxisAngle(axisY,-yaw).normalize();
  if(tangent.x<0)tangent.negate();
  const radial=axisY.clone().addScaledVector(tangent,-tangent.y).normalize();
  const forward=tangent.clone().cross(radial).normalize();if(forward.z<0)forward.negate();
  const center=grip.center.clone().sub(anchor).applyAxisAngle(axisY,-yaw),radius=grip.radius;
  const skinTone=color(0x896e60),scale=color(0xa38975),claw=color(0x534b3f);
  for(const side of [-1,1]){
    const foot=center.clone().addScaledVector(tangent,side*(.0088+.0033*Math.abs(tangent.x)));
    const contact=(along,angle,pad)=>foot.clone().addScaledVector(tangent,along)
      .addScaledVector(radial,(radius+pad)*Math.cos(angle)).addScaledVector(forward,(radius+pad)*Math.sin(angle));
    const ankle=contact(0,-.09,.0020),hock=V(side*.0138,.030-crouch*.75,-.0086);
    twig(legs,[V(side*.0105,.049-crouch,-.002),hock,ankle],[.00245,.00168,.00125],skinTone,9);
    for(let j=1;j<=6;j++){
      const t=.19+j*.101,start=hock.clone().lerp(ankle,t),end=hock.clone().lerp(ankle,t+.024);
      twig(legs,[start,end],[.00167-.00038*t,.00166-.00038*t],mix(skinTone,scale,.45),8);
    }
    for(const digit of [-1,0,1,2]){
      const hind=digit===2,spread=hind?-.0015:digit*.0039;
      const arc=(hind?-1:1)*Math.min(hind?1.92:2.08,(hind?.0115:digit===0?.017:.0142)/(radius+.0008));
      const joints=[ankle,contact(spread*.28,arc*.22,.00092),contact(spread*.70,arc*.53,.00079),contact(spread,arc*.83,.00057)];
      twig(legs,joints,[.00119,.00107,.00082,.00061],skinTone,8);
      bead(legs,joints[2].x,joints[2].y,joints[2].z,.00089,.00083,.00091,scale);
      twig(legs,[joints[3],contact(spread*1.05,arc,.00038),contact(spread*1.07,arc+(hind?-.14:.14),-.00012)],
        [.00065,.00038,.00007],claw,7);
    }
  }
  return geometry(legs).translate(0,crouch-.05,0);
}

function birdModel(king,anchor,yaw) {
  const root=new THREE.Group(),torso=plumageBatch(),head=plumageBatch();
  const back=color(king?0x287788:0x344653),breast=color(king?0xc58249:0xc67c42),belly=color(king?0xdba575:0xdea56c);
  const dark=color(king?0x264855:0x242c36),pale=color(0xd4d9ce),bill=color(0x303834);
  const variation=randomStream(king?4904:9912);
  const trunk=coatProfile([[-.061,.056,.0015,.0028],[-.052,.058,.0129,.0135],[-.029,.064,.0236,.0234],
    [-.005,.069,.0282,.0274],[.012,.074,.0274,.0281],[.027,.078,.0246,.0268],
    [.041,.083,.0168,.0193],[.050,.087,.0072,.0098]]);
  const plumage=(z,ny,nx)=>{
    const throat=king?0:.83*ease(z,.007,.049);
    const warm=mix(breast,belly,.07+.43*Math.max(0,-ny)+.36*(1-ease(z,-.047,.018)));
    const mantle=back.clone().multiplyScalar(.90+.14*Math.abs(nx));
    const coat=mix(warm,mantle,ease(ny+throat,-.12,.30));
    return king?coat:mix(coat,pale,ease(-z,.027,.047)*ease(ny,.31,.79));
  };
  coatShell(torso,trunk,-.061,.050,40,33,plumage,36,.0043);
  for(let row=0;row<20;row++)for(let col=0;col<32;col++){
    const az=tau*(col+.48*(row%2)+.32*(variation()-.5))/32;
    const z=.043-.0045*row+.0014*(variation()-.5);
    const ny=Math.sin(az),nx=Math.cos(az),down=ny<.18;
    if(!down&&z<.022&&z>-.026&&ny<.82)continue;
    const length=(down?.0061:.0070)+.0021*variation();
    const tone=plumage(z-length*.54,ny,nx).multiplyScalar(.91+.17*variation());
    contourFeather(torso,trunk,z,az,length,-.056*nx+.035*(variation()-.5),.00155+.00052*variation(),
      .00027+.00024*variation(),tone,variation());
  }
  const tail=plumageBatch(),tailLength=king?.050:.138;
  const ink=color(king?0x355b60:0x2b3440),underside=color(king?0x374544:0x292e32);
  // The folded rectrices overlap in a shallow arch. Its dark central pair
  // extends beyond the shorter white outer feathers of the shama.
  body(tail,[[-tailLength,-.007,.0012,.0009],[-tailLength*.92,-.0051,.0054,.0023],
    [-tailLength*.70,-.0019,.0081,.0032],[-tailLength*.42,.0005,.0098,.0044],
    [-tailLength*.17,.0006,.0108,.0051],[.007,-.0007,.0081,.0033]],18,
    (_t,ny)=>mix(underside,ink,.30+.65*Math.max(0,ny)));
  for(let i=-3;i<=3;i++){
    const rank=Math.abs(i),x=i*.003,outer=rank/3;
    const length=tailLength*(1-.23*outer**1.45);
    const tone=!king && rank>=2?mix(pale,ink,.18+.09*(3-rank)):ink;
    vane(tail,V(x,.0048-outer*.006,.003),V(x*(1.45+.27*outer),-.0059-outer*.003,-length),
      .0048,V(1,-i*.19,0).normalize(),tone,.10);
  }
  const skull=coatProfile([[-.024,-.001,.0031,.0049],[-.020,.001,.0113,.0126],[-.014,.0028,.0168,.0179],
    [-.006,.0042,.01995,.0200],[.002,.0043,.02065,.0208],[.0105,.00355,.0198,.01965],
    [.0175,.0021,.01765,.0168],[.023,-.0006,.0135,.0126],[.0283,-.0036,.0071,.0071]]);
  const crown=color(king?0x397c88:0x394c59),cheek=color(king?0xc6814d:0x303b42);
  const auricle=(z,ny,nx)=>{
    if(!king)return mix(cheek,crown,.18+.72*ease(ny,-.49,.90));
    const ear=ease(Math.abs(nx),.56,.93)*(1-ease(ny,.07,.46))*(1-ease(z,.003,.019));
    const throat=ease(-ny,.24,.76)*ease(z,-.013,.011);
    return mix(mix(crown,cheek,ear),pale,throat);
  };
  coatShell(head,skull,-.024,.0283,44,29,auricle,35,.00315);
  const kingCrown=color(0x72afb1);
  for(let row=0;row<14;row++)for(let col=0;col<35;col++){
    const z=.0249-row*.00317+.00135*(variation()-.5);
    const az=tau*(col+(row%2)*.50+.42*(variation()-.5))/35,nx=Math.cos(az),ny=Math.sin(az);
    const {cy,ry}=skull(z),y=cy+ry*ny;
    if(((z-.0021-eyeZ)/.0057)**2+((y-eyeY)/.00470)**2<1.13)continue;
    const throat=ny<-.30,length=(throat?.0048:.0050)+.0013*variation();
    const sweep=(-.125*nx+(variation()-.5)*.042)*(throat?1.32:1);
    let tone=auricle(z-.002,ny,nx).multiplyScalar(.90+.21*variation());
    if(king&&ny>.46&&row%3===1&&col%3!==0)tone=mix(tone,kingCrown,.38+.23*variation());
    contourFeather(head,skull,z,az,length,sweep,.00083+.00049*variation(),.00018+.00019*variation(),tone,variation());
    if((row+3*col)%23===0&&z<.002)contourFeather(head,skull,z-.0016,az+.030,.0038,sweep,
      .00024,.00066,tone,variation());
  }
  const last=king?.081:.053,shoulder=king?.053:.039;
  mandible(head,[[.021,-.0020,.00815,.0048],[.0287,-.00145,.00717,.00425],
    [shoulder,-.0018,.0045,.0033],[last-.006,-.00335,.00165,.00145],[last,-.0050,.00015,.00023]],true,bill);
  // The back of the gape is in shadow. Its forward slit opens through to daylight during a call.
  body(head,[[.023,-.00245,.0069,.00045],[.032,-.00242,.0053,.00043],
    [shoulder+.002,-.00272,.0027,.00032],[last-.006,-.00399,.00065,.00018]],12,()=>color(0x342a25));
  const lowerStart=head.positions.length;
  mandible(head,[[.021,-.00325,.00765,.0035],[.0287,-.0030,.00665,.0031],
    [shoulder,-.00310,.00415,.00235],[last-.0065,-.00426,.00155,.00105],[last-.0015,-.00534,.00016,.00020]],false,bill);
  const lowerEnd=head.positions.length,eyes=[];
  for(const sign of [-1,1]){
    eyes.push(orbitalEye(head,skull,sign,king));
    bead(head,sign*.00653,.00010,.0302,.00048,.00051,.00144,color(0x575a50));
    bead(head,sign*.00685,.00023,.0303,.00031,.00032,.00104,color(0x242824));
    for(let i=0;i<3;i++){
      const x=.0079+.00085*i,z=.0240-.00065*i;
      twig(head,[V(sign*x,-.0049+.00073*i,z),V(sign*(x+.0015),-.0052+.00080*i,z+.0023),
        V(sign*(x+.0020),-.0059+.00088*i,z+.0045+.00052*i)],[.00016,.00010,.000025],color(0x41423b),4);
    }
  }
  const blink=head.positions.slice(),gape=head.positions.slice();
  for(const [first,end,sign] of eyes)for(let k=first;k<end;k+=3){
    blink[k]-=sign*.00065;
    blink[k+1]=eyeY-.0002+(blink[k+1]-eyeY)*.065;
  }
  for(let k=lowerStart;k<lowerEnd;k+=3)gape[k+1]-=.24*Math.max(0,gape[k+2]-.021);

  // The flight feathers close lengthwise against the flanks; the shoulder,
  // wrist and primaries open into a cambered wing during each stroke.
  const wingShapes=[torso.positions.slice(),torso.positions.slice(),torso.positions.slice()];
  for(const sign of [-1,1]){
    const b=plumageBatch();
    const profile=t=>({x:sign*t*.130,lead:.012+.014*Math.sin(t*Math.PI)-.040*t*t,
      chord:(.032+.031*Math.sin(Math.min(1,t*1.4)*Math.PI))*(1-t**2.6),
      height:.007*Math.sin(Math.PI*t)-.010*t*t});
    for(let i=0;i<=20;i++){
      const t=i/20,p=profile(t);
      for(let j=0;j<=7;j++){
        const u=j/7,tone=mix(back,dark,.27+.32*u+.20*t);
        vertex(b,p.x,p.height+.0028*Math.sin(Math.PI*u),p.lead-p.chord*u,tone,
          t*26+.71*u,(u+.22*t)*8,0,1);
        if(i&&j){const q=i*8+j;b.indices.push(q-9,q-8,q-1,q-8,q,q-1);}
      }
    }
    for(let i=0;i<17;i++){
      const t=.018+i*.0495,end=Math.min(.998,t+.095+.072*t);
      const tone=mix(dark,back,.22+.15*(1-t)).multiplyScalar(.88+.32*variation());
      wingPlume(b,sign,profile,t,.23,end,1.01,.00365+.00048*(1-t),.00072,tone,variation());
    }
    // Greater coverts cap the remiges. The median and lesser coverts overlap their bases.
    for(let row=0;row<3;row++){
      const n=[16,18,20][row],rootChord=[.20,.065,-.014][row],endChord=[.73,.47,.24][row];
      for(let i=0;i<n;i++){
        const t=.012+(i+.40*(row%2))*.87/n,end=Math.min(.985,t+[.093,.066,.046][row]);
        const tone=mix(back,dark,.30+.12*t-.073*row).multiplyScalar(.83+.34*variation());
        wingPlume(b,sign,profile,t,rootChord,end,endChord+.020*(variation()-.5),.00275+.00044*variation(),
          .00113+row*.00030,tone,variation(),king?4:3);
      }
    }
    // The tertials lie lengthwise across the inner wing and partly cover the shorter coverts.
    for(let i=0;i<5;i++){
      const t=.015+i*.024,tone=mix(back,dark,.15+i*.054).multiplyScalar(1.07-.062*i);
      wingPlume(b,sign,profile,t,.041+i*.047,.241+i*.051,.34+i*.103,.00230+.00016*i,
        .00203+.00007*i,tone,variation());
    }
    const first=torso.positions.length/3;
    for(let k=0;k<b.positions.length;k+=3){
      const r=Math.abs(b.positions[k]),y=b.positions[k+1],z=b.positions[k+2];
      const t=Math.min(1,r/.130),p=profile(t),aft=p.lead-z,u=THREE.MathUtils.clamp(aft/Math.max(.0001,p.chord),0,1);
      const height=y-p.height;
      const foldedX=.0218+.0123*Math.sin(Math.PI*(t+.09))-.011*t+.0028*Math.sin(Math.PI*u)-.0031*u+.93*height;
      torso.positions.push(sign*foldedX,.085-t*.019-.42*aft+.30*y,.028-.099*t-.49*aft);
      const angles=[-.82+.29*t,.037*Math.sin(t*Math.PI),1.06-.36*t];
      for(let j=0;j<3;j++){
        const angle=angles[j];
        wingShapes[j].push(sign*(.015+r*Math.cos(angle)-y*Math.sin(angle)),.080+r*Math.sin(angle)+y*Math.cos(angle),
          .015+z-(j===2?.021:j===0?.006:0)*t*t);
      }
    }
    torso.colors.push(...b.colors);torso.plumes.push(...b.plumes);
    for(let k=0;k<b.indices.length;k+=3){
      const i=b.indices[k],j=b.indices[k+1],l=b.indices[k+2];
      torso.indices.push(first+i,first+(sign<0?l:j),first+(sign<0?j:l));
    }
  }
  const bodyShell=shellIndicesFirst(torso),headShell=shellIndicesFirst(head);
  const wings=addPoses(mesh(torso,feather),wingShapes),face=addPoses(mesh(head,feather),[blink,gape]);
  const crouch=king?.014:.008;
  const neck=new THREE.Group(),tailGroup=new THREE.Group(),feet=new THREE.Mesh(perchFeet(anchor,yaw,crouch),skin);
  wings.position.y=-crouch;neck.position.set(0,.091-crouch,.023);neck.add(face);
  tailGroup.position.set(0,.064-crouch,-.041);tailGroup.add(mesh(tail,feather));
  feet.castShadow=feet.receiveShadow=true;feet.position.y=.05-crouch;
  root.rotation.order='YXZ';root.add(wings,neck,tailGroup,feet);
  return {root,neck,tail:tailGroup,feet,crouch,wings:wings.morphTargetInfluences,face:face.morphTargetInfluences,
    coats:[[wings.geometry,bodyShell],[face.geometry,headShell]]};
}

function perch(scene,forest,s,side,lift) {
  const x=pathX(s)+side*(trailWidth(s)+.66),z=-s,y=terrainY(x,z);
  const candidates=(forest.perches||[]).filter(p=>Math.hypot(p.x-x,p.z-z)<2.4&&p.y>y+.5&&p.y<y+2.5);
  if(candidates.length){
    const p=candidates[0],anchor=V(p.x,p.y,p.z);
    anchor.grip={center:p.center,tangent:p.tangent,radius:p.radius};return anchor;
  }
  const b=newBatch(),c=color(0x605742);
  const base=V(x+side*.63,y-.20,z+.32),fork=V(x+side*.31,y+lift*.57,z+.14),tip=V(x,y+lift,z);
  const points=[base,V(x+side*.53,y+lift*.27,z+.27),fork,V(x+side*.13,y+lift*.84,z+.08),tip,
    V(x-side*.11,y+lift+.022,z-.06)];
  const curve=new THREE.CatmullRomCurve3(points),radii=[.046,.038,.029,.016,.0085,.003],joints=curve.getPoints(23);
  twig(b,joints,joints.map((_,i)=>{const k=i/23*5,j=Math.min(4,Math.floor(k));
    return THREE.MathUtils.lerp(radii[j],radii[j+1],k-j)*(1+.07*Math.sin(i*2.1));}),c,12);
  twig(b,[fork,V(fork.x+side*.23,fork.y+.19,fork.z+.18),V(fork.x+side*.28,fork.y+.35,fork.z+.27)],
    [.018,.010,.002],c,7);
  const wood=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85});
  wood.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 stickP;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstickP=position;');
    shader.fragmentShader='varying vec3 stickP;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float fiber=sin(stickP.x*316.+stickP.z*207.+sin(stickP.y*62.)*1.5);
      float lichen=sin(dot(stickP,vec3(68.,52.,71.)))+sin(dot(stickP,vec3(109.,128.,31.)));
      diffuseColor.rgb*=.88+.11*fiber;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.19,.132),smoothstep(1.23,1.63,lichen)*.48);
    `);
  };
  scene.add(mesh(b,wood));
  const t=.852,center=curve.getPoint(t),tangent=curve.getTangent(t).normalize();
  const radius=THREE.MathUtils.lerp(radii[4],radii[5],t*5-4),radial=V(0,1,0).addScaledVector(tangent,-tangent.y).normalize();
  const anchor=center.clone().addScaledVector(radial,radius);anchor.grip={center,tangent,radius};return anchor;
}

function skinkModel() {
  const b=newBatch(),brown=color(0x80694c),stripe=color(0x3e392e),sand=color(0xab9973);
  const profile=[[-.171,.011,.0004,.0005,.011],[-.134,.012,.003,.003,.018],[-.101,.012,.005,.004,.023],
    [-.070,.014,.008,.006,.014],[-.043,.016,.012,.008,.003],[-.014,.017,.014,.009],
    [.014,.018,.015,.010],[.035,.018,.012,.008],[.044,.021,.014,.010],
    [.057,.021,.013,.0085],[.069,.020,.009,.006],[.079,.019,.002,.002]];
  body(b,profile,22,(_t,ny,nx,z)=>{
    if(ny<-.17)return sand;
    if(Math.abs(nx)>.76&&ny<.58)return stripe;
    return brown.clone().multiplyScalar(.90+.1*Math.sin(z*620+ny*22));
  });
  for(const side of [-1,1]){
    bead(b,.012*side,.025,.055,.0024,.0024,.0026,color(0x1f211a));
    for(const z of [-.027,.026]){
      const foot=V(.027*side,.004,z-.012);
      twig(b,[V(.009*side,.015,z),V(.024*side,.010,z+.005),foot],[.0045,.0035,.0016],brown);
      for(let j=-2;j<=2;j++)twig(b,[foot,V((.032+j*.0008)*side,.0025,z-.013+j*.0035)],
        [.00115,.0003],sand,5);
    }
  }
  return mesh(b);
}

function wingPattern() {
  const ctx=canvas2d(256),rand=randomStream(8129);
  const shape=new Path2D();
  shape.moveTo(17,138);shape.bezierCurveTo(70,98,158,16,238,12);
  shape.bezierCurveTo(246,32,220,85,205,111);shape.quadraticCurveTo(193,133,172,147);
  shape.bezierCurveTo(190,150,180,170,170,178);shape.quadraticCurveTo(171,191,152,195);
  shape.quadraticCurveTo(153,206,132,203);shape.quadraticCurveTo(115,239,105,244);
  shape.quadraticCurveTo(109,215,106,208);shape.quadraticCurveTo(78,212,76,193);
  shape.quadraticCurveTo(47,197,42,169);shape.closePath();
  ctx.fillStyle='#373b31';ctx.fill(shape);ctx.save();ctx.clip(shape);
  for(let i=0;i<7600;i++){
    const x=rand()*256,y=rand()*256,v=Math.floor(rand()*75+32);
    ctx.fillStyle='rgba('+v+','+(v+4)+','+(v-3)+',.65)';ctx.fillRect(x,y,1.2,.7);
  }
  for(let i=0;i<10;i++){
    const a=(-.66+i*.165),len=198-rand()*24,ex=16+Math.cos(a)*len,ey=139+Math.sin(a)*len;
    ctx.strokeStyle='rgba(21,25,22,.78)';ctx.lineWidth=1.0;
    ctx.beginPath();ctx.moveTo(16,139);ctx.quadraticCurveTo(87,141+(ey-141)*.63,ex,ey);ctx.stroke();
  }
  for(let i=0;i<6;i++){
    const x=80+i*16,y=183-i*i*.95;
    ctx.fillStyle=i<3?'#c7c8a2':'#b9c3aa';ctx.beginPath();
    ctx.ellipse(x,y,4+i*.25,7.8,-.61,0,tau);ctx.fill();
  }
  for(let i=0;i<5;i++){
    ctx.fillStyle='#ab785c';ctx.beginPath();ctx.ellipse(67+i*17,192+Math.sin(i*.75)*6,2.6,2.1,0,0,tau);ctx.fill();
    ctx.fillStyle='#a4a991';ctx.beginPath();ctx.ellipse(204+i*5,90-i*13,2,3.3,.36,0,tau);ctx.fill();
  }
  ctx.restore();return canvasTexture(ctx.canvas);
}

function butterflyModel(material) {
  const root=new THREE.Group(),pivot=[],bodyBatch=newBatch();
  bead(bodyBatch,0,0,0,.0021,.0028,.014,color(0x39382d));bead(bodyBatch,0,.0008,.013,.0025,.0025,.0025,color(0x2e3027));
  for(const side of [-1,1]){
    twig(bodyBatch,[V(0,.001,.014),V(side*.003,.004,.020),V(side*.005,.006,.023)],[.00035,.00022,.00042],color(0x463e2f),4);
    for(const z of [-.001,.005,.009])twig(bodyBatch,[V(side*.001,0,z),V(side*.003,-.0015,z+.0014),V(side*.0042,-.0048,z+.003)],
      [.00028,.00022,.00015],color(0x51483b),4);
    const geom=new THREE.PlaneGeometry(1,1,5,4), pos=geom.attributes.position;
    for(let i=0;i<pos.count;i++){const u=geom.attributes.uv.getX(i),v=geom.attributes.uv.getY(i);
      pos.setXYZ(i,side*(u-.066)*.058,Math.sin(u*2)*.0019,(v-.46)*.059);}
    geom.computeVertexNormals();const m=new THREE.Mesh(geom,material);
    root.add(m);pivot.push(m);
  }
  twig(bodyBatch,[V(0,-.0011,.014),V(0,-.0032,.016),V(0,-.0051,.0153)],[.00029,.00021,.00012],color(0x554635),5);
  root.rotation.order='YXZ';root.add(mesh(bodyBatch));return {root,pivot};
}

function streamFrog() {
  const b=newBatch(),umber=color(0x665c42),olive=color(0x777653),throat=color(0xa7a080);
  body(b,[[-.045,.017,.004,.004],[-.034,.023,.020,.014],[-.015,.027,.025,.017],
    [.008,.026,.022,.014],[.028,.029,.021,.014],[.041,.026,.020,.010],[.053,.024,.008,.005]],28,
    (t,ny,nx)=>ny<-.25?throat:mix(umber,olive,.5+.32*Math.sin(t*24+nx*12)*Math.cos(t*11)));
  for(const side of [-1,1]){
    bead(b,.016*side,.040,.029,.007,.006,.007,olive);
    bead(b,.020*side,.041,.031,.0034,.004,.0051,color(0xa99663));
    bead(b,.0226*side,.041,.032,.0011,.00135,.0038,color(0x20241d));
    bead(b,.0234*side,.042,.033,.0004,.0007,.0007,color(0xe0e2c9));
    const thigh=V(side*.032,.016,.002),heel=V(side*.027,.009,-.044),foot=V(side*.042,.006,-.011);
    twig(b,[V(side*.010,.021,-.030),thigh,heel,foot],[.009,.010,.0045,.0034],olive,10);
    const wrist=V(side*.026,.006,.031);
    twig(b,[V(side*.017,.023,.014),V(side*.032,.011,.012),wrist],[.0046,.0038,.002],umber);
    for(let j=-1;j<=2;j++){
      const length=.01+.011*Math.cos((j-.5)*.9);
      const p=V(foot.x+side*(.005+.002*j),.003,foot.z+length+j*.004);
      twig(b,[foot,p],[.0017,.0006],umber,5);bead(b,p.x,p.y,p.z,.0014,.00065,.00175,throat);
      const q=V(wrist.x+side*(j+.5)*.003,.003,wrist.z+.009+length*.35);
      twig(b,[wrist,q],[.0012,.0005],olive,5);
    }
    for(let j=0;j<8;j++){
      const p=(j+1)/9;bead(b,side*(.012+.006*Math.sin(p*Math.PI)),.038+p*.002,
        -.032+p*.056,.0017,.0009,.0027,mix(olive,throat,.22));
    }
  }
  return mesh(b);
}

function damselflyModel(membrane) {
  const root=new THREE.Group(),b=newBatch();
  const teal=color(0x356663),black=color(0x293635);
  for(let j=0;j<8;j++){
    const z=-.027+j*.004;bead(b,0,0,z,.00075+.0005*j/8,.0008+.00035*j/8,.0024,j%3===0?black:teal);
  }
  bead(b,0,0,.005,.0019,.0022,.0047,teal);bead(b,0,0,.011,.0034,.0018,.0018,black);
  for(const side of [-1,1])for(const z of [.002,.0045,.007]){
    twig(b,[V(side*.001,0,z),V(side*.0028,-.0015,z+.0016),V(side*.002,-.0031,z+.0027)],
      [.00019,.00015,.00010],black,4);
  }
  const wingGeom=new THREE.BufferGeometry(),verts=[],ids=[],uv=[],up=[],down=[];
  for(const s of [-1,1])for(const offset of [-.003,.002]){
    const first=verts.length/3;
    for(let j=0;j<=8;j++){
      const f=j/8,wingWidth=Math.sin(Math.PI*f)**.60*.0025;
      for(const edge of [-1,1]){
        verts.push(s*(.0007+.0008*f+edge*wingWidth*.32),.0004+f*.0057+edge*wingWidth*.79,.006+offset-.023*f);
        const z=.006+offset-.012*f+edge*wingWidth;
        up.push(s*f*.0168,f*.0121+wingWidth*.20,z);
        down.push(s*f*.0182,-f*.0082+wingWidth*.20,z);
        uv.push(f,(edge+1)/2);
      }
      if(j){const a=first+(j-1)*2;ids.push(a,a+1,a+2,a+1,a+3,a+2);}
    }
  }
  wingGeom.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));wingGeom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  wingGeom.setIndex(ids);wingGeom.computeVertexNormals();
  const wings=addPoses(new THREE.Mesh(wingGeom,membrane),[up,down]);
  root.rotation.order='YXZ';root.add(mesh(b),wings);
  return {m:root,wings:wings.morphTargetInfluences};
}

const ahead=V();
function swallowPath(f,visit,p,out){
  const from=visit%2?f.b:f.a,to=visit%2?f.a:f.b,along=ease(p,0,1);
  const air=ease(p,0,.14)*(1-ease(p,.81,1)),a=(visit*.73+f.phase)+p*(7.6+f.phase*.39);
  const x=from.x+(to.x-from.x)*along+air*(.47*Math.sin(a)+.17*Math.sin(2.32*a+.8));
  const z=from.z+(to.z-from.z)*along+air*(.37*Math.cos(a*1.18)+.12*Math.sin(a*2.71));
  const y=terrainY(x,z)+.005+air*(.56+.19*Math.sin(a*1.43)+.11*Math.sin(2.91*a));
  out.set(x,y,z);return air;
}

function moveSwallowtail(f,t,dt,camera,night){
  f.root.visible=Math.min(f.a.distanceToSquared(camera.position),f.b.distanceToSquared(camera.position))<15*15;
  if(!f.root.visible)return;
  const clock=t+f.phase*2.9,visit=Math.floor(clock/f.period);
  const p=Math.min(1,(clock%f.period)/f.flight);
  const air=swallowPath(f,visit,p,f.root.position)*(1-night);
  if(air>.004){
    swallowPath(f,visit,Math.min(1,p+.002),ahead);
    ahead.sub(f.root.position);
    const yaw=Math.atan2(ahead.x,ahead.z),response=1-Math.exp(-9*dt);
    const bank=Math.atan2(Math.sin(yaw-f.root.rotation.y),Math.cos(yaw-f.root.rotation.y));
    f.root.rotation.z=THREE.MathUtils.lerp(f.root.rotation.z,THREE.MathUtils.clamp(-bank*.44,-.46,.46)*air,response);
    f.root.rotation.y=turn(f.root.rotation.y,yaw,response);
    f.root.rotation.x=-air*.49*Math.atan2(ahead.y,Math.hypot(ahead.x,ahead.z));
  }else{f.root.rotation.z*=Math.exp(-12*dt);f.root.rotation.x*=Math.exp(-12*dt);}
  const glide=ease(p,.28,.36)*(1-ease(p,.44,.52))+.78*ease(p,.66,.72)*(1-ease(p,.76,.80));
  const stroke=.70+.56*Math.sin(t*(42+f.phase)+3*Math.sin(17*p+f.phase));
  f.root.position.lerp(f.roost,night);
  const folded=.99+.12*(1-night)*Math.sin(t*.93+f.phase);
  const wing=THREE.MathUtils.lerp(folded,THREE.MathUtils.lerp(stroke,.13,glide),air);
  f.pivot[0].rotation.z=-wing;f.pivot[1].rotation.z=wing;
}

function moveDamselfly(f,t,camera,night){
  f.m.visible=f.perch.point.distanceToSquared(camera.position)<14*14;
  if(!f.m.visible)return;
  const {point,tangent,flex}=f.perch;
  const clock=t+f.phase*2.63,visit=Math.floor(clock/f.period);
  const p=THREE.MathUtils.lerp(Math.min(1,(clock%f.period)/f.flight),1,night);
  const air=ease(p,0,.19)*(1-ease(p,.78,1));
  // Follow the same small displacement as the leafFlex wind in buildUnderstory.
  const phase=point.x*.79+point.z*.33;
  const breeze=(Math.sin(t*1.17+phase)*.012+Math.sin(t*2.31+point.z*1.47)*.006)*(.70+.30*Math.sin(t*.41+point.z*.084));
  const forward=air*(.45+.25*ease(p,.18,.27)-.22*ease(p,.39,.47)+.31*ease(p,.60,.70));
  const side=air*(.17*Math.sin(f.phase+visit*.71)+.17*ease(p,.35,.48)-.12*ease(p,.61,.70));
  const rotation=f.heading+Math.sin(visit*.89+f.phase)*.49;
  f.m.position.set(point.x+flex*breeze*(1-air)+Math.sin(rotation)*forward+Math.cos(rotation)*side,
    point.y+flex*breeze*.23*(1-air)+air*(.24+.063*Math.sin(p*9.2+f.phase)),
    point.z+flex*.005*Math.sin(phase*.81+t*1.62)*(1-air)+Math.cos(rotation)*forward-Math.sin(rotation)*side);
  const yaw=Math.atan2(tangent.x,tangent.z),pitch=-Math.asin(THREE.MathUtils.clamp(tangent.y,-1,1));
  f.m.rotation.set(THREE.MathUtils.lerp(pitch,.041*Math.sin(p*9+f.phase),air),
    turn(yaw,rotation,air)+air*(.23*Math.sin(p*9.4)+ease(p,.68,.84)*1.90),air*.08*Math.sin(p*11+f.phase),'YXZ');
  const spread=ease(p,0,.09)*(1-ease(p,.90,1));
  const beat=.50+.50*Math.sin(t*(136+f.phase)+f.phase);
  f.wings[0]=spread*beat;f.wings[1]=spread*(1-beat);
}

function moveBird(f,t,camera,night){
  const distance=f.root.position.distanceToSquared(camera.position),detailed=distance<8*8;
  f.root.visible=distance<37*37;
  if(f.detailed!==detailed){
    for(const [surface,shellCount] of f.coats)surface.setDrawRange(0,detailed?Infinity:shellCount);
    f.detailed=detailed;
  }
  const clock=t+f.phase,scan=clock%(f.king?8.37:6.91);
  const look=ease(scan,.61,.82)*(1-ease(scan,1.71,2.07));
  const glance=ease(scan,3.56,3.71)*(1-ease(scan,4.26,4.58));
  const flick=ease(scan,2.34,2.49)*(1-ease(scan,2.63,3.15));
  f.neck.rotation.y=f.side*(.53*look-.34*glance)+.022*Math.sin(clock*1.4);
  f.neck.rotation.x=.038*Math.sin(clock*2.7)+.083*glance-.047*look;
  f.neck.rotation.z=f.side*.048*glance;
  f.tail.rotation.x=(f.king?.038:.156)+(f.king?.079:.32)*flick+.018*Math.sin(clock*2.1);
  const eye=(clock+.23*Math.sin(clock*.71)+1.81)%4.83;
  f.face[0]=ease(eye,2.15,2.21)*(1-ease(eye,2.22,2.31));
  const bill=clock%(f.king?13.13:11.71);
  f.face[1]=ease(bill,4.62,4.74)*(1-ease(bill,4.82,4.98))*.60;
  if(f.start<0 && night>0){
    const tucked=night*(1-ease(3.6-Math.sqrt(distance),0,1.4));
    f.neck.rotation.y=THREE.MathUtils.lerp(f.neck.rotation.y,f.side*.79,tucked);
    f.neck.rotation.x=THREE.MathUtils.lerp(f.neck.rotation.x,.21,tucked);
    f.face[0]=THREE.MathUtils.lerp(f.face[0],.93,tucked);
    f.face[1]*=1-night;
  }

  if(f.start<0){
    if(distance>6.3*6.3)f.alarmArmed=true;
    if(t>1.1&&f.alarmArmed&&distance<(4.6-2.1*night)**2){
      f.alarmArmed=false;
      if(t-f.last>19){f.start=f.last=t;f.startYaw=f.root.rotation.y;}
    }
  }
  if(f.start<0)return;
  const p=Math.min(1,(t-f.start)/f.duration),u=ease(p,.055,.93);
  const outbound=f.flights%2===0,a=outbound?f.a:f.b,b=outbound?f.b:f.a;
  const dx=b.x-a.x,dz=b.z-a.z,dist=Math.hypot(dx,dz)||1;
  const rise=4*u*(1-u),curve=(outbound?f.side:-f.side)*.41;
  const sway=curve*rise;
  f.root.position.set(a.x+dx*u+dz/dist*sway,a.y+(b.y-a.y)*u+(f.king?.74:1.06)*rise,
    a.z+dz*u-dx/dist*sway);
  const heading=Math.atan2(dx+dz/dist*curve*4*(1-2*u),dz-dx/dist*curve*4*(1-2*u));
  f.root.rotation.y=turn(f.startYaw,heading,ease(p,0,.18));
  const spread=ease(p,0,.115)*(1-ease(p,.875,1));
  const flare=ease(p,.73,.87)*(1-ease(p,.91,1));
  f.root.rotation.x=-.21*(1-2*u)*spread-.27*flare;
  f.root.rotation.z=-curve*.23*rise;
  f.neck.rotation.y*=1-spread;f.neck.rotation.x*=1-spread;f.neck.rotation.z*=1-spread;
  f.tail.rotation.x=THREE.MathUtils.lerp(f.tail.rotation.x,.015+.15*flare,spread);
  f.face[1]*=1-spread;
  const tuck=ease(p,.065,.24)*(1-ease(p,.66,.87));
  f.feet.rotation.x=1.16*tuck;f.feet.scale.y=1-.35*tuck;
  const glide=ease(p,.36,.46)*(1-ease(p,.55,.65));
  const stroke=Math.sin((t-f.start)*(f.king?60:49)+.38*Math.sin(13*p))*(1-.87*glide);
  f.wings[0]=spread*Math.max(0,-stroke);
  f.wings[1]=spread*(1-Math.abs(stroke));
  f.wings[2]=spread*Math.max(0,stroke);
  if(p===1){
    const previous=f.feet.geometry;f.feet.geometry=perchFeet(b,f.root.rotation.y,f.crouch);previous.dispose();
    f.flights++;f.start=-1;
  }
}

export function buildFauna(scene,forest) {
  const rng=randomStream(61037);
  const fireflies=buildFireflies(scene);
  const flock=[[8,-1,1.22,0],[37,1,.91,0],[87,1,1.09,1]].map(([s,side,height,king],i)=>{
    const a=perch(scene,forest,s,side,height),b=perch(scene,forest,s+6,-side,height+.45),yaw=side<0?-.57:2.73;
    const model=birdModel(king,a,yaw);
    model.root.name=king?'Stream kingfisher':'White-rumped shama';model.root.position.copy(a);
    model.root.rotation.y=yaw;scene.add(model.root);
    return {...model,a,b,phase:i*2.15,start:-1,flights:0,last:-100,alarmArmed:true,side,king,duration:1.43+a.distanceTo(b)*.063};
  });
  const skinks=[4.2,29,72].map((s,i)=>{
    const m=skinkModel(),dir=i===1?-1:1,x=pathX(s)+dir*(trailWidth(s)*.41),z=-s;
    scene.add(m);m.name='Forest skink';m.position.set(x,terrainY(x,z)+.005,z);m.rotation.y=dir*.95;
    return {m,x,z,dir,s,start:-1};
  });
  const insectMaterial=new THREE.MeshStandardMaterial({map:wingPattern(),side:THREE.DoubleSide,alphaTest:.45,roughness:.8});
  const butterflies=[14,53,81].map((s,i)=>{
    const f=butterflyModel(insectMaterial),sign=i%2?1:-1,phase=rng()*tau;
    const a=V(pathX(s)+sign*(trailWidth(s)-.07),0,-s),b=V(a.x+sign*.47,0,-s-.73);
    f.root.rotation.y=phase;f.root.name='Swallowtail';scene.add(f.root);
    const roost=V(a.x,terrainY(a.x,a.z)+.006,a.z);
    return {...f,a,b,roost,phase,period:17+i*1.73,flight:7.3+i*.81};
  });
  const frogs=[[69.3,2.1],[94.4,2.8]].map(([s,d])=>{
    const x=pathX(s)+d,z=-s,m=streamFrog();
    m.name='Stream frog';m.rotation.y=1.79;m.position.set(x,terrainY(x,z)+.002,z);scene.add(m);
    return {m,x,z,start:-1};
  });
  const wing=canvas2d(96,32);wing.fillStyle='rgba(195,197,170,.24)';wing.fillRect(0,0,96,32);
  wing.strokeStyle='rgba(84,89,69,.8)';wing.lineWidth=1;wing.strokeRect(0,0,96,32);
  for(let n=1;n<12;n++){wing.beginPath();wing.moveTo(n*8,0);wing.lineTo(n*8+5,16);wing.lineTo(n*8+2,32);wing.stroke();}
  wing.beginPath();wing.moveTo(0,13);wing.quadraticCurveTo(55,18,96,14);wing.stroke();
  const membrane=new THREE.MeshStandardMaterial({map:canvasTexture(wing.canvas),transparent:true,depthWrite:false,
    side:THREE.DoubleSide,roughness:.34,metalness:.18});
  const reeds=scene.children.find(o=>o.userData.sedgePerches)?.userData.sedgePerches||[];
  const used=[];
  const flies=[[-4.2,-97.1],[2.6,-96.7],[8.8,-95.4],[12.0,-90.1]].map(([x,z],i)=>{
    const model=damselflyModel(membrane),phase=rng()*tau;
    const anchor=V(x,terrainY(x,z)+.004,z);
    let perch=null,best=Infinity;
    for(const reed of reeds){
      const distance=reed.point.distanceToSquared(anchor);
      if(distance<best&&used.every(v=>v.distanceToSquared(reed.point)>3.6)){
        perch=reed;best=distance;
      }
    }
    perch??={point:anchor,tangent:V(Math.sin(phase),.14,Math.cos(phase)).normalize(),flex:0};
    used.push(perch.point);model.m.name='Damselfly';scene.add(model.m);
    const heading=Math.atan2(1.4-perch.point.x,-103-perch.point.z);
    return {...model,perch,heading,phase,period:13.9+i*2.39,flight:3.52+i*.27};
  });
  return {
    birds:flock.map(f=>f.root),
    update(t,dt,camera,night=0,height=640) {
      fireflies(t,night,height);
      for(const f of flock)moveBird(f,t,camera,night);
      for(const l of skinks){
        l.m.visible=l.m.position.distanceToSquared(camera.position)<17*17;
        if(l.start<0 && camera.position.distanceTo(l.m.position)<3.0)l.start=t;
        if(l.start<0)continue;
        const p=Math.min(1,(t-l.start)/.85);
        l.m.position.x=l.x+l.dir*p*1.95;l.m.position.z=l.z+p*.41+Math.sin(p*8)*.07;
        l.m.position.y=terrainY(l.m.position.x,l.m.position.z)+.004;
        l.m.rotation.y=l.dir*(1.28+Math.sin(p*42)*.12*(1-p));
      }
      for(const f of butterflies)moveSwallowtail(f,t,dt,camera,night);
      for(const f of frogs){
        f.m.visible=f.m.position.distanceToSquared(camera.position)<17*17;
        if(f.start<0 && f.m.position.distanceTo(camera.position)<2.15)f.start=t;
        if(f.start<0)continue;
        const p=Math.min(1,(t-f.start)/.40),x=f.x+p*.57,z=f.z-p*.23;
        f.m.position.set(x,terrainY(x,z)+.003+.23*Math.sin(Math.PI*p),z);
        f.m.rotation.x=Math.cos(p*Math.PI)*-.18*(1-p);
      }
      for(const f of flies)moveDamselfly(f,t,camera,night);
    },
  };
}
