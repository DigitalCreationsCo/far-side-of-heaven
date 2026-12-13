import * as THREE from 'three';
import {shipyard} from './kit.js';

import {build as bow} from './bow/index.js';
import {build as hangars} from './hangar/index.js';
import {build as spine} from './core/index.js';
import {build as race} from './ring/index.js';
import {build as engineering} from './aft/index.js';
import {build as frigate} from './frigates/index.js';

const omega=Math.sqrt(9.80665/188);
const ease=THREE.MathUtils.smoothstep;
const names=['Tarn','Flood','Sleet','Sound','Reach','Breakwater'];
function capital(seed,i){
  const isCarrier=i===-1;
  const yard=shipyard(isCarrier?'Warden / Meridian':'Warden / '+names[i],seed);
  const {k,style}=yard;
  let gate,habitat;
  if(isCarrier){
    bow(k);gate=hangars(k);spine(k);engineering(k);habitat=race(k);
    k.anchors.reactor=new THREE.Vector3(0,0,448);
    k.anchors.spinal=new THREE.Vector3(0,0,-700);
  } else {
    frigate(k,i);
  }
  const set=k.set;
  set.spin=a=>habitat?.spin(a);
  set.launch=p=>gate?.launch(THREE.MathUtils.clamp(p,0,1));
  set.radiatorHeat=style.radiatorHeat;
  set.damage=style.damage;
  set.breakup=()=>{}; // All Warden ships survive this shot.
  const root=yard.finish();
  function pose(t){
    // The fold takes place out of view. Choose the phase of the next orbit
    // so that spin velocity is constant and both sides of the loop line up.
    const local=t<6?t:t-48;
    const battle=ease(t,24,31)*(1-ease(t,38.8,41.35));
    const ambush=ease(local,-4.3,-.3)*(1-ease(local,3.7,5.6));
    set.spin(local*omega);
    set.launch(ease(t,25.44,26.98)-ease(t,33.12,34.75));
    set.radiatorHeat(.24+.4*ambush+(.74-.013*(i+1))*battle);
    set.damage(0);
  }
  return {root,pose};
}

export async function createWarden({seed=73193}={}){
  const carrier=capital(seed,-1);
  const frigates=names.map((_,i)=>capital((seed^Math.imul(i+1,0x9e3779b1))>>>0,i));
  const fleet=[carrier,...frigates];
  function update(t){for(const ship of fleet)ship.pose(t)}
  update(0);
  function makeSupport(){
    const extra=capital((seed^0x7a423db)>>>0,-1);
    extra.root.name='Warden / Solstice';
    return extra;
  }
  return {ships:{carrier:carrier.root,frigates:frigates.map(ship=>ship.root)},update,makeSupport};
}
