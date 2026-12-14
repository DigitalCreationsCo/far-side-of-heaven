import * as T from 'three'
import {sections,finishName} from './route.js'
import {kits} from './sign-kits.js'

// Every foil is drawn at the proportions of the sheet, in metres. Only
// afterwards is the plate packed into its square UV island.
const unit=384
const white='#f7f6f1',ink='#101416',red='#cb231b',amber='#ffbf15',blue='#105395'
const styles=['chevron','chevron','warning','warning','speed','speed','distance','tunnel']
function print(c,i){
  const {w,h}=kits[styles[i]??'direction']
  c.scale(unit/w,unit/h)
  c.beginPath();c.rect(0,0,w,h);c.clip()
  c.lineCap=c.lineJoin='round'
  c.fillStyle=white;c.fillRect(0,0,w,h)
  function poly(points,colour,width=0){
    c.beginPath()
    for(const [x,y] of points)c.lineTo(x,y)
    c.closePath()
    if(width){c.strokeStyle=colour;c.lineWidth=width;c.stroke()}
    else {c.fillStyle=colour;c.fill()}
  }
  function disk(r,colour){
    c.beginPath();c.arc(w*.5,h*.5,r,0,Math.PI*2);c.fillStyle=colour;c.fill()
  }
  function box(x,y,a,b,r,colour){
    c.beginPath();c.roundRect(x,y,a,b,r);c.fillStyle=colour;c.fill()
  }
  function words(value,x,y,size,limit,colour=white,weight=600){
    c.textAlign='center';c.textBaseline='alphabetic'
    c.fillStyle=colour
    // Type at a predictable pixel size for canvas implementations that
    // clamp sub-pixel fonts before applying their coordinate transform.
    c.save();c.scale(.001,.001)
    c.font=weight+' '+Math.round(size*1000)+'px Bahnschrift,"Arial Narrow",Arial,sans-serif'
    const metrics=c.measureText(value)
    const cap=(metrics.actualBoundingBoxAscent||size*718)-(metrics.actualBoundingBoxDescent||0)
    c.fillText(value,x*1000,y*1000+cap*.5,limit*1000)
    c.restore()
  }
  if(i<2){
    box(.019,.019,w-.038,h-.038,.02,ink)
    if(i===0){c.translate(w,0);c.scale(-1,1)}
    poly([[.096,.046],[.327,.046],[.58,.401],[.327,.756],[.096,.756],[.343,.401]],amber)
  }else if(i===2||i===3){
    const tri=[[w/2,.116],[w-.102,h-.061],[.102,h-.061]]
    poly(tri,red,.092)
    if(i===2){
      c.strokeStyle=ink;c.lineWidth=.065;c.lineCap='butt'
      c.beginPath();c.moveTo(.472,.76);c.lineTo(.472,.677)
      c.bezierCurveTo(.472,.583,.59,.614,.59,.511)
      c.lineTo(.59,.456);c.stroke()
      poly([[.502,.478],[.588,.339],[.678,.478]],ink)
    }else{
      poly([[.295,.744],[.295,.674],[.382,.602],[.402,.498],[.472,.44],[.479,.579],[.565,.691],[.651,.744]],ink)
      for(const [x,y,s] of [[.564,.471,.035],[.59,.563,.032],[.671,.65,.041],[.737,.712,.028]]){
        poly([[x-s,y],[x-.4*s,y-s],[x+s,y-s*.57],[x+.83*s,y+s],[x-.31*s,y+.78*s]],ink)
      }
    }
  }else if(i===4||i===5){
    disk(w*.484,red);disk(w*.388,white)
    words(i===4?'60':'80',w/2,h*.506,.294,w*.638,ink,700)
  }else if(i===6){
    box(.011,.011,w-.022,h-.022,.022,ink)
    box(.024,.024,w-.048,h-.048,.014,white)
    words('3 km',w/2,h*.508,.14,.354,ink)
    for(const x of [.086,w-.086]){
      box(x-.009,.09,.018,.104,.001,ink)
      poly([[x-.033,.111],[x,.053],[x+.033,.111]],ink)
    }
  }else if(i===7){
    box(.028,.028,w-.056,h-.056,.025,blue)
    poly([[.114,.782],[.114,.403],[.27,.232],[.558,.232],[.715,.403],[.715,.782]],white)
    c.beginPath();c.arc(w/2,.553,.202,Math.PI,0);c.lineTo(.616,.787);c.lineTo(.212,.787);c.fillStyle=ink;c.fill()
    for(const s of [-1,1])poly([[.414+s*.171,.785],[.414+s*.126,.785],[.414+s*.05,.575]],white)
  }else{
    box(.024,.024,w-.048,h-.048,.028,blue)
    const name=sections[i-8]?.name??finishName
    const a=2.451
    // Guide arrow and provincial route cartouche.
    poly([[a-.057,.694],[a-.057,.414],[a-.185,.414],[a,.165],[a+.185,.414],[a+.057,.414],[a+.057,.694]],white)
    words(name,1.161,h*.406,.31,1.991)
    box(.195,.551,.564,.174,.028,white);box(.208,.564,.538,.148,.019,'#163e79')
    words('SP 24',.477,.641,.126,.443)
    box(.822,.626,1.298,.012,.003,'#c7dce8')
  }
}
export function signage(){
  const cn=document.createElement('canvas')
  cn.width=cn.height=unit*4
  const c=cn.getContext('2d',{alpha:false})
  for(let i=0;i<16;i++){
    c.save();c.translate(i%4*unit,Math.floor(i/4)*unit)
    print(c,i)
    c.restore()
  }
  const t=new T.CanvasTexture(cn)
  t.name='Segnali · reflective faces'
  t.anisotropy=4
  return t
}
