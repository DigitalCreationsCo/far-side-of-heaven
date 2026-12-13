import * as THREE from 'three';

// Torn coatings at the contact patch on the two track shoulders. The marks
// follow the sled travel and are triangulated into the existing metal batches.
// The small, separate sequence keeps deck layout independent of scratch count.
export function runnerWear({k,S,P,chip}) {
  const flecks=new Map();
  let state=S===1?37791:20186;
  const R=()=>(state=Math.imul(1664525,state)+1013904223>>>0)/4294967296;
  // The direction of every triangle faces up, including the port pod.
  function rub(u,z,width,len,slope,key,high) {
    let a,b;
    const out=flecks.get(key)??[];
    flecks.set(key,out);
    for(let j=0;j<=6;j++) {
      const t=j/6,dz=(t-.5)*len,df=width*(.58+R()*.5)*Math.sin(t*Math.PI);
      const x=u+slope*dz+(R()-.5)*.012;
      const c=P(x-df,high,z+dz),d=P(x+df*.69,high,z+dz);
      if(j) {
        if(j>1)out.push(...a,...(S>0?c:b),...(S>0?b:c));
        if(j<6)out.push(...b,...(S>0?c:d),...(S>0?d:c));
      }
      a=c;b=d;
    }
  }
  for(const sign of [-1,1]) {
    const u=sign*4;
    for(let j=0;j<38;j++) {
      const z=-267.72+4.43*j+2.16;
      for(const d of [-1,1]) {
        const cx=u+d*(.421+.042*R());
        const worn=j<4 || R()>.64;
        if(worn) {
          const start=z-.42+R()*.74;
          rub(cx,start,.044+R()*.039,1.03+1.76*R(),.013,'iron',-3.471);
          rub(cx-d*.025,start,.018+R()*.033,.67+R(),-.029,'silver',-3.469);
          for(let i=0;i<6;i++)rub(cx-d*R()*.112,start+R()*1.75-.9,
            .008+.019*R(),.065+R()*.414,R()*.58-.33,R()<.3?'copper':R()<.45?'ti':'black',-3.467+i*.00033);
        }
        if(j<8 || R()<.34) {
          const nick=z-1.27+R()*.625;
          rub(u+d*.286,nick,.019,.51+R()*.42,-d*.251,'black',-3.472);
          rub(u+d*.303,nick+.022,.011,.41,-d*.264,'silver',-3.47);
        }
        if(j<8) {
          chip([u+d*.337,-3.475,z-1.606],[.146,.013,.196],'charcoal');
          chip([u+d*.337,-3.466,z-1.606],[.093,.013,.137],'ti');
          chip([u+d*.337,-3.456,z-1.606],[.063,.01,.022],'black');
        }
      }
      if(j<6) {
        const slot=z+.711+R()*.462;
        // Tarnished contact near the mouth and a replaceable contact shoe.
        chip([u+sign*.556,-3.572,slot],[.044,.139,.617],'iron');
        chip([u+sign*.584,-3.572,slot],[.023,.072,.393],'copper');
      }
    }
  }
  for(const [colour,pos] of flecks) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.computeVertexNormals();
    k.mesh(g,colour);
  }
}

