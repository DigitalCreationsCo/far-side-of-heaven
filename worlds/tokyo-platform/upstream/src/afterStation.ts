import * as T from 'three'
import { box, paint, random, rod } from './parts'
import { group } from './stationArt'
import { black, rust, iron, wire, torn, derelictVendor, derelictBin, type Rand } from './relics'

const slate = paint(0x252a29,.57,.22)
const gasket = paint(0x161917,.78,.04)
const chip = paint(0xc6b9a1,.58,.19)

function deadScreen(panel:T.Group,front:T.Mesh,rand:Rand) {
  // Leave the original dark backing behind the array of dead display modules.
  front.visible=false
  const view=group(panel,0,0,front.position.z,front.rotation.y)
  for(let i=0;i<8;i++) {
    const x=(i-3.5)*.279
    for(const y of [-.143,.086]){
      if(rand()<.17) {
        for(const s of [-1,1]){
          box(view,iron,x+s*.116,y,.006,.012,.182,.009)
          for(let j=0;j<3;j++)box(view,rust,x+s*.071,y-.062+j*.053,.004,.017,.028,.008)
        }
        wire(view,black,.006,[x-.087,y+.086,.01],[x-.08,y-.12,.062],
          [x+.068,y-.154,.105],[x+.09,y+.05,.009])
      } else {
        box(view,rand()<.31 ? gasket:slate,x,y,.006,.269,.216,.012)
        for(let j=-3;j<=3;j++)box(view,black,x,y+j*.029,.013,.261,.003,.003)
      }
    }
    box(view,iron,x,.265,.005,.273,.028,.011)
  }
}

function fracture(panel:T.Group,face:T.Mesh<T.PlaneGeometry>,rand:Rand,hero:boolean){
  const {width,height}=face.geometry.parameters
  const x=width*.5,y=height*.5
  const decal=group(panel,0,0,face.position.z,face.rotation.y)
  // Three radiating cracks and chips follow an impact in one lower corner.
  const side=face.position.z>0?1:-1
  const cx=side*(x-.135),cy=-y+.092
  for(const [tx,ty] of [[side*x,cy-.046],[cx-side*.2,-y],[cx-.26*side,cy+.27]]){
    let u=cx,v=cy
    for(let i=1;i<=7;i++){
      const a=cx+(tx-cx)*i/7+(rand()-.5)*.017
      const b=cy+(ty-cy)*i/7+(rand()-.5)*.017
      rod(decal,black,u,v,.003,a,b,.003,.003,4)
      if(i%3===0) rod(decal,iron,a,b,.003,a-.053*side,b+.011,.003,.002,4)
      u=a; v=b
    }
  }
  for(let i=0;i<12;i++){
    const w=.008+.03*rand()
    box(decal,i%4?iron:chip,cx+(rand()-.5)*.085,cy+(rand()-.5)*.048,.003,w,.009,.008,0,0,rand()*2)
  }
  // Most station names are still legible but several other inserts have broken away.
  if(!hero && rand()<.4) torn(face,1,.34+rand()*.34,rand,.004)
}

function suspended(sign:T.Group,rand:Rand,opposite:boolean){
  const parts=sign.children.slice()
  const face=parts.find(o=>o instanceof T.Mesh && o.geometry instanceof T.PlaneGeometry)
  if(!(face instanceof T.Mesh))return
  const w=face.geometry.parameters.width+.063
  const h=face.geometry.parameters.height+.062
  const hero=!opposite && sign.position.z===5.7
  const led=Math.abs(sign.position.x)===1.66
  const span=w*.35
  const drop=hero ? .18 : .016+rand()*(opposite ? .101 : .13)
  const body=group(sign,0,0,0)
  let ceiling=0
  for(const m of parts) {
    if(!(m instanceof T.Mesh))continue
    if(m.position.y>h/2+.095) {
      if(m.geometry.type==='BoxGeometry') {
        if(m.position.x>0) ceiling=m.position.y
      } else if(m.position.x>0) m.visible=false
      continue
    }
    body.add(m)
    if(m.geometry instanceof T.PlaneGeometry) {
      if(led)deadScreen(body,m,rand)
      else fracture(body,m,rand,hero)
    }
  }
  // Rotate the cabinet about the one sound collar, leaving both anchor plates
  // and the intact ceiling rod in their original positions.
  body.rotation.set(hero ? .042 : rand()*.053,hero ? -.48 : (rand()-.5)*.183,-drop,'YXZ')
  const pivot=new T.Vector3(-span,h/2+.036,0)
  body.position.copy(pivot).sub(pivot.clone().applyQuaternion(body.quaternion))
  body.updateMatrix()
  const socket=new T.Vector3(span,h/2+.051,0).applyMatrix4(body.matrix)
  const stub=ceiling-.195
  rod(sign,rust,span,ceiling,0,span+.041,stub,.024,.02)
  rod(sign,iron,span+.041,stub,.024,span+.051,stub-.073,.036,.012)
  wire(sign,black,.014,[span-.032,ceiling,0],[span-.025,stub-.026,.076],
    [socket.x+.019,socket.y+.289,socket.z*.91],socket.toArray())
  const end=socket.clone().add(new T.Vector3(-.036,-.076,.057))
  wire(sign,rust,.007,[span,stub,.032],[span-.12,stub-.24,.099],
    [socket.x-.158,socket.y+.191,socket.z+.014],end.toArray())
  box(body,rust,span,h/2+.019,0,.202,.033,.128,0,0,.062)
  if(hero) {
    wire(sign,black,.005,[span+.048,stub,.029],[span+.108,stub-.192,.022],
      [span+.118,stub-.304,.006],[span+.067,stub-.354,.02])
    for(const offset of [-.012,.01]) {
      rod(sign,iron,span+.067,stub-.354,.02,span+.056+offset,stub-.398,.04+.5*offset,.002)
    }
    // The retaining strip still grips the housing at one end.
    box(body,rust,span-.023,-h/2-.033,.104,.645,.014,.02,0,0,-.107)
    for(let i=0;i<3;i++) {
      const p=.531+.138*i
      rod(body,iron,p,-h/2-.012,.08,p,-h/2-.033,.109,.009)
    }
  }
}

function stoppedClock(g:T.Group,rand:Rand){
  const mount=g.children.find(o=>o.position.y>.36)
  if(!(mount instanceof T.Mesh))return
  const clock=group(g,0,0,0)
  for(const m of g.children.slice()) {
    if(m===clock || m===mount)continue
    clock.add(m)
    if(m instanceof T.Group) {
      for(const hand of m.children) {
        if(hand.position.z!==.008)continue
        if(hand.scale.x<.005)hand.visible=false
        else {
          // A loose hand resting against the bottom of the dial.
          const angle=rand()<.5 ? .11 : -.19
          const length=hand.scale.y
          hand.position.set(Math.sin(angle)*length/2,-Math.cos(angle)*length/2,.009)
          hand.rotation.set(0,0,angle)
        }
      }
      const view=group(m,0,0,.012)
      wire(view,black,.003,[.007,.256,0],[.046,.199,.001],[.051,.132,0],[.092,.103,0],[.083,.079,0])
    }
  }
  clock.rotation.z=.135+rand()*.22
  clock.position.x=.25*Math.sin(clock.rotation.z)
  clock.position.y=.25*(1-Math.cos(clock.rotation.z))
}

function seating(g:T.Group,rand:Rand) {
  for(const row of g.children) {
    if(!(row instanceof T.Group))continue
    const pieces=row.children.filter((o):o is T.Mesh=>o instanceof T.Mesh)
    const shells=pieces.filter(o=>o.geometry.type==='BufferGeometry' && o.position.y===0)
    for(const seat of shells) {
      const x=seat.position.x
      const bolts=pieces.filter(o=>o.position.y===.68 && Math.abs(o.position.x-x)<.16)
      const damage=rand()
      if(damage<.34) {
        seat.visible=false
        for(const bolt of bolts)bolt.visible=false
        // Twisted punched lugs and the pair of bolts previously below the seat.
        for(const s of [-1,1]) {
          box(row,iron,x+s*.133,.412,.243,.031,.017,.196,rand()*.33,0,0)
          rod(row,rust,x+s*.079,.404,.22,x+s*.079,.441,.22,.012,6)
        }
        if(rand()<.52) {
          const scrap=seat.clone()
          scrap.visible=true
          scrap.rotation.set(.031,rand()*.5,0)
          scrap.scale.set(.79,.11,.56)
          scrap.position.set(x,-.018,.086)
          row.add(scrap)
        }
      } else if(damage<.81) {
        // The thin back has broken across the waist of the moulded seat.
        // Compress its upper lip onto an irregular split without touching any
        // geometry reused by the present-day bench.
        const shell=seat.geometry.clone()
        const p=shell.attributes.position
        const phase=rand()*7
        for(let i=0;i<p.count;i++) {
          const u=p.getX(i),v=p.getY(i),w=p.getZ(i)
          const split=.508+.037*Math.sin(51*u+phase)+u*.181
          if(v>split) {
            p.setXYZ(i,u,split+.067*(v-split),.084+.024*Math.cos(15*u+phase)+.08*w)
          }
        }
        shell.computeVertexNormals()
        seat.geometry=shell
        for(const bolt of bolts)bolt.visible=false
        seat.rotation.y=(rand()-.5)*.193
      }
    }
    for(const piece of pieces) {
      if(piece.position.y===.618 && rand()<.55) {
        piece.visible=false
        const px=piece.position.x
        for(const arm of pieces) {
          if(arm.position.x!==px || arm.position.y<.49 || arm.position.y>.56)continue
          arm.material=rust
          if(rand()<.4)arm.visible=false
        }
      }
    }
  }
}

function adverts(g:T.Group,rand:Rand,opposite:boolean) {
  const frame=group(g,0,.684,0)
  const empty=rand()<(opposite ? .43 : .18)
  for(const item of g.children.slice()) {
    if(item===frame)continue
    if(item instanceof T.Mesh && (Math.abs(item.position.x)>.915 || item.position.y<.64))continue
    item.position.y-=.684
    frame.add(item)
    if(empty) {
      item.visible=false
      continue
    }
    if(!(item instanceof T.Group))continue
    for(const part of item.children.slice()){
      if(!(part instanceof T.Mesh))continue
      if(part.geometry instanceof T.PlaneGeometry) {
        const extension=rand()<.21 ? .32 : .035
        torn(part,.018+rand()*extension,.037+rand()*extension,rand,.033)
        const cx=part.position.x
        for(let i=0;i<6;i++) {
          // Hardened adhesive survives under the torn vinyl.
          const w=.01+rand()*.047
          box(item,i%2?rust:iron,cx+(rand()-.5)*.73,.43-rand()*.923,.023,w,.1*rand()+.017,.003,0,0,rand()*.21)
        }
      } else if(part.position.z===.012) {
        part.material=rand()<.5?iron:paint(0x89826b,.82,.21)
      }
    }
  }
  if(empty) {
    box(g,iron,0,.717,0,1.893,.053,.094)
    const x=rand()<.5 ? -.923:.923
    box(g,rust,x*.51,1.927,0,.995,.054,.101,0,0,.458*Math.sign(x))
    wire(g,iron,.009,[x,1.91,.036],[x*.88,1.55,.063],[x*.77,.991,.013],[x*.87,.741,.02])
  } else {
    frame.rotation.set((rand()-.5)*.172,0,-.014-rand()*.079)
    frame.position.y-=.014
  }
}

function umbrella(g:T.Group,rand:Rand) {
  // The cloth disappeared long ago. Ribs and the corroded stick lie beneath
  // the nearest post, inside the footprint of the existing obstacle.
  g.clear()
  g.position.set(g.position.z>0 ? .405 : -.184,.017,g.position.z>0 ? 7.5 : -2.337)
  g.rotation.set(0,g.position.z>0 ? .094 : Math.PI*.5,0)
  rod(g,iron,0,0,0,0,0,.771,.007)
  for(let i=0;i<6;i++){
    const x=(rand()-.5)*.224
    wire(g,i%2?rust:iron,.003,[0,0,.081],[x*.34,rand()*.039,.316],
      [x*.84,rand()*.011,.52],[x,0,.624+rand()*.076])
  }
  wire(g,rust,.012,[0,0,.745],[0,.002,.819],[.036,0,.849],[.067,0,.83],[.071,0,.795])
}

function island(g:T.Group,opposite:boolean) {
  const rand=random(opposite?5793:5109)
  for(const part of g.children.slice()) {
    const {x,y,z}=part.position
    if(part instanceof T.Group) {
      if(y>2.3) {
        if(y===2.78) stoppedClock(part,rand)
        else suspended(part,rand,opposite)
      } else if(Math.abs(x)===.28) derelictVendor(part,rand)
      else if(Math.abs(x)===.258) derelictBin(part,rand)
      else if(y===.016) umbrella(part,rand)
      else if(x===0 && y===0 && part.rotation.y===Math.PI/2) {
        if(part.children.some(o=>o instanceof T.Group && o.position.y===1.436))adverts(part,rand,opposite)
        else seating(part,rand)
      }
    } else if(!opposite && part instanceof T.Mesh) {
      if(z===-3.97 || y===.029) part.visible=false
      if(z===5.166) torn(part,.083,.51,rand,.012)
    }
  }
}

export function afterStation(root:T.Group) {
  const station=root.getObjectByName('高円寺・駅設備')
  if(station instanceof T.Group) island(station,false)
  for(const part of root.children) {
    if(part instanceof T.Group && part.position.x===-12.075) island(part,true)
    if(!(part instanceof T.Mesh)) continue
    // Both pieces of each platform ticket are gone.
    if(part.position.y===.002 && part.scale.x===.086 && part.scale.z===.001)part.visible=false
    if(part.position.y===.003 && part.scale.x===.0016)part.visible=false
  }
}
