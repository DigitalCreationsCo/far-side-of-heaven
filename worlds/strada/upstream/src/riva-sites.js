// The low western shore of Lago di Sera. The slope seen through the
// first pair of birches is several hundred metres around the bend.
// Survey the same triangles that build the road, including the apron
// beyond 32 m where the side cuts continue west in world coordinates.
import {Euler,Matrix4,Quaternion,Vector3} from 'three'
import {altitude,blend,bridges,forests,groundPoint,heading,LENGTH,noise,random,ranges,smooth,TAU,towns,tunnels} from './route.js'
import {cuts} from './verge-ground.js'
import {signPocket} from './sign-sites.js'

const {floor,min,max,sin,cos,sqrt}=Math
const start=-62
export const SITE=18,shoreEnd=1430

// Each query is expressed as a route station and a positive distance
// across a bank. The uphill and downhill meshes have opposite diagonals
// with respect to the road. Interpolate from west to east on both.
export function shoreline(side=-1){
  const grid=new Map()
  function point(d,i){
    const key=d*64+i
    let p=grid.get(key)
    if(!p){
      p=groundPoint(d,side*cuts[i])
      grid.set(key,p)
    }
    return p
  }
  const east=new Vector3(),north=new Vector3()
  return function sample(d,a,p,n){
    const s=floor(d*.5)*2
    let i=1
    while(i<cuts.length-1&&cuts[i]<a)i++
    const left=side<0?i:i-1,right=side<0?i-1:i
    const x=(a-cuts[left])/(cuts[right]-cuts[left]),z=.5*(d-s)
    const b=point(s,right),e=point(s+2,left)
    if(x+z<1){
      const v=point(s,left)
      p.copy(v).multiplyScalar(1-x-z).addScaledVector(b,x).addScaledVector(e,z)
      if(n)n.crossVectors(east.subVectors(b,v),north.subVectors(e,v)).normalize()
    }else{
      const v=point(s+2,right)
      p.copy(v).multiplyScalar(x+z-1).addScaledVector(b,1-z).addScaledVector(e,1-x)
      if(n)n.crossVectors(east.subVectors(v,e),north.subVectors(v,b)).normalize()
    }
    return p
  }
}

// Oblique strata run down to the lake in short steps. The first six
// buttresses silhouette the two visible headlands from the start line.
// Station, offset, radius, exposed height, direction along the shore.
const escarpment=[
  [228,45,5.1,5.6,-.39],[244,57,6.1,7.3,.27],[257,70,6.9,5.7,.54],
  [272,102,7.8,6.6,-.18],[287,118,6.4,6.8,.46],[311,123,8.6,7.5,.28],
  [327,90,6.1,4.2,-.55],[342,112,4.9,5.2,.23],[352,127,7.9,5.8,-.35],
  [387,105,6.3,5.6,-.21],[437,112,8.4,6.7,.53],[473,118,6.4,5.3,.46],
  [506,138,8.8,7.2,.41],[524,153,6.2,5.7,-.31],[552,131,8.7,7.8,-.64],
  [574,151,7.1,5.2,.18],[585,134,5.7,3.8,.62],
  [1130,77,6.6,7.1,-.28],[1194,102,6.2,5.1,.37],[1241,116,7.2,6.7,.16],
  [1290,126,5.1,3.2,-.21],[1337,87,7.9,7.4,.51],[1404,65,6.3,6.7,.29]
]
// Interleaved rock, willow and low juniper groups between the birches.
// Stay below the uninterrupted view of the sails and sunlit water.
const islands=[
  [-3.1,8.3,1.67],[6.68,7.75,1.28],[11.3,7.12,.97],[16.4,9.3,1.66],
  [21.26,7.6,1.35],[26.74,8.29,1.03],[30.33,7.24,1.18],[32.6,8.16,1.27],
  [34.59,6.95,.89],[38.45,8.09,1.61],[42.63,9.41,1.31],[46.92,7.52,1.43],
  [55.35,8.67,1.84],[60.12,8.08,1.22],[66.54,7.14,.81],[74.51,9.29,1.76],
  [86.35,8.52,1.47],[94.27,7.09,1.13],[106.61,8.38,1.66]
]

// Small, broken lips below the scree. Scattered plants occupy fissures
// along the grain while the open soil between each group stays visible.
// Station, lateral distance, clast size and inclination of the seam.
const ribs=[
  [1.73,6.17,.379,.46],[4.58,5.94,.331,-.36],[5.98,6.17,.406,.39],
  [7.28,5.99,.287,.51],[8.46,6.15,.382,-.44],[9.56,6.06,.213,-.34],
  [11.45,6.25,.289,.57],[14.5,6.21,.34,.11],[16.36,5.97,.341,-.412],
  [384.4,15.2,.841,.14],[391.1,13.7,.915,-.253],[394.3,17.41,1.127,-.12],
  [395.68,13.52,.796,.431],[397.21,15.44,.732,-.47],[398.25,18.48,1.03,-.43],
  [399.26,12.62,.65,-.42],[400.84,14.18,.934,.45],[402.48,15.51,.678,.615],
  [404.26,18.36,.883,.521],[407.21,13.5,.861,-.362],
  [214.9,-12.1,.71,-.491],[307.8,-13.68,.78,.28],[382.3,-17.57,1.03,.38],
  [401.14,-11.93,.74,.72],[473.29,-14.26,.94,-.344],[572.62,-16.29,.89,.26]
]
export function rivaSites(whole=false){
  const sample=shoreline(),p=new Vector3(),n=new Vector3(),scale=new Vector3()
  const rock=[],spray=[],grove=[]
  const q=new Quaternion(),euler=new Euler(),m=new Matrix4()
  function put(list,d,w,h,b,yaw,tip,tilt,span,cell,tint,light,radius){
    q.setFromEuler(euler.set(tip,yaw,tilt,'YXZ'))
    m.compose(p,q,scale.set(w,h,b))
    const i=list.length
    m.toArray(list,i)
    list[i+3]=span
    // The integer selects a swatch. A fractional station lets the shader
    // fade along the actual road cut as well as by distance to the car.
    list[i+7]=cell+.125+(d%3072)/4096
    list[i+11]=tint
    list[i+15]=light
    list[i+16]=radius
    list[i+17]=d
  }
  const free=(d,r=1)=>d>=start&&d<=shoreEnd&&!ranges(d,bridges,27+r)&&
    !ranges(d,tunnels,24+r)&&!ranges(d,towns,33+r)

  function bed(d,a,w,h,trend,seed,remote){
    const rng=random(seed)
    // Slabs interlock along the fault. The smaller loosened blocks
    // settle along the western toe in front of the exposed rock.
    const cap=remote?7:5
    for(let i=0;i<cap;i++){
      const along=[0,-.967,.891,1.587,-1.64,.251,-.827][i]+(rng()-.5)*.24
      const drop=i<3?(rng()-.5)*.5:i<5?.397:1.04+rng()*.52
      const distance=d+w*(along*cos(trend)-drop*sin(trend))
      const across=a+w*(along*sin(trend)+drop*cos(trend))
      const factor=[1,.786,.648,.324,.251,.491,.322][i]
      const r=w*factor*(.707+.379*rng())
      const y=h*factor*(.637+.646*rng())
      const b=w*factor*(.719+.623*rng())
      const radius=sqrt(r*r+y*y+b*b)
      if(!free(distance,radius)||across<6.16+radius||signPocket(distance,-across,radius*1.6,radius))continue
      sample(distance,across,p,n)
      if(p.y<.34||n.y<.19)continue
      const cut=remote?.403:.37
      p.y-=y*(cut+rng()*.131)
      const angle=-heading(distance)-trend*.731+(rng()-.5)*.53
      const pitch=(rng()-.5)*.389
      const roll=min(.731,max(-.087,-n.x*.634))+.276*(rng()-.5)
      const range=remote?(i<3?728:477)+48*rng():72+32*r+18*rng()
      put(rock,distance,r,y,b,angle,pitch,roll,range,floor(32*rng()),.827+.292*rng(),.867+.277*rng(),radius)
    }
  }
  function brush(d,a,w,h,cell,rng,upland=false,reach=0){
    const radius=.68*w+.167*h+.051
    if(!free(d,radius)||a<5.951+radius||signPocket(d,-a,1.34*radius,radius))return
    sample(d,a,p,n)
    if(p.y<.64||n.y<.24)return
    if(upland){
      if(!reach&&p.y<altitude(d)-.22)return
    }else h=min(h,altitude(d)+.44-p.y)
    if(h<.27)return
    p.y-=h*.158
    const turn=rng()*TAU
    const lean=-.26*n.x
    const yaw=turn+heading(d)
    const span=reach||42+h*24+rng()*24
    put(spray,d,w,h,w*(.714+.28*rng()),turn,-lean*sin(yaw),lean*cos(yaw),span,cell,
      .864+.399*rng(),.89+.312*rng(),radius+h)
  }
  function fan(d,a,size,seed){
    const rng=random(seed)
    const species=rng()>.268?9:10
    const count=floor(4.5+3.1*size)
    for(let i=0;i<count;i++){
      const main=i<3
      const along=i?(rng()-.5)*size*(main?1.31:3.37):0
      const across=a+(rng()-.5)*size*(main?.87:1.52)
      const h=size*(main?.985+.951*rng():.487+.643*rng())
      const cell=main?species:rng()>.26?7:8
      brush(d+along,across,h*(.89+.528*rng()),h,cell,rng)
    }
  }

  // Anchor the outside joints to the sloping lake bed, following the
  // actual triangulated contour. The longer ribs reach just into the
  // water while the shorter ones step back onto the terraced slope.
  for(const [d,a,w,h,r] of escarpment){
    let dry=32,wet=202
    for(let i=0;i<10;i++){
      const cut=(dry+wet)*.5
      if(sample(d,cut,p).y>.36)dry=cut
      else wet=cut
    }
    const ledge=min(a,dry-w*(.89+.524*sin(d*.071)))
    if(ledge>31)bed(d,ledge,w,h,r,floor(d*28747),true)
  }
  for(const [d,a,size] of islands){
    fan(d,a,size,floor(d*51709))
    bed(d+.63,a+1.53,size,.964*size,.397*sin(d),floor(d*57117),false)
  }
  // The left bank has frequent outcrops below the wooded terraces.
  // A second pass on an independent seed keeps the openings between
  // the close trees even when the headland plantings are changed.
  const seam=random(17643)
  for(let d=-52;d<shoreEnd;d+=6.4+seam()*13.7){
    if(!free(d,10))continue
    const t=seam(),a=13+t*19.7
    const w=1.433+seam()*2.38
    bed(d,a,w,w*(.741+seam()*.61),.921*(seam()-.5),floor(d*31429),false)
    if(d>113||d<0)fan(d+1.72,7.8+seam()*5.24,.971+seam()*.997,floor(d*3587))
  }
  const tufts=random(618291)
  for(let i=0;i<1442;i++){
    const d=start+(i+tufts())*(shoreEnd-start)/1442
    if(!free(d))continue
    const a=6.56+tufts()*4.87
    const h=.418+.879*tufts()
    brush(d,a,h*1.22,h,tufts()>.788?10:7,tufts)
  }

  // Crown density follows groups of sheltered terraces. The steepest
  // ledges carry juniper and small pines, with warmer deciduous trees
  // grouped along gullies in the lee of each outcrop.
  function tree(d,a,rng,light,short){
    sample(d,a,p,n)
    if(p.y<1.17||n.y<.283)return
    const pine=n.y<.73||noise(p.x*.054,p.z*.036)+rng()*.74<.373
    const species=pine?(rng()>.13?3:4):rng()<.49?0:rng()<.61?1:2
    const raw=(short?3.628+4.614*rng():5.262+8.611*rng())*(.734+n.y*.392)
    const cap=altitude(d)+(a<32?.348:2.34)-p.y
    const h=min(cap,raw)
    if(h<2.8)return
    const width=h*[.952,.934,.751,.505,.285][species]*(.889+.369*rng())
    if(a<6.254+width*.561)return
    p.y-=h*.071+.131
    const warmth=pine?.921+.208*rng():.946+.464*rng()
    const span=short?174+92*rng():708+38*rng()
    const cell=species*4+floor(4*rng())
    put(grove,d,width,h,width,0,0,0,span,cell,warmth,light,h+width*.5)
  }
  const stand=random(88157)
  for(let d=start;d<shoreEnd;d+=4.71){
    if(!free(d,10))continue
    for(let a=29;a<169;a+=5.82){
      const t=d+stand()*4.11,b=a+stand()*5.47
      const patch=noise(t*.028,b*.039)+.38*noise(t*.088,b*.074)
      const probability=.447+.218*blend(t,forests,63)+patch*.732
      if(stand()>probability)continue
      tree(t,b,stand,.768+.38*stand(),false)
      if(patch>.281&&stand()<.473)tree(t+1.87,b-2.84,stand,.64+.271*stand(),false)
    }
  }
  const juniper=random(4231771)
  for(let d=start;d<shoreEnd;d+=2.97){
    if(!free(d,8))continue
    const t=d+juniper()*2.7
    const patch=noise(t*.039,86.719)
    if(juniper()>.753+patch*.446)continue
    const a=10.72+juniper()*16.648
    tree(t,a,juniper,.861+.348*juniper(),true)
    if(patch>.021)tree(t-1.42,a-1.83,juniper,.826+.291*juniper(),true)
  }
  // The exposed fold below the first left turn is visible in profile
  // from the second birch. Keep the two channels down its face open.
  // Project each member back onto the cut, including the seam at 32 m.
  // A separate stream keeps the silhouettes across the bay unchanged.
  const fold=random(290513)
  for(const [d,a,w,dir] of [
    [148.5,35.6,2.4,-.78],[155.4,39.4,3.8,.29],[164.6,37.7,3.4,-.46],
    [169.3,36.3,2.7,.64],[174.1,43.2,4.7,.33],[178.5,46.6,3.7,.62],
    [184.7,49.2,3.1,-.38],[186.4,41.2,3.6,.57],[194.5,38.2,3.8,-.4],
    [198.3,42.4,2.5,-.47],[207.9,37.4,4.3,.68],[217.3,42.1,3.8,-.52],
    [223.8,45.6,2.6,.48]
  ]){
    const seed=floor(d*15307)
    bed(d,a,w,w*(.952+.485*fold()),dir,seed,true)
    const light=.739+fold()*.261
    // Chipped stone along the upper edge, sprays and new growth in
    // crevices, taller canopies on the deeper soil below the scar.
    for(let i=0;i<16;i++){
      const t=(fold()-.5)*w*3.76
      const below=i>10
      const b=below?w*(1.34+.774*fold()):w*(fold()-.473)*2.1
      const at=d+cos(dir)*t-sin(dir)*b,off=a+sin(dir)*t+cos(dir)*b
      if(below){
        tree(at,off,fold,light+.177*fold(),false)
      }else{
        const h=.812+fold()*1.962
        brush(at,off,h*(1.058+.363*fold()),h,fold()<.41?10:9,fold,true,276+fold()*48)
      }
    }
  }
  // Above the lake the lip of the wooded terrace curls back toward the
  // road. Its walks of exposed stone, moss and bilberry are independent
  // of the close gravel bed. Placing the clumps along the fall line
  // leaves open channels between them, including the view down the bay.
  function shoulder(d,a,size,trend,young){
    if(!free(d,6))return
    sample(d,a,p,n)
    if(p.y<altitude(d)+.21||n.y<.344)return
    const rng=random(floor(d*26153)+573917)
    const damp=.48+noise(d*.082,a*.099)*.435
    const cleft=sin(trend),along=cos(trend)
    const c=2+floor(1.71*rng()),count=c+4+floor(4.05*rng())
    for(let i=0;i<count;i++){
      const stone=i<c
      const u=i===0?0:stone?(i===1?-1:1)*(.822+.336*rng()):3.61*(rng()-.5)
      const v=i===0?0:stone?(rng()-.56)*.891:((i%2)?.73:-.66)*(.747+rng())
      const at=d+size*(u*along-v*cleft),off=a+size*(u*cleft+v*along)
      if(off<8.85||off>31.28||!free(at,3))continue
      if(stone){
        sample(at,off,p,n)
        if(n.y<.289||p.y<altitude(at)-.08)continue
        const reach=size*(i===0?1.:.387+.243*rng())
        const w=reach*(.721+.251*rng()),b=reach*(1.042+.362*rng())
        const h=reach*(.583+.43*rng())
        const radius=sqrt(w*w+b*b+h*h)
        if(signPocket(at,-off,radius*1.6,radius))continue
        const yaw=-heading(at)-trend+.281*(rng()-.5)
        const tilt=Math.atan2(.863*(n.z*cos(yaw)+n.x*sin(yaw)),n.y)
        const bank=Math.asin(.836*(n.z*sin(yaw)-n.x*cos(yaw)))
        p.y-=h*(.184+.258*rng())
        // Negative swatches carry a skin of moss on the upper surface.
        const cell=(i===0||rng()<damp)?-1-floor(31*rng()):floor(32*rng())
        put(rock,at,w,h,b,yaw,tilt,bank,67+22*size+23*rng(),cell,
          .951+.139*rng(),.772+.266*rng(),radius)
      }else{
        const cluster=i===c
        const pine=cluster&&young
        const cell=pine?(rng()>.63?4:5):cluster?9:rng()<damp*.716?6:rng()<.47?8:7
        const h=pine?1.38+1.47*rng():cluster?.83+.793*rng():.514+.628*rng()
        const w=h*(pine?.688:cell===6?1.213:.812+.368*rng())
        brush(at,off,w,h,cell,rng,true)
      }
    }
  }
  // The head of the final inlet before the bridge. Low slabs at the
  // root line give way to taller ledges near the top of the escarpment.
  for(const [d,a,r,t,pine] of [
    [585.43,11.44,.58,.21,0],[587.83,13.07,.857,.39,0],[588.65,18.42,1.17,.73,1],
    [589.91,22.26,1.263,-.47,1],[591.11,15.21,.793,.35,0],[592.23,11.84,.662,.18,0],
    [593.97,19.86,1.06,-.674,1],[594.69,24.09,1.41,-.365,1],[595.82,13.57,.711,.55,0],
    [597.16,17.42,.952,.38,0],[598.49,22.14,.91,.165,1],[600.82,14.4,.74,-.76,0],
    [603.52,17.17,.825,.228,1],[605.76,20.23,.777,-.46,0]
  ])shoulder(d,a,r,t,pine)
  const ledges=random(137432)
  for(const [start,end] of [[169,577],[1086,1422]]){
    for(let d=start;d<end;d+=8.7+14.73*ledges()){
      const a=10.63+13.81*ledges()
      shoulder(d,a,.67+.956*ledges(),(ledges()-.5)*1.853,ledges()<.447)
      if(ledges()<.48)shoulder(d+3.09,a+1.779,.562+.54*ledges(),.71*ledges(),false)
    }
  }

  const uphill=shoreline(1)
  for(const [d,l,size,angle] of ribs){
    const rng=random(floor(d*26179)),s=l<0?-1:1
    const at=s<0?sample:uphill
    const season=rng(),sunny=d<19
    const count=floor(7+4*rng())
    for(let i=0;i<count;i++){
      const stone=i<3,root=i===0
      const step=root?0:stone?(i===1?-1:1)*(.715+.331*rng()):3.3*(rng()-.5)
      const lip=root?0:stone?.464*(rng()-.37):1.24*(rng()-.413)
      const t=d+size*(step*cos(angle)-lip*sin(angle))
      const a=s*l+size*(step*sin(angle)+lip*cos(angle))
      const f=size*(root?1:stone?.36+.373*rng():.514+.716*rng())
      const w=f*(stone?.467+.165*rng():.695+.623*rng())
      const b=f*(stone?.671+.211*rng():.557+.419*rng())
      const h=f*(stone?.385+.224*rng():.77+.653*rng())
      const radius=sqrt(w*w+h*h+b*b)+.049
      // Only a fraction of a blade's upright height projects across
      // the sign corridor. Include the maximum lean and the wind sway.
      const across=stone?radius:.573*max(w,b)+.34*h+.054
      if(a<5.14+across||signPocket(t,s*a,radius+.18,across))continue
      at(t,a,p,n)
      if(n.y<.183||p.y<1)continue
      const yaw=-heading(t)
      const pitch=max(-.55,min(.55,n.z*cos(yaw)+n.x*sin(yaw)))
      const roll=max(-.767,min(.767,n.z*sin(yaw)-n.x*cos(yaw)))
      if(stone){
        p.y-=h*(.143+.347*rng())
        put(rock,t,w,h,b,yaw-.7*angle+.38*(rng()-.5),pitch,.83*roll,
          48+46*size+25*rng(),floor(32*rng()),.941+season*.225,.831+.26*rng(),radius)
      }else{
        const cell=sunny?(rng()<.68?7:10):(rng()<.39?8:rng()<.574?9:6)
        const turn=.96*(rng()-.5)
        p.y-=h*.166
        put(spray,t,w,h,b,yaw+turn,.36*pitch+.11*turn,.31*roll,
          39+28*size+12*rng(),cell,(sunny?1.13:.897)+season*.185,.874+.245*rng(),radius)
      }
    }
  }
  if(whole)bluffs(sample,put,p,n,rock,spray,grove)
  return [rock,spray,grove].map(rows=>new Float32Array(rows))
}

// Sea stacks and wind-bent pines. This is run once by the survey tool,
// independently from the first headland. A shared station seed prevents
// an extra sapling on one cliff from changing the rest of the coast.
function bluffs(sample,put,p,n,rock,spray,grove){
  const special=(d,a)=>d>=23808||d>=8570&&d<=9041||d>=18058&&d<=18398||
    d>=16994&&d<=17526||a<52&&(ranges(d,towns,18)||ranges(d,bridges,14))
  const valid=(d,a)=>d>shoreEnd&&a>26&&a<=157&&!special(d,a)
  for(let base=shoreEnd;base<LENGTH-142;base+=8){
    const r=random(31981+base*167)
    const head=blend(base,tunnels,91)
    const wood=blend(base,forests,70)
    const high=smooth(485,620,altitude(base))
    const warm=smooth(19203,20712,base)
    if(ranges(base,bridges,5))continue
    for(let i=0;i<13;i++){
      const d=base+8*r(),a=28.74+(i+r())*9.38
      if(!valid(d,a))continue
      sample(d,a,p,n)
      if(p.y<1.53||n.y<.217)continue
      const patch=noise(.031*d,.034*a+16.923)+.29*noise(.089*d,.1*a)
      const sapling=n.y>.325&&r()<(.573+wood*.242+head*.175+patch*.636)*(1-.902*high)
      if(sapling){
        const conifer=head>.57||n.y<.658||high>.066||r()<.446
        const species=conifer?(r()<.261*warm+.043?4:3):r()<.347?1:r()<.615?2:0
        const h=(6.1+9.47*r())*(.57+n.y*.621)*(1.-.39*high)
        const w=h*[.939,.893,.748,.546,.292][species]*(.94+r()*.292)
        const tint=(species===1?.982+.428*r():.898+.193*r())
        const light=.697+.227*r()+.148*n.y
        p.y-=h*.069+.137
        put(grove,d,w,h,w,0,0,0,687+54*r(),species*4+floor(4*r()),tint,light,h+w*.51)
      }else if(n.y>.378&&r()<.264+.252*patch){
        const h=(1.03+2.25*r())*(1.-.543*high)
        const w=h*(.899+r()*.64)
        p.y-=h*.171
        const angle=TAU*r()
        put(spray,d,w,h,w*.861,angle,.115*(r()-.5),-.14*n.x,
          351+173*r(),r()<.561?9:10,.862+.327*r(),.771+.311*r(),h+w)
      }
    }
    const change=blend(base,bridges,108)
    const threshold=.236+.517*head+.376*change+.158*warm
    if(r()>threshold)continue
    // Long fractures break out as large overhanging slabs, then as small
    // tilted wedges along the toe. Bodies share orientation, never scale.
    const anchor=base+r()*8
    const lip=32+r()*(head?66:34)
    const azimuth=(r()-.5)*1.712
    const large=1.96+r()*2.134+head*3.411
    const tint=.826+.261*r()
    const layers=head>.12?5:3
    for(let j=0;j<layers;j++){
      const root=large*[1,.761,.483,.279,.255][j]
      const pos=large*[0,.961,-.662,1.247,-.511][j]
      const u=anchor+pos*cos(azimuth)+r()*.772
      const a=lip+pos*sin(azimuth)+r()*.344+(j>1?large*.61:0)
      if(!valid(u,a))continue
      sample(u,a,p,n)
      if(p.y<.278||n.y<.139)continue
      const w=root*(.604+.431*r())
      const h=root*(.839+.885*r())
      const b=root*(.659+.469*r())
      const radius=sqrt(w*w+h*h+b*b)
      const yaw=-heading(u)+azimuth*.579+.31*(r()-.5)
      const roll=min(.793,max(-.69,-n.x*.813))+.238*(r()-.5)
      p.y-=h*(.27+.151*r())
      const reach=j<2&&head>.069?672+92*r():299+146*r()
      put(rock,u,w,h,b,yaw,.434*(r()-.5),roll,reach,floor(r()*32),tint,.776+.232*r(),radius)
    }
  }
}
