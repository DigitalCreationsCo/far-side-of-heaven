import * as THREE from 'three';
import { randomStream } from '../procedural.js';
import { hash2, noise2, pathX, terrainY, trailWidth, smoothstep } from './trail.js';
import { cliffFace, cliffTop } from './cliff.js';
import { addCoarseGrid, sampleSteps, setDistantIndex } from './scene-detail.js';

const tau = Math.PI * 2;
const vec = (x,y,z) => new THREE.Vector3(x,y,z);
const bounded = (v,a,b) => Math.min(b,Math.max(a,v));

// A heaved, irregular network of checks in bark. Its vertical frequency is
// independent of the horizontal one so fine fibres survive below the plates.
function barkMaps(pale) {
  const n=512, heights=new Float32Array(n*n), albedo=new Uint8Array(n*n*4), normal=new Uint8Array(n*n*4);
  const table=Float32Array.from({length:65536},(_,i)=>hash2(i&255,(i>>8)+(pale?713:142)));
  function field(u,v,nx,ny,seed) {
    const x=u*nx,y=v*ny,ix=Math.floor(x),iy=Math.floor(y);
    const x0=(ix%nx+nx)%nx,y0=(iy%ny+ny)%ny,x1=(x0+1)%nx,y1=(y0+1)%ny;
    const sample=(a,b)=>table[(((b+seed*13)&255)<<8)|((a+seed*7)&255)];
    let fx=x-ix,fy=y-iy;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
    return (sample(x0,y0)*(1-fx)+sample(x1,y0)*fx)*(1-fy)+(sample(x0,y1)*(1-fx)+sample(x1,y1)*fx)*fy;
  }
  // At each growth fissure the face of a bark plate curls away from the next.
  // The second-nearest seed gives its uneven, inset boundary with adjacent plates.
  const cellsX=pale?13:21,cellsY=pale?12:7;
  const cells=Array.from({length:cellsX*cellsY},(_,k)=>[
    .13+.74*hash2(k,pale?520:326),.13+.74*hash2(k,pale?533:824),hash2(k,pale?144:661),
  ]);
  function cellEdges(u,v) {
    const px=u*cellsX,py=v*cellsY,ix=Math.floor(px),iy=Math.floor(py);
    let a=100,b=100,face=0;
    for(let j=iy-1;j<=iy+1;j++)for(let i=ix-1;i<=ix+1;i++){
      const cell=cells[((i%cellsX+cellsX)%cellsX)+((j%cellsY+cellsY)%cellsY)*cellsX];
      const d=(px-i-cell[0])**2+(py-j-cell[1])**2;
      if(d<a){b=a;a=d;face=cell[2];}else if(d<b)b=d;
    }
    return [Math.sqrt(b)-Math.sqrt(a),face];
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++) {
    const u=i/n,v=j/n,idx=i+j*n;
    const bend=field(u,v,7,4,2)-.5, grain=field(u,v,74,25,13),blotch=field(u,v,6,7,4);
    const ux=u+bend*.035+(field(u,v,15,8,16)-.5)*.012;
    const plates=field(ux,v,23,8,7), fine=field(ux,v,75,17,1), strip=field(ux,v,44,8,8);
    const split=(1-smoothstep(.015,.105,Math.abs(plates-.45)))*smoothstep(.13,.63,strip);
    const hair=(1-smoothstep(.007,.092,Math.abs(fine-.52)))*(.4+.6*grain);
    const peel=(1-smoothstep(.009,.085,Math.abs(field(u+bend*.03,v,12,17,3)-.48)))*(.28+.72*strip);
    const moss=smoothstep(.55,.73,blotch*.51+field(u,v,13,14,9)*.34+grain*.15);
    const warp=field(ux,v,48,29,21)-.5;
    const [edge,face]=cellEdges(ux+bend*.008+warp*.006,v+.031*bend+warp*.007);
    const flake=(1-smoothstep(.014,.100,edge))*smoothstep(.14,.62,plates*.68+strip*.32);
    const lip=Math.exp(-(((edge-.114)/.046)**2))*smoothstep(.2,.8,face);
    const lichenField=field(u,v,12,14,5)*.45+field(u,v,26,30,10)*.28+
      field(u,v,53,61,19)*.17+grain*.10;
    const lichen=smoothstep(pale?.617:.652,pale?.646:.683,lichenField);
    const rim=Math.exp(-(((lichenField-(pale?.624:.66))/.013)**2));
    const micro=hash2(i+577,j+173)-.5;
    const fibre=field(ux+warp*.005,v,137,34,24)-.5;
    const shade=(pale?97:83)+(blotch-.5)*(pale?26:22)+(strip-.5)*27+(grain-.5)*21+fibre*25
      +micro*15+(face-.5)*(pale?12:19)-split*(pale?19:29)-hair*(pale?9:15)-peel*7
      -flake*(pale?23:38)+lip*13+lichen*(pale?32:25)+rim*5;
    albedo[idx*4]=bounded(shade+(pale?9:16)-moss*12,9,238);
    albedo[idx*4+1]=bounded(shade+(pale?6:3)+moss*.8,9,238);
    albedo[idx*4+2]=bounded(shade-(pale?3:9)-moss*16+lichen*5,7,236);
    albedo[idx*4+3]=255;
    heights[idx]=.38+plates*.15+strip*.13+grain*.09+fibre*.07-split*(pale?.09:.26)-hair*(pale?.045:.14)
      -peel*.12-flake*(pale?.18:.29)+lip*.08+lichen*.067;
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++) {
    const idx=(i+j*n)*4;
    const x=(heights[j*n+(i+n-1)%n]-heights[j*n+(i+1)%n])*2.25;
    const y=(heights[((j+n-1)%n)*n+i]-heights[((j+1)%n)*n+i])*2.1;
    const length=Math.hypot(x,y,1);
    normal[idx]=127.5+127.5*x/length;normal[idx+1]=127.5+127.5*y/length;
    normal[idx+2]=127.5+127.5/length;normal[idx+3]=255;
  }
  function make(bytes,srgb) {
    const texture=new THREE.DataTexture(bytes,n,n,THREE.RGBAFormat);
    if(srgb)texture.colorSpace=THREE.SRGBColorSpace;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
    return texture;
  }
  return {map:make(albedo,true),normalMap:make(normal,false)};
}

function batch() { return {pos:[],uv:[],color:[],idx:[],far:[]}; }

function finish(b,mat,group,name) {
  if(!b.idx.length)return;
  const g=new THREE.BufferGeometry();
  for(const [attr,data,sz] of [['position',b.pos,3],['color',b.color,3],['uv',b.uv,2]])
    g.setAttribute(attr,new THREE.Float32BufferAttribute(data,sz));
  g.setIndex(b.idx);g.computeVertexNormals();g.computeBoundingSphere();
  setDistantIndex(g,b.far);
  const mesh=new THREE.Mesh(g,mat);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
}

// Parallel-transport the cross section along the branch. Long glancing light
// catches the irregular fluting without the twisting seams of Euler frames.
function timber(b,points,radii,sides,seed,tone,options={}) {
  const first=b.pos.length/3,phase=seed*1.783,phase2=seed*.726;
  const lengthUV=options.lengthUV||1.12, base=radii[0], circumference=options.circumference||Math.max(.20,base*tau/.92);
  const basis=vec(Math.cos(phase),0,Math.sin(phase)), normal=vec(0,0,0), tangent=vec(0,0,0);
  let dist=0;
  for(let j=0;j<points.length;j++) {
    const p=points[j],previous=points[Math.max(j-1,0)],next=points[Math.min(points.length-1,j+1)];
    tangent.subVectors(next,previous).normalize();
    basis.addScaledVector(tangent,-basis.dot(tangent));
    if(basis.lengthSq()<.001)basis.set(0,1,0).addScaledVector(tangent,-tangent.y);
    basis.normalize();normal.crossVectors(tangent,basis).normalize();
    if(j)dist+=p.distanceTo(previous);
    const t=j/(points.length-1), exposure=options.trunk?smoothstep(0,.17,t):1;
    const moss=options.trunk ? (1-exposure)*.35+noise2(p.x*.35,p.y*.22+p.z*.33)*.16 : .1;
    for(let k=0;k<=sides;k++) {
      const a=(k%sides)*tau/sides, sin=Math.sin(a), cos=Math.cos(a);
      const flute=Math.sin(3*a+phase+.6*t)*.063+Math.sin(5*a-phase2+t)*.048+
        Math.sin(7*a+phase2+.06*dist)*.035;
      const baseFlare=options.trunk ? Math.pow(Math.max(0,Math.cos(4*a+phase+.12*dist+.57*Math.sin(3*a+phase2))),2.7)*.29*(1-exposure):0;
      const r=radii[j]*(1+flute+baseFlare);
      b.pos.push(p.x+r*(basis.x*cos+normal.x*sin),p.y+r*(basis.y*cos+normal.y*sin),p.z+r*(basis.z*cos+normal.z*sin));
      const runoff=options.trunk?noise2(Math.cos(a)*1.9+phase+Math.sin(a)*1.55,dist*.46+phase2):.5;
      const blackening=options.trunk?(.85+.27*runoff):1;
      const dark=(.95+.03*Math.sin(a*4+phase+dist*.44))*blackening*(options.trunk?(.65+.35*exposure):1);
      b.color.push(tone[0]*dark*(1-.24*moss),tone[1]*dark*(1+.08*moss),tone[2]*dark*(1-.25*moss));
      b.uv.push(k/sides*circumference+phase,dist/lengthUV+phase2);
      if(j && k) {
        const d=first+j*(sides+1)+k,c=d-1,a0=c-(sides+1),b0=d-(sides+1);
        b.idx.push(a0,b0,c,b0,d,c);
      }
    }
  }
  // Extra rings close to the ground retain the bole's flare in the distance.
  const last=points.length-1;
  const rings=options.trunk ? (last===11?[0,2,4,6,8,10,11]:[0,2,3,5,6,7])
    : sampleSteps(last,Math.ceil(last/2));
  addCoarseGrid(b.far,first,sides+1,rings,sampleSteps(sides,options.trunk?Math.ceil(sides*.52):Math.ceil(sides*.53)+1));
}

function flange(batch,tree,angle,len,high,phase,sideBias,ground,detailed) {
  const start=batch.pos.length/3,r=tree.radius;
  const rows=detailed===2?11:detailed?9:5,cols=detailed===2?9:detailed?7:5;
  let previous,arc=0;
  for(let j=0;j<rows;j++) {
    const u=j/(rows-1),rad=r*.62+len*u,turn=angle+sideBias*Math.sin(u*2.2)+.105*Math.sin(u*3.5+phase)*u;
    const x=tree.x+rad*Math.cos(turn),z=tree.z+rad*Math.sin(turn);
    const h=high*(1-u)**(1.77+.52*Math.sin(phase))*(.83+.17*Math.cos(u*6.3+phase))
      +r*.24*Math.sin(u*10+phase)*Math.sin(Math.PI*u)*(1-u);
    const width=r*(.27+.27*(1-u)**1.4)*(1-u*.82)*(.88+.19*Math.sin(u*5+phase));
    if(previous)arc+=Math.hypot(x-previous[0],z-previous[1]);
    previous=[x,z];
    for(let col=0;col<cols;col++) {
      const v=col/(cols-1),t=v*2-1, abs=Math.abs(t);
      const cross=width*t*(.73+.32*abs);
      const xx=x-Math.sin(turn)*cross,zz=z+Math.cos(turn)*cross;
      const ridge=1-abs**(1.19+.34*Math.sin(phase+t*2.1));
      const ht=ground(xx,zz)-.09-u*u*.15+h*ridge**1.44;
      batch.pos.push(xx,ht,zz);
      const cavity=(.56+.36*(1-abs))*(.82+.17*Math.sin(u*2.8+phase)**2);
      batch.color.push(cavity*.80,cavity*.95,cavity*.72);
      batch.uv.push(phase+arc/.77,phase*.43+(t*.47+h*(1-abs))/.96);
      if(col&&j){
        const d=start+j*cols+col,c=d-1,a=c-cols,b=d-cols;
        batch.idx.push(a,b,c,b,d,c);
      }
    }
  }
  addCoarseGrid(batch.far,start,cols,sampleSteps(rows-1,Math.ceil((rows-1)/2)),
    sampleSteps(cols-1,cols>5?4:2));
}

function curve(a,b,c,d,count) {
  const arc=new THREE.CubicBezierCurve3(a,b,c,d);
  return arc.getPoints(count-1);
}

export function buildTrees(scene, economy=false) {
  const random=randomStream(691743), uniform=(a,b)=>a+(b-a)*random();
  const trees=[],crowns=[],perches=[],upperForks=[],sites=[];
  const group=new THREE.Group();group.name='Lowland rainforest trunks, lianas and buttresses';scene.add(group);
  const materials=[false,true].map(pale=>new THREE.MeshStandardMaterial({
    ...barkMaps(pale),vertexColors:true,color:0xffffff,metalness:0,roughness:pale?.77:.84,
    normalScale:new THREE.Vector2(pale?.62:1.05,pale?.62:1.05),
  }));
  const sectors=new Map();
  function sector(x,s) {
    const key=Math.floor((x+14)/(economy?12:30))+','+Math.floor(s/(economy?11:19));
    if(!sectors.has(key))sectors.set(key,[batch(),batch()]);
    return sectors.get(key);
  }
  function plant(x,s,height,radius,hero=false,cliff=false) {
    const z=-s,y=cliff?cliffTop(x)+.25:terrainY(x,z);
    if(!cliff && y<-.31)return;
    sites.push({x,z,y,height,radius,hero,cliff});
  }
  // Unequal spacing is important at walking height: a few big stems, many small shade-tolerant ones.
  for(const [s,dx,h,r] of [[-2,-3.2,24,.91],[4.7,3.7,20.2,.69],[8.6,-4.6,25,.78],
    [15.2,4.5,22,.67],[24.7,-3.4,25.5,.75],[37.8,3.8,23.1,.69],
    [47.3,-3.6,23.4,.72],[57.9,5.4,24.8,.76],[67.5,-6.3,24.4,.74]])plant(pathX(s)+dx,s,h,r,true);
  function free(x,z,space) {return !sites.some(p=>Math.hypot(p.x-x,p.z-z)<space+p.radius*.6);}
  for(let side of [-1,1]) {
    for(let s=-23+uniform(0,4);s<73;s+=uniform(3.3,6.6)) {
      const opening=smoothstep(58,80,s)*11;
      const x=pathX(s)+side*(trailWidth(s)+uniform(.95,5.65)+opening);
      const h=uniform(11.3,22.4),r=h*uniform(.016,.028);
      if(free(x,-s,2.6))plant(x,s,h,r);
    }
    for(let s=-23+random()*3;s<72;s+=uniform(2.2,5.9)){
      const opening=smoothstep(59,80,s)*12;
      const x=pathX(s)+side*(trailWidth(s)+uniform(.40,4.8)+opening);
      const h=uniform(3.8,9.5);
      if(free(x,-s,1.5))plant(x,s,h,h*uniform(.009,.016));
    }
  }
  for(let sz=-24;sz<112;sz+=5.5)for(let xx=-38;xx<40;xx+=5.8){
    const s=sz+uniform(-2.35,2.35),x=xx+uniform(-2.3,2.3),d=Math.abs(x-pathX(s));
    if(d<5.8+smoothstep(58,79,s)*10 || random()<.13 || !free(x,-s,2.9))continue;
    const h=random()<.32?uniform(6.4,13.6):uniform(14.6,26.4);
    plant(x,s,h,h*uniform(.013,.028));
  }
  for(let x=-39;x<41;x+=uniform(2.8,6.1)){
    if(Math.abs(x-1.4)<4.1)continue;
    const h=uniform(6.4,16.8);
    plant(x,-cliffFace(x,cliffTop(x))+uniform(1.5,5.8),h,h*uniform(.016,.025),false,true);
  }
  for(let treeIndex=0;treeIndex<sites.length;treeIndex++) {
    const tree=sites[treeIndex],{x,y,z,height:h,radius:r,hero}=tree,s=-z;
    const host={x,y,z,height:h,radius:r};
    trees.push(host);
    const edge=Math.abs(x-pathX(s)),sapling=h<10;
    const near=!tree.cliff&&edge<10.6&&s<77, detail=hero?2:near?1:0;
    const bark=(hero?treeIndex%3===1:random()<.43)?1:0, bucket=sector(x,s),wood=bucket[bark],vines=bucket[0];
    const light=uniform(.78,1.23),tone=[light*uniform(.89,1.06),light*uniform(.92,1.05),light*uniform(.84,1.05)];
    const lean=uniform(0,tau), baseLean=uniform(.031,sapling?.20:.136);
    const inclined=sapling?.10+.29*hash2(treeIndex,741):hash2(treeIndex,87)>.81?.145:0;
    const drift=(baseLean+inclined)*h,swivel=uniform(-1.17,1.17),phase=uniform(0,tau);
    function center(t) {
      const curl=drift*(.36*Math.sin(Math.PI*t)*Math.sin(phase)+.15*Math.sin(t*tau+.4)*Math.sin(Math.PI*t));
      return vec(x+drift*t*Math.cos(lean+swivel*(t-.5))+curl*Math.sin(lean),y+h*t,
        z+drift*t*Math.sin(lean+swivel*(t-.5))-curl*Math.cos(lean));
    }
    const levels=detail?[0,.023,.063,.135,.26,.41,.55,.67,.77,.86,.94,1]:[0,.045,.15,.36,.57,.75,.89,1];
    const profile=t=>r*(.026+.974*(1-t)**.73)*(1+(.20+.23*hash2(treeIndex,90))*Math.exp(-t*27));
    const trunk=levels.map(center);trunk[0].y-=Math.max(.23,r*.5);
    host.spine=trunk.map((p,j)=>({x:p.x,y:p.y,z:p.z,r:profile(levels[j])}));
    timber(wood,trunk,levels.map(profile),hero?23:near?(sapling?9:15):8,treeIndex+1,tone,{trunk:true});
    const ground=tree.cliff?()=>y:(px,pz)=>terrainY(px,pz);
    if(!sapling && (near || r>.47)) {
      const n=hero?7:near?5:3;
      for(let k=0;k<n;k++) {
        const rootDir=phase+(k+uniform(-.21,.21))*tau/n;
        let len=r*uniform(2.35,5.4);
        const inward=(pathX(s)-x)*Math.cos(rootDir)>0;
        if(inward&&!tree.cliff)len=Math.min(len,Math.max(.9,edge-trailWidth(s)*.75));
        flange(wood,tree,rootDir,len,r*uniform(2.1,4.25),uniform(0,tau),uniform(-.42,.42),ground,detail);
      }
    }
    const top=center(1);
    const crownSize=(sapling?uniform(.65,1.16):uniform(1.48,2.52))*(hero?1.16:1);
    crowns.push({x:top.x,y:top.y,z:top.z,radius:crownSize,treeIndex});
    const limbCount=hero?7:(near?Math.floor(uniform(4,7)):Math.floor(uniform(3,5)));
    function crown(p,size){crowns.push({x:p.x,y:p.y,z:p.z,radius:size,treeIndex});}
    for(let arm=0;arm<limbCount;arm++) {
      // True bough forks emerge along the bole. Some plagiotropic limbs sweep nearly level,
      // and a gap facing the trail lets the occasional low branch reach much farther.
      const low=arm===0 && near && (hero || sapling || random()<.53);
      const t=low?uniform(sapling?.32:.18,sapling?.49:.37):bounded(.39+(.53/limbCount)*(arm+random()),.37,.91);
      const a=center(t),dir=phase+arm*2.39996+uniform(-.47,.47);
      const span=(sapling?uniform(.13,.25):uniform(.14,.30))*h*(low?1.04:1.06-t*.24);
      const rise=span*uniform(.37,1.11)*(low?.7:1),bend=uniform(-.33,.33);
      const end=vec(a.x+span*Math.cos(dir+bend),a.y+rise,a.z+span*Math.sin(dir+bend));
      const b=vec(a.x+span*.20*Math.cos(dir-.07),a.y+rise*.48,a.z+span*.20*Math.sin(dir-.07));
      const c=vec(a.x+span*.68*Math.cos(dir+bend*.35),a.y+rise*.54,a.z+span*.68*Math.sin(dir+bend*.35));
      const count=near?7:4,armPoints=curve(a,b,c,end,count);
      const base=profile(t)*uniform(.27,.62),radii=armPoints.map((_,j)=>base*(.045+.955*(1-j/(count-1))**.77));
      timber(wood,armPoints,radii,near?8:5,treeIndex+arm*9+11,tone);
      crown(end,crownSize*(low?.72:uniform(.75,1.15)));
      if(a.y-y<6 && near) {
        const j=Math.floor((count-1)*.52),p=armPoints[j],radius=radii[j];
        const tangent=armPoints[j+1].clone().sub(armPoints[j-1]).normalize();
        const up=vec(0,1,0).addScaledVector(tangent,-tangent.y).normalize();
        const top=p.clone().addScaledVector(up,radius);
        const aboveGround=top.y-groundAt(p);
        if(aboveGround>=1 && aboveGround<=6)perches.push({x:top.x,y:top.y,z:top.z,center:p,tangent,radius});
      }
      if(arm===1 || (low&&!sapling))upperForks.push({treeIndex,p:armPoints[Math.floor(count*.6)],edge,high:h});
      const twigs=hero?3:near?2:1;
      for(let k=0;k<twigs;k++){
        const j=bounded(Math.floor((count-1)*uniform(.40,.83)),1,count-2),fork=armPoints[j];
        const heading=dir+(k%2?-1:1)*uniform(.46,1.34);
        const reach=span*uniform(.24,.64),lift=reach*uniform(.55,1.28);
        const e=vec(fork.x+reach*Math.cos(heading),fork.y+lift,fork.z+reach*Math.sin(heading));
        const mid=fork.clone().lerp(e,.50);
        mid.y-=lift*.19;mid.x+=Math.cos(dir)*reach*.14;mid.z+=Math.sin(dir)*reach*.14;
        const foot=base*uniform(.21,.46);
        timber(wood,[fork,mid,e],[foot,foot*.52,foot*.047],near?5:4,treeIndex+k+arm,tone);
        if(near&&(k===0 || (hero&&k===2)))crown(e,crownSize*uniform(.56,.83));
      }
    }
    // Stems of stranglers follow the host. A few peel away and meet it again higher up.
    if(near&&!sapling&&(hero || random()<.63)) {
      const lines=hero?3:Math.floor(uniform(1,4)),axis=uniform(0,tau);
      for(let k=0;k<lines;k++) {
        const n=hero?31:20,pts=[],rs=[],ht=uniform(.32,.84),turn=uniform(.65,2.18)*(random()<.5?-1:1);
        const phi=axis+k*uniform(.15,.9),scale=r*uniform(.027,.092);
        for(let j=0;j<n;j++) {
          const q=j/(n-1),t=q*ht,pp=center(t);
          const angle=phi+q*turn*tau+.21*Math.sin(q*9+phi)+.10*Math.sin(q*16+phase);
          const rad=profile(t)*(1.02+.15*Math.sin(q*7+phi)**2)+scale;
          pp.x+=rad*Math.cos(angle);pp.z+=rad*Math.sin(angle);
          if(j===0)pp.y=ground(pp.x,pp.z)-.14;
          pts.push(pp);rs.push(scale*(.74+.25*Math.sin(q*8+phi)**2)*(1-.48*q));
        }
        timber(vines,pts,rs,hero?7:5,treeIndex+k,[.83,.83,.64],{circumference:.20,lengthUV:1.1});
      }
    }
    if(hero && treeIndex%3!==2) {
      // A mature strangler has several supporting roots which fuse before following the host.
      const footAngle=Math.atan2(-z-s*.84,pathX(s)-x)+.55*Math.sin(treeIndex);
      const thick=r*(.095+.045*hash2(treeIndex,197));
      function cord(angle,relativeY,outward) {
        const t=relativeY/h,p=center(t),radius=profile(t)*(1.08+.07*Math.sin(angle*5+phase))+outward;
        p.x+=Math.cos(angle)*radius;p.z+=Math.sin(angle)*radius;
        return p;
      }
      const main=[],mainR=[];
      for(let j=0;j<22;j++) {
        const t=j/21,py=t*(3.5+r*2.8),ang=footAngle+.81*t+1.06*t*t+.15*Math.sin(t*7);
        const p=cord(ang,py,r*(.84*Math.exp(-t*9))+.042);
        if(j===0)p.y=ground(p.x,p.z)-.17;
        main.push(p);mainR.push(thick*(1.16-.70*t)*(.94+.13*Math.sin(t*24+phase)));
      }
      timber(bucket[1],main,mainR,9,treeIndex+81,[.85,.88,.80]);
      for(let k=0;k<3;k++) {
        const target=7+k*3,pts=[],rs=[],sign=k===1?-1:1,reach=r*(1.05+k*.22);
        for(let j=0;j<12;j++){
          const t=j/11,ang=footAngle+sign*(.65+.40*k)*(1-t)+.33*t;
          const p=cord(ang,1.85*t,reach*(1-t)**2+.04);
          p.lerp(main[target],t*t*.76);
          if(j===0)p.y=ground(p.x,p.z)-.19;
          if(j===11)p.copy(main[target]);
          pts.push(p);rs.push(thick*(.46+.29*t)*(.9+.1*Math.sin(t*4+phase)));
        }
        timber(bucket[1],pts,rs,7,treeIndex+31+k,[.77,.81,.69]);
      }
    }
  }
  // Long rattan/liana festoons only span endpoints which have physical support.
  // Their low point follows a hanging cable; a light lateral deviation prevents perfect arcs.
  for(let i=0;i<upperForks.length;i++){
    const a=upperForks[i];if(a.edge>15 || random()>.55)continue;
    let other,best=16;
    for(const b of upperForks){
      if(b.treeIndex===a.treeIndex || b.p.y-a.p.y>6 || Math.abs(a.treeIndex-b.treeIndex)<2)continue;
      const d=Math.hypot(a.p.x-b.p.x,a.p.z-b.p.z);
      if(d<3.2||d>best||Math.abs(a.p.y-b.p.y)>8)continue;
      other=b;best=d;
    }
    if(!other)continue;
    const b=other.p,pts=[],rs=[],s=-a.p.z;
    const thick=uniform(.012,.046),strength=uniform(.14,.41)*best,curl=uniform(0,tau),rotation=uniform(0,tau);
    const drop=Math.min(strength,Math.max(.32,Math.min(a.p.y,b.y)-Math.max(groundAt(a.p),groundAt(b))-3.4));
    for(let j=0;j<18;j++) {
      const f=j/17,p=a.p.clone().lerp(b,f),bow=Math.sin(Math.PI*f),grain=bow*bow;
      p.y-=drop*4*f*(1-f);
      p.x+=(.13*Math.sin(f*7+rotation)+.05*Math.sin(f*16+curl))*grain;
      p.z+=.16*Math.cos(f*9+curl)*grain;
      pts.push(p);rs.push(thick*(.88+.14*Math.cos(f*7+curl)));
    }
    const wb=sector(a.p.x,s)[0];
    timber(wb,pts,rs,5,i,[.68,.76,.58],{circumference:.14,lengthUV:1.5});
    if(random()<.54){
      const anchor=pts[Math.floor(uniform(5,14))],tendril=[],radius=[];
      const hanging=Math.min(uniform(.6,3.9),Math.max(.3,anchor.y-groundAt(anchor)-2.65));
      for(let j=0;j<11;j++){
        const u=j/10; tendril.push(vec(anchor.x+.10*u*Math.sin(u*8+curl),anchor.y-u*hanging,anchor.z+.16*u*Math.sin(u*6)));
        radius.push(Math.max(.002,thick*.49*(1-.91*u)));
      }
      timber(wb,tendril,radius,4,i+9,[.69,.74,.58]);
    }
  }
  function groundAt(p) {return terrainY(p.x,p.z);}
  // Cohorts of young trees grow at an angle into light gaps. The lower sticks
  // bifurcate sparsely and carry leaves mainly in their terminal decimetres.
  const reshoot=randomStream(0x83cf91);
  for(const side of [-1,1])for(let s=-12+reshoot()*3;s<72;s+=3.6+reshoot()*4.0) {
    const opening=smoothstep(57,80,s)*11;
    const cx=pathX(s)+side*(trailWidth(s)+1.8+reshoot()*2.7+opening),cz=-s;
    const brood=3+Math.floor(reshoot()*4);
    const heading=reshoot()*tau;
    for(let k=0;k<brood;k++) {
      const x=cx+(reshoot()-.5)*1.9,z=cz+(reshoot()-.5)*2.3;
      const y=terrainY(x,z),h=1.55+reshoot()**.72*3.9;
      const r=.013+h*(.002+.0045*reshoot()),direction=heading+(reshoot()-.5)*1.92;
      const drift=h*(.26+.37*reshoot()),bend=(reshoot()-.5)*1.05;
      const swing=reshoot()*tau,idx=trees.length,spline=[],rs=[];
      for(let j=0;j<=7;j++){
        const t=j/7,lean=drift*(.24*t+.76*t**1.48),a=direction+bend*t+.085*Math.sin(swing+t*6);
        const p=vec(x+lean*Math.cos(a),y+h*t,z+lean*Math.sin(a));
        if(!j)p.y-=.09;
        if(p.y-y<2.30 && side*(p.x-pathX(-p.z))<trailWidth(-p.z)+.32)p.x=pathX(-p.z)+side*(trailWidth(-p.z)+.32);
        spline.push(p);rs.push(r*(.063+.937*(1-t)**.66));
      }
      const wood=sector(x,-z)[k%3===0?0:1],tone= k%3===0?[.57,.63,.50]:[.77,.90,.67];
      timber(wood,spline,rs,5,idx+71,tone);
      const end=spline[7],radius=.39+.39*reshoot();
      trees.push({x,y,z,height:h,radius:r,spine:spline.map((p,j)=>({x:p.x,y:p.y,z:p.z,r:rs[j]}))});
      crowns.push({x:end.x,y:end.y,z:end.z,radius,treeIndex:idx});
      for(let twig=0;twig<2;twig++) {
        const j=3+twig,f=spline[j],d=direction+(twig?1:-1)*(.57+reshoot()*.88);
        const length=h*(.18+.26*reshoot());
        const tip=vec(f.x+length*Math.cos(d),f.y+length*(.24+.56*reshoot()),f.z+length*Math.sin(d));
        const mid=f.clone().lerp(tip,.53);mid.y-=length*.12;
        timber(wood,[f,mid,tip],[rs[j]*.47,rs[j]*.25,.0015],4,idx+twig,tone);
        if(twig || k%2===0)crowns.push({x:tip.x,y:tip.y,z:tip.z,radius:radius*(.52+.18*reshoot()),treeIndex:idx});
      }
    }
    // Taut rooted climbers scramble from the soil into the shoots, leaving short
    // slack curves where a stem rests across two young branches.
    if(brood>3) {
      const stem=trees[trees.length-1].spine,anchor=stem[5],wb=sector(cx,s)[0];
      const a=vec(cx+side*(.61+reshoot()*.65),0,cz+(reshoot()-.5)*1.25);
      a.y=groundAt(a)-.08;
      const b=vec(anchor.x,anchor.y,anchor.z);
      const c=a.clone().lerp(b,.33);c.z+=.5;c.y=a.y+.46;
      const d=a.clone().lerp(b,.75);d.x+=side*.36;d.y+=.17;
      const path=curve(a,c,d,b,11),r=.011+.011*reshoot();
      timber(wb,path,path.map((_,j)=>r*(1-j*.045)),5,Math.floor(s*13),[.66,.73,.48]);
    }
  }
  for(const sections of sectors.values())for(let i=0;i<2;i++)finish(sections[i],materials[i],group,i?'Pale and exfoliating bark':'Fissured bark, roots and lianas');
  return {trees,crowns,perches};
}
