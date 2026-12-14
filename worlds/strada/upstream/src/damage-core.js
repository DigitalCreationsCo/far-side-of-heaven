// Pure typed-array math shared by the module worker and the synchronous
// fallback. Keep this isolated from the renderer, DOM and route cache.
const {abs,min,max,sqrt,sin,cos,hypot,floor,ceil,round,sign}=Math
const TAU=Math.PI*2
const PAGE_BITS=10
const PAGE_SIZE=1<<PAGE_BITS
export const MASK_SIZE=512
function clamp(x,a,b){return min(b,max(a,x))}
function smooth(a,b,x){
  const u=clamp((x-a)/(b-a),0,1)
  return u*u*(3-2*u)
}
// Ease into the stop behind a rail or scuttle. A hard clamp flattens
// precisely the folds that should still be legible on a crushed corner.
// Evaluate the last fraction of remaining room on every strike so a
// lighter, later impact cannot relax a previously yielded panel.
function yieldToStop(offset,delta,limit){
  const direction=sign(delta),room=max(0,limit-offset*direction)
  const excess=abs(delta)-.826*room
  if(excess<=0)return offset+delta
  const margin=.174*room
  return offset+direction*(room-margin*margin/(margin+excess))
}
function random(seed){
  let x=seed|0
  return ()=>{
    x=x+0x6d2b79f5|0
    let t=Math.imul(x^x>>>15,1|x)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}

// One shared mask. R carries dark scored paint, G carries exposed metal,
// B is the fracture network in glass and lenses, A is the irregular wear edge.
// The texture is built without a canvas so it also works in CPU-only tests.
export function wearPixels(){
  const n=MASK_SIZE, texels=new Uint8Array(n*n*4), rand=random(0xe71d110)
  function plot(x,y,c,v){
    if(x<0||x>=n||y<0||y>=n)return
    const off=(y*n+x)*4+c
    texels[off]=max(texels[off],min(255,round(v*255)))
  }
  function streak(x,y,u,v,c,r,weight=1){
    const steps=max(1,ceil(max(abs(u-x),abs(v-y))))
    const reach=ceil(r)
    for(let i=0;i<=steps;i++){
      const a=i/steps,xp=x+(u-x)*a,yp=y+(v-y)*a
      const xx=round(xp),yy=round(yp)
      for(let j=yy-reach;j<=yy+reach;j++)for(let k=xx-reach;k<=xx+reach;k++){
        const d=(j-yp)**2+(k-xp)**2
        if(d>=(r+.46)**2)continue
        plot(k,j,c,weight*min(1,r+.46-sqrt(d)))
      }
    }
  }
  for(let j=0;j<n;j++){
    const warp=2*sin(j*.091)+4*cos(j*.043+1)
    for(let i=0;i<n;i++){
      const b=j+warp+3*sin(.033*i)+cos(i*.105+j*.07)
      const brush=.45+.21*cos(b*.21)+.083*sin(.105*i-.11*b)
         +.046*sin(.35*b+.31*i)+.092*cos(.72*b)+.285*(rand()-.5)
      plot(i,j,3,brush)
    }
  }
  for(let j=0;j<26;j++){
    const y0=(.12+rand()*.76)*n
    const x0=rand()*.48*n,span=(.28+rand()*.51)*n
    const tilt=(rand()-.5)*.092
    const width=j<9?4+rand()*12:1+rand()*2.9
    for(let i=0,k=8+floor(rand()*29);i<k;i++){
      const begin=rand()*span*.48,dy=(rand()-.5)*width*2.35
      const end=begin+rand()*(span-begin)
      const thick=rand()**3*min(3,width)+.39
      const shift=(rand()-.5)*3
      for(let x=begin;x<end;x+=12){
        const y=y0+tilt*x+dy+shift*sin(x*.016)+rand()*.42
        const fade=sin(Math.PI*(x-begin)/(end-begin))
        streak(x0+x,y,x0+x+12,y+tilt*12,0,thick+.85,.44+fade*.52)
        if(rand()<.856)streak(x0+x,y-.57,x0+x+12,y-.57+tilt*12,1,thick,.24+rand()*.91*fade)
      }
    }
  }
  // Radial primary cracks with intermittent bifurcations and concentric
  // ligaments. The hit point, not the car's UV seams, anchors this network.
  function crack(x,y,a,d,w,branch=true){
    const heading=a
    for(let k=0;k<d;){
      const step=min(d-k,4.7+rand()*11)
      a+=(heading-a)*.31+(rand()-.5)*.483
      const xx=x+cos(a)*step,yy=y+sin(a)*step
      streak(x,y,xx,yy,2,w*(1-.48*k/d),.73+rand()*.29)
      if(branch&&k>16&&rand()<.231)crack(x,y,a+(rand()<.5?-1:1)*(.452+.85*rand()),24+93*rand(),.69*w,false)
      x=xx;y=yy;k+=step
    }
  }
  for(let k=0;k<28;k++)crack(n/2,n/2,k*TAU/28+rand()*.151,n*(.15+rand()*.49),.69+rand()*.72)
  for(let j=0;j<18;j++){
    let t=rand()*TAU,r=5+rand()**2*125
    for(let k=0,steps=6+rand()*24;k<steps;k++){
      const t2=t+.11+rand()*.08,r2=r+(rand()-.5)*.18*r
      streak(n/2+r*cos(t),n/2+r*sin(t),n/2+r2*cos(t2),n/2+r2*sin(t2),2,.61,.41+rand()*.54)
      r=r2;t=t2
    }
  }
  return texels
}

// Work in the body frame for stability near the far end of the course.
// The same mapping moves adjacent panels, inset lights, aero and badges.
export function contactFrame(hit){
  const side=Math.sign(hit.side||1)
  let nx=hit.normal?.[0]??side,nz=hit.normal?.[2]??0
  const norm=hypot(nx,nz)
  if(norm<1e-5){nx=side;nz=0}
  else {nx/=norm;nz/=norm}
  const px=clamp(hit.point?.[0]??.945*nx,-1.06,1.06)
  const py=clamp(hit.point?.[1]??.566,.268,.917)
  const pz=clamp(hit.point?.[2]??2.19*nz,-2.36,2.4)
  const dv=clamp(hit.deltaV??((hit.force||0)*13.41),0,58)
  const scrape=Number(Boolean(hit.scrape))
  // Split sliding work from the energy which can actually fold a panel.
  // A fast brush against steel is an abrasive contact even if its total
  // dissipated energy is high. A slow, central shove loads both crash rails.
  const normal=max(0,hit.normalImpulse||0)
  const slip=clamp(hit.slipSpeed??(-(hit.speed||0)*nx),-190,190)
  const slide=abs(slip),closing=max(0,hit.closing??dv)
  const grip=normal?clamp(abs(hit.tangentImpulse||0)/normal/.32,0,1):1
  const grindJ=abs((hit.tangentImpulse||0)*slip)
  const energy=clamp(hit.energyJ??(.5*1450*dv*dv),0,1.5e7)
  const plastic=normal&&energy?min(energy,.5*normal*closing):energy
  const work=normal?clamp(sqrt(plastic/max(1,.5*dv*normal)),.77,1.41):1
  const load=dv*(.69+.31*work)
  const severity=smooth(.08,19.5,load)
  const graze=smooth(1,23,slide)*clamp(1.18-closing/max(2,slide)*1.57,0,1)
  const shear=max(graze*(.6+.4*grip),scrape*.83)
  const drag=shear*Math.sign(slip)
  const crush=clamp((load-.16)*.0212+severity*.093,.002,.558)*(.58+.42*abs(nz))*(1-scrape*.4)
  const grinding=clamp(shear*.49+dv*.074+.13*smooth(2900,39000,grindJ),.124,1)
  // Half-widths of the deformation field in surface tangent, vertical, and
  // contact-normal directions. A sliding guardrail reaches farther along Z.
  const w=.429+.67*severity+.43*shear+(hit.traffic?.151:.056)
  const h=.338+.381*severity+.094*grinding
  const length=.39+1.016*severity+.181*abs(nz)
  return {nx,nz,px,py,pz,dv,severity,crush,grinding,shear,w,h,length,
    load,energy,slip,drag,closing,plastic}
}

// The registration sits on two rigid supports. Its embossed characters are
// much more finely tessellated than the enamel that carries them. Fit a
// plane to the displaced country bands so the lettering stays on the plate.
function plateFit({rest,ids}){
  const support=[],parts=[]
  let x=0,y=0,z=0
  for(let i=0,j=0;i<ids.length;i+=2,j+=3){
    if(ids[i]!==12||rest[j+2]<1.8||abs(rest[j])>.31||rest[j+1]>.58)continue
    support.push(j)
    x+=rest[j];y+=rest[j+1];z+=rest[j+2]
  }
  const count=support.length
  if(count<4)return null
  x/=count;y/=count;z/=count
  let xx=0,yy=0,xy=0
  for(const j of support){
    const dx=rest[j]-x,dy=rest[j+1]-y
    xx+=dx*dx;yy+=dy*dy;xy+=dx*dy
  }
  const det=xx*yy-xy*xy
  if(det<1e-8)return null
  for(let i=0;i<rest.length;i+=3){
    const dx=abs(rest[i]-x),dy=abs(rest[i+1]-y),dz=rest[i+2]-z
    if(dx>.402||dy>.138||dz<-.141||dz>.065)continue
    const blend=(1-smooth(.282,.402,dx))*(1-smooth(.077,.138,dy))*
      smooth(-.141,-.052,dz)*(1-smooth(.019,.065,dz))
    parts.push({i,blend})
  }
  return (a,touched,indices,changed)=>{
    if(!support.some(j=>touched[j/3]))return changed
    for(let k=0;k<3;k++){
      let sum=0,sx=0,sy=0
      for(const j of support){
        const v=a[j+k]-rest[j+k]
        sum+=v;sx+=v*(rest[j]-x);sy+=v*(rest[j+1]-y)
      }
      const base=sum/count,roll=(sx*yy-sy*xy)/det,pitch=(sy*xx-sx*xy)/det
      for(const {i,blend} of parts){
        const f=base+(rest[i]-x)*roll+(rest[i+1]-y)*pitch
        a[i+k]+=blend*(rest[i+k]+f-a[i+k])
        if(!touched[i/3])indices[changed++]=i/3
        touched[i/3]=1
      }
    }
    return changed
  }
}

// The plate supports and original area normals are immutable for a given
// STR1 shell. Repairs and traffic instances reuse them, never mutable strain.
const referenceData=new WeakMap()
export function prepareDentSource(source){
  const {rest,ids,idx}=source
  const data=referenceData.get(rest)
  if(data&&data.idx===idx&&data.ids===ids)return data
  const reference=new Float32Array(rest.length)
  // Use the same typed mask when computing all facets and a local dent.
  // This keeps the first strike on the same numeric code path as loading.
  faceAreas(idx,rest,reference,new Uint8Array(rest.length/3).fill(1))
  const prepared={idx,ids,reference,fit:plateFit(source)}
  referenceData.set(rest,prepared)
  return prepared
}

// Deformation is always anchored to the original surface. Repeated contacts
// accumulate displacement, but the pressure footprint cannot crawl away from
// the panel or exceed its collapse envelope.
export class DentSolver {
  constructor(source,target,events=0){
    this.source=source
    const prepared=prepareDentSource(source)
    this.fit=prepared.fit
    const count=source.rest.length/3
    this.normals=new Float32Array(count*3)
    this.reference=prepared.reference
    this.changed=new Uint8Array(count)
    this.changedIndices=new Uint32Array(count)
    this.dirtyPages=new Uint8Array(ceil(count/PAGE_SIZE))
    this.events=events
    this.position=target?.position??source.rest.slice()
    this.normal=target?.normal??source.normal.slice()
    this.crease=target?.crease??new Float32Array(count*4)
  }
  strike(f){
    const {nx,nz,px,py,pz,severity,crush,grinding,shear,drag=0,w,h,length}=f
    const a=this.position,b=this.crease
    const {rest,ids}=this.source
    const side=abs(nx),end=abs(nz)
    const sw=1/w,sh=1/h,sl=1/length
    const phase=2.756*px+6.948*pz+3.46*this.events
    const tilt=.17*sin(phase)
    const maxX=w*abs(nz)+length*abs(nx)+.41
    const maxZ=w*abs(nx)+length*abs(nz)+.41
    const crushStrength=clamp((f.load??f.dv)*.0614,0,1)
    const collapsed=smooth(.068,.388,crush)
    const upright=(.052+.428*severity)*end
    const carCenter=this.source
    const touched=this.changed,indices=this.changedIndices,pages=this.dirtyPages
    touched.fill(0)
    let affected=0
    for(let i=0,j=0,k=0;i<this.changed.length;i++,j+=3,k+=4){
      const ox=rest[j],oy=rest[j+1],oz=rest[j+2]
      const dx=ox-px,dz=oz-pz,dy=oy-py
      if(abs(dx)>maxX||abs(dz)>maxZ||abs(dy)>h*1.64)continue
      const along=(nz*dx-nx*dz)
      const depth=nx*dx+nz*dz
      const u=(along-.29*drag*w)*sw,v=dy*sh,q=depth*sl
      const pane=ids[i*2]===1
      const d=u*u+v*v+q*q
      if(d>2.65)continue
      const travel=max(0,-q)
      const outer=1-smooth(.039,1.44,d)
      const interior=1-smooth(.04,1.86,d)
      if(outer>0){
        // A shallow rub bows the skin. Further intrusion progressively
        // kinks two opposing folds at the rail and its return flange.
        const belt=1-smooth(.005,.129,abs(dy+(.122+tilt)*along+.054*depth-.054))
        const fold=1-smooth(.012,.178,abs(along-(.52+tilt)*dy+.33*depth-.11))
        const lip=1-smooth(.004,.124,abs(depth+.39+.27*along-.18*dy))
        const flange=abs(dy-.147+.072*depth-.166*along-.051*abs(along-.08))
        const pleat=1-smooth(.003,.084,flange)
        const ribLine=depth+.699+.203*abs(along-.185)+tilt*along+.064*dy
        const rib=abs(ribLine)
        const hinge=1-smooth(.008,.231,rib)
        const trough=1-smooth(.003,.156,abs(rib-.221))
        const brace=smooth(.012,.245,abs(along))*(1-smooth(.31,1.07,abs(along)))
        // A diagonal compression web spreads out of the first rail.
        // Its contact-side flange inverts while the adjacent return lifts.
        // Keep the displacement field continuous across paint, lights and
        // brightwork, including independently tessellated trim pieces.
        const webLine=along+.521*dy+.347*depth-.121-.291*abs(dy+.593*depth+.281)
        const web=1-smooth(.003,.129,abs(webLine))
        const returnLip=1-smooth(.006,.128,abs(webLine+.168))
        const dogLeg=collapsed*(web-.627*returnLip)
        const bite=.967-.296*travel-.046*belt+collapsed*(.064*fold+.037*lip-.114*pleat+.038*brace)+.066*dogLeg
        const arch=min(abs(oz-carCenter.front),abs(oz-carCenter.rear))
        const hardPoint=(1-smooth(.24,.54,arch))*(1-smooth(.58,.942,oy))*smooth(.55,.944,abs(ox))
        const push=crush*outer*(.936+.13*outer)*bite*(1-.823*hardPoint)
        // The upward fold hinges sharply where the bonnet's inner frame
        // stops, with a shallower opposite fold on its leading edge.
        // Short-wavelength kinks come in only after the rails collapse.
        const deck=smooth(.386,.694,oy)*upright
        const apex=max(0,1-abs(ribLine+.034*dogLeg)*7.246)
        const second=1-smooth(.003,.146,abs(ribLine-.358+.166*abs(along)))
        // Below yield the sheet bows smoothly. After collapse the inner
        // frame localises the buckle to a pair of angular ridges. Keep the
        // intervening metal as almost straight facets instead of a round bulge.
        const crown=max(0,1-abs(ribLine+.026*dogLeg)*3.837)
        const valley=max(0,1-abs(ribLine-.223-.058*abs(along))*7.353)
        const cross=max(0,1-abs(depth+.497-.583*along+.07*tilt)*9.11)
        const ridge=deck*((1-collapsed)*(.368*(1-smooth(.06,.64,rib))+.682*hinge-.386*trough)+
          collapsed*(.746*crown+.859*apex-.495*valley-.165*trough+.291*second-.278*cross-.105*web))
        const lateral=(.072*u+.041*fold-.027*lip+.264*drag+.043*brace*sign(u)-.017*dogLeg)*push
        const buckle=push*(.079*lip+.073*v+ridge-.041*side-.053*belt+.077*pleat+.032*dogLeg)
        a[j]=ox+yieldToStop(a[j]-ox,nz*lateral-push*nx,.337)
        a[j+1]=oy+max(.079-oy,yieldToStop(a[j+1]-oy,buckle,buckle>0?.202:.19))
        a[j+2]=oz+yieldToStop(a[j+2]-oz,-push*nz-nx*lateral,.579)
        touched[i]=1;indices[affected++]=i
      }
      const lineV=dy/(.134+.284*severity+.047*grinding)
      const lineU=(along-.26*w*drag)/(w*(.744+.311*shear))
      const brush=1-smooth(.04,1.22,lineU*lineU+lineV*lineV+q*q*1.48)
      const strain=interior*crushStrength
      const wear=max(brush*grinding,(.289+.35*severity)*strain)
      if(wear>.002){
        pages[i>>PAGE_BITS]=1
        if(wear>b[k]||b[k]<.024){
          const su=pane?.5+along*.51:.43+phase*.263+along*(.892-.47*shear)
          const sv=pane?.5+(oy-.994)*1.072-.154*depth:.51+dy*(1.42+.47*shear)+.044*along+phase*.218-.943*depth
          b[k]=wear
          b[k+2]=su*wear;b[k+3]=sv*wear
        }
        // Reserve the upper band for measured strain. Pressure alone
        // dulls paint but should not strip every surface in the footprint.
        b[k+1]=max(b[k+1],.708*strain)
      }
    }
    if(!affected)return false
    this.affected=this.fit?this.fit(a,touched,indices,affected):affected
    this.events++
    this.updateNormals(crushStrength)
    return true
  }
  updateNormals(strength){
    // Rotate the authored normals by the change in each vertex's area normal.
    // Replacing them with face averages would erase Blender bevel weighting
    // and add a visible seam where virtually undamaged panels join the fold.
    const {idx,normal,scale}=this.source
    const a=this.reference,b=this.normals,touch=this.changed
    const out=this.normal,crease=this.crease
    const plastic=smooth(.204,.726,strength)
    faceAreas(idx,this.position,b,touch)
    // On a bumper strike the vast majority of vertices stay still.
    // Include any plate vertices pulled along by a damaged mounting.
    for(let at=0;at<this.affected;at++){
      const i=this.changedIndices[at],j=3*i
      this.dirtyPages[i>>PAGE_BITS]=1
      const lengthA=sqrt(a[j]*a[j]+a[j+1]*a[j+1]+a[j+2]*a[j+2])
      const lengthB=sqrt(b[j]*b[j]+b[j+1]*b[j+1]+b[j+2]*b[j+2])
      if(lengthA<1e-10||lengthB<1e-10)continue
      const x=a[j]/lengthA,y=a[j+1]/lengthA,z=a[j+2]/lengthA
      const u=b[j]/lengthB,v=b[j+1]/lengthB,w=b[j+2]/lengthB
      const nx=normal[j],ny=normal[j+1],nz=normal[j+2]
      const cot=1+x*u+y*v+z*w
      // Reuse the two area normals already needed for lighting. Their
      // ratio measures local stretching or concertina compression, and
      // their dot measures the bend. Retain the hardest crease reached,
      // even if a second blow pushes the skin back the opposite way.
      const strain=4*i+1
      if(plastic>0&&crease[strain]>.046){
        const area=min(lengthA,lengthB)/max(lengthA,lengthB)
        const flex=2-cot+.812*(1-area)
        const split=smooth(.103,.451,flex)*smooth(.046,.27,crease[strain])*plastic
        crease[strain]=max(crease[strain],split)
      }
      if(cot<1e-5){
        const k=(nx*x+ny*y+nz*z<0?-1:1)*scale
        out[j]=u*k;out[j+1]=v*k;out[j+2]=w*k
        continue
      }
      // Rodrigues' shortest rotation, without acos or an axis allocation.
      const ax=y*w-z*v,ay=z*u-x*w,az=x*v-y*u
      const dx=ay*nz-az*ny,dy=az*nx-ax*nz,dz=ax*ny-ay*nx
      out[j]=clamp(nx+dx+(ay*dz-az*dy)/cot,-scale,scale)
      out[j+1]=clamp(ny+dy+(az*dx-ax*dz)/cot,-scale,scale)
      out[j+2]=clamp(nz+dz+(ax*dy-ay*dx)/cot,-scale,scale)
    }
  }
  // Keep the worker's snapshot complete for recovery. Only restrict the
  // attribute updates which reach the renderer. Merge single-page gaps,
  // then fall back to one full range for broad damage and small models.
  takeUploadRanges(){
    const pages=this.dirtyPages,count=this.changed.length
    let runs=null
    if(count>16384){
      runs=[]
      let total=0
      for(let i=0;i<pages.length;i++){
        if(!pages[i])continue
        const start=i*PAGE_SIZE
        while(pages[i+1]||pages[i+2])i+=pages[i+1]?1:2
        const size=min(count,(i+1)*PAGE_SIZE)-start
        total+=size
        if(runs.length>=8||total*2>count){runs=null;break}
        runs.push(start,size)
      }
    }
    pages.fill(0)
    return runs
  }
}

function faceAreas(idx,a,n,touch){
  n.fill(0)
  for(let i=0;i<idx.length;i+=3){
    const ii=idx[i],jj=idx[i+1],kk=idx[i+2]
    if(!(touch[ii]|touch[jj]|touch[kk]))continue
    const x=ii*3,y=jj*3,z=kk*3
    const ax=a[y]-a[x],ay=a[y+1]-a[x+1],az=a[y+2]-a[x+2]
    const bx=a[z]-a[x],by=a[z+1]-a[x+1],bz=a[z+2]-a[x+2]
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx
    n[x]+=nx;n[x+1]+=ny;n[x+2]+=nz
    n[y]+=nx;n[y+1]+=ny;n[y+2]+=nz
    n[z]+=nx;n[z+1]+=ny;n[z+2]+=nz
  }
}
