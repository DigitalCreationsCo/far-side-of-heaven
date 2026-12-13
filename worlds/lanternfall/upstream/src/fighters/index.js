import {groundExterior} from './contact/index.js';
import {cockpit} from './cockpit/index.js';
import * as T from 'three';
import {systems} from './hull/systems.js';
import {gear} from './gear/index.js';
import {missile,fleet} from './swarm/index.js';
import {hull} from './hull/index.js';
import {engines} from './engines/index.js';
import {makeHollow} from './hollow/index.js';
import {clamp,wardenAnchors} from './shape.js';

function makeWarden(opts,seed){
 const g=new T.Group();g.name='Warden / Kestrel';
 const wear={value:0}, body=hull(opts.seed??seed,wear), motors=engines();
 const anchors=wardenAnchors(),deck=gear(),equipment=systems(anchors);
 const cabin=cockpit();
 groundExterior([body.children[0],...equipment.children.filter(m=>m.material.name==='alloy'||m.material.name==='enamel')],'warden');
 g.add(body,motors,cabin,deck,equipment);
 const set={
   wings:p=>body.userData.wings(clamp(p)),
   throttle:p=>{motors.userData.throttle(clamp(p));equipment.userData.throttle(clamp(p))},
   bayDoors:p=>deck.userData.bayDoors(p),
   gear:p=>deck.userData.gear(p),
   damage:p=>{wear.value=clamp(p)}
 };
 let tiles=0,fasteners=0,mechanisms=0;
 body.traverse(node=>{
   if(node.userData.fasteners){
     fasteners+=node.userData.fasteners;tiles+=node.userData.parts;
   }else mechanisms+=node.userData.parts||0;
 });
 const parts=tiles+mechanisms+motors.userData.parts+cabin.userData.pieces+deck.userData.parts+equipment.userData.parts;
 g.userData={anchors,set,isHero:true,parts,tiles,fasteners};
 set.wings(opts.wings??1);set.throttle(opts.throttle??.72);
 set.gear(opts.gear??0);set.bayDoors(opts.bayDoors??0);set.damage(opts.damage??0);
 return g;
}
export async function createFighters({seed=73193}={}) {
 return {makeWarden:(opts={})=>makeWarden(opts,seed),makeHollow,makeMissile:missile,swarm:fleet};
}
