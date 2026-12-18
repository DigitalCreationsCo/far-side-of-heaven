import * as T from 'three';
import {land} from './common.js';

export function registerShots(game,api){
  const {traffic,weapons,peds,meridian:m,air}=api,add=(name,shot)=>game.debug.addShot(name,shot);
  const spawn=(x,z,h=0)=>game.player?.respawn({x,y:land(game,x,z),z,heading:h});
  function reserve(x,z){
    const edge=game.city?.roads?.nearestLane(x,z)?.lane?.edge;
    for(const line of traffic.network.lanes.values())if(line.edge.id===edge)line.reserved=true;
  }
  add('traffic_intersection',{pos:[1112.7,6.28,50.5],target:[1100.3,2.95,68],time:7.82});
  add('crowd_sidewalk',{pos:[1088.12,3.47,-12],target:[1089.46,3.35,5],time:7.86});
  add('sunset_sidewalk',{pos:[1086.4,3.68,-18.6],target:[1088.4,3.27,5.3],time:18.35});
  add('explosion',{pos:[1104.5,3.1,5.5],target:[1099.5,3.65,14],time:18.32,setup(){
    api.previewExplosion=5.1;
    api.demoWreck=game.vehicles?.spawn('skimmer',{position:[1099,1.8,14],heading:.22,parked:true});
  }});
  for(let n=1;n<=5;n++)add('compliance_'+n,{
    pos:[null,[152,4.09,697.76],[131.93,3.54,695.71],[164.1,9.23,696.43],[151.46,10.67,699.32],[182.7,3.2,691.69]][n],
    target:[null,[147.6,4.17,692.95],[141.5,3.33,695.31],[149.75,6.68,694.58],[142.04,7.46,696.27],[158.3,9.5,694]][n],
    time:n===5?18.53:18.26,setup(){
      reserve(146,694);spawn(146,694,-2.565);m.review=true;m.setLevel(n);
    }
  });
  add('district_aerial',{pos:[354,150,694],target:[162,153,683],time:18.72,setup(){
    reserve(146,694);spawn(146,694,-2.565);m.review=true;m.setLevel(5);
  }});
  // The 150 m coastal view keeps the whole perimeter in frame. Street and
  // aerial cameras share the same centre and all nine actual diversions.
  const coastalSeal=()=>{
    reserve(1100,0);spawn(1100,0,Math.PI);m.review=true;m.setLevel(5);
  };
  add('district_seam',{pos:[1105.4,3.29,38.2],target:[1100.8,9.62,14.97],time:18.76,setup:coastalSeal});
  add('district_perimeter',{pos:[1320,150,56],target:[1100,52,0],time:18.92,setup:coastalSeal});
  add('dense_corridor',{pos:[1038,46,-653],target:[866,40,-641],time:18.34});
  add('core_murmuration',{pos:[798,255,834],target:[523,343,921],time:18.06,setup(){
    const a=api.activities;
    a.pageant=true;a.fixed=new T.Vector3(523,348,921);
    if(a.flock){
      a.flock.position.copy(a.fixed);a.flock.target.copy(a.fixed);a.flock.radius=146;a.flock.speed=43;a.flock.size=.226;
    }
  }});
  const fight={pos:[147.94,3.47,697.64],target:[143.1,3.09,694.41],time:18.42,setup(){
    if(!game.player||!game.characters||!game.vehicles)return;
    reserve(146,694);spawn(146,694.1,-2.62);m.review=true;
    // Only the scripted vignette reserves its approach. Returning pooled
    // traffic matters when jumping directly here from a different bookmark.
    const scene={x:142,z:694},inFrame=p=>Math.abs(p.z-scene.z)<6.5&&Math.abs(p.x-scene.x)<42;
    for(const s of traffic.network.spawns.near(scene,44))if(inFrame(s))s.line.reserved=true;
    for(const car of traffic.cars.slice())if(inFrame(car.vehicle.position))traffic.remove(car);
    const p=game.player,point=new T.Vector3(137,3.04,694.2);
    const cover=game.vehicles.spawn('hover_pod',{position:[138.16,1.83,693.98],heading:.3,parked:true});
    m.setLevel(1);p.character.heading=-1.57;p.character.setAim(true,point);weapons.select('rail');peds.flee(p.position,39);
    const rivals=[];
    for(let i=0;i<2;i++){
      const c=game.characters.create({role:'warden',seed:287+i});
      c.position.set(i?138.72:136.74,1.82,i?696.97:690.65);c.heading=1.57;c.equip(weapons.model('lance'));c.setAim(true,p.position);
      rivals.push(c);
    }
    api.demoCover={rivals,cover,target:point};let t=0,fire=.75;
    api.script=dt=>{
      t+=dt;
      for(const c of rivals)if(c.alive)api.encounters.animate(c,p.position,false);
      if(t>=fire){
        fire=t+.969;
        point.copy(cover.position).add(new T.Vector3(.14,1.09,-.21));weapons.fire(point);
        const to=p.position.clone();to.y+=1.16;
        weapons.npcFire(rivals[1],to,'lance');
        api.energyTime=t;
      }
      api.shotTime=t;
    };
  }};
  for(const k of ['energy_firefight','gunfight','gunfight_cover'])add(k,fight);
  add('drone_murmuration',{pos:[161,64,686],target:[112,86.1,684],time:17.43,setup(){
    const a=api.activities;a.pageant=false;a.fixed=new T.Vector3(112,83,684);
    if(a.flock){a.flock.position.copy(a.fixed);a.flock.target.copy(a.fixed)}
  }});
  const corridor=air.through.filter(e=>e.tier===80&&e.length>197).sort((a,b)=>{
    const cost=e=>Math.abs(e.points[0][0]-109)+Math.abs(e.points[0][2]+113);
    return cost(a)-cost(b);
  })[0]||air.through[0];
  if(!corridor)return;
  const start=new T.Vector3(),dir=new T.Vector3();
  air.point(corridor,corridor.length*.16,start,dir);
  const chase={pos:start.clone().addScaledVector(dir,-26).toArray(),target:start.toArray(),time:18.57,setup(){
    if(!game.vehicles||!game.player)return;
    const heading=Math.atan2(dir.x,dir.z);
    const v=game.vehicles.spawn('skimmer',{position:start.toArray(),airborne:true,heading,speed:19,color:0xf77433});
    v.flight?.follow(corridor,corridor.length*.16,23);
    air.target=v.position;m.review=true;m.setLevel(4);api.lead=v;
    const eye=new T.Vector3(),q=new T.Vector3(),up=new T.Vector3(0,1,0),mat=new T.Matrix4();
    api.script=dt=>{
      const h=v.heading,x=Math.sin(h),z=Math.cos(h);air.heading=h;
      if(!game.debug.pose||game.params.cam)return;
      eye.copy(v.position);eye.x+=x*11.98+z*5.91;eye.z+=z*11.98-x*5.91;eye.y+=3.31;
      q.copy(v.position);q.x-=x*6.8;q.z-=z*6.8;q.y+=2.1;
      game.debug.pose.position.copy(eye);game.debug.pose.quaternion.setFromRotationMatrix(mat.lookAt(eye,q,up));
    };
  }};
  for(const name of ['enforcer_chase','air_chase','police_chase'])add(name,chase);
}
