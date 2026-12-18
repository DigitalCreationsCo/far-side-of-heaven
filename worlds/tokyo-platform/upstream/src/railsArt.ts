import { DoubleSide, Mesh, PlaneGeometry } from 'three'
import type { Material, Object3D } from 'three'
import { label, random } from './parts'

type Ink = CanvasRenderingContext2D

function print(ctx: Ink, str: string, px: number, x: number, y: number, color = '#202528') {
  ctx.font = 'bold ' + px + 'px Arial, "Yu Gothic", Meiryo, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(str, x, y)
}

// Rain runs down the door seals. Abrasion and oil accumulate near the floor.
function weather(ctx: Ink, w: number, h: number, seed: number) {
  const dice = random(seed)
  const grime = ctx.createLinearGradient(0, 0, 0, h)
  grime.addColorStop(0, 'rgba(48,34,16,0.38)')
  grime.addColorStop(.04, 'rgba(70,57,19,.04)')
  grime.addColorStop(.64, 'rgba(70,57,19,0)')
  grime.addColorStop(.94, 'rgba(50,36,19,.12)')
  grime.addColorStop(1, 'rgba(36,27,21,.45)')
  ctx.fillStyle = grime
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 280; i++) {
    const x = dice() * w, d = .5 + dice() ** 3 * 12
    const stain = ctx.createLinearGradient(0, 0, 0, h * (.06 + dice() ** 2))
    stain.addColorStop(0, 'rgba(76,46,21,' + (.02 + dice() ** 2 * .17) + ')')
    stain.addColorStop(1, 'rgba(120,65,28,0)')
    ctx.fillStyle = stain
    ctx.fillRect(x, 0, d, h)
  }
  for (let i = 0; i < 8000; i++) {
    ctx.fillStyle = i % 4 ? '#26170e22' : '#dad5bd24'
    ctx.fillRect(dice() * w, h * (1 - dice() ** 2), dice() * 1.8, dice() * 2)
  }
  for (let i = 0; i < 80; i++) {
    const x = dice() * w, y = h * (1 - dice() ** 3)
    ctx.strokeStyle = i % 3 ? '#150e0c29' : '#faf4da65'
    ctx.lineWidth = dice() * 2
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (dice() - .5) * 150, y + (dice() - .5) * 30)
    ctx.stroke()
  }
}

export function doorArt() {
  const glass = label(768, 576, ctx => {
    ctx.fillStyle = 'rgba(97,159,152,.105)'
    ctx.fillRect(0, 0, 768, 576)
    ctx.fillStyle = '#b7c7c6ce'
    for (const y of [102, 115, 128]) {
      for (let x = 0; x < 768; x += 16) {
        ctx.beginPath()
        ctx.arc(x + 8, y, y === 115 ? 3 : 1.5, 0, 2 * Math.PI)
        ctx.fill()
      }
    }
    print(ctx, 'TEMPERED   JIS   R3206    ●    12', 8, 104, 556, '#9daba9cf')
    weather(ctx, 768, 576, 56)
  })
  glass.transparent = true
  glass.depthWrite = false
  glass.side = DoubleSide
  glass.forceSinglePass = true
  glass.roughness = .17
  glass.metalness = .24

  const boards = label(1536, 1344, ctx => {
    for (let i = 0; i < 21; i++) {
      const x = i % 3 * 512, y = Math.floor(i / 3) * 192
      ctx.save()
      ctx.translate(x, y)
      ctx.fillStyle = '#332e29'
      ctx.fillRect(0, 0, 512, 192)
      ctx.fillStyle = '#f6f5ed'
      ctx.fillRect(4, 4, 504, 184)
      ctx.fillStyle = '#e6580a'
      ctx.fillRect(4, 4, 504, 12)
      print(ctx, String(3 + Math.floor(i / 4)), 132, 78, 92)
      print(ctx, '号車', 46, 191, 103)
      print(ctx, String(i % 4 + 1), 124, 329, 96)
      print(ctx, '番ドア', 39, 432, 106)
      print(ctx, 'Car No.', 24, 184, 153)
      print(ctx, 'Door', 24, 420, 153)
      ctx.fillStyle = '#585955'
      ctx.fillRect(255, 29, 2, 142)
      ctx.restore()
    }
  })
  const notice = label(768, 200, ctx => {
    ctx.fillStyle = '#eee9db'
    ctx.fillRect(0, 0, 768, 200)
    ctx.fillStyle = '#fac500'
    ctx.fillRect(3, 3, 762, 72)
    ctx.fillStyle = '#1f2426'
    ctx.beginPath()
    ctx.moveTo(94, 14)
    ctx.lineTo(177, 159)
    ctx.lineTo(11, 159)
    ctx.fill()
    print(ctx, '!', 100, 94, 112, '#ffce24')
    print(ctx, 'ホームドアにご注意ください', 41, 470, 41)
    print(ctx, 'ドアから離れてお待ちください', 34, 469, 113)
    print(ctx, 'Please stand clear of the platform doors.', 24, 466, 166)
    weather(ctx, 768, 200, 82)
  })
  const red = label(384, 432, ctx => {
    ctx.fillStyle = '#c22518'
    ctx.fillRect(0, 0, 384, 432)
    ctx.fillStyle = '#fffefa'
    ctx.fillRect(7, 7, 370, 321)
    ctx.fillStyle = '#1c1c1a'
    ctx.fillRect(82, 104, 33, 149)
    ctx.fillRect(116, 143, 42, 77)
    ctx.fillRect(153, 147, 116, 24)
    for (let i = 0; i < 4; i++) ctx.fillRect(118 + i * 20, 170, 15, 49 - i * 3)
    ctx.strokeStyle = '#d12317'
    ctx.lineWidth = 24
    ctx.beginPath()
    ctx.arc(192, 168, 132, 0, Math.PI * 2)
    ctx.moveTo(92, 75)
    ctx.lineTo(280, 264)
    ctx.stroke()
    print(ctx, 'さわらないで', 49, 192, 367, '#fffcf5')
    print(ctx, 'Keep hands clear', 24, 192, 409, '#fffcf5')
  })

  const panels = [24, 573, 4612].map(seed => {
    const art = label(320, 640, ctx => {
      ctx.fillStyle = '#dbdcd5'
      ctx.fillRect(0, 0, 320, 640)
      ctx.fillStyle = '#ec600d'
      ctx.fillRect(0, 62, 320, 52)
      ctx.fillStyle = '#d34009'
      ctx.fillRect(0, 119, 320, 9)
      ctx.fillStyle = '#232426'
      ctx.fillRect(19, 510, 65, 31)
      print(ctx, '製造番号', 8, 52, 518, '#bdbdb1')
      print(ctx, 'FD-21-' + (7000 + seed), 8, 52, 530, '#bdbdb1')
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = '#a3a29a'
        ctx.fillRect(168, 481 + i * 9, 120, 5)
        ctx.fillStyle = '#35342e'
        ctx.fillRect(170, 482 + i * 9, 116, 2)
      }
      weather(ctx, 320, 640, seed)
    })
    art.roughness = .5
    art.metalness = .18
    return art
  })

  const stop = label(320, 304, ctx => {
    ctx.fillStyle = '#b61a12'
    ctx.fillRect(0, 0, 320, 304)
    print(ctx, '非 常 開 放', 40, 160, 43, '#fffaec')
    print(ctx, 'EMERGENCY', 24, 160, 272, '#fffaec')
  })

  const brushed = label(768, 384, ctx => {
    const dice = random(48792)
    ctx.fillStyle = '#c5c8c4'
    ctx.fillRect(0, 0, 768, 384)
    for (let i = 0; i < 5400; i++) {
      ctx.fillStyle = i % 3 ? '#eae5d831' : '#3830292a'
      ctx.fillRect(dice() * 900 - 132, dice() * 384, 15 + dice() * 117, .65)
    }
    weather(ctx, 768, 384, 17)
    for (const x of [33, 735]) {
      for (const y of [35, 349]) {
        ctx.fillStyle = '#3d3c37'
        ctx.beginPath()
        ctx.arc(x, y, 10, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#bab9b2'
        ctx.beginPath()
        ctx.arc(x, y, 8.4, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#342e27'
        ctx.fillRect(x - 6, y - 1.5, 12, 3)
        ctx.fillRect(x - 1.5, y - 6, 3, 12)
      }
    }
  })
  brushed.metalness = .73
  brushed.roughness = .35
  brushed.bumpMap = brushed.map
  brushed.bumpScale = .00035
  return { glass, boards, notice, red, panels, stop, brushed }
}

// Each panel on the front of the equipment faces local +z.
export function face(g: Object3D, material: Material, x: number, y: number, z: number,
  w: number, h: number, cell?: number, cols = 3, rows = 7) {
  const geo = new PlaneGeometry(w, h)
  if (cell !== undefined) {
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const u = (cell % cols + .003 + uv.getX(i) * .994) / cols
      const v = (rows - 1 - Math.floor(cell / cols) + .006 + uv.getY(i) * .988) / rows
      uv.setXY(i, u, v)
    }
  }
  const m = new Mesh(geo, material)
  m.position.set(x, y, z)
  g.add(m)
  return m
}
