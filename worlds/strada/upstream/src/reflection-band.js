// The road is a triangulated ribbon. Project its surveyed vertices into
// the reflected camera, rather than spending fill on ground under the
// horizon which can never be sampled. For all w > 0, y/w takes its maximum
// at a vertex. Verify the inequality for vertices behind the camera too:
// a triangle crossing the eye plane must also satisfy y <= upper * w.
export function reflectionBand(chunks,projection,height){
  const m=projection.elements
  let upper=-1,cap=Infinity
  for(const g of chunks.values()){
    const data=g.userData.asphalt
    if(!g.visible||!data)continue
    for(let i=0;i<data.length;i+=3){
      const x=data[i],y=data[i+1],z=data[i+2]
      const w=m[3]*x+m[7]*y+m[11]*z+m[15]
      const v=m[1]*x+m[5]*y+m[9]*z+m[13]
      if(w>0){
        if(v>w*upper)upper=v/w
      }else if(v>w*cap||w===0){
        if(w===0&&v>0)return height
        if(w<0)cap=v/w
      }
    }
    if(upper>.868||cap<upper)return height
  }
  // 6.1% for the largest ripple excursion plus a conservatively rounded
  // mip footprint and camera jitter. Only the moving view needs scissoring.
  return Math.min(height,Math.max(1,Math.ceil((upper*.5+.572)*height)+40))
}
