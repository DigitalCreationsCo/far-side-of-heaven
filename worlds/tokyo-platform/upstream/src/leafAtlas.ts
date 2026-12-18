import * as T from 'three'
import { random } from './parts'

// Four species at the same texel density. Veins and variations are baked
// once; the actual leaves are bent along the midrib by the geometry builder.
export function foliageMaterial(){
  const c=document.createElement('canvas')
  c.width=c.height=1024
  const g=c.getContext('2d')!
  const rng=random(2618)
  const line=(x:number,y:number,u:number,v:number,w:number,color:string)=>{
    g.lineWidth=w;g.strokeStyle=color;g.beginPath();g.moveTo(x,y)
    g.quadraticCurveTo(.62*x+.38*u,.38*y+.62*v,u,v);g.stroke()
  }
  function leaf(ivy:boolean){
    g.fillStyle='#ebedc8'
    g.beginPath()
    g.moveTo(256,457)
    for(const s of [-1,1]){
      g.moveTo(256,457)
      if(ivy){
        g.bezierCurveTo(256+s*57,493,256+s*137,439,256+s*232,430)
        g.quadraticCurveTo(256+s*205,356,256+s*155,289)
        g.quadraticCurveTo(256+s*150,254,256+s*221,241)
        g.quadraticCurveTo(256+s*150,193,256+s*95,191)
        g.quadraticCurveTo(256+s*53,180,256,9)
      }else{
        g.bezierCurveTo(256+s*295,392,256+s*241,176,256,9)
      }
      g.closePath()
    }
    g.fill()
    g.save();g.clip()
    for(const s of [1,-1]){
      const shade=g.createLinearGradient(256,0,256+s*226,0)
      shade.addColorStop(0,'#232d2188')
      shade.addColorStop(.31,s===1?'#66755561':'#52603c27')
      shade.addColorStop(1,'#78835112')
      g.fillStyle=shade;g.fillRect(256,0,s*247,512)
      for(let j=0;j<19;j++){
        const y=454-j*22
        const x=256+s*(50+Math.sin(j*.19)*192)
        line(256,y,x,y-114,1.77,'#f6edbb6e')
        for(let k=1;k<7;k++){
          const px=256+(x-256)*k/7
          line(px,y-114*k/7,px+s*41,y-114*k/7-14,.88,'#f4e9a957')
        }
      }
      if(ivy)for(const [x,y] of [[219,429],[218,239],[145,282]])line(256,453,256+s*x,y,5,'#fafadfbb')
    }
    for(let j=0;j<22000;j++){
      g.fillStyle=rng()<.56?'#1d311025':'#fdfcb930'
      g.fillRect(rng()*512,rng()*512,1+rng()**5*8,2+rng()**5*6)
    }
    g.restore()
    line(256,510,256,20,5,'#fffecc')
    line(259,450,259,21,2,'#4a582964')
  }
  leaf(true)
  g.save();g.translate(512,0);leaf(false);g.restore()
  g.save();g.translate(0,512)
  // Fern frond with alternating tapering pinnae.
  for(let j=0;j<27;j++){
    const y=443-j*15.6,w=(.46+.54*Math.sin((j+1)/28*Math.PI))*(1-j/33)*234
    for(const s of [-1,1]){
      g.save()
      g.translate(256,y+rng()*6)
      g.scale(s,1);g.rotate(-.32-j*.02)
      const span=w*(.84+rng()*.22)
      for(let k=0;k<19;k++){
        const x=span*k/20,r=(1-k/23)*(.7+rng()*.5)
        line(x,0,x+span*.09,-13*r,7*r,'#c9d5a3')
        line(x,0,x+span*.09,12*r,6*r,'#acb483')
      }
      line(0,0,span,0,2,'#e6e8ae');g.restore()
    }
  }
  line(256,510,256,8,5,'#b4ab6d');g.restore()
  g.translate(512,512)
  for(let j=0;j<66;j++){
    const x=130+rng()*252, tip=17+rng()**1.23*300,dx=(x-256)*.64+rng()*154-77
    const width=2+rng()*6
    const gradient=g.createLinearGradient(0,tip,0,510)
    gradient.addColorStop(0,rng()<.22?'#fffac0':'#e8f2cf')
    gradient.addColorStop(.51,'#bec691')
    gradient.addColorStop(1,'#393924')
    g.fillStyle=gradient
    g.beginPath();g.moveTo(x,510)
    g.quadraticCurveTo(x+dx*.18,tip+44,x+dx,tip)
    g.quadraticCurveTo(x+dx*.18+width,tip+48,x+width,510)
    g.fill()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const material=new T.MeshStandardMaterial({map,roughness:.8,vertexColors:true,alphaTest:.34,
    side:T.DoubleSide})
  material.userData={organic:true,sway:true,finish:'groundcover'}
  return material
}
