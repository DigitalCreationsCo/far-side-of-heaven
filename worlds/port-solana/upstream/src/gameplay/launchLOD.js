import * as T from 'three';
import {form} from './forms.js';

const enamel=0xdbe0df,spine=0x475968,shadow=0x192830,rust=0xae512c;
const sides=[-1,1];

// Use the same silhouette from any flight direction. Keep open space
// between the guide tower and the service frame through both reductions.
function railShape(far){
  const b=form(),{box,tube}=b;
  box(shadow,0,.27,0,78,.55,75);
  for(const s of sides){
    box(spine,0,6,18.2*s,58,12,18);
    box(enamel,0,11.21,18.2*s,58,2.99,18.6);
    box(spine,25.44*s,11.77,0,5.74,1.76,19.95);
    box(spine,9*s,52,12,1.68,85,2.27);
    const x=s*32.95,z=s<0?22.4:-24.1,h=s<0?41:34;
    tube(spine,[x,0,z],[x,h-8,z],far?2:1.47,1.3,5);
    tube(0x89999c,[x,h-14,z],[x,h-2,z],4.51,4.51,far?6:12);
    tube(0x95a5a4,[x,h-2,z],[x,h,z],4.53,1.24,far?6:12);
    box(rust,0,8.56,s*27.4,57.6,.62,.42);
    if(!far){
      for(const k of sides){
        box(spine,x+2.9*k,h*.37,z,.67,h*.72,.67);
        box(spine,22.5+s*4.8,58,19+k*4.8,.81,100,.81);
        box(rust,30.2*s,5.6,11.2*k,12.3,10,.92,0,-s*k*.33);
      }
      for(let i=0;i<5;i++){
        const y=11+i*17.2;
        tube(spine,[9*s,y,12],[-9*s,y+17,12],.56,.56,4);
        box(enamel,22.5,18+i*19,19,12.5,.8,12.5);
      }
      for(let i=0;i<6;i++)box(shadow,(i-2.5)*8.85,4.46,27.4*s,5.37,6.88,.6);
    }
  }
  box(spine,0,94,12,20,2.4,4);
  box(shadow,22.5,55,19,7,108,6);
  box(enamel,22.5,109,19,13,4.9,12);
  box(spine,22.5,116,19,.57,12,.57);
  return b.finish();
}

function clipperShape(loft){
  const b=form();
  loft(b,[[.4,0,0,5,4],[8,0,0,7.1,5.5],[24,0,0,7.2,5.8],[54,0,0,4.8,4.5],
    [69,0,0,3.53,3.36],[78,0,0,1.82,1.89],[81.42,0,0,.02,.03]],true,enamel,12);
  for(const s of sides){
    loft(b,[[3,s*13.5,1.79,10,.5],[7,s*14,1.3,10.9,1.14],[22,s*10.1,.09,8,1.54],[57,s*4.4,0,1.1,.19]],false,enamel,8);
    loft(b,[[5,s*11.6,-11,1.4,1],[10,s*10.5,-7,2,4.9],[30,s*6,-2,1,.4]],false,spine,6);
    b.tube(0xa5b5bd,[s*7.2,0,0],[s*4.9,45,0],3.5,.8,7);
    b.tube(shadow,[s*23.4,2.9,1.63],[s*25.7,10.8,-4.94],.5,.24,4);
  }
  loft(b,[[56,0,-4,1.1,.45],[62,0,-3.42,3.5,1.92],[73,0,-2.5,.21,.19]],false,shadow,8);
  return b.finish();
}

// Tiers are independent. An ascending clipper can pass close to the
// camera even when the pad is on the other side of the bay.
export function launchLOD(game,rail,ship,jets,wake,loft){
  const mainRail=rail.children.slice(),mainShip=ship.children.filter(o=>o!==jets);
  const proxy=(parent,geo,name,mat)=>{
    const o=new T.Mesh(geo,mat);o.name=name;o.visible=false;
    parent.add(o);return o;
  };
  const mid=proxy(rail,railShape(false),'Port trestle',mainRail[0].material);
  const far=proxy(rail,railShape(true),'Port silhouette',mainRail[0].material);
  const kite=proxy(ship,clipperShape(loft),'Peregrine silhouette',mainShip[0].material);
  // Keep the far meshes out of the deferred district upload queue.
  // Exercise both real materials in the first HDR frame behind the loader.
  // When a closer tier is active, clip the silhouette beyond the far plane.
  function resident(mesh){
    if(!game.render?.uploads?.mesh||!game.onBeforeRender)return;
    mesh.frustumCulled=false;
    game.render.uploads.mesh(mesh);
    const prime=()=>{
      const off=game.onBeforeRender(()=>{
        off();
        const visible=mesh.visible,after=mesh.onAfterRender;
        if(!visible)mesh.position.y=-2*game.camera.far;
        mesh.visible=true;
        mesh.frustumCulled=false;
        mesh.onAfterRender=function(renderer,scene,camera){
          if(scene!==game.scene||camera!==game.camera)return;
          mesh.position.y=0;mesh.visible=visible;mesh.frustumCulled=true;
          mesh.onAfterRender=after;
        };
      });
    };
    game.events.on('ready',prime);
    game.events.on('render:restored',prime);
  }
  resident(far);resident(kite);
  const sections=[jets.geometry,new T.CylinderGeometry(1,1,1,12,44,true),new T.CylinderGeometry(1,1,1,8,22,true)];
  const wakeCount=wake.geometry.instanceCount;
  let ground=0,flight=0;
  return function selectLOD(){
    const camera=game.camera?.position;
    if(!camera)return;
    const padRange=camera.distanceToSquared(rail.position),range=camera.distanceToSquared(ship.position);
    const next=padRange>(ground===2?883:970)**2?2:padRange>(ground===0?329:295)**2?1:0;
    if(next!==ground){
      ground=next;
      for(const o of mainRail)o.visible=ground===0;
      mid.visible=ground===1;far.visible=ground===2;
    }
    const air=range>(flight===2?963:1060)**2?2:range>(flight===0?426:388)**2?1:0;
    if(air!==flight){
      flight=air;
      for(const o of mainShip)o.visible=!air;
      kite.visible=air!==0;
      jets.geometry=sections[air];
    }
    const step=ground===0?1:ground===1?2:4;
    const bank=wake.userData.banks;
    if(bank){
      const u=wake.material.uniforms,t=u.age.value;
      u.nearBank.value=(1-T.MathUtils.smoothstep(padRange,265**2,466**2))*
        T.MathUtils.smoothstep(t,.02,.31)*(1-T.MathUtils.smoothstep(t,14,23));
      bank.visible=u.nearBank.value>.001;
    }
    wake.material.uniforms.stride.value=step;
    wake.geometry.instanceCount=wakeCount-wake.userData.outletCount*(1-1/step);
  };
}
