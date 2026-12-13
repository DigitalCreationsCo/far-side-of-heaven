import {outfit} from './outfit.js';
import {occupancy} from './shade.js';
import {build as inlays} from './filigree/index.js';
import {build as platform} from './detail/index.js';
import * as THREE from 'three';
import { radiators } from './wings.js';
import { blisters } from './blisters.js';
import { rig, fleet } from './rig.js';
import { dock } from './dock.js';
import { finishMetal } from './metal.js';
import { build as prow } from './bow/index.js';
import { build as citadel } from './core/index.js';
import { build as foundry } from './aft/index.js';
import { build as tear } from './rupture/index.js';
import { build as corvette } from './escort/index.js';

function dreadnought(seed,sister) {
  const hull=rig(sister);
  const cavity=occupancy();
  const contact=occupancy(true);
  const metal=finishMetal(seed,hull.changes,cavity.tex,contact.tex);
  let count=0, revealed=0;
  [prow,citadel,foundry].forEach((build,i)=>{
    const b=dock(hull.pieces[i],metal,seed+1713*i,sister,false,cavity);
    build(b);
    blisters(b,i);
    if (i===0)inlays(b);
    if (i===1){
      const close=dock(hull.pieces[i],metal,b.rand,sister,false,contact);
      platform(close);
      count+=close.finish();
    }
    if (i===2)radiators(b);
    outfit(b,i);
    count+=b.finish();
  });
  for(const [i,z,side] of [[0,-330,1],[1,-330,-1],[1,380,1],[2,380,-1]]) {
    const cut=new THREE.Group();
    hull.pieces[i].add(cut);
    cut.name='Hollow · severed decks';
    const b=dock(cut,metal,seed+343*i+z,sister);
    tear(b,z,side);
    revealed+=b.finish();
    hull.changes.push(s=>{
      cut.visible=s.split>0;
      const k=Math.max(.0002,Math.min(1,s.split*2.62));
      cut.scale.set(1,1,k);
      cut.position.z=z*(1-k);
    });
  }
  hull.root.userData.partCount=count;
  hull.root.userData.breakParts=revealed;
  hull.refresh();
  return hull;
}

function escort(seed,index) {
  const root=new THREE.Group();
  root.name='Hollow · '+['Brass','Bloom','Basalt','Flint','Cast','Spall'][index];
  const state={heat:.47+index*.059,damage:0,split:0,throttle:.48};
  const updates=[];
  const material=finishMetal(seed,updates);
  const b=dock(root,material,seed,false,true);
  const anchors=corvette(b,index);
  const refresh=()=>updates.forEach(f=>f(state));
  const setValue=name=>v=>{state[name]=THREE.MathUtils.clamp(v,0,1);refresh()};
  root.userData={anchors,partCount:b.finish(),set:{
    radiatorHeat:setValue('heat'),damage:setValue('damage'),throttle:setValue('throttle'),
    launch:()=>{},spin:()=>{},breakup:()=>{}
  }};
  refresh();
  return root;
}

export async function createHollow({seed=73193}={}) {
  const result=fleet(dreadnought(seed,false),dreadnought(seed+2761,true),
    Array.from({length:6},(_,i)=>escort(seed+7093+371*i,i)));
  result.makeSupport=()=>{
    const hull=dreadnought((seed^0x2d10b59)>>>0,true);
    hull.root.name='Hollow / Flintglass';
    return {root:hull.root,pose(t){
      hull.state.t=t;hull.state.heat=.70;hull.state.throttle=.19;
      hull.refresh();
    }};
  };
  return result;
}