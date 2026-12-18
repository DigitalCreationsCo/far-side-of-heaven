import {Vector3,Object3D} from 'three';
import {flightView} from './chase.js';
import {exhaust} from './exhaust.js';
import {contacts} from './contacts.js';
import {skyFleet,types,legacyAlias} from './airframes.js';
import {createVehicle,accessories} from './vehicle.js';
import {flyby} from './flyby.js';
import {fly} from './flight.js';
import {trains} from './rail.js';
import {fleetRenderer} from './render.js';

export default {
  name:'vehicles',
  async init(game){
    game.loading.progress('vehicles',0,'Assembling airframes');
    const list=[],renderer=fleetRenderer(game),effects=exhaust(game);
    let next=0;
    const api=game.vehicles={list,chase:flightView(game,list),types,stats:renderer.stats,trains:[],pods:[],
      flyby(){return flyby(game,api)},
      spawn(type,options={}){
        const spec=skyFleet[type]||skyFleet[legacyAlias[type]]||skyFleet.family_pod;
        const car=createVehicle(game,spec,options,++next);
        if(spec.type==='hauler'){
          car.releasePod=()=>{
            if(!car.cargoAttached||car.destroyed||car.flight.agl>.81||car.speed>1.2||api.pods.length>=128)return null;
            const object=new Object3D();
            object.position.copy(car.position);object.position.y=car.flight.floor-.267;
            object.rotation.y=car.heading;object.updateMatrix();
            const pod={object,position:object.position,heading:car.heading,spec,lights:{},doors:[0,0],color:car.color.clone(),
              id:car.id,health:car.health,variation:car.variation,phase:0,steering:0,speed:0,dent:new Vector3(),crush:0};
            api.pods.push(pod);car.cargoAttached=false;
            return pod;
          };
          car.attachPod=pod=>{
            const i=api.pods.indexOf(pod);
            if(i<0||car.cargoAttached||car.destroyed||car.speed>1.2||car.flight.agl>.81)return false;
            if(Math.hypot(car.position.x-pod.position.x,car.position.z-pod.position.z)>.51||
              Math.abs(car.position.y-pod.position.y)>1.1||Math.cos(car.heading-pod.heading)<.98)return false;
            api.pods.splice(i,1);car.cargoAttached=true;return true;
          };
        }
        car.spawnY=car.position.y;
        game.scene.add(car.object);list.push(car);return car;
      },
      remove(car){
        const i=list.indexOf(car);if(i===-1||car.spec.rail)return;
        if(car.flight?.edge)car.flight.manual();
        list.splice(i,1);car.object.removeFromParent();game.physics?.removeDynamic(car);
        if(car.driver?.vehicle===car)car.driver.vehicle=null;
        for(const p of car.passengers)if(p?.vehicle===car)p.vehicle=null;
      },
      render(){renderer.draw(list,api.pods);effects(renderer.sorted,renderer.stats,renderer.distant,renderer.frustum)}
    };
    game.debug?.addShot('flying_car_closeup',{time:17.8,pos:[698.21,83.67,51.98],target:[694.15,81.25,49],
      setup(){
        const hero=api.spawn('skimmer',{position:[694.15,80.36,49],heading:-.076,color:0xe86928,airborne:true,seed:27});
        game.player?.enterVehicle?.(hero,true);hero.doorTimer[0]=0;
      }});
    game.debug?.addShot('vehicle_downwash',{time:16.4,pos:[730.32,4.41,-177.22],target:[724,1.57,-172],
      setup(){api.spawn('skimmer',{position:[724,1.14,-172],heading:-.117,color:0xdd6a35,airborne:true,seed:53})}});
    const at=new Vector3(),from=new Vector3();
    game.debug?.addShot('maglev_spine',{time:17.53,pos:[-697,16.1,-13],target:[-704,13,-31],
      setup(){
        const train=api.trains[0];if(!train)return;
        train.distance=train.line.length*.418;train.update(0);
        game.onBeforeRender(()=>{
          if(!game.debug.fixed||game.debug.freecam||game.params?.cam)return;
          const lead=train.cars[0],pose=game.debug.pose;
          from.set(6.84,4.4,14.9).applyQuaternion(lead.quaternion).add(lead.position);
          at.set(0,1.55,.93).applyQuaternion(lead.quaternion).add(lead.position);
          game.camera.position.copy(from);game.camera.lookAt(at);
          pose.position.copy(from);pose.quaternion.copy(game.camera.quaternion);
        });
      }});
    let i=0;
    const specs=Object.values(skyFleet);
    for(const spec of specs){
      renderer.prepare(spec);
      game.loading.progress('vehicles',++i/specs.length,spec.name);
      await game.yieldFrame();
    }
    renderer.finishBaking();
    api.trains=trains(game,api.spawn);
    game.loading.progress('vehicles',1,'Air traffic ready');
  },
  update(dt,game){
    if(!(dt>0)||game.state==='paused'||game.state==='map'||game.debug?.photo)return;
    for(const service of game.vehicles.trains)service.update(dt);
    for(const v of game.vehicles.list){
      if(v.spec.rail||v.directed)continue;
      const asleep=v.parked&&!v.playerControlled&&!v.controls.throttle&&!v.controls.lift;
      if(asleep&&(v.health>=365||v.destroyed)&&!v.doors[0]&&!v.doors[1]&&!v.doors[2]&&!v.doorTimer[2]&&!v.doorTimer[0]&&!v.doorTimer[1])continue;
      accessories(game,v,dt);
      if(asleep)continue;
      v.damageTimer=Math.max(0,v.damageTimer-dt);
      const dist=v.playerControlled?0:game.camera.position.distanceToSquared(v.position);
      v.accum+=dt;
      let elapsed=v.accum;
      // Decouple far simulation scheduling from the render rate. Carry the
      // balance into draw extrapolation instead of waking every agent at once.
      if(dist>35**2){
        const hz=dist>132**2?19:dist>68**2?31:55;
        v.stepPhase+=Math.min(dt,.023)*hz;
        if(v.stepPhase<1&&v.accum<.13)continue;
        v.stepPhase-=Math.floor(v.stepPhase);
        elapsed=Math.min(v.accum,Math.max(1/hz+.014,v.accum-.08));
      }
      v.accum-=elapsed;
      const steps=Math.max(1,Math.ceil(elapsed*Math.max(17,v.speed/(v.spec.drone?.74:2.1))));
      for(let i=0;i<steps&&!v.parked;i++){
        fly(game,v,elapsed/steps);contacts(game,v);
      }
    }
  },
  lateUpdate(dt,game){game.vehicles.chase.update(dt);game.vehicles.render()}
};
