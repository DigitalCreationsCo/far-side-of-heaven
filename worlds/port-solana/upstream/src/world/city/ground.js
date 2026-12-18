import * as T from 'three'
import {edgePoint} from './layout.js'

// Bake local wear into one citywide control map. Red = exposed earth,
// green = sand fill, blue = aggregate. Details below a metre stay in
// world space so a path remains sharp from the pavement to the skyline.
export function groundCover(city){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=2048
 const g=canvas.getContext('2d')
 g.scale(2048/3200,2048/3200);g.translate(1600,1600)
 g.fillStyle='black';g.fillRect(-1600,-1600,3200,3200)
 g.lineCap='round';g.lineJoin='round'
 const stroke=(color,w)=>{
  g.strokeStyle=color;g.lineWidth=w;g.stroke()
 }
 for(const e of city.roads.edges){
  if(e.kind==='causeway')continue
  const verge=e.width*.5+e.sidewalk.left
  const main=e.kind==='highway'||e.kind==='ramp',alley=e.kind==='alley'||e.kind==='service'
  for(const s of [-1,1]){
   const lo=e.start+2,hi=e.length-e.end-2
   if(hi<=lo)continue
   g.beginPath()
   for(const d of [lo,...e.lengths.filter(k=>k>lo&&k<hi),hi]){
    const p=edgePoint(e,d,s*(verge+.65))
    g.lineTo(p.x,p.z)
   }
   stroke(main||alley?'#4113c1':'#730c27',main?6.1:alley?3.75:2.35)
   if(main||alley||e.id%6===1)continue
   g.beginPath()
   for(let d=lo;d<hi;d+=4.5){
    const p=edgePoint(e,d,s*(verge+1.24+.38*Math.sin(.16*d+e.id)+.22*Math.sin(d*.073)))
    g.lineTo(p.x,p.z)
   }
   stroke(e.suburb?'#a31a18':'#b92b0d',1.15+e.id%5*.126)
  }
 }
 for(const {polygon:p,id,zoning} of city.lots)if(zoning==='park'){
  const pt=(i,t)=>p[i].map((v,k)=>v+(p[(i+1)%4][k]-v)*t)
  const [x,z]=pt(0,.12),[X,Z]=pt(2,.07+id%7*.076)
  g.beginPath();g.moveTo(x,z)
  g.quadraticCurveTo((x+X)*.5+3.5*Math.sin(id),(z+Z)*.5+3.47*Math.cos(id),X,Z)
  stroke('#70271b',2.72);stroke('#d54016',1.56)
  if(id%3===0){
   g.beginPath();g.moveTo(...pt(0,.97));g.lineTo((x+X)*.53-.03*x,(z+Z)*.5)
   stroke('#c82524',1.65)
  }
 }
 for(const track of city.rail){
  g.beginPath();for(const p of track)g.lineTo(...p)
  stroke('#6406b4',5.43);stroke('#411aff',3.02)
 }
 for(const a of city.serviceYards){
  g.save();g.translate(a.x,a.z);g.rotate(-a.yaw)
  g.fillStyle=a.sand?'#12da21':'#540bc6'
  g.fillRect(-a.hw-.72,-a.d*.5-.61,2*a.hw+1.44,a.d+1.22)
  for(const s of [-1,1]){
   g.beginPath();g.moveTo(s*1.23,-a.side*(a.d*.5+2.12))
   g.quadraticCurveTo(1.33*s,0,a.side*a.hw*.61+s*1.3,a.side*a.d*.25)
   stroke('#ed0910',1.94)
  }
  g.restore()
 }
 // Fine tracks direct visitors to fenced infill and the service entrances.
 for(const c of city.civicSites||[]){
  g.beginPath()
  for(const p of c.path)g.lineTo(...p)
  stroke('#911330',4.5)
  if(c.path.length>1&&(c.use==='depot'||c.use==='church'||c.use==='cars'))stroke('#430acc',6.7)
  g.fillStyle=c.use==='garden'?'#902410':c.use==='nursery'?'#a82019':c.use==='field'?'#040000':'#3d12a6'
  const X=c.x-c.w*.5,Z=c.z-c.d*.5
  g.fillRect(X,Z,c.w,c.d)
  if(c.use==='nursery'||c.use==='garden'){
   for(let u=0;u<c.w-2;u+=3.25){
    g.fillStyle=(u*7+c.seed)%43<12?'#210800':'#061307'
    g.fillRect(X+u,Z+1.9,2,c.d-4.3)
   }
   g.strokeStyle='#822025';g.lineWidth=2.12;g.strokeRect(X-1.06,Z-1.06,c.w+2.12,c.d+2.12)
  }
 }
 // A soft contact term tied to actual canopy and hedgerow locations.
 // Preserve the control map RGB by storing accessibility in alpha.
 const brush=document.createElement('canvas')
 brush.width=brush.height=32
 const ctx=brush.getContext('2d'),shade=ctx.createRadialGradient(16,16,0,16,16,16)
 shade.addColorStop(0,'rgba(0,0,0,.76)');shade.addColorStop(.49,'rgba(0,0,0,.42)');shade.addColorStop(1,'rgba(0,0,0,0)')
 ctx.fillStyle=shade;ctx.fillRect(0,0,32,32)
 g.globalCompositeOperation='destination-out'
 for(const t of city.treeSlots){
  if(t.offset!==undefined)continue
  const r=t.kind==='street_tree'?5.34:t.kind==='hedge'?1.87:2.78
  g.drawImage(brush,t.x-r,t.z-r,2*r,2*r)
 }
 g.globalCompositeOperation='source-over'
 const texture=new T.CanvasTexture(canvas)
 texture.anisotropy=4
 return shader=>{
  shader.uniforms.psLandUse={value:texture}
  shader.vertexShader='varying vec2 psSoil;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n psSoil=position.xz;')
  shader.fragmentShader=`
  varying vec2 psSoil;
  uniform sampler2D psLandUse;
  float lotNoise(vec2 p){
   vec2 a=floor(p);vec2 u=fract(p);u=u*u*(3.-2.*u);
   vec4 b=fract((a.x+71.*a.y+vec4(0.,1.,71.,72.))*.1031);
   b*=b+33.33;b=fract((b+b)*b);
   return mix(mix(b.x,b.y,u.x),mix(b.z,b.w,u.x),u.y);
  }
  `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  {
   vec2 p=psSoil;
   float region=lotNoise(p*.0121+6.);
   float dry=lotNoise(p*.078+.64*region);
   float edge=lotNoise(p*.52+1.5);
   float turf=lotNoise(p*2.7);
   float grit=lotNoise(p*18.);
   vec4 landUse=texture2D(psLandUse,vec2(.5)+vec2(p.x,-p.y)/3200.+vec2(edge-.5,dry-.5)*.00036);
   vec3 wear=landUse.rgb;
   float dust=smoothstep(.37,.71,.46*dry+.24*region+.18*edge+.12*turf);
   // Adjacent properties are mowed in different directions. Integrate
   // wide alternating bands in world space so they fade at distance.
   vec2 block=floor((p+vec2(120.,43.))/vec2(37.,45.));
   float mow=lotNoise(block+vec2(73.,112.));
   float stripe=mix(p.x,p.y,step(.5,mow))+.09*sin(p.y*.23+p.x*.17);
   float stripeFade=1.-smoothstep(.75,3.4,fwidth(stripe));
   float bands=sin(stripe*1.396+31.*mow)*stripeFade;
   float manicured=smoothstep(.18,.39,mow)*smoothstep(-1530.,-1490.,p.x)*(1.-smoothstep(1310.,1400.,p.y));
   float grass=clamp(dot(diffuseColor.rgb,vec3(.94,1.66,.43))+.24,.38,1.42);
   vec3 field=mix(vec3(.053,.093,.028),vec3(.185,.221,.065),smoothstep(.08,.8,region+.34*edge));
   field=mix(field,vec3(.255,.181,.076),dust*.78)*(.69+edge*.48+grit*.21);
   vec3 clay=vec3(.237,.157,.087)*(.58+turf*.65+edge*.21);
   vec3 marl=vec3(.448,.33,.212)*(.71+.26*edge+.314*grit);
   vec3 ballast=vec3(.166,.146,.13)*(.625+grit*.68+.41*dry);
   ballast+=vec3(.087)*smoothstep(.81,.96,grit);
   float exposed=smoothstep(.69,.88,.52*dry+.31*region+.17*edge);
   vec3 top=mix(field*grass,marl*.78,exposed*.78);
   top*=1.+manicured*(.119*bands+.24*(mow-.5));
   float wild=smoothstep(0.,72.,max(-1515.-p.x,p.y-1400.));
   vec3 saw=mix(vec3(.056,.073,.022),vec3(.24,.187,.071),smoothstep(.24,.87,.51*region+.36*dry+.13*edge));
   top=mix(top,saw*(.62+.45*turf+.21*edge),wild*.79);
   wear*=1.-smoothstep(1587.,1600.,max(abs(p.x),abs(p.y)));
   top=mix(top,clay,smoothstep(.07,.61,wear.r+.16*(turf-.5)));
   top=mix(top,marl,smoothstep(.06,.68,wear.g+.1*edge));
   top=mix(top,ballast,smoothstep(.09,.68,wear.b+.096*turf));
   top*=1.-.39*smoothstep(.36,.94,wear.r);
   top*=.84+.21*turf+.13*edge;
   diffuseColor.rgb=top*mix(.27,1.,landUse.a);
  }
  `)
 }
}

