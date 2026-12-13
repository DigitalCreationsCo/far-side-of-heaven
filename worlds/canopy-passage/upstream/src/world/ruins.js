import * as THREE from 'three';
import { createMasonry } from './masonry.js';
import { randomStream } from '../procedural.js';
import { noise2, pathX, terrainY, trailWidth, smoothstep } from './trail.js';

// The gate follows the old watercourse. Its local +Z axis faces the approaching walker.
const gateS=81.3, gateYaw=.085, gateX=pathX(gateS);
const cos=Math.cos(gateYaw), sin=Math.sin(gateYaw);
function world(u,v) { return {x:gateX+u*cos+v*sin,z:-gateS-u*sin+v*cos}; }

export function buildRuins(scene) {
  const masonry=createMasonry(scene);
  const random=randomStream(0xca4a1);
  const between=(a,b)=>a+(b-a)*random();
  const plantSites=[], reliefSites=[], paving=[], shafts=[];
  const court=.435;

  function stone(u,v,bottom,w,h,d,o={}) {
    const p=world(u,v), yaw=gateYaw+(o.yaw||0);
    const item={x:p.x,y:bottom+h/2,z:p.z,w,h,d,yaw,roll:o.roll||0,pitch:o.pitch||0};
    masonry.block(item.x,item.y,item.z,w,h,d,{wear:.56,moss:.44,damp:.32,...o,yaw});
    return item;
  }
  function onGround(u,v) {
    const p=world(u,v);
    return terrainY(p.x,p.z);
  }
  function ledge(item,drop,width=item.w*.88,face=0,sideOffset=0) {
    const yaw=item.yaw+face,nx=Math.sin(yaw),nz=Math.cos(yaw);
    const extent=Math.abs(Math.cos(face))*.5*item.d+Math.abs(Math.sin(face))*.5*item.w;
    plantSites.push({x:item.x+nx*extent+nz*sideOffset,y:item.y+item.h*.5,z:item.z+nz*extent-nx*sideOffset,
      normalX:nx,normalZ:nz,width,drop});
  }
  function relief(item,marginX,marginY,kind) {
    const x=item.x+Math.sin(item.yaw)*item.d*.5,z=item.z+Math.cos(item.yaw)*item.d*.5;
    reliefSites.push({x,y:item.y,z,width:item.w-marginX,height:item.h-marginY,yaw:item.yaw,kind});
  }
  // Coursed blocks have staggered end joints. The stones in a course carry the same bed level.
  function course(lo,hi,v,bottom,h,d,desired,o={}) {
    const length=hi-lo;
    const count=Math.max(1,Math.round(length/desired));
    const weights=Array.from({length:count},()=>between(.72,1.30));
    const total=weights.reduce((a,b)=>a+b);
    let start=lo;
    const stones=[];
    for(const weight of weights){
      const advance=length*weight/total;
      stones.push(stone(start+advance*.5,v+between(-.016,.016),bottom,
        advance-between(.018,.035),h-between(.004,.012),d+between(-.022,.022),
        {yaw:between(-.009,.009),...o}));
      start+=advance;
    }
    return stones;
  }
  function pavingRow(v,span,depth,top,count,shift,old=false) {
    const thickness=old?.135:.20;
    const widths=Array.isArray(count)?count:Array.from({length:count},()=>between(.55,1.58));
    const sum=widths.reduce((a,b)=>a+b);
    let edge=shift-span*.5;
    for(let i=0;i<widths.length;i++){
      const w=span*widths[i]/sum;
      if(!old||i!==0||random()>.28) {
        const inset=Math.abs(edge+w/2)/Math.max(1,span*.5);
        const item=stone(edge+w/2,v+between(-.012,.012),top-thickness+between(-.012,.012),
          w-(old?.035:.007),thickness,depth-(old?.025:.008),
          {style:'slab',wear:old?.80:.48,moss:(old?.21:.08)+.29*inset,damp:.55,
            yaw:between(-.012,.012)*(old?2:1),pitch:between(-.009,.009),roll:between(-.012,.012)});
        paving.push(item);
      }
      edge+=w;
    }
  }
  function sunkenFlag(u,v,w,d,lift,yaw,pitch,roll) {
    const height=.135;
    const item=stone(u,v,onGround(u,v)+lift-height,w,height,d,
      {style:'slab',wear:.86,moss:.32+Math.min(.2,Math.abs(u)*.09),damp:.65,yaw,pitch,roll});
    paving.push(item);
  }

  // A processional threshold survives above the earth. Its outer flags have sunk away.
  sunkenFlag(.69,9.18,1.55,1.40,.012,-.19,.047,-.036);
  sunkenFlag(-.50,8.80,.70,.96,-.010,.16,.047,.08);
  sunkenFlag(-.89,7.78,1.61,1.32,.024,-.073,.064,.041);
  sunkenFlag(.64,7.74,1.49,1.54,.043,.046,-.018,-.039);
  sunkenFlag(1.79,7.30,.78,1.06,.003,.135,-.082,.077);
  sunkenFlag(-1.39,6.59,1.04,.93,.018,-.075,.020,.075);
  sunkenFlag(.16,6.55,1.96,.97,.068,.018,.039,-.021);
  sunkenFlag(1.55,6.29,.88,1.13,.046,-.092,-.047,-.044);
  pavingRow(5.50,3.84,.98,.092,[.94,2.32,.58],.19);
  pavingRow(4.49,4.39,1.00,.224,[2.58,1.81],.09);
  pavingRow(3.48,4.66,1.05,.347,[1.06,2.35,1.25],.03);
  // The old subgrade carries the walkway through weathered joints between individual flags.
  const foundation=stone(0,-.15,.015,4.46,court-.104,6.20,{style:'slab',wear:.72,moss:.34});
  paving.push(foundation);
  for(const [v,span,depth,top,num] of [
    [2.36,4.76,1.09,court,3],[1.24,4.24,1.11,court+.011,4],[.12,4.09,1.11,court,3],
    [-1.01,4.19,1.14,court-.009,3],[-2.18,4.51,1.17,court-.018,4],
    [-3.34,4.62,1.11,.360,3],[-4.36,4.24,.94,.248,3],[-5.32,3.91,.96,.143,3],
    [-6.36,3.43,1.02,.079,3],[-7.50,2.92,1.02,.044,2],
  ])pavingRow(v,span,depth,top,num,0,v< -5);

  // Podia sit on a common datum and spread the load beyond the door reveals.
  let archTop=0;
  for(const side of [-1,1]){
    const u=side*2.91;
    course(u-1.25,u+1.25,-.02,-.13,.32,3.30,1.08,{style:'slab',wear:.57,moss:.65});
    course(u-1.18,u+1.18,-.02,.18,.31,3.13,1.31,{style:'slab',moss:.53});
    course(u-1.12,u+1.12,-.02,.485,.22,3.04,1.20,{style:'moulding',wear:.48});
    // Two masonry leaves bond through on alternating courses. The outer end of the eastern
    // pier lost its face, exposing shorter heading stones behind the good ashlar.
    let y=.697;
    const courses=[.47,.45,.51,.44,.47,.49,.42];
    for(let row=0;row<courses.length;row++){
      const h=courses[row],outer=3.98-(side===1&&row>4?.13*(row-4):0);
      const inner=1.79+between(-.018,.018);
      const lo=side===1?inner:-outer,hi=side===1?outer:-inner;
      if(row===1||row===4)course(lo,hi,-.04,y,h,2.81,1.04,{style:'wall'});
      else{
        course(lo,hi,.66,y,h,1.39,row%2?1.24:.86,{style:'wall',damp:.42});
        course(lo,hi,-.75,y,h,1.38,row%2?.91:1.22,{style:'wall',moss:.45});
      }
      y+=h-.004;
    }
    // Tall dressed door-jambs have deep reveals independently of the broken flanking walls.
    stone(side*1.90,1.32,.53,.47,3.22,.44,{style:'lintel',wear:.45,moss:.22});
    stone(side*1.94,-1.39,.55,.46,3.16,.45,{style:'lintel',wear:.60,moss:.36});
    stone(side*1.93,1.40,3.74,.61,.22,.52,{style:'moulding',wear:.48});
    stone(side*1.99,-1.39,3.70,.62,.26,.54,{style:'moulding',wear:.62});
    const impost=stone(side*2.89,1.19,y-.025,2.45,.24,.82,{style:'moulding',wear:.55});
    stone(side*2.85,-.45,y-.02,2.27,.24,2.41,{style:'moulding'});
    if(side===-1)ledge(impost,2.9,1.26,0,-.46);
    y+=.21;
    // Successive ledges cantilever from both side walls; each header has a long buried tail.
    for(let layer=0;layer<5;layer++){
      const edge=1.55-layer*.245,outer=3.97-layer*.084+(side===-1?.15:0);
      const w=outer-edge,mid=side*(edge+w*.5),h=[.255,.26,.255,.245,.26][layer];
      const end=stone(mid,1.02,y,w,h,.96,{style:layer%2?'wall':'moulding',wear:.54,moss:.42,
        brokenEnd:side===1&&layer===2?-1:0});
      stone(mid+side*.025,-.12,y,w-.06,h,1.23,{style:'wall',moss:.64});
      const back=stone(mid,-1.18,y,w-.045,h,.89,{style:'wall',wear:.73,moss:.52});
      if(layer===4&&side===1)ledge(back,3.12,1.60,Math.PI);
      if(layer===3&&side===-1)ledge(end,3.66,1.08,0,-.39);
      y+=h-.006;
    }
    archTop=y+.002;
    const skirt=stone(side*3.44,1.44,.53,.70,2.97,.36,{style:'wall',wear:.47,moss:.28});
    if(side===-1)relief(skirt,.18,.48,'jamb');
  }
  // The great capping stone bears on the inside ends of the uppermost corbels.
  const lintel=stone(-.05,1.04,archTop,4.74,.55,1.13,{style:'lintel',wear:.42,moss:.30});
  relief(lintel,.42,.13,'lintel');
  stone(.02,-.16,archTop,4.13,.48,1.22,{style:'lintel',wear:.55,moss:.53});
  const rearLintel=stone(-.10,-1.27,archTop,3.90,.46,1.05,{style:'lintel',wear:.66,moss:.51});
  ledge(rearLintel,4.18,1.38,Math.PI,-.70);
  course(-3.77,-2.40,1.05,archTop,.48,1.09,1.0,{style:'wall',moss:.55});
  course(2.33,3.48,1.03,archTop,.39,1.06,.85,{style:'wall',wear:.81,moss:.63});
  // The west half retains more of its pediment. Inward setbacks drain the surviving roof courses.
  let roofY=archTop+.54;
  const roof=[
    [-3.62,2.55,2.96,.22,1.35,'moulding'],[-3.29,2.11,2.61,.38,1.26,'wall'],
    [-2.95,1.46,2.36,.27,1.24,'moulding'],[-2.66,.89,2.08,.42,1.08,'wall'],
    [-2.34,.32,1.90,.26,1.10,'moulding'],
  ];
  for(let i=0;i<roof.length;i++){
    const [lo,hi,d,h,width,style]=roof[i];
    const stones=course(lo,hi,0,roofY,h,d,width,{style,moss:between(.46,.72),wear:.53+i*.027});
    if(i===1)ledge(stones[0],3.65,stones[0].w*.84);
    if(i===4)ledge(stones[stones.length-1],2.48);
    roofY+=h-.006;
  }
  // The eastern diagonal has collapsed into the court. What remains of the
  // crown is a fractured backing course and two slipped pieces of cornice.
  const remnant=stone(-1.59,-.22,roofY-.032,1.18,.43,1.34,
    {style:'rubble',wear:.94,moss:.71,damp:.64,pitch:-.055,roll:-.062,brokenEnd:-1});
  stone(-.65,-.37,roofY-.087,.83,.34,1.09,
    {style:'rubble',wear:.92,moss:.67,damp:.62,pitch:.083,roll:-.13,brokenEnd:1});
  const crest=stone(-1.50,-.25,roofY+.27,1.27,.265,.98,
    {style:'rubble',wear:.96,moss:.79,damp:.72,pitch:.075,roll:-.14,yaw:.08,brokenEnd:1});
  ledge(remnant,1.85,.84,0,.11);ledge(crest,1.36,.77);

  // A pair of turned stone colonnettes once framed the approach. Only the left one still
  // reaches its impost. Narrow rings and eight broad facets betray the mason's original work.
  function colonnette(u,v,height,whole) {
    const p=world(u,v),base=.52,r=.225;
    const profile=[[0,.98],[.045,1.21],[.10,1.17],[.14,.92],[.20,.82],[.245,1.03],[.286,.90],
      [.32,.71],[.42,.62],[.52,.65],[.56,.85],[.59,.70],[.61,.61],[.77,.56],[.82,.68],
      [.86,.67],[.89,.92],[.92,1.08],[.946,.92],[.967,1.21],[1,1.19]];
    const section=whole?profile:profile.filter(([t])=>t<.60);
    const segments=16,phase=between(.1,.64),positions=[],surface=[],indices=[];
    for(let j=0;j<section.length;j++){
      const [t,rad]=section[j];
      for(let k=0;k<=segments;k++){
        const a=(k%segments)*Math.PI*2/segments+phase;
        const facet=(k%2?.930:1)*(1+.018*Math.sin(5*a+t*8));
        const nominal=r*rad*facet;
        const fracture=!whole&&j===section.length-1?(.028*Math.sin(a*2+.4)+.018*Math.cos(a*5)):0;
        const y=base+t*height+fracture;
        positions.push(p.x+Math.cos(a)*nominal,y,p.z+Math.sin(a)*nominal);
        const moss=.26+.14*(1-t)+.08*Math.sin(a*2+phase);
        surface.push(.52,moss,.42-.12*t,t);
        if(j&&k){const d=j*(segments+1)+k;indices.push(d-segments-2,d-1,d-segments-1,d-segments-1,d-1,d);}
      }
    }
    const cap=positions.length/3,topT=section[section.length-1][0];
    positions.push(p.x,base+topT*height+(whole?0:.017),p.z);surface.push(.52,.51,.38,1);
    for(let k=0;k<segments;k++){const at=(section.length-1)*(segments+1)+k;indices.push(at,cap,at+1);}
    shafts.push({positions,surface,indices});
    stone(u,v,.19,.65,.36,.63,{style:'moulding',moss:.50});
    if(whole)stone(u,v,base+height-.006,.68,.18,.65,{style:'moulding',moss:.36});
  }
  colonnette(-2.40,1.68,3.53,true);colonnette(2.43,1.63,3.53,false);

  // Enclosure walls survive in stretches; continuous beds terminate where whole courses fell.
  function wallAlong(u,v,length,angle,depth,courseLengths,foundationY) {
    const axisU=Math.cos(angle),axisV=-Math.sin(angle),normalU=Math.sin(angle),normalV=Math.cos(angle);
    let y=foundationY;
    for(let row=0;row<courseLengths.length;row++){
      const [from,to,h]=courseLengths[row];
      const lengthHere=(to-from)*length;
      const count=Math.max(1,Math.round(lengthHere/(row%2?1.22:1.42)));
      const weights=Array.from({length:count},()=>between(.80,1.28)),total=weights.reduce((a,b)=>a+b);
      let cursor=from*length;
      for(let j=0;j<count;j++){
        const w=lengthHere*weights[j]/total,dist=cursor+w*.5,n=between(-.024,.024);
        const item=stone(u+axisU*dist+normalU*n,v+axisV*dist+normalV*n,y,
          w-between(.02,.052),h-between(.004,.015),depth+(row===0?.18:0)+between(-.048,.045),
          {yaw:angle+between(-.012,.012),wear:.54+row*.032,moss:.52,damp:.49,style:row===0?'slab':'wall'});
        const upper=courseLengths[row+1];
        if(row>1&&(!upper||dist<upper[0]*length||dist>upper[1]*length)&&j%2===0)ledge(item,Math.max(.40,y+h-foundationY-.14));
        cursor+=w;
      }
      y+=h-.012;
    }
  }
  // Much of the west wing still stands. Its torn edge is nearly vertical, above a breach
  // through the lowest courses; the isolated jamb marks the far corner of the enclosure.
  const westWing=[[0,1,.42],[0,.83,.46],[0,.65,.48],[0,.65,.41],[0,.46,.44],[0,.49,.44],[0,.45,.35]];
  const eastWing=[[0,1,.46],[0,.95,.41],[0,.40,.49],[0,.43,.41],[0,.38,.39],[0,.25,.36]];
  wallAlong(-3.80,-.26,5.17,Math.PI,1.10,westWing,-.13);
  wallAlong(3.78,-.23,4.94,0,1.11,eastWing,-.16);
  // A settling foundation pushes this section out of line. Two masonry beds still lean
  // together; the cap has slid farther, exposing the back of the original wall.
  stone(6.47,.06,.59,1.56,.46,1.09,{yaw:.12,pitch:.19,roll:-.12,wear:.82,moss:.60,style:'wall'});
  stone(6.37,.22,.992,1.38,.425,1.06,{yaw:.19,pitch:.24,roll:-.15,wear:.82,moss:.53,style:'wall'});
  const slipped=stone(6.14,.46,1.32,1.28,.29,1.03,{yaw:.27,pitch:.29,roll:-.23,wear:.71,moss:.66,style:'moulding'});
  ledge(slipped,.83,.71);
  wallAlong(-8.68,.20,1.20,-Math.PI*.5,.87,[[0,1,.40],[.01,.91,.44]],-.12);
  stone(-8.59,.73,.65,.77,1.05,.63,{yaw:-.09,pitch:.15,roll:.22,moss:.65,wear:.78,style:'lintel'});
  // A roofless chamber occupies the western side. The axial trail opens toward water, while
  // the lateral room retains its returns, a stone sill, and the outline of a narrow window.
  wallAlong(-8.93,-.49,9.62,Math.PI*.5,1.03,[
    [0,1,.42],[0,1,.47],[.06,.97,.46],[.11,.92,.40],[.42,.86,.51],[.50,.81,.40],[.60,.76,.36]],-.12);
  wallAlong(-8.89,-9.78,4.96,0,1.01,[
    [0,1,.44],[0,.97,.44],[.03,.87,.49],[.06,.73,.42],[.14,.57,.48]],-.13);
  wallAlong(-4.42,-9.73,2.72,-Math.PI*.50,.84,[[0,1,.45],[0,.93,.42],[0,.49,.40]],-.13);
  wallAlong(7.31,-.36,5.42,Math.PI*.50,.94,[[0,1,.43],[0,.88,.45],[0,.57,.40]],-.18);
  const windowBase=stone(-7.37,-7.65,-.10,2.26,.44,.95,{style:'slab',wear:.75,moss:.66});
  stone(-8.08,-7.65,.33,.66,1.09,.64,{style:'wall',wear:.69,moss:.65});
  stone(-6.73,-7.65,.33,.57,.78,.63,{style:'wall',wear:.83,moss:.63});
  ledge(windowBase,.54,.57,0,.56);
  for(const [u,v,w] of [[-7.44,-4.05,1.6],[-6.4,-4.87,1.28],[-8.07,-5.20,1.04],[-7.20,-6.05,1.17]])
    stone(u,v,onGround(u,v)-.16,w,.27,between(.78,1.28),{style:'slab',wear:.85,moss:.73,yaw:between(-.07,.07)});

  // Fallen facing stones are concentrated at the foot of the wall that shed them.
  function fall(u,v,w,h,d,turn,style='rubble',tilt=.08) {
    return stone(u,v,onGround(u,v)-Math.min(.20,h*.30),w,h,d,
      {yaw:turn,roll:between(-tilt,tilt),pitch:between(-tilt,tilt),wear:between(.69,.95),moss:between(.47,.76),damp:.62,style});
  }
  for(const [u,v,span,n] of [[6.44,1.35,1.95,5],[-7.76,1.38,2.1,8],[-5.37,-8.68,1.45,7],[6.37,-4.20,1.56,6]]){
    for(let k=0;k<n;k++){
      const x=u+(random()+random()-1)*span,z=v+(random()+random()-1.0)*span;
      const size=between(.39,1.37);
      fall(x,z,size,between(.25,.63),size*between(.54,.91),between(-1.17,1.17));
    }
  }
  function lodged(u,v,w,h,d,yaw,pitch,roll,buried,style) {
    const extent=(Math.abs(Math.sin(roll)*Math.cos(pitch))*w+
      Math.abs(Math.cos(roll)*Math.cos(pitch))*h+Math.abs(Math.sin(pitch))*d)*.5;
    return stone(u,v,onGround(u,v)+extent-h*.5-buried,w,h,d,
      {yaw,pitch,roll,style,wear:.78,moss:.56,damp:.64});
  }
  lodged(6.70,1.45,1.74,.45,1.03,-.30,.28,-.31,.09,'wall');
  lodged(7.97,1.35,1.44,.52,1.10,.69,-.13,.14,.12,'wall');
  lodged(7.25,2.34,1.62,.38,.91,-.74,.18,.37,.095,'moulding');
  lodged(5.48,1.75,1.37,.46,1.08,.52,-.33,-.16,.13,'wall');
  lodged(-7.28,1.12,1.81,.39,.96,-.47,.18,-.24,.11,'wall');
  fall(4.70,2.40,1.52,.41,.45,.93,'moulding',.14);
  fall(5.43,2.06,.91,.44,.54,1.10,'moulding',.16);
  fall(-5.48,2.75,1.69,.40,.63,-.72,'lintel',.11);
  fall(-4.68,-5.95,1.12,.33,.66,.39,'moulding');
  masonry.finish();

  // Keep both carved shafts in one draw, using the same stone surface as the gate.
  const merged={positions:[],surface:[],indices:[]};
  for(const b of shafts){
    const offset=merged.positions.length/3;
    merged.positions.push(...b.positions);merged.surface.push(...b.surface);
    merged.indices.push(...b.indices.map(i=>i+offset));
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(merged.positions,3));
  g.setAttribute('stoneData',new THREE.Float32BufferAttribute(merged.surface,4));
  g.setIndex(merged.indices);g.computeVertexNormals();g.computeBoundingSphere();
  const turned=new THREE.Mesh(g,masonry.material);
  turned.name='Turned sandstone door colonnettes';turned.castShadow=turned.receiveShadow=true;scene.add(turned);

  // Rain wash builds up against the old flags. The two toes of soil trail unevenly into
  // the crevices, leaving one corner of a flag exposed while its other edge is buried.
  function washHeight(u,v,ground) {
    if(v<2.85||v>11.48)return ground;
    const center=.14+.080*(v-4),signed=u-center,side=Math.sign(signed);
    const n=noise2(u*1.31+18,v*.87),distance=Math.abs(signed);
    const age=smoothstep(3.1,9.5,v);
    const drift=noise2(u*4.9+13,v*4.2+side*6)-.5;
    const inner=1.83-1.25*age+.29*Math.sin(v*1.31+side*1.69)+.38*(n-.5)+.28*drift;
    const outer=3.20+.26*Math.sin(v*.87+side)+.22*(n-.5);
    const q=(distance-inner)/(outer-inner);
    const ridge=smoothstep(-.09,.24,q)*(1-smoothstep(.48,1,q));
    const taper=smoothstep(2.85,3.59,v)*(1-smoothstep(10.32,11.48,v));
    const nearStep=Math.max(0,.377-.103*(v-3.40)-ground);
    return ground-.026+ridge*taper*(nearStep+.038+.074*n+.025*drift);
  }
  const loam=scene.getObjectByName('Forest loam')?.material;
  if(loam){
    const pos=[],uv=[],cols=[],debris=[],damp=[],idx=[];
    const rows=86,columns=75;
    for(let row=0;row<=rows;row++){
      const v=2.85+(11.48-2.85)*row/rows;
      for(let col=0;col<=columns;col++){
        const u=-3.75+8.12*col/columns,p=world(u,v),n=noise2(p.x*.73+1.5,p.z*1.09);
        const y=washHeight(u,v,terrainY(p.x,p.z));
        const shade=1.12+.21*n-.08*smoothstep(1.5,3.2,Math.abs(u));
        pos.push(p.x,y,p.z);cols.push(shade*1.02,shade,shade*.98);
        uv.push(p.x*.69+noise2(p.x*.24,p.z*.21)*.28,-p.z*.69+noise2(p.x*.22+4,p.z*.23)*.28);
        const margin=smoothstep(.61,2.4,Math.abs(u));
        const muddy=noise2(p.x*.79+10,p.z*.58);
        damp.push(.28+.34*n+.11*margin+.21*smoothstep(.49,.74,muddy));
        debris.push(.15+.38*n+.23*smoothstep(.88,3.1,Math.abs(u)));
        if(row&&col){
          const d=row*(columns+1)+col,a=d-columns-2;
          idx.push(a,d-1,a+1,a+1,d-1,d);
        }
      }
    }
    const geom=new THREE.BufferGeometry();
    for(const [name,data,count] of [['position',pos,3],['uv',uv,2],['color',cols,3],['saturation',damp,1],['debris',debris,1]])
      geom.setAttribute(name,new THREE.Float32BufferAttribute(data,count));
    geom.setIndex(idx);geom.computeVertexNormals();
    const wash=new THREE.Mesh(geom,loam);wash.name='Rain-washed soil between sunken flags';wash.receiveShadow=true;scene.add(wash);
    const litter=scene.getObjectByName('Curled leaf litter')?.material;
    if(litter){
      const data=[],tints=[],uvs=[],tri=[];
      for(let i=0;i<540;i++){
        const v=between(3.1,10.9),side=random()<.5?-1:1,u=side*between(.40,3.05);
        const c=world(u,v),ground=terrainY(c.x,c.z),y=washHeight(u,v,ground);
        if(y<ground+.009)continue;
        const a=between(0,Math.PI*2),len=between(.035,.16),width=len*between(.15,.28),first=data.length/3;
        const tile=Math.floor(random()*8),sx=Math.cos(a),sz=Math.sin(a),tint=between(.53,.86);
        for(let j=0;j<4;j++)for(let k=-1;k<=1;k++){
          const t=j/3,w=width*(.026+Math.sin(Math.PI*t)),lx=(t-.5)*len*sx-k*w*sz,lz=(t-.5)*len*sz+k*w*sx;
          const xx=c.x+lx,zz=c.z+lz,localU=u+cos*lx-sin*lz,localV=v+sin*lx+cos*lz;
          const yy=washHeight(localU,localV,terrainY(xx,zz))+.003+(k===0?.002:.005)*Math.sin(t*Math.PI);
          data.push(xx,yy,zz);tints.push(tint,tint*.97,tint*.89);
          uvs.push((tile%4+.015+(k+1)*.485)/4,1-(Math.floor(tile/4)+.015+t*.97)/2);
          if(j&&k>-1){const m=first+(j-1)*3+k;tri.push(m,m+1,m+3,m+1,m+4,m+3);}
        }
      }
      const scraps=new THREE.BufferGeometry();
      for(const [key,array,n] of [['position',data,3],['color',tints,3],['uv',uvs,2]])
        scraps.setAttribute(key,new THREE.Float32BufferAttribute(array,n));
      scraps.setIndex(tri);scraps.computeVertexNormals();const leaves=new THREE.Mesh(scraps,litter);
      leaves.receiveShadow=true;leaves.name='Litter caught against the flagstones';scene.add(leaves);
    }
  }
  function supportAt(x,z,materialOnly) {
    const s=-z;
    let height=terrainY(x,z);
    if(s<70||s>90)return materialOnly?false:height;
    let onStone=false;
    if(loam){
      const dx=x-gateX,dz=z+gateS;
      height=Math.max(height,washHeight(cos*dx-sin*dz,sin*dx+cos*dz,height));
    }
    for(const slab of paving){
      const dx=x-slab.x,dz=z-slab.z,cx=Math.cos(slab.yaw),sx=Math.sin(slab.yaw);
      const a=cx*dx-sx*dz,b=sx*dx+cx*dz;
      if(Math.abs(a)>slab.w*.5+.021||Math.abs(b)>slab.d*.5+.032)continue;
      const top=slab.y+slab.h*.5+a*Math.tan(slab.roll)-b*Math.tan(slab.pitch);
      if(top>=height-.002){onStone=true;height=Math.max(height,top);}
    }
    return materialOnly?onStone:height;
  }
  function halfWidthAt(s) {
    const narrow=smoothstep(75.8,79.1,s)*(1-smoothstep(83.4,86.8,s));
    return trailWidth(s)*(1-narrow)+1.54*narrow;
  }
  return {floorAt:(x,z)=>supportAt(x,z,false),isStoneAt:(x,z)=>supportAt(x,z,true),
    halfWidthAt,plantSites,reliefSites,material:masonry.material};
}
