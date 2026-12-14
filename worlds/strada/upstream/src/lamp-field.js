import {Vector4} from 'three'

// Six nearby cars share the specular road pass with the player. A traffic
// Motor can change owners, so sample its panels after crash history has been
// restored and always reset an unused (or newly repaired) slot to full light.
export const lampCount=6
const intact=new Vector4(1,1,1,1)
export function lampField(){
  return Array.from({length:lampCount+1},()=>intact.clone())
}
export function collectLamps(field,hero,neighbours,reflection){
  field[0].copy(hero.sampleLamps?.()??hero.lampHealth??intact)
  for(let i=1;i<field.length;i++){
    const car=neighbours[i-1]
    field[i].copy(car?.sampleLamps?.()??car?.lampHealth??intact)
  }
  reflection?.params.mirrorLamps?.value.copy(field[0])
}
