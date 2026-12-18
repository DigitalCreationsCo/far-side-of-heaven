// Address children in the parent's frontage coordinate system. Run after
// parcel clipping, using lot seeds only. No parent or street renumbering.
const roof=[0x744b39,0xa26749,0x895244,0x89766b,0x525553,0x98a4a2,0x69403a,0xbca995,0x646361,0x475462,0xc5b49a]
const paving=['broom_concrete','shell_pavers','red_pavers','old_concrete']
export function subdivide(lots,edges,stream){
 for(const l of lots){
  const random=stream(l.seed^0xb5721f91)
  const [a,b,c]=l.polygon,w=Math.hypot(a[0]-b[0],a[1]-b[1]),d=Math.hypot(c[0]-b[0],c[1]-b[1])
  const {dir:[nx,nz],point:[x,z],edge}=l.front
  const at=(u,v)=>[x-nz*u-nx*v,z+nx*u-nz*v]
  const street=edges[edge],local=street.kind==='street'
  const core=l.district==='las_palmas'&&z> -760||l.district==='midtown'||l.district==='downtown'
  const main=street.kind==='avenue'||street.name==='Kiln Arts Walk'
  const market=l.district==='las_palmas'&&z> -760
  const original=l.zoning
  const shop=original==='shop',home=original==='house',flat=original==='apartment'
  const retail=core&&(shop||market&&main&&flat)
  const infill=market&&local&&(shop||flat)&&d>=24&&random()<.38
  const narrow=home||flat&&!retail||infill
  let count=1
  if(narrow&&d>=22)count=Math.max(1,Math.min(Math.floor(w/12.4),Math.round(w/15.8)))
  else if(retail)count=Math.max(1,Math.min(Math.floor(w/8.35),Math.round(w/11.8)))
  const rearAlley=retail&&!infill&&d>=23?4.3:0
  l.parcels=[]
  let start=-w*.5
  for(let i=0;i<count;i++){
   const end=i===count-1?w*.5:start+(w*.5-start)/(count-i)
   const width=end-start,mid=(start+end)*.5
   const front={...l.front,point:at(mid,0)}
   let zoning=original,use=original
   if(infill){
    if(random()<.44){zoning='apartment';use='garden_apartment'}
    else{zoning='house';use=random()<.69?'duplex':'house'}
   }else if(retail){zoning='shop';use='shopfront'}
   else if(home&&d>24&&width>=15&&random()<.26)use='duplex'
   else if(flat&&l.district!=='deco_beach')use='garden_apartment'
   const house=zoning==='house',garden=use==='garden_apartment'
   const row=use==='shopfront'
   let setbacks={front:2.5,left:1,right:1,rear:2}
   if(row)setbacks={front:.22+random()*.48,left:i===0?.18:.045,right:i===count-1?.18:.045,rear:d>=29?10.6:Math.max(2,rearAlley)}
   if(house)setbacks={front:Math.min(d*.32,4.4+2.2*random()),left:1.28,right:1.32,rear:Math.min(d*.3,7.8)}
   if(garden)setbacks={front:1.85+random()*1.26,left:1.32,right:1.24,rear:Math.min(6,d*.19)}
   const driveway=house||['garage','gas_station','parking','warehouse','container_yard'].includes(zoning)?front.point:null
   const heightHint=row?random()<.44?[4.5,5.3]:random()<.79?[7.3,8.8]:[10,11.9]:
    use==='duplex'?[4,6.1]:house?[3.8,6.3]:garden?[6.5,10.6]:l.heightHint
   const poly=count===1?l.polygon:[at(start,0),at(end,0),at(end,d),at(start,d)]
   const houseRoof=roof[Math.floor(random()*roof.length)]
   // Copy only lot fields, never a reference back to the parent's child list.
   const {parcels:unused,...base}=l
   l.parcels.push({...base,index:i,parentId:l.id,parcelId:l.id+'/'+i,
    front,frontage:width,depth:d,polygon:poly,zoning,use,heightHint,setbacks,rearAlley,driveway,
    seed:i===0?l.seed:Math.floor(random()*4294967296),
    roofColour:house?houseRoof:0xb4ae9c,drivewayFinish:paving[Math.floor(random()*paving.length)],
    carport:house&&width>13&&random()<.6,pool:house&&d>=30&&width>=13.5&&random()<.37})
   start=end
  }
 }
}
