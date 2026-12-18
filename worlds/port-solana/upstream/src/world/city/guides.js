import * as T from 'three'

// Hand-lettered single-stroke alphabet. Stems share an 8 by 12 drafting grid.
// Each atlas row carries a panel pair and exit tab. The unused area below
// the short tab carries distance strips for advance signs on both approaches.
const alphabet={
 A:'M0 12L4 0 8 12M1.4 8H6.6',B:'M0 12V0H4Q7.3 0 7.3 3T4 6H0M4 6Q8 6 8 9T4 12H0',
 C:'M8 2Q7 0 4 0Q0 0 0 5V7Q0 12 4 12Q7 12 8 10',D:'M0 12V0H3Q8 0 8 5V7Q8 12 3 12Z',
 E:'M8 0H0V12H8M0 6H6.5',F:'M8 0H0V12M0 6H6.5',G:'M8 2Q7 0 4 0Q0 0 0 5V7Q0 12 4 12Q8 12 8 8V6H4.5',
 H:'M0 0V12M8 0V12M0 6H8',I:'M0 0V12',J:'M8 0V8Q8 12 4 12Q0 12 0 9',
 K:'M0 0V12M8 0L0 7M3.6 4L8 12',L:'M0 0V12H8',M:'M0 12V0L4 7 8 0V12',
 N:'M0 12V0L8 12V0',O:'M0 5Q0 0 4 0T8 5V7Q8 12 4 12T0 7Z',
 P:'M0 12V0H4Q8 0 8 3.3T4 6.6H0',Q:'M0 5Q0 0 4 0T8 5V7Q8 12 4 12T0 7ZM5 9L9 13',
 R:'M0 12V0H4Q8 0 8 3.2T4 6.4H0M4 6.4L8 12',S:'M7.7 2Q7 0 4 0Q0 0 0 3Q0 5 4 6T8 9Q8 12 4 12Q1 12 0 10',
 T:'M0 0H8M4 0V12',U:'M0 0V8Q0 12 4 12T8 8V0',V:'M0 0L4 12 8 0',W:'M0 0L1.7 12 4 6 6.3 12 8 0',
 X:'M0 0L8 12M8 0L0 12',Y:'M0 0L4 6 8 0M4 6V12',Z:'M0 0H8L0 12H8',
 0:'M0 5Q0 0 4 0T8 5V7Q8 12 4 12T0 7Z',1:'M0 2L2 0V12',2:'M0 3Q0 0 4 0Q8 0 8 3Q8 5 4 7L0 11V12H8',
 3:'M0 1Q2 0 4 0Q8 0 8 3T4 6H3M4 6Q8 6 8 9T4 12Q1 12 0 10',4:'M6 12V0L0 8H8',
 5:'M8 0H1L0 6Q8 4 8 9Q8 12 4 12Q1 12 0 11',6:'M8 2Q7 0 4 0Q0 0 0 6V9Q0 12 4 12T8 9Q8 5 4 5Q1 5 0 8',
 7:'M0 0H8L2 12',8:'M0 3Q0 0 4 0T8 3T4 6T0 3M0 9Q0 6 4 6T8 9T4 12T0 9',9:'M0 3.5Q0 0 4 0T8 3.5T4 7T0 3.5M8 3.5Q8 12 2 12'
}
const white='#fffdea',green='#00694a',amber='#ffc027'
// Pack a panel row and its advance distance for one side of the gantry.
// Route 9 runs north towards Kestrel. The ramps at +25 and +1110 are
// entrances. Only the connections at +385 and -690 take traffic off Route 9.
export function guideCodes(vertical,station){
 const code=(row,metres)=>row+8*Math.min(12,Math.round(metres/(500*.3048)))
 if(!vertical)return [code(2,213-station),code(3,station+515)]
 return [station>385?code(0,station-385):code(4,station+1440),
         station< -690?code(1,-690-station):code(5,1330-station)]
}
export function guides(){
 const sheet=document.createElement('canvas')
 sheet.width=1536;sheet.height=1728
 const g=sheet.getContext('2d'),paths={}
 g.scale(.75,.75)
 for(const [k,v] of Object.entries(alphabet))paths[k]=new Path2D(v)
 const width=k=>k==='I'?0:k==='1'?2:k===' '?4:8
 function type(text,x,y,h,w,color=white){
  const units=[...text].reduce((s,k)=>s+width(k)+4,-4)
  g.save();g.translate(x-min(w,h*units/12)*.5,y-h*.5)
  g.scale(min(h/12,w/units),h/12)
  g.lineCap='round';g.lineJoin='round';g.lineWidth=2.18;g.strokeStyle=color
  for(const c of text){if(paths[c])g.stroke(paths[c]);g.translate(width(c)+4,0)}
  g.restore()
 }
 const {min}=Math
 function panel(x,w,h=384){
  g.fillStyle=green;g.fillRect(x,0,w,h)
  g.strokeStyle=white;g.lineWidth=7;g.beginPath();g.roundRect(x+12,12,w-24,h-24,17);g.stroke()
 }
 function arrow(x,y,angle){
  g.save();g.translate(x,y);g.rotate(angle);g.fillStyle=white
  g.fill(new Path2D('M-12 48V-8H-40L0-54 40-8H12V48Z'));g.restore()
 }
 const routes=[
  ['9','NORTH','NORTH QUAY','CENTRO','SOLANA KEY','14A'],
  ['9','SOUTH','SUNRAY BAY','CORAL GATE','BLVD','15B'],
  ['6','EAST','SOLANA KEY','AURORA','AVENUE','3A'],
  ['6','WEST','LAS PALMAS','NORTH','QUAY','3B'],
  ['9','NORTH','NORTH QUAY','KESTREL','BLVD','16A'],
  ['9','SOUTH','SUNRAY BAY','INDIGO','BLVD','12B']
 ]
 let distance=0
 for(const [number,dir,target,top,base,exit] of routes){
  panel(0,896)
  g.fillStyle='#133e63';g.strokeStyle=white;g.lineWidth=7
  const shape=new Path2D('M191 48Q227 63 262 43Q295 63 332 48L326 123Q318 169 262 179Q202 169 197 123Z')
  g.fill(shape);g.stroke(shape)
  g.fillStyle=amber;g.fillRect(204,70,113,10)
  type(number,262,123,53,65);type(dir,529,111,67,315)
  type(target,448,235,79,784)
  for(const x of [246,650]){g.save();g.translate(x,330);g.scale(1,.58);arrow(0,0,Math.PI);g.restore()}
  panel(896,768)
  type(top,1211,100,85,529);type(base,1211,232,83,531)
  g.fillStyle=amber;g.fillRect(915,301,730,64)
  type('EXIT ONLY',1280,334,40,449,'#151919')
  arrow(1541,169,Math.PI*.24)
  panel(1664,384,116)
  type('EXIT '+exit,1856,58,52,309)
  for(let i=0;i<2;i++){
   const y=132+120*i
   g.fillStyle=amber;g.fillRect(1664,y,384,107)
   g.save();g.translate(1856,y+53);g.scale(.5,1.64)
   type((++distance*500)+' FT',0,0,40,449,'#151919')
   g.restore()
  }
  g.translate(0,384)
 }
 const texture=new T.CanvasTexture(sheet)
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8
 return texture
}

export function overhead({model}){
 const silver=0xb9bab3,dull=0x828882,carbon=0x3a4140
 model('gantry',685,({box,pole,face,tube})=>{
  // A median mast carries two independent cantilevers, leaving both merge
  // shoulders open. Tapered ends and a grated walkway are visible from below.
  for(const z of [-.59,.59]){
   pole(0,.91,z,.245,7.78,silver,10,10,.8)
   for(const y of [1.12,5.66,7.23,8.37])box(0,y,z,.57,.14,.57,dull,10)
  }
  for(const s of [-1,1]){
   for(const j of [-1,1]){
    const z=j*.6
    for(const y of [6.68,7.77])tube([0,y,z],[12.85*s,y,z],.096,silver,10,6)
    for(let i=0;i<11;i++)tube([s*1.16*i,6.68+i%2*1.09,z],[s*1.16*(i+1),7.77-i%2*1.09,z],.055,dull,10,5)
   }
   for(let i=0;i<7;i++){
    const x=(1.08+i*1.845)*s
    box(x,7.22,.76*s,.108,2.95,.144,silver,10)
    box(x,6.67,0,.09,.09,1.54,dull,10)
    box(x,5.63,1.47*s,.079,.094,1.62,carbon,10)
    box(x,5.79,2.09*s,.515,.173,.325,dull,10)
    box(x,5.854,2.026*s,.45,.061,.302,0xffecd2,8)
   }
   const dir=s===1?0:Math.PI
   function panel(x,y,w,h,finish){
    box(x*s,y,.89*s,w,h,.124,dull,10)
    face(x*s,y,.961*s,w-.012,h-.012,finish+(s<0?3:0),[0,dir,0])
    for(const k of [-1,1])box(x*s,y+k*h*.371,.79*s,w,.064,.078,silver,10)
   }
   panel(3.61,7.31,6.62,2.92,12)
   panel(9.987,7.31,5.806,2.92,13)
   panel(11.076,9.32,3.58,1.085,14)
   box(6.56*s,5.641,1.42*s,12.73,.072,.625,carbon,10)
  }
 })
}

