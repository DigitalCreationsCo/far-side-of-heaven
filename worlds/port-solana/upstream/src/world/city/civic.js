// Shared meshes for the public and municipal uses in otherwise unaddressed
// parts of a block. One instance per site, one draw per visible archetype.
export function civic(game,city,kit,add,light){
 const {model,put}=kit,{PI,sin,cos}=Math
 const zinc=0x938e82,wood=0x916449,steel=0x606360,linen=0xe0d9c6,stone=0x958c7f,tar=0x323b39,glass=0x384e56
 const wall=0xd2ba90,ochre=0xc38b37,tile=0x975238
 model('allotments',720,({box,pole,tube})=>{
  // Cedar sleepers and separate raised beds. Low bows carry irrigation lines.
  for(let i=0;i<6;i++)for(let j=0;j<2;j++){
   const x=i*3.49-8.73,z=j*7.09-3.54
   box(x,.132,z,2.08,.275,5.22,wood)
   box(x,.275,z,1.89,.082,5.02,0x523924)
   for(let k=-1;k<2;k++)box(x+k*.57,.364,z,.412,.226+(i%3)*.081,4.8,[0x747a32,0x556632,0x80914c,0x454d21][(i+j+k+1)%4])
   for(const side of [-1,1])box(x+side*.991,.31,z,.088,.153,5.14,0xa08a62)
  }
  for(const x of [-11,11])for(const z of [-7,7])pole(x,0,z,.069,1.81,wood,0,5)
  tube([-11,1.65,-7],[-11,1.65,7],.045,zinc)
  box(0,1.025,-8,3.1,2.05,2.7,0x677766)
  box(0,2.14,-8,3.52,.17,3.13,0x939897,10,[-.09,0,0])
  box(.36,.95,-6.62,1.13,1.9,.1,wood)
 })
 model('shadehouse',965,({box,pole,tube})=>{
  for(let i=0;i<4;i++){
   const x=i*9.84-14.76
   for(const s of [-1,1]){
    box(x+s*2.15,3.49,0,4.68,.085,22.11,i===0?0xb7aea0:0x49625a,0,[0,0,-s*.324])
    box(x+s*3.02,.67,0,1.89,.63,20.37,0x405126)
    box(x+s*1.33,.55,0,1.12,.58,20.19,0x798042)
    for(const z of [-11,-5.5,0,5.5,11])pole(x+s*4.34,0,z,.076,2.94,steel,10,4)
    for(const z of [-11,0,11])tube([x+s*4.48,2.83,z],[x,4.32,z],.074,zinc,10,4)
   }
   box(x,4.22,0,.22,.16,22.37,zinc,10)
  }
 })
 model('ballfield',1050,({box,pole,tube})=>{
  for(const s of [-1,1]){
   const x=24*s
   for(const end of [-1,1])pole(x,0,3.05*end,.068,2.18,linen,0,6)
   box(x,2.16,0,.136,.14,6.24,linen)
   for(const z of [-3.05,3.05])tube([x,2.19,z],[x+s*1.31,.02,z],.053,linen,0,5)
   for(let i=0;i<5;i++){
    const z=13.54+i*.736
    box(s*8,.48+i*.366,z,13.2,.135,.532,i%2?0xa2a5a0:0xc6c7c4,10)
    for(let j=-1;j<=1;j++)box(s*8+j*5.56,.23+i*.183,z,.17,.46+i*.366,.41,steel,10)
   }
   for(const h of [-1,1]) {
    const X=s*27,Z=h*15.4
    pole(X,0,Z,.145,11.5,steel,10,7,.64)
    box(X,11.47,Z,2.61,1.23,.31,steel,10)
    box(X,11.44,Z-.192*h,2.48,1.04,.14,0xfff2d4,8)
   }
  }
 })
 model('racquet',1080,({box,pole,tube})=>{
  for(const side of [-1,1]){
   for(let i=0;i<6;i++)pole(side*16.1,0,i*5-12.5,.061,3.61,steel,10,5)
   for(let y of [.28,3.56])box(0,y,side*12.51,32.2,.081,.085,steel,10)
   for(let x of [-8,0,8])pole(x,0,side*12.51,.058,3.62,steel,0,5)
   for(let i=0;i<4;i++)box(0,.354+i*.227,side*6,.038,.198,10.68,i===3?linen:tar)
   for(let z of [.6,11.4])pole(0,0,side*z,.059,1.16,steel,0,6)
  }
 })
 model('chapel',1100,({box,pole,tube})=>{
  box(0,3,-4.2,12.7,6,14.59,0xe4d6bb)
  for(const s of [-1,1]){
   box(s*3.29,7.57,-4.16,7.91,.32,15.78,0x875045,0,[0,0,-s*.48])
   for(let i=0;i<4;i++){
    const z=i*3.48-9.57
    box(s*6.382,3.43,z,.135,3.43,1.82,glass)
    box(s*6.49,2.9,z+1.65,.57,5.8,.53,wall)
    box(s*6.477,3.43,z,.075,3.47,.095,linen)
   }
  }
  for(let i=0;i<17;i++)box(0,6+i*.19,2.97,12.51-i*.732,.211,.28,linen)
  box(-4.61,5.33,2.26,3.16,10.65,3.41,linen)
  box(-4.61,10.67,2.26,3.48,.22,3.59,stone)
  pole(-4.61,10.78,2.26,2.169,3.71,0x53645e,0,4,.012)
  for(const s of [-1,1])box(-4.61,9.2,2.26+1.731*s,1.82,2.01,.165,tar)
  box(0,1.65,3.16,2.55,3.27,.29,0x664635)
  box(0,5.95,3.26,.28,3.34,.19,0xc1ab73)
  box(0,6.53,3.26,1.85,.27,.19,0xc1ab73)
  for(let i=0;i<3;i++)box(0,.095+i*.175,4.36-i*.38,4.64,.17,1.26,0xe3dbcd)
 })
 model('works',1390,({box,tube})=>{
  for(let i=0;i<=4;i++){
   const y=i*3.21
   box(-2,y,-1,21.44,.35,15.87,stone)
   for(let j=-1;j<2;j++)for(const k of [-1,1])box(-2+j*9.6,y+1.55,k*6.76-1,.463,3.12,.463,stone)
   if(i>0)box(-2,y+.612,6.85,21.36,.18,.096,ochre)
  }
  box(-3,7.73,-1,3.88,15.48,4.44,0xaba093)
  for(const s of [-1,1])for(const j of [-1,1])box(12+s*.95,13,1+j*.95,.14,26,.14,ochre)
  for(let i=0;i<12;i++)for(const s of [-1,1]){
   tube([11,i*2.11,1+s*.95],[13,(i+1)*2.11,1+s*.95],.081,ochre,0,4)
   tube([12+s*.95,i*2.11,0],[12+s*.95,(i+1)*2.11,2],.081,ochre,0,4)
  }
  box(12,25.25,1,3.76,1.01,3.84,steel)
  box(10.27,26.84,2.05,1.73,2.58,1.62,glass)
  box(5.13,28,1,29.08,.195,1.78,0xc99430)
  box(5.13,29.43,1,29.08,.155,.18,ochre)
  box(17.94,27.83,1,3.02,2.31,2.15,stone)
  for(let j=0;j<18;j++)tube([-9+j*1.58,j%2?29.43:28,1],[-7.42+j*1.58,j%2?28:29.43,1],.068,ochre,0,4)
  tube([-5,27.87,1],[-5,19.42,1],.034,tar,0,4)
  box(-5,19.61,1,.51,.83,.39,ochre)
  for(const s of [-1,1]){
   box(0,1.24,s*14.73,33.18,2.48,.16,0x3b6873)
   box(s*16.51,1.24,0,.16,2.48,29.46,0x445c5c)
   for(let j=-5;j<=5;j++)box(j*3,1.34,s*14.83,.107,2.68,.088,zinc)
  }
 })
 model('serviceDepot',1010,({box})=>{
  box(0,3.9,-4.68,42,7.8,18.8,0xaaafa6)
  for(const s of [-1,1])box(0,8.51,-4.68+s*4.93,43.48,.18,10.05,0x829397,10,[s*.148,0,0])
  for(let i=0;i<6;i++){
   const x=i*6.7-16.75
   box(x,2.64,4.79,5.32,5.28,.18,steel)
   for(let j=0;j<4;j++)box(x,1+j*1.1,4.913,5.17,.043,.05,tar)
   box(x,5.99,5.11,5.9,.19,1.01,0x50777d)
   box(x,8.71,-1.25,2.37,.65,3.06,zinc)
   box(x,9.29,-1.25,1.85,.53,2.48,linen)
  }
 })
 model('jetty',740,({box,pole})=>{
  // Five centimetres of camber down to the lower floating landing.
  for(let i=0;i<34;i++){
   const x=i*.361
   box(x,1.88-i*.024,0,.352,.16,2.42,i%4?0x856344:0x735438,0,[0,0,-.066])
  }
  for(const s of [-1,1]){
   box(12.16,1.09,3.23*s,2.81,.2,6.55,wood)
   for(let j=0;j<4;j++){
    const x=j*3.56
    pole(x,-2.4,s*1.19,.115,4.96-.2*j,wood,0,6)
    box(x,2.47-.2*j,s*1.19,.251,.091,.251,linen)
   }
  }
  for(const z of [-6.22,-3,0,3,6.22])pole(13.57,-2.4,z,.165,4.28,wood,0,7)
 })
 for(const {x,z} of city.smallDocks){
  put('jetty',x,0,z,0)
  const p=(u,v)=>[x+u,1.96-u*.066,z+v]
  add('landing',p(0,-1.22),p(10.81,-1.22),p(10.81,1.22),p(0,1.22))
  add('landing',p(10.81,-6.52),p(13.59,-6.52),p(13.59,6.52),p(10.81,6.52))
 }
 const ids={garden:'allotments',field:'ballfield',tennis:'racquet',works:'works',nursery:'shadehouse',depot:'serviceDepot',church:'chapel'}
 for(const site of city.civicSites){
  const {x,z,w,d,use}=site
  const pitch=use==='field'||use==='tennis'
  const ground=pitch?1.835:use==='depot'||use==='cars'||use==='church'?1.815:1.768
  const block=(u,v,width,depth,h)=>game.physics.addBox({center:[x+u,ground+h/2,z+v],half:[width/2,h/2,depth/2],rotY:0,tag:'structure'})
  if(ids[use])put(ids[use],x,ground,z,0)
  if(use==='church')block(0,-4.1,12.69,14.9,8)
  if(use==='depot')block(0,-4.68,42,18.8,8.2)
  if(use==='works')block(0,0,33.1,29.43,3.3)
  if(use==='garden')block(0,-8,3.1,2.7,2.1)
  if(use==='field')for(const s of [-1,1])block(s*8,15.1,13.2,3.5,1.92)
  if(use==='field'||use==='tennis'||ground>1.8){
   const a=use==='tennis'?16.32:w/2,b=use==='tennis'?12.7:d/2
   const p=(u,v)=>[x+u,ground,z+v,x+u,z+v,u,v,use==='tennis'?-1:w,d]
   add('court',p(-a,-b),p(a,-b),p(a,b),p(-a,b))
  }
  if(ground>1.8&&!pitch){
   for(const s of [-1,1]){
    const u=x+s*(w*.5-1.12),v=z-1.87
    put('cobra',u,ground,v,-s*PI*.5);block(u-x,v-z,.29,.29,8)
    light(u-s*2.65,ground+9.44,v,0xffdaa8,99,26,{direction:[0,-1,0],angle:1.32,penumbra:.34})
   }
   if(use==='cars'){
    for(let i=-2;i<=2;i++)put('bollard',x+3.2*i,ground,z-d*.5+.36,0)
    put('blade',x+11,ground,z+d*.5-.28,0,0,'AUTO MARKET')
   }
  }
 }
}
