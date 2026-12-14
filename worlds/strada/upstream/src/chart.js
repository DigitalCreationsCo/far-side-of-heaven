import {CHUNK,roadPoint,groundPoint,creekWidth,creeks,bridges,tunnels,ranges} from './route.js'
import {cuts} from './scatter.js'

const {min,max,ceil,sign}=Math
const stations=[-540,-380,-258,...cuts.slice(0,20).reverse().map(v=>-v),...cuts]
const first=0.3
function cross(a,b,level,target){
  const u=(level-a.y)/(b.y-a.y)
  target.push(a.x+(b.x-a.x)*u,a.z+(b.z-a.z)*u)
}

// A horizontal slice through the same piecewise terrain as the drive.
// Keeping the slices in world coordinates means the map can rotate with
// the car without having to resample the coast or contour lines.
function contour(a,b,c,lines){
  const low=min(a.y,b.y,c.y),high=max(a.y,b.y,c.y)
  for(let k=ceil(low/24)*24;k<high;k+=24){
    if(k<=0)continue
    const above=a.y>k,over=b.y>k,tall=c.y>k
    if(above!==over)cross(a,b,k,lines)
    if(over!==tall)cross(b,c,k,lines)
    if(tall!==above)cross(c,a,k,lines)
  }
}
export function cartography(index){
  const shore=[],relief=[],creek=[]
  const start=index*CHUNK,end=start+CHUNK
  let prev
  for(let d=start;d<=end;d+=8){
    const row=stations.map(l=>groundPoint(d,l))
    let covered=false
    for(let i=1;i<row.length;i++){
      const a=row[i-1],b=row[i]
      if(!covered&&b.y>=first&&a.y<first){
        cross(a,b,first,shore)
        covered=true
      }
      if(prev){
        contour(prev[i-1],prev[i],a,relief)
        contour(b,a,prev[i],relief)
      }
    }
    if(!covered)throw Error('Missing waterline at '+d)
    if(ranges(d,creeks)){
      const p=roadPoint(d,(5.6+creekWidth(d))*.5)
      creek.push(p.x,p.z)
    }
    prev=row
  }
  return {shore,relief,creek}
}
const trace=(path,points)=>{
  for(let k=0;k<points.length;k+=2)path.lineTo(points[k],points[k+1])
}
function chartPaths(data){
  const contour=new Path2D(),creek=new Path2D()
  for(let i=0;i<data.relief.length;i+=4){
    contour.moveTo(data.relief[i],data.relief[i+1])
    contour.lineTo(data.relief[i+2],data.relief[i+3])
  }
  trace(creek,data.creek)
  return {contour,creek,shore:data.shore}
}

// Only the neighbouring tiles are held. One small update every 80 m.
// The house footprints use the street plan, including actual gaps for
// the small squares, steep inside bends and café terraces.
export class Chart{
  tiles=new Map()
  structures=[]
  attach(game){
    this.structures=[]
    for(const {d,l,depth,width} of game.villages?.plots??[]){
      const front=roadPoint(d,l)
      const rear=roadPoint(d,l+depth*sign(l))
      this.structures.push({d,a:front,b:rear,width})
    }
    const lift=game.funivia
    if(lift?.run){
      this.lift=new Path2D()
      this.liftStations=[]
      for(const mast of lift.run.supports){
        const p=lift.root.position.clone()
        p.x-=mast.t*Math.sin(lift.run.yaw)
        p.z-=mast.t*Math.cos(lift.run.yaw)
        this.lift.lineTo(p.x,p.z);this.liftStations.push(p)
      }
    }
  }
  paint(c,d,pos,a,scale){
    const lo=Math.floor((d-512)/CHUNK),hi=Math.floor((d+744)/CHUNK)
    if(this.last!==lo||this.end!==hi){
      this.last=lo;this.end=hi
      for(const k of this.tiles.keys())if(k<lo||k>hi)this.tiles.delete(k)
      const water=new Path2D()
      let firstZ,endZ
      for(let k=lo;k<=hi;k++){
        if(!this.tiles.has(k))this.tiles.set(k,chartPaths(cartography(k)))
        const block=this.tiles.get(k)
        if(k===lo)firstZ=block.shore[1]
        trace(water,block.shore)
        endZ=block.shore.at(-1)
      }
      water.lineTo(-1700,endZ);water.lineTo(-1700,firstZ);water.closePath()
      this.water=water
    }
    c.save()
    c.rotate(-a);c.scale(scale,scale);c.translate(-pos.x,-pos.z)
    c.fillStyle='rgba(48,117,129,.65)'
    c.fill(this.water)
    c.lineWidth=1.21/scale;c.strokeStyle='#d5ebe981';c.stroke(this.water)
    c.lineCap='butt'
    c.strokeStyle='#f6ecc832';c.lineWidth=.647/scale
    for(const {contour} of this.tiles.values())c.stroke(contour)
    c.strokeStyle='#6eb6c5a6';c.lineWidth=2.1/scale
    for(const {creek} of this.tiles.values())c.stroke(creek)
    c.strokeStyle='#fff1d856'
    for(const item of this.structures){
      if(item.d<d-433||item.d>d+650)continue
      c.lineWidth=item.width
      c.beginPath();c.moveTo(item.a.x,item.a.z);c.lineTo(item.b.x,item.b.z);c.stroke()
    }
    if(this.lift&&d>16450&&d<17811){
      c.strokeStyle='#fff9';c.lineWidth=.872/scale
      c.setLineDash([6,7])
      c.stroke(this.lift);c.setLineDash([])
      c.fillStyle='#fffc'
      for(const p of this.liftStations)c.fillRect(p.x-3,p.z-3,6,6)
    }
    c.strokeStyle='#d3e2eca4';c.lineWidth=1.03/scale
    for(const [a,b] of bridges)if(b>=d-426&&a<=d+677){
      for(const sign of [-1,1]){
        c.beginPath()
        for(let t=a;t<b+7;t+=6){
          const p=roadPoint(min(t,b),sign*13.4)
          c.lineTo(p.x,p.z)
        }
        c.stroke()
      }
    }
    for(const [a,b] of tunnels)if(b>=d-426&&a<=d+677){
      c.strokeStyle='#bbc3c970'
      c.lineWidth=9.76/scale;c.beginPath();c.setLineDash([8,5])
      for(let t=a;t<b+7;t+=6){
        const p=roadPoint(min(t,b));c.lineTo(p.x,p.z)
      }
      c.stroke();c.setLineDash([])
    }
    c.restore()
  }
}
