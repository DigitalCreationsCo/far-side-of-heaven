import {command,prow,keel,yard} from './superstructure.js';
import {carapace,shop,V} from './plating.js';
import {outriggers} from './sponsons.js';
import {nacelle,vanes} from './drives.js';

export function build(k,i=0) {
  const g=shop(k),age=[.29,.83,.48,.25,.94,.61][i];
  carapace(k,g,i,age);
  for(const s of [1,-1]){
    nacelle(k,g,i,s,age);
    vanes(k,i,s);
  }
  k.anchors.spinal=V(0,0,-150);
  k.anchors.reactor=V(0,0,39);
  command(k,i);prow(k,i);keel(k,i);yard(k,i);
  for(const s of [1,-1])outriggers(k,i,s,age);
  g.flush();
  return {};
}


