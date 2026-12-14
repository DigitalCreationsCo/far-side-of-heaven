// Pure geometry analysis shared by the vehicle damage worker and the
// synchronous fallback. Keep the payload free of renderer dependencies.
const {abs,min,max}=Math

// The mirror casings, chrome and indicators are joined as a sequence
// between the window sill and the stem. Bounds deliberately exclude the
// stem. Coordinates are Y-up, +Z aft in each of the six STR1 bodies.
const housings=[
  [.860,.894,1.036,-.538,-.323],[.875,.873,1.006,-.623,-.410],
  [.827,.876,1.024,-.459,-.247],[.904,1.026,1.159,-.746,-.619],
  [.951,1.109,1.242,-.836,-.711],[.878,1.065,1.250,-.761,-.634]
]

// Identify self-contained components against pristine vertex data. Never
// assume a particular triangle number or touch a shared body index. If a
// new mesh welds a component to its parent, leave the component attached.
export function measureParts({rest,idx,ids,variant}){
  const box=housings[variant]
  if(!box)return []
  const [x0,y0,y1,z0,z1]=box
  const ranges=[null,null,null]
  let cy=0,cz=0,n=0
  for(let i=0,j=0;i<ids.length;i+=2,j+=3){
    if(ids[i]!==12||rest[j+2]<1.8||abs(rest[j])>.31||rest[j+1]>.58)continue
    cy+=rest[j+1];cz+=rest[j+2];n++
  }
  cy/=n||1;cz/=n||1
  const height=variant>=3?.092:.073
  let last=-1,first=0,country=false
  for(let i=0,j=0;i<=rest.length/3;i++,j+=3){
    const x=rest[j],y=rest[j+1],z=rest[j+2]
    let slot=-1
    if(abs(x)>x0&&y>=y0&&y<=y1&&z>=z0&&z<=z1)slot=x<0?0:1
    else if(abs(x)<=.281&&abs(y-cy)<height&&z>=cz-.049&&z<cz+.014)slot=2
    if(last!==slot){
      if(last>=0&&(last!==2||country)&&i-first>(ranges[last]?.length??36)){
        ranges[last]={start:first,end:i,length:i-first,triangles:[]}
      }
      first=i;last=slot;country=false
    }
    if(ids[2*i]===12)country=true
  }
  // Determine ownership for all three pieces together. Most triangles
  // are shell geometry and need only one byte lookup on the first pass.
  const owner=new Uint8Array(rest.length/3)
  for(let i=0;i<3;i++){
    const range=ranges[i]
    if(!range)continue
    owner.fill(i+1,range.start,range.end)
    range.low=Infinity;range.high=-Infinity
  }
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],k=owner[a]
    if(!k)continue
    const b=idx[i+1],c=idx[i+2]
    if(owner[b]!==k||owner[c]!==k)continue
    const range=ranges[k-1]
    range.low=min(range.low,a,b,c);range.high=max(range.high,a,b,c)
    range.triangles.push(i)
  }
  // An adjacent mount may share the same bounding box. Ignore peripheral
  // vertices which did not form a complete triangle, then veto any piece
  // still welded to the shell or to another independently moving piece.
  for(let i=0;i<3;i++){
    const range=ranges[i]
    if(!range)continue
    if(range.triangles.length<=40){
      owner.fill(0,range.start,range.end)
      ranges[i]=null
    }else{
      owner.fill(0,range.start,range.low)
      owner.fill(0,range.high+1,range.end)
    }
  }
  for(let i=0;i<idx.length;i+=3){
    const a=owner[idx[i]],b=owner[idx[i+1]],c=owner[idx[i+2]]
    if(a===b&&b===c)continue
    if(a)ranges[a-1]=null
    if(b)ranges[b-1]=null
    if(c)ranges[c-1]=null
  }
  for(const [slot,range] of ranges.entries()){
    if(!range)continue
    const {low,high}=range
    let left=Infinity,top=-Infinity,right=-Infinity,bottom=Infinity,front=Infinity,back=-Infinity
    for(let i=low;i<=high;i++){
      const x=rest[3*i],y=rest[3*i+1],z=rest[3*i+2]
      left=min(left,x);right=max(right,x)
      bottom=min(bottom,y);top=max(top,y)
      front=min(front,z);back=max(back,z)
    }
    const plate=slot===2
    if(right-left<(plate?.48:.151)||top-bottom<.083||back-front<.014){
      ranges[slot]=null
      continue
    }
    ranges[slot]={
      slot,start:low,end:high+1,side:plate?0:slot===0?-1:1,
      center:[(left+right)*.5,(bottom+top)*.5,(front+back)*.5],
      half:[(right-left)*.5,(top-bottom)*.5,(back-front)*.5],
      triangles:new Uint32Array(range.triangles)
    }
  }
  return ranges
}
