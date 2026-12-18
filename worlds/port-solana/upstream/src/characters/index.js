import {socialState,streetLife} from './social.js';
import {followCorridor} from './occlusion.js';
import {projection,futureShots} from './presence.js';
import {robotFactory} from './robots.js';
import {createCrowd,nearStart,nearEnd} from './crowd.js';
import {wardrobe} from './surface.js';
import * as T from 'three';
import {person,model,tailoredGeometry} from './body.js';
import {takeResident} from './wardrobe.js';
import {step,animate,play} from './motion.js';
import {createPlayer} from './player.js';
import {maskGeometry,detailLevel,isTemplate} from './appearance.js';

function character(api,game,o) {
  const object=new T.Group(),position=object.position;
  const body=person(game,o),scale=body.height/1.797;
  object.name=body.hero?'Inés Duarte':body.synthetic?'Meridian '+body.variant+' '+body.seed:'Resident '+body.seed;
  object.scale.setScalar(scale);
  if(o.position?.isVector3)position.copy(o.position);
  else if(o.position)position.fromArray(o.position);
  const c={
    object,position,scale,body,social:socialState(body,o.activity),role:o.role||'ped',health:100,alive:true,velocity:new T.Vector3(),seat:0,vehicle:null,
    idlePose:body.hero||body.synthetic?'relaxed':o.idlePose??['pocket','fold','phone','lean','relaxed','relaxed'][Math.abs(body.seed)%6],
    phase:0,run:0,walk:0,stride:1.4,speed:0,move:new T.Vector3(),age:body.age,clock:body.random()*16,timer:0,action:'idle',combo:0,
    grounded:true,lastFloor:position.y,land:0,aim:false,look:null,rag:null,sitting:0,progress:0,
    get heading(){return object.rotation.y;},set heading(h){object.rotation.y=h;},
    setMove(dx,dz,speed=0){this.move.set(dx,0,dz).normalize().multiplyScalar(speed);},
    setLook(target){this.look=Array.isArray(target)?new T.Vector3(...target):target;},
    setAim(enabled,target){this.aim=enabled;this.setLook(enabled?target||null:null);},
    play(action){
      play(this,action);
      const on=action==='talkPhone';
      this.phone.scale.setScalar(on?1:.0001);
      this.phone.position.x=on?-.092:0;
    },
    ragdoll(impulse){
      this.play('die');
      const v=impulse?.isVector3?impulse:Array.isArray(impulse)?new T.Vector3(...impulse):this.velocity;
      const hip=position.clone(),shoulder=position.clone();
      hip.y+=.91*scale;shoulder.y+=1.414*scale;
      const drift=v.clone().clampLength(0,9);
      const prev=hip.clone().addScaledVector(drift,-1/60);
      const last=shoulder.clone().addScaledVector(drift,-1/60);
      last.x+=.023*Math.sin(c.heading);last.z+=.023*Math.cos(c.heading);
      this.rag={hip,shoulder,prev,last,accum:0,time:0,tilt:0,swing:0,floor:position.y};
      this.walk=this.run=this.speed=0;this.velocity.set(0,0,0);
    },
    equip(model){
      this.held?.removeFromParent();
      this.held=model;
      if(model)this.grip.add(model);
    },
    remove(){
      const i=api.peds.indexOf(this);
      if(i<0)return;
      api.peds.splice(i,1);object.removeFromParent();game.physics.removeDynamic(this);
      // The shared wardrobe may still be worn by a second walker.
      if(!isTemplate(this.rig.mesh.geometry)){
        this.rig.mesh.geometry.dispose();
        if(this.fineGeometry)(this.fineGeometry===this.rig.mesh.geometry?this.streetGeometry:this.fineGeometry).dispose();
      }
      this.rig.skeleton.dispose();
    }
  };
  c.heading=o.heading||0;
  // Streaming hints select the initial mesh, never cap the quality of
  // a human once the camera reaches them. Keep both meshes on one rig.
  const full=!body.synthetic||o.lod!==1;
  c.nearPortrait=full&&!body.synthetic&&!body.hero;
  const prepared=full?takeResident(game,o,body):null;
  c.rig=model(body,api.material,full?1:0,prepared?.fine);
  c.phone=c.rig.map.handset;
  c.phone.rotation.set(-.28,.14,-.035);
  c.play('idle');
  c.farAllowed=!body.hero&&o.lod!==0&&c.role==='ped';
  maskGeometry(c.rig.mesh.geometry);
  if(full){
    // Same bind pose, joint order and material. A swap never allocates a
    // skeleton or uploads another set of bone matrices in the frame loop.
    c.fineGeometry=c.rig.mesh.geometry;
    c.streetGeometry=maskGeometry(prepared?.street??tailoredGeometry(person(game,o),0,c.rig));
    if(o.lod===1)c.rig.mesh.geometry=c.streetGeometry;
  }
  object.add(c.rig.mesh);
  c.grip=new T.Group(); c.grip.position.set(.015,-.055,.018);c.grip.rotation.x=Math.PI/2;
  c.rig.map['hand-1'].add(c.grip);
  animate(c,game,false);
  api.peds.push(c);game.scene.add(object);
  game.physics.addDynamic(c,{type:'ped',radius:.34,getAABB(out){
    out.min.set(position.x-.26,position.y,position.z-.26);
    out.max.set(position.x+.26,position.y+(c.alive?c.body.height:.28),position.z+.26);return out;
  }});
  return c;
}

function bookmarks(game,{x,y,z}) {
  game.debug.addShot('character_closeup',{pos:[x-.242,y+1.548,z+.607],target:[x,y+1.497,z+.024]});
  game.debug.addShot('character_portrait',{pos:[x+.465,y+1.565,z+.929],target:[x,y+1.555,z+.044],time:8.4,
    setup(){game.camera.fov=25;game.camera.updateProjectionMatrix();game.player.character.setLook(new T.Vector3(x+.22,y+1.585,z+1));}});
  game.debug.addShot('character_full',{pos:[x+.98,y+1.23,z+3.08],target:[x,y+.88,z],time:8.4,
    setup(){game.camera.fov=35;game.camera.updateProjectionMatrix();}});
  game.debug.addShot('crowd_sidewalk',{pos:[x+.77,y+1.51,z-5],target:[x-.3,y+1.26,z+8],setup(){
    for(let i=0;i<12;i++){
      const c=game.characters.create({seed:379+i,lod:i<4?0:1});
      c.position.set(x+(i%2?1.03:-.79),y,z+i*1.53+.55);c.heading=i%3?Math.PI:0;
      c.phase=i/12;c.walk=1;
    }
  }});
}

export default {
  name:'characters',
  async init(game) {
    game.loading.progress('characters',.1,'Tailoring residents');
    const api=game.characters={
      peds:[],create(o={}){return character(api,game,o);},
      material:wardrobe(game),
      crowd:createCrowd(game), corridor:followCorridor(game), frame:0
    };
    const base=game.city?.spawns?.player||{x:1089.5,y:1.95,z:0,heading:0};
    const [x,z]=game.params.spawn||[base.x,base.z],y=game.physics.groundAt(x,z,base.y+1.5)?.y??base.y;
    const spawn={x,y,z,heading:base.heading};
    const c=api.create({role:'player',seed:117});
    api.control=createPlayer(game,c,spawn);
    robotFactory(game,api);projection(game,api);api.life=streetLife(game,api);
    // Permanent plaza attendants are built during loading and share the
    // residents' LOD path. They stay clear of the avenue and the stair apron.
    if(game.city?.districtAt&&game.city?.pads){
      const ground=(x,z)=>game.physics.groundAt(x,z,9)?.y??game.city.groundHeight(x,z);
      for(const [i,variant] of ['service','companion'].entries()){
        const x=101+14*i,z=680;
        const c=api.create({role:'android',variant,position:[x,ground(x,z),z],seed:981+i,heading:i?-.69:.69,lod:0});
        c.play(i?'arSwipe':'idle');
      }
      for(const [i,type] of ['service','carrier'].entries()){
        const x=98+20*i,z=681;
        const bot=api.createRobot({type,position:[x,ground(x,z),z],seed:31+i});
        bot.patrol={x,z,radius:i?3.9:2.69,phase:i*Math.PI};
      }
    }
    bookmarks(game,spawn);futureShots(game,spawn);
    await api.crowd.init();
    if(game.params.vehicle&&game.vehicles){
      const v=game.vehicles.spawn(game.params.vehicle,{position:[x,y,z],heading:spawn.heading});
      if(v)game.player.enterVehicle(v,true);
    }
    game.loading.progress('characters',1,'Residents ready');
  },
  update(dt,game) {
    const api=game.characters;
    api.control(dt);
    if(game.state==='playing'&&!game.debug.photo)step(game.player.character,dt,game);
    api.camera.update(dt);
  },
  lateUpdate(dt,game) {
    if(game.state!=='playing'||game.debug.photo)return;
    const api=game.characters;
    api.avatar.update(dt);
    for(const bot of api.robots)bot.update(dt);
    api.corridor.begin();api.life?.(dt);
    api.frame++;
    // Keep the detailed silhouette when a telephoto lens makes a distant
    // pedestrian occupy as much of the screen as a nearby walker.
    const zoom=1-T.MathUtils.smoothstep(game.camera.fov,14,46);
    const range=nearStart-7*T.MathUtils.smoothstep(api.peds.length,45,85);
    api.baseRange=api.baseRange===undefined?range:T.MathUtils.damp(api.baseRange,range,2.5,dt);
    api.range=api.baseRange+17*zoom;
    api.crowd.begin(dt);
    for(let i=0;i<api.peds.length;i++) {
      const c=api.peds[i];
      if(c!==game.player.character)step(c,dt,game);
      const d2=c.position.distanceToSquared(game.camera.position);
      const far=c.farAllowed&&!c.vehicle&&c.alive&&!c.held&&c.action==='idle';
      const farWeight=far?T.MathUtils.smoothstep(Math.sqrt(d2),api.range,api.range+nearEnd-nearStart):0;
      const fade=c.viewFade=api.corridor.fade(c);
      if(c.display||c.social?.swipe||c.action==='arSwipe'||c.action==='holoCall')api.callDisplay(c,fade,d2);
      if(c.cup||c.action==='sit')api.serveCup?.(c,fade,d2);
      // The atlas keeps the bottom interval of the engine dither, the
      // skinned figure the top. The gap between them hides both together.
      const atlasWeight=farWeight*(1-fade),coverage=atlasWeight+fade;
      if(atlasWeight>0&&c.object.visible)api.crowd.draw(c,atlasWeight);
      const mesh=c.rig.mesh;
      const eyeHeight=1.57*c.scale-(c.action==='sit'?.39:0),dy=game.camera.position.y-c.position.y;
      const height=T.MathUtils.clamp(dy,0,eyeHeight);
      detailLevel(c,d2+height*(height-2*dy),coverage);
      c.coverage=coverage;
      if(farWeight===1||fade===1) {
        if(mesh.parent)mesh.removeFromParent();
        continue;
      }
      if(!mesh.parent){c.object.add(mesh);c.poseDirty=true;}
      mesh.castShadow=d2<17**2&&!c.vehicle;
      if(c.poseDirty||d2<10**2||((api.frame+i)&(d2>36**2?3:1))===0){
        animate(c,game,d2<9**2);
        c.poseDirty=false;
      }
    }
    api.crowd.finish();
    api.lighting(api);
  }
};
