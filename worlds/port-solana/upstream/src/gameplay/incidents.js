import * as T from 'three';
import {clamp,d2,heading,Grid} from './common.js';
import {form,finishMaterial} from './forms.js';

function rescueKit(game){
  const {box,oval,tube,finish}=form(),mat=finishMaterial(game);
  function part(name){
    const mesh=new T.Mesh(finish(),mat);mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  box(0x252324,0,.46,0,.44,.044,.462);
  for(const s of [-1,1]){
    for(const t of [-1,1])tube(0x45382f,[.221*s,0,t*.225],[.179*s,.47,t*.191],.019);
    tube(0x42362e,[.19*s,.44,-.18],[.19*s,.93,-.264],.018);
  }
  box(0x943c37,0,.791,-.231,.423,.257,.036,-.12);
  const chair=part('Loose terrace chair');
  const rng=game.rng('gameplay/window-stars');
  // Thin, jagged fracture lines sit just proud of the intact shopfront mesh.
  for(let i=0;i<16;i++){
    let x=0,y=0;
    const a=i*2.4,r=.36+rng()*.48;
    for(let j=1;j<=6;j++){
      const h=a+(rng()-.5)*.2,nx=Math.cos(h)*r*.76*j/6,ny=Math.sin(h)*r*j/6;
      tube(i%3?0xb4cecb:0x799896,[x,y,0],[nx,ny,0],.009/j,.005/j,3);
      if(j===2||j===4)tube(0x819d9c,[nx,ny,0],[nx+.089*Math.cos(h+1.4),ny+.089*Math.sin(h+1.4),0],.003,.001,3);
      x=nx;y=ny;
    }
  }
  const pane=part('Fractured storefront');pane.castShadow=false;
  return {chair,pane};
}

export function createIncidents(game,api){
  const rng=game.rng('gameplay/disturbances'),alarms=new Map(),fallen=new Map(),palms=[];
  const kit=rescueKit(game),chairs=Array.from({length:8},()=>kit.chair.clone());
  const mat=new T.Matrix4(),point=new T.Vector3();
  const stats={alarms:0,windows:0,shopfronts:0,chairs:0,crowns:0,responders:0};
  const shops=new Grid(39),panes=Array.from({length:12},()=>kit.pane.clone());
  let cursor=0;
  for(const b of game.buildings?.footprints||[]){
    const lot=game.city?.lots[b.lotId];
    if(!['deco_hotel','shop'].includes(lot?.zoning))continue;
    const [dx,dz]=lot.front.dir;
    const x=b.x+dx*(b.d*.5+.054),z=b.z+dz*(b.d*.5+.054);
    for(let j=-1;j<=1;j+=2)for(let w=2.63;w<b.w*.5-3;w+=1.65){
      const p={x:x+dz*w*j,y:b.baseY+1.53,z:z-dx*w*j,h:Math.atan2(dx,dz)};
      shops.add(p,p);
    }
  }
  function breakGlass(p,radius){
    if(game.buildings?.breakWindows){game.buildings.breakWindows(p,radius);return}
    let n=0;
    for(const s of shops.near(p,radius)){
      if(d2(p,s)>radius*radius||Math.abs(p.y-s.y)>5||s.pane?.userData.seat===s)continue;
      const mesh=panes[cursor++%panes.length];s.pane=mesh;mesh.userData.seat=s;
      mesh.position.copy(s);mesh.rotation.set(0,s.h,rng()*.4-.2,'YXZ');
      game.scene.add(mesh);api.vfx.spawn('glass',s,{count:32,scale:1.2});
      stats.shopfronts++;if(++n===5)break;
    }
  }
  let clock=0,lastBlast=-100;
  function tip(seat,mood){
    if(mood>.66||fallen.has(seat)||fallen.size>=8)return;
    const native=!!game.buildings?.tipSeat;
    let mesh;
    if(native)game.buildings.tipSeat(seat,true);
    else{
      mesh=chairs.pop();
      if(!mesh)return;
      mesh.rotation.order='YXZ';mesh.rotation.y=seat.heading;
      mesh.position.copy(seat);game.scene.add(mesh);
    }
    fallen.set(seat,{mesh,at:clock,until:clock+31+rng()*10});
    stats.chairs++;
  }
  function blast(p,s,car){
    api.activities?.disturb?.(p);
    if(clock-lastBlast<.07)return;
    lastBlast=clock;
    for(const v of game.vehicles?.list||[]){
      const r=p.distanceToSquared(v.position);
      if(r>24**2*s*s||v.destroyed||v===car||v.lights.siren||v.playerControlled)continue;
      if(r<10**2*s*s&&v.shatterGlass?.()){
        stats.windows++;game.audio?.play?.('glass',{position:v.position,volume:.38});
      }
      if(alarms.size>=18)continue;
      alarms.set(v,{until:clock+6+rng()*9,delay:rng()*.62,x:v.position.x,z:v.position.z});
      stats.alarms++;
    }
    breakGlass(p,s*18);
    // Use the actual visible crown transforms, including height and trunk bend.
    const group=game.nature?.group;
    if(!group)return;
    for(const mesh of group.children){
      if(!mesh.visible||!mesh.isInstancedMesh||!mesh.name.startsWith('Nature palm'))continue;
      const k=Number(mesh.name[11]),height=[8.6,12.4,7.1,15.6,8.9][k];
      if(!height)continue;
      for(let i=0;i<mesh.count&&palms.length<3;i++){
        mesh.getMatrixAt(i,mat);point.set([1.85,.36,.23,.54,.52][k],height,-.128).applyMatrix4(mat);
        if(d2(point,p)>12.6**2||point.distanceToSquared(p)>17.3**2||palms.some(a=>d2(a.p,point)<4))continue;
        const pos=point.clone(),h=heading(point,p);
        pos.x+=Math.sin(h)*1.49;pos.z+=Math.cos(h)*1.49;pos.y-=.28;
        palms.push({p:pos,from:clock+.6+rng(),until:clock+5+rng()*3,at:0});stats.crowns++;
      }
    }
  }
  function update(dt){
    clock+=dt;
    for(const [seat,b] of fallen){
      const mesh=b.mesh;
      if(clock>b.until){
        if(mesh){mesh.removeFromParent();chairs.push(mesh)}else game.buildings?.tipSeat?.(seat,false);
        fallen.delete(seat);continue;
      }
      if(mesh){
        const t=clamp((clock-b.at)/.52),fall=t*t*(3-2*t);
        mesh.rotation.x=-fall*1.58;
        mesh.position.set(seat.x-Math.sin(seat.heading)*fall*.64,seat.y+.246*fall,seat.z-Math.cos(seat.heading)*fall*.64);
      }
    }
    for(const [v,b] of alarms){
      if(clock>b.until||!v.object.parent||v.destroyed||v.playerControlled||d2(b,v.position)>24**2){
        alarms.delete(v);v.controls.horn=v.lights.indicatorL=v.lights.indicatorR=false;continue;
      }
      v.lights.indicatorL=v.lights.indicatorR=true;
      v.controls.horn=v.parked&&(clock+b.delay)%1.28<.43;
    }
    for(let i=palms.length-1;i>=0;i--){
      const a=palms[i];if(clock>a.until){palms.splice(i,1);continue}
      if(clock<a.at||clock<a.from)continue;
      a.at=clock+.109;
      point.copy(a.p);point.x+=rng()-.5;point.z+=rng()-.5;
      api.vfx.spawn('fire',point,{scale:clamp(a.until-clock,.14,.74)});
    }
  }
  return {update,blast,tip,fallen,alarms,palms,stats};
}
