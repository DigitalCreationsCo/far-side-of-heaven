// Riva data uses the original scatter matrices. Slot 7 packs a botanical
// swatch and a local road station. Slot 17 is absolute for binary search.
import {binary} from './asset.js'
import {SITE} from './riva-sites.js'
export const version=0x31565352
export const period=3072
export function lowerSite(list,begin){
  let a=0,b=list.length/SITE
  while(a<b){
    const c=(a+b)>>>1
    if(list[c*SITE+17]<begin)a=c+1
    else b=c
  }
  return a*SITE
}
export function capacity(list,window){
  let low=0,max=0
  for(let i=0;i<list.length;i+=SITE){
    const start=list[i+17]-window
    while(low<i&&list[low+17]<start)low+=SITE
    max=Math.max(max,(i-low)/SITE+1)
  }
  return max
}
export function decodeRiva(data){
  const header=new Uint32Array(data,0,4)
  const {1:a,2:b,3:c}=header
  if(header[0]!==version||16+4*(a+b+c)*SITE!==data.byteLength)throw Error('Incorrect coastal survey')
  let start=16
  return [a,b,c].map(n=>{
    const field=new Float32Array(data,start,n*SITE)
    start+=field.byteLength
    return field
  })
}
export async function readRiva(){
  const response=await binary('./models/riva.bin')
  if(!response.ok)throw Error('Coastal survey unavailable')
  return decodeRiva(await response.arrayBuffer())
}
