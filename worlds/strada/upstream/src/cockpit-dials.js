import * as T from 'three'
import {heading,roadPoint,LENGTH,clamp,mix,smooth,stageAt,sections,finishName,bridges,tunnels} from './route.js'
import {label} from './instrument-type.js'
import {extent,routeScale} from './chart-extent.js'

const {PI,sin,cos,round,max,min,abs}=Math
const TAU=2*PI, left=PI*.716, right=PI*2.284
const white='#edece7',steel='#afb7ba',orange='#ffb551',red='#ff442b',aqua='#76d4ad'
const sideSweep=[PI*1.122,PI*1.878]
export const auxiliarySweep=[PI*.852,PI*2.15]
const distanceUnit=imperial=>imperial?.621371192:1
const scaleSpeed=(s,imperial)=>(s.kmh??Math.abs(s.vel)*3.6)*distanceUnit(imperial)

// The numeric and mechanical dials use the same physical range. The split
// thermal instruments show the hotter rotor on each axle, not elapsed time.
export function mechanicalReadings(s,imperial,out){
  const wheels=s.ride?.wheels
  const front=max(wheels?.[0]?.rotorC??0,wheels?.[1]?.rotorC??0)
  const rear=max(wheels?.[2]?.rotorC??0,wheels?.[3]?.rotorC??0)
  const temp=deg=>sideSweep[0]+(sideSweep[1]-sideSweep[0])*clamp(imperial?(deg*1.8+32)/1800:deg/900,0,1)
  return out.set(
    left+(right-left)*clamp(s.rpm/8000,0,1),
    left+(right-left)*clamp(scaleSpeed(s,imperial)/(imperial?180:300),0,1),
    temp(front),temp(rear)
  )
}

export function paddleTravel(s,out){
  const armed=s.manual&&!s.autopilot&&!s.wrecked&&s.gear>0&&s.shiftLength>0
  const t=armed?clamp(s.shift/s.shiftLength,0,1):0
  // Spring-loaded travel, a firm pull and a slower release.
  const q=sin(PI*t*(.53+.47*t))
  return out.set(s.downshift?q:0,s.downshift?0:q)
}
// Local fore/aft and cross-gate throws, in metres at the gear knob.
// Lateral travel is possible only when the lever has cleared the slots.
// Sample the drivetrain directly, so a saved photo cannot drift out of gear.
const slots=[[0,0],[-.055,-.063],[-.055,.063],[0,-.063],[0,.063],[.055,-.063],[.055,.063]]
const slot=gear=>slots[gear<0?6:gear]??slots[0]
export function consoleTravel(s,index,out){
  const gear=s.gear||0,reverse=gear<0
  const reversing=reverse&&s.reverseHold>.39
  const gas=clamp(s.throttle||0,0,1),stop=clamp(s.brake||0,0,1)
  const pressed=s.wrecked?0:reverse?(reversing?stop:0):gas
  const brake=s.wrecked?.845:reverse?(reversing?0:max(.22,gas)):stop
  if(index!==2)return out.set(pressed,brake,0,Math.sign(gear)*(index?.012:.018))
  const [x,z]=slot(gear)
  if(!s.shift||!s.shiftLength||gear<1||s.wrecked)return out.set(pressed,brake,x,z)
  const [fromX,fromZ]=slot(s.shiftFrom??(gear+(s.downshift?1:-1)))
  const t=clamp(1-s.shift/s.shiftLength,0,1)
  if(x===fromX)return out.set(pressed,brake,x,mix(fromZ,z,smooth(.085,.875,t)))
  return out.set(pressed,brake,mix(fromX,x,smooth(.355,.625,t)),
    fromZ*(1-smooth(.085,.351,t))+z*smooth(.629,.884,t))
}

export function clutchTravel(s,index){
  if(index!==2||s.wrecked)return 0
  const t=s.shiftLength>0&&s.shift?s.shift/s.shiftLength:0
  const travel=smooth(1,.864,t)*smooth(0,.224,t)
  // The automatic clutch also disengages when the gearbox would stall.
  const kmh=abs(s.vel||0)*3.6
  const low=1-smooth(1.6,s.gear<0?6.6:10.4,kmh)
  return max(travel,low*(1-.83*clamp(s.driveLoad||0,0,1)))
}

function sheet(w,h){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  return c.getContext('2d',{alpha:false})
}
function image(c,name){
  const t=new T.CanvasTexture(c.canvas)
  t.name=name
  return t
}
function line(c,x,y,u,v,tone=white,width=1){
  c.strokeStyle=tone
  c.lineWidth=width
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(u,v)
  c.stroke()
}
function box(c,x,y,w,h,tone,r=0,stroke=0){
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  if(stroke){c.lineWidth=stroke;c.strokeStyle=tone;c.stroke()}
  else{c.fillStyle=tone;c.fill()}
}
function arc(c,x,y,r,a,b,tone=white,width=1,fill=false){
  c.beginPath()
  c.arc(x,y,r,a,b)
  if(fill){c.fillStyle=tone;c.fill()}
  else{c.strokeStyle=tone;c.lineWidth=width;c.stroke()}
}
function gradient(c,x1,y1,x2,y2,stops){
  const g=c.createLinearGradient(x1,y1,x2,y2)
  stops.forEach(([offset,color])=>g.addColorStop(offset,color))
  return g
}
function face(c,x,y,r,classic=false){
  const g=c.createRadialGradient(x-.05*r,y+.185*r,.02*r,x,y,r)
  g.addColorStop(0,classic?'#1b1916':'#111416')
  g.addColorStop(.64,classic?'#161513':'#121517')
  g.addColorStop(.87,classic?'#211e1a':'#17191b')
  g.addColorStop(1,'#08090a')
  arc(c,x,y,r,0,TAU,g,0,true)
  // The press line of the instrument bowl is deliberately just perceptible.
  arc(c,x,y,r*.587,0,TAU,classic?'#2a251f':'#1f2224',.92)
  arc(c,x,y,r*.594,0,TAU,'#0c0d0e',1.31)
}
// Draw the switch markings at physical cap proportions so they are legible
// even on a system where the UI typeface has no automotive pictograms.
function pictogram(c,i,x,y){
  function mark(pts,w=8,solid=false){
    c.beginPath()
    c.moveTo(x+pts[0][0],y+pts[0][1])
    for(let j=1;j<pts.length;j++)c.lineTo(x+pts[j][0],y+pts[j][1])
    if(solid){c.fillStyle=white;c.fill()}
    else{c.strokeStyle=white;c.lineWidth=w;c.stroke()}
  }
  if(i===5){
    for(const s of [-1,1])mark([[s*13,-18],[s*36,0],[s*13,18],[s*13,-18]],8)
  }else if(i===6){
    mark([[-33,23],[-22,-22],[0,-29],[22,-22],[33,23],[0,17],[-33,23]],6)
    mark([[0,17],[16,-18]],7)
  }else if(i===15){
    arc(c,x,y+7,29,PI*.79,PI*2.21,white,8)
    mark([[-6,14],[16,-8]],9)
  }else if(i===16){
    for(const a of [-23,0,23])mark([[-31,a],[31,a]],10)
  }else if(i===18||i===19||i===26||i===27){
    const side=i===18||i===26?-1:1
    mark([[-side*12,-27],[side*14,0],[-side*12,27]],13)
  }else if(i===30){
    mark([[-36,-10],[-18,-10],[8,-29],[8,29],[-18,10],[-36,10],[-36,-10]],7)
    arc(c,x+10,y,13,-1,1,white,6)
    arc(c,x+10,y,26,-1,1,white,6)
  }else if(i===34){
    for(let j=0;j<4;j++){
      const a=PI*.5*j
      mark([[4,-6],[8,-23],[17,-36],[31,-33],[34,-16],[25,-7],[10,3]]
        .map(([u,v])=>[.69*(u*cos(a)-v*sin(a)),u*sin(a)+v*cos(a)]),0,true)
    }
    arc(c,x,y,6,0,TAU,white,0,true)
  }else if(i===35){
    mark([[0,-34],[31,27],[-31,27],[0,-34]],9)
    mark([[0,-7],[10,13],[-10,13],[0,-7]],4)
  }else if(i===47){
    arc(c,x,y+4,30,-1.03,4.17,white,9)
    mark([[0,-35],[0,5]],10)
  }else if(i===13||i===14||i===28||i===29||i===31||i===32){
    mark([[-27,0],[27,0]],7.2)
    if(i===13||i===29||i===32)mark([[0,-27],[0,27]],7.2)
  }else return false
  return true
}
function engravings(){
  const density=typeof Path2D==='undefined'?1:2
  const c=sheet(768*density,768*density)
  c.scale(density,density)
  const codes=[
    'VERONA','6 S','FALCO  R','STRALE  82','AIRBAG','↔','◒','PIT',
    'RS','TC','ABS','M','SPORT','+','–','◉',
    '≡','LIM','‹','›','SET','RES','◈','TEL',
    'SRC','OK','‹','›','−','+','◁','−',
    '+','AUTO','◌','△','A/C','SYNC','MAX','ABS',
    'TC','BRAKE','RAIN','4','5','6','▰','◴'
  ]
  codes.forEach((v,i)=>{
    const x=(i%8)*96+48,y=Math.floor(i/8)*96+48
    if(pictogram(c,i,x,y))return
    // The mask cells are square. Most of the mapped keycaps are not.
    // Give narrow legend strips enough cap height after the perspective fit.
    const witness=i>=39&&i<=42
    const scale=witness?1.12:v.length===1?1:i<5?1.67:i<11?1.28:i<33?1.62:1.45
    c.save()
    c.translate(x,y)
    c.scale(1,scale)
    label(c,v,0,0,v.length>1?witness?37:30:57,white,580,'center',i<4?'wide':'',80)
    c.restore()
  })
  for(let i=0;i<3;i++){
    const x=48+96*i,y=624
    if(i===0){
      for(let j=0;j<60;j++){
        const a=j*TAU/60
        const inner=j%5===0?38:42
        line(c,x+inner*cos(a),y+inner*sin(a),x+45*cos(a),y+45*sin(a),white,j%5===0?2:1)
      }
      for(const [txt,dx,dy] of [['60',0,-28.5],['30',0,28.5],['15',27.5,0],['45',-27.5,0]])
        label(c,txt,x+dx,y+dy,12.6,white,600)
      arc(c,x,y,18,0,TAU,'#515151',.9)
    }else{
      const [a0,a1]=auxiliarySweep
      for(let j=0;j<=16;j++){
        const a=a0+(a1-a0)*j/16
        const inner=j%4===0?35:39
        line(c,x+inner*cos(a),y+inner*sin(a),x+44*cos(a),y+44*sin(a),white,j%4===0?2:1)
        if(j%4===0)label(c,i===1?j*6.25:(j-8)/4,x+28*cos(a),y+28*sin(a),10,white,700)
      }
      label(c,i===1?'LOAD %':'LAT G',x,y+19.5,10.2,white,600)
    }
  }
  return image(c,'Wheel | engraving masks')
}
function graduations(c,x,y,r,range,count,minor,threshold,tint,classic=false,sweep=[left,right]){
  face(c,x,y,r,classic)
  const [a0,a1]=sweep,step=(a1-a0)/(count*minor)
  const edge=r*.924
  // Pad-printed indices stop at the edge of a single continuous red sector.
  if(threshold>0){
    const band=a0+(a1-a0)*min(.999,threshold)
    arc(c,x,y,r*.922,band,a1,classic?'#99452f':'#b63426',r*.071)
    arc(c,x,y,r*.953,band,a1,classic?'#d3855e':'#f05435',1.44)
  }
  for(let i=0;i<=count*minor;i++){
    const a=a0+step*i,t=i/(count*minor)
    const major=i%minor===0
    const lens=major?.815:.886
    const col=major?tint:classic?'#b0a698':'#9ea2a1'
    const w=major?(r>90?2.55:1.9):1.24
    line(c,x+cos(a)*edge,y+sin(a)*edge,x+cos(a)*r*lens,y+sin(a)*r*lens,col,w)
    if(!major)continue
    const size=r*(range>=180?.141:.173)
    const ring=r*(range>=180?.633:.687)
    label(c,round(range*t),x+cos(a)*ring,y+sin(a)*ring,size,tint,classic?416:477,'center','',range>=180?r*.261:99)
  }
}
function lamps(c,s,id,headlights){
  const park=s.hand>.02||s.brake>.95,abs=s.abs>.02,tc=s.tcs>.02,beam=headlights>.12
  const damaged=s.wrecked||s.bodyWear>.45
  const service=damaged||s.ride?.frontFade>.05||s.ride?.rearFade>.05
  const code=damaged?'SVC':'TEMP'
  // Unlit tell-tales disappear into the dial. No coloured frames remain.
  function warning(x,y,name,color,width=49){
    label(c,name,x,y,18,color,615,'center','',width-5)
  }
  function headlamp(x,y){
    c.beginPath()
    c.moveTo(x-3,y-8)
    c.bezierCurveTo(x+13,y-10,x+14,y+10,x-3,y+8)
    c.lineTo(x-3,y-8)
    c.strokeStyle=aqua;c.lineWidth=2.1;c.stroke()
    for(let i=-1;i<=1;i++)line(c,x-15,y+2+i*5,x-7,y-1+i*5,aqua,2.1)
  }
  if(id===2){
    if(park)warning(92,285,'(!)',red)
    if(abs)warning(153,285,'ABS',orange)
    if(tc)warning(807,285,'TCS',orange)
    if(beam)headlamp(869,285)
    if(service)warning(480,53,code,red,62)
    return
  }
  const race=id===1,y=race?307:314,x=race?234:180,spacing=race?58:45
  if(park)warning(x-spacing,y,'(!)',red,42)
  if(abs)warning(x,y,'ABS',orange,42)
  if(tc)warning(x+spacing,y,'TCS',orange,42)
  if(beam)headlamp(race?718:751,y)
  if(service)warning(race?779:804,y,code,red,54)
}
function corsaPlate(c,imperial,limit){
  c.fillStyle='#070809';c.fillRect(0,0,960,360)
  graduations(c,480,180,158,8,8,5,limit/8000,white)
  graduations(c,180,180,108,imperial?180:300,imperial?9:10,5,0,white)
  graduations(c,780,180,108,imperial?18:9,3,5,.76,white,false,sideSweep)
  label(c,'giri × 1000',480,269,14,steel,450)
  label(c,imperial?'MPH':'KM/H',480,232,18,steel,500)
  label(c,imperial?'mph':'km/h',180,143,16,steel,450)
  label(c,'LOAD',180,249,14,steel,450,'center','wide')
  label(c,'F ×100°'+(imperial?'F':'C'),780,152,14,steel,450)
  label(c,imperial?'MI TO GO':'KM TO GO',780,249,14,steel,450)
}
function corsa(c,s,v,g,leftDist,headlights){
  const load=clamp(s.driveLoad??s.throttle??0,0,1)
  const hot=s.rpm>s.maxRPM*.92
  label(c,round(load*100)+'%',180,221,26,white,485,'center','',70)
  label(c,leftDist.toFixed(1),780,221,27,white,485,'center','',74)
  label(c,v,480,182,79,white,526)
  label(c,g,480,103,29,hot?red:'#f5c995',580)
  lamps(c,s,0,headlights)
}

// One machined arc across the race binnacle. A white sweep for torque,
// a vermilion end stop and a quiet, black background for the shift number.
const revStart=PI*1.33,revSpan=PI*.34,revX=477,revY=489,revRadius=430
function trackPlate(c,imperial,limit){
  c.fillStyle=gradient(c,0,0,0,360,[[0,'#101114'],[.47,'#06080a'],[1,'#0c0d0f']])
  c.fillRect(0,0,960,360)
  const end=revStart+revSpan,redline=clamp(limit/9000,.79,.96)
  const mark=revStart+revSpan*redline
  arc(c,revX,revY,revRadius,revStart,end,'#222528',7.4)
  arc(c,revX,revY,revRadius+5,revStart,mark,'#b1b8be',1.6)
  arc(c,revX,revY,revRadius+5,mark,end,'#ef3925',2.4)
  arc(c,revX,revY,revRadius,mark,end,'#69271e',7.4)
  for(let i=0;i<=36;i++){
    const a=revStart+revSpan*i/36
    const major=i%4===0
    const r=revRadius+(major?17.5:10)
    const col=i>=32?red:major?white:'#757a80'
    line(c,revX+r*cos(a),revY+r*sin(a),revX+(revRadius+5)*cos(a),revY+(revRadius+5)*sin(a),col,major?2.85:1.31)
    if(major)label(c,i*.25,revX+399*cos(a),revY+399*sin(a),29,col,540)
  }
  label(c,imperial?'MPH':'KM/H',616,169,18,steel,500,'center','wide')
  // Etched front and rear disc pictograms correspond to the real hottest
  // rotor on each axle. The two shoes identify which axle is being read.
  for(const [y,side] of [[152,-1],[196,1]]){
    const x=150
    arc(c,x,y,10.6,0,TAU,'#bbc1c3',2.2)
    arc(c,x,y,3.8,0,TAU,'#bbc1c3',1.8)
    const h=side<0?-1.57:1.57
    arc(c,x,y,15,h-.73,h+.73,'#bbc1c3',4.2)
  }
  // Narrow hairline separating live disc temperatures from route distance.
  line(c,139,227,246,227,'#31383b',1.15)
}
const route=new T.Vector3(),vehicle=new T.Vector3()
const path=new Float32Array(1260)
function sectorRibbon(c,s){
  // The small scale follows the upcoming kilometre and is fitted to the
  // actual bends. Unlike the navigation plate it stays north-up.
  const at=clamp(s.d,0,LENGTH)
  const h=1030
  const start=clamp(at-h*.18,0,LENGTH-h)
  let x0=1e6,x1=-1e6,z0=1e6,z1=-1e6,k=0
  for(let j=0;j<=103;j++){
    roadPoint(start+j*10,0,0,route)
    path[k++]=route.x;path[k++]=route.z
    x0=min(x0,route.x);x1=max(x1,route.x)
    z0=min(z0,route.z);z1=max(z1,route.z)
  }
  const fx=min(.504,87/max(1,x1-x0)),fz=135/max(1,z1-z0)
  const px=x=>774+fx*(x-(x0+x1)*.5),py=z=>201+fz*(z-(z0+z1)*.5)
  c.beginPath()
  c.moveTo(px(path[0]),py(path[1]))
  for(let i=2;i<k;i+=2)c.lineTo(px(path[i]),py(path[i+1]))
  c.strokeStyle='#959a9c';c.lineWidth=3.1;c.lineJoin='round';c.stroke()
  roadPoint(at,0,0,vehicle)
  const x=px(vehicle.x),y=py(vehicle.z)
  arc(c,x,y,8.5,0,TAU,'#100d0b',0,true)
  arc(c,x,y,5.6,0,TAU,red,0,true)
}
function falco(c,s,v,g,leftDist,imperial,headlights){
  const p=clamp(s.rpm/9000,0,1),hot=s.rpm/s.maxRPM>.927
  const stop=revStart+revSpan*p
  const tone=hot?red:white
  arc(c,revX,revY,revRadius,revStart,stop,tone,6.6)
  line(c,revX+cos(stop)*443,revY+sin(stop)*443,revX+cos(stop)*421,revY+sin(stop)*421,hot?white:red,3.95)
  const wheels=s.ride?.wheels
  for(const [i,y] of [[0,152],[2,196]]){
    const peak=max(wheels?.[i]?.rotorC??0,wheels?.[i+1]?.rotorC??0)
    const t=round(imperial?peak*1.8+32:peak)
    label(c,t+(imperial?'°F':'°C'),247,y,23,peak>690?orange:'#daddde',500,'right','',72)
  }
  label(c,leftDist.toFixed(1)+(imperial?' mi':' km'),140,257,22,steel,475,'left','',124)
  label(c,g,451,208,139,tone,700,'center','race',125)
  label(c,v,612,224,77,white,549,'center','race',153)
  sectorRibbon(c,s)
  lamps(c,s,1,headlights)
}
const amber='#ebd9b8'
function stralePlate(c,imperial,limit){
  c.fillStyle='#0c0c0b';c.fillRect(0,0,960,360)
  graduations(c,329,180,137,imperial?180:300,imperial?9:10,5,0,amber,true)
  graduations(c,631,180,137,8,8,5,limit/8000,amber,true)
  label(c,imperial?'mph':'km/h',329,142,17,amber,430)
  label(c,'giri × 1000',631,142,15,amber,430)
  for(const [x,txt] of [[94,'F'],[866,'R']]){
    graduations(c,x,180,71,imperial?18:9,3,5,.76,amber,true,sideSweep)
    label(c,txt+' ×100°'+(imperial?'F':'C'),x,208,15,amber,430)
  }
  for(const [x,width] of [[329,79],[631,44]]){
    box(c,x-width*.5,237,width,41,'#292621',2.1)
    box(c,x-width*.5,237,width,38,'#090a09',2.1)
  }
}
function strale(c,s,v,g,headlights){
  label(c,v,329,260,32,amber,462)
  label(c,g,631,260,34,amber,485)
  lamps(c,s,2,headlights)
}
function tripCounter(c,s,imperial){
  // Separate ratchet drums with carry-over travel during the last metre.
  // Light rolls off either side of the crown and into the aperture recess.
  c.fillStyle=gradient(c,0,0,0,256,[[0,'#1b1916'],[.47,'#11100f'],[1,'#0e0e0c']])
  c.fillRect(0,0,512,256)
  const scale=distanceUnit(imperial)*.1
  for(const [name,y,val] of [['TRIP',81,max(0,s.d-(s.entry??0))],['TO GO',177,max(0,LENGTH-s.d)]]){
    label(c,name,34,y-12,25,amber,474,'left','wide',113)
    label(c,imperial?'MI':'KM',34,y+19,19,'#b3a68e',477,'left','wide')
    const units=val*scale
    const shade=gradient(c,0,y-38,0,y+38,[[0,'#070807'],[.38,'#292822'],[.57,'#20201e'],[1,'#080807']])
    const color=gradient(c,0,y-38,0,y+38,[[0,'#160d08'],[.42,'#672b1c'],[1,'#180d09']])
    box(c,162,y-40,315,81,'#584937',4)
    box(c,161,y-41,317,79,'#080806',4)
    for(let i=0;i<4;i++){
      const step=10**(3-i),x=168+73*i+(i>1?12:0)
      const drum=Math.floor(units/step)%10
      const t=clamp(units%step-(step-1),0,1)
      box(c,x,y-35,70,69,i>1?color:shade,1)
      c.save()
      c.beginPath();c.rect(x,y-34,70,67);c.clip()
      for(let j=0;j<=1;j++){
        label(c,(drum+j)%10,x+35,y+(j-t)*67,61,i>1?'#eedcc1':amber,516)
      }
      c.restore()
    }
    arc(c,318,y+21,4.2,0,TAU,amber,0,true)
    box(c,164,y-35,310,70,gradient(c,0,y-35,0,y+35,[[0,'rgba(3,3,3,.89)'],[.33,'rgba(3,3,3,.0)'],[.66,'rgba(3,3,3,.0)'],[1,'rgba(3,3,3,.82)']]))
  }
}
function guidance(c,turn){
  c.save()
  c.translate(34,45)
  c.lineJoin='round';c.lineCap='round'
  c.beginPath()
  c.moveTo(0,15);c.lineTo(0,7)
  c.bezierCurveTo(0,-5,turn*10,2,turn*10,-12)
  c.strokeStyle=white;c.lineWidth=4;c.stroke()
  c.translate(turn*10,-11)
  c.beginPath()
  c.moveTo(-7,1);c.lineTo(0,-10);c.lineTo(7,1);c.closePath()
  c.fillStyle=white;c.fill()
  c.restore()
}
function plot(c,s,imperial,track,atlas){
  const stage=stageAt(s.d)
  const upcoming=sections[stage+1]??{name:finishName,start:LENGTH}
  const dist=max(0,upcoming.start-s.d)
  const factor=distanceUnit(imperial)
  const x=281,y=171,z=routeScale
  const theta=heading(s.d)+(s.yaw||0)
  roadPoint(s.d,s.l||0,0,vehicle)
  if(atlas){
    c.save()
    c.translate(x,y)
    c.rotate(-theta)
    c.scale(z,z)
    const {west,north,pitch,cols,rows}=extent
    // Draw only the visible piece. The source remains in north-up metres,
    // free of overlays so the guidance line stays sharp at every heading.
    const u=(vehicle.x-west)/pitch,v=(vehicle.z-north)/pitch
    const span=242,left=clamp(Math.floor(u)-span,0,cols-2*span)
    const top=clamp(Math.floor(v)-span,0,rows-2*span)
    c.drawImage(atlas,left,top,span*2,span*2,(left-u)*pitch,(top-v)*pitch,span*2*pitch,span*2*pitch)
    c.restore()
  }else{
    c.fillStyle=gradient(c,0,0,512,0,[[0,'#203f5b'],[.43,'#294c61'],[.59,'#3b4e40'],[1,'#263925']])
    c.fillRect(0,0,512,256)
  }
  c.save()
  c.lineJoin='round';c.lineCap='round'
  const ct=cos(theta),sn=sin(theta)
  let k=0
  const origin=max(0,Math.floor((s.d-900)/5)*5)
  const end=min(LENGTH,origin+1980)
  for(let d=origin;d<=end;d+=5){
    roadPoint(d,0,0,route)
    route.sub(vehicle)
    path[k++]=x+(route.x*ct+route.z*sn)*z
    path[k++]=y+(route.z*ct-route.x*sn)*z
  }
  function road(a,b,color,width){
    c.beginPath()
    const begin=max(0,round((a-origin)/5))*2
    const stop=min(k-2,round((b-origin)/5)*2)
    if(begin>=stop)return
    c.moveTo(path[begin],path[begin+1])
    for(let i=begin+2;i<=stop;i+=2)c.lineTo(path[i],path[i+1])
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function overlay(areas,color,width){
    for(const [a,b] of areas)if(a<end&&b>origin)road(a,b,color,width)
  }
  overlay(bridges,'#97a5a5',9.4)
  overlay(tunnels,'#1a251e',13)
  road(origin,end,'#151c1d',8)
  road(origin,s.d,'#a8b6bc',4.55)
  road(s.d,end,track?'#fff3d4':'#ffb553',5.26)
  overlay(tunnels,'#8e928b',3.31)
  if(dist<850){
    const i=2*round((upcoming.start-origin)/5)
    arc(c,path[i],path[i+1],8.3,0,TAU,'#0b1417',0,true)
    arc(c,path[i],path[i+1],6.1,0,TAU,'#f8ce89',3.3)
  }
  c.translate(x,y)
  c.beginPath();c.moveTo(0,-19);c.lineTo(14,14);c.lineTo(0,9);c.lineTo(-14,14);c.closePath()
  c.strokeStyle='#131b1c';c.lineWidth=6.9;c.stroke()
  c.strokeStyle='#f9ebd9';c.lineWidth=4.2;c.stroke()
  c.fillStyle='#dd3824';c.fill()
  c.restore()
  box(c,0,0,256,256,gradient(c,0,0,249,0,[[0,'rgba(3,9,13,.83)'],[.51,'rgba(3,9,13,.36)'],[1,'rgba(3,9,13,.0)']]))
  box(c,0,0,512,116,gradient(c,0,0,0,116,[[0,'rgba(3,7,9,.59)'],[1,'rgba(3,7,9,.0)']]))
  guidance(c,clamp((heading(s.d+63)-heading(s.d))*2.35,-1,1))
  const remain=dist<155?round(dist*(imperial?3.28084:1))+(imperial?' ft':' m')
                        :(dist*.001*factor).toFixed(1)+(imperial?' mi':' km')
  label(c,remain,61,44,31,white,560,'left','',138)
  label(c,upcoming.name,24,84,20,'#e0e5e3',473,'left','wide',192)
  // Two-colour north spindle. No extra scale, turn arrows or panels are
  // placed over the bottom of the map where the driver checks the road.
  const rx=473,ry=45
  for(const side of [1,-1]){
    c.beginPath()
    c.moveTo(rx-cos(theta)*4,ry+sin(theta)*4)
    c.lineTo(rx-sin(theta)*14*side,ry-cos(theta)*14*side)
    c.lineTo(rx+cos(theta)*4,ry-sin(theta)*4)
    c.closePath()
    c.fillStyle=side>0?'#ff6342':'#edece8';c.fill()
  }
}
// Backplates and engravings are drawn once. Needles and readouts share a single
// upload near 30 Hz, plus immediate shifts and beam changes. Navigation is 8 Hz.
export function makeInstruments(atlas=null){
  const base=sheet(960,360),live=sheet(960,360),aux=sheet(512,256)
  const dials=image(live,'Instrument canvas')
  const radio=image(aux,'Navigation / rally trip counter')
  const stamps=engravings()
  dials.anisotropy=2
  radio.anisotropy=2
  let previous=-1,units=false,lastTime=-1,lastMap=-1,lastD=-100
  let lastGear,lastBeam
  function update(s,id,imperial,headlights=s.lamps){
    const t=s.time??0
    const reset=previous!==id||units!==imperial||t<lastTime||Math.abs(lastD-s.d)>20
    if(reset){
      previous=id;units=imperial
      ;[corsaPlate,trackPlate,stralePlate][id](base,imperial,s.maxRPM)
    }
    const beam=headlights>.12
    if(reset||t-lastTime>=.032||s.gear!==lastGear||beam!==lastBeam){
      const v=round(scaleSpeed(s,imperial))
      const g=s.gear<0?'R':s.gear||'N'
      const remaining=max(0,LENGTH-s.d)*.001*distanceUnit(imperial)
      live.drawImage(base.canvas,0,0)
      if(id===0)corsa(live,s,v,g,remaining,headlights)
      else if(id===1)falco(live,s,v,g,remaining,imperial,headlights)
      else strale(live,s,v,g,headlights)
      dials.needsUpdate=true
      lastTime=t
      lastD=s.d
      lastGear=s.gear
      lastBeam=beam
    }
    if(reset||t-lastMap>=.122){
      if(id===2)tripCounter(aux,s,imperial)
      else plot(aux,s,imperial,id===1,atlas)
      radio.needsUpdate=true
      lastMap=t
    }
  }
  return {dials,radio,stamps,update}
}
