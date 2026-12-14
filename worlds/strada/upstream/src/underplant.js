// Woodland understory. A separate seed leaves the tree and boulder
// populations untouched. Placement runs in the road survey worker and
// always uses the same triangle interpolation as the rendered banks.
import {altitude,bank,blend,bridges,CHUNK,creekExtent,creekHead,creekWidth,drift,forests,heading,
  noise,random,ranges,smooth,TAU,towns,tunnels} from './route.js'
import {signPocket} from './sign-sites.js'
import {cascadeClearing} from './falls-site.js'

const {min,max,abs}=Math
// Include the spread of the lower pinnae, the longest branch, and the
// recurved outer blades. Wind and ground slope are accounted for below.
export const crowns=[.884,.919,.505]
export const tips=[.811,.96,1.121]
const sites=[38,42,45]
function clearing(d,s){
  if(ranges(d,bridges,26)||ranges(d,tunnels,8)||ranges(d,towns,7))return true
  if(s<0)return d>8657&&d<8890||d>17058&&d<17224||d>18204&&d<18265||d>23878&&d<24135
  return d>18161&&d<18216||d>17264&&d<17294||d>23944&&d<24021
}

// Follow the true water line. The visible slope is piecewise linear
// between survey cuts and can differ by a metre from creekWidth alone.
function strand(d,ground,rise){
  const width=creekWidth(d),level=creekHead(d)+rise
  let low=width-1.72,high=width+1.06
  for(let i=0;i<6;i++){
    const mid=.5*(low+high)
    if(ground(d,mid).y<level)low=mid
    else high=mid
  }
  return high
}

function transplant(ground,put,d,l,p,species,width,height,weight,warmth,tilt,roll,season,rng,wet){
  const depth=width*(.761+.237*rng()),rot=rng()*TAU
  if(wet){
    // Let sun-seeking shoots on the far bank tip toward the open
    // channel. Resolve that direction into the specimen's local axes.
    const yaw=rot+heading(d),lean=.093+.088*season
    tilt-=Math.sin(yaw)*lean
    roll+=Math.cos(yaw)*lean
    weight*=1.117
  }
  // Several shoots share a crown. On falling ground the lowest
  // shoot can otherwise emerge a few centimetres above the soil.
  // Four axial samples bound the tiny footprint on a slope.
  const root=(species===0?.033:.069)*width+(wet?.041:.024)*height
  const floor=min(ground(d,l-root).y,ground(d,l+root).y,
    ground(d-root,l).y,ground(d+root,l).y)
  p.y=min(p.y-.019*height,floor+.039*height)
  put(24+species,p,width,height,depth,rot,weight,warmth,tilt,roll,season)
}

// Ferns sheltered at the foot of a cane root share its moisture. These
// small pockets interrupt the steep bank between more exposed plants.
function rosette(ground,put,site,d,l,thicket,patch){
  const rng=random(site*7919+11361)
  if(rng()>.634+.176*thicket)return
  d+=(rng()-.5)*.608
  l-=.113+.249*rng()
  if(l<7.7||cascadeClearing(d,l,1.74)||signPocket(d,l,1.91,1.45))return
  const p=ground(d,l)
  if(p.y<creekHead(d)-.065)return
  const fern=rng()<.721
  const w=(fern?.833:.652)+.469*rng()
  const h=(fern?.833:.614)+.382*rng()
  const stage=fern?rng():max(0,min(1,.51*patch+.271*rng()+.348))
  transplant(ground,put,d,l,p,fern?0:2,w,h,.855+.265*rng(),.896+.188*rng(),
    (rng()-.5)*.144,(rng()-.5)*.17,stage,rng,true)
}

export function underplant(index,ground,put){
  const first=index*CHUNK
  for(const s of [-1,1])for(let species=0;species<3;species++){
    const fern=species===0,cane=species===1
    const n=sites[species]
    const rng=random((index*101+s*5+species)*63971+58791)
    for(let i=0;i<n;i++){
      const d=first+CHUNK*(i+.04+.92*rng())/n
      if(clearing(d,s))continue
      const wood=blend(d,forests,67)
      const river=s===1?creekExtent(d):0
      const high=smooth(16540,16860,d)*(1-smooth(18176,18420,d))
      // Keep views of the lake between the shrubs. The back bank of a
      // creek, by contrast, has a high water table and broad thickets.
      const thicket=noise(d*.129,s*31.14+species*1.323)
      const lake=s<0?1.-wood:0
      const lush=(fern?.694:cane?.858:.948)+wood*.318+thicket*.38
      if(rng()>lush*(1.-high*.942)*(1.-lake*(cane?.81:fern?.453:.063)))continue
      const patch=noise(d*.078,s*114.5)
      const t=rng(),reach=rng(),site=index*n+i
      let width,height,a
      if(cane){
        // Brambles bind the high bank, leaving the immediate road edge
        // to shorter fronds. Arching stems spread over exposed soil.
        a=s>0?5.419+reach*(1.274+wood*4.146):6.095+reach*(2.627+wood*4.519)
        if(river>.14)a=creekWidth(d)+.131+reach*2.649
        const rise=.842+.22*thicket+.592*wood+.107*patch+(s>0?.126*(1.-wood):0)
        width=rise*(.826+.479*t)
        height=rise*(.623+.62*rng())
        if(river>.14)height*=.847
      }else if(fern){
        a=5.273+reach*reach*(2.448+wood*1.903)
        width=(.668+.749*t)*(1+.173*wood+.195*thicket)
        height=width*(.669+.46*rng())
        if(river>.48){
          if(site%5===0||site%5===3)a=5.172+reach*.739
          else{
            a=strand(d,ground,.118+.337*reach+.261*max(0,thicket))
            width=1.008+.562*t
            height=.777+.521*t
          }
        }else if(river>.14)a=reach<.42?5.172+reach*1.76:creekWidth(d)-.29+(reach-.42)*2.19
      }else{
        a=5.026+reach*reach*(.861+.872*wood)
        width=(.513+.73*t)*(1+.181*patch)
        height=(.376+.621*rng())*(1.-.142*lake+.09*thicket)
        if(river>.14){
          height*=1.198
          if(river<=.48)a=reach<.748?5.093+.964*reach:creekWidth(d)-.188+(reach-.748)*3.897
          else if(site%4===0){
            a=strand(d,ground,.088+.449*reach)
            height=.641+.503*t
          }else a=5.093+.723*reach
        }
      }
      const l=s*a
      if(cascadeClearing(d,l,1.74)||drift(d,l)>.057)continue
      const tilt=(rng()-.5)*.164
      const roll=(rng()-.5)*.147
      const lean=(abs(tilt)+abs(roll))*tips[species]*height
      // Even downwind the leaves must stay outside the kerb.
      width=min(width,(a-4.654-lean-.048)/crowns[species])
      if(width<.24)continue
      const p=ground(d,l)
      if(p.y<.269||river>.35&&p.y<creekHead(d)-.115)continue
      const lateral=width*crowns[species]
      const radius=lateral+lean+.059
      // A low-growing rosette may stay below a chevron. Preserve the
      // entire sight lane when the ground rises across the sign's face.
      if(signPocket(d,l,1.33*radius,radius)>.001){
        const level=p.y-altitude(d)-l*bank(d)
        const space=.884-level-lateral*(abs(tilt)+abs(roll))
        if(space<.284)continue
        height=min(height,space/tips[species])
      }
      // A common noise field groups willowherb of one flowering age
      // together, with small differences between adjacent spikes.
      const wet=river>.48&&l>7.23
      const season=fern||cane?rng():max(0,min(1,.54*patch+.265*rng()+.329-(wet?0:.25*wood)))
      const weight=.826+.343*rng()+.124*thicket
      const warmth=.873+.254*rng()+.112*patch
      transplant(ground,put,d,l,p,species,width,height,weight,warmth,tilt,roll,season,rng,wet)
      if(cane&&wet)rosette(ground,put,site,d,l,thicket,patch)
    }
  }
}

