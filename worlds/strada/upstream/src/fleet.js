// Local road traffic shares the three collision footprints, wheel offsets and
// swept chassis envelopes. Variant determines just the mesh, paint and roof.
// Keep its random stream independent of the traffic and time-trial simulation.
export const localVehicles=[
  'Viaggio Livia Turismo','Viaggio Rocca Q4','Viaggio Borgo Furgone'
]
const localPaint=[
  [0,4,0,5,6,7,3,5], [0,4,4,5,0,6,3,1], [4,4,2,6,1,3,4,4]
]
export function variantAt(id,d,direction){
  let x=Math.imul(Math.round(d*8)^(direction>0?0x4ab08325:0x688fd9dd),0x6b43a9b5)
  x=Math.imul(x^x>>>16,0x21f0aaad)
  return id+((x>>>0)<0xb3333333?3:0)
}
export function localTint(id,variant,base){
  return variant===id?base:localPaint[id][base]
}
export const fleetKey=t=>t.variant??t.id
export function fetchFleet(load){
  return Promise.all(Array.from({length:3+localVehicles.length},(_,i)=>load(i,true)))
}
