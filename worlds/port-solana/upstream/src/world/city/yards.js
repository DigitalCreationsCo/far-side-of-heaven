import {wall} from './mesh.js'

export function serviceCourts(game,city,kit,add){
 const {model,put}=kit
 const rng=game.rng('city:salvage')
 const {sin,cos,PI}=Math
 model('gatepost',198,({box,pole,face})=>{
  pole(0,0,0,.068,2.56,0x959c94,10,8)
  for(const y of [.26,1.94,2.48])pole(0,y,0,.088,.104,0x48463b,10,8)
  box(0,.25,0,.289,.5,.287,0xa69e8a)
  box(0,1.571,.083,.885,.376,.037,0x474b44,10)
  face(0,1.571,.105,.867,.348)
 })
 model('pallet',144,({box})=>{
  for(let i=0;i<3;i++)box(0,.076,.494*(i-1),1.388,.151,.105,0x72604a)
  for(let i=0;i<7;i++)box((i-3)*.198,.173,0,.148,.054,1.134,i%2===1?0xa38961:0xb59169)
 })
 model('salvage',166,({box,tube})=>{
  for(let i=0;i<27;i++){
   const phi=rng()*PI*2,d=rng()*1.73
   box(cos(phi)*d,(1.73-d)*.24,sin(phi)*d*.743,.19+rng()*.52,.109+rng()*.35,.235+rng()*.36,
    [0x857869,0xb08f74,0x999084,0x9f6a4a,0xddd3ba,0x615e51][i%6],0,[rng()*.87,phi,rng()*.67])
  }
  for(let i=0;i<4;i++){
   box(.32,.485+.052*i,.17,.22,.058,2.58,[0x917355,0x7d6252][i%2],0,[.21,i*.31-.41,-.01])
  }
  for(let i=0;i<3;i++)tube([1.326+i*.19,.09,-.82],[1.54+i*.19,.107,.94],.09,0x915132,0,6)
 })
 model('discardedSettee',215,({box,pole})=>{
  const vinyl=0x875941,cloth=0x94775e
  box(0,.26,0,2.16,.33,.88,vinyl)
  for(const s of [-1,1]){
   box(.955*s,.487,0,.239,.444,.917,vinyl)
   box(.424*s,.415,.058,.816,.186,.697,s>0?cloth:0x907257,0,[.064,0,s*.058])
   box(.424*s,.688,-.333,.827,.674,.228,cloth,0,[-.16,s*.056,0])
   for(const v of [-.34,.34])pole(s*.89,0,v,.057,.125,0x402c1b,0,4)
  }
  box(.55,.79,.226,.424,.183,.431,0x897662,0,[.34,.24,-.51])
 },false)
 model('tuft',139,({box})=>{
  for(let i=0;i<11;i++){
   const a=i*2.4,h=.22+rng()*.44
   box(sin(a)*.19,h*.32,cos(a)*.19,.047,h,.014,[0x868442,0x707531,0x5b6628,0xb29958][i%4],0,[rng()*.94,a,rng()*.28])
  }
 },false)
 for(const y of city.serviceYards){
  const {x,z,dx,dz,nx,nz,yaw,hw,d}=y
  const pos=(u,v)=>[x+dx*u+nx*(v-d*.5),z+dz*u+nz*(v-d*.5)]
  function fence(u,v,angle){
   const [a,b]=pos(u,v)
   put('mesh',a,1.762,b,angle)
   game.physics.addBox({center:[a,2.89,b],half:[2,1.14,.048],rotY:angle,tag:'fence'})
  }
  for(const s of [-1,1]){
   for(let i=2;i<=d-2;i+=4)fence(s*hw,d-i,yaw-y.side*PI*.5)
   for(let i=6;i<hw;i+=4)fence(s*i,0,yaw)
   const [X,Z]=pos(s*4,0)
   put('gatepost',X,1.762,Z,Math.atan2(-nx,-nz),0,s>0?'PRIVATE':'KEEP OUT')
  }
  if(y.tag||y.sand){
   const [a,b]=pos(1.69,d-1.48)
   put('discardedSettee',a,1.78,b,yaw+(y.side===1?PI:0)+.11)
   game.physics.addBox({center:[a,2.151,b],half:[1.07,.38,.43],rotY:yaw+.11,tag:'debris'})
  }
  const [u,v]=pos((y.sand?-1:1)*(hw-2.7),2.34)
  for(let j=0;j<(y.sand?3:1);j++)put('pallet',u,1.762+j*.209,v,yaw+.12*j)
  if(y.tag){
   const a=pos(-hw,d-.116),b=pos(hw,d-.116),c=pos(hw,d+.116),f=pos(-hw,d+.116)
   wall(add,'seawall',a,b,1.745,3.92);wall(add,'seawall',c,f,1.745,3.92)
   wall(add,'seawall',b,c,1.745,3.92);wall(add,'seawall',f,a,1.745,3.92)
   add('pier',...[a,b,c,f].map(([x,z])=>[x,3.92,z]))
   const [X,Z]=pos(0,d)
   game.physics.addBox({center:[X,2.83,Z],half:[hw,1.08,.117],rotY:yaw,tag:'wall'})
  }else for(let i=2-hw;i<hw;i+=4)fence(i,d,yaw)
  for(const s of [-1,1]){
   const [a,b]=pos(s*(hw-3.87),d*(.3+rng()*.44))
   put('salvage',a,1.765,b,yaw+rng()*1.7325,0,'',.75+rng()*.48)
   for(let i=0;i<9;i++){
    const [x,z]=pos(s*(hw-.4-rng()*1.93),.22+rng()*(d-.4))
    put('tuft',x,1.762,z,rng()*PI)
   }
  }
 }
}

