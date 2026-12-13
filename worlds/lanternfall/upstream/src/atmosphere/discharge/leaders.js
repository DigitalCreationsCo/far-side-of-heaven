import * as THREE from 'three';

// Large-scale inflections in the conducting channel, in metres relative
// to the illumination centre. Keep the three strokes visually distinct.
export const peaks=[14.44,15.24,15.77];
const paths=[
  [[-132,674,-90],[-90,490,-80],[19,298,-60],[-52,196,4],
    [-28,110,-19],[0,0,0],[-62,-124,60],[7,-203,91],[28,-318,48],
    [154,-451,-38],[130,-702,-94]],
  [[116,605,-155],[142,406,-100],[88,306,20],[7,243,-8],
    [39,144,49],[0,0,0],[43,-113,-25],[-29,-165,-4],
    [-64,-292,70],[-192,-454,103],[-161,-576,35]],
  [[-364,393,-192],[-217,274,-31],[-139,289,12],[-95,117,24],
    [0,0,0],[85,6,-31],[145,-78,4],[207,-69,89],
    [313,-163,67],[382,-305,30],[562,-320,-120]]
];

export function randomGenerator(seed) {
  let w=seed|0;
  return () => {
    w=(w+0x6D2B79F5)|0;
    let v=Math.imul(w^(w>>>15),w|1);
    v^=v+Math.imul(v^(v>>>7),v|61);
    return ((v^(v>>>14))>>>0)/4294967296;
  };
}

export function stripGeometry() {
  const geometry=new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([
    0,-1,0, 1,-1,0, 1,1,0, 0,1,0
  ],3));
  geometry.setIndex([0,1,2,0,2,3]);
  return geometry;
}

export function channel(seed,id) {
  const rand=randomGenerator(seed^Math.imul(0x85ebca6b,id+1));
  const v=(x,y,z)=>new THREE.Vector3(x,y,z);
  const data=[], samples=[], params=[];
  const smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
  // A Brownian bridge with non-dyadic splits. The deflection shrinks a
  // little more slowly than the step to reveal tortuosity on zoom-in.
  function subdivide(a,b,level,scale,line) {
    if(!level) {line.push(b);return;}
    const d=b.clone().sub(a),len=d.length();
    d.normalize();
    const side=v(rand()-.5,rand()-.5,rand()-.5);
    side.addScaledVector(d,-d.dot(side)).normalize();
    const knot=a.clone().lerp(b,.31+.38*rand())
      .addScaledVector(side,scale*(.12+.86*rand())*Math.pow(len,.91));
    subdivide(a,knot,level-1,scale,line);
    subdivide(knot,b,level-1,scale,line);
  }
  function branch(points,level,radius,current,birth) {
    const path=[points[0]];
    for(let j=1;j<points.length;j++){
      const n=THREE.MathUtils.clamp(Math.round(Math.log2(points[j-1].distanceTo(points[j])/4.1)),1,7);
      subdivide(points[j-1],points[j],n,.258+.09*rand(),path);
    }
    const L=path.length-1;
    const width=radius*(.94+.13*rand());
    for(let i=0;i<L;i++){
      const a=path[i],b=path[i+1],f=(i+.5)/L;
      const visibility=level ? (1-smooth(.39,1.,f)) : smooth(0.,.176,f)*(1-smooth(.78,1.,f));
      // Open the branches in a travelling front. Thin tips cool first.
      const start=birth+f*(level===0?.076:level===1?.029:.016);
      const occlusion=.65+.35*smooth(-110,24,a.z);
      const taper=level?.99-.67*f:1.03-.14*f;
      data.push(a.x,a.y,a.z);
      samples.push(b.x,b.y,b.z);
      params.push(width*taper,current*occlusion*visibility*(.91+.17*rand()),start,level);
    }
    if(level===3) return;
    const count=level===0?18:level===1?Math.floor(2.7+rand()*3.3):Math.floor(rand()*2.4);
    for(let i=0;i<count;i++){
      const f=.085+rand()*(level?.59:.79),k=Math.floor(f*L);
      const pt=path[k];
      // A few long leaders share their trunk's energy. Most shorter
      // branches leave at a sharper angle and disappear inside the cloud.
      const side=rand()<.5?-1:1;
      const dir=path[Math.min(k+3,L)].clone().sub(path[Math.max(k-3,0)]).normalize();
      const r=rand();
      const length=level===0 ? 40+290*r*r : level===1 ? 11+95*r*r : 4+22*r;
      const angle=side*(.35+rand()*1.08);
      const heading=v(dir.x*Math.cos(angle)-dir.y*Math.sin(angle),
        dir.x*Math.sin(angle)+dir.y*Math.cos(angle)-.23, .42*dir.z+rand()-.5).normalize();
      const elbow=pt.clone().addScaledVector(heading,length*(.33+.4*rand()));
      const end=pt.clone().addScaledVector(heading,length)
        .addScaledVector(v(rand()-.5,rand()-.94,rand()-.5),length*.48);
      const strength=level===0?(.105+.55*r*r):(.13+.49*rand());
      const propagation=birth+f*(level===0?.076:level===1?.029:.016);
      branch([pt,elbow,end],level+1,radius*(.42+.28*r),current*strength,propagation);
    }
  }
  branch(paths[id].map(p=>v(...p)),0,.56,1,0);
  const geo=stripGeometry();
  geo.setAttribute('fromPoint',new THREE.InstancedBufferAttribute(new Float32Array(data),3));
  geo.setAttribute('toPoint',new THREE.InstancedBufferAttribute(new Float32Array(samples),3));
  geo.setAttribute('channelData',new THREE.InstancedBufferAttribute(new Float32Array(params),4));
  geo.instanceCount=data.length/3;
  return geo;
}