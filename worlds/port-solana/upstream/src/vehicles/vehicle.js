import * as T from 'three';
import {installFlight} from './flight.js';
import {finish} from './fleet.js';
import {clamp} from './geometry.js';

const v3=p=>p?.isVector3?p.clone():Array.isArray(p)?new T.Vector3().fromArray(p):new T.Vector3(p?.x||0,p?.y||0,p?.z||0);
const left=side=>side==='left'||side==='L'||side===1||side===0;
const offsets=[1,-1,1,-1];

export function createVehicle(game,s,opts,id){
  const object=new T.Group(),position=object.position,quaternion=object.quaternion;
  object.name=s.name;
  position.copy(v3(opts.position));
  const seed=opts.seed??id,rand=game.rng('vehicles:'+seed);
  const color=new T.Color(opts.color??(s.colors?s.colors[Math.floor(rand()*s.colors.length)]:finish(s,rand)));
  const variation=rand();
  const local=(x,y,z)=>new T.Vector3(x,y,z).applyQuaternion(quaternion).add(position);
  const wheels=[];
  if(!s.air&&!s.boat)for(let i=0;i<(s.bike?2:4);i++){
    const j=s.bike?i*2:i;
    wheels.push({x:s.track*offsets[j],z:j<2?s.front:s.rear,radius:s.r,slot:j,front:j<2,
      grounded:true,contactPoint:position.clone(),sampleX:0,sampleZ:0,flat:false,compression:0,load:1,angularSpeed:0,slip:0,slipAngle:0,slipRatio:0,spin:0,steer:0});
  }
  const parked=!!opts.parked,heading=opts.heading||0;
  object.rotation.set(0,heading,0,'YXZ');
  const car={id,cargoAttached:s.type==='hauler'&&opts.cargoAttached!==false,type:s.type,name:s.name,spec:s,width:s.width,height:s.height,length:s.length,
    object,position,quaternion,velocity:new T.Vector3(),heading,color,variation,seed,parked,
    playerControlled:false,driver:null,passengers:[],health:1000,engineRunning:!parked,destroyed:false,charred:false,brokenWindows:0,
    controls:{throttle:0,brake:0,steer:0,handbrake:false,horn:false,reverse:false,lift:0},
    lights:{head:!parked&&game.uniforms.uNight.value>.24,brake:false,indicatorL:false,indicatorR:false,siren:false,reverse:false},
    autoNight:game.uniforms.uNight.value>.23,wasRunning:!parked,
    rpm:parked?0:810,gear:1,speed:0,forwardSpeed:0,steering:0,phase:0,rearPhase:0,differential:0,slide:0,yaw:0,roll:0,pitch:0,
    heave:0,groundPitch:0,groundRoll:0,accum:0,stepPhase:(id*.61803398875)%1,viewDistance:0,viewFade:0,
    restX:NaN,restY:NaN,restZ:NaN,restHeading:NaN,damageTimer:0,contactCount:0,fxTimer:0,burn:0,cooldown:0,submerged:false,
    wheels,doors:s.van||s.rescue?[0,0,0]:[0,0],doorTimer:s.van||s.rescue?[0,0,0]:[0,0],compression:[0,0,0,0],crush:0,dent:new T.Vector3(),
    seatPosition(i=0){return local((i%2?-1:1)*s.seatX,s.seatY,s.seatZ-(i>>1)*(s.bike ? .37:.911))},
    wheelPosition(){
      // The hand solver adds a 30 mm rise and a 44 mm reach offset.
      if(s.type==='skimmer')return local(s.seatX,.757,.584);
      return local(s.seatX,s.seatY+(s.bike ? .181:.276),s.seatZ+(s.bike ? .537:.486));
    },
    doorPosition(side='left'){if(s.rescue&&(side==='bay'||side==='cargo'))return local(0,0,-s.l-1.16);return local((left(side)?1:-1)*(s.w+.514),0,s.van&&side==='cargo'?-.239:s.seatZ)},
    openDoor(side='left',open=true){this.doorTimer[s.rescue&&(side==='bay'||side==='cargo')||s.van&&side==='cargo'?2:left(side)?0:1]=open?Infinity:0},
    enter(character,seat=0){
      if(!character||this.destroyed)return false;
      if(!seat){
        if(this.driver&&this.driver!==character)this.driver.vehicle=null;
        this.driver=character;this.parked=false;this.engineRunning=this.health>0&&!this.submerged;
        this.controls.handbrake=false;
      }else this.passengers[seat-1]=character;
      character.vehicle=this;character.seat=seat;
      this.doorTimer[seat%2]=.82;
      game.events.emit('vehicle:enter',{vehicle:this,character,seat});return true;
    },
    exit(character=this.driver){
      if(!character)return;
      const index=this.passengers.indexOf(character);
      if(character===this.driver){
        this.driver=null;this.playerControlled=false;
        Object.assign(this.controls,{throttle:0,brake:0,steer:0,handbrake:true,horn:false,reverse:false,lift:0});
      }else if(index>=0)this.passengers[index]=null;
      else return;
      this.doorTimer[(index+1)%2]=.71;
      if(character.vehicle===this)character.vehicle=null;
      game.events.emit('vehicle:exit',{vehicle:this,character});
    },
    shatterGlass(point){
      // Four independent zones: front and rear screens, left and right side windows.
      const hit=point?v3(point):local(0,s.hip+.21,s.cabin?.[3]??s.front);
      const q=hit.clone().sub(position).applyQuaternion(quaternion.clone().invert());
      const zone=!point?15:Math.abs(q.x)>.5*(s.B??s.w)&&Math.abs(q.z)<s.l*.78?
        (q.x>0?4:8):(q.z>=s.seatZ?1:2);
      if((this.brokenWindows&zone)===zone)return false;
      this.brokenWindows|=zone;
      game.gameplay?.vfx?.spawn('glass',hit,{count:point?14:30,vehicle:this});
      return true;
    },
    damage(amount,point,impulse){
      if(this.destroyed||!(amount>0))return;
      this.health=Math.max(0,this.health-amount);
      if(impulse?.isVector3){this.velocity.addScaledVector(impulse,1/s.mass);this.parked=false}
      const hit=point?v3(point):local(0,s.hip*.78,s.l);
      const force=clamp(amount*.0015,.025,.58);
      if(force>=this.crush*.55){
        this.dent.copy(hit).sub(position).applyQuaternion(quaternion.clone().invert());
        this.crush=Math.min(.64,force+this.crush*.23);
      }
      if((amount>=44&&hit.y-position.y>=s.hip-.025)||amount>=210)this.shatterGlass(hit);
      else if(amount>58)game.gameplay?.vfx?.spawn('glass',hit,{count:9,vehicle:this});
      if(!this.health)this.explode();
    },
    explode(){
      if(this.destroyed)return;
      this.flight?.fall();this.health=0;this.destroyed=true;this.charred=true;this.brokenWindows=15;this.engineRunning=false;this.parked=false;this.burn=0;
      for(const k in this.lights)this.lights[k]=false;
      game.gameplay?.vfx?.spawn('explosion',local(0,s.hip,.03),{scale:s.bike ? .66:1.2,vehicle:this});
      game.events.emit('vehicle:destroyed',{vehicle:this});
    },
    local,boxCenter:new T.Vector3(),boxHalf:new T.Vector3(s.w-.038,s.height*.44,s.l-.042),
    getAABB(out){
      const cos=Math.abs(Math.cos(this.heading)),sin=Math.abs(Math.sin(this.heading));
      const x=cos*s.w+sin*s.l,z=sin*s.w+cos*s.l;
      out.min.set(position.x-x,position.y,position.z-z);
      out.max.set(position.x+x,position.y+s.height,position.z+z);return out;
    }
  };
  if(s.flying)installFlight(game,car,opts);
  if(!s.rail)game.physics?.addDynamic?.(car,{type:'vehicle',radius:Math.hypot(s.l,s.w),getAABB:out=>car.getAABB(out)});
  return car;
}

export function accessories(game,v,dt){
  const {lights:l,controls:c}=v;
  if(v.parked&&(v.playerControlled||c.throttle>0||c.lift>0)&&!v.destroyed&&!v.submerged){
    v.parked=false;v.engineRunning=true;
  }
  if(v.playerControlled&&v.flight&&!v.destroyed){
    const input=game.input,f=v.flight;
    const enabled=game.player?.controlsEnabled!==false&&!game.debug?.freecam;
    const axes=enabled?input.flight:null;
    const gas=axes?.throttle||0,bank=axes?.bank||0,lift=axes?.lift||0;
    if(axes?.hoverPressed){if(f.hoverHold)f.manual();else f.hold()}
    else if(f.nav!=='manual'&&(gas||bank||lift>0||lift<0&&f.nav!=='land'))f.manual();
    if(lift<0&&!bank&&!gas&&f.nav==='manual'&&!v.spec.groundPod&&v.speed<9&&game.city?.pads){
      // Ctrl over a lit deck captures final approach. Steering or climbing
      // immediately disengages. Only the local pilot scans for assisted landing.
      for(const pad of game.city.pads){
        const dy=v.position.y-pad.y;
        if(dy<.051||dy>15||Math.abs(v.position.x-pad.x)>pad.radius)continue;
        if((v.position.x-pad.x)**2+(v.position.z-pad.z)**2<pad.radius**2){f.land(pad);break}
      }
    }
    if(f.nav==='manual'){
      c.reverse=gas<0&&v.forwardSpeed<.4;
      c.throttle=c.reverse?-gas:Math.max(0,gas);
      c.brake=c.reverse?0:Math.max(0,-gas);
      c.steer=-bank;c.lift=lift;c.handbrake=false;c.horn=false;
    }
    if(enabled&&input.pressed('KeyL'))v.manualHead=!l.head;
  }else if(v.playerControlled&&!v.destroyed){
    const input=game.input,enabled=game.player?.controlsEnabled!==false&&!game.debug?.freecam;
    const gp=enabled&&typeof navigator!=='undefined'?navigator.getGamepads?.()[0]:null;
    const down=key=>enabled&&input.action(key);
    const gas=Math.max(+down('forward'),gp?.buttons[7]?.value||0),brake=Math.max(+down('back'),gp?.buttons[6]?.value||0);
    const axis=gp?.axes[0]||0;
    c.steer=Math.abs(axis)>.12?-axis:down('left')-down('right');
    c.reverse=brake>gas&&v.forwardSpeed<.35;
    c.throttle=c.reverse?brake:v.forwardSpeed<-.5?0:gas;
    c.brake=c.reverse?0:v.forwardSpeed<-.5?gas:brake;
    c.handbrake=down('handbrake')||!!gp?.buttons[0]?.pressed;
    c.lift=enabled?+input.isDown('ShiftLeft')-input.isDown('ControlLeft'):0;
    c.horn=v.type!=='police'&&down('horn');
    if(enabled&&input.pressed('KeyH')&&v.type==='police')l.siren=!l.siren;
    if(enabled&&input.pressed('KeyL'))v.manualHead=!l.head;
  }
  if(!v.destroyed){
    const night=game.uniforms.uNight.value>.23||game.uniforms.uRain.value>.48;
    if(v.manualHead!==undefined)l.head=v.manualHead;
    else if(v.autoNight!==night||v.wasRunning!==v.engineRunning){
      l.head=night&&v.engineRunning;
      v.autoNight=night;v.wasRunning=v.engineRunning;
    }
    l.brake=c.brake>.02||c.handbrake&&v.speed>1;
    l.reverse=!!c.reverse;
    if(v.health<365&&!v.submerged){
      const fire=v.health<=143;
      if(fire&&(v.burn+=dt)>6){v.explode();return}
      if((v.fxTimer-=dt)<0){
        v.fxTimer=.12;
        game.gameplay?.vfx?.spawn(fire?'fire':'smoke',v.local(0,v.spec.hip,v.spec.l*.63),{scale:fire?1.1:.63});
      }
    }
  }
  if((v.spec.van||v.spec.rescue)&&(v.doorTimer[2]||v.doors[2])){
    if(v.speed>1.5||v.destroyed)v.doorTimer[2]=0;
    v.doors[2]=clamp(v.doors[2]+(v.doorTimer[2]?1.12:-1.38)*dt);
  }
  if(!v.doorTimer[0]&&!v.doorTimer[1]&&!v.doors[0]&&!v.doors[1])return;
  for(let i=0;i<2;i++){
    const target=v.doorTimer[i]>0?1.075:0;
    v.doorTimer[i]=Math.max(0,v.doorTimer[i]-dt);
    v.doors[i]+=clamp(target-v.doors[i],-dt*3.1,dt*3.5);
  }
}
