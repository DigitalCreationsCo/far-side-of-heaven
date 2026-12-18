// Records use the same local axes as the Nature nursery. Height and depth
// are explicit because a bed is stretched along, never across, its coping.
export function plant(city,species,[x,y,z],yaw,width,height=width,depth=width){
 city.publicPlantings.push({species,x,y,z,yaw,width,height,depth})
}

// Nature registers this public collection before private terrace gardens.
// One nursery owns the LOD pools, texture atlas and per-frame visibility.
export function nursery(city){
 const planted=new WeakSet()
 city.plantGrove=grove=>{
  if(planted.has(grove))return
  const species=new Set()
  for(const p of city.publicPlantings){
   grove.add(p.species,p.x,p.y,p.z,p.yaw,p.width,p.height,p.depth)
   species.add(p.species)
  }
  city.stats.publicPlantings=city.publicPlantings.length
  city.stats.publicSpecies=[...species]
  planted.add(grove)
 }
}
