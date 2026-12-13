import * as THREE from 'three';
import { randomStream } from '../procedural.js';
import { noise2, pathX, terrainY, trailWidth, smoothstep } from './trail.js';
import { buildLeafAtlas, leafTiles as L, leafUV } from './leaf-textures.js';
import { setDistantIndex } from './scene-detail.js';
import { plantGingerFlowers } from './ginger.js';

const PI=Math.PI, TAU=2*PI;
const rng=randomStream;
const point=(x,y,z)=>({x,y,z});
const range=(r,a,b)=>a+(b-a)*r();
const choose=(r,items)=>items[Math.floor(r()*items.length)];
const batch=()=>({position:[],color:[],uv:[],flex:[],index:[],farIndex:[]});
function vertex(b,x,y,z,color,shade,uv,flex){
  b.position.push(x,y,z);
  b.color.push(color[0]*shade,color[1]*shade,color[2]*shade);
  b.uv.push(uv[0],uv[1]);b.flex.push(flex);
}
function leafColor(r,light=1) {
  const v=(.71+.45*r())*light;
  return [v*range(r,.91,1.13),v*range(r,.95,1.07),v*range(r,.89,1.15)];
}
function centerLine(base,angle,horizontal,lift,arch,bow=0) {
  const fx=Math.cos(angle),fz=Math.sin(angle),sx=-fz,sz=fx;
  return t=>{
    const sine=Math.sin(PI*t),ahead=horizontal*(.78*t+.22*t*t);
    return point(base.x+fx*ahead+sx*bow*sine,base.y+lift*t+arch*sine,base.z+fz*ahead+sz*bow*sine);
  };
}
function stem(b,line,radius,r2,color,steps=5,sides=5) {
  const first=b.position.length/3;
  for(let i=0;i<=steps;i++){
    const t=i/steps,c=line(t),lo=line(Math.max(0,t-.015)),hi=line(Math.min(1,t+.015));
    const x=hi.x-lo.x,y=hi.y-lo.y,z=hi.z-lo.z,flat=Math.hypot(x,z),len=Math.hypot(x,y,z)||1;
    const rightX=flat>1e-5?-z/flat:1,rightZ=flat>1e-5?x/flat:0;
    const upX=y*rightZ/len,upY=(z*rightX-x*rightZ)/len,upZ=-y*rightX/len;
    const rad=radius+(r2-radius)*t;
    for(let j=0;j<=sides;j++){
      const a=j/sides*TAU,co=Math.cos(a)*rad,si=Math.sin(a)*rad;
      vertex(b,c.x+rightX*co+upX*si,c.y+upY*si,c.z+rightZ*co+upZ*si,
        color,.71+t*.29,leafUV(L.stem,j/sides,t),.055*t);
      if(i&&j){
        const d=first+i*(sides+1)+j,a0=d-sides-2;
        b.index.push(a0,d-1,a0+1,a0+1,d-1,d);
      }
    }
  }
  const ar=steps>4?[0,Math.round(steps/2),steps]:[0,steps];
  const cs=[0,Math.round(sides/3),Math.round(sides*2/3),sides];
  for(let i=1;i<ar.length;i++)for(let j=1;j<cs.length;j++){
    const a=first+ar[i-1]*(sides+1)+cs[j-1],q=first+ar[i-1]*(sides+1)+cs[j];
    const h=first+ar[i]*(sides+1)+cs[j-1],k=first+ar[i]*(sides+1)+cs[j];
    b.farIndex.push(a,h,q,q,h,k);
  }
}

function blade(b,r,{line,angle,width,tile,color,kind='lance',rows=9,columns=4,flex=.3,roll=0}) {
  const first=b.position.length/3,sideX=-Math.sin(angle),sideZ=Math.cos(angle);
  const forwardX=Math.cos(angle),forwardZ=Math.sin(angle);
  const phase=r()*TAU,twist=range(r,-.60,.60),skew=range(r,-.12,.12),edgeRipple=range(r,.035,.084);
  for(let i=0;i<=rows;i++){
    const t=i/rows,c=line(t),sine=Math.sin(PI*t);
    let shape=Math.pow(Math.max(.0001,sine),.70)*(1.23-.48*t);
    if(kind==='arrow')shape=(.58*Math.pow(1-t,2.6)+Math.pow(Math.max(.0001,sine),.78)*(.95-.32*t));
    if(kind==='palm')shape=Math.pow(Math.max(.0001,sine),.56)*(.85+.15*t);
    const compound=kind==='frond';
    if(compound)shape=.67+.36*Math.sin(PI*Math.min(.98,t+.06));
    const w=width*shape;
    const tilt=roll+twist*(t-.35)+.13*Math.sin(t*5+phase)+.11*t*t*Math.sin(phase+t*3);
    const ct=Math.cos(tilt),st=Math.sin(tilt);
    for(let j=0;j<=columns;j++){
      const u=j/columns,q=2*u-1,abs=Math.abs(q);
      const scallop=1+edgeRipple*Math.sin(t*(kind==='palm'?18:27)+phase+q*.43)*abs*abs;
      const chip=(tile===L.torn&&abs>.91&&Math.sin(i*4.63+phase+q)>.72)? .85:1;
      const side=q*w*ct*(1+skew*q)*scallop*chip;
      const crease=(1-abs)*(.09+.06*Math.sin(t*5+phase))*w*sine;
      const down=(compound?.23:kind==='palm'?.27:.26)*w*abs*abs;
      const corrugation=width*edgeRipple*abs*Math.sin(phase+q*.7+t*35)*sine;
      const basalLobes=kind==='arrow'?-width*.84*abs*abs*(1-t)**3:0;
      const rake=compound?(Math.sin(PI*t)*.12*w*q+.07*w*Math.sin(t*7+q)):0;
      const offY=q*w*st+crease-down+corrugation;
      const exposure=(.83+.15*t+.035*(q+1))*(1-.055*abs);
      vertex(b,c.x+sideX*side+forwardX*(basalLobes+rake),c.y+offY,
        c.z+sideZ*side+forwardZ*(basalLobes+rake),color,exposure,leafUV(tile,u,t),flex*(.04+t*t*.96));
      if(i&&j){
        const d=first+i*(columns+1)+j,a=d-columns-2;
        b.index.push(a,a+1,d-1,a+1,d,d-1);
      }
    }
  }
  const rings=rows>7?[0,Math.round(rows*.23),Math.round(rows*.53),Math.round(rows*.78),rows]:
    [0,Math.round(rows*.45),rows];
  // Narrow pinnae retain both edges and their widest middle ring at distance.
  // Their transverse fold is smaller than the shadow texels along the trail.
  const across=width<.085?[0,columns]:[0,columns/2,columns];
  for(let i=1;i<rings.length;i++)for(let j=1;j<across.length;j++){
    const a=first+rings[i-1]*(columns+1)+across[j-1],q=first+rings[i-1]*(columns+1)+across[j];
    const h=first+rings[i]*(columns+1)+across[j-1],k=first+rings[i]*(columns+1)+across[j];
    b.farIndex.push(a,q,h,q,k,h);
  }
}

// Repeated shoots follow the buried rhizome. Taller shoots carry tiered lateral sprays.
function thicket(b,r,x,y,z,size,kind,low=false) {
  const age=r(),rot=r()*TAU,plants=low?2:2+Math.floor(2*r());
  for(let j=0;j<plants;j++){
    const heading=rot+j*2.23+range(r,-.55,.55),offset=size*range(r,.08,.46);
    const bx=x+Math.cos(heading)*offset,bz=z+Math.sin(heading)*offset;
    const surface=terrainY(bx,bz),height=size*range(r,.66,1.17);
    const foot=point(bx,surface-.035,bz),lean=height*(low?.26:range(r,.10,.38));
    const leader=centerLine(foot,heading,lean,height,height*.055,height*range(r,-.075,.085));
    const stemTint=leafColor(r,.83);
    stem(b,leader,height*.009,height*.002,stemTint,3,4);
    const spiral=rot+j*.50+age*2.7,n=low?3:4;
    for(let k=0;k<n;k++){
      const t=.24+.72*k/(n-1),a=spiral+k*(2.32+r()*.22);
      const len=size*range(r,.39,.73)*(1.12-.38*t);
      const line=centerLine(leader(t),a,len,len*range(r,-.21,.37)+len*t*.28,len*range(r,.09,.27),len*range(r,-.13,.13));
      const tint=leafColor(r,.80+.28*t);
      blade(b,r,{line,angle:a,width:len*(kind===L.cane?.23:range(r,.25,.39)),kind:'frond',tile:kind,color:tint,
        rows:low?4:5,columns:2,flex:.31,roll:range(r,-.68,.66)});
    }
  }
}

// A near fern is built pinna by pinna so adjacent pinnae can fold and curl independently.
function treeFern(b,r,x,y,z,scale,stemHeight) {
  const foot=point(x,y-.055,z),a0=r()*TAU;
  const trunk=centerLine(foot,a0,stemHeight*.14,stemHeight,stemHeight*.02);
  stem(b,trunk,.041*scale,.028*scale,[.55,.51,.37],3,7);
  const old=randomStream((Math.round(x*1193)^Math.round(z*3543))|0);
  for(let k=0;k<8;k++){
    const u=.20+.73*(k+old()*.5)/8,angle=a0+k*2.4+old()*.5,base=trunk(u);
    const remnant=scale*(.064+.12*old());
    const stub=centerLine(base,angle,remnant,remnant*(.31+old()*.55),.017*scale);
    stem(b,stub,.017*scale,.009*scale,[.57,.44,.26],2,4);
    if(k%3===0){
      const skirt=centerLine(stub(1),angle,remnant*.71,-remnant*1.7,.049*scale,remnant*.12);
      blade(b,old,{line:skirt,angle,width:.027*scale,tile:L.bronze,color:[.70,.47,.27],rows:4,columns:2,roll:old()-.45,flex:.08});
    }
  }
  const crown=trunk(1),fronds=7+Math.floor(r()*2);
  for(let j=0;j<fronds;j++){
    const h=j/(fronds-1),a=a0+j*2.4+range(r,-.3,.3),g=scale*range(r,.68,1.12);
    const axis=centerLine(crown,a,g*(1.05-.36*h),g*(-.20+.56*h),g*range(r,.29,.54),g*range(r,-.10,.12));
    const tint=leafColor(r,.87+.24*h);
    stem(b,axis,g*.0075,g*.0009,tint,9,4);
    const pairs=12+Math.floor(r()*3);
    for(let k=0;k<pairs;k++)for(const side of [-1,1]){
      const t=.12+.84*k/(pairs-1)+(side>0?.009:0),n=axis(t);
      const u=a+side*(.94+.35*(1-t)+range(r,-.09,.09)),len=g*(.032+.22*Math.sin(PI*(t*.93+.08))**.74)*range(r,.90,1.08);
      const fall=-len*range(r,.13,.53),line=centerLine(n,u,len,fall,len*.11,len*range(r,-.08,.08));
      blade(b,r,{line,angle:u,width:len*(.115+.045*r()),tile:L.pinna,color:tint,
        rows:4,columns:2,kind:'palm',roll:side*range(r,.13,.57),flex:.32*t});
    }
  }
}

function groundFern(b,r,x,y,z,size,tile) {
  const n=4+Math.floor(r()*3),rot=r()*TAU,foot=point(x,y+.018,z);
  for(let j=0;j<n;j++){
    const a=rot+j*2.4+range(r,-.42,.42),len=size*range(r,.62,1.16);
    const line=centerLine(foot,a,len,len*range(r,.04,.55),len*range(r,.20,.47),len*range(r,-.14,.14));
    blade(b,r,{line,angle:a,width:len*range(r,.21,.30),kind:'frond',tile,color:leafColor(r,.99),
      rows:5,columns:2,roll:range(r,-.65,.65),flex:.25});
  }
}

function ginger(b,r,x,y,z,scale,coarse=false) {
  const stems=coarse?2:2+Math.floor(r()*2.7),rotation=r()*TAU;
  const old=randomStream(Math.round(x*9271)^Math.round(z*1403));
  for(let k=0;k<stems;k++){
    const a=rotation+k*2.28+range(r,-.55,.55);
    const span=scale*range(r,.10,.29),bx=x+Math.cos(a)*span,bz=z+Math.sin(a)*span;
    const p=point(bx,terrainY(bx,bz)-.061,bz);
    const height=scale*range(r,.62,1.18),lean=scale*range(r,.08,.26);
    const stalk=centerLine(p,a,lean,height,.02*scale,scale*range(r,-.05,.05));
    const stalkTint=leafColor(r,.79);
    stem(b,stalk,.018*scale,.007*scale,stalkTint,coarse?2:4,5);
    if(!coarse || k===0){
      // Overlapping basal sheaths surround the pseudostem. The lower ones
      // peel back and lie against the litter rather than ending in a flat cut.
      for(let j=0;j<3;j++){
        const t=.032+.072*j+old()*.043,az=a+j*2.31+old()*.71,l=scale*(.135+.105*old());
        const sheath=centerLine(stalk(t),az,l*.58,l*(.53+.31*old()),l*.19,l*(old()-.5)*.3);
        blade(b,old,{line:sheath,angle:az,width:l*.16,kind:'lance',tile:j?L.herb:L.bronze,
          color:j?[.87,.78,.55]:[.76,.55,.34],rows:4,columns:2,roll:range(old,-.4,.4),flex:.045});
      }
    }
    const pairPlane=r()*TAU,count=coarse?4:5+Math.floor(2*r());
    for(let j=0;j<count;j++){
      const t=.23+.73*j/(count-1),n=stalk(t);
      const heading=pairPlane+PI*(j%2)+.43*j+range(r,-.45,.45);
      const length=scale*(range(r,.39,.78))*(1.08-.35*t);
      const width=length*range(r,.13,.245),tipLift=length*(.015+.54*t+range(r,-.22,.27));
      const pet=centerLine(n,heading,length*range(r,.08,.16),length*range(r,.045,.13),length*.018);
      stem(b,pet,.008*scale,.0034*scale,stalkTint,2,4);
      const line=centerLine(pet(1),heading,length*(.83+.14*r()),tipLift,length*(.14+.12*r()),length*range(r,-.12,.12));
      const tile=j===count-1&&r()<.15?L.bronze:(r()<.26?L.torn:L.ginger);
      blade(b,r,{line,angle:heading,width,tile,color:leafColor(r,.94+.15*t),
        rows:coarse?5:9,columns:coarse?2:4,flex:.34,roll:range(r,-.49,.45)});
    }
  }
}

function arum(b,r,x,y,z,scale,small=false) {
  const heading=r()*TAU,count=small?4+Math.floor(r()*3):5+Math.floor(r()*3);
  for(let j=0;j<count;j++){
    const a=heading+j*2.39+range(r,-.52,.52),m=scale*range(r,.65,1.16);
    const p=point(x+range(r,-.065,.065)*scale,y-.015,z+range(r,-.065,.065)*scale);
    const pet=centerLine(p,a,m*range(r,.18,.42),m*range(r,.34,.68),m*.12,m*range(r,-.06,.06));
    const tint=leafColor(r,small?.86:1.02);
    stem(b,pet,m*(small?.013:.014),m*.006,tint,small?2:3,5);
    const line=centerLine(pet(1),a,m*range(r,.29,.67),m*range(r,-.21,.15),m*.070,m*range(r,-.06,.09));
    const young=j===count-1&&r()<.21;
    blade(b,r,{line,angle:a,width:m*range(r,small?.12:.15,small?.21:.25),
      tile:young?L.bronze:small?L.herb:L.arum,kind:small?'lance':'arrow',color:tint,
      rows:small?5:9,columns:small?2:6,roll:range(r,-.60,.56),flex:small?.15:.33});
  }
}

function fern(b,r,x,y,z,scale,variant,coarse=false) {
  const rot=r()*TAU,count=coarse?5:6+Math.floor(r()*4);
  const crown=point(x,y+scale*.035,z);
  for(let j=0;j<count;j++){
    const a=rot+j*2.39+range(r,-.28,.28),len=scale*range(r,.65,1.13);
    const tall=(j+.4)/count;
    const reach=len*(1.03-.31*tall),tip=len*range(r,-.055,.22)+tall*len*.31;
    const line=centerLine(crown,a,reach,tip,len*range(r,.24,.49),len*range(r,-.12,.12));
    const stemEnd=range(r,.095,.23),startLine=t=>line(stemEnd+(1-stemEnd)*t);
    const tint=leafColor(r,.81+.22*tall);
    stem(b,t=>line(t*stemEnd),scale*.007,scale*.0041,tint,2,4);
    blade(b,r,{line:startLine,angle:a,width:len*range(r,.17,.28),kind:'frond',tile:variant,color:tint,
      rows:coarse?6:10,columns:coarse?2:4,roll:range(r,-.55,.52),flex:.33});
  }
}

function palm(b,r,x,y,z,scale,close) {
  const base=point(x,y-.03,z),spin=r()*TAU;
  const stemLine=centerLine(base,spin,scale*.10,scale*range(r,.38,.69),scale*.015);
  stem(b,stemLine,scale*.030,scale*.021,leafColor(r,.70),4,7);
  const n=close?7:6,crown=stemLine(1);
  for(let j=0;j<n;j++){
    const a=spin+j*2.40+range(r,-.28,.28),age=j/(n-1);
    const length=scale*range(r,.58,1.02),arc=length*range(r,.34,.56),raise=length*(-.32+age*.97);
    const axis=centerLine(crown,a,length*(1.04-.31*age),raise,arc,length*range(r,-.16,.17));
    const tint=leafColor(r,.80+.25*age);
    if(!close) {
      stem(b,t=>axis(t*.14),scale*.013,scale*.008,tint,2,4);
      blade(b,r,{line:t=>axis(.12+t*.88),angle:a,width:length*.28,tile:L.feather,color:tint,kind:'frond',rows:8,columns:4,flex:.55,roll:range(r,-.31,.31)});
      continue;
    }
    stem(b,axis,scale*.012,.0015,tint,11,5);
    const pairs=13+Math.floor(r()*5);
    const tilt=range(r,-.33,.33);
    for(let k=0;k<pairs;k++){
      const t=.16+k/(pairs-1)*.81;
      for(const side of [-1,1]){
        const u=Math.min(.99,t+(side>0?.006:0)),pos=axis(u);
        const heading=a+side*range(r,.79,1.14)+side*(1-t)*.20;
        const dist=length*(.085+.26*Math.sin(PI*Math.min(1,u+.04))**.76)*range(r,.86,1.12);
        const fall=-dist*range(r,.34,.79)+side*tilt*dist;
        const pinna=centerLine(pos,heading,dist,fall,dist*.13,dist*range(r,-.045,.05));
        blade(b,r,{line:pinna,angle:heading,width:dist*range(r,.047,.069),tile:L.palm,color:tint,kind:'palm',
          rows:4,columns:2,roll:side*range(r,.25,.68)+tilt,flex:.44*t});
      }
    }
  }
}

function fanPalm(b,r,x,y,z,scale) {
  const p=point(x,y,z),rot=r()*TAU,leaves=4+Math.floor(r()*3);
  for(let j=0;j<leaves;j++){
    const a=rot+j*2.4+range(r,-.36,.36),size=scale*range(r,.65,1.10);
    const pet=centerLine(p,a,size*range(r,.13,.33),size*range(r,.40,.74),size*.09);
    const color=leafColor(r,range(r,.86,1.07));
    stem(b,pet,.011*size,.006*size,color,4,5);
    const base=pet(1),n=13+Math.floor(r()*4),spread=range(r,.97,1.32),tilt=range(r,.24,.79);
    for(let k=0;k<n;k++){
      const side=k/(n-1)*2-1,heading=a+side*spread;
      const len=size*(.48+.28*(1-side*side))*range(r,.94,1.05);
      const line=centerLine(base,heading,len*(.71+.12*Math.abs(side)),len*(tilt-.37*side*side),
        len*(.27+range(r,-.04,.04)),side*len*.03);
      blade(b,r,{line,angle:heading,width:len*spread/(n-.8)*1.14,
        tile:L.palm,kind:'palm',color,rows:4,columns:2,roll:side*.47+range(r,-.14,.14),flex:.41});
    }
  }
}

function sapling(b,r,x,y,z,h) {
  const a=r()*TAU,p=point(x,y-.064,z),trunk=centerLine(p,a,h*range(r,.14,.36),h,h*.035,h*.12);
  const bark=[.44,.42,.32];
  stem(b,trunk,h*.0135,h*.0022,bark,5,5);
  const angle0=r()*TAU;
  for(let k=0;k<5;k++){
    const u=.32+.155*k,n=trunk(u),heading=angle0+k*2.30+range(r,-.5,.5);
    const len=h*(.24+.14*r())*(1.18-.42*u);
    const twig=centerLine(n,heading,len,len*range(r,-.17,.25),len*.16,len*.08);
    stem(b,twig,h*.0038,h*.0008,bark,3,4);
    for(let j=0;j<5;j++){
      const t=.23+.18*j,ang=heading+(j%2?-1:1)*range(r,.71,1.22);
      const reach=h*range(r,.09,.155),line=centerLine(twig(t),ang,reach,reach*range(r,-.45,.08),reach*.09);
      blade(b,r,{line,angle:ang,width:reach*range(r,.15,.235),tile:j===4&&r()<.10?L.bronze:L.laurel,color:leafColor(r),
        rows:4,columns:2,flex:.28,roll:range(r,-.68,.68)});
    }
  }
}

function finish(b,mat,depth) {
  const g=new THREE.BufferGeometry();
  g.setIndex(b.index);g.setAttribute('position',new THREE.Float32BufferAttribute(b.position,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(b.color,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));
  g.setAttribute('leafFlex',new THREE.Float32BufferAttribute(b.flex,1));
  g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,mat);mesh.name='Understory';mesh.castShadow=mesh.receiveShadow=true;
  setDistantIndex(g,b.farIndex);
  mesh.customDepthMaterial=depth;
  return mesh;
}

export function buildUnderstory(scene,economy=false) {
  const textures=buildLeafAtlas(),time={value:0};
  const material=new THREE.MeshStandardMaterial({...textures,vertexColors:true,roughness:1,
    bumpScale:.0024,side:THREE.DoubleSide,alphaTest:.37,metalness:0});
  const depth=new THREE.MeshDepthMaterial({map:textures.map,alphaTest:.37,side:THREE.DoubleSide,depthPacking:THREE.RGBADepthPacking});
  function injectWind(shader){
    shader.uniforms.uForestTime=time;
    shader.vertexShader='attribute float leafFlex; uniform float uForestTime;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float phase=position.x*.79+position.z*.33;
      float breeze=sin(uForestTime*1.17+phase)*.012+sin(uForestTime*2.31+position.z*1.47)*.006;
      float gust=.70+.30*sin(uForestTime*.41+position.z*.084);
      transformed.x+=leafFlex*breeze*gust;
      transformed.z+=leafFlex*.005*sin(phase*.81+uForestTime*1.62);
      transformed.y+=leafFlex*breeze*.23;
    `);
  }
  depth.onBeforeCompile=injectWind;depth.customProgramCacheKey=()=>'understory-shadow';
  material.onBeforeCompile=shader=>{
    injectWind(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float wrap=max(0.,-dot(normal,directionalLights[0].direction));
        vec3 incident=min(vec3(1.),directionalLights[0].color*.53);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.25,.33,.14)*incident*wrap*wrap;
      #endif
    `);
  };
  const ground=new THREE.Group();ground.name='Understory plants';scene.add(ground);
  const rand=rng(0x48a9a101),batches=new Map(),gingers=[];
  function place(species,s,side,offset,size,option=false){
    const x=pathX(s)+side*offset,z=-s,y=terrainY(x,z);
    if(y<-.42)return;
    const key=economy ? Math.floor((s+22)/6)+','+Math.floor(x/7) : Math.floor((s+22)/11)*2+(side>0?1:0);
    if(!batches.has(key))batches.set(key,batch());
    const b=batches.get(key);
    if(species==='matted')groundFern(b,rand,x,y,z,size,option||L.fern);
    else if(species==='sprays')thicket(b,rand,x,y,z,size,option||L.sprig,size<.80);
    else if(species==='treefern')treeFern(b,rand,x,y,z,size,typeof option==='number'?option:size*.4);
    else if(species==='fern')fern(b,rand,x,y,z,size,L.fern,option);
    else if(species==='lace')fern(b,rand,x,y,z,size,L.lacy,option);
    else if(species==='ginger'){ginger(b,rand,x,y,z,size,option);gingers.push({x,z});}
    else if(species==='aroid')arum(b,rand,x,y,z,size);
    else if(species==='herb')arum(b,rand,x,y,z,size,true);
    else if(species==='palmetto')fanPalm(b,rand,x,y,z,size);
    else if(species==='palm')palm(b,rand,x,y,z,size,option);
    else sapling(b,rand,x,y,z,size);
  }
  for(const side of [-1,1]){
    for(let s=-16;s<105;s+=range(rand,1.05,2.15)){
      const open=smoothstep(64,76,s);
      const shoulder=trailWidth(s)+open*(1.75+rand()*2);
      const patch=noise2(s*.12,20+side*9);
      const choice=rand(),off=shoulder+range(rand,.22,1.55)+(patch-.4)*.4;
      if(open<.85||rand()<.65) {
        if(choice<.32)place('lace',s,side,off,range(rand,.39,1.1));
        else if(choice<.54)place('aroid',s,side,off+.18,range(rand,.65,1.27));
        else if(choice<.70)place('ginger',s,side,off+.24,range(rand,.73,1.43));
        else if(choice<.86)place('fern',s,side,off,range(rand,.50,1.23));
        else place('sapling',s,side,off+.5,range(rand,1.0,2.2));
        for(let k=0;k<2+Math.floor(rand()*3);k++){
          const off2=shoulder+range(rand,-.16,1.80);
          place('herb',s+range(rand,-.70,.8),side,off2,range(rand,.19,.52));
        }
      }
      if(rand()<.78){
        const out=shoulder+range(rand,2.0,5.9);
        const se=choose(rand,['ginger','aroid','fern','sapling','palm','lace']);
        const h=se==='palm'?range(rand,1.65,3):se==='sapling'?range(rand,1.8,3.25):range(rand,1.0,1.65);
        place(se,s+range(rand,-.7,.7),side,out,h,se!=='palm');
      }
    }
    for(let s=-15;s<102;s+=range(rand,2.8,6.2)){
      const opening=smoothstep(63,77,s);
      const shoulder=trailWidth(s)+opening*2.9;
      const n=choose(rand,['palm','palm','ginger','sapling','palmetto']);
      const off=shoulder+range(rand,3.7,9.3);
      place(n,s,side,off,n==='palm'?range(rand,2.1,3.8):n==='sapling'?range(rand,2.8,4.1):range(rand,1.4,2.4),n==='ginger');
    }
  }
  const specimens=[
    ['palm',1.9,-1,3.48,2.45,true],['aroid',3.9,1,2.42,1.56],
    ['fern',.8,1,1.76,1.05],['ginger',4.6,-1,2.65,1.50],
    ['palmetto',9.4,1,3.50,1.77],['palm',13.1,1,3.85,2.65,true],
    ['aroid',16.2,-1,2.31,1.72],['palm',25.8,-1,3.60,2.23,true],
    ['palmetto',36.4,-1,2.60,1.47],['palm',42.3,1,3.49,2.42,true],
    ['palm',55.6,-1,3.60,2.46,true],['aroid',61.6,1,2.64,1.39],
    ['palm',71.2,1,7.35,2.43,true],['palmetto',81.1,-1,7.8,1.89],
    ['palm',91.4,-1,8.85,2.65,true],['fern',94.3,1,5.6,.95],
    ['treefern',2.85,-1,2.34,1.48,.78],['treefern',1.72,1,2.18,1.24,.40],
    ['palmetto',4.7,1,2.82,1.81],['aroid',1.2,-1,2.06,1.20],['palm',5.8,-1,3.02,2.73,true],
    ['treefern',10.9,1,2.18,1.69,.97],['treefern',21.9,-1,2.39,1.33,.42],
    ['treefern',32.2,1,2.51,1.52,.84],['treefern',48.7,-1,2.11,1.41,.89],
    ['treefern',58.9,1,2.37,1.49,.56],['treefern',73.4,-1,5.4,1.67,.69]
  ];
  specimens.forEach(args=>place(...args));
  // Colonies start at irregular distances from the tread. Ravines, shaded banks and
  // small openings therefore collect different mixtures instead of two rows of plants.
  for(const side of [-1,1]){
    for(let s=-18;s<104;s+=range(rand,2.55,4.50)){
      const opening=smoothstep(63,76,s),bank=trailWidth(s)+opening*(1.7+rand()*1.6);
      const near=bank+range(rand,.36,2.95),far=near+range(rand,2.1,5.7);
      const width=range(rand,1.3,3.8),moist=noise2(s*.16+11,side*8.1);
      const morph=choose(rand,[L.sprig,L.elliptic,L.cane,L.rattan]);
      const plants=opening>.8?5+Math.floor(rand()*4):9+Math.floor(rand()*8);
      for(let i=0;i<plants;i++){
        const along=s+(rand()+rand()-1)*width*1.64;
        const reach=Math.max(trailWidth(along)+opening*1.5+.055,near+(far-near)*rand()+(rand()-.5)*1.9);
        const cluster=rand(),size=range(rand,.62,1.23);
        if(cluster<.38)place('matted',along,side,reach,size*(.64+.40*moist),rand()<.64?L.lacy:L.fern);
        else if(cluster<.79)place('sprays',along,side,reach,size*(1.05+.55*moist),morph);
        else if(cluster<.89)place('aroid',along,side,reach,size);
        else if(cluster<.95)place('palm',along,side,reach+.4,range(rand,1.42,2.88));
        else place('ginger',along,side,reach,size*1.44,true);
      }
      if(opening<.85){
        const inward=rand()<.62?.20:1.15;
        for(let h=0;h<4+Math.floor(rand()*5);h++){
          const at=s+range(rand,-2.1,2.12),off=trailWidth(at)+inward+rand()**1.7*2.25;
          place('matted',at,side,off,range(rand,.26,.69),moist>.55?L.fern:L.lacy);
        }
      }
      for(let j=0;j<(opening>.7?2:5);j++){
        const along=s+range(rand,-2.9,3),off=bank+range(rand,6.2,14.5);
        place('sprays',along,side,off,range(rand,1.38,2.72),choose(rand,[L.elliptic,L.sprig,L.cane]));
      }
    }
  }
  for(const [key,b] of batches){
    if(b.index.length)ground.add(finish(b,material,depth));
    batches.delete(key);
  }
  plantGingerFlowers(scene,gingers);
  return {group:ground,update(seconds){time.value=seconds;}};
}
