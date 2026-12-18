import {edgePoint,clamp} from './layout.js'
import {flare} from './streets.js'
const {abs,hypot,atan2,min,max}=Math
export function structures(game,city,add){
 const {edges}=city.roads
 // Sweep a closed box section between arbitrary bearings and deck elevations.
 function beam(a,b,w,h,k='pier'){
  const u=b[0]-a[0],v=b[2]-a[2],L=hypot(u,v)
  if(L<.001)return
  const dx=v*w*.5/L,dz=-u*w*.5/L
  const ends=(p,s)=>[[dx,dz,0],[-dx,-dz,0],[-dx,-dz,h],[dx,dz,h]].map(([x,z,y],j)=>[p[0]+x,p[1]+y,p[2]+z,s,j<2?0:h])
  const c=ends(a,0),d=ends(b,L)
  for(let j=0;j<4;j++){const i=(j+1)%4;add(k,c[j],d[j],d[i],c[i])}
  add(k,...c);add(k,...d)
 }
 const sample=(e,s,t,h)=>{const p=edgePoint(e,s,flare(e,s,t));return [p.x,p.y+h,p.z]}
 function barrier(e,lo,hi,t,rail){
  if(hi<=lo)return
  const marks=[lo,...e.lengths.filter(d=>d>lo&&d<hi),hi]
  for(let i=1;i<marks.length;i++){
   const a=marks[i-1],b=marks[i]
   const A=sample(e,a,t,0),B=sample(e,b,t,0)
   const L=hypot(A[0]-B[0],A[2]-B[2])
   const seg=(w,h,y,k)=>beam([A[0],A[1]+y,A[2]],[B[0],B[1]+y,B[2]],w,h,k)
   // The conductive balustrade cantilevers over the field bed.
   seg(.32,.21,.103,'shell')
   seg(.105,.095,1.151,'stator')
   seg(.066,.042,1.249,'flux')
   add('ribbon',sample(e,a,t,.31),sample(e,b,t,.31),sample(e,b,t,1.16),sample(e,a,t,1.16))
   for(let d=a;d<b;d+=5.3)beam(sample(e,d,t,.29),sample(e,d+.097,t,.29),.105,.9,'shell')
   game.physics.addBox({center:[(A[0]+B[0])*.5,(A[1]+B[1])*.5+.58,(A[2]+B[2])*.5],
    half:[rail?.16:.263,.57,L*.5],rotY:atan2(B[0]-A[0],B[2]-A[2]),tag:'barrier'})
  }
 }
 for(const e of edges){
  if(!e.elevated)continue
  const road=e.kind==='highway',ramp=e.kind==='ramp',cause=e.kind==='causeway'
  let lo=e.start,hi=e.length-e.end
  if(e.suburb){lo=e.length/2-19;hi=e.length/2+19}
  const radius=e.width*.5+e.sidewalk.left
  for(const s of [-1,1]){
   let from=lo,to=hi
   // Open the taper where the directional links meet the mainline.
   if(ramp){
    const northern=e.points[0][2]<200
    const outer=s===(northern?-1:1)
    from+=e.end?((e.lanesFwd>0)===(s===1)?14:51):(outer?19:62)
   }
   if(road&&e.vertical){
    const z=e.points[0][2]
    if(s===-1&&z===25)from+=59
    if(s===1&&z===-690)from+=48
    if(s===-1&&e.points.at(-1)[2]===385)to-=61
    if(s===1&&e.points.at(-1)[2]===1110)to-=42
   }
   barrier(e,from,to,s*(radius-(road||ramp?.36:.204)),!road&&!ramp)
   for(let j=1;j<e.lengths.length;j++){
    const a=max(lo,e.lengths[j-1]),b=min(hi,e.lengths[j])
    if(a>=b)continue
    beam(sample(e,a,s*radius*.953,-.47),sample(e,b,s*radius*.953,-.47),.64,.53,'shell')
    beam(sample(e,a,s*radius*.984,-.27),sample(e,b,s*radius*.984,-.27),.12,.083,'flux')
   }
  }
  if(road||cause){
   // Stator crowns coincide with the published contact height at +0.29.
   for(const off of [-3.92,3.92])for(let j=1;j<e.lengths.length;j++){
    const a=e.lengths[j-1],b=e.lengths[j]
    const track=(t,y,w,h,k)=>beam(sample(e,a,t,y),sample(e,b,t,y),w,h,k)
    track(off,-.52,1.66,.613,'shell')
    track(off,.093,1.39,.145,'stator')
    for(const side of [-1,1]){
     track(off+side*.625,.218,.11,.072,'flux')
     track(off+side*.79,-.29,.145,.43,'stator')
    }
   }
  }
  const pitch=cause?51:36
  for(let d=lo+pitch*.55;d<hi-6;d+=pitch){
   const p=edgePoint(e,d),water=city.isWater(p.x,p.z)
   if(!water&&p.y<5.9)continue
   if(road&&e.vertical&&(abs(p.z+500)<41||abs(p.z-950)<41))continue
   if(ramp&&(d<40||d>hi-36))continue
   if(!water&&edges.some(q=>{
    if(q.elevated) return false
    for(let i=1;i<q.points.length;i++){
     const [x,,z]=q.points[i-1],[X,,Z]=q.points[i],dx=X-x,dz=Z-z
     const t=clamp(((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz))
     if((p.x-x-dx*t)**2+(p.z-z-dz*t)**2<(q.width/2+2.1)**2)return true
    }
    return false
   }))continue
   const cap=p.y-2.27,base=water?-5.5:1.73
   // Forked capitals carry both rails. Twin arch ribs pass outside
   // the pedestrian deck so the centre remains clear for rolling stock.
   for(const s of [-1,1]){
    beam(sample(e,d,s*1.04,-2.57),sample(e,d,s*radius*.95,-.56),1.49,.43,'shell')
    beam(sample(e,d,s*1.04,-2.11),sample(e,d,s*radius*.95,-.11),1.18,.105,'stator')
    if(cause&&d+pitch<hi){
     let v
     for(let i=0;i<=20;i++){
      const t=i/20,f=Math.sin(Math.PI*t)
      const p=sample(e,d+t*pitch,s*(radius+.28+1.64*f),-.41+6.86*f)
      if(v){
       beam(v,p,.52,.48,'shell')
       const top=([x,h,z])=>[x,h+.48,z]
       beam(top(v),top(p),.19,.103,'flux')
      }
      if(i%2===0&&i>0&&i<20)beam(sample(e,d+t*pitch,s*(radius-.12),-.34),p,.132,.128,'stator')
      v=p
     }
    }
   }
   beam(sample(e,d,-radius*.67,-2.47),sample(e,d,radius*.67,-2.47),1.96,.48,'shell')
   for(const t of [-3.92,3.92])beam(sample(e,d-.56,t,-2.05),sample(e,d+.56,t,-2.05),1.02,1.72,'shell')
   for(const t of cause?[-4.52,4.52]:[0]){
    const center=edgePoint(e,d,t),w=cause?1.44:2.53
    function column(y,h,size){
     beam(sample(e,d-size*.5,t,y-p.y),sample(e,d+size*.5,t,y-p.y),size,h,'shell')
    }
    if(cause){
     // The column narrows at its waist then opens into a fan below
     // the twin stator rails. A dark boot protects the tidal band.
     const H=cap-base,sign=Math.sign(t)
     const rings=[[base,1.5,0],[.38,1.5,0],[.56,1.48,0],[.72,1.35,0],[1.29,1,0],
      [base+H*.72,.68,.84],[base+H*.87,.94,1],[cap-.58,1.52,.36],[cap,1.84,0]]
     let prev
     for(const [i,[y,r,k]] of rings.entries()){
      if(y>cap||y<base||prev&&y<=prev[0][1])continue
      const ring=[]
      for(let j=0;j<=12;j++){
       const a=j*Math.PI/6
       ring.push(sample(e,d+1.16*r*Math.sin(a),t+sign*k+r*Math.cos(a),y-p.y))
       if(j&&prev)add(i===2?'flux':i<=3||i===7?'stator':'shell',prev[j-1],prev[j],ring[j],ring[j-1])
      }
      prev=ring
     }
     for(const u of [-1,1]){
      const root=sample(e,d,t+sign*.85,base+H*.57-p.y)
      beam(root,sample(e,d+u*5.7,t+sign*2.84,-.49),.67,.47,'shell')
      beam(root,sample(e,d+u*4.36,t+sign*2.48,-.43),.136,.153,'flux')
     }
    }else{
     column(base,cap-base,w);column(cap-.69,.692,w+.61);column(water?-.42:base,.76,w+.78)
    }
    game.physics.addBox({center:[center.x,(base+cap)*.5,center.z],half:[w*.5,(cap-base)*.5,w*.5],rotY:atan2(p.dx,p.dz),tag:'pier'})
   }
  }
 }
}
