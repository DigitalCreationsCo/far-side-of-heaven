import { type Group, type Material } from 'three'
import { box, rod, slab, paint, label, signFaceDepth } from './parts'
import { group, sheet, txt, rect, ink, orange, white, type Page } from './stationArt'

const silver = paint(0xa9aeab, .41, .65)
const trim = paint(0x494d4e, .49, .46)
const seal = paint(0x191e1e, .47)
const frame = paint(0xe0ddd2, .44, .28)

function number(c: Page, no: string, x: number, y: number, s: number) {
  const a = s / 2
  rect(c, orange, x - a, y - a, s, s, .15*s)
  rect(c, white, x - .78*a, y - .78*a, s*.78, s*.78, .06*s)
  txt(c, 'JC', x, y - .175*s, s*.26)
  txt(c, no, x, y + .155*s, s*.405)
}

function stationName(west: boolean) {
  const enamel = label(1840, 572, c => {
    rect(c, '#f0f4ef', 0, 0, 1840, 572)
    const green = '#208238'
    number(c, '07', 466, 149, 173)
    txt(c, '高 円 寺', 913, 129, 174)
    txt(c, 'こうえんじ', 915, 252, 61)
    txt(c, '高圆寺', 1326, 119, 44, ink, 400)
    txt(c, '고엔지', 1325, 179, 40, ink, 400, '"Malgun Gothic",sans-serif')
    c.save()
    if (!west) {
      c.translate(1840, 0)
      c.scale(-1, 1)
    }
    c.fillStyle = green
    c.beginPath()
    c.moveTo(0, 310)
    c.lineTo(1717, 310)
    c.lineTo(1835, 354)
    c.lineTo(1717, 398)
    c.lineTo(0, 398)
    c.fill()
    c.restore()
    rect(c, orange, 874, 310, 92, 88)
    txt(c, 'Kōenji', 920, 476, 102)
    for (const right of [false, true]) {
      const next = west === right
      const x = right ? 1477 : 363
      number(c, next ? '08' : '06', right ? 1712 : 128, 477, 113)
      txt(c, next ? 'あさがや' : 'なかの', x, 447, 63)
      txt(c, next ? 'Asagaya' : 'Nakano', x, 521, 52)
    }
    const shade = c.createLinearGradient(0, 0, 0, 572)
    shade.addColorStop(0, '#4c534f58')
    shade.addColorStop(.08, '#ffffff00')
    shade.addColorStop(.85, '#ffffff00')
    shade.addColorStop(1, '#63604d42')
    c.fillStyle = shade
    c.fillRect(0, 0, 1840, 572)
  }, .9)
  enamel.userData.finish = 'enamel'
  return enamel
}

function destination(out: boolean) {
  return label(1536, 430, c => {
    rect(c, white, 0, 0, 1536, 430)
    rect(c, ink, 0, 0, 354, 430)
    rect(c, orange, 354, 0, 57, 430)
    txt(c, out ? '4' : '3', 176, 238, 396, white)
    txt(c, '中央線（快速）', 795, 97, 85)
    txt(c, 'Chūō Line (Rapid)', 796, 177, 46)
    number(c, '07', 1376, 110, 152)
    rect(c, '#acb0b2', 452, 216, 1036, 3)
    txt(c, out ? '立川・八王子・高尾 方面' : '中野・新宿・東京 方面', 964, 293, 82)
    txt(c, out ? 'for Tachikawa, Hachiōji & Takao' : 'for Nakano, Shinjuku & Tōkyō', 968, 383, 49)
  }, .65)
}

function departure(out: boolean) {
  return label(1536, 428, c => {
    rect(c, '#12171a', 0, 0, 1536, 428)
    rect(c, orange, 4, 4, 1528, 10)
    txt(c, out ? '４   中央線   立川・高尾方面' : '３   中央線   新宿・東京方面', 412, 61, 47, white)
    txt(c, '次の電車  NEXT TRAINS', 1211, 63, 38, white)
    for (const i of [0, 1]) {
      const y = 178 + 152 * i
      const green = '#87ff80'
      const amber = '#ff8c24'
      rect(c, '#050807', 12, y - 64, 1512, 141)
      rect(c, '#ff661e', 36, y - 50, 254, 111)
      txt(c, '快 速', 163, y + 7, 88, ink)
      txt(c, out ? ['17:26','17:32'][i] : ['17:25','17:30'][i], 485, y + 12, 115, amber)
      txt(c, out ? ['高　尾','青　梅'][i] : '東　京', 925, y + 8, 108, amber)
      txt(c, '12 両', 1343, y + 9, 89, green)
    }
    for (let x = 0; x < 1536; x += 6) rect(c, '#00000077', x, 103, 1.8, 325)
    for (let y = 104; y < 428; y += 6) rect(c, '#00000088', 0, y, 1536, 2)
  }, 2.1)
}

function exitSign() {
  return label(1280, 357, c => {
    rect(c, '#ffda13', 0, 0, 1280, 357)
    rect(c, ink, 37, 37, 275, 275, 24)
    txt(c, '↓', 174, 152, 249, '#ffda13')
    txt(c, '出口', 563, 116, 134)
    txt(c, 'Exit', 562, 253, 83)
    rect(c, ink, 786, 38, 5, 277)
    txt(c, '北口 ・ 南口', 1028, 124, 61)
    txt(c, 'North / South', 1028, 226, 52)
    txt(c, '改札・のりかえ', 1028, 291, 38)
  }, .81)
}

function suspend(parent: Group, x: number, z: number, w: number, h: number,
    front: Material, back = front, { casing = trim, y = 2.42, yaw = 0, roof = 4.03 } = {}) {
  const g = group(parent, x, y + h / 2, z, yaw)
  const roofHeight = (offset: number) => roof + .051*Math.abs(x + offset*Math.cos(yaw)) - g.position.y
  slab(g, casing, 0, 0, 0, w, h, .17, .015)
  for (const dir of [-1, 1]) {
    const offset = dir * w * .35
    const ceiling = roofHeight(offset)
    rod(g, silver, offset, h/2, 0, offset, ceiling, 0, .017)
    rod(g, trim, offset, h/2, 0, offset, h/2 + .074, 0, .03)
    box(g, casing, offset, ceiling - .046, 0, .17, .096, .21)
    box(g, seal, 0, 0, dir * .087, w - .043, h - .044, .008)
    const face = dir === 1 ? front : back
    face.setValues(signFaceDepth)
    sheet(g, face, 0, 0, dir * .092, w - .063, h - .062, dir === 1 ? 0 : Math.PI)
    for (const side of [-1, 1]) {
      for (const top of [-1, 1]) {
        const sx = side * (w/2 - .016)
        const sy = top * (h/2 - .016)
        rod(g, silver, sx, sy, dir*.082, sx, sy, dir*.089, .005)
      }
    }
    for (let i = 0; i < 5; i++) box(g, seal, dir * (w/2+.001), i*.021-h*.33, 0, .003, .008, .103)
  }
  // The power lead is strapped to the right hanger.
  const top = roofHeight(w * .35)
  rod(g, seal, w * .35 - .032, h / 2, 0, w * .35 - .032, top, 0, .008)
}

// Both islands have a local centre line at x = 0. Hang the two faces along
// the tracks, with Asagaya always toward -Z, regardless of the viewing side.
export function suspendName(g: Group, z: number, beam: number, west: Material, east = west) {
  suspend(g, 0, z, 2.32, .767, west, east, { casing: frame, y: 2.38, yaw: Math.PI / 2, roof: beam })
}

function clock(g: Group, z: number, dial: Material) {
  const body = group(g, 0, 2.78, z)
  rod(body, silver, 0, .24, 0, 0, 1.21, 0, .023)
  rod(body, trim, 0, 0, -.104, 0, 0, .104, .284, 48)
  for (const sign of [-1, 1]) {
    rod(body, frame, 0, 0, sign*.092, 0, 0, sign*.123, .27, 48)
    const face = group(body, 0, 0, sign*.124, sign > 0 ? 0 : Math.PI)
    sheet(face, dial, 0, 0, 0, .52, .52)
    for (const [frac, len, radius] of [[5.4/12,.152,.011],[24/60,.218,.008],[46/60,.23,.003]]) {
      const mat = radius < .005 ? paint(0xee512a) : seal
      rod(face,mat,0,0,.008,len*Math.sin(frac*2*Math.PI),len*Math.cos(frac*2*Math.PI),.008,radius)
    }
    rod(face, seal, 0, 0, .003, 0, 0, .024, .018)
  }
}

function columns(g: Group) {
  const plate = label(192, 1024, c => {
    rect(c, white, 0, 0, 192, 1024)
    rect(c, orange, 0, 0, 192, 84)
    number(c, '07', 96, 189, 153)
    ;[...'こうえんじ'].forEach((char,i) => txt(c, char, 96, 358+118*i, 112))
    rect(c, '#43972c', 0, 901, 192, 123)
    txt(c, '高円寺', 96, 941, 47, white)
    txt(c, 'Kōenji', 96, 992, 35, white)
  }, .08)
  const warning = label(400, 257, c => {
    rect(c, white, 0, 0, 400, 257)
    rect(c, '#d4060b', 8, 8, 384, 156)
    txt(c, 'ＳＴＯＰ', 200, 86, 85, white)
    txt(c, '非常停止ボタン', 200, 197, 45)
    txt(c, 'EMERGENCY STOP BUTTON', 200, 237, 23)
  })
  for (let i = -6; i <= 6; i++) {
    if (i === -2) continue
    for (const sign of [-1, 1]) {
      const side = group(g, .201 * sign, 0, i * 8, Math.PI*.5*sign)
      if (i % 3 !== 0 || sign < 0) {
        box(side, trim, 0, 1.745, 0, .218, 1.141, .032)
        sheet(side, plate, 0, 1.745, .017, .211, 1.127)
      } else {
        box(side, silver, 0, 2.12, .025, .027, 1.94, .039)
        slab(side, paint(0xd35013), 0, 1.29, .09, .247, .377, .21, .015)
        box(side, seal, 0, 1.29, .192, .202, .285, .014)
        rod(side, paint(0xf1ba22), 0, 1.31, .195, 0, 1.31, .219, .084, 24)
        rod(side, paint(0xdb1917,.25,.13,.27), 0, 1.31, .219, 0, 1.31, .253, .054, 20)
        box(side, silver, 0, 1.66, .042, .368, .248, .023)
        sheet(side, warning, 0, 1.66, .055, .36, .231)
      }
    }
  }
}

export function installSigns(g: Group) {
  const east = stationName(false), west = stationName(true)
  const exit = exitSign()
  const dial = label(512, 512, c => {
    c.beginPath()
    c.arc(256, 256, 255, 0, Math.PI * 2)
    c.fillStyle = '#ade8b3'
    c.fill()
    c.translate(256,256)
    for (let i = 0; i < 60; i++) {
      rect(c, ink,-3,-250, i%5 === 0 ? 11 : 5, i%5 === 0 ? 35 : 10)
      c.rotate(Math.PI/30)
    }
    for (let i = 1; i <= 12; i++) {
      txt(c,String(i), 175*Math.sin(i*Math.PI/6), -175*Math.cos(i*Math.PI/6), 54)
    }
    txt(c, 'TOKYO', 0, -100, 20)
  }, .47)
  dial.alphaTest = .5
  for (const z of [-37.7, -21.7, -5.7, 5.7, 21.7, 37.7]) {
    suspendName(g, z, 3.96, west, east)
  }
  for (const sign of [-1,1]) {
    const destinationBoard = destination(sign > 0)
    const led = departure(sign > 0)
    for (const z of [-26.4, 13.7, 45.7]) suspend(g, sign*1.83, z, 2.19, .655, destinationBoard)
    for (const z of [-9.3, 25.9]) suspend(g, sign*1.66, z, 2.34, .70, led)
  }
  suspend(g,0,-19.82,1.78,.54,exit)
  for (const z of [-9.3, 25.9]) clock(g, z, dial)
  columns(g)
}
