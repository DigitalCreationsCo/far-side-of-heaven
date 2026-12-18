// Horizontal rain streaks below the cap turn into oxide stains at anchor
// plates. UVs on the barrier are longitudinal station and deck-relative Y.
export function civil(shader){
 shader.vertexShader='varying vec2 cityStation; varying vec3 cityConcrete;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n cityStation=uv;cityConcrete=position;')
 shader.fragmentShader=`
 varying vec2 cityStation;varying vec3 cityConcrete;
 float psMottle(vec2 q){
  vec2 cell=floor(q),t=fract(q);t=t*t*(3.-2.*t);
  vec4 a=fract((cell.x+47.*cell.y+vec4(0.,1.,47.,48.))*.1031);
  a*=a+33.33;a=fract(a*(a+a));
  return mix(mix(a.x,a.y,t.x),mix(a.z,a.w,t.x),t.y);
 }
 `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 {
  float u=cityStation.x, v=cityStation.y;
  float span=mod(u,5.52),joint=min(span,5.52-span);
  float aa=min(.18,max(.001,fwidth(u)));
  float grain=psMottle(vec2(u*13.,v*2.7));
  float wash=psMottle(vec2(u*2.23,v*.38));
  float band=psMottle(vec2(u*.322,v*3.4));
  float seam=(1.-smoothstep(.006,.018+aa,joint))*min(1.,.04/aa);
  float streak=smoothstep(.38,.92,wash*.73+grain*.27)*smoothstep(.04,.94,v+band*.39);
  float rust=exp(-abs(joint-.26-.013*grain)*14.)*smoothstep(.18,.86,v+wash*.37);
  float grime=.67+.32*band+.21*grain;
  diffuseColor.rgb*=grime*(1.-.61*seam)*(1.-.42*streak);
  diffuseColor.rgb*=1.-.48*exp(-max(v,0.)*4.35);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.183,.059,.018)*(.6+.4*grain),rust*.68);
  float stud=length(vec2(joint-.26,v-.86));
  diffuseColor.rgb*=.99-.6*(1.-smoothstep(.024,.032+aa*.38,stud))*min(1.,.045/aa);
 }
 `)
}
export function panels(shader){
 shader.vertexShader='varying vec3 psPanel;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n psPanel=position;')
 shader.fragmentShader='varying vec3 psPanel;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 {
  float z=psPanel.z;
  float y=psPanel.y;
  float aa=min(.2,fwidth(z));
  float stripe=abs(fract(z*6.7)-.5);
  float line=abs(fract((y-.2)*1.25)-.5);
  float rib=(1.-smoothstep(.055,.105+aa,stripe))*(1.-smoothstep(.04,.24,aa));
  float wash=.89+.09*sin(z*3.71+sin(y))+.07*sin(z*.79);
  diffuseColor.rgb*=vec3(.79,.86,.84)*wash*(1.-.32*rib)*(1.-.31*step(.475,line));
  diffuseColor.rgb*=.73+.27*smoothstep(12.,13.,y);
 }
 `)
}

// Expansion joints and inspection details follow the longitudinal deck.
// The outer beam, drain main and diaphragm are visible from the surface roads.
export function soffit(e,lo,hi,radius,beam,sample,add){
 const center=(d,x,y)=>sample(e,d,x,y)
 const run=(a,b,t,y,w,h,k)=>beam(center(a,t,y),center(b,t,y),w,h,k)
 const marks=[lo,...e.lengths.filter(d=>d>lo&&d<hi),hi]
 const road=e.kind==='highway'
 if(!road&&e.kind!=='causeway')return
 for(let j=1;j<marks.length;j++){
  const a=marks[j-1],b=marks[j]
  if(e.points[0][1]<3&&center(b,0,0)[1]<3)continue
  for(const s of [-1,1]){
   run(a,b,s*radius*.887,-.808,.255,.196,'pipe')
   run(a,b,s*radius*.603,-1.62,.44,.62,'pier')
   run(a,b,s*radius*.287,-1.57,.33,.39,'pier')
   run(a,b,s*radius*.608,-1.68,.84,.164,'pier')
   run(a,b,s*radius*.752,-1.05,.113,.159,'pipe')
   const x=s*radius*.887
   run(a,Math.min(b,a+.146),x,-.88,.417,.41,'metal')
   beam(center(a,x,-.861),center(a,x-s*.86,-.861),.094,.093,'metal')
   if(road){
    run(a,b,s*(radius-.038),-.47,.112,.128,'metal')
    run(a,b,s*(radius-.058),-.293,.063,.043,'pipe')
   }
  }
 }
 // Acoustic wall is only on the residential side. Taper the top down as
 // it approaches each gap for a slip road, bridge or neighborhood view.
 if(!road||!e.vertical)return
 const z=e.points[0][2]
 for(const [start,finish] of [[-1180,-719],[-445,-189],[-148,191],[246,586],[730,897],[1139,1195]]){
  const a=Math.max(lo,start-z),b=Math.min(hi,finish-z)
  if(a>=b)continue
  for(let d=a;d<b;d+=4.4){
   const h=1.34+1.51*Math.min(1,(d-a)/20,(b-d)/20)
   const end=Math.min(b,d+4.4),s=radius-.224
   run(d,end,s,.965,.167,h,'acoustic')
   run(d,end,s,1+h,.249,.105,'pier')
   run(d,Math.min(d+.184,end),s,.928,.331,h+.19,'pier')
  }
 }
}
export function bearings(e,d,radius,beam,sample,base,cap,add){
 const p=(u,x,h)=>sample(e,d+u,x,h)
 for(const s of [-1,1]){
  const t=s*radius*.604
  beam(p(-.68,t,-1.865),p(.68,t,-1.865),1.19,.233,'pipe')
  beam(p(-.96,t,-1.955),p(.96,t,-1.955),1.41,.11,'metal')
  beam(p(-1.19,t,-1.93),p(1.19,t,-1.93),1.57,.196,'pier')
  const a=p(0,s*radius*.889,-.758),b=p(0,s*1.54,-2.48)
  beam(a,b,.229,.238,'pipe')
  const top=cap-.056,h=top-base
  if(h<1.65)continue
  const pos=p(0,s*1.41,-2.12)
  const upright=(y,w,L,k)=>beam([pos[0]-.11,y,pos[2]],[pos[0]+.11,y,pos[2]],w,L,k)
  upright(base,.25,h+.31,'pipe')
  for(let y=base+.586;y<top;y+=2.14)upright(y,.355,.114,'metal')
 }
}

