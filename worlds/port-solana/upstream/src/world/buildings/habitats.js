import {POOL,CERAMIC,SMART,COMPUTE,STONE,STRIP,ION,BRONZE,RAIL,HOLO,GLASS,ART_SHELL,BEACON,CROWN,ink} from './geometry.js';
import {part,garden,pearl,onyx,bone,brass,sun,ice,bench,tau} from './forms.js';
import {at,umbrella,shopfront,menuBoard} from './details.js';
import {stores} from './graphics.js';

const mineral=[0xd3a16f,0xe2ceaf,0xa28f78,0xdfdacf,0x7c998c,0xb67e62,0xb9b0a5,0xedca92];
const cloth=[0x627d91,0x9c5351,0xb5593d,0x57837f,0xc88247,0xd8d6c3,0x715960];
function washing(a,p,k){
  const width=Math.min(3.96,p.w*.37);
  for(const s of [-1,1])a.box(s*width*.5,0,0,.029,2.13,.03,ink,BRONZE);
  a.box(0,2.07,0,width,.016,.016,ink,BRONZE);
  for(let i=0;i<5;i++){
    const x=(i-2)*width*.189,w=width*(i===3?.19:.139),l=.51+p.r(k*11+i)*.82;
    const color=at(cloth,p.r(k*21+18*i));
    const f=a.at(x,0,0,(p.r(i+k)-.5)*.22);
    f.box(0,2.07-l,.03,w,l,.045,color,STONE);
    if(i%2)f.box(0,1.86,.037,w*1.27,.21,.04,color,STONE);
    else f.box(0,2.12-l,.058,w,.042,.018,bone,CERAMIC);
    for(const s of [-1,1])f.box(w*s*.33,2.025,.028,.027,.097,.048,brass,BRONZE);
  }
}
// These tones face the street. The diagonal gardens above still follow
// city.greenways at their own elevation, even over a ground-level market.
const streetFascia={market:0xb9653c,promenade:0x527b80,greenway:0x547554,plaza:0xc89f6c};
function market(p,f,w,arts){
  const a=f.at(0,0,p.d*.5),name=arts?'GALLERY 06':stores[(p.brand*7+2)%stores.length][0];
  const {street}=p.habitat;
  const color=street&&p.brand%3?streetFascia[street]:at(cloth,p.r(41)),span=w*.84;
  if(!a.mid)return;
  shopfront(a.at(0,0,.054),span,3.37,ink);
  part(a,'pod',0,3.36,.35,span+.27,.99,1.04,onyx,SMART);
  a.sign(name,0,3.4,.893,Math.min(6.4,span*.89),.88,arts?ice:0xffcd8a);
  a.box(0,3.19,.78,span+.36,.19,2.18,color,CERAMIC);
  a.box(0,3.147,1.72,span,.051,.1,arts?ice:sun,STRIP);
  a.lamp(0,3,1.5,0xffc091,18,6);
  if(!a.near)return;
  for(const s of [-1,1]){
    const b=a.at(s*w*.444,0,.02);
    b.box(0,0,0,.38,4.56,.44,brass,BRONZE);
    b.box(0,.47,.251,.121,2.25,.091,ice,STRIP);
    // The City owns the entire new footpath right up to the survey line.
    // Only place loose furniture where it can stay in a private recess.
    if((!street||p.front>=1.48)&&p.r(710+s)>.52)
      bench(a,s*w*.303,0,street?Math.min(1.64,p.front-.4):1.64,1.8);
  }
  if(!street){
    if(p.r(57)>.69)menuBoard(a,-1.35,0,1.18);
  }else if(street==='market'||street==='promenade'){
    // Flush display beside the glazing in place of a pavement easel.
    if(street==='market'||p.r(57)>.61)a.sign('menu',-w*.368,.93,.245,.76,1.04,bone,false);
  }
}
function homePad(f,p,w,d){
  const a=f.at(0,p.actual+.07,0);
  const r=Math.min(4.72,w*.38,d*.42);
  if(r<2.96)return;
  part(a,'dish',0,-.26,0,2*r,.23,2*r,onyx,SMART);
  part(a,'dish',0,-.034,0,r*1.89,.048,r*1.89,ice,STRIP);
  part(a,'dish',0,.01,0,r*1.81,.058,r*1.81,0x786f60,BRONZE);
  a.box(0,.072,0,.224,.023,r*.91,pearl,CERAMIC);
  for(const s of [-1,1])a.box(0,.075,s*r*.51,r*.74,.02,.095,sun,STRIP);
  a.surface(0,.09,0,r*1.65,r*1.65);
  if(a.plan)a.b.api.privatePads.push({lotId:p.lot.id,parcelId:p.lot.parcelId,position:a.point(0,.09,0),radius:r,heading:a.angle});
}
// A block shares a court and a high-water line, but individual homes have
// their own structural bays, setbacks and roof use. Resolve the street grid
// once so all three geometry LODs and the collision bake use the same plan.
export function terraceLinks(plans,city={}){
  const occupied=[],greenways=new Set((city.greenways??[]).flatMap(g=>g.edgeIds));
  for(const p of plans){
    if(!p.r||p.spire||p.lot.label||['heritage','core','spires','orbital_port'].includes(p.lot.precinct))continue;
    const {lot,r,w,d}=p,block=city.superblocks?.[lot.superblockId];
    const court=city.courtyards?.[block?.courtyardIds[0]];
    const c=Math.cos(p.rotY),s=Math.sin(p.rotY);
    const door=city.skyBridges?.[lot.skyBridgeIds?.[0]];
    if(door){
      const [x,y,z]=door.parcelIds[0]===lot.parcelId?door.a:door.b;
      p.arrival={j:Math.round((y-p.baseY-4.93)/3.81),x:(x-p.x)*c-(z-p.z)*s,
        inset:d*.5-(x-p.x)*s-(z-p.z)*c,width:door.width,id:door.id};
    }
    const hand=court?Math.sign((court.x-p.x)*c-(court.z-p.z)*s)||1:r(90)>.5?1:-1;
    const form=Math.floor(r(30)*7),adjacent=court&&Math.hypot(court.x-p.x,court.z-p.z)<.5*w+court.width*.5+6;
    const lower=p.zone==='house'||adjacent||form===5;
    let levels=lower?1+Math.floor(r(376)*3):form===4||form===1?5+Math.floor(r(53)*3):2+Math.floor(r(59)*5);
    if(!lower&&block)levels=Math.min(7,levels+(block.id%3)-1);
    levels=Math.max((p.arrival?.j??0)+1,levels);
    const promenade=greenways.has(lot.front.edge);
    if(promenade&&!lower)levels=Math.max(levels,4);
    const height=p.arrival||promenade?3.81:3.59+Math.min(1.12,(30.56-3.59*levels)/levels)*r(730);
    const twist=(.027+.19*r(67))*hand,run=Math.min(d*.49,levels*(1.14+2.39*r(55)));
    const grown=lot.precinct==='terraces',farm=grown&&r(684)<.403;
    const surface=grown&&city.roads?.edges?.[lot.front.edge]?.surfaceType;
    const street=Object.hasOwn(streetFascia,surface)?surface:undefined;
    p.habitat={hand,form,levels,height,twist,run,court,adjacent,promenade,grown,farm,street};
    // Select roof ports with a spatial exclusion radius. A larger site
    // can share a pair of berths. No adjacent lots repeat a landing mark.
    if((lot.precinct==='terraces'||lot.precinct==='holo_arts'||lot.precinct==='lumen')&&
       w>10&&d>13&&(r(39)>.84||w>19&&r(39)>.36)&&!occupied.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<Math.max(41,(q.width+p.width)*.73))){
      p.berth=true;occupied.push(p);
    }
  }
  contourRows(plans);
}

// Give contiguous frontages a shared contour. Gaps (public courtyards,
// ground pads and cross streets) split a row. Preserve each child's roof
// plan above its last continuous course and both ends of every city link.
function contourRows(plans){
  const streets=new Map();
  for(const p of plans){
    if(!p.habitat?.grown||p.lot.padId!=null||p.front>5||p.d<12)continue;
    const {edge,side,point:[x,z],dir:[nx,nz]}=p.lot.front;
    const key=edge+'/'+side;
    if(!streets.has(key))streets.set(key,[]);
    streets.get(key).push({p,u:x*nz-z*nx,v:x*nx+z*nz});
  }
  for(const row of streets.values()){
    row.sort((a,b)=>a.u-b.u);
    for(let start=0,end;start<row.length;start=end){
      end=start+1;
      while(end<row.length){
        const a=row[end-1],b=row[end];
        if(Math.abs(a.v-b.v)>.4||Math.abs(b.u-a.u-(a.p.width+b.p.width)*.5)>1.15)break;
        ++end;
      }
      const count=end-start;
      if(count===1)continue;
      const {r}=row[start].p,peak=4+Math.floor(3.98*r(203)),drift=.18+.64*r(217);
      const ridge={stone:at(mineral,r(792)),pitch:1.83+1.11*r(202),id:row[start].p.lot.parcelId};
      for(let i=start;i<end;i++){
        const {p}=row[i],h=p.habitat;
        const distance=Math.abs((i-start+.5)/count-drift);
        h.ridge=ridge;
        h.levels=Math.max((p.arrival?.j??1)+1,h.promenade?4:2,peak-Math.round(distance*(4+r(898))));
        h.height=3.81;
        h.courses=Math.min(h.levels,2+Math.floor(2.92*r(685)));
      }
      joinHills(row,start,end);
    }
  }
}

// Keep the street leases below the second balcony. Above it, continuous
// plots can carry a single stepped profile. Private landing roofs and
// bridge headrooms are fixed points and split the eligible run.
function joinHills(row,start,end){
  for(let lo=start,hi;lo<end;lo=hi){
    const free=({p})=>!p.berth&&p.depth>17.3&&(p.arrival?.j??0)<2;
    if(!free(row[lo])){hi=lo+1;continue;}
    hi=lo+1;
    while(hi<end&&free(row[hi])&&Math.abs(row[hi].p.rotY-row[lo].p.rotY)<.004)hi++;
    if(hi-lo<2)continue;
    const run=row.slice(lo,hi);
    const left=row[lo].u-row[lo].p.width*.5,right=row[hi-1].u+row[hi-1].p.width*.5;
    const width=right-left-.32,depth=Math.min(...run.map(({p})=>p.depth*.84))-.38;
    if(width<18)continue;
    const mid=(right+left)*.5;
    const owner=run.reduce((a,b)=>Math.abs(a.u-mid)<Math.abs(b.u-mid)?a:b);
    const p=owner.p,r=p.r;
    const height=width>39?6+Math.floor(r(936)*2):4+Math.floor(r(936)*3);
    const summit=r(937)*.78+.11,lip=Math.min(5.3,Math.max(...run.map(({p})=>p.front))+1.74);
    for(const item of run){
      const h=item.p.habitat;
      h.hill={owner:item===owner,width,depth,lip,summit,height,x:mid-item.u-item.p.lateral};
      h.levels=height;
      h.courses=2;
    }
  }
}

function formAt(p,j){
  const {w,d,arrival:q,habitat:{hand:h,form,levels:n,twist,run}}=p;
  const t=(j+1)/n;
  let cut=0,x=0,step=run*t,back=0,angle=0;
  switch(form){
    case 0: // linear cascade
      cut=.09*t;angle=twist*.24*t;break;
    case 1: // a high loggia with two deep setbacks
      step=run*(j<2?.14:t<.75?.48:.86);
      cut=t<.75?.06:.31;x=-h*cut*.39;angle=twist*.23*t;break;
    case 2: // a side garden descends into the court
      step=run*.31*t;cut=.49*t;x=-h*cut*.39;angle=-twist*.21*t;back=.13*t;break;
    case 3: // alternating offset maisonettes
      step=run*.67*t;cut=.23;x=h*(Math.floor(j/2)%2?-.087:.087);back=.053;
      angle=twist*(j%2?.32:-.32);break;
    case 4: // twisting, elliptical belvedere
      step=run*.52*t;cut=.21+.11*t;back=.1*t;angle=twist*t;break;
    case 5: // low courtyard house, shallow street setback and deep rear garden
      step=run*.42*t;cut=.11+.08*t;x=-h*.042;back=.27*t;angle=-twist*.47*t;break;
    case 6: // reverse stepped upper volume over a glass winter garden
      step=run*(1-.71*t);cut=.34-.24*t;x=-h*cut*.31;angle=twist*.4*t;break;
  }
  const {ridge,courses}=p.habitat;
  if(ridge){
    const face=Math.min(d*.57,1.57+ridge.pitch*j);
    if(j<courses){
      step=face;cut=.025*t;x=0;back=0;angle=0;
    }else step=Math.max(face,step);
  }
  if(q&&j<=q.j){
    step=Math.min(d*.57,(q.inset+.95)*(j+1)/(q.j+1));
    cut=0;angle=0;x=0;back=0;
  }
  let depth=d*(1-back)-step,width=w*(.969-cut);
  const limit=w*(.985-2*Math.abs(x))-depth*Math.abs(Math.sin(angle));
  width=Math.min(width,Math.max(.54*w,limit));
  if(Math.abs(angle)>.001)angle=Math.sign(angle)*Math.min(Math.abs(angle),Math.asin(Math.min(1,Math.max(0,(w*(.99-2*Math.abs(x))-width)/depth))));
  return {z:(back*d-step)*.5,x:x*w,depth,width,angle,step};
}

function leafBed(a,p,x,y,z,w,d){
  garden(a,p,x,y,z,w,d);
  // Nature plants the live bed and pendant vines from the same anchor.
  // Beyond their range only the distant mass is needed.
  if(a.mid)return;
  const count=Math.max(2,Math.min(5,Math.ceil(w/2.67)));
  for(let j=0;j<count;j++){
    const t=p.r(401+j);
    part(a,'canopy',x+w*((j+.5)/count-.5),y-.27,z,(1.14+.22*t)*w/count,.86+t*1.25,d+.52,
      [0x466c40,0x578445,0x789641,0x325842][(j+count)%4],STONE);
  }
}
// Reach the back of each child parcel with a contour garden. The first
// promenade is at the same +6.88 m datum across shops, duplexes and courts.
// Higher farm galleries occupy only the deep side of the contour.
function hillside(p,f,stone,panels){
  const {w,d,width,depth,front,lateral,r,habitat:h}=p;
  const back=depth-front-d,span=width-.073;
  const x=-lateral;
  if(back>2.26){
    const length=Math.min(14,back-.27),z=-d*.5-length*.5;
    const b=f.at(x,0,z,Math.PI);
    b.box(0,0,0,span,3.95,length+.2,0x5a6853,STONE);
    b.box(0,3.95,0,span,.98,length+.3,stone,STONE);
    b.surface(0,4.93,0,span,length,'terrace');
    // The front of the soil bed projects over the retaining wall.
    leafBed(b,p,0,5.56,length*.276,span*.91,Math.min(4.5,length*.445));
    if(length>5.2){
      b.box(0,4.93,-length*.239,span,.018,2.44,0xa29778,STONE);
      b.box(0,4.96,-length*.281,span,.026,.089,ice,STRIP);
    }
    if(length>7.5&&h.farm&&!h.hill){
      const rack=b.at(0,4.94,-length*.1);
      const H=h.levels>4?11.43:7.62;
      rack.box(0,0,-1.01,span*.747,H,length*.32,0x41584f,54+p.brand%8);
      rack.rect(0,0,-1.01,span*.71,H,length*.275);
      const count=Math.round(H/1.905);
      for(let j=0;j<count;j++){
        const y=j*1.905,D=length*.122;
        rack.box(0,y,D,span*.827,.28,1.27,0xc8bda5,STONE);
        const crop=[0x467141,0x84a241,0x617e36,0x4c8968][(j+p.brand)%4];
        rack.box(0,y+.29,D,span*.79,.76,1.09,crop,STONE);
        if(f.mid){
          rack.box(0,y+1.65,D+.53,span*.794,.067,.118,j%3?ice:0xffb760,STRIP);
          for(const s of [-1,1])rack.box(s*span*.387,y,D+.62,.131,1.94,.16,brass,BRONZE);
        }
      }
      part(rack,'plinth',0,H,-.57,span*.879,.52,length*.55,bone,CERAMIC);
      leafBed(rack,p,0,H+1.14,-.57,span*.689,length*.315);
    }else if(length>4&&f.mid){
      for(const s of [-1,1]){
        b.beam([s*span*.4,.19,length*.469],[s*span*.349,4.34,length*.514],.38,.48,panels,BRONZE);
        b.box(s*span*.32,.33,length*.5,.126,3.44,.092,ice,STRIP);
      }
    }
  }
  const row=f.at(x,0,d*.5);
  row.box(0,4.13,.09,span,.778,Math.min(2.41,front+.68),stone,STONE);
  if(!p.arrival){
    const z=Math.min(1.73,Math.max(.61,front*.81));
    row.box(0,4.41,z*.46,span,.49,z+1.04,stone,STONE);
    leafBed(row,p,0,5.51,z,span*.941,1.26);
    if(f.mid)row.box(0,4.36,z+.39,span*.812,.071,.127,sun,STRIP);
  }
}

// The reservoirs are planted roofs, with harvested water running along
// the edge of the orchard. A trellis of ribbed, light-filtering membranes
// shelters the pedestrian level between neighbouring grow houses.
function orchard(a,p,w,d){
  const b=a.at(0,p.actual,0),side=p.habitat.hand;
  b.box(0,0,0,w*.78,.24,d*.809,0x5c7541,STONE);
  leafBed(b,p,-side*w*.18,.77,-d*.19,w*.408,d*.39);
  leafBed(b,p,side*w*.13,.77,d*.211,w*.501,d*.301);
  b.box(0,.252,0,w*.69,.088,d*.084,0x599b9a,SMART);
  if(p.habitat.farm){
    const g=b.at(0,.27,0,side*.104);
    const width=w*.604;
    for(const sign of [-1,1]){
      const x=sign*width*.5;
      g.beam([x,0,d*.247],[x*.796,3.28,d*.299],.173,.162,brass,BRONZE);
      g.beam([x,0,-d*.247],[x*.796,3.28,-d*.299],.166,.169,brass,BRONZE);
      g.beam([x*.796,3.28,0],[0,4.38,0],d*.712,.162,0x648b87,SMART);
      if(b.mid)for(let j=-2;j<=2;j++){
        const z=d*.151*j;
        g.beam([x*.816,3.41,z],[0,4.523,z],.166,.153,pearl,CERAMIC);
      }
    }
  }
}

function rooftop(a,p,w,d,stone,panels){
  const {r,habitat:{hand:h,form,court}}=p;
  const finish=court?.kind==='spring'&&r(51)>.6?3:Math.floor(r(526)*6);
  const top=p.actual;
  if(p.berth&&Math.min(.38*w,d*.42)>3){
    if(w>17.5)for(const s of [-1,1])homePad(a.at(w*.24*s,0,0,s*.34),p,w*.47,d);
    else if(d>18.5)for(const s of [-1,1])homePad(a.at(0,0,d*.232*s,s*.11),p,w,d*.454);
    else homePad(a,p,w,d);
    return;
  }
  if(p.habitat.grown&&(p.habitat.farm||finish<4))return orchard(a,p,w,d);
  const g=a.at(0,top,0,h<0?Math.PI:0);
  if(finish===0||finish===1){
    // Communal orchard, trellis and a shaded table.
    leafBed(g,p,0,.73,d*.294,w*.67,d*.236);
    leafBed(g,p,-w*.292,.73,-d*.13,w*.177,d*.47);
    const r=g.at(w*.112,0,-d*.176);
    if(finish===1){
      for(const s of [-1,1])r.box(s*w*.19,0,0,.197,2.76,.22,brass,BRONZE);
      for(let j=-3;j<=3;j++)r.box(j*w*.073,2.74,0,w*.052,.163,d*.34,stone,STONE);
    }
    if(g.mid)bench(r,0,0,0,w*.28);
  }else if(finish===2){
    // Sawtooth photovoltaic awnings, raised on the north edge.
    for(const s of [-1,1])for(const e of [-1,1])g.box(s*w*.31,0,e*d*.22,.167,e<0?1.95:1.25,.183,brass,BRONZE);
    for(let j=-1;j<=1;j++){
      g.box(0,1.19,d*.223*j,w*.81,.23,d*.208,onyx,SMART);
      g.pitch(0,1.41,d*(.223*j+.103),w*.822,d*.208,.59,0x305571,COMPUTE);
      if(g.mid)for(let k=-2;k<=2;k++)g.pitch(k*w*.188,1.43,d*(.223*j+.103),.048,d*.21,.594,pearl,CERAMIC);
    }
  }else if(finish===3){
    // Shallow collecting basin and overflow lip.
    const b=g.at(w*.074,0,-d*.043);
    b.box(0,0,0,w*.61,.49,d*.68,0x769891,STONE);
    b.deck(0,.51,0,w*.55,d*.62,0x47afa5,g.near?POOL:SMART);
    for(const s of [-1,1])b.box(s*w*.29,.468,0,w*.032,.188,d*.67,bone,STONE);
    if(g.mid)leafBed(g,p,-w*.31,.7,d*.17,w*.155,d*.4);
  }else{
    const size=Math.min(7,d*.42);
    const k=g.at(-w*.119,0,-d*.09,form%2?.105:-.059);
    part(k,'pod',0,0,0,w*.44,2.28,size,panels,SMART);
    part(k,'bud',0,2.19,0,w*.5,.47,size+.66,stone,STONE);
    if(finish===5)for(const s of [-1,1])part(k,'dish',s*w*.116,2.61,0,w*.141,.36,Math.min(size*.74,w*.144),ink,BRONZE);
    if(g.mid){
      k.box(0,1.31,size*.5,w*.364,.12,.137,ice,STRIP);
      for(let i=-2;i<=2;i++)k.box(w*.298,1,.115*i*size,w*.14,.071,.09,brass,BRONZE);
    }
    if(finish===4)leafBed(g,p,0,.69,d*.333,w*.72,d*.13);
  }
}
function vestibule(a,q,lip){
  // City owns the bridge deck. Place a threshold inside its end, matching
  // the published walk plane, and leave the full accessible width open.
  const b=a.at(q.x,.31,0),w=q.width;
  b.box(0,-.29,lip*.5,w+.51,.286,lip+.07,bone,STONE);
  b.surface(0,0,lip*.5,w+.33,lip+.12,'terrace');
  b.box(0,0,.081,w*.84,3.21,.196,onyx,SMART);
  b.box(0,3.02,lip*.5,w+.41,.236,lip+.23,brass,BRONZE);
  for(const s of [-1,1]){
    b.box(s*w*.468,0,.29,.213,3.08,.38,brass,BRONZE);
    b.box(s*w*.462,.14,.51,.075,2.71,.062,ice,STRIP);
    if(a.mid)b.wall(s*w*.176,.04,.19,w*.33,2.86,0x73969b,GLASS,1,1);
  }
  if(a.mid)b.box(0,2.97,.919,w*.8,.066,.143,sun,STRIP);
}

// The broad roof steps back along both the street and the cross slope.
// One frame owns each continuous floor, planter, walk plane and collider.
// All parcels below retain their original addresses and their bridge doors.
function gardenHill(p,f,stone){
  const {width,depth,lip,summit,height,x}=p.habitat.hill;
  const a=f.at(x,0,p.front+p.d*.5),r=p.r,finish=46+p.brand%6;
  const pitch=3.81,offset=4.62+2*pitch,steps=height-2;
  const die=f.mid?'pod':'plinth';
  const erosion=.268+.293*r(943),side=summit>.5?-1:1;
  // Distribute the available setback between the street and the garden
  // side. Preserve a habitable top floor on the shallowest sites.
  const run=Math.max(0,Math.min(depth-lip-6.18,(depth-lip)*(.54+.24*r(944))));
  const split=.33+.49*r(946),power=.78+.84*r(947);
  const meadow=at([0x536943,0x617c45,0x475f35,0x71884b],r(949));
  const tone=at([0x9da887,0x7b9058,0x859463,0x748253],r(951));
  // The planted foundation steps down to the common back garden.
  const rear=depth-2.37;
  part(a,die,0,4.21,-(depth+rear)*.5,width*.997,offset-4.04,depth-rear,stone,STONE);
  a.rect(0,4.21,-(depth+rear)*.5,width*.965,offset-4.04,depth-rear);
  let prev={x:0,w:width,front:Math.max(.45,lip-1.36),back:depth+1.05};
  for(let j=0;j<=steps;j++){
    const t=Math.min(1,j/(steps-1)),shrink=width*erosion*(.082+.918*t**power);
    const X=shrink*(summit-.5),W=width-shrink;
    const front=lip+run*split*(.102+.898*t**power);
    const back=depth-run*(1-split)*(.073+.927*t**(2.24-power));
    const D=back-front,y=offset+j*pitch,cap=j===steps;
    const face=prev.front,span=prev.w,half=(prev.back-face)*.5;
    const slab=a.at(prev.x,y,-face-half);
    const shelf=cap?2*half:front-face;
    // A continuous planted rim follows the long and short elevations.
    // Nature roots its leaves in this substrate through the live anchors.
    part(slab,die,0,-.36,0,span,.687,half*2,stone,STONE);
    part(slab,die,0,.314,0,span-.09,.174,half*2-.12,tone,STONE);
    part(slab,die,0,.482,0,span-.162,.271,half*2-.18,meadow,STONE);
    slab.surface(0,.755,0,span*.958,half*1.956,'terrace');
    if(cap){
      // Shared orchard and a single greenhouse shelter the summit walk.
      p.actual=y+.755;
      orchard(a.at(prev.x,0,-face-half),p,span*.91,half*1.81);
      break;
    }
    const room=a.at(X,y,-front-D*.5);
    part(room,die,0,.74,0,W-.26,pitch-1.052,D,0x547375,finish);
    room.rect(0,.754,0,W*.968,pitch-1.05,D*.974);
    const apron=slab.at(0,0,half);
    const size=Math.min(2.71,shelf*.58);
    leafBed(apron,p,0,1.439,-size*.5-.116,span*.907,Math.max(.72,size));
    const gardenDepth=prev.back-back;
    if(gardenDepth>.91){
      const out=slab.at(0,0,-half,Math.PI);
      const soil=Math.min(2.61,gardenDepth*.78);
      leafBed(out,p,0,1.439,-soil*.5-.093,span*.866,soil);
    }
    apron.box(0,-.148,-.034,span*.909,.077,.095,j%2?ice:sun,STRIP);
    const wing=(span-W)*.5+side*(prev.x-X);
    if(wing>1.78){
      const bed=room.at(side*(W*.5+wing*.54),0,0,side*Math.PI*.5);
      leafBed(bed,p,0,1.436,0,D*.76,Math.min(wing*.71,3.28));
    }
    if(f.mid){
      room.box(0,pitch-.56,D*.5-.045,W*.898,.192,.676,stone,STONE);
      for(let n=-2;n<=2;n++)room.box(n*W*.196,.49,D*.5+.03,.142,pitch-.84,.284,brass,BRONZE);
      if(shelf>3.71&&f.near)bench(apron,-side*span*.284,.755,-shelf+.62,2.41);
    }
    prev={x:X,w:W,front,back};
  }
}

export function terrace(p,f){
  const {r,w,d,arrival:q,habitat:{hand,form,levels:n,height,adjacent,court}}=p;
  const arts=p.lot.precinct==='holo_arts',short=!f.mid;
  const stone=p.habitat.ridge?.stone??(court?mineral[court.superblockId%mineral.length]:at(mineral,r(34))),panels=at(cloth,r(182));
  const base=4.62,H=base+n*height;
  const die=short?'plinth':form===4?'bud':'pod';
  const hill=p.habitat.hill;
  p.actual=H+(hill?.755:.55);
  part(f,die,0,0,0,w,base,d,stone,STONE);
  market(p,f,w,arts);
  if(p.habitat.grown)hillside(p,f,stone,panels);
  f.rect(0,0,0,w*.97,base+.2,d*.97);
  let prev={width:w,depth:d,x:0,z:0,angle:0,step:0};
  for(let j=0;j<(hill?2:n);j++){
    const layer=formAt(p,j);
    const {angle,x,z,width:W,depth:D,step}=layer,y=base+j*height;
    const b=f.at(x,y,z,angle),a=b.at(0,0,D*.5);
    const side=(j+p.brand)%2?1:-1,landing=q?.j===j;
    const lip=landing?step-q.inset:Math.max(.61,step-prev.step+.47);
    const shell=form===1||form===3||form===6;
    const slab=f.at(prev.x,y,prev.z,prev.angle);
    const path=p.habitat.ridge&&j<p.habitat.courses&&!landing;
    if(shell){
      b.box(0,0,0,W,height,D,stone,STONE);
      slab.box(0,-.22,.18,prev.width+.13,.53,prev.depth+.73,form===3?panels:stone,STONE);
    }else{
      part(b,die,0,0,0,W,height,D,form===4?0x5c8180:stone,form===4?54+p.brand%8:STONE);
      part(slab,die,0,-.21,.18,prev.width+.13,.52,prev.depth+.73,stone,STONE);
    }
    if(form===6||form===3){
      b.box(0,-.16,.13,W+.23,.464,D+.72,bone,CERAMIC);
    }
    if(path&&j>0){
      // The walking strip joins the neighbouring flat, behind the hanging
      // plants. Duplexes above it still turn towards the sun independently.
      const width=p.width-.036,depth=lip+1.75,bay=a.at(-p.lateral,0,0);
      bay.box(0,-.354,depth*.5-.5,width,.653,depth,stone,STONE);
      bay.box(0,.301,depth*.5-.38,width,.037,depth-.27,0x8a9778,STONE);
      bay.surface(0,.338,depth*.5-.38,width,depth-.27,'terrace');
      const tip=depth-.672;
      bay.box(0,-.19,tip,width,.68,1.34,0x506739,STONE);
      bay.box(0,.47,tip,width,short?.731:.308,1.44,short?0x577739:0x414b34,STONE);
      const drop=1.03+1.28*r(801+j);
      if(short)for(const sign of [-1,1]){
        const at=sign*width*.247;
        part(bay,'canopy',at,.72-drop,tip+.51,width*.608,drop+1.01,1.94,
          sign===1?0x578142:0x6f8d40,STONE);
      }
      if(f.plan)f.b.api.skyGardens.push({x:bay.x+tip*bay.s,y:bay.y+.79,z:bay.z+tip*bay.c,nx:bay.s,nz:bay.c,width:width-.35,depth:1.44,lotId:p.lot.id});
    }
    b.rect(0,0,0,W*.958,height,D*.96);
    a.surface(0,.31,lip*.5,W*.83,lip+.073);
    const span=W*.79;
    if(landing)vestibule(a,q,lip);
    else{
      if(short)a.box(0,.43,.022,span,height-.84,.079,0x467071,54+p.brand%8);
      else a.wall(0,.43,.044,span,height-.84,0x668481,GLASS,Math.round(span/2.53),1);
      a.box(side*W*.341,.39,.135,W*.157,height-.65,.39,panels,SMART);
      if(p.habitat.promenade&&j===3){
        // A deep winter garden looks out onto the diagonal walk at 18.31 m.
        part(a,die,0,-.37,1.14,W*.889,.69,2.97,stone,STONE);
        leafBed(a,p,0,1.01,2.29,W*.762,1.11);
        a.surface(0,.32,1.23,W*.789,2.42,'terrace');
        a.box(0,-.22,2.48,W*.71,.107,.122,sun,STRIP);
      }else if(p.habitat.grown){
        if(!path&&j>0&&(j%2===1||form===0||form===5)){
          const span=W*(.579+.23*r(j+492));
          leafBed(a,p,side*W*.074,.98,lip-.18,span,1.47);
          if(short)for(let k=0;k<3;k++){
            const drop=.84+1.76*r(j*7+k+933);
            part(a,'canopy',side*W*.074+(k-1)*span*.265,.91-drop,lip+.45,span*.244,drop+.47,.83,k%2?0x617e42:0x467149,STONE);
          }
        }
      }else if(j===0||j===n-1||j%2===1)garden(a,p,side*W*.22,.97,lip-.45,W*.342,.83);
    }
    if((form===2||adjacent)&&prev.width-W>1.3){
      const e=b.at(hand*W*.5,0,0,hand*Math.PI*.5);
      leafBed(e,p,0,.96,.54,D*.67,1.1);
    }
    prev=layer;
    if(short)continue;
    const rear=b.at(0,0,-D*.5,Math.PI);
    rear.wall(-side*W*.08,.74,.06,W*.567,height-1.48,0x486363,GLASS,Math.round(W/4.3),1);
    rear.box(-side*W*.08,.53,.17,W*.59,.211,.49,bone,STONE);
    rear.box(side*W*.31,.42,.145,W*.109,height-.76,.31,panels,SMART);
    for(const s of [-1,1]){
      const e=b.at(s*W*.5,0,0,s*Math.PI*.5);
      const gl=s===hand&&court?.kind==='spring'?.69:.534;
      e.wall(0,.84,.076,D*gl,height-1.62,0x61716c,GLASS,Math.ceil(D*.167),1);
      e.box(0,.58,.204,D*gl+.12,.27,.56,stone,STONE);
      e.box(0,height-.73,.248,D*gl,.117,.55,brass,BRONZE);
      if(f.near||form===1&&s===hand)for(let k=-1;k<=1;k++)e.box(D*.19*k,.83,.118,.095,height-1.5,.19,ink,BRONZE);
    }
    if(landing||path&&j>0)continue;
    a.box(0,1.37,lip,W*.838,.078,.076,brass,BRONZE);
    a.box(0,.38,lip,W*.839,.165,.128,bone,CERAMIC);
    a.wall(0,.46,lip,W*.83,.88,0x93bdb9,RAIL);
    a.box(0,height-.437,.347,span,.093,.6,brass,BRONZE);
    a.box(0,height-.48,.37,span*.76,.046,.09,sun,STRIP);
    for(let k=-2;k<=2;k++)a.box(k*span*.25,.36,lip,.053,1.01,.086,onyx,BRONZE);
    if(!f.near||lip<1.32||p.habitat.promenade&&j===3)continue;
    if(r(205+j)<.44)washing(a.at(-side*W*.19,.31,lip-.36),{...p,w:W},j+2);
    else{
      bench(a,-side*W*.228,.305,.65,1.59);
      a.box(-side*(W*.228-1.22),.31,.9,.46,.47,.42,panels,BRONZE);
      a.box(-side*(W*.228-1.22),.81,.9,.59,.062,.58,pearl,CERAMIC);
    }
    if(r(50+j)>.64&&W>11&&lip>1.53)umbrella(a,-side*W*.28,.34,1.18,panels);
    for(const s of [-1,1])a.box(s*W*.427,.32,.046,.16,height-.71,.16,brass,BRONZE);
  }
  if(hill){
    if(hill.owner)gardenHill(p,f,stone);
    return;
  }
  const roof=f.at(prev.x,0,prev.z,prev.angle);
  part(roof,die,0,H,0,prev.width+.32,.55,prev.depth+.41,bone,STONE);
  roof.surface(0,p.actual,0,prev.width*.9,prev.depth*.95);
  rooftop(roof,p,prev.width,prev.depth,stone,panels);
}
// Private pads occupy the first 7.5 m behind the curb. A pair of overlapping
// shells share a deep shaded door. The roof drops into a rain collector at rear.
export function grove(p,f){
  const {w,d,r}=p;
  const die=f.mid?'bud':'plinth',glass=f.mid?'pod':'plinth';
  const shell=at([0xcacabc,0xdcd4bf,0xabc4ad,0xd2c1a4,0x9bad99,0xb4c4bf,0xcda883],r(41));
  const n=r(31)<.28?2:1,side=p.brand%2?-1:1;
  const wing=r(17)<.69;
  const H=3.57*n+.29;
  const col=at([0x3a5b5e,0x5b706a,0x426571,0x46535b],r(77));
  part(f,die,0,.05,0,w,.84,d,shell,STONE);
  part(f,glass,0,.47,-.16,w*.87,3.37,d*.84,col,54+p.brand%8);
  part(f,die,0,3.07,0,w+.86,1.26,d+.34,shell,STONE);
  f.rect(0,.02,0,w*.83,4.05,d*.83);
  if(wing){
    const a=f.at(side*w*.244,0,d*.112,side*.23);
    part(a,glass,0,.82,0,w*.44,3.061,d*.694,col,SMART);
    part(a,die,0,3.35,0,w*.56,1.61,d*.813,shell,STONE);
    f.rect(side*w*.244,.08,d*.145,w*.39,4.68,d*.6);
  }
  if(n>1){
    const a=f.at(-side*w*.109,0,-d*.09,-side*.27);
    part(a,glass,0,4.2,0,w*.61,2.87,d*.57,col,54+p.brand%8);
    part(a,die,0,H-.86,0,w*.76,1.07,d*.73,shell,STONE);
    a.rect(0,4.1,0,w*.59,3.21,d*.57);
    a.surface(0,H+.21,0,w*.56,d*.56);
    if(f.mid)garden(a,p,0,4.88,d*.307,w*.33,.94);
  }
  p.actual=n>1?H+.21:wing?4.96:4.33;
  f.surface(0,4.29,0,w*.69,d*.68);
  const a=f.at(-side*w*.138,0,d*.42);
  a.box(0,.12,0,2.16,3.13,.49,0x674e3e,BRONZE);
  a.box(0,.12,.253,1.6,2.87,.13,onyx,COMPUTE);
  if(f.plan){
    const pad=f.b.api.game.city.pads?.[p.lot.padId];
    if(pad)f.b.api.privatePads.push(pad);
    f.plant(side*w*.39,.03,d*.51,'hedge');
    if(r(78)>.56)f.plant(-side*w*.39,.03,-d*.61,'street_palm');
  }
  if(!f.mid)return;
  a.lamp(.29,2.95,.72,0xffbe82,16,6);
  a.box(0,2.94,.48,2.9,.135,.84,sun,STRIP);
  a.box(-.66,.22,.325,.064,2.62,.054,ice,STRIP);
  a.box(.52,.82,.38,.054,1.18,.128,brass,BRONZE);
  a.sign('sigil',.27,1.74,.324,.36,.36,ice);
  for(let j=0;j<4;j++)a.box(0,.021,.7+.55*j,2.38,.17-.033*j,.49,bone,STONE);
  for(let i=-3;i<=3;i++){
    const x=w*i*.104;
    f.beam([x,.74,d*.442-.22],[x*1.17,3.62,d*.478-.16],.157,.228,shell,CERAMIC);
  }
  garden(f,p,side*w*.258,.93,d*.455,w*.298,.97);
  const visor=f.at(side*w*.236,.81,d*.448);
  visor.box(0,-.086,.06,w*.337,2.43,.52,brass,BRONZE);
  visor.wall(0,.08,.34,w*.312,2.1,0x608383,GLASS,Math.round(w*.175),1);
  for(let i=-2;i<=2;i++)visor.box(i*w*.078,.01,.362,.076,2.21,.1,ink,BRONZE);
  for(const s of [-1,1]){
    const b=f.at(s*w*.431,0,-.061*d,s*Math.PI*.5);
    b.wall(0,.94,.06,d*.411,1.95,0x708b82,GLASS,Math.ceil(d*.18),1);
    b.box(0,.75,.135,d*.437,.19,.26,brass,BRONZE);
  }
  const e=f.at(0,0,d*.48);
  e.box(0,3.27,-.17,w*.714,.147,.273,brass,BRONZE);
  e.box(0,3.19,-.186,w*.68,.069,.23,sun,STRIP);
  if(f.near){
    a.box(-1.4,0,.67,.32,1.05,.44,onyx,SMART);
    a.box(-1.4,1.05,.67,.28,.083,.34,ice,ION);
    const b=f.at(0,n>1?H:4.18,-d*.2);
    part(b,'dish',0,0,0,3.8,.36,3.8,bone);
    part(b,'dish',0,.35,0,3.4,.12,3.4,onyx,COMPUTE);
  }
}
// Three unclosed ribbons occupy different planes in an installation, with
// the exterior shells carrying their own radiance instead of a sprite.
function exhibit(a,r,c,design=0){
  part(a,'dish',0,0,0,r*1.64,.29,r*1.64,onyx,SMART);
  part(a,'dish',0,.29,0,r*1.41,.041,r*1.41,c,ION);
  if(!a.mid)return;
  for(let k=0;k<3;k++){
    const f=a.at(0,r*1.23,0,k*tau/3);
    const point=(u,v)=>design===1?
      [r*Math.cos(u)*(.81+v),r*(.354*u-1+v),r*Math.sin(u)*(.81+v)]:
      design===2?[r*Math.cos(u)*(.64+v),r*Math.sin(u)*(.73+v),r*(1.54*v+.22*Math.cos(u*2))]:
      [r*Math.cos(u)*(.91+v),r*Math.sin(u)*(.97+v),r*.35*Math.sin(u*3)+v*r];
    for(let i=0;i<34;i++){
      const t=i*.179;
      f.quad(point(t,0),point(t+.18,0),point(t+.18,.14),point(t,.14),k===0?c:ice,HOLO);
    }
  }
}
export function gallery(p,f){
  const {w,d,r}=p,colour=at([0xff9671,0xb792e5,0x76c4d5,0xe9698f],r(14));
  const H=p.actual=12+Math.floor(r(73)*5)*6;
  const die=f.mid?'bud':'plinth';
  part(f,'pod',0,0,0,w*.81,H-1,d*.81,onyx,46+p.brand%8);
  f.rect(0,.02,0,w*.76,H-.68,d*.8);
  for(let y=4.25;y<H;y+=6){
    const a=f.at(0,y,0,.227*Math.sin(y*.3));
    part(a,die,0,0,0,w,2.98,d,0xa4aea9,ART_SHELL);
    part(a,'pod',0,.59,0,w*.98,.15,d*.99,colour,STRIP);
  }
  const a=f.at(0,0,d*.403);
  a.box(0,0,.14,w*.69,5,.48,ink,SMART);
  a.sign('GALLERY 06',0,3.41,.403,8,.92,colour);
  if(f.mid)shopfront(a.at(0,.05,.49),w*.65,3.11);
  const b=a.at(w*.24,0,2.2);
  exhibit(b,2.16,colour,p.brand%3);
  const roof=f.at(0,H-.28,0,p.brand*.41);
  if(r(559)<.418)exhibit(roof,Math.min(10,w*.26),colour,p.brand%3);
  else{
    part(roof,die,0,-.38,0,w*.937,.82,d*.931,pearl,CERAMIC);
    leafBed(roof,p,0,.97,d*.25,w*.63,d*.21);
    part(roof,'bud',0,.44,-d*.131,w*.51,2.48,d*.355,0x5d7b81,SMART);
    part(roof,die,0,2.73,-d*.16,w*.62,.39,d*.377,0xcca16f,BRONZE);
  }
  f.surface(0,H,0,w*.7,d*.76);
}
export function compute(p,f){
  const {w,d,r}=p,tall=p.lot.precinct==='spires';
  const h=p.actual=tall?23+Math.min(w,d)*(1.05+2.67*r(31)):Math.min(p.limit,16+Math.min(w,42)*(.8+3.09*r(64)));
  const s=r(14)<.5?1:-1;
  const A=tall?46+p.brand%8:COMPUTE,die=f.mid?'pod':'plinth';
  part(f,die,0,0,0,w*.87,h*.922,d*.88,tall?0x466169:onyx,A);
  part(f,die,s*w*.23,h*.08,-d*.08,w*.47,h*.92,d*.68,0x1d3540,COMPUTE);
  f.rect(0,0,0,w*.81,h*.91,d*.82);
  f.rect(s*w*.23,h*.9,-d*.08,w*.41,h*.1,d*.62);
  f.surface(s*w*.23,h,-d*.08,w*.354,d*.53);
  for(const side of [-1,1]){
    const y=side===s?h:h*.72;
    f.beam([side*w*.48,0,.32*d],[side*w*.362,y,.31*d],w*.067,2.75,bone,CERAMIC);
    f.box(side*w*.35,h*.16,d*.375,w*.037,h*.7,1.81,brass,BRONZE);
    f.box(side*w*.34,h*.159,d*.412,.32,h*.672,.24,ice,STRIP);
  }
  // High-level coolant manifold and radiators. The at-grade throat vents
  // share the heat pass with the eight main exhausts at Meridian.
  const shield=r(51)>.47;
  if(tall||r(122)>.57){
    const col=at([0xcda573,pearl,0xb47656,0x9fa896],r(610));
    const levels=Math.max(1,Math.floor(h/(17+r(507)*19)));
    for(let j=1;j<=levels;j++){
      const y=j*h/(levels+1);
      const arm=f.at(0,y,0,(j+p.brand)%2?0:Math.PI);
      part(arm,die,0,-2.3,0,w*.98,2.31,d*.978,col,STONE);
      if(w>14)garden(arm,p,0,.62,d*.455,w*.57,1.41);
      if(j%2)part(arm,die,0,.047,0,w*.964,.138,d*.97,brass,BRONZE);
    }
    if(f.mid)for(let j=-2;j<=2;j++){
      f.box(w*j*.165,4,-d*.439,.42,h*.852,1.45,col,STONE);
    }
  }
  const vent=f.at(s*w*.23,h,-d*.08);
  part(vent,die,0,-1.67,0,w*.48,1.74,d*.693,shield?pearl:brass,shield?CERAMIC:BRONZE);
  part(vent,die,0,.05,0,w*.335,.41,d*.49,onyx,COMPUTE);
  if(h>=120){
    // Keep the relay clear of the central heat-exchange racks.
    const mast=vent.at(0,.46,-d*.203);
    mast.box(0,0,0,.52,2.36,.52,brass,BRONZE);
    mast.box(0,2.34,0,1.02,.782,1.02,0xf73827,BEACON);
    vent.box(0,.17,d*.247,w*.31,.146,.129,ice,CROWN);
  }
  if(!tall&&w>29&&f.plan){
    const position=vent.point(0,.38,0);
    f.b.api.game.render?.heat?.add({position,direction:[0,1,0],radius:3.7,length:17,strength:.47});
    f.b.api.vents.push(position);
  }
  if(!tall&&shield)for(const side of [-1,1]){
    const z=d*.333*side;
    f.beam([-s*w*.459,h*.176,z],[-s*w*.459,h*.905,z],1.42,w*.061,bone,CERAMIC);
    f.box(-s*w*.457,h*.214,z,.117*w,h*.51,.31,ice,STRIP);
  }
  if(f.mid)for(let j=-3;j<=3;j++)vent.box(0,.461,d*.055*j,w*.31,.166,.37,brass,BRONZE);
  if(!f.mid)return;
  const a=f.at(0,0,d*.445);
  a.box(0,.08,.3,w*.54,7.4,1,tall?0x466169:0x192328,tall?A:SMART);
  a.box(0,6.79,1.31,w*.57,.35,2.4,pearl,CERAMIC);
  a.box(0,6.64,1.87,w*.54,.136,1.09,sun,STRIP);
  a.sign('sigil',0,2, .84,3.87,3.87,ice);
  for(let s of [-1,1]){
    const b=a.at(s*w*.36,0,.27);
    b.box(0,0,.17,w*.16,3,1.84,onyx,BRONZE);
    for(let j=0;j<10;j++)b.box(0,.31+j*.257,1.133,w*.14,.115,.35,0x856f60,BRONZE);
  }
}
