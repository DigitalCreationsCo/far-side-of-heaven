import * as THREE from 'three';
import { shore } from './tidal.js';

export function sampler(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let n = Math.imul(s ^ (s >>> 15), 1 | s);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
const {PI,abs,sin,cos,max,min,pow,sqrt}=Math;
const turn=2*PI, smooth=THREE.MathUtils.smoothstep;
function hsh(a,b){
  let n=Math.imul(a,0x9e3779b1)^Math.imul(b,0x1b873593);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/2147483648-1;
}
function noise(x,y) {
  const a=Math.floor(x), b=Math.floor(y);
  let u=x-a,v=y-b;
  u=u*u*(3-2*u); v=v*v*(3-2*v);
  return (1-v)*((1-u)*hsh(a,b)+u*hsh(a+1,b))+v*((1-u)*hsh(a,b+1)+u*hsh(a+1,b+1));
}

export function terrain({stacks=[],seed=73193}) {
  const rand=sampler(seed ^ 172917), scatter=sampler(seed ^ 311743), brush=sampler(seed ^ 69517);
  const p=[], f=[], attributes=[], trees=[];
  function point(x,y,z,ao,cover,vein) {
    p.push(x,y,z);
    attributes.push(ao,cover,vein);
    return p.length/3-1;
  }
  function quad(a,b,c,d){f.push(a,b,d,d,b,c);}
  function joinRings(k,n) {
    for (let i=0;i<n;i++){
      const a=k+i,b=k+(i+1)%n;
      quad(a,a+n,b+n,b);
    }
  }
  function cap(k,n,j) {
    for(let i=0;i<n;i++) f.push(k+i,j,k+(i+1)%n);
  }
  // Tilted vesicular dykes. The shallow cleaved edge at the top leaves a
  // legible highlight even when a neighbouring column occludes the wall.
  function dyke(x,y,z,r,h,shearX,shearZ,cover=0,chipped=false,core=null) {
    const a=rand()*turn, n=5+Math.floor(rand()*4), ellipse=.56+.51*rand();
    const slope=rand()*.74-.37, grade=rand()-.5;
    const k=p.length/3;
    const rings=chipped ? [0,.31,.37,.72,.78,.946,1] : [0,.64,.94,1];
    for(let j=0;j<n;j++){
      const theta=a+(j+(rand()-.5)*.41)*turn/n;
      const w=r*(.76+rand()*.41);
      const px=cos(theta)*w,pz=sin(theta)*w*ellipse;
      for(let q=0;q<rings.length;q++){
        const u=rings[q], rim=q===rings.length-1;
        const b=(rim?.52:1)*(1.06-.17*u)*(1+.39*(rand()-.5));
        const v=rim ? 1 : u+(rand()-.5)*.045;
        let jx=x+v*shearX+px*b, jz=z+v*shearZ+pz*b;
        // A fractured sheet has a weather face and a buried heel. Carry the
        // inward half of every ring deep into its parent mass, even where the
        // wall retreats sharply between a buttress's foot and its crown.
        if(core){
          const wx=core.x-x, wz=core.z-z;
          const inward=(wx*cos(theta)+wz*sin(theta))/max(.001,Math.hypot(wx,wz));
          const amount=.73*smooth(inward,-.15,.41);
          jx+=(core.x-jx)*amount;
          jz+=(core.z-jz)*amount;
        }
        // Write each strand in ring order without allocating per-column meshes.
        const i=(k+q*n+j)*3;
        p[i]=jx;
        p[i+1]=y+h*v+.83*px*slope*v+(.09*pyWave(q,theta)+.05*grade)*Math.min(h*.5,r);
        p[i+2]=jz;
        attributes[i]=.47+.42*u+rand()*.13;
        attributes[i+1]=cover*smooth(u,.68,1);
        attributes[i+2]=grade;
      }
    }
    for(let j=0;j<rings.length-1;j++) joinRings(k+j*n,n);
    cap(k+(rings.length-1)*n,n,point(x+shearX,y+h+.047*r,z+shearZ,1,cover,grade));
    if(y>-.5) {
      const base=point(x,y-.12*r,z,.48,0,grade);
      for(let j=0;j<n;j++) f.push(k+j,k+(j+1)%n,base);
    }
  }
  const pyWave=(q,a)=>sin(3*a+q*3.27);

  function plant(x,y,z,h,w,kind) {
    const hue=.45+.32*noise(x*.024,z*.024)+.48*(scatter()-.5);
    trees.push({x,y:y-.06*h,z,h,w,kind,hue,angle:scatter()*turn});
  }
  // A forest density field follows the bedrock, with clearings on eroding scarps.
  // Sample inside the actual tessellated triangles rather than estimating roots.
  function seedTrees(a,b,c,d) {
    if(d<12 || d>760 || p[a*3+2]<-3150 || p[a*3+2]>1190) return;
    a*=3; b*=3; c*=3;
    const area=abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[c]-p[a])*(p[b+2]-p[a+2]))*.5;
    const close=d<156 && p[a+2]>-1920 && p[a+2]<460;
    const count=Math.floor(scatter()+area/(close?58:176));
    if(close && d<94) {
      const shrubs=Math.floor(brush()+area/31);
      for(let i=0;i<shrubs;i++){
        let u=brush(),v=brush();
        if(u+v>1){u=1-u;v=1-v;}
        const x=p[a]*(1-u-v)+p[b]*u+p[c]*v,z=p[a+2]*(1-u-v)+p[b+2]*u+p[c+2]*v;
        const y=p[a+1]*(1-u-v)+p[b+1]*u+p[c+1]*v;
        const h=1.7+brush()**2*6.8;
        if(y>3.3) trees.push({x,y:y-h*.23,z,h,w:h*(.43+.49*brush()),kind:2,hue:.67*brush(),angle:brush()*turn});
      }
    }
    for(let k=0;k<count;k++){
      let u=scatter(),v=scatter();
      if(u+v>1) {u=1-u; v=1-v;}
      const x=p[a]*(1-u-v)+p[b]*u+p[c]*v, z=p[a+2]*(1-u-v)+p[b+2]*u+p[c+2]*v;
      const y=p[a+1]*(1-u-v)+p[b+1]*u+p[c+1]*v;
      if(y<6 || noise(x*.017,z*.019)+.28*scatter()<-.62) continue;
      const h=(9+pow(scatter(),1.52)*19)*(1+.3*noise(x*.043,z*.041));
      const kind=close ? (scatter()>.62?1:0) : 2;
      plant(x,y,z,h,h*(kind===1?.18:kind===0?.29:.37)*(.8+.54*scatter()),kind);
    }
  }
  // The coast opens into coves where the tilted lava terraces have eroded.
  // Far inland, the low benches give way to folded spurs and a high divide.
  function relief(d,z) {
    if(d<0) return d*.69;
    const scarp=24+18*noise(z*.009,4)+7*noise(z*.033,83);
    const beach=2+8*(noise(z*.011,19)+1);
    const rock=smooth(d,beach,beach+Math.max(7,scarp*.38));
    const base=.37*min(d,beach)+scarp*rock;
    const warp=34*noise(d*.005,z*.004);
    const valley=pow(1-abs(noise(d*.00375,z*.0036)),1.74);
    const core=noise((d+warp)*.00112+valley*.16,(z+warp)*.00195);
    const spine=.22+.78*pow(max(0,1-sqrt(core*core+.023)),2.08);
    const rise=smooth(d,16,1900);
    const altitude=base+sqrt(rise)*684*spine+rise*192*valley
      +smooth(d,14,270)*(39*valley+19*noise(d*.011,z*.009))
      +smooth(d,190,1300)*(43*noise(d*.009+4,z*.008)+17*noise(d*.021,z*.024)
      +7*noise(d*.045,z*.035));
    return altitude+smooth(d,0,22)*(3.8*noise(d*.088,z*.069)+1.3*noise(d*.23,z*.147));
  }
  const depths=[-16,-4,0,2,5,8,11,14,17,20,23,27,32,38,45,53,63,75,90,108,129,153,181,206,231];
  for(let d=254;d<5350;d+=Math.min(48,19+.011*d)) depths.push(d);
  const zs=[];
  for(let z=-7600;z<5000;) {
    zs.push(z);
    z+=2.45+min(86,max(0,abs(z+705)-1540)*.037);
  }
  for(let j=0;j<zs.length;j++){
    const z=zs[j], edge=shore(z);
    for(let i=0;i<depths.length;i++){
      const d=depths[i];
      const inland=smooth(d,132,505);
      const x=edge-d+inland*(-219-edge+3.21*noise(z*.047,d*.03));
      const y=relief(d,z);
      const cover=smooth(d,9,29)*(.85+.28*noise(d*.07,z*.028))*(1-.87*smooth(d,960,2430));
      const n=point(x,y,z,.84-.28*smooth(d,12,95)+inland*.09,cover,.24*noise(z*.09,d*.05));
      if(!j || !i) continue;
      const a=n-depths.length-1, b=a+1, c=n, e=n-1;
      quad(a,b,c,e);
      seedTrees(a,b,e,d);
      seedTrees(e,b,c,d);
    }
  }
  // Jointed ridges, coarse talus and detached little reefs in the surf.
  for(let i=0;i<1720;i++) {
    const z=-2810+rand()*3730, edge=shore(z);
    const r=1+pow(rand(),1.66)*7.8;
    const d=rand()*19+3;
    const h=relief(26,z)*(.37+rand()*.78);
    const weathering=.5+.5*noise(z*.017,14);
    const slip=smooth(weathering,.27,.7);
    const batter=r*(.42+1.13*slip);
    dyke(edge-d,-6,z,r*(1.+.76*slip),h*(1.-.57*slip)+5,rand()*4-3-batter,
      2*rand()-1+slip*noise(z*.011,5)*12,.54,true);
  }
  for(let i=0;i<1030;i++) {
    const z=-2320+rand()*2900, r=.52+pow(rand(),3)*6.8;
    dyke(shore(z)+rand()*16-4,-r,z,r,r*(1.1+rand()*1.6),.21*r,-.2*r);
  }

  function stack({x,z,h,r},id) {
    const hero=id===0, core={x,z};
    const phase=rand()*turn, mode=rand();
    const leanX=(rand()-.5)*.47*r, leanZ=(rand()-.5)*.45*r;
    const spire=.29+.44*mode, style=id%4;
    const n=hero?144:72, rows=hero?54:35;
    const k=p.length/3;
    const radiusAt=(u,a)=>{
      const wave=.087*sin(3*a+phase+u)+.083*cos(5*a+phase)+.051*sin(11*a-phase+u*.5)
        +.034*noise(cos(a)*16,u*8+sin(a)*12);
      const channel=.12*noise(cos(a)*8+u,sin(a)*8-u*3);
      const joints=.026*noise(cos(a)*27-u*9,sin(a)*27+u*27)
                    +.033*noise(cos(a)*14+u*5,sin(a)*14+u*18);
      const slip=u+.052*cos(a+phase)+.024*sin(3*a+phase);
      const cleft=style===1?.18*smooth(slip,.38,.46)-.16*smooth(slip,.53,.63)
        :style===2?.14*smooth(slip,.26,.33)+.13*sin(2*a+phase)*smooth(slip,.43,.67)
        :style===3?.21*smooth(slip,.65,.75)-.11*smooth(slip,.78,.85)
        :.135*cos(4*a+phase)*smooth(slip,.31,.56);
      const shape=.994+.06*sin(phase+u*9)+wave+channel+joints+.062*noise(u*17,phase)
        +.079*(1-smooth(u,.03,.11))-smooth(u,.23,.97)*(1-spire)-cleft;
      const strike=hero? (1-smooth(abs(u-.2),.05,.19))*(1-smooth(1-cos(a-2.429),.012,.13)):0;
      return r*(max(.15,shape)*(1-strike)+strike*1.0384);
    };
    function at(u,a) {
      const reach=radiusAt(u,a);
      const flex=hero?smooth(u,.28,.97):u;
      const px=x+reach*cos(a)+flex*leanX, pz=z+reach*sin(a)+flex*leanZ;
      const crown=.108*sin(a+phase)+.048*cos(a*4+phase)+.041*sin(a*8-phase);
      const y=h*(u+smooth(u,.45,.98)*(crown-.045)) + reach*(.037*cos(a-phase)+.012*sin(a*9+u*13));
      return [px,y,pz];
    }
    for(let j=0;j<rows;j++){
      const u=j===0?-9/h:(j-1)/(rows-2);
      for(let i=0;i<n;i++) {
        const a=turn*i/n;
        const [px,y,pz]=at(u,a);
        const ao=.82+.17*noise(cos(a)*6,sin(a)*6+u*3);
        point(px,y,pz,ao,smooth(u,.82,1)*.82,.22*noise(cos(a)*15,sin(a)*15));
      }
      if(j>0) joinRings(k+(j-1)*n,n);
    }
    // A tilted, irregular crown. Trees are rooted directly on the cap vertices.
    for(let j=1;j<=4;j++) {
      const q=j*.213;
      for(let i=0;i<n;i++) {
        const a=turn*i/n;
        const [ox,oy,oz]=at(1,a);
        const px=ox*(1-q)+(x+leanX)*q, pz=oz*(1-q)+(z+leanZ)*q;
        const py=oy*(1-q)+h*q+.068*h*sin(q*PI)+r*.049*noise(px*.25,pz*.25);
        point(px,py,pz,.86,.88,0);
        if(scatter()<.43*r*r*spire*spire/(50*n) && i%3===0){
          const size=2+scatter()*min(13,r*.54);
          plant(px,py,pz,size,size*(.2+.14*scatter()),scatter()>.6?1:0);
        }
      }
      joinRings(k+(rows+j-2)*n,n);
    }
    cap(k+(rows+3)*n,n,point(x+leanX,h,z+leanZ,.84,.91,.03));
    // Tall fractured sheets and their younger, smaller secondary columns.
    const fins=hero?176:Math.floor(24+r*.94);
    for(let i=0;i<fins;i++){
      const a=turn*(i+rand())/fins;
      const strike=hero && cos(a-2.429)>.945;
      const u0=strike?.40:-.08+.59*rand()**2;
      const u1=Math.min(.96,u0+.05+.45*rand());
      const [px,y,pz]=at(u0,a), [qx,yy,qz]=at(u1,a);
      const w=max((.033+.094*rand()**1.5)*r,(yy-y)*.066);
      const off=w*(rand()-.33);
      const inset=u0>0?w*1.4:0;
      const dx=(off-inset)*cos(a),dz=(off-inset)*sin(a);
      dyke(px+dx,y-1,pz+dz,w,yy-y+1,qx-px+inset*cos(a),qz-pz+inset*sin(a),u1>.76?.74:.13,true,core);
    }
    for(let i=0;i<(hero?130:41);i++){
      const a=turn*rand(), size=.4+r*.15*rand()**2;
      const reach=radiusAt(0,a)*(.84+.32*rand());
      const cx=x+reach*cos(a), cz=z+reach*sin(a);
      if(Math.abs(cx)-size<30 && Math.abs(x)>32) continue;
      dyke(cx,-size,cz,size,size*(1.3+rand()*1.73),.25*size,-.3*size);
    }
    // On the windward flank the original lava tubes split into buttresses,
    // followed by skirt rubble. Joint lines carry small, sheltered groves.
    const extra=sampler(seed ^ (id*119627) ^ 0x7ce6);
    function knoll(px,py,pz,radius) {
      const n=3+Math.floor(extra()*6);
      for(let i=0;i<n;i++){
        const a=extra()*turn, d=extra()*radius*.43, height=(.19+.79*extra())*radius;
        plant(px+cos(a)*d,py-.27*height,pz+sin(a)*d,height,height*(.23+.27*extra()),extra()>.69?1:0);
      }
    }
    for(let g=0;g<7;g++){
      const angle=turn*(g+extra())/7;
      const reach=.64+.41*extra();
      const top=.19+.66*pow(extra(),1.47);
      const count=3+Math.floor(extra()*7);
      for(let i=0;i<count;i++){
        const a=angle+.84*(extra()-.5);
        if(hero && cos(a-2.429)>.86) continue;
        const size=(.038+.147*extra())*r;
        const radial=reach+extra()*.21;
        const cx=x+cos(a)*r*radial,cz=z+sin(a)*r*radial;
        if(abs(cx)-size*1.35<31) continue;
        const toward=.56+extra()*.4;
        const tower=top*h*(.41+.63*extra()), height=min(tower,size*8.3+.032*h);
        const dx=-r*cos(a)*(radial-toward), dz=-r*sin(a)*(radial-toward);
        const capHeath=tower>14 && extra()<.35;
        dyke(cx,-4,cz,size,height+4,dx,dz,capHeath?.78:.12,true,core);
        if(capHeath)knoll(cx+dx,height,cz+dz,size*1.28);
      }
      // Fallen fragments share a local slump, avoiding the even distribution
      // of a circular berm. Weathering darkens fragments near the waterline.
      const slump=extra()>.51?1.16:.96;
      for(let i=0;i<22;i++){
        const a=angle+.66*(extra()-.5);
        const size=.25+pow(extra(),2.51)*r*.154;
        const reach=r*(slump+.34*extra());
        const cx=x+reach*cos(a), cz=z+reach*sin(a);
        if(abs(cx)-size*1.4<30) continue;
        dyke(cx,-size,cz,size,size*(1.18+extra()*1.45),-.38*size*cos(a),-.37*size*sin(a));
      }
    }
    if(style===2 || id===0 || mode>.73) {
      for(let j=0;j<4;j++){
        const a=turn*(j+extra())/4;
        const [px,py,pz]=at(1,a);
        knoll(.57*px+.43*(x+leanX),.57*py+.43*h+.06*h,.57*pz+.43*(z+leanZ),r*spire*.42);
      }
    }
  }
  stacks.forEach(stack);
  // Debris fans bury adjacent sets of the same cooling joints. Retain
  // the intervening cliffs as distinct vertical outcrops.
  for(let j=0;j<42;j++){
    const z=-2220+68*j+rand()*26, x=shore(z)-3;
    const breadth=7+rand()*18;
    const h=relief(22,z)*(.23+.51*rand());
    dyke(x,-7,z,breadth,h+5,-breadth*.9,breadth*(rand()-.5),.73,true);
    for(let i=0;i<21;i++){
      const angle=turn*rand();
      const r=(.29+rand()**2*3.8);
      dyke(x+breadth*(.69+rand()*.82)*cos(angle),-r,z+breadth*sin(angle),r,r*(1.26+rand()*1.12),.76*r,.53*r);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geometry.setAttribute('geology',new THREE.Float32BufferAttribute(attributes,3));
  geometry.setIndex(f);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return {geometry,trees};
}
