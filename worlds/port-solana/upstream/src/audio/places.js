import {clamp} from './dsp.js';

// Static indices keep street-level queries independent of total city size.
const surveys=new WeakMap();
const key=(u,v)=>u*4096+v;
const cell=x=>Math.floor(x/72);
const fade=(d,r)=>clamp(1-d/r);
const up=[0,1,0],fixed={dynamic:false};
function index(game) {
  const city=game.city,grid=new Map(),areas=[];
  function add(obj,type,x,z){
    const id=key(cell(x),cell(z));
    if(!grid.has(id))grid.set(id,[]);
    grid.get(id).push({type,x,z,obj});
  }
  for(const v of city.treeSlots||[])add(v,'tree',v.x,v.z);
  for(const v of game.buildings?.footprints||[])add(v,'wall',v.x,v.z);
  for(const v of game.buildings?.cafeSeats||[])add(v,'cafe',v.x,v.z);
  // Include both architectural skyways and low garden crossings. Index
  // each span by its axis so the middle of a long bridge remains audible.
  for(const list of [game.buildings?.skyBridges, city.skyBridges]){
    for(const b of list||[]){
      const {a}=b,end=b.b;
      if(!a||!end)continue;
      const dx=end[0]-a[0],dz=end[2]-a[2],len=Math.hypot(dx,dz);
      const span={x:a[0],z:a[2],y:a[1],dx,dz,dy:end[1]-a[1],r:b.width*.5,unit:1/(len*len||1)};
      const n=Math.max(1,Math.ceil(len/60));
      let old;
      for(let j=0;j<=n;j++){
        const x=span.x+dx*j/n,z=span.z+dz*j/n,id=key(cell(x),cell(z));
        if(old!==id)add(span,'bridge',x,z);
        old=id;
      }
    }
  }
  for(const l of city.lots||[]){
    if(l.zoning==='deco_hotel'||l.zoning==='shop'||l.zoning==='gas_station'){
      add(l,'awning',...l.front.point);
    }
  }
  for(const d of city.districts||[]){
    const x=d.polygon.map(p=>p[0]),z=d.polygon.map(p=>p[1]);
    areas.push({id:d.id,x0:Math.min(...x),x1:Math.max(...x),z0:Math.min(...z),z1:Math.max(...z)});
  }
  const edges=[];
  for(const w of [...city.shoreline||[],...city.water?.canals||[]]){
    for(let i=1;i<w.length;i++){
      const a=w[i-1],b=w[i],dx=b[0]-a[0],dz=b[1]-a[1];
      edges.push({x:a[0],z:a[1],dx,dz,l:1/(dx*dx+dz*dz||1),beach:w.kind==='beach',canal:!w.kind});
    }
  }
  return {grid,areas,edges};
}
export function preparePlaces(game){
  if(game.city)surveys.set(game.city,index(game));
}
export function surfaceAt(game,p) {
  const city=game.city;
  if(!city||!p)return 'road';
  const s=city.surfaceAt(p.x,p.z);
  if(s==='highway'&&p.y<8)return 'concrete';
  if(s==='water'||s==='sand'){
    if(Math.abs(p.x-city.beachStart?.(p.z)-6)<2.8)return 'wood';
    if(p.x>=481&&p.x<=539&&p.z>=-241&&p.z<47&&p.y>.3)return 'wood';
  }
  if(s==='lot'){
    const type=city.lotAt?.(p.x,p.z)?.zoning;
    if(['house','park','mansion'].includes(type))return 'grass';
    if(type==='container_yard'&&p.y>3.2)return 'metal';
    return 'concrete';
  }
  return s;
}
// Local rain stops at Meridian's curtain. Footsteps and tyres continue
// sounding wet on the slower-drying film left behind on the ground.
export function wetSurface(game,x){
  return game.env?.wetnessAt?.(x)??game.uniforms?.uWetness?.value??game.uniforms?.uRain?.value??0;
}
export function surroundings(game,p) {
  const map=game.city;
  if(!map)return {space:'street',city:.4,windSpeed:2,surface:'road'};
  if(!surveys.has(map))preparePlaces(game);
  const {grid,areas,edges}=surveys.get(map);
  const {x,z,y}=p,area={};
  for(const d of areas){
    const offset=Math.max(d.x0-x,x-d.x1,d.z0-z,z-d.z1);
    area[d.id]=clamp(.5-offset/114);
  }
  let beach=1e6,water=1e6,canal=1e6;
  for(const e of edges){
    const q=clamp(((x-e.x)*e.dx+(z-e.z)*e.dz)*e.l);
    const d=(x-e.x-q*e.dx)**2+(z-e.z-q*e.dz)**2;
    if(e.beach)beach=Math.min(beach,d);
    if(e.canal)canal=Math.min(canal,d);
    water=Math.min(water,d);
  }
  let trees=0,wall=90,awning=99,cafe=null,cafeDist=28,towers=0,enclosed=false;
  let skyRoof=0,skyClearance=Infinity,reflector=null;
  const lot=map.lotAt?.(x,z);
  for(let u=cell(x)-1;u<=cell(x)+1;u++)for(let v=cell(z)-1;v<=cell(z)+1;v++){
    const bucket=grid.get(key(u,v));
    if(!bucket)continue;
    for(const item of bucket){
      const dx=x-item.x,dz=z-item.z,o=item.obj;
      if(item.type==='bridge'){
        const a=clamp(((x-o.x)*o.dx+(z-o.z)*o.dz)*o.unit);
        const h=o.y+a*o.dy-y;
        if(h>1.5&&h<48){
          const side=Math.hypot(x-o.x-o.dx*a,z-o.z-o.dz*a);
          const cover=clamp((o.r+6-side)/7)*clamp((48-h)/26);
          if(cover>skyRoof){skyRoof=cover;skyClearance=h}
        }
      }else if(item.type==='wall'){
        if(y>(o.baseY||0)+o.height+4)continue;
        const a=o.rotY||0,c=Math.cos(a),s=Math.sin(a);
        const du=Math.abs(dx*c-dz*s)-o.w/2,dv=Math.abs(dz*c+dx*s)-o.d/2;
        const d=Math.max(du,dv);
        if(d<wall){wall=d;reflector=o}
        if(o.height>24&&d<35)towers++;
        if(d<-.8&&y<(o.baseY||0)+o.height-.5)enclosed=true;
      }else{
        const d=Math.sqrt(dx*dx+dz*dz);
        if(item.type==='tree')trees+=fade(d,15);
        if(item.type==='awning')awning=Math.min(d,awning);
        if(item.type==='cafe'&&d<cafeDist){cafeDist=d;cafe=o}
      }
    }
  }
  let nearby=0;
  for(const a of game.characters?.peds||[]){
    if(a.vehicle||a===game.player?.character)continue;
    const q=a.position;
    if(q&&(q.x-x)**2+(q.z-z)**2<510)nearby++;
  }
  const u=game.uniforms,wind=u?.uWind?.value;
  const car=game.player?.vehicle,inside=!!car&&!['boat_speed','motorbike','bike'].includes(car.type);
  const surface=surfaceAt(game,p);
  const coast=fade(Math.sqrt(beach),240),keyBeach=area.deco_beach||0;
  const port=Math.max(area.port||0,lot?.zoning==='container_yard'?1:0);
  const urban=Math.max(area.downtown||0,(area.midtown||0)*.6,(area.las_palmas||0)*.45);
  const glades=Math.max(area.wetland||0,fade(Math.sqrt(canal),94),clamp((-1340-x)/210));
  const suburb=Math.max(area.suburb||0,.85*glades);
  const under=(map.surfaceAt(x,z)==='highway'||Math.abs(x+700)<15&&area.highway>.4)&&y<8;
  const roof=game.physics?.raycast?.([x,y+1.42,z],up,7.8,fixed);
  const garage=lot?.zoning==='garage'&&(enclosed||roof||wall<5);
  const interior=game.player?.interior||enclosed&&lot?.zoning!=='garage'&&lot?.zoning!=='parking';
  const canyon=towers>=2||urban>.76&&wall<20&&towers>0;
  const district=map.districtAt?.(x,z);
  const inSpires=district==='spires'||district==='core';
  const canyonAir=inSpires&&wall<42&&towers>0;
  const space=under?'overpass':garage?'garage':interior?'interior':
    skyRoof>.19?'skybridge':canyon||canyonAir?'canyon':coast>.47?'beach':'street';
  const shelter=clamp(Math.max(fade(awning,7),fade(cafeDist,5),roof&&!under&&!interior&&!garage?1:0));
  const future=!!(game.meridian||map.airways),heritage=!!map.isHeritage?.(x,z);
  const ground=future?clamp(1-(y-7)/67):1;
  const shoreHeight=district==='lumen'?Math.max(0,1-(y-5)/47):0;
  return {space:ground<.36&&!canyonAir&&!canyon&&skyRoof<=.19?'street':space,
    district,skyRoof,skyClearance,wallMeters:Math.max(1,wall),reflector,
    waterfront:clamp(shoreHeight),spireWind:inSpires?clamp(.38+y/155)*clamp(1-wall/134):0,
    garden:district==='terraces'?ground:0,
    inside,future,heritage,coast:ground*coast,beachDistance:Math.sqrt(beach),keyBeach:keyBeach*ground,water:ground*fade(Math.sqrt(water),178),
    city:ground*(heritage?.26:1)*Math.max(urban,.62*keyBeach*(1-coast),.44*port,.27*suburb,.18*(1-coast)*(1-glades)),
    port:port*ground,urban:urban*ground,glades:glades*ground,suburb:suburb*ground,
    cafe:ground>.88?cafe:null,cafeDist,wall:ground*fade(Math.max(0,wall),12),surface,
    foliage:ground*clamp(trees*.55+(surface==='grass'?.39:0)),shelter:Math.max(ground*shelter,skyRoof),
    rain:game.env?.rainAt?.(x)??u?.uRain?.value??0,night:u?.uNight?.value||0,
    crowd:ground*clamp(nearby/8),windSpeed:Math.hypot(wind?.x||0,wind?.y||0)};
}
