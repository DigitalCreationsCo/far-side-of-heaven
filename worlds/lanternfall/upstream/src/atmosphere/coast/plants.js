import * as THREE from 'three';
import {sampler} from './terrain.js';

const {cos,sin,PI}=Math;
// Rasterise a leafy spray from nested shoots and individual, tapered leaflets.
// Luminance, upper/lower leaf colour and coverage survive trilinear filtering.
export function leafAtlas(seed) {
  const random=sampler(seed ^ 41093);
  const size=512, pixels=new Uint8Array(size*size*4);
  function leaf(x,y,length,width,angle,light,tone) {
    const ca=cos(angle),sa=sin(angle), mx=Math.abs(ca*length)+width,my=Math.abs(sa*length)+width;
    for (let j=Math.max(0,Math.floor(y-my));j<Math.min(size,y+my);j++) {
      for(let i=Math.max(0,Math.floor(x-mx));i<Math.min(size,x+mx);i++) {
        const dx=i-x,dy=j-y;
        const u=(dx*ca+dy*sa)/length, v=(-dx*sa+dy*ca)/width;
        if(u*u+v*v+.21*Math.abs(u)>1) continue;
        const k=(j*size+i)*4;
        const edge=(1-.27*v+.18*u)*(Math.abs(v)<.11?1.16:1);
        pixels[k]=Math.min(255,light*edge);
        pixels[k+1]=tone;
        pixels[k+2]=Math.min(255,Math.round(128+v*114));
        pixels[k+3]=255;
      }
    }
  }
  const c=size*.5;
  for(let i=0;i<31;i++){
    const a=i*2.399963+(random()-.5)*.22;
    const reach=(.39+.49*random())*c;
    const glow=90+random()*120;
    leaf(c+cos(a)*reach*.48,c+sin(a)*reach*.48,reach*.59,2.6,a,48,8);
    for(let j=0;j<18;j++) {
      const p=(j+1)/19;
      const b=a+(j%2===0?1:-1)*(.48+random()*.78);
      const bx=c+cos(a)*reach*p, by=c+sin(a)*reach*p;
      const d=(13+38*random())*(1-.6*p);
      const shade=glow*(.56+.45*p);
      leaf(bx+cos(b)*d*.5,by+sin(b)*d*.5,d*.57,1.4,b,shade*.43,96);
      for(let q=0;q<6;q++) {
        const t=(q+1)/6, angle=b+(q%2?1:-1)*(.33+random()*.83);
        const l=3.3+7.2*random(), w=.29*l+.48;
        const x=bx+cos(b)*t*d+cos(angle)*.72*l, y=by+sin(b)*t*d+sin(angle)*.72*l;
        leaf(x,y,l,w,angle,shade*(.71+.58*random()),88+random()*158);
      }
    }
  }
  const map=new THREE.DataTexture(pixels,size,size);
  map.anisotropy=4;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipMapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// Branch forks are tapered solids. Foliage grows in three dimensions using
// overlapping fans with different inclination, orientation and crown depth.
function treeGeometry(kind,seed){
  const random=sampler(seed);
  const points=[], info=[], coords=[], faces=[];
  function add(x,y,z,u,v,ao,bark,slope) {
    points.push(x,y,z);
    info.push(ao,bark,slope);
    coords.push(u,v);
    return points.length/3-1;
  }
  function tube(centres,n){
    let start=points.length/3;
    for(let i=0;i<centres.length;i++){
      const [x,y,z,r]=centres[i];
      for(let j=0;j<n;j++){
        const a=2*PI*j/n;
        add(x+r*cos(a),y,z+r*sin(a),j/n,i/centres.length,.4+y*.34,1,0);
      }
      if(i===0) continue;
      for(let j=0;j<n;j++){
        const a=start+j,b=start+(j+1)%n;
        faces.push(a,a+n,b,b,a+n,b+n);
      }
      start+=n;
    }
  }
  function spray(x,y,z,angle,incline,width,height,ao) {
    const ca=cos(angle), sa=sin(angle), c=cos(incline), s=sin(incline);
    const start=points.length/3;
    for(let i=0;i<4;i++){
      const u=i%2,v=i>>1;
      const a=width*(u-.5),b=height*(v-.5);
      add(x+sa*a+ca*b*c,y+b*s*(Math.abs(incline)<.9?.59:1),z-ca*a+sa*b*c,u,v,ao+.11*v,0,incline);
    }
    faces.push(start,start+1,start+2,start+1,start+3,start+2);
  }
  const turn=random()*PI*2;
  if(kind===2){
    for(let i=0;i<6;i++){
      const a=turn+i*2.39996;
      const h=.37+i*.094;
      spray(cos(a)*.29,h,sin(a)*.29,a,i%2===0?.28:.48,2.3-i*.12,2.37-i*.15,.63+h*.35);
    }
    spray(0,.66,0,turn,1.34,1.96,1.08,1);
    spray(0,.66,0,turn+1.51,1.45,2.04,1.18,.94);
  } else {
    const pine=kind===1;
    const bend=pine?.11:.235;
    tube([[0,-.03,0,.112],[.07,.25,.04,.074],[0,.5,.1,.048],[-bend,.84,.04,.016]],5);
    const branches=pine?10:9;
    for(let i=0;i<branches;i++){
      const ang=turn+2.399963*i+.29*random();
      const a=cos(ang),b=sin(ang),p=i/branches;
      const y=(pine?.29:.44)+(pine?.61:.48)*p;
      const r=(.54+random()*.21)*(1-(pine?.75:.43)*p);
      const x=a*r-p*bend, z=b*r+.05;
      const w=(1.49+random()*.27)*(1-(pine?.79:.32)*p);
      if(i%2===0) tube([[.04-p*bend,y-.21,.05,.045],[x,y,z,.012]],3);
      const ao=.51+.34*p+.1*random();
      spray(x,y,z,ang,(random()-.5)*.36,w,w*.93,ao);
      spray(x,y+.05,z,ang+.5,.24+random()*.49,w*.96,w*.87,ao+.05);
      spray(x,y+.038,z,ang+1.86,-.33-random()*.38,w*.81,w*.74,ao);
      spray(x,y+.06,z,ang+.84,1.24,w*.67,.31*(1-.42*p),ao+.09);
    }
    for(let i=0;i<4;i++) spray(-bend,.92,.04,turn+i*1.2,.29*random()+.25,pine?.43:.99,pine?.39:.84,.94);
  }
  const result=new THREE.BufferGeometry();
  result.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  result.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
  result.setAttribute('botany',new THREE.Float32BufferAttribute(info,3));
  result.setIndex(faces);
  result.computeVertexNormals();
  return result;
}

export function plantForest(object, trees, material, seed) {
  const frame=new THREE.Object3D();
  const tint=new THREE.Color();
  for(let kind=0;kind<3;kind++){
    const samples=trees.filter(t=>t.kind===kind);
    if(!samples.length) continue;
    const geometry=treeGeometry(kind,seed ^ (kind*331217));
    const mesh=new THREE.InstancedMesh(geometry,material,samples.length);
    mesh.name=['Coral acacias','Spire willows','Mountain grove'][kind];
    for (let i=0;i<samples.length;i++) {
      const {x,y,z,h,w,hue,angle}=samples[i];
      frame.position.set(x,y,z);
      frame.rotation.set(.032*cos(angle),angle,.051*sin(angle*3));
      frame.scale.set(w,h,w);
      frame.updateMatrix();
      mesh.setMatrixAt(i,frame.matrix);
      mesh.setColorAt(i,tint.setRGB(hue,angle,kind));
    }
    mesh.computeBoundingSphere();
    object.add(mesh);
  }
}
