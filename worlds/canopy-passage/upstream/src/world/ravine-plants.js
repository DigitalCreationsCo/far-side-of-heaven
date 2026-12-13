import * as THREE from 'three';
import { randomStream } from '../procedural.js';
import { cliffTop, cliffFace } from './cliff.js';
import { leafTiles, leafUV } from './leaf-textures.js';
import { noise2, pathX, terrainY } from './trail.js';

// Index the foremost rock in each patch of the wall. A buttress can project
// several metres in front of the main cliff, including at a planting site.
function rockFront(group) {
  const cell=.30, cols=289, rows=107, left=-43, bottom=-2;
  const depth=new Float32Array(cols*rows).fill(-Infinity);
  for(const mesh of group.children){
    const g=mesh.geometry,p=g.attributes.position,ix=g.index.array;
    for(let j=0;j<ix.length;j+=3){
      const a=ix[j],b=ix[j+1],c=ix[j+2];
      const x=p.getX(a),y=p.getY(a),z=p.getZ(a),bx=p.getX(b)-x,by=p.getY(b)-y,cx=p.getX(c)-x,cy=p.getY(c)-y;
      const area=bx*cy-by*cx;if(Math.abs(area)<1e-6)continue;
      const loX=Math.max(0,Math.ceil((x+Math.min(0,bx,cx)-left)/cell));
      const hiX=Math.min(cols-1,Math.floor((x+Math.max(0,bx,cx)-left)/cell));
      const loY=Math.max(0,Math.ceil((y+Math.min(0,by,cy)-bottom)/cell));
      const hiY=Math.min(rows-1,Math.floor((y+Math.max(0,by,cy)-bottom)/cell));
      for(let v=loY;v<=hiY;v++)for(let u=loX;u<=hiX;u++){
        const dx=left+u*cell-x,dy=bottom+v*cell-y;
        const s=(dx*cy-dy*cx)/area,t=(bx*dy-by*dx)/area;
        if(s<0||t<0||s+t>1)continue;
        const k=u+v*cols;
        depth[k]=Math.max(depth[k],z+s*(p.getZ(b)-z)+t*(p.getZ(c)-z));
      }
    }
  }
  return (x,y)=>{
    const a=Math.round((x-left)/cell),b=Math.round((y-bottom)/cell);
    const z=a>=0&&a<cols&&b>=0&&b<rows?depth[a+b*cols]:-Infinity;
    return Number.isFinite(z)?z:cliffFace(x,y);
  };
}

export function buildRavinePlants(scene,cliff,understory){
  const front=rockFront(cliff),rand=randomStream(85479),pos=[],uv=[],tints=[],ix=[];
  const twigs=[],woodColors=[],woodIndices=[],flex=[],sedgePerches=[];
  const mix=THREE.MathUtils.lerp, tau=Math.PI*2;
  function twig(a,b,r0,r1){
    const d=b.clone().sub(a).normalize(),n=new THREE.Vector3(d.z,0,-d.x);
    if(n.lengthSq()<.001)n.set(1,0,0);
    n.normalize();const u=new THREE.Vector3().crossVectors(d,n),off=twigs.length/3;
    for(let l=0;l<2;l++)for(let j=0;j<5;j++){
      const angle=tau*j/5,r=l?r1:r0,p=(l?b:a).clone().addScaledVector(n,Math.cos(angle)*r).addScaledVector(u,Math.sin(angle)*r);
      twigs.push(p.x,p.y,p.z);const grey=.076+.017*Math.sin(angle+.6);
      woodColors.push(grey,grey*.88,grey*.62);
    }
    for(let j=0;j<5;j++){const k=(j+1)%5;woodIndices.push(off+j,off+k,off+j+5,off+k,off+k+5,off+j+5);}
  }
  function frond(x,y,z,az,reach,rise,hang,width,tile,tone,flush=0){
    const first=pos.length/3;
    const roll=(rand()-.5)*.78,turn=(rand()-.5)*.91;
    const compound=tile>=12||tile===leafTiles.fern||tile===leafTiles.lacy;
    const exposure=.16+.58*noise2(x*.76+4,y*.59+z*.23);
    const bend=Math.min(1.35,reach+rise*.27)*exposure;
    for(let j=0;j<=5;j++){
      const t=j/5,arc=az+turn*t,curve=Math.sin(Math.PI*t),tangent=arc+Math.atan(turn*t);
      const spread=compound?.74+.26*curve:Math.max(.012,curve)**.70*(1.13-.35*t)+(tile===leafTiles.arum?.30*(1-t)**4:0);
      const fold=width*(tile===leafTiles.pinna?.24:.17)*curve;
      const px=x+Math.cos(arc)*reach*t, py=y+rise*t-hang*t*t, pz=z+Math.sin(arc)*reach*t;
      for(let k=0;k<3;k++){
        const w=(k-1)*width*spread;
        pos.push(px-Math.sin(tangent)*w,py+w*(roll+.29*t*turn)+(k===1?fold:0),pz+Math.cos(tangent)*w);
        const [u,v]=leafUV(tile,k/2,t);uv.push(u,v);
        const light=tone*(.65+.35*t)*(k===0?.93:1);
        tints.push(light*(.86+.13*t+.21*flush),light*(1-.038*flush),light*(.83+.06*t-.10*flush));
        flex.push(bend*t*t);
      }
      if(j){const a=first+(j-1)*3;for(let k=0;k<2;k++)ix.push(a+k,a+k+1,a+k+3,a+k+1,a+k+4,a+k+3);}
    }
  }
  function rosette(x,y,z,scale,ridge){
    const twist=rand()*tau, fern=rand()<.62;
    const tile=fern?(rand()<.67?leafTiles.fern:leafTiles.lacy):(rand()<.48?leafTiles.torn:leafTiles.arum);
    const n=4+Math.floor(rand()*6), light=.48+rand()*.63;
    for(let j=0;j<n;j++){
      const az=twist+j*2.39996+(rand()-.5)*.62;
      if(!ridge&&Math.sin(az)<-.18)continue;
      const len=scale*(.44+rand()*.75), outer=j/(n-1);
      frond(x,y,z,az,len*(.41+.53*outer),len*(.99-.29*outer),len*(.54+.84*outer),len*(fern?.18:.14),
        tile,light*(.83+.32*rand()));
    }
  }
  function shelf(x,y,radius){
    let best=-Infinity,ledge=y;
    for(let k=-3;k<=3;k++){
      const h=y+radius*k/3;
      const score=front(x,h-.16)-front(x,h+.16)-Math.abs(h-y)*.17;
      if(score>best){best=score;ledge=h;}
    }
    return ledge;
  }
  function trailingSpray(x,y,length,drift,tile){
    let last=new THREE.Vector3(x,y,front(x,y-.11)+.035);
    const sway=.06+.11*rand();
    for(let d=.19;d<length;d+=.18+rand()*.16){
      const t=d/length,px=x+drift*t+sway*Math.sin(t*4.5),py=y-d;
      const z=Math.max(front(px,py)+.026,mix(last.z,front(px,py)+.055,.24));
      const next=new THREE.Vector3(px,py,z);
      twig(last,next,.010-.004*t,.008-.004*t);
      const span=(.18+.18*rand())*(1-.31*t),az=(d*6.1+.4)*2.4;
      frond(px,py,z,az,span*.68,span*.17,span*(.60+.24*t),span*.23,tile,.72+.28*rand(),.3*t);
      last=next;
    }
  }
  for(let patch=0;patch<188;patch++){
    const side=rand()<.53?-1:1,x0=1.4+side*(3.35+rand()**1.55*38.5),crest=cliffTop(x0);
    const rim=patch<63, y0=rim?crest-.08:mix(.42,crest-.9,rand());
    const amount=rim?8+Math.floor(rand()*10):5+Math.floor(rand()*11);
    const mass=.32+rand()*.83;
    for(let j=0;j<amount;j++){
      const x=x0+(rand()+rand()-1)*(rim?3.4:2.60);
      if(Math.abs(x-1.4)<3.05)continue;
      let y=rim?cliffTop(x)-rand()*.76:y0+(rand()+rand()-1)*1.28;
      if(!rim){
        // Anchor on a break whose top faces upward, within the chosen damp patch.
        let best=-Infinity,ledge=y;
        for(let k=0;k<7;k++){
          const h=y+(k-3)*.29,d=front(x,h-.16)-front(x,h+.16);
          if(d>best){best=d;ledge=h;}
        }
        y=ledge;
        if(best<.10 && j%3)continue;
      }
      const z=front(x,y-.12)+(rim?-.08:.045);
      rosette(x,y,z,mass*(.47+rand()*.84)*(rim?1.23:1),rim);
    }
    if(patch%3!==1)continue;
    // Fine pendant foliage follows wet seams. Individual bunches hang free
    // between contact points instead of conforming to every bump in the rock.
    const strands=2+Math.floor(rand()*5);
    for(let r=0;r<strands;r++){
      const x=x0+(rand()-.5)*1.6, start=Math.min(cliffTop(x)-.06,y0+.2+rand()*.35);
      const length=.68+rand()**1.2*(rim?4.5:2.65), drift=(rand()-.5)*.51;
      let z=front(x,start)+.06,last=new THREE.Vector3(x,start,z);
      for(let d=0;d<length;d+=.20+rand()*.17){
        const t=d/length,px=x+drift*t+.12*Math.sin(t*5+patch),py=start-d;
        z=Math.max(front(px,py)+.035,mix(z,front(px,py)+.07,.20));
        const point=new THREE.Vector3(px,py,z);
        if(d>0)twig(last,point,.012-.005*t,.010-.005*t);
        last=point;
        const span=(.23+rand()*.26)*(1-.42*t),az=(r+d*6)*2.4;
        frond(px,py,z,az,span*.64,span*.10,span*.70,span*.13,
          r%3?leafTiles.elliptic:leafTiles.lacy,.57+.45*noise2(px,py));
      }
    }
  }
  // Each woody pocket follows a fissure down and sideways with ferns, trailing
  // roots and a few sunward shoots. The bare ribs between pockets stay visible.
  const bushes=[[-5.2,18.7,1.3],[-8.4,12.7,1.5],[-10.3,7.2,1.6],[-13.1,19.1,2.1],
    [-16,7.8,1.2],[-20.4,21.3,1.8],[-4.8,4.7,.83],[6.6,19.7,.94],[8.3,13.6,1.4],
    [10.9,9.6,1.8],[14.2,7,1.5],[12.9,21.2,1.8],[18.5,14.7,2.0],[24,17.5,1.55]];
  for(let x=-37;x<39;x+=1.4+rand()**.72*4.5){
    if(Math.abs(x-1.4)>4.1)bushes.push([x,cliffTop(x)-.13,.8+rand()**.85*1.8]);
  }
  for(const [x,seedY,size] of bushes){
    const h=Math.min(cliffTop(x)-.10,shelf(x,seedY,.82)),z=front(x,h-.10);
    const root=new THREE.Vector3(x,h-.07,z-.09),twist=rand()*tau;
    const lean=rand()<.5?-1:1,slope=lean*(.15+rand()*.33),sprawl=rand()<.55;
    const foliage=rand()<.62?leafTiles.elliptic:leafTiles.sprig;
    const foot=root.clone().add(new THREE.Vector3(-.31*size,-.48*size,-.58*size));
    twig(foot,root,size*.095,size*.070);
    for(let r=0;r<4;r++){
      const xx=x+(rand()-.5)*.78*size,yy=h-.21-rand()*.58*size;
      const anchor=new THREE.Vector3(xx,yy,Math.min(z-.08,front(xx,yy)-.09)),elbow=root.clone().lerp(anchor,.49);
      elbow.z+=.12*size;twig(root,elbow,size*.032,size*.019);twig(elbow,anchor,size*.019,size*.002);
    }
    const pocket=7+Math.floor(rand()*6),length=size*(1.16+rand()*1.15);
    for(let i=0;i<pocket;i++){
      const along=(rand()+rand()-.88)*length,px=x+along;
      if(Math.abs(px-1.4)<3.35)continue;
      const py=Math.min(cliffTop(px)-.09,shelf(px,h+along*slope+(rand()-.5)*.51*size,.48));
      const surface=front(px,py-.11);
      rosette(px,py,surface+.025,size*(.36+.48*rand())*(1-.23*Math.abs(along)/length),false);
      if(i===1||i===4)trailingSpray(px,py,size*(.72+rand()*1.63),lean*size*(.12+rand()*.39),foliage);
    }
    const fork=root.clone().add(new THREE.Vector3(lean*size*(sprawl?.41:.21),size*(sprawl?.17:.43),.26*size));
    twig(root,fork,size*.067,size*.043);
    const arms=4+Math.floor(rand()*3);
    for(let j=0;j<arms;j++){
      const angle=twist+j*2.39+rand()*.75,reach=size*(.53+rand()*.63);
      const dx=(Math.cos(angle)*(sprawl?1.13:.74)+lean*.31)*reach;
      const dz=(.33+.41*Math.sin(angle))*reach;
      const dy=reach*(sprawl?.10+rand()*.64:.55+rand()*.82)*(j===0?1.32:1);
      const origin=root.clone().lerp(fork,.30+.70*rand());
      const elbow=origin.clone().add(new THREE.Vector3(dx*.46,dy*(.32+.38*rand()),dz*.58));
      const tip=origin.clone().add(new THREE.Vector3(dx,dy,dz));
      twig(origin,elbow,size*.033,size*.019);twig(elbow,tip,size*.019,size*.005);
      const shoots=3+Math.floor(rand()*3);
      for(let k=0;k<shoots;k++){
        const t=(k+.42)/shoots,side=(k%2?1:-1)*(.17+.26*rand())*size;
        const a=elbow.clone().lerp(tip,t);
        const end=a.clone().add(new THREE.Vector3(-Math.sin(angle)*side+dx*.14,size*(.04+.23*rand()),Math.cos(angle)*side));
        twig(a,end,size*.011,size*.0034);
        const flush=t*t*(.3+.5*rand()),shade=(.75+.30*t)*(.85+.28*rand());
        for(let l=0;l<4;l++){
          const start=a.clone().lerp(end,.17+l*.23),az=angle+(l%2?-.90:1.12)+(rand()-.5)*.66;
          const len=(.36+rand()*.26)*size*(1-.27*flush);
          frond(start.x,start.y,start.z,az,len*(.63+.27*rand()),len*(.34+.41*flush),
            len*(.61+.34*rand()-.26*flush),len*(.22+.11*rand()),foliage,shade*(.93+.28*rand()),flush);
        }
      }
    }
  }
  // Sedges colonise the damp lip of the pool and quieter bends of its outlet.
  // Choose patches by actual height above the waterline, leaving bare mud
  // between colonies and the final footfall clear.
  for(let i=0;i<3700;i++){
    const x=-15+35*rand(),z=-101+27*rand(),h=terrainY(x,z);
    if(h<-.48||h>-.07||noise2(x*.46+9,z*.34)<.37)continue;
    if(z>-96.4 && Math.abs(x-pathX(-z))<2.4)continue;
    if(rand()<.4)continue;
    const height=.22+rand()**1.3*.67,heading=rand()*tau;
    for(let j=0;j<5+height*5;j++){
      const span=height*(.55+.55*rand()),tilt=.18+rand()*.80;
      const bx=x+(rand()-.5)*.11,bz=z+(rand()-.5)*.10,az=heading+j*2.4;
      frond(bx,h-.044,bz,az,span*tilt,span*1.44,span*(.33+.71*tilt),span*(.022+.023*rand()),
        j%8===0?leafTiles.bronze:leafTiles.pinna,.76+rand()*.51);
      if(j===1&&z<-88&&z>-99.5&&h>-.43){
        const k=pos.length-15; // centre of the penultimate ring
        sedgePerches.push({
          point:new THREE.Vector3(pos[k],pos[k+1]+.004,pos[k+2]),
          tangent:new THREE.Vector3(pos[k+9]-pos[k-9],pos[k+10]-pos[k-8],pos[k+11]-pos[k-7]).normalize(),
          flex:flex[k/3],
        });
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
  g.setAttribute('leafFlex',new THREE.Float32BufferAttribute(flex,1));
  g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();
  const skin=understory.group.children[0].material;
  const m=new THREE.MeshStandardMaterial({map:skin.map,bumpMap:skin.bumpMap,bumpScale:.0019,roughnessMap:skin.roughnessMap,
    vertexColors:true,roughness:.84,side:THREE.DoubleSide,alphaTest:.29});
  m.onBeforeCompile=skin.onBeforeCompile;
  const plants=new THREE.Mesh(g,m);plants.name='Filmy ferns and pendulous growth on the wet escarpment';
  plants.receiveShadow=true;
  const stems=new THREE.BufferGeometry();
  stems.setAttribute('position',new THREE.Float32BufferAttribute(twigs,3));
  stems.setAttribute('color',new THREE.Float32BufferAttribute(woodColors,3));stems.setIndex(woodIndices);
  stems.computeVertexNormals();stems.computeBoundingSphere();
  const shrub=new THREE.Mesh(stems,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.77}));
  shrub.name='Ravine shrubs and pendent vine stems';shrub.receiveShadow=true;
  const garden=new THREE.Group();garden.name='Vegetation of the wet ravine';garden.userData.poolReflection=true;
  garden.userData.sedgePerches=sedgePerches;
  garden.add(plants,shrub);scene.add(garden);return garden;
}
