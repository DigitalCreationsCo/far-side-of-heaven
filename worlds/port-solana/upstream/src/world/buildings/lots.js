import {Frame,PAVING,TURF,ROOF,METAL,ink,chalk,DARK} from './geometry.js';
import {at,tints} from './details.js';
import {hotel,block} from './urban.js';

import {preserve,floating} from './preservation.js';
import {spire} from './spires.js';
import {core,forum} from './core.js';
import {terrace,grove,gallery,compute} from './habitats.js';
import {garage,parking,station} from './service.js';
import {skyDock,hangar,launch} from './orbital.js';
import {club} from './waterfront.js';
const types={marina:club,beach_club:club,landmark:skyDock,warehouse:hangar,container_yard:launch,garage,parking,gas_station:station,house:grove,mansion:grove,highrise:spire,midrise:block,apartment:block,shop:block,deco_hotel:hotel};
export function parcel(game,lot){
  const zone=lot.zoning;
  if(!(zone in types))return;
  const random=game.rng('buildings:'+lot.seed);
  const seed=(random()*4294967296)>>>0;
  // Independent decisions keep every LOD in sync, even if an option is skipped.
  function r(key){
    let a=seed+Math.imul(key,0x9e3779b1);
    a=Math.imul(a^(a>>>16),0x7feb352d);a=Math.imul(a^(a>>>15),0x846ca68b);
    return ((a^(a>>>16))>>>0)/4294967296;
  }
  const [nx,nz]=lot.front.dir,[X,Z]=lot.front.point,rotY=Math.atan2(nx,nz);
  const xs=lot.polygon.map(([x,z])=>(x-X)*nz-(z-Z)*nx),zs=lot.polygon.map(([x,z])=>(X-x)*nx+(Z-z)*nz);
  const width=Math.max(...xs)-Math.min(...xs),depth=Math.max(...zs);
  const [lo,hi]=lot.heightHint,h=lo+(hi-lo)*r(1);
  const house=zone==='house'||zone==='mansion',deco=zone==='deco_hotel',tower=zone==='highrise';
  let front=zone==='warehouse'?9:zone==='house'?Math.min(depth*.5,6.95+r(4)*4.81):house?7.25+r(4)*1.83:deco?5.94+r(4)*.92:tower?6:2.4+r(4)*2.07;
  let w=width-(zone==='house'?3.37+r(2)*2.74:house?3.3+r(2)*1.32:deco?1.8+r(2):tower?6+r(2)*4:1.32+r(2)*2.45);
  const back=zone==='apartment'?3.53:2;
  let d=house?Math.min(depth*.48,zone==='house'?12.3+4.9*r(3):30):Math.min(depth-front-back,depth*(.68+.12*r(3)));
  const {use,setbacks:s}=lot;
  let lateral=0;
  if(s&&(use==='shopfront'||use==='garden_apartment'||zone==='house')){
    w=width-s.left-s.right;lateral=(s.left-s.right)*.5;
    front=s.front;
    if(zone==='house'){
      // The landing fan and its arrival zone occupy the first 7.5 metres.
      front=Math.max(front,8.33);
      if(depth>24)front+=r(74)*Math.min(2.75,depth-23);
      d=Math.min(depth-front-s.rear,13.23+r(3)*4.41);
    }else if(use==='shopfront'){
      d=depth-front-s.rear;
      if(d>35)d-=Math.min(10,d-35);
    }else d=Math.min(depth-front-Math.max(4.17,s.rear),depth*.688);
  }
  let pavedDepth=depth;
  if(zone==='parking'){
    // Reserve a swale where the road landscape extends into the rear edge.
    // Keep the aisle and the wheel stops together when pulling back a row.
    for(const t of game.city.treeSlots??[]){
      if(t.kind==='hedge')continue;
      const along=(t.x-X)*nz-(t.z-Z)*nx;
      if(Math.abs(along)>width/2+.45)continue;
      const inset=(X-t.x)*nx+(Z-t.z)*nz;
      if(inset>19&&inset<depth+1)pavedDepth=Math.min(pavedDepth,inset-1.65);
    }
  }
  const offset=front+d/2;
  const px=X-offset*nx+lateral*nz,pz=Z-offset*nz-lateral*nx;
  // Lane-change curves can cross above a corner of a compute plot at the
  // Core Precinct boundary. Preserve a full pod height below their belly.
  let limit=Infinity;
  if(lot.precinct==='core'&&!lot.label)for(const edge of game.city.airways?.edges??[]){
    if(edge.kind!=='ramp')continue;
    const path=edge.points;
    for(let j=1;j<path.length;j++){
      const [x,y,z]=path[j-1],[u,v,t]=path[j],rad=(w+d)*.56+7;
      if(px<Math.min(x,u)-rad||px>Math.max(x,u)+rad||pz<Math.min(z,t)-rad||pz>Math.max(z,t)+rad)continue;
      const steps=Math.ceil(Math.hypot(u-x,t-z)/3);
      for(let i=0;i<=steps;i++){
        const dx=x+(u-x)*i/steps-px,dz=z+(t-z)*i/steps-pz;
        if(Math.abs(dx*nz-dz*nx)<w*.5+3.7&&Math.abs(dx*nx+dz*nz)<d*.5+3.7)
          limit=Math.min(limit,y+(v-y)*i/steps-lot.groundY-5);
      }
    }
  }
  return {lot,zone,limit,spire:lot.precinct==='spires'&&tower,rotY,lateral,x:px,z:pz,w,d,h,front,width,depth,pavedDepth,baseY:lot.groundY,
    r,house,brand:Math.floor(r(11)*16),colour:at(tints,r(5))};
}
export function draw(p,b){
  if(p.zone==='platform')return floating(p,b);
  b.compact=b.api.compact&&(b.lod<2||p.lot.precinct!=='heritage');
  const {x,z,rotY,baseY,width,depth,d,front,house}=p;
  b.address=p.lot.seed%32;
  b.roomUse=p.zone==='deco_hotel'?5:p.zone==='landmark'?4:p.zone==='house'||p.zone==='mansion'?0:1;
  b.officeUse=p.zone==='landmark'?4:3;
  const f=new Frame(b,x,baseY,z,rotY);
  const base=f.at(-p.lateral,0,front+d/2-depth/2);
  const lawn=at([0x82935a,0x879159,0x929559,0x738553,0x879762],p.r(95));
  base.box(0,-.22,0,width,.222,depth,house?lawn:0xb9b5ac,house?TURF:PAVING,31);
  base.surface(0,0,0,width,depth,'lot');
  if(p.lot.label==='stadium'){
    b.compact=true;core(p,f);return;
  }
  if(p.spire){b.compact=true;spire(p,f);return;}
  const area=p.lot.precinct;
  if(p.root)return; // its geometry is batched with the permanent Core
  if(p.courtPark){b.compact=true;return forum(p,f);}
  if(area==='orbital_port'){
    b.compact=true;
    if(p.lot.label==='cruise')return skyDock(p,f);
    return p.zone==='container_yard'?launch(p,f):hangar(p,f);
  }
  if(area!=='heritage'){
    b.compact=true;
    if(area==='core'||area==='spires')return compute(p,f);
    if(area==='groves'||area==='lumen')return p.house?grove(p,f):terrace(p,f);
    if(area==='holo_arts'&&p.w>20)return gallery(p,f);
    return terrace(p,f);
  }
  b.compact=b.lod<2;
  types[p.zone](p,f);
  if(p.zone==='deco_hotel')preserve(p,f);
  if(p.lot.use==='shopfront')alley(p,f);
}

function alley(p,f){
  const {depth,width,d,front,r}=p,space=depth-front-d;
  const a=f.at(0,0,-d/2,Math.PI);
  const span=width-.08;
  if(f.mid){
    const x=span*.35;
    a.box(x,.01,.067,1.17,2.28,.135,0x5a625e,METAL);
    a.box(x,2.32,.36,1.47,.093,.82,chalk,METAL);
    a.box(x-.37,.91,.162,.14,.045,.071,ink,METAL);
    a.wall(-span*.29,1.72,.03,1.34,.62,0x5f6563,DARK);
  }
  if(space<3.6)return;
  a.deck(p.lateral,.014,space/2,width,space-.01,0x65645f,ROOF);
  const lane=p.lot.rearAlley||4.3;
  if(space<lane+5.9)return;
  const n=Math.floor((width-2)/2.91),z=space-lane-2.78;
  for(let j=0;j<n;j++){
    const x=-width/2+1.56+2.91*j;
    a.park(x,.014,z);
    if(!f.mid)continue;
    a.deck(x-1.455,.03,z,.092,5.28,0xddd0a4,ROOF);
    a.box(x,.014,z-2.47,1.71,.128,.185,0xb2ab95);
    if(f.near&&r(j+169)>.47)a.deck(x+.065,.026,z-1.14,.57,.92,0x48433c,ROOF);
  }
  if(f.mid)a.deck(-width/2+.105+n*2.91,.03,z,.092,5.28,0xddd0a4,ROOF);
  if(f.plan)p.rearParking=n;
}
