import * as T from 'three';
import {launchComplex} from './orbital.js';
import {d2,focus,clamp} from './common.js';
import {relative,streetSites} from './sites.js';
import {streetProps} from './streetProps.js';
import {groundCouriers} from './couriers.js';

const tmp=new T.Vector3();
export function streetLife(game,api){
  if(!game.city?.roads||!game.characters)return null;
  const {peds}=api,{sites,catalog,reserved}=streetSites(game),models=streetProps(game,api);
  const couriers=groundCouriers(game);
  const active=new Map(),ready=new Map();
  const totals={started:0,retired:0,boarded:0,deliveries:0,launches:0};
  const max=game.render.quality==='low'?3:7;
  const hologram=new T.MeshBasicMaterial({color:new T.Color(.088,1.55,2.42),transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,opacity:.24});
  game.render.holo?.(hologram,{intensity:1,softness:.21,rim:.92,haze:.7});
  if(!game.render.holo){
    hologram.onBeforeCompile=s=>{
      s.uniforms.motion=game.uniforms.uTime;
      s.fragmentShader='uniform float motion;\n'+s.fragmentShader.replace('#include <opaque_fragment>',
        'diffuseColor.a*=.43+.57*step(.44,fract(gl_FragCoord.y*.28-motion*1.7));\n#include <opaque_fragment>');
    };
  }
  const sitesLaunch=catalog.filter(s=>s.kind==='launch');
  const launcher=sitesLaunch.length?launchComplex(game,api,sitesLaunch[0]):null;
  let clock=0,scan=0,nextLaunch=47;
  function release(s){
    const b=active.get(s);if(!b)return;
    for(const o of b.props)models.drop(o);
    for(const a of b.actors){
      if(!a.sport)continue;
      const c=a.character;
      if(a.original)c.rig.mesh.material=a.original;
      if(c.vehicle)c.vehicle.exit?.(c);
      if(!peds.byChar.has(c))continue;
      a.sport=false;c.farAllowed=a.saved;c.setLook(null);c.setMove(0,0,0);
      if(c.alive&&a.fear<=peds.clock){c.play('idle');peds.retire(a)}
    }
    if(s.train&&b.stopped)s.train.resume();
    active.delete(s);totals.retired++;ready.set(s,clock+(b.danger?17:4));
  }
  function begin(s){
    if(!s||active.has(s))return;
    const b={s,t:0,at:0,props:[],actors:[],fx:0};
    active.set(s,b);totals.started++;
    function place(name,x=0,y=0,z=0,h=0){
      const m=models.take(name);b.props.push(m);relative(s,x,y,z,m.position);m.rotation.y=s.h+h;return m;
    }
    function person(x,z,h,action='idle',synthetic=false,y=0){
      const pos=relative(s,x,y,z);
      const a=peds.spawn({x:pos.x,y:pos.y,z:pos.z,seat:true,synthetic});
      if(!a){b.failed=true;return null}
      const c=a.character;a.sport=true;a.saved=c.farAllowed;c.farAllowed=false;
      c.position.copy(pos);c.heading=s.h+h;c.play(action);c.setMove(0,0,0);
      a.where=pos;b.actors.push(a);return a;
    }
    if(s.kind==='market'){
      b.block=place('market');person(.12,-.75,0,'arSwipe',true);
      person(-.48,1.23,Math.PI-.19,'holoCall');person(.85,1.73,Math.PI+.27);
    }else if(s.kind==='performer'){
      b.block=place('stage');const performer=person(0,0,0,'dance',true,.149);
      if(performer){performer.original=performer.character.rig.mesh.material;performer.character.rig.mesh.material=hologram}
      person(-1.85,1.7,2.31,'film');person(1.84,1.64,-2.32);
    }else if(s.kind==='delivery'){
      b.drone=place('courier',.3,4.47,-.2);b.parcel=place('parcel',.3,3.73,-.2);
      person(-1.33,.18,1.66,'arSwipe');
      b.block=place('mat',.3,.011,-.2);
    }else if(s.kind==='tour'){
      b.block=place('plaque',-1.02,0,0);
      person(.17,.04,.1,'wave',true);
      person(-1.51,1.91,2.5,'film');person(-.24,2.28,3.03);
      person(1.23,1.91,-2.54,'arSwipe');person(2.07,.76,-1.95);
    }else if(s.kind==='garden'){
      for(const x of [-1.78,0,1.78]){
        const z=x===0?-.52:.39;
        place('mat',x,0,z);person(x,z,0,'meditate',false,.079);
      }
    }else if(s.kind==='maglev'){
      place('station');b.stopped=true;s.train.stop(s.d);
      for(let i=0;i<6;i++)person((i%3-1)*2.66+(i>2?.54:0),i>2?-.81:.54,0,i===4?'holoCall':'idle');
    }else if(s.kind==='launch'){
      b.ship=launcher.ship;
    }
    if(b.failed){release(s);return}
    if(b.block)b.obstacle={sport:true,response:1,character:{position:b.block.position},radius:s.kind==='market'?1.29:.97};
  }
  function trainStop(b){
    const train=b.s.train;
    if(!b.stopped||train.speed>.33||Math.abs(train.distance-b.s.d)>2.5)return;
    if(!b.arrival)b.arrival=b.t;
    for(let i=0;i<b.actors.length;i++){
      const a=b.actors[i],c=a.character;
      if(!a.sport||c.vehicle||b.t-b.arrival<i*.52+.53)continue;
      const goal=relative(b.s,(i%3-1)*2.21,0,3.59,tmp),d=Math.sqrt(d2(goal,c.position));
      c.setMove(goal.x-c.position.x,goal.z-c.position.z,1.62);
      if(d<.44||b.t-b.arrival>i*.52+4.68){
        c.setMove(0,0,0);c.play('boardFlyer');train.cars[2]?.enter?.(c,i+1);
        if(!c.vehicle){a.sport=false;peds.retire(a)}
        else totals.boarded++;
      }
    }
    if(b.t-b.arrival>8){train.resume();b.stopped=false;b.departure=b.t}
  }
  function launch(b){
    if(!b.start)return;
    const age=b.t-b.start;
    if(!b.live&&age>=0){b.live=true;totals.launches++;game.events.emit('port:launch',{position:b.ship.position.clone()})}
    launcher.update(age);
    if(age>112)b.done=true;
  }
  function update(dt){
    couriers?.update(dt);
    clock+=dt;
    const f=focus(game);
    // Cold white is 3.9 by day and 2.3 by night before the project's film response.
    hologram.color.setRGB(.12,1.91,3.9).multiplyScalar(1-.41*(game.uniforms.uNight?.value||0));
    if(launcher&&nextLaunch-clock<18&&!launcher.ship.visible)launcher.update(-5);
    const requested=api.life.launchNow;
    if((requested||clock>=nextLaunch)&&sitesLaunch.length){
      // Scheduled and requested departures share a clock. Do not rewind an
      // active climb or the wind-sheared trail behind it.
      api.life.launchNow=false;
      const s=sitesLaunch[0];begin(s);
      const b=active.get(s);
      if(b&&!b.start){
        const delay=requested?1.09:3.44;
        b.start=b.t+delay;launcher.update(-delay);
        nextLaunch=clock+delay+300-3.44;
      }
    }
    for(const [s,b] of active){
      b.t+=dt;
      const danger=b.actors.some(a=>a.sport&&(a.fear>peds.clock||!a.character.alive||!peds.byChar.has(a.character)));
      if(b.done||danger||!(s.kind==='launch'&&b.start)&&f.distanceToSquared(s)>96**2){
        b.danger=danger;release(s);continue;
      }
      if(s.kind==='launch')launch(b);
      if(s.kind==='maglev'){trainStop(b);if(b.departure&&b.t-b.departure>4.72)b.done=true}
      if(s.kind==='delivery'){
        const k=b.t%16,u=clamp((k-.37)/3.72),h=4.56*(1-u*u*(3-2*u))+clamp((k-6.8)*.36)*5;
        b.drone.position.y=s.y+.783+h;b.drone.rotation.y=s.h+Math.sin(k*.47)*.522;
        b.parcel.position.y=s.y+.084+Math.max(0,k<5?h:0);
        b.parcel.visible=k<12.6;
        if(k>=4.16&&!b.received){b.received=true;totals.deliveries++}
        if(k<1)b.received=false;
      }
      if(b.t>b.at){
        b.at=b.t+3.48;
        if(s.kind==='tour')b.actors[0].character.play(b.t%7<3.5?'arSwipe':'wave');
        if(s.kind==='market')b.actors[0].character.play(b.t%7<3.5?'wave':'arSwipe');
      }
    }
    if(clock<scan||active.size>=max)return;
    scan=clock+.14;
    const feature=api.life.feature;
    if(feature&&!active.has(feature)&&(feature.kind==='launch'||f.distanceToSquared(feature)<89**2)&&!(ready.get(feature)>clock)){
      begin(feature);return;
    }
    if(game.characters.peds.length>81||api.stream.rigs.length<7)return;
    let best=65**2,choice=null;
    for(const s of sites.near(f,65)){
      if(active.has(s)||ready.get(s)>clock||peds.unsafe(s))continue;
      if(s.kind==='market'&&game.time.hours>6&&game.time.hours<16)continue;
      const r=f.distanceToSquared(s);if(r<best){choice=s;best=r}
    }
    if(choice)begin(choice);
  }
  function pose(){
    for(const [s,b] of active){
      if(s.kind==='launch')continue;
      for(const a of b.actors){
        const c=a.character;
        if(!a.sport||!c.alive||c.vehicle)continue;
        if(s.kind==='maglev'){c.position.y=s.y;c.velocity.y=0;c.grounded=true}
        else{c.position.copy(a.where);c.velocity.set(0,0,0);c.grounded=true}
      }
    }
  }
  function obstacles(grid){
    couriers?.obstacles(grid);
    for(const b of active.values())if(b.obstacle)grid.add(b.block.position,b.obstacle);
  }
  return {active,models,sites,catalog,launcher,couriers,totals,update,pose,obstacles,reserved,feature:null,release,launchNow:false};
}
