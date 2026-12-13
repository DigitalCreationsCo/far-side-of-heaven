import * as THREE from 'three';

const sides=[-1,1], TAU=Math.PI*2;

// A pair of offset telemetry dishes. The backs show a folding rib cage and
// individually toned reflector petals. Their yokes disappear into the deck.
function dish(b,position,r,azimuth,tip){
  const origin=new THREE.Vector3(...position);
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-tip,azimuth,0,'YXZ'));
  const p=(u,v,w)=>new THREE.Vector3(u,v,w).applyQuaternion(q).multiplyScalar(r).add(origin).toArray();
  const polar=(a,f,d)=>p(f*Math.cos(a),f*Math.sin(a),d);
  const [x,y,z]=position;
  b.rod('slate',[x,y-1.29*r,z],[x,y,z],r*.36);
  b.rod('copper',[x,y-1.12*r,z],[x,y-.94*r,z],r*.55);
  b.rod('iron',p(0,0,-.39),p(0,0,.24),r*.28);
  b.ring('bronze',p(0,0,.22),r,.056*r,q,.65);
  b.ring('steel',p(0,0,.075),r*.57,.042*r,q,.72);
  for(let j=0;j<24;j++){
    const a=j*TAU/24,d=(j+1)*TAU/24;
    if(b.sister&&j===6)continue;
    const A=polar(a,1,.22),B=polar(d,1,.22);
    const C=polar(a,.57,.075),D=polar(d,.57,.075);
    b.patch(j%5?'armor':'iron',[A,B,D,C],.64+b.rand()*.37);
    b.patch('slate',[C,D,p(0,0,0)],.83);
    if(j%6===0)b.rod('steel',A,p(0,0,.84),.027*r);
    b.level=1;
    b.rod(j%3?'bronze':'iron',p(0,0,-.31),A,.026*r,.76);
    b.rod('iron',C,A,.019*r,.83);
    b.level=0;
  }
  b.rod('black',p(0,0,.64),p(0,0,.93),.126*r);
  b.rod('crimson',p(0,0,.91),p(0,0,.971),.095*r);
}

export function outfit(b,i){
  const s=b.sister?-1:1;
  if(i===0){
    dish(b,[s*44,123,-754],15,1.75*s,.48);
    dish(b,[-s*32,103,-365],11,-1.07*s,.81);
    for(const side of sides){
      // Under the optical well the camera skims the service chase. Leave
      // a broad dark slot between the two illuminated inspection strips.
      const x=side*21;
      b.block('black',[x,-140.89,-1065],[13,1.7,39],null,.74);
      b.block('copper',[x,-141.81,-1065],[7.5,.67,33],null,.55);
      b.block('black',[x,-142.26,-1065],[5,.45,29],null,.81);
      b.block('crimson',[x,-142.54,-1065],[2.7,.32,25],null,.83);
      for(const e of sides){
        b.rod('iron',[x+e*8.1,-140.35,-1089],[x+e*8.1,-141.99,-1037],1.36,.65);
        b.rod('copper',[x+e*8.4,-141.43,-1089],[x+e*8.4,-143.18,-1037],.59,.77);
        b.level=1;
        for(let k=0;k<10;k++){
          const z=-1087+k*4.86;
          const y=-141.28-k*.17;
          b.block(k%4?'slate':'armor',[x+e*7.6,y,z],[4.8,2.83,2.85],null,.74);
          b.rod('steel',[x+e*7.6,y-1.3,z],[x+e*7.6,y-1.87,z],.72,.69);
          b.rod('black',[x+e*7.6,y-1.83,z],[x+e*7.6,y-1.96,z],.33,.46);
        }
        b.level=0;
      }
      for(let k=0;k<9;k++)b.box('iron',[x,-142.85,-1075+k*2.5],[6.2,.41,.56],[.12,.27*side,0],.81);
      for(let k=0;k<17;k++){
        const z=-1006+k*40,x=21*side;
        b.block('slate',[x,-146.11,z],[5,.85,20]);
        b.box(k%4?'crimson':'amber',[x,-146.61,z-2],[2,.36,k%4?6.6:11],null,.84);
        b.level=1;
        for(let j=0;j<3;j++)b.box(j===1?'steel':'iron',[x,-146.84,z-3.2+3*j],[4,.5,.73]);
        b.level=0;
      }
      // Survey rails bordering the dark rear of the thick foredeck.
      for(let j=0;j<3;j++){
        const z=-393+23*j;
        b.block('slate',[side*59,89.4,z],[19,2.6,18],null,.59);
        b.block('iron',[side*59,91,z],[16,1,15],null,.76);
        for(let u=0;u<5;u++){
          b.block(u===2?'copper':'black',[side*(54+u*2.6),91.8,z],[1.7,1,12]);
          b.level=1;
          b.box(u===1?'amber':'steel',[side*(54+u*2.6),92.41,z+2],[1.3,.4,3.9],null,.78);
          b.level=0;
        }
      }
    }
  }
  if(i===1)for(const side of sides){
    for(let j=0;j<5;j++) {
      const x=side*50,z=-86+43*j;
      b.block('slate',[x,74,z],[13,6.2,34]);
      b.block('bronze',[x,76,z],[10,3.8,30]);
      for(let k=0;k<7;k++){
        const Z=z+(k-3)*4.1;
        b.block('black',[x,78.2,Z],[8.4,1.8,3.71]);
        b.box((k+j)%5===1?'crimson':b.rand()<.33?'amber':'iron',[x,79.2,Z],[6,.54,1.41],null,.87);
      }
    }
  }
  if(i===2){
    // Break the large drive bulkhead into recessed radial service trunks.
    for(const sign of sides)for(const v of sides){
      const q=sign*v;
      const p=(x,y,z)=>[sign*x,v*y,z];
      b.block('slate',p(13,9,870),[24,15,9],[0,0,.21*q]);
      b.block('iron',p(12,9,876),[22,10,6],[0,0,.21*q],.7);
      b.block('bronze',p(13,8,880),[17,6,4],[0,0,.21*q]);
      b.block('black',p(13,8,882),[12,4,2],[0,0,.21*q]);
      b.box('crimson',p(13,8,883),[9,2,1],[0,0,.21*q],1.6);
      for(let j=0;j<5;j++){
        const x=29+j*8;
        b.rod('slate',p(x,2,865),p(x,2,895-j*3),3.85,.73);
        b.rod(j%2?'copper':'steel',p(x,2,889-j*3),p(x,2,899-j*3),2.8,.85);
        b.rod('iron',p(x,2,897-j*3),p(x+6,11,920),1.55);
        b.block('steel',p(x+6,11,920),[7,5,6]);
        b.rod('bronze',p(x+6,11,920),p(x+7,20,927),1.2);
      }
      b.rod('slate',p(28,11,920),p(73,11,920),2.51);
      b.rod('iron',p(72,11,920),p(78,34,932),3.5);
      b.rod('steel',p(28,11,920),p(16,34,940),3.5);
    }
  }
}
