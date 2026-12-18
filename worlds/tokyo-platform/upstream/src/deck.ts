import * as T from 'three'
import { ball, block, box, label, paint, random, rod } from './parts'
import { concrete, paving } from './surface'

const steel=paint(0x999997,.3,.78)
const offwhite=paint(0xdddacb)
const black=paint(0x242728)
const oxide=paint(0x4e463c,.84,.21)
const caution=paint(0xe9b229,.61,.08)
const tau=Math.PI*2

function tactile(root:T.Group) {
  const rnd=random(121)
  const tileMats=[0xe0ab26,0xd19a1b,0xdaa418,0xe6af25,0xeab334].map(c=>paint(c,.5,.08))
  const stud=new T.CylinderGeometry(.0105,.013,.0055,10)
  const surface=paint(0xf7be36,.41,.12)
  // A single 108 m bounding sphere kept every stud on both edges in view.
  // Short independent rows allow regular frustum culling in all three views.
  const row=()=>new T.InstancedMesh(stud,surface,40*25)
  let studs=row()
  let count=0
  const flush=()=>{
    studs.count=count
    studs.userData.studs=true
    root.add(studs)
    studs=row()
    count=0
  }
  const matrix=new T.Matrix4()
  const plate=(x:number,z:number) => {
    if(count===studs.instanceMatrix.count)flush()
    box(root,tileMats[Math.floor(rnd()*5)],x,.002,z,.298,.01,.298)
    for(let a=-2;a<=2;a++) for(let b=-2;b<=2;b++)
      studs.setMatrixAt(count++,matrix.makeTranslation(x+a*.054,.0097,z+b*.054))
  }
  for(const sign of [-1,1]) {
    for(let i=0;i<360;i++) {
      const z=-53.85+i*.3
      plate(3.18*sign,z)
      box(root,tileMats[i%4],2.997*sign,.002,z,.062,.01,.298)
      box(root,tileMats[i%4],2.992*sign,.009,z,.028,.005,.278)
    }
    for(let i=0;i<7;i++) {
      const x=sign*(1.047+.295*i)
      box(root,tileMats[0],x,.002,-11.25,.293,.01,.298)
      for(let j=-2;j<2;j++) box(root,tileMats[4],x,.009,-11.217+j*.069,.271,.005,.034)
    }
    for(const z of [-11.25,-11.55]) for(const x of [.15,.45,.75]) plate(sign*x,z)
    flush()
  }
}

function markings(root:T.Group) {
  const rand=random(3978)
  function stamp(text:string) {
    return label(768,224,c=>{
      c.fillStyle='#ddd8be'
      c.fillRect(0,0,768,224)
      c.fillStyle='#c05018'
      c.fillRect(7,7,754,210)
      c.fillStyle='#f1e7d5'
      c.textAlign='center'
      c.font='900 87px "Yu Gothic", sans-serif'
      c.fillText(text,384,111)
      c.font='bold 54px Arial'
      c.fillText('Boarding Point',384,183)
      c.globalCompositeOperation='destination-out'
      for(let i=0;i<12500;i++) c.fillRect(rand()*768,rand()*224,rand()**4*5,rand()*3)
      for(let i=0;i<140;i++) c.fillRect(rand()*768,rand()*224,rand()*47,rand()*2)
    })
  }
  const arrow=label(128,128,c=>{
    c.fillStyle='#fff5da'
    c.beginPath()
    c.moveTo(64,6)
    c.lineTo(125,67)
    c.lineTo(91,67)
    c.lineTo(91,120)
    c.lineTo(37,120)
    c.lineTo(37,67)
    c.lineTo(3,67)
    c.closePath()
    c.fill()
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<2400;i++)c.fillRect(rand()*128,rand()*128,rand()*3,rand()*2)
  })
  const mark=stamp('乗 車 口')
  for(const m of [mark,arrow]) {
    m.transparent=true
    m.depthWrite=false
    m.opacity=.8
    m.roughness=.82
  }
  for(const s of [-1,1]) {
    for(let z=-50;z<=50;z+=5) {
      for(const [mat,d,w,h] of [[mark,0,.62,.18],[arrow,-.54,.17,.17],[arrow,.54,.17,.17]] as const) {
        const p=new T.Mesh(new T.PlaneGeometry(w,h),mat)
        p.position.set(s*2.766,.002,z+d)
        p.rotation.set(-Math.PI/2,0,-s*Math.PI/2)
        root.add(p)
      }
      for (const d of [-.74,.74]) {
        box(root,offwhite,s*2.49,.001,z+d,.72,.001,.035)
        box(root,offwhite,s*2.05,.001,z+d,.078,.001,.035)
      }
    }
  }
}

function stairwell(root:T.Group) {
  const ledge=paint(0x9fa4a3,.45,.38)
  for(let i=0;i<24;i++) {
    const y=-.157*(i+1), z=-12-.304*(i+.5)
    box(root,paint(0x79766c),0,y-.097,z,2,.194,.304)
    box(root,steel,0,y,z-.125,1.994,.009,.048)
    box(root,caution,0,y+.004,z-.08,1.994,.008,.033)
    box(root,black,0,y+.003,z-.044,1.994,.006,.031)
  }
  const wall=label(512,1024,c=>{
    c.fillStyle='#827c71'
    c.fillRect(0,0,512,1024)
    for(let y=0;y<16;y++)for(let x=0;x<4;x++){
      c.fillStyle=[6,7].includes(y)?'#ae5421':'#d3cfc1'
      c.fillRect(x*128+1,y*64+1,126,62)
    }
  },.25)
  box(root,wall,0,-1.94,-19.5,2,3.8,.25)
  box(root,oxide,0,-.676,-19.274,1.99,.148,.245)
  box(root,paint(0xf3edc6,.5,0,3),0,-.761,-19.224,1.8,.075,.125)
  for(let i=0;i<5;i++) {
    box(root,steel,0,-3.448+i*.068,-19.299,1.91,.027,.16)
  }
  for(const s of [-1,1]) {
    box(root,ledge,s*1,-1.31,-15.82,.1,4.38,7.72)
    for(let i=0;i<13;i++) {
      const z=-12.25-.596*i
      box(root,offwhite,s*1.052,.501,z,.026,.815,.586)
      box(root,steel,s*1.05,.075,z,.05,.15,.596)
    }
    for(const y of [.87,1.04]) rod(root,steel,s*1.02,y,-11.97,s*1.02,y,-19.69,.044,12)
    rod(root,steel,s*.852,.91,-11.8,s*.852,-2.95,-19.3,.035,14)
    rod(root,steel,s*.852,.91,-11.8,s*1.022,.91,-11.996,.035,14)
    for(let i=0;i<6;i++) {
      const z=-12.03-i*1.52
      rod(root,steel,s*1.02,.04,z,s*1.02,1.04,z,.031)
      const y=.91+(z+11.8)*.5147
      rod(root,steel,s*.852,y,z,s*.852,y-.104,z,.018)
      rod(root,steel,s*.852,y-.104,z,s*.977,y-.104,z,.018)
    }
  }
  box(root,ledge,0,.49,-19.72,2.12,1,.12)
  box(root,steel,0,1,-19.72,2.19,.068,.157)
  block(0,-15.85,2.12,7.95,1.1)
  const exit=label(1024,256,c=>{
    c.fillStyle='#fbbd00'
    c.fillRect(0,0,1024,256)
    c.fillStyle='#181815'
    c.font='bold 145px "Yu Gothic",sans-serif'
    c.fillText('↓  出口',35,155)
    c.font='bold 45px Arial'
    c.fillText('Exit',280,215)
    c.font='bold 62px "Yu Gothic",sans-serif'
    c.fillText('北口 ・ 南口',545,122)
    c.font='bold 36px Arial'
    c.fillText('North & South Gates',559,190)
  },.38)
  box(root,black,0,2.68,-11.79,2.1,.55,.16)
  box(root,exit,0,2.68,-11.701,2.05,.515,.012)
  box(root,exit,0,-1.456,-19.315,1.821,.466,.067)
  for(const s of [-1,1]) rod(root,steel,.72*s,2.9,-11.79,.72*s,4,-11.79,.021)
}

function ends(root:T.Group) {
  const stop=label(512,256,c=>{
    c.fillStyle='#e8e6d9'
    c.fillRect(0,0,512,256)
    c.fillStyle='#b42e17'
    c.fillRect(6,6,500,156)
    c.fillStyle='white'
    c.font='bold 100px "Yu Gothic",sans-serif'
    c.fillText('立入禁止',52,124)
    c.fillStyle='#252525'
    c.font='bold 49px Arial'
    c.fillText('NO ENTRY',123,225)
  })
  for(const s of [-1,1]) {
    const z=s*53.72
    for(let i=-4;i<=4;i++) {
      rod(root,steel,i,0,z,i,1.25,z,.043,12)
      box(root,oxide,i,.04,z,.21,.08,.19)
    }
    for(let j=0;j<=3;j++) rod(root,steel,-4,.163+j*.36,z,4,.163+j*.36,z,.036,12)
    for(let j=-31;j<=31;j++) rod(root,steel,j*.125,.14,z,j*.125,1.22,z,.012,6)
    for(const x of [-2.5,.5,2.5]) box(root,stop,x,.858,z,.68,.34,.12)
  }
}

// Debris collects at posts and drainage channels, more rarely on the footway.
function traces(root:T.Group) {
  const rnd=random(7530)
  const colors=[0x946336,0xad7e35,0x6d5832,0x978448].map(c=>paint(c,.78,0))
  const leaf=new T.Shape()
  leaf.moveTo(-.03,0)
  leaf.lineTo(-.011,.012)
  leaf.lineTo(.014,.01)
  leaf.lineTo(.045,-.001)
  leaf.lineTo(0,-.013)
  leaf.closePath()
  const geo=new T.ShapeGeometry(leaf)
  for(let i=0;i<285;i++) {
    const x=(rnd()<.5?-1:1)*(rnd()<.75?3.47+rnd()*.16:.32+rnd()*2.5)
    const m=new T.Mesh(geo,colors[i%4])
    m.rotation.set(-1.54,0,rnd()*tau)
    m.position.set(x,.003,rnd()*105-52)
    m.scale.setScalar(.32+rnd()*.95)
    root.add(m)
  }
  const ticket=label(320,170,c=>{
    c.fillStyle='#e2c3a7'
    c.fillRect(0,0,320,170)
    c.fillStyle='#484039'
    c.font='bold 34px sans-serif'
    c.fillText('高円寺 → 180円',26,71)
    c.font='20px sans-serif'
    c.fillText('当日限り有効   下車前途無効',17,119)
  })
  for(const [x,z] of [[.51,6.78],[-1.196,-14.6],[2.81,25.6]]) {
    box(root,ticket,x,.002,z,.086,.046,.001,-Math.PI/2,0,-.57)
    ball(root,black,x+.019,.003,z+.002,.0016,.0007,.0016)
  }
}

export function buildDeck(root:T.Group) {
  const base=concrete('concrete_floor',0x747b84,.92,.8)
  const deck=concrete('concrete_floor',0xbcd8ff,.68,.6,'floor')
  const edge=concrete('concrete_floor_worn_001',0xffffff,1.18,.74,'edge')
  edge.color.multiplyScalar(2.35)
  for(const [x,w,z,d] of [[0,8.5,21,66],[0,8.5,-36.84,34.32],[2.625,3.25,-15.84,7.68],[-2.625,3.25,-15.84,7.68]]) {
    box(root,base,x,-.892,z,w,1.754,d)
    const side=Math.sign(x)
    paving(root,deck,x?side*1.985:0,z,x?1.97:5.94,d,3.54)
  }
  for(const s of [-1,1]) {
    paving(root,edge,s*3.61,0,1.28,108,2.32)
    for(const z of [-41.25,-28,-11.97,3.8,18.01,38.4,49]) {
      box(root,oxide,s*2.01,.0008,z,1.91,.001,.013)
    }
    box(root,black,s*3.58,.001,0,.052,.002,108)
    box(root,paint(0xc47134),s*4.127,.003,0,.077,.005,108)
    box(root,steel,s*4.22,.002,0,.047,.005,108)
    for(let i=-53;i<54;i++) {
      for(const d of [-.017,.017]) box(root,steel,s*3.58+d,.003,i+.5,.009,.007,.998)
      for(let j=0;j<16;j++) box(root,oxide,s*3.58,.004,i+j/16,.046,.006,.01)
    }
  }
  tactile(root)
  markings(root)
  stairwell(root)
  ends(root)
  traces(root)
}
