import { Group } from 'three'
import { box, label, paint, rod, slab } from './parts'
import { face } from './railsArt'
import { buildGates } from './railsGates'
import { buildTrack } from './railsTrack'

const shell = paint(0x898a81, .65, .36)
const angleIron = paint(0x59554d, .72, .44)
const alloy = paint(0x85867e, .42, .64)
const pole = paint(0x858177, .84, .05)
const conductor = paint(0x302823, .46, .53)
const cable = paint(0x222421, .82, .14)
const enamel = paint(0xcac8ae, .29, .04)
const rust = paint(0x7b4530, .88, .25)
const dark = paint(0x1f201f, .72, .29)

function portal(g: Group, z: number, near: boolean) {
  // Open truss joining concrete poles above both tracks.
  for (const y of [5.62, 6.21]) {
    box(g, angleIron, 0, y, z, 16.12, .106, .292)
    if (!near) continue
    for (const sign of [-1, 1]) box(g, shell, 0, y, z + sign * .132, 16.12, .135, .034)
  }
  for (let i = 0; i < 26; i++) {
    const x = (i - 12.5) * .61
    box(g, alloy, x, 5.916, z, .058, .847, .22, 0, 0, i % 2 ? .802 : -.802)
    if (i % 2 === 0) box(g, shell, x - .305, 5.916, z, .069, .602, .252)
  }
  for (const side of [-1, 1]) {
    const x = 8.03 * side
    rod(g, pole, x, -1.55, z, x, 6.82, z, .147, 12)
    box(g, pole, x, -1.17, z, .438, .613, .484)
    box(g, angleIron, x, 5.924, z, .408, .723, .459)
    rod(g, angleIron, x, 4.32, z, 6.87 * side, 5.62, z, .054)
    for (const h of [5.15, 6.52]) rod(g, alloy, x, h, z, x, h + .062, z, .17, 12)
    box(g, shell, 7.341 * side, 6.562, z, 1.624, .108, .098)
    rod(g, alloy, x, 5.914, z, 6.651 * side, 6.562, z, .021)
    for (const lineX of [6.723, 7.58]) {
      const lx = lineX * side
      rod(g, enamel, lx, 6.6, z, lx, 6.843, z, .046)
      if (near) {
        for (const y of [6.664, 6.75, 6.8]) {
          rod(g, enamel, lx, y, z, lx, y + .033, z, .089, 9)
        }
      }
    }
    if (!near) continue
    box(g, rust, x, -.845, z, .342, .07, .344)
    for (const y of [-.62, 1.82, 3.45, 4.31]) {
      rod(g, angleIron, x, y, z, x, y + .052, z, .166, 12)
    }
    rod(g, dark, x - side * .164, -.86, z, x - side * .164, 4.312, z, .026)
    for (let k = 0; k < 15; k++) {
      const h = .853 + k * .303, outer = x + (k % 2 ? .284 : -.284)
      rod(g, angleIron, x, h, z, outer, h, z, .014)
      rod(g, angleIron, outer, h - .026, z, outer, h + .031, z, .022)
    }
    box(g, dark, x - side * .151, .198, z, .067, .831, .319)
    box(g, shell, x - side * .206, .205, z, .094, .807, .284)
    box(g, alloy, x - side * .228, .607, z, .183, .034, .376)
  }
}

function suspension(g: Group, x: number, side: number, z: number, near: boolean) {
  const mx = 8.03 * side
  rod(g, alloy, x, 5.028, z, x, 5.631, z, .028)
  rod(g, enamel, x, 5.152, z, x, 5.484, z, .054)
  if (near) {
    for (let i = 0; i < 5; i++) {
      const y = 5.172 + i * .065
      rod(g, enamel, x, y, z, x, y + .026, z, .105, 10)
    }
  }
  rod(g, alloy, mx, 4.42, z, x + side * .385, 4.13, z, .038)
  rod(g, alloy, mx, 3.3, z, x + side * .785, 4.2, z, .027)
  rod(g, angleIron, x + side * .422, 4.139, z, x, 4, z, .023)
  box(g, angleIron, x, 4.021, z, .074, .049, .116)
  if (near) {
    for (let i = 0; i < 4; i++) {
      const j = .244 + i * .073
      rod(g, enamel, mx - side * j, 4.42 - j * .171, z, mx - side * (j + .04),
        4.42 - (j + .04) * .171, z, .089)
    }
  }
}

// The wire touching the pantograph stays level and alternates sideways at
// successive portals. Hangers follow the sag of the upper messenger wire.
function span(g: Group, x: number, to: number, side: number, z: number) {
  rod(g, conductor, x, 4, z, to, 4, z + 30, .012, 6)
  const sag = (s: number) => 4 * s * (1 - s)
  for (let i = 0; i < 6; i++) {
    const s = i / 6, t = (i + 1) / 6
    const x1 = x + (to - x) * s, x2 = x + (to - x) * t
    const y1 = 5.04 - .53 * sag(s), y2 = 5.04 - .53 * sag(t)
    const z1 = z + i * 5, z2 = z1 + 5
    rod(g, conductor, x1, y1, z1, x2, y2, z2, .018, 6)
    if (i) rod(g, conductor, x1, 4, z1, x1, y1, z1, .008, 4)
    for (const lx of [6.723, 7.58]) {
      rod(g, cable, side * lx, 6.85 - .417 * sag(s), z1, side * lx, 6.85 - .417 * sag(t), z2, .023, 6)
    }
    const u = 8.178 * side
    rod(g, cable, u, 3.473 - .369 * sag(s), z1, u, 3.473 - .369 * sag(t), z2, .019, 6)
  }
}

const signals = [
  [4.086, -57, 1, 2, 4], [-4.086, 57, -1, 0, 3],
  [7.901, 75, -1, 0, 12], [-7.901, -75, 1, 0, 10],
  [4.086, -142, 1, 0, 9], [-4.086, 142, -1, 0, 7],
]

function signal(group: Group, plates: ReturnType<typeof label>, index: number) {
  const [x, z, toward, on] = signals[index]
  const g = new Group()
  group.add(g)
  g.position.set(x, 0, z)
  g.rotation.y = toward > 0 ? 0 : Math.PI
  const lamps = [
    paint(0xff2411, .2, .08, 10),
    paint(0xffac17, .2, .08, 8),
    paint(0x2ff2a3, .2, .08, 6),
  ]
  const unlit = paint(0x151c1d, .17, .36)
  box(g, pole, 0, -1.147, 0, .528, .672, .537)
  rod(g, shell, 0, -.992, 0, 0, 2.702, 0, .084, 12)
  rod(g, dark, -.09, -1.24, 0, -.09, 2.417, 0, .025)
  for (const y of [-.62, .521, 1.42, 2.491]) {
    rod(g, angleIron, 0, y, 0, 0, y + .065, 0, .143)
  }
  for (const s of [-1, 1]) {
    box(g, alloy, .204 * s, .751, -.297, .052, 3.339, .053)
    for (const y of [.362, 1.937]) {
      rod(g, angleIron, 0, y, 0, .204 * s, y, -.297, .026)
    }
  }
  for (let i = 0; i < 12; i++) {
    const h = -.756 + i * .279
    rod(g, angleIron, -.204, h, -.297, .204, h, -.297, .017)
  }

  slab(g, dark, 0, 2.235, .239, .566, 1.256, .361, .18)
  for (let i = 0; i < 3; i++) {
    const y = 1.878 + i * .356
    rod(g, shell, 0, y, .405, 0, y, .452, .161, 20)
    rod(g, dark, 0, y, .446, 0, y, .478, .146, 20)
    rod(g, i === on ? lamps[i] : unlit, 0, y, .469, 0, y, .487, .109, 20)
    for (let j = -3; j <= 3; j++) {
      const theta = j * .368
      box(g, dark, Math.sin(theta) * .161, y + Math.cos(theta) * .156, .569,
        .064, .013, .28, 0, 0, -theta)
    }
  }
  box(g, dark, 0, 1.416, .101, .309, .251, .053)
  face(g, plates, 0, 1.416, .129, .303, .247, index, signals.length, 1)
}

export function buildRails(scene: Group) {
  buildGates(scene)
  buildTrack(scene)
  for (let i = -6; i <= 6; i++) {
    const z = 30 * i
    const near = Math.abs(z) < 80
    portal(scene, z, near)
    for (const side of [-1, 1]) {
      const offset = i % 2 ? .152 : -.152
      const x = 5.99 * side + offset
      suspension(scene, x, side, z, near)
      if (i < 6) span(scene, x, x - 2 * offset, side, z)
    }
  }
  const plates = label(192 * signals.length, 156, ctx => {
    ctx.fillStyle = '#21231f'
    ctx.fillRect(0, 0, 192 * signals.length, 156)
    ctx.fillStyle = '#e5e3d3'
    ctx.font = 'bold 112px Arial'
    ctx.textAlign = 'center'
    signals.forEach((s, i) => ctx.fillText(String(s[4]), 96 + 192 * i, 120))
  })
  signals.forEach((_, i) => signal(scene, plates, i))
}
