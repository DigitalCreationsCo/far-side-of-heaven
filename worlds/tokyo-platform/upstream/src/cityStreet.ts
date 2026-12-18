import { DoubleSide, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Shape } from 'three'
import { box, label, paint, rod } from './parts'
import { concrete, paving } from './surface'
import { texture } from './cityAtlas'

type Random = () => number

// Branchlets drawn at several depths in each crown. Each twig forks into
// smaller clusters so the outlines remain irregular against a bright sky.
function leaves(rand: Random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  const colors = ['#72833a', '#51672d', '#44572a', '#687e38', '#8e9241', '#39472b']
  function fork(x: number, y: number, length: number, angle: number, level: number) {
    const endX = x + Math.sin(angle) * length
    const endY = y - Math.cos(angle) * length
    c.beginPath()
    c.strokeStyle = '#423927'
    c.lineWidth = level * 1.3
    c.moveTo(x, y)
    c.lineTo(endX, endY)
    c.stroke()
    if (level > 1) {
      for (const dir of [-1, 0, 1]) fork(endX, endY, length * .64, angle + (dir + rand() - .5) * .7, level - 1)
      return
    }
    for (let i = 0; i < 83; i++) {
      const radius = Math.sqrt(rand()) * 62
      const a = rand() * Math.PI * 2
      c.fillStyle = colors[Math.floor(rand() * colors.length)]
      c.beginPath()
      c.ellipse(endX + radius * Math.sin(a), endY + radius * Math.cos(a),
        1 + rand() * 4, 4 + rand() * 8, rand() * Math.PI, 0, Math.PI * 2)
      c.fill()
    }
  }
  for (const dir of [-1, 0, 1]) fork(256, 443, 118, dir * .55, 4)
  const map = texture(c)
  const m = new MeshStandardMaterial({
    map, alphaTest: .48, roughness: .82, side: DoubleSide,
  })
  m.userData = { organic: true, finish: 'crown' }
  return m
}

function avenue(scene: Group, rand: Random) {
  const branch = paint(0x45372a, .82)
  const crown = leaves(rand)
  const plane = new PlaneGeometry()
  return (x: number, y: number, z: number, h: number) => {
    rod(scene, branch, x, y, z, x, y + .81 * h, z, .18, 7)
    for (let i = 0; i < 12; i++) {
      const angle = 2.4 * i
      const reach = (1 - i / 15) * h * (.175+.107*rand())
      const px = x + reach * Math.cos(angle)
      const pz = z + reach * Math.sin(angle)
      const py = y + h * (.5 + .032 * i)
      rod(scene, branch, x, py - .17 * h, z, px, py, pz, .069, 5)
      for (let j = 0; j < 5; j++) {
        const mesh = new Mesh(plane, crown)
        const s = (.19 + rand() * .23) * h
        mesh.position.set(px, py + .074 * h, pz)
        mesh.rotation.set(rand() * 1.6 - .8, j * .79 + angle, rand() * 2 - 1)
        mesh.scale.set(s, s, 1)
        scene.add(mesh)
      }
    }
  }
}

function distribution(scene: Group, x: number, rand: Random) {
  const pole = paint(0x958f81, .89)
  const insulator = paint(0xc1c2af, .4)
  const arm = paint(0x767775, .45, .45)
  const line = paint(0x222425, .55)
  const transformer = paint(0x848888, .56, .5)
  const rungs = [.1, -.1]
  const circuits = [
    [-1.24, .19, .014], [.12, .19, .013], [1.24, .19, .014],
    [-.82, -2.49, .035], [-.54, -2.5, .019], [.92, -2.53, .025],
    [.52, -3.58, .029], [.32, -4.18, .031], [.48, -4.46, .017],
  ]
  let last: { z: number, h: number } | undefined
  for (let z = -108; z < 130; z += 22 + rand() * 6) {
    const h = 5.4 + rand() * 1.7
    const near = Math.abs(z) < 82
    rod(scene, pole, x, -7.5, z, x, h + .4, z, .148, 9)
    box(scene, arm, x, h, z + .16, 2.84, .12, .09)
    box(scene, arm, x, h - 2.69, z + .17, 2.17, .1, .1)
    box(scene, arm, x + .29, h - 4.18, z + .19, 1.15, .1, .09)
    for (const s of [-1, 1]) {
      rod(scene, arm, x, h - 1, z + .16, x + s * 1.16, h, z + .16, .035, 5)
      if (!near || rand() < .27) continue
      const tx = x + s * .63
      rod(scene, transformer, tx, h - 2.61, z, tx, h - 1.54, z, .36, 10)
      rod(scene, arm, tx, h - 1.55, z, tx, h - 1.45, z, .39, 10)
      for (const a of [-1, 1]) {
        const dx = a * .16
        rod(scene, insulator, tx + dx, h - 1.5, z, tx + dx, h - 1.27, z, .061, 6)
        rod(scene, line, tx + dx, h - 1.27, z, tx + dx * 2, h, z + .16, .017, 5)
      }
    }
    if (near) {
      box(scene, transformer, x, h - 3.48, z + .27, .57, .53, .29)
      for (let i = 0; i < 13; i++) {
        box(scene, arm, x + rungs[i % 2] * 2, h - 5.2 + .36 * i, z, .29, .033, .034)
      }
      for (let i = 0; i < 8; i++) {
        rod(scene, arm, x, h - i * .76, z, x, h - i * .76 + .07, z, .17)
      }
    }
    for (const [offset, dy, radius] of circuits) {
      const cx = x + offset
      if (dy > -3) rod(scene, insulator, cx, h + dy - .23, z + .16, cx, h + dy, z + .16, .062)
      if (!last) continue
      const sag = .28 + radius * 11 + rand() * .18
      const steps = near ? 7 : 4
      const height = (t: number) => last!.h + (h - last!.h) * t + dy - sag * 4 * t * (1 - t)
      const span = z - last.z
      for (let j = 0; j < steps; j++) {
        const a = j / steps
        const b = (j + 1) / steps
        rod(scene, line, cx, height(a), last.z + a * span + .16,
          cx, height(b), last.z + b * span + .16, radius, 4)
      }
    }
    last = { z, h }
  }
}

function viaduct(scene: Group, x: number) {
  const cast = concrete('concrete_floor_worn_001', 0xa6a3a0, .84, .4)
  const iron = paint(0x63635e, .55, .32)
  const dark = paint(0x47433d, .88)
  const cap = paint(0xaca9a1, .82)
  const signal = label(256, 128, c => {
    c.fillStyle = '#d7d4c0'
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = '#292624'
    c.font = '800 101px sans-serif'
    c.fillText('1 5', 81, 96)
    c.fillRect(14, 22, 17, 81)
    c.fillRect(41, 22, 11, 81)
  })
  const edge = Math.sign(x)
  const inner = x - edge * .18
  box(scene, dark, x, -1.14, 0, .24, 2.2, 360)
  box(scene, cast, x - edge * .28, -1.965, 0, .39, .57, 360)
  for (let z = -178.5; z < 180; z += 3) {
    box(scene, cast, x, -1.13, z, .3, 2.24, 2.983)
    box(scene, cap, x, 0, z, .346, .099, 2.985)
    if (Math.abs(z) > 84) continue
    for (const y of [-.8, -.98]) rod(scene, dark, inner, y, z - 1.5, inner, y, z + 1.5, .04)
    box(scene, iron, x - edge * .22, -.88, z, .09, .42, .088)
    if ((z - 1.5) % 24 === 0) {
      box(scene, iron, x - edge * .2, -.49, z, .09, .38, .55)
      box(scene, signal, x - edge * .252, -.49, z, .51, .31, .01, 0, -edge * Math.PI / 2)
    }
  }
}

// The pointed orange entrance of the Junjo shopping street, beyond the
// north exit. The lettering, backboard and the arch have separate depths.
function shoppingStreet(scene: Group) {
  const g = new Group()
  scene.add(g)
  g.position.set(29, .12, -3.18)
  g.rotation.y = -Math.PI / 2
  const rust = paint(0xb54b28, .63, .23)
  const steel = paint(0x563a32, .61, .45)
  const ivory = paint(0xe7daba, .73)
  const glow = paint(0xffebc1, .46, .06, .88)
  const ribbon = new Shape()
  ribbon.moveTo(-3.46, .01)
  ribbon.quadraticCurveTo(-2.84, 1.93, 0, 3.05)
  ribbon.quadraticCurveTo(2.84, 1.93, 3.46, .01)
  ribbon.lineTo(3, .01)
  ribbon.quadraticCurveTo(2.26, 1.73, 0, 2.67)
  ribbon.quadraticCurveTo(-2.26, 1.73, -3, .01)
  ribbon.closePath()
  const arch = new Mesh(new ExtrudeGeometry(ribbon, {
    bevelSize: .033, bevelThickness: .03, bevelSegments: 1, depth: .75,
  }), rust)
  g.add(arch)
  const panel = new Shape()
  panel.moveTo(-3.1, .29)
  panel.lineTo(-2.91, .6)
  panel.quadraticCurveTo(-1.17, 2.24, 0, 2.58)
  panel.quadraticCurveTo(1.17, 2.24, 2.91, .6)
  panel.lineTo(3.1, .29)
  panel.closePath()
  const board = new Mesh(new ExtrudeGeometry(panel, { depth: .42, bevelEnabled: false }), ivory)
  board.position.z = .15
  g.add(board)
  for (const side of [-1, 1]) {
    rod(g, steel, side * 3.92, -7.62, .29, side * 3.92, .72, .29, .158, 12)
    box(g, rust, side * 3.92, .71, .33, .72, 2.15, .82)
    box(g, rust, side * 3.44, .82, .29, .64, .88, .57)
    for (const x of [side * .57, side * 1.77]) {
      box(g, steel, x, .252, .34, .42, .09, .39)
      box(g, glow, x, .146, .34, .31, .22, .31)
    }
  }
  rod(g, steel, -3.92, -.74, .28, 3.92, -.74, .28, .041)
  function letters(text: string, color: string, width: number, height: number, y: number) {
    const material = label(1024, 224, c => {
      c.font = '900 200px "Yu Mincho", "Meiryo", serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const dx = 1024 / text.length
      for (let i = 0; i < text.length; i++) {
        c.fillStyle = '#564739'
        c.fillText(text[i], dx * (i + .5) + 6, 135, dx * .9)
        c.fillStyle = color
        c.fillText(text[i], dx * (i + .5), 119, dx * .9)
      }
    }, .13)
    material.alphaTest = .42
    const mesh = new Mesh(new PlaneGeometry(width, height), material)
    mesh.position.set(0, y, .62)
    g.add(mesh)
  }
  letters('高円寺', '#cb501f', 2.14, .76, 1.67)
  letters('純情商店街', '#0085a8', 4.57, .82, .82)
}

export function streets(scene: Group, rand: Random) {
  const asphalt = concrete('asphalt_02', 0x8b8884, .86, .4)
  const curb = paint(0xb7b4ae, .81)
  const ivory = paint(0xd8d5c3, .8)
  const chrome = paint(0x9c9e9d, .45, .52)
  const lamp = paint(0xffecd5, .47, 0, 1.21)
  const tree = avenue(scene, rand)
  paving(scene, asphalt, 0, 0, 516, 530, 5, -7.5)
  for (const side of [1, -1]) {
    const outer = side === 1 ? 8.5 : -16
    const center = outer + side * 5.45
    viaduct(scene, outer)
    distribution(scene, outer + side * 2, rand)
    for (const lane of [-1, 1]) {
      box(scene, curb, center + lane * 4.1, -7.443, 0, 1.44, .14, 278)
      box(scene, ivory, center + lane * 3.05, -7.485, 0, .132, .02, 278)
    }
    for (let z = -117; z < 120; z += 9) box(scene, ivory, center, -7.48, z, .14, .025, 4.43)
    for (const z of [-50, -11, 39]) {
      for (let i = -4; i <= 4; i++) {
        box(scene, ivory, center + i * .7, -7.463, z, .37, .019, 2.94)
      }
    }
    for (let z = -85; z < 96; z += 16.5) {
      const px = center + side * 3.76
      rod(scene, chrome, px, -7.5, z, px, -.41, z, .081)
      rod(scene, chrome, px, -.53, z, px - side * 1.46, -.04, z, .055)
      box(scene, chrome, px - side * 1.49, -.08, z, .74, .16, .37)
      box(scene, lamp, px - side * 1.49, -.17, z, .625, .068, .33)
      tree(px, -7.36, z + 5.4, 6.61 + rand() * 3.14)
    }
  }
  shoppingStreet(scene)
  for (const [x, z] of [[21, 4.35], [22, -9.83], [25, -10.4], [26, 3.95]]) {
    tree(x, -7.5, z, 8.9 + rand() * 2.34)
  }
}
