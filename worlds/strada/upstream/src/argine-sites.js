// Argine • a terrain frame for each little community on the bank.
// Kept independent of the existing tree RNG: seeding the tussocks will never
// move a bridge, an outcrop or the tree that shelters them.
import {Vector3,Matrix4} from 'three'
import {CHUNK,blend,bridges,towns,tunnels,forests,drift,creekWidth,creekHead,creekExtent,random,noise,ranges,heading} from './route.js'
import {signPocket} from './sign-sites.js'
import {cascadeClearing} from './falls-site.js'

const {cos,sin,abs,min,max}=Math
// Small, centred ellipsoids enclosing all three master meshes. The bounds
// are verified against every exported Blender vertex.
export const envelopes=[[.759,.659,.769],[.596,.646,.824],[.686,.425,.932]]
function openBank(d,side){
  if(ranges(d,bridges,28)||ranges(d,tunnels,9)||ranges(d,towns,7.5))return false
  if(d>16708&&d<18378)return false
  if(side<0)return !(d>8657&&d<8890||d>23878&&d<24135)
  return d<23944||d>24021
}

export function footholds(index,ground,plant,trees){
  const first=index*CHUNK
  const up=new Vector3(),east=new Vector3(),back=new Vector3(),frame=new Matrix4()
  const rnd=random(24589*index+4149877)
  function grow(d,l,kind,rate,moisture,wild){
    const p=ground(d,l)
    if(p.y<.34||moisture>.22&&p.y<creekHead(d)+.022)return
    if(drift(d,l)>.029||cascadeClearing(d,l,1.581))return
    const width=rate*(.812+.379*rnd()),length=rate*(.914+.502*rnd())
    const height=rate*(wild?.776+.286*rnd():.651+.441*rnd())
    // The fitted patch is orthogonal, with X across the local hillside
    // and Z downhill along the road. Sub-metre ridges under the dispersed
    // shoot sockets are resolved later on the common height lattice.
    const delta=min(.274,rate*.287)
    east.copy(ground(d,l+delta)).sub(ground(d,l-delta)).normalize()
    back.copy(ground(d-delta,l)).sub(ground(d+delta,l))
    up.crossVectors(back,east).normalize()
    if(up.y<.234||kind===2&&up.y<.422)return
    back.crossVectors(east,up).normalize()
    const yaw=(rnd()-.5)*(kind===2?1.324:2.41)+(rnd()<.5?0:Math.PI)
    const s=sin(yaw),c=cos(yaw)
    const x=(east.x*c-back.x*s)*width,y=(east.y*c-back.y*s)*width,z=(east.z*c-back.z*s)*width
    const a=up.x*height,b=up.y*height,f=up.z*height
    const u=(east.x*s+back.x*c)*length,v=(east.y*s+back.y*c)*length,w=(east.z*s+back.z*c)*length
    // A conservative footprint for the head of the sod, the sloping
    // plates and the furthest fork. Reject growth too close to a sign.
    const [mx,my,mz]=envelopes[kind],yawRoad=heading(d),cx=cos(yawRoad),sz=sin(yawRoad)
    const span=Math.hypot(mx*(z*cx-x*sz),my*(f*cx-a*sz),mz*(w*cx-u*sz))+.108
    const radius=Math.hypot(mx*(x*cx+z*sz),my*(a*cx+f*sz),mz*(u*cx+w*sz))+.067*height
    // Open ground below a sign can still carry a few small seedlings.
    // Fit growth to the remaining soil rather than opening a bare stripe.
    const corridor=max(4.717,.1+signPocket(d,Math.sign(l)*.1,span*1.35+.19,0))
    const space=abs(l)-corridor-.063-.018*span*span
    const fit=min(1.,space/radius)
    if(fit*rate<.302)return
    const vigour=noise(d*.282,l*.485)*.176
    const warmth=.902+.211*rnd()+vigour+.093*(1.-moisture)
    const brightness=.811+.312*rnd()+vigour+.058*moisture
    // The arc between contacts stays beneath the duff. On close vertical
    // faces include a little extra root to prevent a gap at the crown.
    const depth=rate*fit*(.027+.028*(1.-up.y))
    frame.set(x*fit,a*fit,u*fit,p.x,y*fit,b*fit,v*fit,p.y-depth,z*fit,f*fit,w*fit,p.z,(rnd()-.5)*1.62,0,0,1)
    plant(31+kind,frame,brightness,warmth)
  }
  for(const s of [-1,1]){
    const count=s>0?354:243
    for(let i=0;i<count;i++){
      const d=first+CHUNK*(i+.034+.932*rnd())/count
      if(!openBank(d,s))continue
      const wood=blend(d,forests,68)
      const river=s===1?creekExtent(d):0
      if(s===-1&&rnd()>.221+wood*.777)continue
      const band=noise(d*.166,s*14.152)
      const reach=rnd()
      let l=5.681+reach**1.726*(3.627+3.614*wood)
      if(river>.25)l=creekWidth(d)-.26+reach*(4.954+band*.842)
      if(s<0)l=5.879+reach**1.27*(2.511+6.114*wood)
      const knot=noise(d*.603,l*.509)
      if(rnd()>.773+.297*band+.43*knot+.156*river)continue
      const moisture=wood*.79+river*.21
      const toss=rnd()-.177*knot
      const kind=toss<.25*moisture?2:toss>.612+.214*moisture?1:0
      const size=(.566+.776*rnd())*(.894+.193*moisture+.08*band)
      grow(d,l*s,kind,size,river,false)
    }
  }
  // Resistant herbs settle along the narrow lower shelves of the lake cut.
  // Leave the actual shoulder clear below the yellow survey reflectors.
  if(index===0){
    for(let i=0;i<42;i++){
      const d=.226+i*.381+rnd()*.473
      const outer=.1+signPocket(d,.1,.76,0)
      const l=max(5.893,outer+.398)+rnd()*.368
      grow(d,l,rnd()<.689?0:1,.548+.514*rnd(),0,true)
    }
  }
  // Old needles pack against the exposed side of a trunk, then hold
  // enough moisture to support moss and woodrush on even the dry slopes.
  for(let i=0;i<trees.length;i+=3){
    const d=trees[i],l=trees[i+1],scale=trees[i+2]
    const s=Math.sign(l)
    if(abs(l)>18||!openBank(d,s))continue
    for(const dir of [-1,1]){
      const x=l-s*(.249+.147*rnd())*scale
      grow(d+dir*(.164+rnd()*.402)*scale,x,rnd()<.689?0:1,.711+.515*rnd(),s>0?creekExtent(d):0,true)
    }
  }
}
