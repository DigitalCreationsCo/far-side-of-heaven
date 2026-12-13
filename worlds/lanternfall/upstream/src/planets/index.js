import * as THREE from 'three';
import {radius,strike,lakes,vents} from './layout.js';
import {makeGiant} from './giant/index.js';
import {makeOcean} from './ocean/index.js';
import {makeJets} from './jets.js';
import {makeLakes} from './lakes/index.js';
import {makeVolcano} from './volcano/index.js';
import {makeIce} from './ice/index.js';
import {makeSatellites} from './satellites/index.js';
import {makeUmbrella} from './umbrella/index.js';
import {makeWake} from './wake.js';
import {makeSheet,ringGLSL} from './sheet.js';

export async function createPlanets({seed=73193,quality='preview'}={}) {
  const sun = new THREE.Vector3(.68,.46,-.57).normalize();
  const ctx = {THREE,seed,quality,sun};
  const far = new THREE.Group();
  const giant = makeGiant({...ctx,radius:radius.giant,ringGLSL});
  const volcano = makeVolcano({...ctx,radius:radius.volcano});
  const ocean = makeOcean({...ctx,radius:radius.ocean});
  const sheet = makeSheet({...ctx,radius:radius.giant});
  const ice = makeIce({...ctx,strike});
  const wake = makeWake(ctx);
  ice.object.add(wake.object);
  const ground = makeLakes({...ctx,lakes,vents});
  const jets = makeJets({...ctx,vents});
  ground.object.add(jets.object);
  const satellites=makeSatellites(ctx);
  const umbrella=makeUmbrella({...ctx,radius:radius.volcano});
  const cluster = new THREE.Group();
  cluster.add(giant.object,sheet.object);
  far.add(cluster,volcano.object,ocean.object,umbrella.object,...satellites);
  const bodies = {giant:giant.object,volcano:volcano.object,ocean:ocean.object,rings:sheet.object,satellites,umbrella:umbrella.object};
  for(const name of ['giant','volcano','ocean']) {
    bodies[name].name=name;
    bodies[name].userData.radius=radius[name];
  }
  const near = {
    rings:()=>ice.object,
    volcanoTerrain:()=>ground.object
  };
  const origin = new THREE.Vector3();
  const hook = new THREE.Vector3(-.452,.012,-1).setLength(2.76*radius.giant);
  const horizon = new THREE.Vector3(-.20,.244,-1).setLength(3.49*radius.giant);
  const caldera = new THREE.Vector3(.30,.21,-1).setLength(112e6);
  const foot = new THREE.Vector3(0,-radius.volcano,0);
  const sea = new THREE.Vector3(0,-radius.ocean,0);
  // The fold changes the reference site, not the metric scale.
  const positions=(rows)=>rows.map(([x,y,z,d])=>new THREE.Vector3(x,y,z).setLength(d*1e6));
  const satellitesBySite={
    rings:positions([[.136,-.235,-1,53.4],[.182,-.263,-1,45],[-.83,.46,-1,92]]),
    volcano:positions([[.363,.085,-1,54],[.413,.098,-1,48],[-.38,.197,1,71]]),
    ocean:positions([[-.24,.006,-1,35],[.22,.075,-1,26],[.29,-.1,-1,57]])
  };
  function update(time,cameraPos=origin,location) {
    const t=((time%48)+48)%48;
    const set=location??((t<5||t>=41)?'rings':t<11?'volcano':'ocean');
    const ring=set==='rings', lava=set==='volcano', water=set==='ocean';
    cluster.visible=ring||lava;
    cluster.position.copy(ring?hook:horizon).sub(cameraPos);
    cluster.rotation.set(ring ? .086 : .281,0,ring ? .349 : -.266,'ZXY');
    satellites.forEach((moon,i)=>{
      moon.position.copy(satellitesBySite[set][i]).sub(cameraPos);
      moon.visible=!water||cameraPos.y>40000;
    });
    const local=cameraPos.length();
    ice.object.visible=ring&&local<150000;
    ground.object.visible=lava&&local<100000;
    ocean.object.visible=water&&cameraPos.distanceTo(sea)>radius.ocean+4000;
    ocean.object.position.copy(sea).sub(cameraPos);
    volcano.object.visible=ring||(lava&&local>3000);
    volcano.object.position.copy(ring?caldera:foot).sub(cameraPos);
    umbrella.object.position.copy(volcano.object.position);
    umbrella.object.visible=ring||lava;
    if(umbrella.object.visible)umbrella.update(t,cameraPos);
    if(cluster.visible){giant.update(t,cameraPos);sheet.update(t,cameraPos)}
    if(volcano.object.visible)volcano.update(t,cameraPos);
    if(ocean.object.visible)ocean.update(t,cameraPos);
    if(ice.object.visible){ice.update(t,cameraPos);wake.update(t);}
    if(ground.object.visible){ground.update(t,cameraPos);jets.update(t);}
  }
  update(0);
  return { far,near,bodies,update,sun };
}
