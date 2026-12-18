const zinc=0x959c98,alloy=0xbbbfb5,cream=0xe1ded4,ink=0x242b2d,teal=0x206773
export function streetKit({model}){
 model('cabinet',177,({box,face})=>{
  box(0,.11,0,.99,.22,.68,0x8a857b)
  box(0,.845,0,.857,1.279,.513,0x859084,10)
  box(0,1.506,0,.923,.075,.573,alloy,10,[-.075,0,0])
  box(0,.849,.273,.761,1.167,.04,alloy,10)
  box(.273,.853,.31,.046,.264,.047,ink,10)
  box(-.165,.857,.302,.293,.19,.02,0xddae38)
  for(let j=0;j<7;j++)box(0,.39+j*.037,.305,.58,.016,.02,0x555952,10)
  for(const x of [-.28,-.065,.14])box(x,1.183,.307,.134,.117,.016,x<0?cream:teal)
  face(-.135,.871,.315,.207,.068)
 })
 model('meter',132,({box,pole,oval})=>{
  pole(0,0,0,.037,1.11,zinc,10,6)
  pole(0,0,0,.065,.171,ink,10,6,.73)
  box(0,1.155,0,.167,.311,.129,0x4c5255,10)
  oval(0,1.303,0,.206,.167,.141,zinc,10,8)
  box(0,1.148,.066,.12,.014,.015,ink)
  box(0,1.261,.067,.139,.094,.019,0x10312a)
  box(0,1.262,.083,.091,.041,.015,0x75aa90,8)
  box(0,1.38,0,.077,.016,.046,0xb2442a)
 },false)
 model('camera',213,({box,pole,tube,oval})=>{
  pole(0,0,0,.083,5.82,zinc,10,8,.71)
  box(0,1.792,0,.343,.599,.29,0x80918c)
  box(0,1.84,.149,.262,.354,.031,alloy)
  box(0,5.677,.282,.081,.092,.64,alloy,10)
  box(0,5.499,.585,.258,.248,.294,cream)
  oval(0,5.381,.585,.248,.24,.253,0x132329,10,10)
  box(0,4.166,.122,.473,.591,.082,teal)
  tube([0,5.238,0],[0,5.617,.39],.034,zinc,10,6)
  box(0,4.168,.167,.294,.18,.027,cream)
  tube([0,4.167,.185],[0,4.167,.199],.061,teal,0,8)
 })
 model('wheelBin',157,({box,pole,tube})=>{
  box(0,.496,0,.61,.849,.626,0x2a5141)
  box(0,.914,0,.67,.063,.656,0x162f29)
  box(0,.971,0,.667,.099,.684,0x28868a)
  box(0,1.036,0,.39,.033,.31,0x2d8083)
  for(const s of [-1,1])tube([s*.244,.107,-.229],[s*.322,.107,-.229],.105,ink,0,7)
  box(0,.711,.318,.241,.117,.012,0xb4cab9)
 })
 for(const [name,w,h,H] of [['transit',.561,.917,2.89],['oneWay',1.11,.387,2.72],['curbSign',.478,.664,2.51],['warning',.638,.638,2.56]]){
  model(name,212,({box,pole,face})=>{
   pole(0,0,0,.036,H+.046,zinc,10,6)
   const z=.067,tilt=name==='warning'?Math.PI*.25:0
   box(0,H-h*.5,z,w,h,.031,alloy,10,[0,0,tilt])
   face(0,H-h*.5,z+.019,w-.012,h-.012,1,[0,0,tilt])
   if(name==='transit'){
    box(0,1.62,z,.324,.493,.061,teal)
    box(0,1.62,z+.034,.295,.465,.016,cream)
    for(let i=0;i<9;i++)box(-.026,1.791-i*.039,z+.045,.209,.01,.011,zinc)
   }
  },false)
 }
}

// Align the three phases to the actual crossarm pins. A fourth, lower run
// follows the utility boxes. Continue the wire across matching intersections.
export function utilities(add,put,pole){
 const ends=new Map()
 function wire(a,b){
  const L=Math.hypot(a.x-b.x,a.z-b.z)
  if(L<8||L>75)return
  const sag=Math.min(1.49,L*.027),n=Math.max(5,Math.ceil(L/5))
  for(const off of [-1.08,0,1.08,.294]){
   const lower=off===.294,h=lower?6.98:10.416,r=lower?.067:.038
   const x=a.x-a.dz*off,z=a.z+a.dx*off,X=b.x-b.dz*off,Z=b.z+b.dx*off
   let prev
   for(let i=0;i<=n;i++){
    const t=i/n,y=a.y+h+(b.y-a.y)*t-sag*4*t*(1-t)*(lower?.77:1)
    const p=[x+t*(X-x),y,z+t*(Z-z)]
    if(prev)add('wire',prev,p,[p[0],p[1]+r,p[2]],[prev[0],prev[1]+r,prev[2]])
    prev=p
   }
  }
 }
 function end(n,a){
  const other=ends.get(n)||[]
  for(const q of other)if(a.dx*q.dx+a.dz*q.dz>.91)wire(a,q)
  other.push(a);ends.set(n,other)
 }
 return (e,lo,hi,point,offset,reserve)=>{
  const length=hi-lo
  if(length<24)return
  const count=Math.max(2,Math.floor((length-12)/31)+1)
  let first,last
  for(let j=0;j<count;j++){
   const station=lo+6.25+(length-12.5)*j/(count-1)
   for(const delta of [0,2,-2,4,-4,6,-6,8,-8]){
    const d=station+delta
    if(last&&d<last.d+12||!reserve(d,.47))continue
    const p=point(d,offset)
    p.d=d
    put('pole',p.x,p.y+.15,p.z,p.angle);pole(p.x,p.y+.15,p.z,10,.16)
    if(last)wire(last,p)
    first??=p;last=p
    break
   }
  }
  if(first&&first.d<lo+16)end(e.from,first)
  if(last&&last.d>hi-16)end(e.to,last)
 }
}

export function regulation(g,label){
 const text=(t,x,y,h,width,color='#162025')=>{
  g.save();g.translate(x,y);g.scale(4,1);g.fillStyle=color;g.font='900 '+h+'px Arial'
  g.fillText(t,0,0,width/4);g.restore()
 }
 const red='#a02920',white='#efeede',blue='#07556d',black='#142022'
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
 rect(0,0,512,96,white)
 if(label==='ONE WAY R'||label==='ONE WAY L'){
  rect(0,0,512,96,black)
  const left=label.endsWith('L')
  g.save();if(left){g.translate(512,0);g.scale(-1,1)}
  g.fillStyle=white
  g.fill(new Path2D('M20 19H384V5L498 48 384 91V77H20Z'));g.restore()
  text('ONE WAY',left?304:208,50,42,339)
 }else if(label==='TRANSIT'){
  rect(0,0,512,55,blue)
  rect(0,55,512,6,'#ef8546')
  text('SOL',256,17,31,392,white);text('TRANSIT',256,43,20,415,white);text('BUS STOP',256,79,21,448,blue)
 }else if(label==='CROSSING'){
  rect(0,0,512,96,'#f9b821')
  g.save();g.translate(256,48);g.scale(5.33,1);g.rotate(Math.PI*.25)
  g.fillStyle=black;g.beginPath();g.arc(4,-27,6.4,0,Math.PI*2);g.fill()
  g.strokeStyle=black;g.lineWidth=7;g.lineCap='round'
  g.stroke(new Path2D('M3-17L-2 5 -15 25M-1 4L18 24M-16 3L-12 -9 3 -17 9 -3 17 3M-27 33H28'))
  g.restore()
 }else if(label==='NO PARKING'||label==='LOADING'){
  text(label==='LOADING'?'LOADING':'NO',256,15,22,432,red)
  text(label==='LOADING'?'ZONE':'PARKING',256,39,21,425,red)
  text(label==='LOADING'?'15 MIN':'ANY TIME',256,64,16,429,red)
  g.fillStyle=red;g.fill(new Path2D('M71 83L177 74V80H344V74L445 83 344 92V86H177V92Z'))
 }else if(label==='VOLTAGE'){
  rect(0,0,512,96,'#ebb525');text('DANGER',256,49,56,481)
 }
}

