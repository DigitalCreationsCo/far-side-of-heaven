// District identifiers on existing lots are part of the saved-world API.
// Keep them and add the sovereign precinct containing each address.
const {abs,min,max,hypot,atan2}=Math
const extents=[
 ['heritage','Heritage Quarter',790,-1520,1268,1520],['lumen','Lumen Bay',482,-1550,852,1550],
 ['spires','The Spires',0,-760,550,125],['core','Core Precinct',-45,125,550,1060],
 ['terraces','The Terraces',-666,-760,0,125],['holo_arts','Holo Arts District',-666,125,-45,1060],
 ['orbital_port','Orbital Port',-666,-1500,550,-760],['groves','The Groves',-1510,-1500,-734,1380],
 ['spine','Maglev Spine',-734,-1440,-666,1330],['wild','The Wild',-1600,1380,550,1600],
 ['ocean','Pelagic Expanse',1260,-1600,1600,1600]]
export function precincts(city,keyWest){
 const {shoreX,bayShore}=city
 city.districtAt=(x,z)=>{
  if(x>790&&abs(z)<=1520&&x>=keyWest(z))return x>shoreX(z)?'ocean':'heritage'
  if(x>bayShore(z))return x>790&&abs(z)>1520?'ocean':'lumen'
  if(x< -1510||z>1380||z< -1500)return 'wild'
  if(z<=1330&&abs(x+700)<34)return 'spine'
  if(x<=-734||z>1060)return 'groves'
  if(z< -760)return 'orbital_port'
  return z<125?x<0?'terraces':'spires':x< -45?'holo_arts':'core'
 }
 city.isHeritage=(x,z)=>city.districtAt(x,z)==='heritage'
 city.precincts=extents.map(([id,name,a,b,c,d])=>({id,name,polygon:[[a,b],[c,b],[c,d],[a,d]]}))
 const zone=Object.fromEntries(city.precincts.map(d=>[d.id,d]))
 const coast=city.shoreline[0],key=city.shoreline[1]
 zone.heritage.polygon=[...key,...coast.slice().reverse()]
 zone.lumen.polygon=city.water.bay
 // Clip the mainland districts to the same measured bank polyline
 // used by the terrain mesh, retaining the square marina cut-out.
 const bank=(a,b)=>[[bayShore(a),a],...city.shoreline[2].filter(p=>p[1]>a&&p[1]<b),[bayShore(b),b]]
 zone.spires.polygon=[[0,-760],...bank(-760,125),[0,125]]
 zone.core.polygon=[[-45,125],...bank(125,1060),[-45,1060]]
 zone.spine.polygon=[[-734,-1500],[-666,-1500],[-666,1330],[-734,1330]]
 zone.groves.polygon=[[-1510,-1500],[-734,-1500],[-734,1330],[-666,1330],[-666,1060],...bank(1060,1380),[-1510,1380]]
 zone.ocean.polygon=[[790,-1600],[1600,-1600],[1600,1600],[790,1600],[790,1520],...coast.slice().reverse(),[790,-1520]]
 zone.wild.polygon=[[-1600,-1600],[550,-1600],[550,-1500],[-1510,-1500],[-1510,1380],...bank(1380,1600),[-1600,1600]]
 const names={deco_beach:'heritage',downtown:'spires',midtown:'core',las_palmas:'terraces',port:'orbital_port',suburb:'groves',wetland:'wild',bay:'lumen',highway:'spine',ocean:'ocean'}
 for(const d of city.districts){
  const area=zone[names[d.id]]
  d.name=area.name;d.precinct=area.id
 }
 city.districts.push({...zone.holo_arts,precinct:'holo_arts'})
 for(const e of city.roads.edges){
  const [x,,z]=e.points[0]
  const [X,,Z]=e.points.at(-1)
  e.precinct=city.districtAt((x+X)/2,(z+Z)/2)
  e.heritage=e.precinct==='heritage'&&e.kind!=='causeway'
 }
 for(const l of city.lots){
  const [a,,b]=l.polygon
  l.precinct=l.label==='stadium'?'core':l.label==='cruise'?'orbital_port':city.districtAt((a[0]+b[0])/2,(a[1]+b[1])/2)
  for(const p of l.parcels)p.precinct=l.precinct
 }
 city.core={x:108,y:0,z:583,height:3200,lotId:city.lots.find(l=>l.label==='stadium').id}
 // Uninterrupted processional approaches through the planted strips.
 // Derive the station from the surveyed endpoints, independent of road ids.
 for(const e of city.roads.edges){
  const [x,,z]=e.points[0],[X,,Z]=e.points.at(-1)
  if(x===0&&X===0&&z<583&&Z>583)e.portal=583-z
  if(z===700&&Z===700&&x<108&&X>108)e.portal=108-x
  if(e.portal)e.trees=e.trees.filter(t=>abs(t.d-e.portal)>12)
 }
 city.treeSlots=city.treeSlots.filter(t=>
  !(abs(t.x)<13.15&&abs(t.z-583)<12||abs(t.z-700)<13.15&&abs(t.x-108)<12))
 city.platforms=[[-912,662,53,13],[-821,766,34,8],[-661,672,45,18],[-354,732,47,12],[-176,663,32,8],
  [267,706,45,10],[383,642,39,8],[464,744,49,16],[857,673,52,11],[996,746,55,19],[1118,661,42,12]]
  .map(([z,x,radius,y],id)=>({id,x,y,z,radius,position:[x,y,z]}))
 const newNames={beach_drive:'Heritage Promenade',beach_club:'Archive Pavilion',downtown:'The Spires',las_palmas:'The Terraces',
  midtown:'Holo Arts District',stadium:'Meridian Core',port:'Orbital Port',cruise:'Skyliner Pier',suburb:'The Groves',
  highway:'Maglev Spine',north_causeway:'North Lumen Ribbon',south_causeway:'South Lumen Ribbon',wetland:'The Wild',police_station:'Warden Precinct'}
 for(const l of city.landmarks)if(newNames[l.id])l.name=newNames[l.id]
 city.landmarks.push({id:'core',name:'Meridian Core',x:108,z:583},{id:'lumen',name:'Lumen Bay',x:706,z:267})
 city.maglev=[]
 for(const [id,name] of ['Maglev Spine','North Lumen Ribbon','South Lumen Ribbon','Core Branch'].entries()){
  const links=city.roads.edges.filter(e=>id===0?e.name==='Route 9':id===3?e.name==='Centro Spur':e.kind==='causeway'&&e.points[0][2]===(id===1?-500:700))
  const points=links.flatMap((e,j)=>e.points.slice(j?1:0).map(([x,y,z])=>[x,y+.29,z]))
  const lengths=[0]
  for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+hypot(...points[i].map((x,k)=>x-points[i-1][k])))
  city.maglev.push({id,name,points,lengths,length:lengths.at(-1),width:5.8,speed:73,trackOffsets:[-3.92,3.92],edgeIds:links.map(e=>e.id)})
 }
}
export function landingSites(city){
 const pads=city.pads=[]
 const add=(kind,x,y,z,radius,heading,lot,parcel)=>{
  const id=pads.length
  const pad={id,x,y,z,position:[x,y,z],kind,radius,heading,lotId:lot?.id??null,parcelId:parcel?.parcelId??null,
   approach:[x,y+max(radius*1.6,13),z],inbound:null,outbound:null}
  pads.push(pad)
  if(lot)lot.padId??=id
  if(parcel)parcel.padId=id
  return pad
 }
 for(const lot of city.lots){
  for(const parcel of lot.parcels){
   const {front:{dir:[nx,nz],point:[X,Z]},depth:d,frontage:w,precinct}=parcel
   const point=(kind,v,h,r)=>add(kind,X-nx*v,h,Z-nz*v,r,atan2(nx,nz),lot,parcel)
   if(precinct==='groves'&&parcel.zoning==='house'){
    point('private',4.05,2.023,min(3.45,w*.22))
   }else if(precinct==='spires'&&lot.zoning==='highrise'){
    point('tower',-3.45,lot.id%2?150:300,7.55)
   }else if(lot.zoning==='container_yard'){
    point('port',d*.5,2.35,min(w*.375,d*.355,36))
   }else if(lot.zoning==='park'&&precinct!=='heritage'&&min(w,d)>18&&(lot.id%4===1||precinct==='core')){
    point('park',d*.5,2.024,min(w*.29,d*.29,7.7))
   }
  }
 }
 for(const p of city.platforms){
  const pad=add('platform',p.x,p.y+.145,p.z,10.3,Math.PI)
  p.padId=pad.id;pad.platformId=p.id
 }
}
