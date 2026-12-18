// Absolute positions in metres. Owner shots registered later can replace any bookmark.
export function standardShots(game) {
  const future={
    sky_lanes_dusk:[[720,312,-480],[158,220,-204],18.61],
    core_approach:[[850,310,-866],[108,1370,583],15.1,'cloudy'],
    heritage_quarter_night:[[1101.6,3.3,-68.7],[1087,7.8,-41],21.6],
    spires_skybridge:[[370,335,-408],[116,219,-261],15.55],
    lumen_bay_night:[[855,37,-337],[197,72,-152],20.3],
    orbital_port_launch:[[480,83,-838],[123,150,-1242],6.85],
    drone_murmuration:[[259,190,379],[108,187,561],17.45],
    terraces_street:[[-357,3.5,-121],[-240,13,-125],16.6],
    holo_market_night:[[-484,4.2,359],[-456,6.4,345],21.4],
    maglev_spine:[[-697,61,104],[-700,44,-114],16.8],
    flying_car_closeup:[[1098,7.1,5],[1095,6.5,0],17.3],
    android_closeup:[[1089.5,3.45,2.1],[1089.5,3.4,0],15.15],
    citizen_closeup:[[1089.5,3.45,2.1],[1089.5,3.4,0],17.8],
    enforcer_chase:[[528,153,-482],[239,150,-291],18.99],
    bioluminescent_beach:[[1231,3.1,12],[1130,9,-73],21.6],
    ring_sky_night:[[1280,9,4],[160,740,-780],22.8],
    storm_lattice:[[809,164,32],[184,338,-309],18.9,"storm"],
    groves_pad:[[-1085,19,358],[-1000,10,355],8.2]
  };
  for(const [key,[pos,target,time,weather]] of Object.entries(future))
    game.debug.addShot(key,{pos,target,time,weather});
  // Private touchdown sites move with the seeded parcel plan. Fly in
  // over the road looking towards a real pad, with the home behind it.
  const padShot=game.debug.shots.get('groves_pad');
  padShot.setup=()=>{
    const pads=game.city?.pads;
    if(!pads)return;
    let best,score=Infinity;
    for(const p of pads){
      if(p.kind!=='private')continue;
      const d=(p.x+1085)**2+(p.z-358)**2;
      if(d<score){score=d;best=p}
    }
    if(!best)return;
    const {x,y,z,heading}=best,dx=Math.sin(heading),dz=Math.cos(heading);
    padShot.pos=[x+dx*10-dz*5,y+5.4,z+dz*10+dx*5];
    padShot.target=[x-dx*2,y+1.1,z-dz*2]
  };
  // Legacy positions still double as references for the ground-level gate.
  const table = {
    beach_drive:[[1095,3.5,-30],[1097,4,32]],
    beach_sand:[[1231,3.1,12],[1130,9,-73]],
    deco_neon_night:[[1100.25,4.34,-24],[1084,7.5,9],21.4],
    downtown_street:[[217,3.5,-160],[213,13,-275]],
    downtown_aerial:[[565,201,62],[218,74,-314]],
    skyline_from_bay:[[800,6.5,-196],[277,64,-321]],
    marina:[[562,4,32],[463,14,-120]],
    las_palmas_street:[[-357,3.5,-121],[-240,4,-125]],
    midtown_murals:[[-484,3.65,359],[-457,5,350]],
    port_cranes:[[573,44,-904],[200,25,-1300],7.1],
    suburb_street:[[-1085,3.5,358],[-1000,4,355]],
    highway:[[-697,13,87],[-697,12,-91]],
    causeway_sunset:[[736,16.8,-504],[389,15,-500],18.3],
    rain_street_night:[[1100,3.6,44],[1088,5,-26],21.2,'rain'],
    car_closeup:[[1098,3.1,5],[1095,2.5,0]],
    character_closeup:[[1089.5,3.45,2.1],[1089.5,3.4,0]],
    crowd_sidewalk:[[1088.6,3.65,-16],[1091,3.5,17]],
    traffic_intersection:[[1113,7,45],[1103,3,68]]
  };
  const anchors={
    beach_drive:[1089.5,0],beach_sand:[1192,46],downtown:[213,-250],marina:[468,-102],
    las_palmas:[-324,-125],midtown:[-105,470],port:[315,-1000],suburb:[-1145,0],
    highway:[-700,0],north_causeway:[700,-500]
  };
  for(const [key,[pos,target,time,weather]] of Object.entries(table)){
    const anchor=key==='causeway_sunset'?'north_causeway':key==='skyline_from_bay'?'downtown':
      Object.keys(anchors).find(id=>key.startsWith(id))||'beach_drive';
    game.debug.addShot(key,{pos,target,time,weather,anchor,origin:anchors[anchor]})
  }
}
// Register the three shared compositions after the owners have finished.
// Their setup functions still run, so the drone simulation and the launch
// vehicle are the same ones used in free flight. Leave life_launch intact.
function frameMeridian(g){
  const shots=g.debug.shots;
  const lens=fov=>{g.camera.fov=fov;g.camera.updateProjectionMatrix()};
  const drone=shots.get('drone_murmuration');
  const center=[696,116,-281];
  shots.set('drone_murmuration',{...drone,pos:[609,125,-249],target:center,time:17.82,async setup(){
    await drone?.setup?.(g);
    lens(72);
    const a=g.gameplay?.activities;
    if(!a?.flock)return;
    a.fixed=new g.THREE.Vector3(...center);
    a.flock.position.copy(a.fixed);a.flock.target.copy(a.fixed)
  }});
  const launch=shots.get('orbital_port_launch');
  const port={...launch,async setup(){
    await launch?.setup?.(g);
    lens(76);
    const pad=g.gameplay?.life?.feature;
    if(pad?.kind!=='launch')return;
    if(g.gameplay.life.launcher){
      // Activate the 82 m clipper within the normal site streaming range.
      // Once its real launch event exists, cut out to the offshore gantry
      // view. The gameplay owner continues to advance the vehicle and plume.
      lens(44);
      port.pos=[pad.x-32,pad.y+23,pad.z-57];
      port.target=[pad.x,pad.y+59,pad.z];
      if(g.params.cam)return;
      const off=g.onBeforeRender(()=>{
        if(!g.gameplay.life.active.has(pad))return;
        const c=g.camera,d=g.debug.pose;
        c.position.set(pad.x-95,pad.y+28,pad.z-159);
        c.lookAt(...port.target);
        d.position.copy(c.position);d.quaternion.copy(c.quaternion);
        g.render.composer.reset();off()
      });
      return
    }
    // Approach from the inland side of the pad. The 1 km liner runs along
    // the Z axis at X 661. A slight angle separates its bow from the shuttle.
    port.pos=[pad.x-49,pad.y+10.5,pad.z+19];
    port.target=[pad.x+1,pad.y+25,pad.z-6]
  }};
  shots.set('orbital_port_launch',port);
  const ring=shots.get('ring_sky_night');
  shots.set('ring_sky_night',{...ring,pos:[1231,3.86,-142],target:[1231,54,-42],time:20.34,
    async setup(){
      await ring?.setup?.(g);
      // The default maintenance job follows the player. Give it a
      // distant job so the drones cannot hide the ring from this beach.
      const a=g.gameplay?.activities;
      if(a?.flock){
        a.fixed=new g.THREE.Vector3(108,117,684);
        a.flock.position.copy(a.fixed);a.flock.target.copy(a.fixed)
      }
      lens(84)
    }})
}
export async function setView(g) {
  frameMeridian(g);
  const {params:p,camera:c,debug:d}=g;
  const shot=d.shots.get(p.shot);
  if(p.shot&&!shot)g.fail('shot',new Error('Unknown shot '+p.shot));
  for(const s of d.shots.values()){
    if(!s.anchor)continue;
    const at=g.city?.landmarks?.find(l=>l.id===s.anchor);
    if(at)for(const pt of [s.pos,s.target]){pt[0]+=at.x-s.origin[0];pt[2]+=at.z-s.origin[1]}
  }
  if(shot){
    if(!p.has('time')&&shot.time!=null){g.time.hours=p.time=shot.time;g.env?.setTime?.(p.time)}
    if(!p.has('weather')&&shot.weather){p.weather=shot.weather;g.env?.setWeather?.(p.weather,0)}
    await shot.setup?.(g);
  }
  const view=p.cam||[...(shot||d.shots.get('beach_drive')).pos,...(shot||d.shots.get('beach_drive')).target];
  c.position.fromArray(view);c.lookAt(...view.slice(3));c.updateMatrixWorld();
  d.fixed=!!(p.cam||shot);d.pose={position:c.position.clone(),quaternion:c.quaternion.clone()};
  if(d.fixed)g.time.paused=true;
}
