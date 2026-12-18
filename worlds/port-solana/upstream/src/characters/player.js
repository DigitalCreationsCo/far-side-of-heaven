import {Vector3} from 'three';
import {mix,smooth,delta} from './rig.js';
import {createCamera} from './camera.js';

export function createPlayer(game,c,spawn) {
  const {input,physics}=game;
  const dir=new Vector3(), eye=new Vector3(), shore=new Vector3(), seat=new Vector3(), initial=new Vector3();
  const sceneOnly={dynamic:false,surfaces:false,static:true};
  const player={
    character:c,object:c.object,controlsEnabled:true,mode:'foot',vehicle:null,
    armor:0,money:450,wanted:0,weapon:{id:'fists',ammo:0,clip:0},weapons:[],
    get position(){return this.vehicle?.position||c.position;},
    get velocity(){return this.vehicle?.velocity||c.velocity;},
    get heading(){return this.vehicle?.heading??c.heading;},
    set heading(h){c.heading=h;},
    get health(){return c.health;},set health(h){c.health=h;},
    enterVehicle,exitVehicle,respawn
  };
  game.player=player;
  const camera=game.characters.camera=createCamera(game,player);
  function respawn(at=spawn) {
    if(player.vehicle)exitVehicle(true);
    if(c.transition)c.transition.v.openDoor?.('left',false);
    c.transition=c.rag=null;c.alive=true;c.health=100;c.sitting=0;
    const x=at.x??at[0]??spawn.x,z=at.z??at[2]??spawn.z;
    c.position.set(x,at.y??at[1]??physics.groundAt(x,z)?.y??spawn.y,z);
    c.lastFloor=c.position.y;c.grounded=true;c.heading=at.heading??0;c.velocity.set(0,0,0);
    c.setMove(0,0,0); c.setAim(false);c.play('idle');player.controlsEnabled=true;
    camera.reset(c.heading);shore.copy(c.position);
  }
  respawn();
  function nearest() {
    let best=null,d2=4.3**2;
    for(const v of game.vehicles?.list||[]) {
      if(v.health<=0||v.speed>7||!v.doorPosition||v.position.distanceToSquared(c.position)>64)continue;
      const d=v.doorPosition('left').distanceToSquared(c.position);
      if(d<d2){d2=d;best=v;}
    }
    return best;
  }
  function displace(v) {
    const driver=v.driver;
    if(!driver||driver===c)return null;
    const start=driver.position?.clone();
    v.exit(driver);driver.vehicle=null;
    game.events.emit('vehicle:carjacked',{vehicle:v,character:c,driver});
    driver.position?.copy(v.doorPosition('left')).addScaledVector(dir.set(Math.cos(v.heading),0,-Math.sin(v.heading)),.79);
    if(start&&c.transition?.enter&&driver.rig&&driver.alive){
      const end=driver.position.clone();
      end.y=physics.groundAt(end.x,end.z,end.y+.75)?.y??end.y;
      driver.ejection={start,end,t:0,heading:v.heading};
      driver.position.copy(start);
      driver.velocity.set(0,0,0);
      driver.play('exitCar');
    }else driver.play?.('fall');
    return driver;
  }
  function enterVehicle(v=nearest(),instant=false) {
    if(!v||!c.alive||v.health<=0||player.vehicle||c.transition&&!instant)return false;
    if(!instant){
      c.transition={v,enter:true,t:0,heading:c.heading};
      initial.copy(c.position); c.play(v.flight?'boardFlyer':'enterCar');c.velocity.set(0,0,0);c.setMove(0,0,0);c.setAim(false);
      return true;
    }
    const driver=c.transition?.driver||displace(v);
    v.enter(c,0);v.playerControlled=true;
    c.vehicle=player.vehicle=v;c.seat=0;player.mode='vehicle';
    c.sitting=1;c.transition=null;c.play('idle');c.heading=v.heading;c.grounded=true;c.setAim(false);
    game.events.emit('player:enteredVehicle',{vehicle:v,character:c,driver});
    return true;
  }
  function exitVehicle(instant=false) {
    const v=player.vehicle;
    if(!v||(c.transition&&!instant))return false;
    if(!instant){
      c.transition={v,enter:false,t:0,heading:v.heading};c.play('exitCar');v.openDoor?.('left',true);
      return true;
    }
    v.exit(c);v.playerControlled=false;
    player.vehicle=c.vehicle=null;player.mode='foot';c.sitting=0;c.transition=null;
    c.position.copy(v.doorPosition('left'));
    const p=c.position,ground=physics.groundAt(p.x,p.z,p.y+1.2);
    if(ground)p.y=ground.y;
    c.lastFloor=p.y;
    c.heading=v.heading;c.velocity.set(0,0,0);c.setMove(0,0,0);c.play('idle');
    game.events.emit('player:exitedVehicle',{vehicle:v,character:c});
    return true;
  }
  function transition(dt) {
    const tr=c.transition,v=tr.v;
    if(v.health<=0||!c.alive){
      if(player.vehicle)exitVehicle(true);
      c.transition=null;c.sitting=0;return;
    }
    const t=tr.t+=dt/(tr.enter?1.08:.89), u=tr.enter?t:1-t;
    c.progress=t;c.sitting=smooth(u,.5,.96);
    if(tr.enter&&u>=.16&&!tr.open){tr.open=true;v.openDoor?.('left',true);}
    if(tr.enter&&u>.315&&v.driver&&!tr.driver){
      tr.driver=displace(v);v.openDoor?.('left',true);
    }
    seat.copy(v.seatPosition(0));seat.y-=.94*c.scale;
    const door=v.doorPosition('left');
    c.position.copy(door).lerp(seat,c.sitting);
    if(v.type!=='motorbike'&&v.type!=='boat_speed') {
      const shift=(tr.driver||tr.enter&&v.driver?1.029:.79)*smooth(u,0,.32)*(1-smooth(u,.51,.86));
      c.position.x-=Math.sin(v.heading)*shift;
      c.position.z-=Math.cos(v.heading)*shift;
    }
    if(tr.enter&&u<.4)c.position.lerp(initial,1-smooth(u,0,.4));
    c.heading=mix(tr.heading,tr.heading+delta(tr.heading,v.heading),smooth(t,0,.5))-.83*Math.sin(Math.PI*u);
    c.walk=tr.enter?1-smooth(t,0,.52):0;
    c.phase=(c.phase+dt*c.walk*1.23)%1;
    if(t>=1)tr.enter?enterVehicle(v,true):exitVehicle(true);
  }
  function control(dt) {
    if(game.state!=='playing'||game.debug.photo)return;
    if(game.debug.freecam||game.debug.fixed){
      if(c.transition)transition(dt);
      if(game.debug.freecam)c.setMove(0,0,0);
      return;
    }
    if(c.transition){transition(dt);return;}
    if(!player.controlsEnabled||!c.alive){c.setMove(0,0,0);return;}
    if(input.pressed('KeyF')||input.pressed('Enter')){
      if(player.vehicle?exitVehicle():enterVehicle())return;
    }
    if(player.vehicle)return;
    const fwd=Number(input.action('forward'))-Number(input.action('back'));
    const side=Number(input.action('left'))-Number(input.action('right'));
    const h=camera.yaw,aim=input.action('aim');
    const dx=fwd*Math.sin(h)+side*Math.cos(h), dz=fwd*Math.cos(h)-side*Math.sin(h);
    c.setMove(dx,dz,aim?1.65:input.action('sprint')?6.1:input.isDown('AltLeft')?1.46:3.23);
    if(aim) {
      dir.set(Math.sin(h),-Math.tan(camera.pitch),Math.cos(h));
      c.setAim(true,eye.copy(c.position).addScaledVector(dir,30));
    } else if(c.aim)c.setAim(false);
    if(input.pressed('Space')&&c.grounded){
      dir.set(Math.sin(c.heading),0,Math.cos(c.heading));
      eye.copy(c.position);eye.y+=.52;
      const low=physics.raycast(eye,dir,1.02,sceneOnly);
      eye.y+=.79;
      const vault=low&&!physics.raycast(eye,dir,1.02,sceneOnly);
      c.velocity.y=vault?6.6:5.25;c.grounded=false;c.play(vault?'vault':'jump');
    }
    if(game.city&&c.grounded) {
      const p=c.position;
      if(p.y<-.37&&game.city.isWater?.(p.x,p.z)){
        p.copy(shore);c.velocity.set(0,0,0);game.events.emit('player:shore',{character:c});
      } else if(p.y>.28)shore.copy(p);
    }
  }
  return control;
}
