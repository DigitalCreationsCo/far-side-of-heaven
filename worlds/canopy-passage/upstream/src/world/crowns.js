import * as THREE from 'three';
import { canvas2d, canvasTexture, randomStream } from '../procedural.js';
import { addCoarseGrid, sampleSteps, setDistantIndex } from './scene-detail.js';
import { pathDistance, pathX, terrainY, trailWidth, smoothstep } from './trail.js';

const TAU=Math.PI*2;
const CELL=256, COLS=4;
const pigments=[
  [77,104,56], [96,119,65], [73,98,66],
  [94,111,65], [80,109,69], [104,125,72],
];
const rgb=(c,k=1,sh=[0,0,0])=>'rgb('+c.map((v,i)=>Math.round(Math.min(255,Math.max(0,v*k+sh[i])))).join(',')+')';
const normalColor=(x,y)=>{
  const inv=1/Math.hypot(x,y,1);
  return rgb([127.5+127.5*x*inv,127.5+127.5*y*inv,127.5+127.5*inv]);
};

function leafOutline(length,width,rand,single) {
  const curve=(rand()-.5)*width*.75, asymmetric=.86+rand()*.28;
  const tip=.81+rand()*.11, endBend=(rand()-.5)*width*.52;
  const notch=rand()<.13 || single ? Math.floor(3+rand()*11) : -20;
  const bite=.10+rand()*.31, n=18, path=new Path2D();
  const axis=t=>curve*Math.sin(Math.PI*t)+endBend*t*t*t;
  const half=t=>Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(t,.88))),.71) *
    (t<tip ? 1 : .21+.79*(1-t)/(1-tip));
  const edge=(t,side,i)=>axis(t)+side*width*half(t)*(side<0?asymmetric:1)*
    (.97+.03*Math.sin(t*19+(side<0?3:1))-(side===1 && i===notch?bite:0));
  path.moveTo(0,0);
  for(const side of [-1,1]) {
    for(let j=1;j<=n;j++) {
      const i=side<0?j:n-j, t=i/n;
      path.lineTo(t*length,edge(t,side,i));
    }
  }
  path.closePath();
  if(rand()<.09 || single) {
    const t=.20+rand()*.56, y=axis(t)+(.38+rand()*.42)*width*half(t)*(rand()<.5?-1:1);
    const radius=width*(.026+rand()*.046);
    path.moveTo(t*length+radius,y);
    path.ellipse(t*length,y,radius,radius*(1+rand()),rand()*Math.PI,0,TAU);
  }
  return {path,axis,half};
}

function blade(color,normals,rand,leaf,single=false) {
  const {x,y,angle,length,width,base,light}=leaf;
  const {path,axis,half}=leafOutline(length,width,rand,single);
  for(const ctx of [color,normals]) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.clip(path,'evenodd');
  }
  const grade=color.createLinearGradient(0,-width,0,width);
  const brightSide=rand()<.55;
  grade.addColorStop(0,rgb(base,light*(brightSide?.87:.75)));
  grade.addColorStop(.37,rgb(base,light*(brightSide?1.09:.96)));
  grade.addColorStop(.49,rgb(base,light*(brightSide?1.01:.92)));
  grade.addColorStop(.53,rgb(base,light*(brightSide?.79:1.17)));
  grade.addColorStop(.77,rgb(base,light*(brightSide?.92:1.09)));
  grade.addColorStop(1,rgb(base,light*(brightSide?.86:.92)));
  color.fillStyle=grade;
  color.fillRect(-1,-width*2,length+2,width*4);
  // The two sides of a blade turn toward different parts of the sky. Encode the
  // local fold, orientation and tilt in a shared tangent-space normal atlas.
  const roll=(rand()-.5)*.85, lean=(rand()-.5)*.75;
  const nx=-Math.sin(angle),ny=-Math.cos(angle);
  const fx=Math.cos(angle),fy=-Math.sin(angle);
  const normalAt=k=>normalColor(nx*(roll+k)+fx*lean,ny*(roll+k)+fy*lean);
  const surface=normals.createLinearGradient(0,-width,0,width);
  surface.addColorStop(0,normalAt(-.09));surface.addColorStop(.35,normalAt(-.30));
  surface.addColorStop(.47,normalAt(-.21));surface.addColorStop(.53,normalAt(.25));
  surface.addColorStop(.78,normalAt(.18));surface.addColorStop(1,normalAt(.46));
  normals.fillStyle=surface;normals.fillRect(-1,-width*2,length+2,width*4);
  color.lineCap='round';
  color.strokeStyle=rgb(base,light*1.12,[11,8,0]);color.lineWidth=Math.max(.38,width*(single?.028:.058));
  color.beginPath();color.moveTo(0,0);
  for(let j=1;j<=10;j++)color.lineTo(length*j/10,axis(j/10));
  color.stroke();
  const veins=single?12:5;
  color.strokeStyle=rgb(base,light*1.18,[7,6,0]);
  color.lineWidth=Math.max(.19,width*(single?.009:.035));
  color.globalAlpha=single?.57:.64;
  for(let j=0;j<veins;j++) {
    const t=.08+j*(.77/veins);
    for(const side of [-1,1]) {
      const end=Math.min(.98,t+.13+rand()*.10), reach=width*half(end)*(.82+rand()*.15)*side;
      color.beginPath();color.moveTo(t*length,axis(t));
      color.quadraticCurveTo((t+.04)*length,axis(t)+reach*.57,end*length,axis(end)+reach);
      color.stroke();
      if(single && j%2===0) {
        color.beginPath();color.moveTo((t+.055)*length,axis(t)+reach*.53);
        color.lineTo((t+.04)*length,axis(t)+reach*.87);color.stroke();
      }
    }
  }
  color.globalAlpha=1;
  if(single){
    for(let i=0;i<125;i++){
      const t=rand(), lateral=(rand()*2-1)*width*half(t);
      const r=(.12+rand()*.53)*(length/160);
      color.fillStyle=rand()<.75?'rgba(45,63,34,.16)':'rgba(164,170,99,.27)';
      color.beginPath();color.ellipse(t*length,lateral+axis(t),r*.74,r,angle,0,TAU);color.fill();
    }
  }
  if(rand()<.12 || single){
    const n=single?4:1;
    for(let j=0;j<n;j++){
      const t=.26+rand()*.60;
      const r=width*(.029+rand()*.075);
      const by=axis(t)+half(t)*width*(rand()<.5?-1:1)*(.67+rand()*.31);
      color.fillStyle='rgba(140,111,58,.55)';
      color.beginPath();color.ellipse(length*t,by,r*1.3,r,rand()*3,0,TAU);color.fill();
      color.fillStyle='rgba(80,66,41,.60)';
      color.beginPath();color.ellipse(length*t+r*.15,by,r*.68,r*.63,0,0,TAU);color.fill();
    }
  }
  color.restore();normals.restore();
}

function makeAtlas() {
  const color=canvas2d(CELL*COLS),normals=canvas2d(CELL*COLS);
  const rand=randomStream(927530);
  for(let tile=0;tile<COLS*COLS;tile++){
    const ox=tile%COLS*CELL,oy=Math.floor(tile/COLS)*CELL,base=pigments[tile%pigments.length];
    for(const ctx of [color,normals]){
      ctx.save();ctx.translate(ox,oy);ctx.beginPath();ctx.rect(2,2,CELL-4,CELL-4);ctx.clip();
    }
    if(tile>=12){
      blade(color,normals,rand,{x:CELL*.49,y:CELL*.965,angle:-Math.PI/2,length:CELL*.926,
        width:CELL*(.315+(tile%3)*.04),base,light:.98+rand()*.14},true);
    } else {
      const leaves=[],stems=[];
      const rootX=CELL*(.46+rand()*.07),topX=CELL*(.43+rand()*.16);
      const primary=t=>[rootX+(topX-rootX)*t+Math.sin(t*3.0)*CELL*(tile%2?.05:-.05),CELL*(.966-t*.82)];
      const skeleton=(point,thickness)=>{
        const vertices=Array.from({length:9},(_,i)=>point(i/8));
        stems.push({vertices,thickness});
      };
      skeleton(primary,1.8+rand()*.9);
      const broad=tile%4===0,compound=tile%4===1;
      const pairs=broad?4:6;
      const twig=(u,side,rank)=>{
        const start=primary(u),reach=CELL*((.245+.098*Math.sin(u*Math.PI))*(.84+.29*rand()));
        const lift=CELL*(.087+.115*rand()),kink=rand()*.07*CELL;
        const twigPoint=t=>[start[0]+side*(reach*t+kink*Math.sin(t*3.2)),start[1]-lift*t+Math.sin(t*2.7)*CELL*.032];
        skeleton(twigPoint,.7+rand()*.59);
        const count=broad?3+Math.floor(rand()*2):compound?7:5+Math.floor(rand()*2);
        let alternate=rand()<.5?-1:1;
        for(let i=0;i<=count;i++) {
          const t=.09+i*.82/count,p=twigPoint(t),p2=twigPoint(Math.min(1,t+.025));
          alternate*=-1;
          const axis=Math.atan2(p2[1]-p[1],p2[0]-p[0]);
          const a=axis+alternate*(.58+rand()*.49);
          let len=(broad?49:compound?27:35)*(.66+rand()*.54)*(1.05-.28*t);
          const ex=p[0]+len*Math.cos(a), ey=p[1]+len*Math.sin(a);
          if(ex<9 || ex>CELL-9 || ey<10 || ey>CELL-8)len*=.62;
          const senescent=rand()<.019;
          leaves.push({x:p[0],y:p[1],angle:a,length:len,width:len*(broad?.21:compound?.145:.176)*(.84+.35*rand()),
            base:senescent?[120,117,68]:base,light:(.69+rand()*.41+.11*t)*(.96+.04*rank),depth:rand()*.28+rank*.04});
        }
      };
      for(let j=0;j<pairs;j++){
        twig(.11+j*.68/pairs,-1,j);twig(.15+j*.69/pairs,1,j);
      }
      for(let i=0;i<7;i++) {
        const t=.66+i*.051,p=primary(t),side=i%2===0?-1:1;
        const len=(broad?43:32)*(.65+rand()*.35);
        leaves.push({x:p[0],y:p[1],angle:-Math.PI/2+side*(.18+rand()*.86),length:len,width:len*.2,
          base,light:.89+rand()*.23,depth:1+rand()});
      }
      for(const {vertices,thickness} of stems){
        for(const ctx of [color,normals]){
          ctx.lineCap='round';ctx.strokeStyle=ctx===color?'rgb(87,88,56)':'rgb(127,127,247)';
          for(let i=1;i<vertices.length;i++){
            ctx.lineWidth=thickness*(1.1-i*.086);
            ctx.beginPath();ctx.moveTo(...vertices[i-1]);ctx.lineTo(...vertices[i]);ctx.stroke();
          }
        }
      }
      leaves.sort((a,b)=>a.depth-b.depth);
      for(const leaf of leaves)blade(color,normals,rand,leaf);
    }
    color.restore();normals.restore();
  }
  const map=canvasTexture(color.canvas),normalMap=canvasTexture(normals.canvas,false);
  for(const tex of [map,normalMap]) {
    tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping;
    tex.anisotropy=4;
  }
  return {map,normalMap};
}

function windShader(shader,clock) {
  shader.uniforms.crownTime=clock;
  shader.vertexShader='uniform float crownTime; attribute float flex;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float slow=sin(crownTime*.87+position.x*.33+position.z*.19);
    float flutter=sin(crownTime*2.35+position.z*1.12+position.y*.74);
    transformed.xz+=vec2(.027,.012)*(slow+.32*flutter)*flex;
    transformed.y+=.014*sin(crownTime*1.34+position.z*.74+position.x*.25)*flex;
  `);
}

function newBatch(){return {p:[],n:[],uv:[],rgb:[],flex:[],idx:[],far:[],wood:[],woodIndex:[],farWood:[]};}
function addTwig(b,x,y,z,dx,dz,span,rise,drop,radius,far=false) {
  const N=far?3:5,steps=far?2:3,base=b.wood.length/3;
  for(let k=0;k<=steps;k++){
    const t=k/steps,r=radius*(1-.85*t);
    const xx=x+dx*span*t, yy=y+span*(rise*t-drop*t*t), zz=z+dz*span*t;
    for(let j=0;j<N;j++){
      const a=j*TAU/N;
      b.wood.push(xx+dz*Math.cos(a)*r,yy+Math.sin(a)*r,zz-dx*Math.cos(a)*r);
      if(k<steps){
        const i=base+k*N+j,next=base+k*N+(j+1)%N;
        b.woodIndex.push(i,next,i+N,next,next+N,i+N);
      }
    }
  }
  if(radius>.012) addCoarseGrid(b.farWood,base,N,sampleSteps(steps,drop*span>.42?2:1),sampleSteps(N,3,true));
}

// Each bent patch is one real forked branchlet. The atlas is transparent around
// each twig and blade. The patches therefore interleave at individual leaf scale.
function spray(b,rand,x,y,z,angle,len,width,rise,drop,tile,tint,leaf=false,far=false) {
  const dx=Math.sin(angle),dz=Math.cos(angle),rx=dz,rz=-dx;
  const cant=(rand()-.5)*(leaf?1.22:1.35),yawBend=(rand()-.5)*.40;
  const camber=(.045+rand()*.09)*(rand()<.78?1:-1);
  const tilt=Math.atan(rise-drop),sy=Math.sin(tilt),cy=Math.cos(tilt);
  const first=b.p.length/3;
  const rows=leaf?4:far?1:3;
  for(let j=0;j<=rows;j++) {
    const t=j/rows,bend=len*yawBend*t*t;
    const xx=x+dx*len*t+rx*bend,zz=z+dz*len*t+rz*bend;
    const yy=y+len*(rise*t-drop*t*t);
    for(let i=-1;i<=1;i++) {
      const wing=i*width*(.93+.07*Math.sin(t*Math.PI));
      const rolled=cant*(.60+.60*t);
      const lateral=wing*Math.cos(rolled),lift=wing*Math.sin(rolled)+Math.abs(wing)*camber;
      b.p.push(xx+rx*lateral,yy+lift,zz+rz*lateral);
      const nx=-rx*Math.sin(rolled)-dx*sy,ny=cy*Math.cos(rolled),nz=-rz*Math.sin(rolled)-dz*sy;
      const nl=1/Math.hypot(nx,ny,nz);
      b.n.push(nx*nl,ny*nl,nz*nl);
      const u=tile%4+(.006+(i+1)*.494),v=Math.floor(tile/4)+(.994-t*.988);
      b.uv.push(u/4,1-v/4);
      const ao=(.88+.12*t)*(1+(i===0?.014:0));
      b.rgb.push(tint[0]*ao,tint[1]*ao,tint[2]*ao);
      b.flex.push((.20+t*.80)*Math.min(1.5,.4+len*.43));
      if(j<rows && i<1){
        const a=first+j*3+i+1;
        b.idx.push(a,a+3,a+1,a+1,a+3,a+4);
      }
    }
  }
  // The large textured sprays remain continuous silhouettes. A second span
  // retains their deepest bows, while the smallest separate blades already
  // overlap leaves painted into their parent spray.
  if(!leaf) {
    const lengthSteps=len*Math.hypot(drop,yawBend)>.45?2:1;
    const columns=width*camber>.08?[0,1,2]:[0,2];
    addCoarseGrid(b.far,first,3,sampleSteps(rows,lengthSteps),columns,true);
  }
}

function finalize(b,mat,depth,twigs,group) {
  if(b.idx.length){
    const g=new THREE.BufferGeometry();
    for(const [attr,data,size] of [['position',b.p,3],['normal',b.n,3],['uv',b.uv,2],['color',b.rgb,3],['flex',b.flex,1]])
      g.setAttribute(attr,new THREE.Float32BufferAttribute(data,size));
    g.setIndex(b.idx);g.computeBoundingSphere();setDistantIndex(g,b.far);
    const m=new THREE.Mesh(g,mat);m.customDepthMaterial=depth;m.castShadow=m.receiveShadow=true;
    m.name='Broadleaf crown sprays';group.add(m);
  }
  if(b.woodIndex.length){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(b.wood,3));g.setIndex(b.woodIndex);g.computeVertexNormals();
    setDistantIndex(g,b.farWood);
    const m=new THREE.Mesh(g,twigs);m.name='Fine outer boughs';m.receiveShadow=true;group.add(m);
  }
}

function stem(b,points,radii,sides=5) {
  const first=b.wood.length/3;
  for(let i=0;i<points.length;i++) {
    const p=points[i],a=points[Math.max(0,i-1)],c=points[Math.min(points.length-1,i+1)];
    let dx=c[0]-a[0],dy=c[1]-a[1],dz=c[2]-a[2];
    const length=Math.hypot(dx,dy,dz)||1;dx/=length;dy/=length;dz/=length;
    const h=Math.hypot(dx,dz),rx=h>.001?dz/h:1,rz=h>.001?-dx/h:0;
    const ux=dy*rz,uy=dz*rx-dx*rz,uz=-dy*rx;
    for(let j=0;j<sides;j++){
      const angle=TAU*j/sides,rad=radii[i];
      b.wood.push(p[0]+rad*(rx*Math.cos(angle)+ux*Math.sin(angle)),
        p[1]+rad*uy*Math.sin(angle),p[2]+rad*(rz*Math.cos(angle)+uz*Math.sin(angle)));
      if(i<points.length-1){
        const a0=first+i*sides+j,b0=first+i*sides+(j+1)%sides;
        b.woodIndex.push(a0,b0,a0+sides,b0,b0+sides,a0+sides);
      }
    }
  }
  const last=points.length-1;
  addCoarseGrid(b.farWood,first,sides,sampleSteps(last,Math.ceil(last/2)),sampleSteps(sides,4,true));
}

function shadeSapling(batch,rand,x,z,h,radius,far,glade) {
  const y=terrainY(x,z);
  if(y<-.29)return;
  const angle=rand()*TAU, dx=Math.sin(angle),dz=Math.cos(angle);
  const tilt=h*(.09+rand()*.28),sweep=.3+rand()*.65,phase=rand()*TAU;
  const trunk=t=>[x+dx*tilt*t*t+dz*Math.sin(t*Math.PI)*sweep,
    y+h*t,z+dz*tilt*t*t-dx*Math.sin(t*Math.PI)*sweep];
  const rings=[-.016,.24,.54,.80,1],thick=h*(.0067+rand()*.005);
  stem(batch,rings.map(trunk),rings.map(t=>thick*(1-.91*t)),far?4:5);
  const color=.79+rand()*.43+glade*.10;
  const tint=[color*(.90+rand()*.14),color*(.97+rand()*.10),color*(.97+rand()*.16)];
  const species=rand()<.62?[0,4,8][Math.floor(rand()*3)]:Math.floor(rand()*12);
  const count=far?5+Math.floor(rand()*3):7+Math.floor(rand()*4);
  for(let j=0;j<count;j++){
    const t=.28+.67*((j+rand()*.55)/count);
    const base=trunk(t),a=phase+j*2.39996+(rand()-.5)*1.1;
    const ux=Math.sin(a),uz=Math.cos(a);
    const spread=radius*(.73+rand()*.58)*(1.15-.37*t);
    const rise=.25+(rand()-.5)*.61,bow=.15+rand()*.25;
    const extension=spread*(.58+rand()*.25);
    addTwig(batch,...base,ux,uz,extension,rise,bow,thick*(.25+.17*(1-t)),far);
    const leafySlots=far?2:3;
    for(let m=0;m<leafySlots;m++) {
      const k=m===0?.28:m===1?.64:1,p=[base[0]+ux*extension*k,base[1]+extension*(rise*k-bow*k*k),base[2]+uz*extension*k];
      const az=a+(m===0?-1:m===1?1:0)*(.39+rand()*.9);
      const len=spread*(.64+rand()*.40)*(m===2?.81:1);
      const light=.91+.17*rand();
      spray(batch,rand,...p,az,len,len*(.46+rand()*.18),-.10+rand()*.89,.14+rand()*.51,
        species,[tint[0]*light,tint[1]*light,tint[2]*light],false,far);
    }
  }
}

function midstory(forest,rand,at) {
  // The understorey grows in cohorts in canopy gaps. Irregular ribbons of young
  // trees occupy the space below the higher, widely separated timber crowns.
  for(const side of [-1,1]){
    for(let s=-24+rand()*3;s<111;s+=3.8+rand()*4.1){
      const retreat=smoothstep(57,74,s)*(10.4+rand()*2.4);
      const fringe=trailWidth(s)+retreat+2.3+rand()*4.4;
      const center=pathX(s)+side*fringe;
      const recruits=3+Math.floor(rand()*4);
      for(let i=0;i<recruits;i++){
        const ss=s+(rand()-.5)*5.4;
        const x=center+side*((i===0?0:rand()*4.7)-.4),z=-ss;
        const distance=pathDistance(x,z);
        if(distance<trailWidth(ss)+1.35+smoothstep(58,77,ss)*10)continue;
        const h=(i===0?3.8:1.8)+rand()*(i===0?4.5:3.9);
        const radius=Math.min(3.6,h*(.27+rand()*.20)+.35);
        shadeSapling(at(x,z),rand,x,z,h,radius,distance>14,0);
      }
    }
    // Taller secondary trees form a broken, deep silhouette at eye height
    // beyond the first stand, particularly along the far sides of the clearing.
    for(let s=-29+rand()*3;s<119;s+=4.3+rand()*5){
      const reach=12+smoothstep(54,79,s)*6+rand()*10;
      const count=3+Math.floor(rand()*3);
      for(let j=0;j<count;j++){
        const x=pathX(s)+side*(reach+rand()*4), z=-s+(rand()-.5)*7.1;
        const h=3.5+rand()*7.5, r=1.65+h*(.19+rand()*.15);
        shadeSapling(at(x,z),rand,x,z,h,r,true,0.2);
      }
    }
  }

  // Arching leaf-laden boughs are attached to existing hosts. The terminal
  // blades hang in front of the higher forest at a few naturally sheltered bends.
  for(const [s,side,width,high] of [[4.2,-1,1.36,3.2],[6.4,1,1.96,3.55],[15.7,1,2.0,3.9],
    [23.5,-1,1.5,3.1],[35.2,1,1.55,3.5],[49.7,-1,1.32,3.75],[57.8,1,1.58,3.5]]) {
    const x=pathX(s)+side*width,z=-s;
    let host,score=Infinity;
    for(const tree of forest.trees){
      if((tree.x-pathX(-tree.z))*side<1 || tree.height<7.5)continue;
      const ds=Math.hypot(tree.x-x,tree.z-z);
      if(ds<score){host=tree;score=ds;}
    }
    if(!host || score>12)continue;
    const top=terrainY(x,z)+high,h0=top+1.3+rand()*1.3,arc=.25+.45*rand();
    const anchor=host.spine?.reduce((best,p)=>Math.abs(p.y-h0)<Math.abs(best.y-h0)?p:best);
    const ax=anchor?.x??host.x,az=anchor?.z??host.z,ay=anchor?.y??h0;
    const d=Math.hypot(x-ax,z-az),dx=(x-ax)/d,dz=(z-az)/d;
    const pts=[],radii=[];
    const along=t=>[ax+(x-ax)*t+dz*arc*Math.sin(t*Math.PI),
      ay+(top-ay)*t+.33*Math.sin(t*Math.PI)-.16*Math.sin(t*Math.PI*2),
      az+(z-az)*t-dx*arc*Math.sin(t*Math.PI)];
    for(let j=0;j<=8;j++){pts.push(along(j/8));radii.push(.037*(1-.91*j/8));}
    const b=at(x,z);stem(b,pts,radii,7);
    const species=side<0?4:8,baseA=Math.atan2(dx,dz);
    for(let j=0;j<10;j++){
      const t=.27+.7*(j+rand()*.35)/10,p=along(t);
      const a=baseA+(j%2?-1:1)*(.50+rand()*1.1);
      const len=.53+rand()*.83,tint=[.97+rand()*.2,1.01+rand()*.22,.88+rand()*.21];
      spray(b,rand,...p,a,len,len*(.42+rand()*.09),.03+rand()*.55,.31+rand()*.49,species,tint);
      for(let m=0;m<4;m++){
        const u=.23+m*.18,xx=p[0]+Math.sin(a)*len*u,zz=p[2]+Math.cos(a)*len*u;
        const yy=p[1]+len*(.13*u-.43*u*u),al=a+(m%2?1:-1)*(.50+rand()*.51);
        const size=.19+rand()*.16;
        spray(b,rand,xx,yy,zz,al,size,size*(.19+rand()*.08),.08+rand()*.33,.29+rand()*.46,12+species%4,tint,true);
      }
    }
  }
}

export function buildCrowns(scene,forest,economy=false) {
  const images=makeAtlas(),time={value:0},rand=randomStream(325989);
  const material=new THREE.MeshStandardMaterial({...images,side:THREE.DoubleSide,alphaTest:.31,
    roughness:.72,metalness:0,normalScale:new THREE.Vector2(.75,.75),vertexColors:true});
  material.shadowSide=THREE.DoubleSide;
  material.onBeforeCompile=shader=>{
    windShader(shader,time);
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float transmit=clamp(.34-.56*dot(normal,directionalLights[0].direction),0.,1.);
        float rim=pow(max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction)),3.);
        vec3 incident=min(vec3(1.),directionalLights[0].color*.53);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.72,.87,.53)*incident*(.115+transmit*(.15+.19*rim));
      #endif
    `);
  };
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:images.map,alphaTest:.31,side:THREE.DoubleSide});
  depth.onBeforeCompile=shader=>windShader(shader,time);
  const twigs=new THREE.MeshStandardMaterial({color:0x535345,roughness:.87});
  const group=new THREE.Group();group.name='Evergreen canopy';scene.add(group);
  const bins=new Map();
  function at(x,z) {
    const key=Math.floor((z+150)/(economy?9:17))+'/'+Math.floor((x+52)/(economy?12:25));
    let b=bins.get(key);if(!b){b=newBatch();bins.set(key,b);}
    return b;
  }
  for(const crown of forest.crowns) {
    const {x,y,z,treeIndex}=crown;
    const tree=forest.trees[treeIndex];
    const radius=THREE.MathUtils.clamp(crown.radius,.42,4.5);
    const b=at(x,z);
    const fromPath=pathDistance(x,z),low=y-terrainY(x,z)<6.7;
    const distant=fromPath>23 || z < -117;
    const outward=tree && Math.hypot(x-tree.x,z-tree.z)>.5 ? Math.atan2(x-tree.x,z-tree.z) : rand()*TAU;
    let mainAngle=outward+(rand()-.5)*.95;
    const baseTile=Math.floor(rand()*12);
    const density=distant?5:low?6:9;
    const shoots=density+Math.floor(rand()*(low?3:5));
    const trunkLight=(low?.85:.95)+rand()*.27;
    const mainSpan=radius*(.52+rand()*.42),mainRise=-.02+rand()*.39,mainDrop=.09+rand()*.24;
    addTwig(b,x,y,z,Math.sin(mainAngle),Math.cos(mainAngle),mainSpan,mainRise,mainDrop,.009+mainSpan*.011,distant);
    for(let j=0;j<shoots;j++){
      const t=j/(shoots-1), angle=mainAngle+(j===shoots-1?0:(j%2===0?-1:1)*(.34+rand()*2.05));
      const len=radius*(low?.84:.96)*(1.0+rand()*.65)*(.98-.13*t);
      const branchX=x+Math.sin(mainAngle)*mainSpan*t,branchZ=z+Math.cos(mainAngle)*mainSpan*t;
      const branchY=y+mainSpan*(mainRise*t-mainDrop*t*t);
      const rise=(low?.10:.18)+(rand()-.46)*1.28,drop=.08+rand()*.58;
      const light=trunkLight*(.66+.37*rand()+.12*Math.max(0,rise));
      const tint=[light*(.94+rand()*.12),light*(.94+rand()*.10),light*(.90+rand()*.20)];
      const tile=rand()<.72?baseTile:Math.floor(rand()*12);
      spray(b,rand,branchX,branchY,branchZ,angle,len,len*(.48+rand()*.18),rise,drop,tile,tint,false,distant);
      if(low && fromPath<9 && j%2===0){
        // Near the trail real twisted blades stand proud of the sprig and can be
        // seen edge-on or crossed by another leaf when the observer moves.
        const dx=Math.sin(angle),dz=Math.cos(angle),span=len*.91;
        addTwig(b,branchX,branchY,branchZ,dx,dz,span,rise,drop,.0045+len*.0016);
        const count=5+Math.floor(rand()*4);
        for(let n=0;n<count;n++){
          const u=.23+.7*(n+rand()*.37)/count,ax=branchX+dx*span*u,az=branchZ+dz*span*u;
          const ay=branchY+span*(rise*u-drop*u*u);
          const size=(.11+rand()*.16)*Math.min(1.25,.75+radius*.24);
          const a=angle+(n%2?1:-1)*(.43+rand()*.94);
          spray(b,rand,ax,ay,az,a,size,size*(.18+rand()*.15),.08+(rand()-.4)*.7,.14+rand()*.54,12+baseTile%4,tint,true);
        }
      }
    }
  }
  midstory(forest,rand,at);
  for(const [key,b] of bins){
    finalize(b,material,depth,twigs,group);
    bins.delete(key);
  }
  return elapsed=>{time.value=elapsed;};
}
