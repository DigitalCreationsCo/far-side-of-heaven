import { type Group, Mesh, MeshStandardMaterial, CylinderGeometry } from 'three'
import { block, box, label, paint, rod, slab, random } from './parts'
import { group, rect, txt, sheet, ink, mincho, white } from './stationArt'
import { coffee, recyclingMark } from './stationCoffee'

const chalk = paint(0xe2e1d8,.37,.25)
const silver = paint(0xb2b8b7,.28,.7)
const trim = paint(0x555958,.45,.56)
const dark = paint(0x1f2424,.4,.18)
const aqua = paint(0x1287a5,.32,.28)
const accent = paint(0xff9816,.28,.12,.34)
const glow = paint(0xe2f9fe,.5,.08,1.42)
const glass = new MeshStandardMaterial({
  color:0x9dc3c7,transparent:true,depthWrite:false,opacity:.079,roughness:.081,metalness:.26
})

const brands = [
  ['天然水','ALPS', '#daebfb','#077597',0xb3dbed],
  ['緑茶','若 葉','#6cb122','#f8ffdc',0xb1a12e],
  ['濃い茶','深 む し','#165e32','#f3de79',0x9e8b1d],
  ['SODA','POP','#0849c4','#f2f7ff',0x9de1ff],
  ['BLACK','珈 琲','#14171c','#dca865',0x1b1611],
  ['LATTE','MILK','#ded9bb','#3b2117',0xbf7d38],
  ['林檎','青 森','#da2b16','#ffffff',0xff9915],
  ['LEMON','SQUASH','#f4d929','#186346',0xffd839],
  ['珈琲','微 糖','#a8511d','#ffdb7c',0x312113],
  ['Cola','CLASSIC','#be071e','#ffeee7',0x2a1511],
  ['SWEAT','SPORT','#79d5de','#0949a7',0xb2dcdf],
  ['紅茶','午後の旅','#f5cda9','#932718',0xd87b23],
] as const

function stock() {
  const print = label(2048,1536,c => {
    brands.forEach(([name,sub,bg,fg],i) => {
      c.save()
      c.translate((i%4)*512, Math.floor(i/4)*512)
      rect(c,bg,0,0,512,512)
      rect(c,fg,0,14,512,8)
      rect(c,fg,0,473,512,21)
      txt(c, sub, 256, 81, 42, fg)
      c.save()
      c.translate(256,239)
      c.rotate(-.14)
      const vertical = /^[^A-Z]/.test(name)
      if (vertical) {
        for(let j=0;j<name.length;j++) {
          txt(c,name[j],0,(j-(name.length-1)*.5)*91,101,fg,700,mincho)
        }
      } else {
        c.scale(1,1.87)
        txt(c,name,0,0,284/name.length,fg,900)
      }
      c.restore()
      rect(c,fg,175,401,162,47,6)
      txt(c, i===4||i===8 ? '185 g' : '500 ml',256,426,35,bg)
      for(let j=0;j<21;j++) rect(c,fg,12+j*4,97,1+j%4,233)
      const v=c.createLinearGradient(86,0,421,0)
      for(const [position,shade] of [[0,.6],[.22,0],[.27,.25],[.55,0],[.61,.43],[.74,0],[1,.62]]) {
        v.addColorStop(position,'rgba(255,255,255,'+shade+')')
      }
      c.fillStyle = v
      c.fillRect(0,0,512,512)
      c.restore()
    })
  },.42)
  print.roughness = .28
  return brands.map(([, , , , liquid], i) => {
    const bottle = new CylinderGeometry(.032,.032,.11,12,1,true,-Math.PI)
    const uv = bottle.getAttribute('uv')
    for(let j=0;j<uv.count;j++) {
      uv.setXY(j, (i%4+.004+uv.getX(j)*.992)/4,(2-Math.floor(i/4)+.004+uv.getY(j)*.992)/3)
    }
    return { bottle, print, liquid: paint(liquid,.145,.21,.45), can:i===4||i===8 }
  })
}

function machineGraphics() {
  const prices = [false,true].map(hot => label(1550,51,c => {
    rect(c,hot ? '#bd1e16' : '#1177ce',0,0,1550,51)
    for(let i=0;i<12;i++) {
      const x=(i+.5)*1550/12
      rect(c,white,x-53,15,106,34,5)
      txt(c,hot ? 'あったか～い' : 'つめた～い',x,8,13,white)
      txt(c,['¥ 140','¥ 160','¥ 150','¥ 130'][i%4],x,33,30,ink,900)
    }
  },.48))
  const ic = label(288,381,c => {
    rect(c,ink,0,0,288,381)
    rect(c,'#93dfcd',18,21,252,89,6)
    txt(c,'ご利用できます',144,52,29)
    txt(c,'¥ 0',222,86,28)
    rect(c,'#27a4d2',26,133,236,159,30)
    txt(c,'IC',144,196,92,white)
    txt(c,'タッチしてください',144,264,21,white)
    txt(c,'交通系電子マネー',144,335,23,white)
  },.64)
  const logo = label(731,105,c => {
    rect(c,'#f3faf7',0,0,731,105)
    txt(c,'aqua+',158,45,91,'#00a3bc',900)
    txt(c,'駅で、ひといき。',492,51,35,'#045672')
    rect(c,'#0885b0',652,0,79,105)
    txt(c,'24h',690,59,31,white)
  },.78)
  const advert = label(850,300,c => {
    const water=c.createLinearGradient(0,0,830,300)
    water.addColorStop(0,'#01558d')
    water.addColorStop(1,'#73c9db')
    c.fillStyle=water
    c.fillRect(0,0,850,300)
    const r=random(51)
    for(let i=0; i<70;i++) {
      const x=r()*850, y=r()*300,s=r()**3*28+3
      rect(c,'#ffffff20',x-s,y-s,s*2,s*2,s)
      rect(c,'#ffffff50',x-s*.58,y-s*.46,s*.37,s*.32,s)
    }
    txt(c,'水のふるさとへ。',318,112,70,white,600,mincho)
    txt(c,'信 州 の 天 然 水',315,225,36,white)
    c.translate(734,141)
    c.rotate(.25)
    rect(c,'#a1deff',-51,-92,102,219,24)
    rect(c,white,-26,-117,52,29,6)
    rect(c,'#f4fcff',-52,-42,104,122,3)
    txt(c,'天然水',0,15,30,'#116887')
  })
  const info = label(412,400,c => {
    rect(c,white,0,0,412,400)
    rect(c,'#156287',0,0,412,61)
    txt(c,'自動販売機  管理番号',207,32,35,white)
    txt(c,'T K – 0 8 3 4',206,113,53)
    txt(c,'商品が出ない場合・おつりの不足',206,181,23)
    txt(c,'金額と商品名をお知らせください',206,221,23)
    rect(c,'#fbe53a',16,260,380,66)
    txt(c,'駅係員にお申し出ください',206,296,28)
    txt(c,'飲料サービスセンター',206,362,31)
  })
  return {prices,ic,logo,advert,info,stock:stock()}
}

function drinks(g: Group, art: ReturnType<typeof machineGraphics>, blue: boolean) {
  box(g,glow,0,1.36,.241,1.113,.88,.03)
  box(g,glow,0,1.737,.345,1.105,.015,.155)
  for(let row=0;row<3;row++) {
    const y=.953+row*.268
    const hot = row===0 && blue
    const led = hot ? paint(0xff400e,.27,.12,1.75) : paint(0x38b8ff,.25,.1,1.8)
    box(g,chalk,0,y-.026,.349,1.109,.065,.193)
    sheet(g,art.prices[+hot],0,y-.012,.447,1.10,.036)
    box(g,trim,0,y-.047,.445,1.102,.025,.012)
    for(let i=0;i<12;i++) {
      const x=(i-5.5)*1.1/12
      const choice=hot ? [4,8,5][i%3] : (i+row*3+(blue ? 1:0)) % 12
      const {bottle, print, liquid, can} = art.stock[choice]
      const canister = new Mesh(bottle,print)
      canister.position.set(x,y+.079,.367)
      canister.rotation.y=.085*Math.sin(31*i+row)
      g.add(canister)
      rod(g,can ? silver : liquid,x,y+.006,.367,x,y+.025,.367,.031,12)
      rod(g,can ? silver : liquid,x,y+.133,.367,x,y+(can ? .14 : .168),.367,.031,12)
      if(!can) {
        rod(g,liquid,x,y+.167,.367,x,y+.18,.367,.023)
        rod(g,choice===1 ? aqua:chalk,x,y+.18,.367,x,y+.201,.367,.015)
      }
      rod(g,silver,x,y-.047,.449,x,y-.047,.463,.011,10).scale.x *= 2.42
      rod(g,led,x,y-.047,.463,x,y-.047,.466,.008,10).scale.x *= 2.41
    }
  }
  box(g,glass,0,1.319,.433,1.105,.847,.002)
  for(const dir of [-1,1]) {
    box(g,chalk,.585*dir,1.374,.359,.061,.973,.187)
    box(g,silver,.553*dir,1.374,.445,.009,.964,.01)
  }
}

function machine(parent: Group, art: ReturnType<typeof machineGraphics>, z: number, sign: number, blue: boolean) {
  block(.28*sign,z,.928,1.237,1.95)
  const g=group(parent,.28*sign,0,z,sign*Math.PI*.5)
  const body=blue ? aqua:chalk
  slab(g,body,0,.973,-.05,1.224,1.804,.643,.031)
  slab(g,body,0,.481,.336,1.225,.819,.219,.019)
  box(g,trim,0,.892,.35,1.198,.009,.194)
  slab(g,chalk,0,1.793,.356,1.224,.139,.207,.013)
  sheet(g,art.logo,0,1.794,.46,.895,.124)
  for (const dir of [-1,1]) {
    box(g,trim,0,.057,dir*.284,1.225,.077,.136)
    box(g,dark,dir*.606,.975,.255,.009,1.762,.024)
    rod(g,silver,.505*dir,.027,.36,.505*dir,.127,.36,.021)
    box(g,dark,.49*dir,.014,.10,.105,.027,.72)
    // Side panels are flush decals, readable when approaching along the platform.
    sheet(g,art.logo,.613*dir,1.498,-.049,.58,.092,dir*Math.PI*.5)
    sheet(g,art.info,.614*dir,.609,.088,.18,.173,dir*Math.PI*.5)
    for(let i=0;i<9;i++) box(g,trim,dir*.6125,.153+i*.019,-.068,.002,.008,.357)
    for(let i=0;i<2;i++) box(g,silver,.614*dir,.353+i*.994,.255,.017,.115,.037)
  }
  drinks(g,art,blue)
  // Payment module and change return.
  slab(g,silver,.352,.68,.455,.415,.356,.031,.013)
  slab(g,dark,.266,.69,.495,.182,.261,.076,.019)
  sheet(g,art.ic,.266,.692,.534,.155,.211)
  rod(g,silver,.464,.762,.461,.464,.762,.502,.06,16)
  box(g,dark,.464,.761,.505,.009,.067,.007)
  rod(g,accent,.465,.619,.479,.465,.619,.509,.029,12)
  slab(g,accent,.487,.617,.516,.084,.021,.025,.007,0,0,-.34)
  box(g,dark,.339,.45,.459,.222,.061,.039)
  box(g,accent,.339,.451,.482,.175,.006,.008)
  slab(g,silver,.353,.303,.455,.197,.129,.028,.009)
  box(g,dark,.353,.302,.474,.175,.106,.009)
  box(g,silver,.353,.325,.481,.163,.052,.009,-.18)
  rod(g,trim,.553,.424,.438,.553,.424,.462,.016)
  box(g,dark,.553,.424,.463,.004,.019,.006)
  // Hinged dispensing door and illuminated return marker.
  slab(g,silver,-.223,.392,.461,.689,.223,.043,.016)
  slab(g,dark,-.223,.392,.482,.641,.192,.026,.009)
  box(g,trim,-.223,.421,.497,.612,.121,.014,-.11)
  box(g,silver,-.223,.337,.495,.619,.014,.036)
  box(g,glow,-.223,.472,.507,.556,.006,.006)
  sheet(g,art.advert,-.219,.687,.447,.653,.227)
  for(let i=0;i<6;i++) box(g,trim,-.079,.128+i*.019,.447,.918,.006,.004)
  for(let i=0;i<12;i++) box(g,body,-.546+i*.083,.167,.45,.008,.122,.005)
  // Rear service hatch and cable.
  box(g,trim,.0,.94,-.376,1.135,1.652,.014)
  box(g,body,.0,.94,-.384,1.106,1.634,.016)
  for(let i=0;i<10;i++) box(g,trim,0,.233+i*.02,-.394,.68,.009,.005)
  rod(g,dark,-.5,.049,-.411,-.5,.45,-.39,.019)
  rod(g,dark,-.5,.049,-.411,.59,.033,-.415,.019)
}

function recycle(g: Group, z: number, sign: number) {
  block(.258*sign,z,.577,.655,1.1)
  const body = group(g,.258*sign,0,z,sign*Math.PI/2)
  slab(body,trim,0,.552,0,.65,1.043,.554,.028)
  slab(body,dark,0,.58,.275,.605,.968,.023,.011)
  box(body,trim,0,.376,.298,.567,.512,.018)
  box(body,dark,0,.041,0,.629,.082,.486)
  box(body,silver,0,.651,.313,.58,.015,.012)
  const print=label(620,107,c=>{
    rect(c,white,0,0,620,107)
    rect(c,'#0684b2',0,0,310,34)
    rect(c,'#19824c',310,0,310,34)
    txt(c,'CANS / BOTTLES',156,18,25,white)
    txt(c,'PET BOTTLES',465,18,25,white)
    txt(c,'あきカン・びん',156,75,34)
    txt(c,'ペットボトル',465,75,34)
  })
  sheet(body,print,0,.744,.288,.57,.098)
  sheet(body,recyclingMark(),-.326,.711,.03,.241,.248,-Math.PI*.5)
  for (const x of [-.326,.326]) {
    box(body,dark,x,.153,0,.004,.006,.496)
    box(body,dark,x,.99,0,.004,.007,.496)
    for(let j=-1;j<=1;j++)box(body,dark,x,.231+j*.022,0,.004,.007,.28)
  }
  for(const dir of [-1,1]) {
    rod(body,silver,.141*dir,.909,.285,.141*dir,.909,.306,.099,24)
    rod(body,paint(0x07090a),.141*dir,.909,.305,.141*dir,.909,.312,.081,24)
    rod(body,silver,.256*dir,.598,.307,.256*dir,.598,.316,.011)
  }
}

export function installVending(g: Group) {
  const art = machineGraphics()
  machine(g,art,4.55,1,false)
  sheet(g,coffee(),.24,1.43,5.166,.568,.681)
  machine(g,art,3.21,1,true)
  machine(g,art,-28.36,-1,false)
  recycle(g,5.57,1)
  recycle(g,-29.38,-1)
  // A crushed can near the waste bin.
  const can = new Mesh(art.stock[9].bottle,art.stock[9].print)
  can.rotation.set(.17,.4,1.58)
  can.position.set(.501,.029,5.17)
  can.scale.set(.89,.72,.92)
  g.add(can)
  rod(g,silver,.464,.029,5.187,.539,.029,5.154,.026,12)
}
