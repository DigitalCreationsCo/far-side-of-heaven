import * as T from 'three';
import {rng} from '../core/parallel.js';
import {person,tailoredGeometry} from './body.js';

// Transfer only the immutable buffers. Bones, material bindings and the
// per-actor coverage attribute belong to the scene on the drawing thread.
function pack(g,transfer){
  const attrs={};
  for(const [key,a] of Object.entries(g.attributes)){
    attrs[key]=[a.array,a.itemSize];
    transfer.push(a.array.buffer);
  }
  const index=g.index.array;
  transfer.push(index.buffer);
  return {attrs,index,groups:g.groups,shadow:g.userData.shadowCount};
}
function unpack(packet){
  const g=new T.BufferGeometry();
  for(const [key,[array,size]] of Object.entries(packet.attrs)){
    g.setAttribute(key,new T.BufferAttribute(array,size));
  }
  g.setIndex(new T.BufferAttribute(packet.index,1));
  for(const entry of packet.groups)g.addGroup(entry.start,entry.count,entry.materialIndex);
  g.userData.shadowCount=packet.shadow;
  g.setDrawRange(packet.shadow,packet.index.length-packet.shadow);
  g.boundingSphere=new T.Sphere(new T.Vector3(0,.91,0),1.35);
  return g;
}
export function prepareResident(options,seed=1){
  const game={rng:name=>rng(name,seed)},transfer=[];
  const body=person(game,options);
  body.random(); // The live rig samples its animation clock before the hair.
  const fine=pack(tailoredGeometry(body,1),transfer);
  const street=pack(tailoredGeometry(person(game,options),0),transfer);
  return {data:{options,seed:body.seed,world:seed,landmarks:body.landmarks,fine,street},transfer};
}

export function takeResident(game,options,body){
  const jobs=game.loading?.wardrobes;
  const packet=jobs?.get(body.seed);
  if(!packet||packet.world!==(game.params.seed??1))return;
  // An authored camera guest can reuse a gameplay seed with a different
  // wardrobe. Only consume the exact matching roster entry.
  const expected=packet.options;
  for(const name in options)if(options[name]!==expected[name])return;
  for(const name in expected)if(options[name]!==expected[name])return;
  jobs.delete(body.seed);
  if(packet.landmarks)body.landmarks=packet.landmarks;
  return {fine:unpack(packet.fine),street:unpack(packet.street)};
}
