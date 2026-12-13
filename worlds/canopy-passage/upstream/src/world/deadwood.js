import * as THREE from 'three';
import { pathX, trailWidth, terrainY, noise2 } from './trail.js';

const PI=Math.PI, TAU=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
const rgb=(n)=>new THREE.Color(n);
const bark=rgb(0x514032), heart=rgb(0x463628), sap=rgb(0x927550);
const moss=rgb(0x59613a), cap=rgb(0x9a7050), pore=rgb(0xbca680), fern=rgb(0x526d40);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const point=(x,y,z)=>new THREE.Vector3(x,y,z);
const shade=(c,k)=>c.clone().multiplyScalar(k);

function rng(seed) {
  return ()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
}

function surfaceMaterial() {
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.83,side:THREE.DoubleSide});
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>',
      '#include <common>\nattribute float habitat; varying float vHabitat; varying vec2 vWoodUv;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvWoodUv=uv; vHabitat=habitat;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 vWoodUv; varying float vHabitat;
      float wdHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.0937,.1071));q+=dot(q,q.yzx+31.3);return fract((q.x+q.y)*q.z);}
      float wdNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wdHash(i),wdHash(i+vec2(1.,0.)),f.x),mix(wdHash(i+vec2(0.,1.)),wdHash(i+vec2(1.)),f.x),f.y);}
    `).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 q=vWoodUv; float age=wdNoise(q*vec2(19.,2.1));
      if(vHabitat<1.5){
        float wiggle=wdNoise(q*vec2(9.,1.4));
        float fissure=wdNoise(vec2(q.x*116.+wiggle*3.9,q.y*4.8));
        float fiber=wdNoise(vec2(q.x*347.+fissure*3.,q.y*21.));
        float split=smoothstep(.57,.84,fissure)*(.60+.4*age);
        diffuseColor.rgb*=.68+.32*age+.22*fiber+.13*wiggle-.36*split;
        diffuseColor.rgb+=vec3(.022,.017,.011)*smoothstep(.68,.85,fiber);
      } else if(vHabitat<2.5){
        float band=.5+.5*sin(49.*q.x+1.7*sin(3.2*q.y)+2.6*wdNoise(q*14.));
        float edge=smoothstep(.88,.99,q.x+.021*wdNoise(q*47.));
        diffuseColor.rgb*=.64+.42*smoothstep(.17,.86,band)+.14*wdNoise(q*74.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.35,.212),edge*.78);
      } else if(vHabitat<3.5){
        float p=wdNoise(q*183.);
        diffuseColor.rgb*=.83+.21*p-.17*smoothstep(.74,.88,p);
      } else if(vHabitat<4.5){
        float tuft=wdNoise(q*17.)*.46+wdNoise(q*51.)*.34+wdNoise(q*139.)*.20;
        diffuseColor.rgb*=.56+.93*tuft;
        diffuseColor.rgb+=vec3(.024,.03,.011)*smoothstep(.61,.79,tuft);
      }
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      if(vHabitat>1.5 && vHabitat<2.5){roughnessFactor=.41+.22*wdNoise(vWoodUv*17.);}
      else if(vHabitat>3.5 && vHabitat<4.5){roughnessFactor=.98;}
    `);
  };
  return m;
}

function batch() {
  const positions=[],colors=[],uvs=[],kinds=[],indices=[];
  return {
    v(p,c,u,v,kind) {
      const index=kinds.length;
      positions.push(p.x,p.y,p.z); colors.push(c.r,c.g,c.b); uvs.push(u,v); kinds.push(kind);
      return index;
    },
    tri(a,b,c) { indices.push(a,b,c); },
    quad(a,b,c,d) { indices.push(a,b,c,a,c,d); },
    geometry() {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
      g.setAttribute('habitat',new THREE.Float32BufferAttribute(kinds,1));
      g.setIndex(indices); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
    }
  };
}

function logFrame(s,side,length,radius,startGap,endGap,seed) {
  const s0=s-length*.5,s1=s+length*.5;
  const x0=pathX(s0)+side*(trailWidth(s0)+startGap),x1=pathX(s1)+side*(trailWidth(s1)+endGap);
  const h0=terrainY(x0,-s0),h1=terrainY(x1,-s1);
  const along=point(x1-x0,0,-length).normalize(), across=point(-along.z,0,along.x);
  const pathAngle=side>0?PI:0, exfoliation=.44+noise2(seed,1)*.19;
  function peel(t,a) {
    const middle=Math.abs(t-exfoliation)/.23;
    const angle=Math.acos(clamp(Math.cos(a-(pathAngle-side*.43)),-1,1));
    return clamp((1-middle*middle-(angle/.71)**2 + .13*Math.sin(19*t+3*a))*3,0,1);
  }
  function center(t) {
    const x=mix(x0,x1,t)+radius*.32*Math.sin(PI*t)*Math.sin(t*5+seed), z=-mix(s0,s1,t);
    const floor=terrainY(x,z);
    const ground=Math.min(floor+radius*.14,mix(h0,h1,t)*.68+floor*.32);
    return point(x,ground+radius*(.51-.12*t),z);
  }
  function edge(t,a) {
    const jag=.12*Math.sin(a*3+.73*seed)+.067*Math.cos(7*a+seed)
      +.075*Math.pow(Math.max(0,Math.cos(5*a+seed)),3);
    return radius*jag*((1-t)**12-t**12);
  }
  function surface(t,a,scale=1,stand=0) {
    const r=radius*(1.10-.27*t)*(
      1+.036*Math.sin(a*9+2*t+seed)+.046*Math.cos(a*3+4*t-seed)
      +.021*Math.sin(a*15+.8*Math.cos(9*t+seed))-.046*peel(t,a)
    );
    const p=center(t).addScaledVector(along,edge(t,a)*scale);
    p.addScaledVector(across,(r*scale+stand)*Math.cos(a));
    p.y+=(r*.88*scale+stand)*Math.sin(a);
    return p;
  }
  return {s,side,length,radius,seed,along,across,pathAngle,center,surface,peel};
}

function trunk(b,f,rand) {
  const rings=19, sectors=31, grid=[];
  for (let i=0;i<=rings;i++) {
    const t=i/rings,row=[];
    for (let j=0;j<=sectors;j++) {
      const a=j/sectors*TAU;
      const c=bark.clone().lerp(sap,f.peel(t,a)*.75);
      const value=.68+.30*(.5+.5*Math.sin(a))+.22*noise2(t*6.3,a*6+f.seed);
      row.push(b.v(f.surface(t,a),shade(c,value),j/sectors,t*f.length,0));
      if(i&&j)b.quad(grid[i-1][j-1],row[j-1],row[j],grid[i-1][j]);
    }
    grid.push(row);
  }
  for(const end of [0,1]) {
    const dir=end?1:-1, ringWidths=[.025,.22,.45,.66,.85,1], cr=[];
    for(let k=0;k<ringWidths.length;k++) {
      const u=ringWidths[k], row=[];
      for(let j=0;j<=sectors;j++) {
        const a=j*TAU/sectors;
        const p=f.surface(end,a,u);
        p.addScaledVector(f.along,-dir*f.radius*(1-u)*(
          .31+.32*(1-u)+.18*Math.sin(a*3+f.seed)*Math.sin(u*PI)));
        const c=heart.clone().lerp(sap,.16+.56*u+.17*Math.sin(a*3+f.seed)*u);
        row.push(b.v(p,shade(c,.69+u*.32+.10*noise2(k,3*a)),j/sectors,(u+.12*Math.sin(a))*1.4,1));
        if(k&&j) {
          if(end)b.quad(cr[k-1][j-1],cr[k-1][j],row[j],row[j-1]);
          else b.quad(cr[k-1][j-1],row[j-1],row[j],cr[k-1][j]);
        }
      }
      cr.push(row);
    }
    // Local broken fibers run beyond the rim while the rotten heart retreats.
    for(let j=0;j<12;j++) {
      const a=rand()*TAU,w=.023+rand()*.08,u=.36+rand()*.61;
      const l=f.radius*(.16+rand()**1.6*.95);
      const p=f.surface(end,a,u),q=f.surface(end,a+w,u*.98),r=f.surface(end,a+w*.4,u-.07);
      const spike=p.clone().lerp(q,.38).addScaledVector(f.along,dir*l);
      spike.y+=(rand()-.45)*l*.22;
      const c=sap.clone().lerp(heart,rand()*.66);
      const i0=b.v(p,c,0,0,1),i1=b.v(q,shade(c,.87),.09,0,1);
      const i2=b.v(r,shade(c,.61),.18,0,1),i3=b.v(spike,shade(c,1.05),.082,.4,1);
      b.tri(i0,i1,i3); b.tri(i1,i2,i3); b.tri(i2,i0,i3);
    }
  }
}

function peelingBark(b,f,rand) {
  for(let n=0;n<8;n++) {
    const start=.10+rand()*.69, span=.085+rand()*.16;
    const a=f.pathAngle-f.side*(.15+rand()*1.36), width=.11+rand()*.27, grid=[];
    for(let i=0;i<=8;i++) {
      const u=i/8,row=[];
      for(let j=0;j<3;j++) {
        const w=j/2, angular=a+(w-.5)*width*(.72+.3*Math.sin(4*u+f.seed));
        const t=start+span*(u+.105*(w-.5)*Math.sin(u*PI*1.5));
        const lift=.002+f.radius*(.016+.105*w*w)*Math.pow(u,1.7);
        const c=bark.clone().lerp(sap,.13+.14*w);
        row.push(b.v(f.surface(t,angular,1,lift),shade(c,.88+.12*Math.sin(3*u)),angular/TAU,t*f.length,0));
        if(i&&j)b.quad(grid[i-1][j-1],row[j-1],row[j],grid[i-1][j]);
      }
      grid.push(row);
    }
  }
}

function brokenBough(b,f,rand,t,angle) {
  const anchor=f.surface(t,angle,.82), r=f.radius*(.25+rand()*.16);
  const axis=f.across.clone().multiplyScalar(Math.cos(angle)*.85)
    .addScaledVector(f.along,rand()-.47); axis.y=.33+rand()*.80; axis.normalize();
  const ex=axis.clone().cross(f.along).normalize(),ey=axis.clone().cross(ex).normalize();
  const height=f.radius*(.71+rand()*1.23), sides=11, all=[];
  for(let k=0;k<5;k++) {
    const v=k/4,row=[];
    for(let j=0;j<=sides;j++) {
      const a=j/sides*TAU, flare=r*(.57+.47*(1-v)**2+.13*Math.sin(3*a+.22));
      const fracture=k===4?r*(.12*Math.sin(3*a)+.26*Math.cos(4*a)):0;
      const p=anchor.clone().addScaledVector(axis,height*v+fracture)
        .addScaledVector(ex,Math.cos(a)*flare).addScaledVector(ey,Math.sin(a)*flare);
      row.push(b.v(p,shade(bark,.81+.14*Math.cos(a)+v*.07),j/sides,height*v,0));
      if(k&&j)b.quad(all[k-1][j-1],all[k-1][j],row[j],row[j-1]);
    }
    all.push(row);
  }
  const c=b.v(anchor.clone().addScaledVector(axis,height-r*.19),shade(sap,.80),.5,.5,1);
  for(let j=0;j<sides;j++)b.tri(all[4][j],all[4][j+1],c);
}

function mossPatch(b,f,t0,span,angle,width,rand) {
  const grid=[],p=rand()*TAU;
  for(let i=0;i<=10;i++) {
    const u=i/10,row=[],shape=.12+.88*Math.sin(PI*u)**.48;
    for(let j=0;j<=5;j++) {
      const v=j/5;
      const lobes=1+.18*Math.sin(12*u+p)+.11*Math.cos(28*u+p*v);
      const a=angle+width*(v-.5)*shape*lobes;
      const t=t0+span*u+.012*Math.sin(v*9+p)*shape;
      const puff=Math.sin(PI*v)*shape*(.54+.46*noise2(24*t,9*a+f.seed));
      const c=shade(moss,.60+.22*puff+.39*noise2(21*t,12*a));
      row.push(b.v(f.surface(t,a,1,.001+puff*.019),c,t*f.length,a*f.radius,4));
      if(i&&j)b.quad(grid[i-1][j-1],row[j-1],row[j],grid[i-1][j]);
    }
    grid.push(row);
  }
}

function bracket(b,f,rand,t,angle,scale) {
  const base=f.surface(t,angle,.977), outward=f.across.clone().multiplyScalar(Math.sign(Math.cos(angle)));
  const width=scale*(.77+rand()*.50),thick=scale*(.13+rand()*.06);
  const phase=rand()*TAU, rings=[.012,.25,.48,.70,.88,1], grid=[];
  const tilt=(rand()-.5)*.24;
  function at(u,phi,height) {
    const scallop=1+.045*Math.cos(phi*7+phase)+.033*Math.sin(phi*13+phase*.38);
    const p=base.clone().addScaledVector(outward,Math.cos(phi)*u*scale*scallop)
      .addScaledVector(f.along,Math.sin(phi)*u*width*scallop);
    p.y+=height+scale*u*(tilt*Math.sin(phi)+.04*Math.cos(phi*6+phase)); return p;
  }
  for(let i=0;i<rings.length;i++) {
    const u=rings[i],row=[];
    for(let j=0;j<=11;j++) {
      const phi=mix(-1.53,1.53,j/11), h=thick*(1.0-.89*u*u);
      row.push(b.v(at(u,phi,h),shade(cap,.79+.29*Math.sin(3*t+phase)**2),u,phi,2));
      if(i&&j)b.quad(grid[i-1][j-1],row[j-1],row[j],grid[i-1][j]);
    }
    grid.push(row);
  }
  const lower=[],c=b.v(base.clone().add(point(0,-thick*.48,0)),shade(pore,.61),0,0,3);
  for(let j=0;j<=11;j++) {
    const phi=mix(-1.53,1.53,j/11);
    lower.push(b.v(at(1,phi,-thick*.12),shade(pore,.87),1,phi,3));
    if(j){b.quad(grid[5][j-1],lower[j-1],lower[j],grid[5][j]); b.tri(c,lower[j],lower[j-1]);}
  }
}

function fernTuft(b,f,rand,t,a) {
  const start=f.surface(t,a,1,.008),fronds=3+Math.floor(rand()*2),phase=rand()*TAU;
  for(let k=0;k<fronds;k++) {
    const dir=phase+k/fronds*TAU+(rand()-.5)*.51;
    const len=.072+.13*rand(),fx=Math.cos(dir),fz=Math.sin(dir),side=point(-fz,0,fx);
    const c=shade(fern,.74+rand()*.45), spine=[];
    const at=u=>point(start.x+fx*len*u*.89,start.y+len*(.90*u-.62*u*u),start.z+fz*len*u*.89);
    for(let j=0;j<=7;j++) {
      const u=j/7,p=at(u),w=.0017*(1-.79*u);
      const pair=[b.v(p.clone().addScaledVector(side,-w),c,0,u,5),b.v(p.clone().addScaledVector(side,w),c,1,u,5)];
      if(j)b.quad(spine[j-1][0],spine[j-1][1],pair[1],pair[0]);
      spine.push(pair);
      if(j===0||j===7)continue;
      for(const s of [-1,1]) {
        const v=u+(s<0?.019:0),base=at(v);
        const reach=len*(.075+.14*Math.sin(PI*v)**.69)*(1-.43*v)*(1+rand()*.18);
        const tip=base.clone().addScaledVector(side,s*reach).add(point(fx*reach*.54,reach*(.11-.41*v),fz*reach*.54));
        const leafMid=base.clone().lerp(tip,.44), l=reach*.19;
        const leading=leafMid.clone().add(point(fx*l,0,fz*l));
        const trailing=leafMid.clone().add(point(-fx*l,0,-fz*l));
        const b0=b.v(base,shade(c,.73),.5,0,5), b1=b.v(leading,c,0,.4,5);
        const b2=b.v(tip,shade(c,1.12),.5,1,5),b3=b.v(trailing,shade(c,.91),1,.4,5);
        b.quad(b0,b1,b2,b3);
      }
    }
  }
}

export function buildDeadwood(scene) {
  const group=new THREE.Group(), mat=surfaceMaterial();
  group.name='Decaying wood on the banks';
  const placements=[
    [11.2,1,3.75,.225,.43,.81,7], [33.1,-1,3.33,.205,.49,.72,19],
    [51.9,-1,4.16,.275,.67,.91,31], [73.4,1,2.71,.162,.58,.47,53]
  ];
  for(const p of placements) {
    const f=logFrame(...p),rand=rng(419+p[6]*997),b=batch();
    trunk(b,f,rand); peelingBark(b,f,rand);
    brokenBough(b,f,rand,.20+rand()*.12,f.pathAngle-f.side*(.49+rand()*.47));
    brokenBough(b,f,rand,.65+rand()*.18,PI*.39+rand()*.38);
    for(let n=0;n<6;n++) {
      const span=.12+rand()*.22,t0=.045+rand()*(.88-span);
      const a=PI/2+(rand()-.5)*1.13;
      mossPatch(b,f,t0,span,a,.58+rand()*.92,rand);
      if(n%2===0)fernTuft(b,f,rand,t0+span*(.29+.43*rand()),a);
    }
    for(let cluster=0;cluster<3;cluster++) {
      const t0=.14+cluster*.27+rand()*.09,a=f.pathAngle-f.side*(.14+rand()*.47);
      const n=3+Math.floor(rand()*3),size=.053+rand()*.044;
      for(let i=0;i<n;i++) {
        const t=t0+(i-(n-1)*.5)*(.010+rand()*.012);
        bracket(b,f,rand,t,a+(rand()-.5)*.35,size*(.52+rand()*.56));
      }
    }
    const mesh=new THREE.Mesh(b.geometry(),mat);
    mesh.name='Nurse log'; mesh.receiveShadow=true; mesh.castShadow=true; group.add(mesh);
  }
  scene.add(group); return group;
}
