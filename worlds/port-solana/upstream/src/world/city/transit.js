// Fixed kerbside infrastructure. Only the nearest stops borrow animated
// citizens; occupied seats retain their actor until the camera leaves.
const {sin,cos,PI}=Math
const bone=0xe8dfc8,carbon=0x24363b,brass=0xb08354,ice=0x85e5f3
export function transit(game,city,kit,art,light,pole){
 const {model,put}=kit
 model('podBay',213,({oval,box,tube,pole})=>{
  // A two-seat local pod locked into the charging shoe. The shell is
  // nested around the cabin, with a seam between glass and metal.
  box(0,.093,0,3.99,.178,1.895,carbon,10)
  box(0,.181,0,3.85,.037,1.826,brass,10)
  box(0,.233,0,2.7,.132,.78,carbon,10)
  oval(0,.722,0,3.87,.98,1.809,bone,10,14)
  oval(-.054,1.146,0,3.224,1.462,1.772,0x244252,10,16)
  oval(-.072,1.74,0,2.18,.361,1.33,bone,10,14)
  for(const s of [-1,1]){
   tube([-.94,1.721,s*.41],[-1.54,.89,s*.469],.041,bone,10)
   tube([.78,1.72,s*.46],[1.31,.947,s*.637],.038,bone,10)
   tube([.12,1.81,s*.394],[.15,.976,s*.88],.031,carbon,10)
   oval(.04,.781,.812*s,2.73,.38,.216,carbon,10,10)
   box(0,.722,.914*s,1.635,.038,.028,ice,18)
   oval(s*1.75,.72,0,.46,.53,1.13,carbon,10,12)
   box(s*1.983,.753,0,.034,.091,.778,s===1?ice:0xff7344,21)
   for(const x of [-1.24,1.24]){
    pole(x,.21,s*.531,.274,.238,carbon,10)
    pole(x,.327,s*.531,.279,.058,ice,18)
   }
  }
  tube([-2.23,.655,0],[-1.88,.511,.11],.093,carbon,10)
 })
 model('mailpad',126,({pole,box})=>{
  pole(0,.016,0,.924,.129,carbon,10,12,.95)
  pole(0,.145,0,.872,.052,ice,18,12)
  pole(0,.197,0,.801,.024,brass,10,12)
  pole(0,.218,0,.734,.022,carbon,10,12)
  for(let i=0;i<3;i++){
   const a=i*PI*2/3
   box(.436*sin(a),.246,.436*cos(a),.323,.018,.072,ice,18,[0,a,0])
  }
  box(-.146,.412,.016,.48,.358,.418,bone,10)
  box(-.146,.56,.016,.51,.059,.446,brass,10)
  box(-.146,.587,.016,.084,.02,.443,carbon)
 })
 model('stationSeat',151,({box,tube,face,bevel})=>{
  bevel(0,.211,-.076,3.42,.409,.414,carbon,13,undefined,.058)
  bevel(0,.417,-.014,3.76,.09,.548,bone,12)
  for(const x of [-1.61,0,1.61])bevel(x,.471,-.009,.057,.029,.472,brass,13)
  bevel(0,.72,-.26,3.75,.389,.103,brass,13,[-.19,0,0])
  box(0,.336,.208,3.33,.032,.069,ice,18)
  for(const s of [-1,1]){
   tube([s*1.941,0,-.22],[s*1.763,2.976,-.433],.069,brass,10)
   tube([s*1.941,.24,-.22],[s*1.855,1.37,-.305],.079,ice,18)
  }
  bevel(0,2.311,-.41,3.731,1.26,.104,carbon,13)
  face(0,2.311,-.343,3.58,1.18,23)
  face(0,2.311,-.483,3.58,1.18,23,[0,PI,0])
  box(0,2.946,-.408,3.727,.054,.134,ice,18)
 })
 const riders=[]
 let lastX=Infinity,lastZ=Infinity,lastY=Infinity
 game.events.on('ready',()=>{
  if(!game.characters?.create)return
  for(let i=0;i<4;i++){
   const s=city.podStops[i]?.seats[0]
   if(!s)break
   const c=game.characters.create({seed:75593+i*13,lod:1,position:[s.x,s.y,s.z],heading:s.heading})
   c.play('sit');riders.push(c)
  }
  const rank=city.podStops.slice()
  const lookouts=art.lookouts
  game.onBeforeRender(()=>{
   const {x,y,z}=game.camera.position
   if((x-lastX)**2+(z-lastZ)**2+(y-lastY)**2<22*22)return
   lastX=x;lastY=y;lastZ=z
   const distance=p=>(x-p.x)**2+(z-p.z)**2+(y-p.y)**2
   for(const p of rank)p.distance2=distance(p)
   let nearest
   for(const p of lookouts){
    p.distance2=distance(p)
    if(!nearest||p.distance2<nearest.distance2)nearest=p
   }
   rank.sort((a,b)=>a.distance2-b.distance2)
   // Hold a visible group together when a second stop comes closer.
   // Never seat the other pair on the same bench after a ranking change.
   const active=new Set()
   for(let i=0;i<riders.length;i+=2){
    const p=riders[i].stop
    if(p&&p.distance2<72*72)active.add(p)
   }
   let next=0
   for(let i=0;i<riders.length;i+=2){
    let p=riders[i].stop
    if(!p||p.distance2>=72*72){
     while(active.has(rank[next]))next++
     p=i===2&&nearest&&nearest.distance2<(rank[next]?.distance2??Infinity)?nearest:rank[next++]
    }
    if(!p)continue
    for(let j=0;j<2;j++){
     const c=riders[i+j],s=p.seats[j]
     if(!c?.alive||c.vehicle)continue
     if(c.stop!==p){
      c.position.set(s.x,s.y,s.z);c.heading=s.heading;c.lastFloor=s.y;c.stop=p
      c.play(p.standing?(j?'idle':'holoCall'):'sit')
     }
     c.object.visible=p.distance2<140*140
    }
   }
  })
 })
 return function install(e,side,lo,hi,seat){
  const major=e.kind==='avenue',local=e.precinct==='terraces'||e.precinct==='holo_arts'
  if(e.elevated||e.sidewalk.left<3.62||!major&&!local||hi-lo<24)return
  const L=hi-lo,phase=e.id+(side<0?3:0)
  function mount(t,r,shift,fn){
   const p=seat(lo+t*L,r,shift)
   if(!p)return false
   const f=art.frame([p.x,p.y,p.z],p.a)
   fn(p,f);return true
  }
  if((major&&phase%3===1||local&&phase%7===5)&&!(e.podInterchange&&side===-1)){
   mount(.42,4.29,1.63,(p,f)=>{
    const {x,y,z,a}=p
    art.sail(f,0,.01,7.55,2.88,4.21)
    const chair=f(0,.006,-.49)
    put('stationSeat',...chair,a,phase%12,phase%16)
    const seats=[-.82,.82].map(u=>{
     const [x,y,z]=f(u,.01,-.414)
     return {x,y,z,heading:a}
    })
    city.podStops.push({x,y,z,heading:a,seats,edgeId:e.id})
    light(...f(0,3.21,0),0xffdfb2,39,12)
   })
  }
  if(major&&phase%3===2||local&&phase%9===0){
   mount(.42,3.06,1.43,(p,f)=>{
    put('podBay',p.x,p.y,p.z,p.a)
    const c=f(-2.38,0,0)
    put('recharge',...c,p.a);pole(...c,1.69,.293,'charger')
    game.physics.addBox({center:f(0,.941,0),half:[1.9,.879,.864],rotY:p.a,tag:'charging pod'})
    city.chargingDocks.push({x:p.x,y:p.y,z:p.z,heading:p.a,edgeId:e.id})
   })
  }
  if(major&&phase%3===0||local&&phase%6===3)mount(.29,3.6,1.55,(p,f)=>{
   art.pool(f,0,0,5.73,1.85,true)
   for(const s of [-1,1])put('bench',...f(s*2.16,.036,-1.29),p.a)
  })
  if(major||phase%3===1)mount(.814,1.16,1.31,p=>{
   put('mailpad',p.x,p.y,p.z,p.a)
   city.deliveryPads.push({x:p.x,y:p.y+.245,z:p.z,heading:p.a,edgeId:e.id,radius:.85})
  })
  if(major&&phase%4===2)mount(.69,1.13,1.44,p=>{
   put('art',p.x,p.y,p.z,p.a,0,'',.52);pole(p.x,p.y,p.z,2.62,.64,'sculpture')
  })
 }
}
