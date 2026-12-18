import {plant} from './planting.js'
const {sin,cos,abs,min,max,hypot,atan2,PI}=Math
const tau=2*PI

// Local +Z is the street side on a courtyard and the tangent on a bridge.
// Each sweep shares the terrain batcher and the same ceramic material.
export function gardens(game,city,add,kit,light,pole){
 const {put}=kit,lookouts=[]
 function line(k,a,b,w,h){
  const x=b[0]-a[0],z=b[2]-a[2],l=hypot(x,z)
  const u=l>1e-5?z/l*w*.5:w*.5,v=l>1e-5?-x/l*w*.5:0
  const end=p=>[[u,v,0],[-u,-v,0],[-u,-v,h],[u,v,h]].map(([i,j,y])=>[p[0]+i,p[1]+y,p[2]+j])
  const c=end(a),d=end(b)
  for(let i=0;i<4;i++){const j=(i+1)%4;add(k,c[i],c[j],d[j],d[i])}
 }
 function frame([X,Y,Z],heading){
  const u=cos(heading),v=sin(heading)
  return (x,y,z)=>[X+x*u+z*v,Y+y,Z-x*v+z*u]
 }
 function tree(p,a,scale){
  plant(city,scale<1?'tree2':'tree0',p,a,.365*scale,.41*scale)
 }
 function path(q,green=false){
  const [x,y,z]=q.a,[X,,Z]=q.b
  const a=atan2(X-x,Z-z),L=hypot(x-X,z-Z)
  const f=frame(q.a,a),n=green?14:10
  const radius=t=>q.width*.5*(1+(green?.97:.137)*sin(t*PI)**2+(green?.091*sin(t*tau):.036*cos(t*tau)))
  const drift=t=>(green?1.25:.67)*sin(t*PI)
  const deck=(s,t,inset,h)=>f(drift(t)+s*(radius(t)-inset),h,t*L)
  const run=(k,s,t,r,h,w,H)=>line(k,deck(s,t,r,h),deck(s,t+1/n,r,h),w,H)
  for(let j=0;j<n;j++){
   const t=j/n,b=(j+1)/n
   add('gardenwalk',deck(-1,t,0,0),deck(1,t,0,0),deck(1,b,0,0),deck(-1,b,0,0))
   add('shell',deck(-1,t,.34,-.61),deck(1,t,.34,-.61),deck(1,b,.34,-.61),deck(-1,b,.34,-.61))
   for(const s of [-1,1]){
    add('shell',deck(s,t,.34,-.61),deck(s,t,0,.13),deck(s,b,0,.13),deck(s,b,.34,-.61))
    add('flux',deck(s,t,.13,-.33),deck(s,t,.089,-.219),deck(s,b,.089,-.219),deck(s,b,.13,-.33))
    const bank=green?1.69:1.01
    add('stator',deck(s,t,bank,0),deck(s,t,bank,.417),deck(s,b,bank,.417),deck(s,b,bank,0))
    add('planted',deck(s,t,bank,.417),deck(s,t,0,.417),deck(s,b,0,.417),deck(s,b,bank,.417))
    run('shell',s,t,bank,.416,.175,.13)
    run('stator',s,t,.174,1.07,.123,.088)
    run('flux',s,t,.174,1.153,.069,.042)
    const base=deck(s,t,.174,.4)
    line('shell',base,deck(s,t+.089/L,.174,.4),.084,.69)
    run('stator',s,t,.67,-.783,.44,.184)
    run('flux',s,t,.69,-.786,.059,.035)
    // Beds follow the curved lip. Turn the hanging vines outward, on
    // both rails, so their stems start in the soil rather than in mid-air.
    const count=max(1,Math.round(L/(n*3.15)))
    for(let i=0;i<count;i++){
     const m=j*count+i+q.id*.67+s,tc=t+(i+.5)/(n*count),w=L/(n*count)
     const l=deck(s,tc-.43*w/L,0,0),r=deck(s,tc+.43*w/L,0,0)
     const rot=atan2(r[0]-l[0],r[2]-l[2])+s*PI*.5
     plant(city,'canopyBed',deck(s,tc,bank*.47,.394),rot,w*1.18,(green?1.25:.91)+.24*sin(m*3.7),bank*1.14)
     if(cos(m*2.7)<.81)plant(city,'pendant',deck(s,tc,-.022,.521),rot,w*1.22,1.1+.48*sin(m*1.75),1.34)
     if(sin(m*8.4)>.42)plant(city,'lily',deck(s,tc,bank*.81,.411),m,.84)
    }
   }
   if(j%2===1){
    line('shell',deck(-1,t,.71,-.714),deck(1,t,.71,-.714),.29,.137)
    line('stator',deck(-1,t,.82,-.731),deck(1,t,.82,-.731),.058,.026)
   }
  }
  if(green)overlook(f,deck,L,q)
  // Two visitors can pause beside the planter without occupying the
  // central two metres used by through pedestrians.
  const t=green?.36:.61
  const seats=[-1,1].map(s=>{
   const [x,y,z]=deck(-1,t+s*.64/L,green?4.84:1.62,0)
   return {x,y,z,heading:a-(s<0?.32:2.31)}
  })
  lookouts.push({...seats[0],seats,standing:true})
  for(const side of [-1,1]){
   // These physics rails use the walking edge of the planter, leaving
   // open ends at the two terrace entrances.
   const count=green?12:4
   for(let j=0;j<count;j++){
    const r=green?1.57:.91,p=deck(side,j/count,r,0),b=deck(side,(j+1)/count,r,0)
    const len=hypot(b[0]-p[0],b[2]-p[2])
    game.physics.addBox({center:[(p[0]+b[0])*.5,y+.484,(p[2]+b[2])*.5],half:[.108,.5,len*.508],
     rotY:atan2(b[0]-p[0],b[2]-p[2]),tag:'garden rail'})
   }
   const anchor=deck(side,.5,green?.87:.5,.44)
   city.skyGardens.push({x:anchor[0],y:anchor[1],z:anchor[2],nx:cos(a)*side,nz:-sin(a)*side,width:L*.63,depth:green?1.61:.87,bridgeId:q.id})
   if(green||q.id%3!==2)tree(anchor,a,green?1.52:.92)
  }
  if(!green){
   for(const side of [-1,1]){
    const end=side<0?0:1
    const root=f(0,-.24,L*end)
    line('stator',f(-q.width*.48,-.53,L*end),f(q.width*.48,-.53,L*end),1.2,.53)
    for(const s of [-1,1])line('shell',root,deck(s,end-side*.246,.27,-.5),.38,.214)
   }
   const p=f(0,-.92,L*.5)
   light(...p,0x8bdfe5,74,16)
  }
 }
 // A pair of offset water gardens and a ribbed, split canopy on each
 // widened span. Keep the lookout below the floor of the 40 m airway.
 function overlook(f,deck,L,q){
  const style=q.index%3
  for(const s of [-1,1]){
   const start=s<0?.22:.36
   for(let j=0;j<6;j++){
    const u=start+j*.059,v=u+.059
    add('basin',deck(s,u,2.16,.063),deck(s,u,3.62,.063),deck(s,v,3.62,.063),deck(s,v,2.16,.063))
    for(const r of [2.13,3.66]){
     line('stator',deck(s,u,r,.029),deck(s,v,r,.029),.149,.119)
     line('flux',deck(s,u,r,.141),deck(s,v,r,.141),.058,.022)
    }
   }
   for(const t of [.14,.23,.77,.86]){
    tree(deck(s,t,.84,.44),s*t*11,1.62+.29*cos(t*19+q.index))
   }
   put('bench',...deck(s,.5,4.4,.02),q.angle-s*PI*.5)
   if(style===1&&s<0)continue
   const end=(t,r)=>{
    const u=sin(t*PI),wave=sin(t*PI*2)
    const off=(t-.5)*(style===0?53:37)+s*(style===1?0:7.3)
    const spread=(1-r)*(3.76+u*(style===1?3.66:2.43))+r*(5.34+u*3.71)
    const h=.62+u*(6.72+2.06*r)+1.22*wave+s*.61*wave
    return f(1.14+s*(spread-((1-r)*u*5.91)),h,L*.5+off)
   }
   for(let i=0;i<18;i++){
    const u=i/18,v=(i+1)/18
    for(let j=0;j<4;j++){
     const r=j/4
     add('awning',end(u,r),end(v,r),end(v,r+.25),end(u,r+.25))
    }
    for(const r of [0,1]){
     line('stator',end(u,r),end(v,r),.221,.119)
     line('flux',end(u,r),end(v,r),.138,.197)
    }
    if(i%3===0)line('shell',end(u,0),end(u,1),.16,.205)
   }
   for(const t of [0,1])line('shell',end(t,0).map((v,i)=>i===1?v-.62:v),end(t,1).map((v,i)=>i===1?v-.62:v),.24,.74)
   light(...f(s*3,5.4,L*.5),0xffd3a1,83,14)
  }
 }

 for(const q of city.skyBridges)path(q)
 for(const g of city.greenways){
  for(let j=1;j<g.points.length;j++){
   const a=g.points[j-1],b=g.points[j]
   path({a,b,id:-g.id-1,width:g.width,index:j+g.id,angle:atan2(b[0]-a[0],b[2]-a[2])},true)
   const p=g.anchors[j-1]
   if(!p)continue
   const f=frame([p.x,1.84,p.z],p.heading)
   // Split wishbones rise from the planted centre, clear of pod lanes.
   line('shell',f(0,0,-.51),f(0,0,.51),1.08,12.26)
   for(const s of [-1,1]){
    line('shell',f(0,11.32,0),f(s*4.19,15.83,s*5.92),.68,.46)
    line('stator',f(0,11.72,0),f(-s*3.37,15.88,s*4.21),.48,.286)
    line('flux',f(s*.536,.8,-.01),f(s*.536,11.8,.018),.081,.07)
   }
   pole(p.x,1.85,p.z,13,.55,'greenway')
  }
 }
 // Saddle membrane with asymmetric high and low corners. The edges
 // are cut concave to carry the shape into four tension attachments.
 function sail(f,x,z,w,d,y){
  const at=(u,v)=>{
   const s=2*u-1,t=2*v-1
   return f(x+s*w*(.435+.065*t*t),y+s*t*.83+.172*(s*s+t*t),z+t*d*(.43+.07*s*s))
  }
  for(let i=0;i<8;i++)for(let j=0;j<5;j++){
   const u=i/8,v=j/5
   add('awning',at(u,v),at(u+.125,v),at(u+.125,v+.2),at(u,v+.2))
  }
  for(const u of [0,1])for(const v of [0,1]){
   const p=at(u,v)
   line('stator',f(x+(u-.5)*w,0,z+(v-.5)*d-.047),f(x+(u-.5)*w,0,z+(v-.5)*d+.047),.096,p[1]-f(0,0,0)[1]+.128)
   pole(p[0],p[1]-y-1,p[2],y+1,.074,'canopy')
  }
  for(const u of [0,1])for(let j=0;j<8;j++)line('flux',at(j/8,u),at((j+1)/8,u),.043,.027)
 }
 function pool(f,x,z,w,d,jet){
  const centre=f(x,.18,z),scale=min(w*.3,1.5)
  function quad(k,w,d,h){
   const vertex=(i,j)=>{
    const p=f(x+i*w/2,h,z+j*d/2)
    // In nozzle radii and world orientation, just like the jet fixture.
    if(jet&&k==='basin')p.push(0,0,(p[0]-centre[0])/scale,(p[2]-centre[2])/scale,1)
    return p
   }
   add(k,vertex(-1,-1),vertex(1,-1),vertex(1,1),vertex(-1,1))
  }
  quad('stator',w+.31,d+.31,.094)
  quad('basin',w,d,.125)
  for(const s of [-1,1]){
   line('shell',f(x-w*.5,0,z+s*d*.5),f(x+w*.5,0,z+s*d*.5),.21,.21)
   line('flux',f(x-w*.5,.206,z+s*d*.5),f(x+w*.5,.206,z+s*d*.5),.047,.021)
   line('shell',f(x+s*w*.5,0,z-d*.5),f(x+s*w*.5,0,z+d*.5),.21,.21)
  }
  if(!jet)return
  put('jets',...centre,0,0,'',scale)
  light(...centre,0x7ad4e3,22,7)
 }
 // The basin survey marks emitter centres. Nature draws the streams,
 // refraction and spray. Only the bronze nozzle remains in the street kit.
 kit.model('jets',133,({pole,tube})=>{
  pole(0,-.042,0,.271,.114,0x74614d,13,14,.89)
  pole(0,.069,0,.239,.104,0xc4a177,13,14,.72)
  pole(0,.172,0,.154,.024,0x493d31,10,14)
  for(let j=0;j<7;j++){
   const u=cos(tau*j/7),v=sin(tau*j/7)
   tube([.086*u,.14,.086*v],[.135*u,.214,.135*v],.037,0xb99261,10,6,.85)
  }
 },false)
 kit.model('art',385,({sweep,pole})=>{
  pole(0,-.063,0,1.42,.33,0x433e35,10,12,.83)
  pole(0,.263,0,1.25,.081,0xddab76,10,16,.92)
  for(let i=0;i<3;i++){
   const at=t=>[sin(t+i*2.094)*1.06,2.96+cos(t)*2.78,cos(t+i*2.094)*1.04]
   const points=Array.from({length:24},(_,k)=>at(k*tau/24))
   sweep(points,[.112,.044,.093][i],[0xc48d52,0x7cc9c8,0x827453][i],i===1?18:10,true,32,6)
  }
 })
 for(const c of [...city.courtyards,...city.pocketParks]){
  const {x,y,z,width:w,depth:d,heading:a,kind}=c,f=frame([x,y,z],a)
  const quad=(mat,l,t,r,b,h)=>add(mat,f(l,h,t),f(l,h,b),f(r,h,b),f(r,h,t))
  quad('atrium',-w/2,-d/2,w/2,d/2,0)
  const green=kind==='orchard'
  const width=min(4.3,w*.21)
  for(const side of [-1,1]){
   const seat=side*(w*.5-width*.57)
   quad('lawn',seat-width*.5,-d*.467,seat+width*.5,d*.44,.029)
   for(let i=0;i<3;i++){
    const p=f(seat,.014,d*(i-1)*.331)
    tree(p,i,green?1.81:1.35)
    pole(...p,3,.196,'garden')
   }
   for(const t of [-.18,.14])put('bench',...f(seat-side*width*.73,.003,d*t),a-side*PI*.5)
  }
  if(kind==='forum'){
   const p=f(0,0,-d*.22);put('art',...p,a);pole(...p,4,1,'monument')
   sail(f,0,d*.187,w*.59,d*.326,4.83)
   pool(f,0,-d*.039,w*.414,1.5,false)
  }else if(green){
   pool(f,w*.081,0,w*.123,d*.84,false)
   sail(f,0,-d*.259,w*.65,d*.353,4.82)
  }else{
   pool(f,0,-d*.07,w*.431,d*.645,true)
   const p=f(0,0,d*.376)
   put('art',...p,a,0,'',.64);pole(...p,3.1,.7,'monument')
  }
 }
 return {sail,pool,frame,line,lookouts}
}
