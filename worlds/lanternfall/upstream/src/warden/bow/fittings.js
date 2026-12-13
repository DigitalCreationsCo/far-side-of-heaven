import * as THREE from 'three';
import { frame, rise, sides } from './shell.js';

const pitch90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI*.5);
const axis = q => q.clone().multiply(pitch90);

function opticalHead(k,x,y,z,r) {
  const at=(i,j,t)=>[x+i*r,y+j*r,z+t*r];
  k.cyl(at(0,0,.35),r,.91*r,'iron');
  k.cyl(at(0,0,-.07),r*.875,.21*r,'ti');
  k.cyl(at(0,0,-.18),r*.753,.21*r,'black');
  k.cyl(at(0,0,-.28),r*.642,.06*r,'glass');
  k.ring(at(0,0,-.3),r*.773,.037*r,'copper');
  k.ball(at(0,0,-.29),[1.13*r,1.13*r,.21*r],'glass');
  k.cyl(at(0,0,-.4),.137*r,.015*r,'blue',null,.79);
  for (let i=0;i<16;++i) {
    const a=i*Math.PI/8;
    k.chip(at(.928*Math.cos(a),.928*Math.sin(a),-.115),[.075*r,.174*r,.058*r],i%4===0?'ochre':'steel',[0,0,a]);
    if (i%4===0) k.chip(at(.516*Math.cos(a),.516*Math.sin(a),-.352),[.019*r,.12*r,.08*r],'ice',[0,0,a],.54);
  }
}

function visor(k) {
  // The paired outboard optical fairings splay away from the central axis.
  // Their tips are separated by daylight until the pressure hull catches up.
  opticalHead(k,0,5,-676.8,7.71);
  k.hull([[-682,3.8,.53,0,13.7],[-675,9.1,1.84,0,15.1],[-664,13,2.63,0,16.2],[-655,10,1.3,0,16]],'cobalt');
  k.hull([[-679.8,4,.2,0,14.55],[-674,7,1.22,0,16.9],[-661,9.2,.86,0,18.65]],'ivory');
  for (const s of sides) {
    k.hull([[-688,2.55,2.58,14*s,3.8],[-680,4.72,6.29,15*s,5.2],[-659,7.24,10.44,19*s,5.7],
            [-637,8.3,11.09,25*s,4.4],[-618,6.7,8.65,31*s,4],[-600,3.3,4,37*s,1.5]],'mist',.43);
    k.hull([[-687.6,2.87,.45,14*s,6.1],[-678,4.6,1.22,15*s,11.29],[-662,6.43,2.77,19*s,14.8],
            [-635,4.62,3.92,24*s,16.3],[-619,2.67,1.07,28*s,16.7]],'ivory');
    k.hull([[-686.1,.8,.76,16.3*s,4.56],[-676,1.27,2.41,20.2*s,6.1],[-650,2.31,5.82,28*s,6.3],
            [-632,2.35,6.5,33.4*s,5.2],[-624,2.56,6.22,36.2*s,4.81],[-608,.7,3.84,38.6*s,3.64]],'cobalt');
    opticalHead(k,s*14,3.8,-688.19,2.49);
    for (let j=0; j<4; ++j) {
      const x=s*(11.9+j*1.33),y=6.4+j*.56;
      const z=-700+j*2.7+(s>0?1.4:0);
      k.pipe([x,y,z+.3],[x,y,-677],.148,'silver');
      k.pipe([x,y,-689+j*.64],[x,y,-679],.38,'steel');
      k.pipe([x,y,-686+j*.64],[x,y,-680],.44,'ochre');
      k.ball([x,y,z+.27],[.41,.46,.54],j===0?(s<0?'red':'ice'):'silver');
    }
    for (let i=0; i<12; ++i) {
      const z=-672+2.98*i,x=s*(22.75+.299*(z+672));
      const p=[x,6.6,z], q=[0,.297*s,0];
      k.box(p,[1.38,4.25+.35*i,2.69],'navy',q);
      k.chip([x+s*.73,6.56,z],[.33,3.71+.38*i,1.81],i===0?'ochre':'ti',q);
      k.chip([x+s*.98,6.89,z],[.24,1.85,.4],i%4===1?'ice':'iron',q);
    }
    for (let i=0; i<4;++i) {
      const z=-676+3.52*i;
      k.pipe([s*(9.87+i*1.63),7.4,z],[s*(6+i*.82),7.4,z+4.5],.5,'steel');
      k.pipe([s*(10.4+i*1.44),1.7,z],[s*(6+i*.87),1.7,z+3.7],.38,'copper');
    }
  }
}

// The aft-facing stepped tail of each shoulder fairing hangs slightly over
// the next plating run. Exposed pipework returns underneath its lower lip.
function chine(k,s,up) {
  const points=up>0 ? [
    [-472,2.1,2.7,57,23],[-437,5.7,5.7,68,28],[-405,8.6,8.1,77,32],
    [-367,8.1,9.2,84,32],[-351,8,9.1,84,31],[-329,6.8,8.4,81,28],[-314,3.2,5.3,78,22],
  ]:[
    [-535,2,1.6,51,-19],[-497,5.3,4.9,56,-22],[-470,5.4,5.3,62,-22],
    [-439,3.7,4.1,70,-22],[-429,1.4,1.7,72,-20],
  ];
  function edge([z,r,h,x,y],u,v) {return [(x+r*u)*s,y+v*h*up,z];}
  k.hull(points.map(([z,r,h,x,y])=>[z,r,h,x*s,y]),up>0?'ivory':'mist',.44);
  const track=points.map(([z,r,h,x,y])=>[z-.25,r*.47,h*.49,(x+r*.63)*s,y-.12*h*up]);
  k.hull(track,'cobalt',.31);
  for (let j=1; j<points.length; ++j) {
    const a=points[j-1],b=points[j];
    const n=Math.round((b[0]-a[0])/1.8);
    k.pipe(edge(a,.72,-.83),edge(b,.72,-.83),.29,'iron');
    k.pipe(edge(a,.85,-.73),edge(b,.85,-.73),.13,'copper');
    k.pipe(edge(a,.45,.93),edge(b,.45,.93),.14,'ti');
    for (let i=0;i<n;++i) {
      const c=a.map((v,t)=>v+(b[t]-v)*((i+.5)/n));
      const rot=[0,s*Math.atan2(b[3]-a[3],b[0]-a[0]),0];
      if (j===2 || j===4 || (i<n*.38 && j>2)) {
        k.box(edge(c,1.07,-.16),[.46,c[2]*.57,1.44],'navy',rot);
        k.chip(edge(c,1.132,-.16),[.34,c[2]*.42,.99],i%3===0?'iron':'glass',rot);
        k.chip(edge(c,1.15,-.084),[.37,c[2]*.13,.79],i%3===0?'amber':'ice',rot,.77);
      } else if(i%5===1) {
        k.box(edge(c,1.073,-.075),[.58,c[2]*.75,.44],'mist',rot);
      }
    }
  }
  const [z,r,h,x,y]=points.at(-1);
  k.box([s*x,y,z+.04],[1.2*r,h,.6],'iron');
  for(let j=-2;j<=2;++j) k.chip([s*(x+j*r*.203),y,z+.39],[.19,.75*h,.213],j===0?'ice':'steel');
}

function telemetry(k) {
  for (const s of sides) {
    for (const [up,z,row,size] of [[1,-493,2.53,1.14],[1,-355,3.48,1.35],[-1,-418,2.48,1.17]]) {
      const {at,q}=frame(s,up,row,z,rise(Math.floor(row)));
      k.cyl(at(0,-.05,0),5.22*size,1.47,'navy',axis(q));
      k.cyl(at(0,.75,0),4.99*size,.33,'mist',axis(q));
      k.pod(at(0,.88,0),q,size);
      for (let i=0;i<20;++i) {
        const a=i*Math.PI*.1, x=4.78*size*Math.sin(a), zz=4.78*size*Math.cos(a);
        k.cyl(at(x,.932,zz),.107,.16,i%5===0?'amber':'steel',axis(q));
      }
    }
  }
  for(const [s,u,row,z] of [[1,1,3.49,-565],[-1,-1,2.54,-548]]) {
    const {at,q}=frame(s,u,row,z,rise(Math.floor(row)));
    k.cyl(at(0,.23,0),2.74,1.23,'steel',axis(q));
    k.dish(at(0,.82,0),q,.85);
  }
}

export function fittings(k) {
  visor(k);
  for (const s of sides) for (const u of sides) chine(k,s,u);
  telemetry(k);
  // Four flush attitude control groups with heat-darkened ceramic seats.
  for(const s of sides)for(const u of sides){
    const {at,q}=frame(s,u,5.53,-586,rise(5));
    k.box(at(0,.11,0),[7.23,1.44,14.59],'iron',q);
    k.box(at(0,.85,0),[6.88,.71,13.94],'slate',q);
    for(const j of [-1,0,1]){
      const z=j*4.21;
      k.cyl(at(0,1.22,z),1.97,.48,'charcoal',axis(q));
      k.cyl(at(0,1.48,z),1.706,.27,'ti',axis(q));
      k.cyl(at(0,1.63,z),1.452,.12,'black',axis(q));
      k.ring(at(0,1.69,z),1.48,.093,'copper',axis(q));
      for(const m of sides)k.chip(at(m*2.6,1.247,z),[.37,.29,2.03],j===0?'ochre':'navy',q);
      k.anchors.rcs.push(new THREE.Vector3(...at(0,1.78,z)));
    }
  }
}
