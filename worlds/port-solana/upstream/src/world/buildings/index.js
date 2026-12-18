import * as THREE from 'three';
import {terraceLinks} from './habitats.js';
import {extra} from './preservation.js';
import {link} from './spires.js';
import {precinct} from './core.js';
import {Builder,Frame,CERAMIC,STONE,COMPUTE} from './geometry.js';
import {uploader,portClock,aperture} from './prefabs.js';
import {parcel,draw} from './lots.js';
import {makeSurfaces} from './surfaces.js';

function createTile(p,tiles){
  if(p.mega){
    tiles.set(p.lot.parcelId??p.lot,{x:p.x,z:p.z,r:120,levels:[],lots:[p],level:-1,range:Infinity,mega:true});
    return;
  }
  const i=Math.floor(p.x/158),j=Math.floor(p.z/158),id=i*1000+j;
  let tile=tiles.get(id);
  if(!tile){
    tile={x:i*158+79,z:j*158+79,r:0,levels:[],lots:[],level:-1,range:1150};
    tiles.set(id,tile);
  }
  const boom=p.zone==='container_yard'?51:0;
  tile.r=Math.max(tile.r,Math.hypot(p.x-tile.x,p.z-tile.z)+Math.hypot(p.width,p.depth)*.55+boom);
  if(p.zone==='highrise'||p.zone==='landmark'||p.zone==='container_yard')tile.range=3900;
  if(p.zone==='platform'||p.lot.precinct==='spires'||p.lot.precinct==='core')tile.range=4600;
  tile.lots.push(p);
}
// One opaque die stream keeps the far shore built up at flight altitude.
// The flagship, high-rise and Core silhouettes have their own permanent tier.
function horizon(p,b){
  const {x,z,w,d,baseY,rotY,lot}=p;
  const f=new Frame(b,x,baseY,z,rotY),h=p.actual??p.h;
  if(p.root||p.zone==='parking'&&lot.precinct==='heritage')return;
  const mod=p.brand??0,home=lot.precinct==='groves';
  const body=home?0x716f62:lot.precinct==='core'?0x263f4a:lot.precinct==='spires'?0x446073:0xb4b6ae;
  const tint=lot.precinct==='core'?COMPUTE:home||lot.precinct==='heritage'||lot.precinct==='terraces'?54+mod%8:46+mod%8;
  f.mould('plinth',0,h*.48,0,w*.972,h*.96,d*.96,body,tint);
  f.mould('plinth',0,h*.954,0,w,Math.min(h*.16,3.7),d,0xc3c2b7,home?STONE:CERAMIC);
}
function generate(api,tile,lod){
  const b=new Builder(api,lod);
  b.mega=tile.mega;
  for(const p of tile.lots)lod===3?horizon(p,b):draw(p,b);
  const group=new THREE.Group();
  group.name='Architecture '+tile.x+','+tile.z+' L'+lod;
  b.finish(group);tile.levels[lod]=group;
  group.visible=false;group.matrixAutoUpdate=false;
}
function show(api,t,level,step){
  if(level===-1)return;
  const group=t.levels[level];
  if(step&&!group.visible)api.group.add(group);
  else if(!step&&group.visible)group.removeFromParent();
  group.visible=step!==0;
  if(step===0||group.userData.phase===step)return;
  group.userData.phase=step;
  const mat=api.phase(step);
  for(const mesh of group.children){
    const key=mesh.userData.finish;
    if(key==='pool')mesh.visible=step>=4||step< -4;
    else mesh.material=mat[key];
    mesh.castShadow=mesh.userData.shadow==='both'&&(step>=4||step< -4);
  }
}
function change(api,t,lod,dt,d){
  if(t.level!==lod){
    if(t.pending)show(api,t,t.previous,0);
    t.previous=t.level;t.level=lod;
    t.pending=api.live&&lod!==-1&&t.previous!==-1;
    if(!t.pending){
      show(api,t,t.previous,0);show(api,t,lod,8);return;
    }
    t.fade=0;
  }
  if(t.pending){
    t.fade+=dt*5;
    // A jump cut or a very fast camera must still finish the blend before 150 m.
    if(lod===0)t.fade=Math.max(t.fade,(164-d)/14);
    const step=Math.min(8,Math.max(1,Math.round(t.fade*8)));
    show(api,t,t.previous,step-8);show(api,t,lod,step);
    if(step===8)t.pending=false;
  }
}
function dist(tile,x,z){return Math.sqrt((tile.x-x)**2+(tile.z-z)**2)-tile.r;}
function stream(api,camera,dt){
  api.hours.value=api.game.time.hours;
  portClock.value=api.demoTime??api.game.uniforms.uTime.value;
  const {x,y,z}=camera.position;
  const aim=api.game.uniforms.uMeridianAttention?.value??camera.position;
  const target=Math.atan2(aim.x-108,aim.z-583);
  const diff=target-aperture.value;
  const delta=Math.atan2(Math.sin(diff),Math.cos(diff));
  aperture.value+=api.live?Math.max(-dt*.38,Math.min(dt*.38,delta*dt*1.8)):delta;
  if(!api.poolsReady&&api.game.nature?.waterMaterial){
    const pool=api.game.nature.waterMaterial('pool'),old=api.materials.pool;
    for(const tile of api.tiles)for(const level of tile.levels){
      for(const mesh of level.children)if(mesh.material===old)mesh.material=pool;
    }
    api.materials.pool=pool;api.poolsReady=true;
  }
  for(const t of api.tiles){
    if(t.cancel)continue;
    const flat=dist(t,x,z),above=Math.max(0,y-t.roof);
    const d=above>0?Math.hypot(Math.max(0,flat),above):flat;
    const full=t.range>3000?2380:1260;
    const level=d<(t.level===0?186:164)?0:d<(t.level===1?425:392)?1:
      d<full+(t.level===2?75:0)||!t.levels[3]?2:y>45||d<t.range?3:-1;
    if(t.level!==level||t.pending)change(api,t,level,dt,d);
  }
  api.live=true;
}

function bakeTile(api,upload,tile){
  for(let i=2;i>=0;i--){
    generate(api,tile,i);
    upload.add(tile.levels[i]);
  }
  if(!tile.mega&&!tile.lots.some(p=>p.zone==='platform')){
    generate(api,tile,3);
    upload.add(tile.levels[3]);
  }
  if(api.stats.bytes>12e6)upload.flush();
}

function rehydrate(api){
  // The physics world and interaction points survive a graphics context loss.
  // Re-bake render streams from the same plans without registering them twice.
  const upload=uploader(api);
  Object.assign(api.stats,{bytes:0,gpuBytes:0,instances:0,peakBytes:0});
  api.group.clear();api.live=false;
  for(const t of api.tiles){
    // Context loss has already invalidated every old GPU handle. Do not
    // dispatch Three's delete hooks into the newly created WebGL context.
    t.cancel?.();t.cancel=null;
    t.levels.length=0;
    t.pending=false;t.level=-1;
    bakeTile(api,upload,t);
  }
  upload.dispose();attachMegas(api);
}
function attachMegas(api){
  for(const tile of api.tiles){
    const [near,mid,far]=tile.levels;
    const bounds=new THREE.Box3();
    for(const m of far.children)bounds.union(m.geometry.boundingBox);
    tile.roof=bounds.max.y;
    if(!tile.mega||!api.game.lod?.mega)continue;
    tile.cancel=api.game.lod.mega(api.group,{near,mid,far,bounds,nearDistance:225,farDistance:850});
  }
}
function publishSurfaces(api){
  for(const [tag,positions] of Object.entries(api.surfaces)){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    api.game.physics?.addSurfaceMesh(g,new THREE.Matrix4(),{tag});
  }
  api.surfaces=null;
}

export default {
  name:'buildings',
  async init(game){
    const t0=performance.now(),group=new THREE.Group();
    group.name='Port Solana architecture';
    // The atmospheric shaft and the mechanical yoke read one azimuth.
    const api=game.buildings={game,group,aperture,tiles:[],footprints:[],gardens:[],skyGardens:[],skyBridges:[],transit:[],privatePads:[],vents:[],ruins:[],ruinVines:[],cafeSeats:[],surfaces:{},compact:true,stats:{bytes:0,peakBytes:0,gpuBytes:0,instances:0,lots:0}};
    game.loading.progress('buildings',.01,'Surveying city lots');
    if(!game.city?.lots?.length)return;
    const buckets=new Map(),plans=[],parking=game.city.parkingSpots?.length??0;
    const lastByStreet=new Map();
    for(const parent of game.city.lots)for(const lot of parent.parcels??[parent]){
      const p=parcel(game,lot);
      if(!p)continue;
      const prior=lastByStreet.get(lot.front.edge);
      if(prior&&prior.colour===p.colour)p.colour=0xefdebd;
      if(prior&&prior.brand===p.brand)p.brand=(p.brand+5)%16;
      lastByStreet.set(lot.front.edge,p);
      if(lot.label==='stadium'){p.mega=true;p.h=3200-p.baseY;}
      if(lot.label==='cruise')p.mega=true;
      plans.push(p);
    }
    link(plans,game.city);precinct(plans);terraceLinks(plans,game.city);
    api.districtBridges=game.city.skyBridges??[];
    api.bridgeEntrances=plans.filter(p=>p.arrival).map(({lot,arrival})=>({
      parcelId:lot.parcelId,bridgeId:arrival.id,floor:arrival.j+1,
      position:api.districtBridges[arrival.id][api.districtBridges[arrival.id].parcelIds[0]===lot.parcelId?'a':'b']
    }));
    const anchors=[];extra(api,anchors);
    for(const p of [...plans,...anchors])createTile(p,buckets);
    api.tiles=[...buckets.values()];api.materials=makeSurfaces(api);
    game.debug.addShot('bay_gold6',{pos:[1144,60,788],target:[137,685,-93],time:18.25});
    game.debug.addShot('bay_night6',{pos:[1384,34,776],target:[100,621,-123],time:19.98});
    game.debug.addShot('spire_flight6',{pos:[1825,300,-226],target:[183,556,-206],time:18.26});
    game.debug.addShot('root_eye6',{pos:[-152,3.65,582],target:[60,113,583],time:19.23});
    game.debug.addShot('root_km6',{pos:[-887,163,681],target:[108,235,583],time:18.25});
    game.debug.addShot('greenways_150',{pos:[-179,150,-143],target:[-357,6,-171],time:16.37});
    game.debug.addShot('lumen_float6',{pos:[826,13,436],target:[738,18,461],time:19.69});
    game.debug.addShot('bay_night7',{pos:[1384,34,776],target:[100,621,-123],time:19.98});
    game.debug.addShot('bay_gold7',{pos:[1144,60,788],target:[137,685,-93],time:18.25});
    game.debug.addShot('spire_flight7',{pos:[1825,300,-226],target:[183,556,-206],time:18.26});
    game.debug.addShot('spire_noon7',{pos:[203.6,3.65,-45.19],target:[183.4,9.43,-75.14],time:12.27});
    game.debug.addShot('spire_dusk7',{pos:[217.192,3.65,-248.793],target:[231.335,8.53,-240.056],time:19.36});
    game.debug.addShot('spire_night7',{pos:[214.6,3.65,88.3],target:[235,8.13,81.56],time:21.45});
    game.debug.addShot('lumen_quay7',{pos:[821,4.6,474],target:[783,8.3,453],time:19.27});
    game.debug.addShot('bay_skyline',{pos:[854,27,1017],target:[140,661,-188],time:18.28});
    game.debug.addShot('spires_300',{pos:[1515,300,-797],target:[102,590,-262],time:18.18});
    game.debug.addShot('diagrid_garden',{pos:[371,416,-214],target:[258,426,-240],time:17.91});
    game.debug.addShot('core_court',{pos:[-24,6.1,580],target:[77,42,589],time:19.29});
    game.debug.addShot('lumen_gardens',{pos:[813,13,510],target:[730,22,449],time:19.93});
    game.debug.addShot('terraces_150',{pos:[-559,150,-41],target:[-298,4,-207],time:17.67});
    game.debug.addShot('terraces_80',{pos:[-1.1,80,-501.5],target:[-399,18,-632],time:18.041});
    game.debug.addShot('court_avatar',{pos:[93,4.3,702],target:[108,32,594],time:19.22});
    game.debug.addShot('core_beach',{pos:[1162,3.494,-936],target:[108,1133,583],time:17.5});
    game.debug.addShot('core_flight',{pos:[2393,300,-1168],target:[147,1225,377],time:18.17});
    game.debug.addShot('core_gate',{pos:[4,3.65,587],target:[55,23,574],time:19.21});
    game.debug.addShot('spire_sunset',{pos:[1603,444,461],target:[168,660,-382],time:18.22});
    game.debug.addShot('high_walk',{pos:[346,116.7,-206],target:[312,113,-199],time:18.27});
    game.debug.addShot('terrace_walk',{pos:[-357,3.65,-121],target:[-240,7,-125],time:16.48});
    game.debug.addShot('skyliner',{pos:[1152,386,-1780],target:[503,177,-1144],time:17.35});
    game.debug.addShot('archive_night',{pos:[1108,3.65,-10],target:[1081,11.7,2],time:20.5});
    game.debug.addShot('lumen_habitat',{pos:[845,53,362],target:[642,24,383],time:19.3});
    game.debug.addShot('evening_shift',{pos:[511,365,12],target:[195,340,-326],time:19.4});
    game.debug.addShot('late_shift',{pos:[511,365,12],target:[195,340,-326],time:23.9});
    game.debug.addShot('aperture_axis',{pos:[875,2420,282],target:[108,2591,583],time:18.6});
    game.debug.addShot('skywalk_inside',{pos:[363.5,113.65,-568.5],target:[312,114,-586],time:17.2});
    game.debug.addShot('private_grove',{pos:[-1078,4.6,355],target:[-1055,4.7,377],time:17.91});
    game.debug.addShot('nacre_dock',{pos:[1306,464,-1359],target:[476,154,-1177],time:9.11});
    game.debug.addShot('gallery_walk',{pos:[-93,5.7,467],target:[-54,8,464],time:19.74});
    game.debug.addShot('core_approach_west',{pos:[-16,6.5,587],target:[90,51,583],time:18.86});
    game.debug.addShot('hotel_portrait',{pos:[1108,3.65,-10],target:[1081,11.7,2],time:9.5});
    game.debug.addShot('hotel_terrace',{pos:[1089,3.65,9],target:[1081,4.6,2],time:11});
    game.debug.addShot('district_art',{pos:[-72,3.65,471],target:[-56,5,459],time:9});
    game.debug.addShot('corner_stores',{pos:[-507,3.65,-1358],target:[-497,4.3,-1367],time:16.4});
    game.debug.addShot('egret_villa',{pos:[701,11,-48],target:[688,5,14],time:10});
    game.debug.addShot('arena_facade',{pos:[-28,5,607],target:[91,23,580],time:15});
    game.debug.addShot('cruise_berth',{pos:[738,21,-1163],target:[568,20,-1262],time:8});

    game.debug.addShot('tower_base',{pos:[204,3.65,-260],target:[234,15,-237],time:16.7});
    game.debug.addShot('cruise_night',{pos:[738,21,-1163],target:[568,20,-1262],time:20.5});
    game.debug.addShot('liner_deck',{pos:[660,70,-1140],target:[585,35,-1234],time:9});
    game.debug.addShot('quayside_portal',{pos:[609,26,-870],target:[518,17,-946],time:9});
    game.debug.addShot('bungalow',{pos:[-1062,3.65,357],target:[-1053,4,376],time:16.6});

    const upload=uploader(api);
    let last=t0;
    for(let i=0;i<api.tiles.length;i++){
      const t=api.tiles[i];
      bakeTile(api,upload,t);
      if(performance.now()-last>34){
        game.loading.progress('buildings',.04+.91*i/api.tiles.length,'Raising the skyline');
        await game.yieldFrame();last=performance.now();
      }
    }
    upload.dispose();attachMegas(api);
    api.sealed=true;publishSurfaces(api);
    game.renderer.domElement.addEventListener('webglcontextrestored',()=>rehydrate(api));
    for(const p of plans){
      const {x,z,w,d,rotY,baseY}=p;
      api.footprints.push({precinct:p.lot.precinct,lotId:p.lot.id,parcelId:p.lot.parcelId,use:p.lot.use??p.zone,zone:p.zone,x:p.lot.label==='stadium'?108:x,z,w,d,rotY,baseY,height:p.actual??p.h});
    }
    game.scene.add(group);
    Object.assign(api.stats,{lots:new Set(plans.map(p=>p.lot.id)).size,parcels:plans.length,shopfronts:plans.filter(p=>p.lot.use==='shopfront').length,
      duplexes:plans.filter(p=>p.lot.use==='duplex').length,rearParking:plans.reduce((v,p)=>v+(p.rearParking||0),0),
      tiles:api.tiles.length,spires:plans.filter(p=>p.spire).length,
      terraceProfiles:new Set(plans.filter(p=>p.lot.precinct==='terraces').map(p=>p.habitat.form)).size,
      gardenHills:plans.filter(p=>p.habitat?.hill?.owner).length,joinedHomes:plans.filter(p=>p.habitat?.hill).length,
      streetEntrances:api.transit.length,districtBridges:api.districtBridges.length,bridgeEntrances:api.bridgeEntrances.length,
      roofPorts:new Set(api.privatePads.filter(p=>!p.kind).map(p=>p.parcelId)).size,
      parking:(game.city.parkingSpots?.length??0)-parking,
      skyGardens:api.skyGardens.length,skyBridges:api.skyBridges.length,privatePads:api.privatePads.length,gardens:api.gardens.length,cafeSeats:api.cafeSeats.length,buildMs:Math.round(performance.now()-t0)});
    game.loading.progress('buildings',1,'Architecture ready');
  },
  lateUpdate(dt,g){const api=g.buildings;if(api?.sealed)stream(api,g.camera,dt);}
};
