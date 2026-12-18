import * as T from 'three';
import {Form,V,C,dir,TAU} from './mesh.js';

// The last two bays of a cast-in-place structure. Local X follows the old
// column line. Z looks out of the surviving, shaded ground-floor arcade.
// Everything, including roots and exposed steel, is batched by material.
function decay(shader) {
  shader.vertexShader='varying vec3 relicP,relicN;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nrelicP=position;relicN=normal;');
  shader.fragmentShader=`
    varying vec3 relicP,relicN;
    uniform sampler2D relicTexture;
    float stain(vec2 p){
      vec4 s=texture2D(relicTexture,p);
      return s.a*.69+s.g*.31;
    }
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 nRelic=normalize(relicN);
    vec2 wallP=vec2(relicP.x+.71*relicP.z,relicP.y+.088*relicP.z);
    vec2 projP=wallP+vec2(-relicP.z*.71,relicP.z-relicP.y)*abs(nRelic.y);
    // Distort each octave by broader erosion so a long sloping plate
    // never carries the repeat of the underlying aggregate texture.
    vec2 warp=texture2D(relicTexture,projP*.047).rg-.5;
    projP=mat2(.743,-.669,.669,.743)*projP+warp*.23;
    float coarse=stain(projP*.129);
    float scab=stain(projP*.77);
    float grit=stain(projP*3.3);
    float drip=stain(wallP*vec2(.44,.021)+.008*scab);
    float humidity=1.-smoothstep(.39,1.85,relicP.y-.48*coarse);
    float damp=clamp(.64*humidity+.47*smoothstep(.45,.73,drip),0.,1.);
    float colony=.47*coarse+.35*scab+.18*grit+.13*warp.x;
    float moss=smoothstep(.517,.603,colony+.117*nRelic.y+.065*damp-.048);
    float lichen=1.-smoothstep(.002,.043,abs(.61*scab+.39*coarse-.62));
    float vein=abs(.48*stain(wallP*vec2(.24,.119))+.52*coarse-.423);
    float rot=1.-smoothstep(.004,.016+fwidth(vein),vein);
    vec3 aggregate=diffuseColor.rgb*(.48+.70*grit+.43*scab);
    aggregate*=mix(vec3(.91,.87,.76),vec3(.43,.252,.136),smoothstep(.49,.69,drip)*.73);
    aggregate=mix(aggregate,vec3(.32,.356,.232)*(.39+grit),lichen*.64);
    vec3 velvet=mix(vec3(.017,.03,.008),vec3(.174,.224,.05),smoothstep(.37,.712,scab*.38+grit*.62));
    aggregate=mix(aggregate,velvet,moss*.96);
    diffuseColor.rgb=1.27*aggregate*(1.-.41*damp)*(1.-.48*rot*(1.-moss));
  `);
}

// Fracture a footprint around its perimeter. Main faces are planar from a
// distance. The lip, exposed aggregate and worn bevels retain separate normals.
function casting(f,r,poly,top,thick,damage,tint=0xe3e1d5) {
  const c=V();
  for(const [x,z] of poly)c.add(V(x,0,z));
  c.divideScalar(poly.length);c.y=top(c.x,c.z);
  const ring=[];
  for(let j=0;j<poly.length;j++){
    const [x,z]=poly[j],[u,v]=poly[(j+1)%poly.length];
    const len=Math.hypot(u-x,v-z),steps=Math.ceil(len/Math.max(.22,damage*1.7));
    for(let i=0;i<steps;i++){
      const t=i/steps,chip=i?damage*(r()-.62)*(r()<.13?2.41:1):0;
      const X=x+t*(u-x)+(z-v)*chip/len,Z=z+t*(v-z)+(u-x)*chip/len;
      const p=V(X,top(X,Z),Z);
      const dir=V(c.x-X,0,c.z-Z).normalize();
      const bite=damage*(.14+r()*.48);
      const u0=p.clone().addScaledVector(dir,bite);
      const u1=p.clone();u1.y-=Math.min(thick*.41,bite);
      const u2=p.clone().addScaledVector(dir,(r()-.5)*damage);
      u2.y-=thick-Math.min(thick*.31,.76*bite);
      const u3=p.clone().addScaledVector(dir,damage*r());u3.y-=thick;
      ring.push([u0,u1,u2,u3]);
    }
  }
  const start=f.point(c,tint,0,.5,.5);
  f.point(V(c.x,c.y-thick,c.z),C(tint,.47),0,.5,0);
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length];
    const t=f.point(a[0],tint,0,0,0);
    f.point(b[0],tint,0,1,0);
    f.point(a[3],C(tint,.49),0,0,1);
    f.point(b[3],C(tint,.49),0,1,1);
    f.face(start,t+1,t);f.face(start+1,t+2,t+3);
    for(let j=0;j<3;j++)f.quad(a[j],b[j],b[j+1],a[j+1],C(tint,(.48+.54*r())*(1.09-.18*j)));
  }
}

// A spalled pier is a succession of irregular masonry rings. Recesses are
// deepest at the broken head and the splash line, uncovering bent cages.
function pier(f,bar,r,x,z,height,rx,rz,lx,lz,broken) {
  const n=20,count=Math.ceil(height/.38),rows=[];
  for(let i=0;i<=count;i++){
    const t=i/count,y=height*t;
    const ring=[];
    for(let k=0;k<n;k++){
      const a=TAU*(k+.5)/n;
      const u=Math.cos(a),v=Math.sin(a),shape=Math.pow(Math.abs(u)**7+Math.abs(v)**7,-1/7);
      const scar=.051*r()+(i===count||i===0?.06:0)+.067*Math.max(0,Math.sin(3*a+2*y))*r();
      const lost=broken&&i===count;
      const Y=lost?y+.37*u-.48*r():i>0&&i<count?y+.22*(r()-.5):y;
      const off=shape*(1.-scar-(lost?.25*r():0));
      ring.push(V(x+u*rx*off+lx*t,Y-.05,z+v*rz*off+lz*t));
    }
    if(i){
      const prev=rows[i-1];
      for(let j=0;j<n;j++){
        const next=(j+1)%n;
        f.quad(prev[j],ring[j],ring[next],prev[next],C(0xe2dcd0,(.71+r()*.27)*(i===1?.52:1)));
      }
    }
    rows.push(ring);
  }
  const top=rows[count],head=V(x+lx,height-(broken?.29:.03),z+lz);
  const index=f.point(head,0xb7b59e,0,.5,.5);
  for(let j=0;j<n;j++){
    const a=f.point(top[j],0xaea894,0,0,0);
    f.point(top[(j+1)%n],0xb5ae99,0,1,0);
    f.face(index,a+1,a);
  }
  if(!broken)return;
  for(let j=0;j<8;j++){
    const a=TAU*j/8+.04,radius=.017+.011*r();
    const base=V(x+lx+rx*.68*Math.cos(a),height-.94,z+lz+rz*.7*Math.sin(a));
    const elbow=base.clone().add(V(.073*r(),.78+.51*r(),.064*r()));
    const end=elbow.clone().add(dir(a+2.4*r()-1.2,.13+.4*r(),.23+1.02*r()));
    const rust=C(0x925632,.66+r()*.42);
    bar.tube(base,elbow,radius,radius,rust,0,6);
    bar.tube(elbow,end,radius,radius*.72,rust,0,6,true);
    if(j%3===1)bar.tube(end,end.clone().add(dir(a,.16,-.17)),radius*.74,.012,rust,0,5);
  }
  for(let i=0;i<2;i++)for(let j=0;j<7;j++){
    const link=k=>V(x+lx+.75*rx*Math.cos(k*TAU/8),height-.29+i*.22+.068*Math.cos(k),z+lz+.74*rz*Math.sin(k*TAU/8));
    bar.tube(link(j),link(j+1),.013,.013,0x6a3318,0,4);
  }
}

// Continuous tapered sections along a curved axis keep root elbows closed.
// A family of intertwined lateral strands follows each main buttress.
function strangler(f,r,controls,diameter) {
  const path=new T.CatmullRomCurve3(controls.map(p=>V(...p)));
  const n=controls.length*5,steps=path.getPoints(n),axes=path.computeFrenetFrames(n,false);
  for(let strand=0;strand<6;strand++){
    const phase=r()*TAU,large=strand===0,ring=large?9:5;
    const col=C([0x817355,0x726247,0x5a5340,0x69523e][Math.floor(r()*4)]);
    for(let k=0;k<=n;k++){
      const t=k/n,rad=diameter*(1.01-t*.81)*(.92+.08*Math.sin(t*16))+diameter*.15*Math.exp(-75*(t-.68)**2);
      const N=axes.normals[k],B=axes.binormals[k],twist=phase+4*t+.34*Math.sin(9*t+phase);
      const p=steps[k].clone();
      if(!large)p.addScaledVector(N,rad*1.02*Math.cos(twist)).addScaledVector(B,rad*1.02*Math.sin(twist));
      for(let j=0;j<=ring;j++){
        const a=TAU*j/ring,d=rad*(large?.88:.238+.109*Math.cos(21*t+phase))*(1+.15*Math.sin(3*a+t*7));
        const q=p.clone().addScaledVector(N,d*Math.cos(a)).addScaledVector(B,d*Math.sin(a));
        const i=f.point(q,col,0,j/ring,t);
        if(k&&j)f.face(i-ring-2,i-ring-1,i,i-1);
      }
    }
  }
}

export function ruins(game,root,grove,sea,stats){
  const site=game.buildings?.ruins?.[0];
  if(!site)return;
  const r=game.rng('wild:concrete'),yaw=site.heading??.26,s=Math.sin(yaw),c=Math.cos(yaw);
  const local=new T.Group();local.name='The Wild · tidal arcade';
  local.position.set(site.x,0,site.z);local.rotation.y=yaw;root.add(local);local.updateMatrixWorld();
  const world=(x,y,z)=>[site.x+x*c+z*s,y,site.z+z*c-x*s];
  const stone=new Form(),bar=new Form(),wood=new Form(),talus=new Form(),ferns=new Form();
  function plant(k,x,y,z,w,h=w,d=w,angle=r()*TAU){
    grove.add(k,...world(x,y,z),angle+yaw,w,h,d);
  }
  function wall(x,y,z,w,h,d){
    game.physics.addBox({center:world(x,y,z),half:[w/2,h/2,d/2],rotY:yaw,tag:'ruin'});
  }
  function deck(poly,height,thick=.54,dx=0,dz=0,wear=.21){
    const [x,z]=poly[0],top=(X,Z)=>height+(X-x)*dx+(Z-z)*dz;
    casting(stone,r,poly,top,thick,wear);
    const g=new T.BufferGeometry(),idx=[];
    g.setAttribute('position',new T.Float32BufferAttribute(poly.flatMap(([u,v])=>[u,top(u,v),v]),3));
    for(let i=2;i<poly.length;i++)idx.push(0,i,i-1);
    g.setIndex(idx);
    game.physics.addSurfaceMesh(g,local.matrixWorld,{tag:'ruin'});
  }
  function steel(x,y,z,dx,dz,span,count){
    for(let j=0;j<count;j++){
      if(r()<.24)continue;
      const t=j/count,len=.14+r()*.71;
      const start=V(x+span*t*dz-dx*.57,y+(r()-.5)*.19,z-span*t*dx-dz*.57);
      const bend=start.clone().add(V(dx*(len+.56),-.18*r(),dz*(len+.56)));
      const u=r(),v=r(),w=r(),ox=.16*Math.sin(13.42*j);
      if(u<.32)continue;
      const lead=V(dx*.22+dz*ox,-.032-.105*v,dz*.22-dx*ox);
      const end=bend.clone().add(lead).add(V(dx*.25*w+dz*ox,-.071-.59*v*v,dz*.25*w-dx*ox));
      const color=C(0xe2a472,.62+.62*w);
      bar.tube(start,bend,.014,.013,color,0,5);
      if(v>.15){
        const mid=bend.clone().add(lead);
        bar.tube(bend,mid,.013,.011,color,0,5);
        bar.tube(mid,end,.011,.009,color,0,5);
      }
    }
  }
  function vines(x,y,z,w,drop,rot=0){
    plant('wildvine',x,y,z,w,drop,1.19,rot);stats.ruinVines++;
  }
  // The upper deck survives over the west piers. A second plate has
  // buckled at the construction joint and fallen into the flooded hall.
  for(const [x,z,h,rx,rz,u,v,torn] of [
    [-17,0,8.27,.71,.83,.03,.148,0],[-9,0,8.18,.79,.91,.04,-.09,0],
    [-1.15,0,6.93,.78,.81,.395,.08,1],[6.9,0,1.73,.71,.74,-.29,.15,1],
    [14.64,0,5.46,.81,.81,-.43,-.17,1],[-17,-7.2,8.37,.78,.75,-.05,-.02,0],
    [-9,-7.2,8.36,.67,.71,.03,.02,0],[-1.13,-7.2,9.13,.69,.76,.31,.2,1],
    [6.9,-7.2,5.31,.68,.78,.38,.07,1],[14.64,-7.2,4.37,.71,.71,0,0,0],
    [-17,7.08,3.3,.59,.64,.21,-.44,1],[-8.91,7.11,1.84,.61,.65,-.32,.14,1],
    [14.65,7.19,2.24,.72,.69,-.75,.23,1],[20.5,-7.2,2.27,.69,.63,.36,-.34,1]
  ]){
    pier(stone,bar,r,x,z,h,rx,rz,u,v,torn);
    wall(x+u*.38,h*.5,z+v*.38,rx*1.81,h-.06,rz*1.81);
    casting(stone,r,[[x-1.35,z-1.26],[x+1.35,z-1.26],[x+1.27,z+1.23],[x-1.37,z+1.21]],()=>.63,.86,.21);
    if(torn)plant('saw',x+u,h-.37,z+v,.94,.53,.75);
  }
  // Punched-through rear wall and the battered edge beams.
  deck([[-19.4,-9.4],[.36,-9.4],[.68,-5.3],[.08,-2.13],[.79,1.36],[-7.5,1.98],[-18.43,1.55]],4.38,.53,-.005,-.002);
  deck([[-19.31,-9.1],[-2.9,-8.7],[-3.88,-4.86],[-6.9,-.14],[-7.28,1.57],[-18.3,1.39]],8.39,.58,-.016,-.007);
  deck([[-18.6,-.62],[.2,-.63],[.33,.53],[-18.66,.62]],3.95,.63,-.004);
  deck([[-18.64,-.6],[-7.86,-.59],[-7.91,.47],[-18.6,.55]],7.94,.57,-.016);
  deck([[-18.63,-7.76],[-17.43,-7.7],[-17.48,.06],[-18.73,.35]],7.86,7.99,.005,-.19);
  wall(-18.09,3.32,-3.73,1.13,6.75,7.78);
  deck([[4.63,-8.59],[17.3,-8.52],[16.26,1.43],[13.41,1.24],[11.72,-2.4],[7.24,-4.27]],4.5,.73,.005,-.031);
  deck([[.56,-7.46],[7.95,-6.03],[7.72,-2.04],[4.97,.71],[.96,-.16]],4.24,.6,-.465,-.069);
  deck([[-14.83,1.84],[-8,1.96],[-6.44,6.83],[-11.41,9.34],[-15.77,7.38]],4.17,.63,-.031,-.45);
  deck([[10.72,-1.6],[13.24,.94],[12.91,5.03],[9.57,6.54],[8.79,3.52]],3.94,.62,.13,-.47);
  deck([[-6.81,1.73],[-2.65,1.97],[-4.3,6.43],[-7.29,5.07]],1.44,.78,.17,-.35);
  deck([[.42,.69],[3.27,1.25],[5.29,3.3],[2.7,4.39],[.18,3.95]],.58,.49,-.094,.09);
  deck([[4.64,6.41],[8.56,5.44],[10.21,6.41],[8.02,9.47],[5.8,9.31]],.65,.66,.18,-.26);
  steel(-6.95,4,1.96,0,1,7.46,29);
  steel(-17.65,7.85,1.44,0,1,10.11,42);
  steel(.26,4.03,1,1,0,7.53,31);
  steel(13.22,4.06,1.37,0,1,3,15);
  steel(-9.66,3.92,1.89,0,1,2.48,13);
  steel(-7.23,7.87,1.42,1,0,2.8,12);

  // Break the silhouette at the undamaged parapets. Roots run from
  // live trees at slab level, through the splits, down into the water.
  for(const [x,z,y,scale] of [[-8.87,.07,8.09,.72],[-16,-6,8.26,.61],[-1,.38,4.19,.56],[14.4,-.12,4.23,.65],[-14.32,5.16,2.56,.48]]){
    plant('tree1',x,y,z,scale,scale*.83);
    for(let j=0;j<8;j++){
      const a=TAU*j/8;
      plant(j%3?'saw':'canopyBed',x+Math.sin(a)*.88,y-.12,z+.82*Math.cos(a),.87,.52+.38*r());
    }
  }
  const roots=[
    [[-8.93,8.67,.07],[-8.38,8.35,1.35],[-8.46,7.6,1.79],[-9.4,5.54,1.29],[-9.32,4.56,1.79],[-8.71,4.01,2.24],[-8.98,2.74,2.72],[-9.7,1.16,6.83],[-8.42,.21,8.92]],
    [[-8.82,8.43,0],[-7.28,8.17,-.06],[-6.88,7.5,.34],[-7.78,7,1.1],[-8.34,5.82,.85],[-7.97,4.35,1.13],[-6.76,3.89,2.03],[-6.29,1.52,2.58],[-5.03,.31,4.7]],
    [[-1.02,4.72,.49],[-.95,4.44,1.53],[-1.24,4.11,1.87],[-1.13,3.55,1.3],[-.51,2.76,.72],[-.4,1.35,1.08],[.06,.74,1.72],[1.73,.69,2.76],[2.5,.47,4.3]],
    [[-1.02,4.39,.46],[-2.61,4.49,1.32],[-2.79,4.14,1.98],[-2.1,3.08,1.44],[-1.93,2.58,.36],[-2.42,1.64,.94],[-2.34,.52,2.8],[-2.15,.19,4.47]],
    [[-1.01,4.33,.56],[.58,4.36,.53],[.86,3.91,.48],[.17,3.36,.07],[-.39,2.7,.68],[-1.13,1.67,.77],[-.45,.66,1.33],[.07,.81,3.36],[.22,.08,4.19]],
    [[14.41,4.57,.05],[13.13,4.29,.67],[12.97,3.48,.37],[12.75,3.27,.08],[12.17,2.07,2.33],[10.68,1.57,4.19],[10.44,.26,7.85]],
    [[-14.32,2.71,5.16],[-15.03,2.28,5.89],[-15.67,1.88,6.19],[-16.54,.67,6.11],[-16.34,.09,8.67]]
  ];
  for(let i=0;i<roots.length;i++)strangler(wood,r,roots[i],i===0?.43:i===2?.382:.213);
  for(const [x,y,z,w,d] of [
    [-17.39,8.27,1.43,2.26,3.65],[-12,8.23,1.47,3.46,1.95],[-9.31,8.11,1.56,2.03,4.47],
    [-17.8,4.32,1.63,2.15,3.94],[-10,4.25,1.94,1.58,1.83],[-5.72,4.25,1.91,2.25,1.73],
    [-1.83,4.23,1.8,1.91,2.59],[15.23,4.26,1.41,1.96,2.13],[7.6,4.59,-4.25,1.52,2.43]
  ]){
    vines(x,y,z,w,d);
    plant('rimBed',x,y-.018,z-.27,w,.82,1.21,0);
  }
  vines(-6.84,8.08,-.53,2.83,3.12,1.29);
  // Progressive failure of the plate edges leaves broken shelves and
  // angular fragments in the mud. Keep the middle of the pool open.
  for(let i=0;i<295;i++){
    const x=41*r()-21,z=17*r()-5;
    if((x+1)**2/31+(z-7)**2/20<1.14)continue;
    const h=.17-.018*z;
    const scale=.12+Math.pow(r(),3)*1.54,depth=scale*(.43+.71*r()),a=TAU*r();
    const poly=[];
    for(let k=0;k<5;k++){
      const b=TAU*(k+.32*r())/5,dx=Math.cos(b)*scale*.55,dz=Math.sin(b)*depth*.53;
      poly.push([x+dx*Math.cos(a)+dz*Math.sin(a),z+dz*Math.cos(a)-dx*Math.sin(a)]);
    }
    const base=h+(.12+.47*r())*scale,dx=r()-.55,dz=r()-.45;
    casting(talus,r,poly,(X,Z)=>base+dx*(X-x)+dz*(Z-z),scale*.55,.12*scale,0xb5aa96);
    if(i%5===1)plant('saw',x,base-.12,z,.61,.31+.28*r());
  }
  // Small rosettes and creeping fern fronds trace the split instead of
  // repeating a continuous hedge all the way around each floor.
  for(let i=0;i<123;i++){
    const x=i<82?r()*18-18:r()*10-18,z=i<82?1.62-.18*r():1.32-.14*r();
    const y=i<82?4.35-.005*(x+19):8.33-.016*(x+19);
    const p=V(x,y-.082,z);
    for(let j=0;j<9;j++){
      const a=j*2.4+r(),size=.18+r()*.45,u=dir(a,size*.57,size*(.13+.61*r()));
      const m=p.clone().add(u),v=dir(a+Math.PI/2,.019+size*.06);
      const q=m.clone().add(dir(a,size*.43,-.31*size*r()));
      const color=C(j%2?0x889546:0x627e38,.59+.47*r());
      ferns.quad(p,m.clone().add(v),q,m.clone().sub(v),color);
    }
  }

  // Small mats of floating heart, with a slit down to the petiole.
  // Keep the middle channel clear to reflect the underside of the deck.
  const pad=game.rng('wild:floating-heart');
  for(const [x,z] of [[-.15,1.7],[-1.86,5.33],[3.45,5.84],[-5.54,7.09],[2.23,8.98],[-.85,8.11]]){
    for(let j=0;j<29;j++){
      const angle=TAU*pad(),distance=pad()**.67;
      const p=V(x+1.31*Math.cos(angle)*distance,.271+pad()*.015,z+distance*.56*Math.sin(angle));
      const a=TAU*pad(),radius=.032+.097*pad()**1.48;
      const pigment=C([0x506825,0x809335,0x879f4b,0x596d31,0xa99544][j%5],.51+.57*pad());
      const k=ferns.point(p,pigment.clone().multiplyScalar(.53),0,.5,.5);
      for(let i=0;i<=13;i++){
        const v=a+(TAU-.26)*i/13;
        const q=p.clone().add(dir(v,radius*(.86+.21*pad()),radius*(.03+.12*pad())));
        const h=ferns.point(q,pigment,0,1,1);
        if(i)ferns.face(k,h,h-1);
      }
      if(j%10===1){
        const stem=p.clone().add(V(.02,.062,-.03));
        ferns.tube(p,stem,.004,.002,0x647838,0,4);
        for(let i=0;i<6;i++){
          const b=TAU*i/6+a,tip=stem.clone().add(dir(b,.042,.034));
          const l=dir(b+TAU/4,.013),m=stem.clone().lerp(tip,.54);
          ferns.quad(stem,m.clone().add(l),tip,m.clone().sub(l),0xffdeaf);
        }
      }
    }
  }

  const hair=game.rng('wild:lateral-roots');
  for(const points of roots){
    const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)));
    for(let j=0;j<15;j++){
      const t=.05+.69*hair();
      const start=curve.getPoint(t),angle=hair()*TAU;
      const lateral=dir(angle,.29+.43*hair(),0),length=Math.min(start.y-.19,.36+hair()*2.83);
      let a=start;
      for(let k=1;k<=9;k++){
        const s=k/9;
        const b=start.clone().addScaledVector(lateral,1-Math.exp(-s*6));
        b.y-=length*s;
        b.z+=.084*Math.sin(angle+s*7.8);b.x+=.064*Math.sin(angle-s*10.3);
        wood.tube(a,b,.034*(1.18-s),.034*(1.07-s),0x7f7251,0,4);
        a=b;
      }
    }
  }

  const stoneMat=game.materials?.make('concrete',{triplanar:true,vertexColors:true,side:T.DoubleSide,normalScale:1.51,
    key:'nature-relic',groundY:.32,weathering:1.28,onBeforeCompile(shader){
      shader.uniforms.relicTexture=sea.waterMaterial('ocean').uniforms.ripple;
      decay(shader);
    }})||new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide});
  const agedSteel=game.materials?.make('steel_rust',{triplanar:true,vertexColors:true,roughness:.76,metalness:.27})||
    new T.MeshStandardMaterial({vertexColors:true,roughness:.79});
  const living=new T.MeshStandardMaterial({vertexColors:true,roughness:.87,side:T.DoubleSide});
  game.render.prepareMaterial(living);
  const batch=(f,m,name,shadows=true)=>{
    const mesh=new T.Mesh(f.geometry(),m);
    mesh.name=name;mesh.userData.shadow=shadows?'both':'receive';mesh.receiveShadow=true;mesh.castShadow=shadows;
    local.add(mesh);return mesh;
  };
  batch(stone,stoneMat,'Spalled beams and deck fragments');
  const steelMesh=batch(bar,agedSteel,'Weathered reinforcing steel',false);
  const fragments=batch(talus,stoneMat,'Tilted concrete scree',false);
  const bark=game.materials?.make('palm_bark',{triplanar:true,vertexColors:true,roughness:.91,
    normalScale:1.64,side:T.DoubleSide,key:'wild-root',onBeforeCompile(shader){
      shader.uniforms.rootNoise=sea.waterMaterial('ocean').uniforms.ripple;
      shader.vertexShader='varying vec3 woodP;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nwoodP=position;');
      shader.fragmentShader='varying vec3 woodP; uniform sampler2D rootNoise;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 grain=vec2(woodP.x-woodP.z*.76,woodP.y+.31*woodP.z);
        vec4 fib=texture2D(rootNoise,grain*vec2(1.9,.143));
        vec4 rootColony=texture2D(rootNoise,grain*.322+fib.ra*.027);
        vec3 coat=mix(vec3(.048,.025,.011),vec3(.263,.204,.125),fib.a);
        coat=mix(coat,vec3(.12,.147,.057),smoothstep(.46,.75,rootColony.a+.33*(fib.g-.5)));
        diffuseColor.rgb=mix(coat,2.4*diffuseColor.rgb,.51)*(.56+.88*fib.g);
      `);
    }})||living;
  const rootsMesh=batch(wood,bark,'Strangler roots');
  const moss=batch(ferns,living,'Ferns on the slab edge',false);
  // A shallow area of trapped water, bounded by a low broken sill. The
  // height intersects the rising marsh floor under the remaining arcade.
  const basin=new Form(),white=C(0xffffff);
  const index=basin.point(V(-1,.248,4.2),white,0,.5,.5);
  for(let i=0;i<78;i++){
    const a=i*TAU/78,t=1+.097*Math.sin(a*4+.3)+.034*r();
    const x=-1+Math.cos(a)*9.44*t,z=4.2+Math.sin(a)*5.47*t;
    basin.point(V(x,.248,z),white,0,0,0);
    basin.face(index,1+(i+1)%78,1+i);
    if(z>6.8&&i%2===0)plant('saw',x,.06,z,.68,.31+.43*r());
  }
  const water=batch(basin,sea.waterMaterial('bay'),'Flooded foundations',false);
  water.receiveShadow=false;water.userData.shadow='none';
  stats.ruinTriangles=0;
  for(const m of local.children)stats.ruinTriangles+=m.geometry.index.count/3;
  game.debug.addShot('wild_ruins',{pos:world(3.42,2.87,13.72),target:world(-4.2,3.78,.18),time:17.37});
  game.debug.addShot('wild_eye',{pos:world(2.51,1.748,8.24),target:world(-3.2,2.38,.4),time:16.25});
  return function visibility(){
    const d=game.camera.position.distanceToSquared(local.position);
    local.visible=d<620*620;
    steelMesh.visible=moss.visible=d<138*138;
    rootsMesh.visible=fragments.visible=water.visible=d<259*259;
  };
}
