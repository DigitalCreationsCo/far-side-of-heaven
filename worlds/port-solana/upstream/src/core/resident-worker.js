import {prepareResident} from '../characters/wardrobe.js';
import {streamPools} from '../gameplay/stream.js';
import {rng} from './parallel.js';

// Ask the same factory that creates the live pool for its ordered descriptors.
// No scene, skeletons or vehicles are created on this side of the transfer.
// A shell is deliberately nonresident. streamPools discards it on release.
export async function descriptors(seed,quality){
  const jobs=[];
  await streamPools({
    render:{quality},rng:name=>rng(name,seed),yieldFrame:()=>Promise.resolve(),
    characters:{peds:[],create(options){jobs.push(options);return {rig:true}}}
  });
  return jobs
}

export async function generate({seed,quality,index,count},send){
  const jobs=await descriptors(seed,quality);
  for(let i=index;i<jobs.length;i+=count){
    const {data,transfer}=prepareResident(jobs[i],seed);
    send(data,transfer)
  }
}

if(typeof self!=='undefined'&&typeof document==='undefined'){
  self.onmessage=async({data})=>{
    try{
      await generate(data,(packet,buffers)=>self.postMessage(packet,buffers));
      self.postMessage({done:true})
    }catch{self.postMessage({failed:true})}
    self.close()
  }
}
