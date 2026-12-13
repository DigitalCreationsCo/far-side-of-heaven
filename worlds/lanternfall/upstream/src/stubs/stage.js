import * as T from 'three';
const v=(...args)=>new T.Vector3(...args);
const axis=(s)=>v(...s.split(',').map(Number));
const axisPreset=/^-?[.\d]+,-?[.\d]+,-?[.\d]+$/;
// Studio reflection cards are defined analytically in linear radiance.
function softbox(){
 const w=256,h=128,arr=new Float32Array(4*w*h);
 for(let i=0;i<w*h;i++){
   const y=(i/w|0)/h,x=(i%w)/w;
   const bright=(((x>.56&&x<.72)||(x>.014&&x<.05))&&y>.52&&y<.81)?2.1:0;
   const fill=.1*Math.pow(y,4)+.04*Math.exp(-Math.pow((y-.46)*15,2));
   arr.set([fill+bright,fill*1.24+bright,fill*1.8+bright,1],i*4);
 }
 const env=new T.DataTexture(arr,w,h,T.RGBAFormat,T.FloatType);
 env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true;return env;
}
function subject(m,role,name){
 const opts={};
 if (role==='hollow'||role==='warden'){
   const ships=m[role].ships;
   if(name.startsWith('escort'))return ships.escorts[Number(name.match(/\d+/)?.[0]||0)];
   if(name.startsWith('frigate'))return ships.frigates[Number(name.match(/\d+/)?.[0]||0)];
   return ships[name|| (role==='warden'?'carrier':'flagship')];
 }
 if(name.toLowerCase().includes('missile'))return m.fighters.makeMissile(opts);
 if(name.toLowerCase().includes('hollow')||name==='enemy')return m.fighters.makeHollow(opts);
 return m.fighters.makeWarden(opts);
}
const presets={front:[.38,.24,-1],side:[1,.17,-.08],top:[.015,1,.04],belly:[.34,-.86,.4],aft:[.32,.28,1],rear:[.32,.28,1],bottom:[.02,-1,.03],bow:[.18,.1,-1],stern:[.18,.15,1]};
function positionShip(ship,cam,preset,settings) {
 ship.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(ship),size=box.getSize(v()),center=box.getCenter(v());
 const r=size.length()/2, anchors=ship.userData?.anchors||{}, cap=r>75;
 const engine=/engine|exhaust|nozzle/.test(preset);
 const close=/close|canopy|cockpit|^2m$|hull|engine|nozzle|exhaust|turret/.test(preset);
 const medium=/medium|^20m$/.test(preset);
 let target=center.clone(),dir=v(...(presets[preset]||[.72,.52,.93])).normalize();
 const distance=Number(settings.distance||(close?2:medium?20:0));
 const point=engine?(anchors.engines?.[0]||anchors.nozzle):!cap?anchors.cockpit:anchors.turrets?.[0];
 if (distance) {
   if(point?.isVector3)target.copy(ship.localToWorld(point.clone()));
   else if (point?.isObject3D)point.getWorldPosition(target);
   if (cap && !engine) {
     const ray=new T.Raycaster();
     const aim=center.clone().add(v(.02*size.x,0,.11*size.z));
     dir.set(.72,.83,.31).normalize();
     ray.set(aim.clone().addScaledVector(dir,2*r),dir.clone().negate());
     const hit=ray.intersectObject(ship,true).find(h=>h.object.isMesh && h.object.visible && !h.object.material?.transparent);
     if(hit)target.copy(hit.point);
   } else if(engine)dir.set(-.39,.23,1).normalize();
   else if(!cap)dir.set(.95,.45,-.5).normalize();
 }
 if(settings.target)target.copy(axis(settings.target));
 if(settings.dir)dir.copy(axis(settings.dir)).normalize();
 const halfFov=Math.atan(Math.tan(cam.fov*Math.PI/360)*Math.min(1,cam.aspect));
 const d=distance||((r||10)*1.04/Math.sin(halfFov));
 cam.position.copy(target).addScaledVector(dir,d);cam.lookAt(target);
 return {size,center,r};
}
export async function createFilm(p){
 const {scenes:s,cameras:c,renderer,modules:m,drawPasses,role,camera,object,cfg}=p;
 const studio=['fighters','hollow','warden'].includes(role);
 const isWorld=['sky','planets','atmosphere','vfx'].includes(role);
 const cam=c.near;
 if(['sky','vfx','atmosphere'].includes(role)||studio){m.planets.far.visible=false;}
 if(studio) m.sky.far.visible=false;
 const sun=m.sky.sunDir?.clone?.().normalize()||v(.44,.88,.2);
 if(studio)sun.set(.56,.73,-.38).normalize();
 const lights=[];
 for(const scene of [s.near,s.far]) {
   const key=new T.DirectionalLight(0xffefd8,4.4);key.position.copy(sun).multiplyScalar(60);
   scene.add(new T.HemisphereLight(0xb3dcff,0x8b6362,.85),key,key.target);
   lights.push(key);
 }
 const ring=m.planets.near.rings(v()),terrain=m.planets.near.volcanoTerrain(v());
 if(ring?.isObject3D)s.near.add(ring);
 if(terrain?.isObject3D)s.near.add(terrain);
 const hero=isWorld ? null : subject(m,role,object);
 if(hero)s.near.add(hero);
 if(studio) {
   if(!hero)throw Error('No studio subject: '+role+' '+object);
   const rim=new T.DirectionalLight(0x8abaff,3.2);rim.position.set(-6,1.4,6);s.near.add(rim);
   s.near.environment=softbox();
   s.near.background=new T.Color(0x111b2a);
   renderer.setClearColor(0x111b2a);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
   hero.traverse(obj=>{if(obj.isMesh&&!obj.material?.transparent){obj.castShadow=true;obj.receiveShadow=true;}});
   lights[0].castShadow=true;lights[0].shadow.mapSize.setScalar(cfg.quality==='final'?4096:2048);
 }
 if(role==='vfx') m.vfx.setEvents(cfg.events||[{type:'explosion',t0:0,pos:v(0,0,-42),size:12,duration:3}]);
 return {hero,cues:[],events:[],render(t,preset=camera){
   const kind=preset||'full';
   cam.fov=Number(cfg.fov||(studio?42:55));cam.near=studio?.01:.04;
   if(hero) {
     if(studio)m[role].update?.(t);
     const set=hero.userData.set||{};
     set.wings?.(Number(cfg.wings??1));set.throttle?.(Number(cfg.throttle??.75));
     set.bayDoors?.(Number(cfg.doors??0));set.radiatorHeat?.(Number(cfg.heat??.85));
     set.breakup?.(Number(cfg.breakup??0));set.damage?.(Number(cfg.damage??0));
     if(studio){
      const {r,center}=positionShip(hero,cam,kind,cfg);
      const key=lights[0];key.position.copy(center).addScaledVector(sun,2*r);key.target.position.copy(center);
      Object.assign(key.shadow.camera,{left:-r,right:r,bottom:-r,top:r,near:.02,far:4*r});key.shadow.camera.updateProjectionMatrix();
      key.shadow.bias=-.00007;key.shadow.normalBias=r*.00012;
     } else {
       hero.rotation.set(0,.31,-.54);hero.position.set(0,0,-155*t);cam.position.copy(hero.position).add(v(9,7,26));cam.lookAt(hero.position);
     }
   } else {
     let y=t<5||t>=41?6:t<11?200:t<14?270000:t<16?2000:t<20?14:t<27?Math.max(14,Math.pow((t-20)/7,3)*350000):350000;
     if(['ocean','orbit','giant'].includes(kind))y=350000;
     if(kind==='sea'||kind==='coast')y=15;
     if(kind==='storm'||kind==='clouds')y=2600;
     if(kind==='volcano')y=200;
     if(role==='vfx'||role==='sky')y=0;
     const z=role==='vfx'||role==='sky'?0:t<5||t>=41?-155*(t>=41?t-48:t):t<11?-380*(t-5):-300*(t-16);
     cam.position.set(0,Number(cfg.altitude??y),z);
     const gaze=kind==='sun'?sun:kind==='zenith'?v(0,.999,-.02):v(0,y>150000?-.5:y>20?-.13:0,-1);
     cam.lookAt(cam.position.clone().add(gaze));
   }
   const [pos,look,fovy]=String(kind).split(':');
   if(axisPreset.test(pos)&&look){cam.position.copy(axis(pos));cam.lookAt(axis(look));if(fovy)cam.fov=Number(fovy);}
   if(cfg.eye)cam.position.copy(axis(cfg.eye));
   if(cfg.target)cam.lookAt(axis(cfg.target));
   cam.updateProjectionMatrix();cam.updateMatrixWorld();
   c.far.position.set(0,0,0);c.far.quaternion.copy(cam.quaternion);c.far.fov=cam.fov;c.far.updateProjectionMatrix();
   if(!studio) {
     m.planets.update(t,cam.position,['volcano','ocean','rings'].includes(kind)?kind:undefined);
     m.atmosphere.setState({t,altitude:cam.position.y,cameraPos:cam.position,sunDir:sun,storm:Number(cfg.storm??(t>=14&&t<16?1:0)),lightningSeed:73193});
     if(role!=='atmosphere'&&!(t>=11&&t<41))m.atmosphere.near.visible=false;
     if(role==='vfx'||role==='atmosphere'||role==='sky'){if(ring)ring.visible=false;if(terrain)terrain.visible=false;}
     m.vfx.update(t,cam);m.sky.setFold(Number(cfg.fold??0),new T.Vector2(.5,.5));
   } else {if(ring)ring.visible=false;if(terrain)terrain.visible=false;}
   drawPasses();
 }};
}