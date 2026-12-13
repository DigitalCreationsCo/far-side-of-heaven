import * as THREE from 'three';
import { randomStream } from '../procedural.js';
import { pathX, terrainY, trailWidth } from './trail.js';

const tau=2*Math.PI;
const goldenAngle=Math.PI*(3-Math.sqrt(5));
const earth=new THREE.Color(0x735f43),wine=new THREE.Color(0x913e39);
const red=new THREE.Color(0xc85b50),rim=new THREE.Color(0xd99579);
const cream=new THREE.Color(0xe5b970),throat=new THREE.Color(0xb25d42);

// Short independent flowering shoots emerge from the rhizome below the green
// pseudostems. The corolla opens through the pocket of a still-closed bract.
function floweringShoot(batch,origin,size,open,random) {
  const {positions,colors,index}=batch;
  const ax=(random()-.5)*.05,az=(random()-.5)*.05,stalk=size*(.12+.16*random());
  const phase=random()*tau;
  function surface(rows,cols,point){
    const first=positions.length/3;
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const [x,y,z,tone]=point(i/rows,j/cols);
      positions.push(origin.x+x,origin.y+y,origin.z+z);colors.push(tone.r,tone.g,tone.b);
      if(i&&j){const d=first+i*(cols+1)+j,a=d-cols-2;index.push(a,d-1,a+1,a+1,d-1,d);}
    }
  }
  surface(10,12,(t,u)=>{
    const r=size*(.010+.003*t+.0011*Math.cos(8*tau*t))*Math.min(1,(1-t)*80+.002),angle=u*tau;
    const sheath=earth.clone().lerp(wine,.28+.34*t).multiplyScalar(.76+.21*t+.11*Math.cos(8*tau*t));
    return [ax*t+Math.cos(angle)*r,-.029+(stalk+.029)*t,az*t+Math.sin(angle)*r,sheath];
  });
  const total=18+Math.floor(random()*10),head=size*(.061+.025*random()),width=size*(.051+.017*random());
  for(let k=0;k<total;k++){
    const t=k/(total-1),a=k*goldenAngle+phase+(random()-.5)*.28,cos=Math.cos(a),sin=Math.sin(a);
    const rootR=width*(.24+.56*Math.sin(Math.PI*t)**.72)*(1-.41*t);
    const free=(.30+1.12*open)*(1-.89*t)*(.88+random()*.30);
    const breadth=(.42+.27*Math.sin(Math.PI*t))*(1-.5*t);
    const center=stalk+head*(t*1.09-.20),tipRise=head*(.77+.22*random());
    const hue=wine.clone().lerp(red,.25+.41*random()+.1*t);
    if(k<3)hue.lerp(earth,.32+.26*random());
    const twist=(random()-.5)*.25;
    surface(7,6,(v,u)=>{
      const across=2*u-1,edge=Math.abs(across);
      const bladeWidth=width*breadth*(.37*(1-v)+Math.sin(Math.PI*v)**.63+.018);
      const lobe=width*(.17*Math.sin(Math.PI*v)+free*v*v);
      const folded=.42*bladeWidth*edge**1.6;
      const radial=rootR+lobe-folded,side=bladeWidth*across+twist*v*v*width;
      const y=center+tipRise*v-(open*.67+.11)*head*v**2.3*(1-.83*t)+.27*folded;
      const margin=THREE.MathUtils.smoothstep(edge*.76+v*.28,.74,.99);
      const tone=hue.clone().lerp(rim,.46*margin).multiplyScalar(.65+.32*v+.11*Math.cos(across*3.3)+.035*Math.sin(across*23+v*2));
      return [ax+cos*radial-sin*side,y,az+sin*radial+cos*side,tone];
    });
    if(open<.6||k<total*.63||k%4!==2)continue;
    const lip=.010+size*.009;
    for(let l=0;l<3;l++){
      const angle=a+(l-1)*.96,dx=Math.cos(angle),dz=Math.sin(angle);
      surface(6,4,(v,u)=>{
        const q=2*u-1,span=lip*(.088+Math.sin(Math.PI*v)**.72)*(l===1?1:.48)*q;
        const reach=lip*v*(l===1?1.6:.68),h=tipRise*.62+lip*(v*(l===1?.61:1.29)-.90*v*v);
        const tone=throat.clone().lerp(cream,.27+.7*v+.24*q*q);
        return [ax+cos*rootR+dx*reach-dz*span,center+h+.25*span*span/lip,az+sin*rootR+dz*reach+dx*span,tone];
      });
    }
  }
}

export function plantGingerFlowers(scene,sites){
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.47});
  const selected=new Set(),random=randomStream(815580);
  const leaves=scene.getObjectByName('Understory plants').children;
  const ray=new THREE.Raycaster(),eye=new THREE.Vector3(),bud=new THREE.Vector3(),direction=new THREE.Vector3(),hits=[];
  // A low flowering shoot can occupy an open patch of litter several
  // decimetres along the rhizome from the leafy stems.
  function findOpening(site,side){
    let score=-Infinity,chosen;
    for(let k=0;k<9;k++){
      const z=site.z+(random()-.5)*1.65;
      const rootOffset=Math.abs(site.x-pathX(-z));
      const x=pathX(-z)+side*Math.max(trailWidth(-z)-.03,rootOffset-.27-random()*.69);
      const y=terrainY(x,z),position=new THREE.Vector3(x,y,z);
      bud.set(x,y+.28,z);
      let open=0;
      for(const along of [-.6,1.15]){
        const eyeZ=z+along,eyeX=pathX(-eyeZ)+side*(trailWidth(-eyeZ)*.58);
        eye.set(eyeX,terrainY(eyeX,eyeZ)+1.35,eyeZ);
        const distance=direction.subVectors(bud,eye).length();
        ray.set(eye,direction.normalize());ray.far=distance-.035;
        hits.length=0;ray.intersectObjects(leaves,false,hits);
        open+=1/(1+hits.length);
      }
      if(open>score){score=open;chosen=position;}
      if(score===2)break;
    }
    return chosen;
  }
  for(const [along,side] of [[4.7,-1],[18.3,1],[37.5,1],[53,-1],[66,1],[79,-1]]){
    let nearest=null,best=Infinity;
    for(const site of sites){
      if(selected.has(site)||Math.sign(site.x-pathX(-site.z))!==side)continue;
      const distance=Math.abs(-site.z-along)*1.45+Math.abs(site.x-pathX(-site.z))*.87;
      if(distance<best){best=distance;nearest=site;}
    }
    if(!nearest||best>12)continue;
    selected.add(nearest);
    const batch={positions:[],colors:[],index:[]},total=1+Math.floor(random()*3);
    const opening=findOpening(nearest,side);
    for(let i=0;i<total;i++){
      const z=opening.z+(i?(random()-.5)*.42:0),x=opening.x+(i?side*random()*.23:0);
      const size=(i===0?.95:.73)+random()*.37,openness=i===0?.74+random()*.24:.08+random()*.55;
      floweringShoot(batch,new THREE.Vector3(x,terrainY(x,z),z),size,openness,random);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(batch.positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(batch.colors,3));
    g.setIndex(batch.index);g.computeVertexNormals();g.computeBoundingSphere();
    const flower=new THREE.Mesh(g,material);flower.name='Basal ginger flowers';
    flower.castShadow=flower.receiveShadow=true;scene.add(flower);
  }
}
