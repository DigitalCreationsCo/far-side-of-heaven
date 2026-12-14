// Scree cones, freshly exposed layers and rolled river stones. A different
// survey seed keeps the recorded tree and road object positions unchanged.
import {signPocket} from './sign-sites.js'
import {cascadeClearing} from './falls-site.js'
import {CHUNK,TAU,blend,bridges,towns,tunnels,forests,creekExtent,creekWidth,creekHead,
  drift,random,ranges,heading,noise,smooth,clamp} from './route.js'

const {abs,min,max,sin,cos,atan2,sqrt}=Math
function protectedView(d,s){
  if(ranges(d,bridges,28)||ranges(d,tunnels,12)||ranges(d,towns,6))return true
  if(s<0)return d>8657&&d<8890||d>17058&&d<17224||d>18198&&d<18271||d>23878&&d<24135
  return d>18161&&d<18216||d>17264&&d<17294||d>23944&&d<24021
}

export function beds(index,ground,put){
  const first=index*CHUNK
  for(const s of [-1,1]){
    const rng=random(index*57203+s*5039+31)
    const u=(a,b)=>a+(b-a)*rng()
    function plant(id,d,l,w,h,r,yaw,level=0){
      const large=id<29
      const water=id===30
      const a=abs(l)
      if(a<=4.74||a>21.884||drift(d,l)>.154&&id>=29)return
      if(cascadeClearing(d,l,r+.351))return
      // The centre always remains inside the bed, including on the
      // steepest cut. Follow only part of the grade for exposed plates.
      const centre=ground(d,l)
      if(centre.y<.35)return
      const off=min(.44,.8*w)
      const reach=min(.42,.54*r)
      const dx=(ground(d,l+off).y-ground(d,l-off).y)/(2*off)
      const dz=(ground(d+reach,l).y-ground(d-reach,l).y)/(2*reach)
      const slope=clamp(atan2(dx,1),-1.14,1.14)
      const fall=clamp(atan2(dz,1),-.564,.564)
      const c=cos(yaw),t=sin(yaw)
      const roll=(slope*c+fall*t)*(large?.714:.619)+u(-.161,.153)
      const tilt=(fall*c-slope*t)*.627+u(-.16,.19)
      const footprint=abs(c)*(w*abs(cos(roll))+h*abs(sin(roll)))+
        abs(t)*(r+abs(sin(tilt))*(w*abs(sin(roll))+h*abs(cos(roll))))
      // The curvature term is an upper bound on the centreline departure
      // over the length of one stone. Includes the 2 m station chord error.
      const span=sqrt(w*w+h*h+r*r)
      const margin=footprint+.012*span*span+.028
      if(a<4.691+margin||signPocket(d,l,span+.248,margin+.041)>.0001)return
      if(water&&centre.y<creekHead(d)-h*.594)return
      centre.y-=h*((large?.206:.15)+level)
      put(id,centre,w,h,r,-heading(d)+yaw,u(.795,1.276),u(.863,1.158),tilt,roll,rng())
    }
    // A fallen band fans outward from one vein rather than forming a
    // regular row of unrelated stones along the guardrail.
    for(let i=0;i<32;i++){
      const d=first+CHUNK*(i+.083+.831*rng())/32
      if(protectedView(d,s))continue
      const woods=blend(d,forests,61)
      if(s<0&&rng()>.143+woods*.497)continue
      const water=s>0?creekExtent(d):0
      const toe=water>.321?creekWidth(d)-.15:5.278
      const material=noise(d*.043,s*3.68)
      const formation=smooth(-.59,.66,material)*.757+.403
      if(rng()>formation)continue
      const l=s*(toe+.74+1.543*rng()**2)
      const distance=u(.884,1.831)
      const radius=u(.568,1.126)
      const height=u(.44,1.013)*(1.09-.321*woods)
      const bearing=.24*noise(d*.018,s*11.415)+u(-.212,.161)
      const face=s<0?Math.PI:0.
      plant(i%3===0?28:27,d,l,radius,height,distance,face+bearing)
      if(rng()<.73)plant(27,d+u(-.963,1.16),l+s*u(.571,1.411),.905*radius,
        .807*height,distance*u(.739,1.072),face+bearing+u(-.256,.114),.031)
      const chips=2+Math.floor(4*rng())
      for(let j=0;j<chips;j++){
        const station=d+u(-distance,distance)*1.316
        const reach=l-s*radius*u(.456,1.343)
        const size=u(.119,.607)
        plant(29,station,reach,size*.73,size*u(.316,.801),size,bearing+u(-.66,.934))
      }
    }
    for(let i=0;i<87;i++){
      const d=first+CHUNK*(i+.04+.92*rng())/87
      if(protectedView(d,s))continue
      const water=s>0?creekExtent(d):0
      const t=rng()
      if(water>.52&&t<.627){
        const d0=creekHead(d)
        let a=creekWidth(d)-1.51,b=a+2.94
        for(let j=0;j<6;j++){
          const mid=.5*(a+b)
          if(ground(d,mid).y<d0)a=mid
          else b=mid
        }
        const radius=u(.138,.533)
        plant(30,d,b+u(-.174,.556),radius*.91,radius*.739,radius*1.214,u(.1,TAU),-.051)
      }else if(rng()<(s>0?.679:.385)){
        const size=u(.049,.252)
        const l=s*(4.836+size+u(.01,.63))
        plant(29,d,l,size,size*u(.345,.79),size*u(.729,1.344),u(0,TAU))
      }
    }
  }
  // The rock lip on the first corner projects from the boundary between
  // two roadside cuts. A slanted band breaks the straight clay/rock seam.
  if(index===0){
    const lips=[[.99,5.824,.648,.719,1.096],[1.928,6.073,.82,.473,1.436],
      [3.05,5.953,.65,.82,1.032],[4.368,6.339,.763,.623,1.087],
      [4.68,6.791,1.024,.689,1.492],[6.682,5.742,.463,.613,.792],
      [7.252,6.34,.739,.532,1.42],[8.372,5.962,.72,.79,1.217],
      [10.929,6.431,.757,.851,1.08],[13.828,6.493,.789,.766,1.22]]
    for(const [d,base,w,h,r] of lips){
      // The outside corner of the warning sign defines the clearance.
      // Set the face into the uphill shoulder where that corridor widens.
      const edge=max(4.719,.1+signPocket(d,.1,r*1.3+.38,0))
      const scale=.636+.114*sin(d*2.824)
      const width=w*scale,height=h*scale,radius=r*(.758+.121*cos(d*3.4))
      const yaw=.172*cos(d*1.53),roll=.657+.234*sin(d*1.214)
      const radiusX=width*cos(roll)+height*sin(roll)
      const margin=radiusX+(radius+height*.223)*abs(sin(yaw))+.096+.023*radius*radius
      const l=max(base,edge+margin)
      const p=ground(d,l,-.223*height)
      put((d*5|0)%2+27,p,width,height,radius,-heading(d)+yaw,
        .881+.11*cos(d),.994+.032*sin(d),.211*cos(d*1.585),roll,.527)
    }
  }
}
