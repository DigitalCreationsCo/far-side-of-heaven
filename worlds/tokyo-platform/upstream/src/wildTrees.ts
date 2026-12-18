import {
  BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector3,
} from 'three'
import { random } from './parts'

type Rng = () => number
type Context = CanvasRenderingContext2D
type Point = [number, number, number]
const tau = Math.PI * 2

function canvas(n: number) {
  const c = document.createElement('canvas')
  c.width = c.height = n
  return c.getContext('2d')!
}

function bark() {
  const c = canvas(512)
  const rand = random(4432)
  c.fillStyle = '#534538'
  c.fillRect(0, 0, 512, 512)
  // Two scales of elongated fissures. Periodic drift avoids a ring at the seam.
  for (let i = 0; i < 440; i++) {
    const x = rand() * 512
    const shift = rand() * tau
    const w = 1 + 22 * rand() ** 3
    const length = 12 + rand() * 145
    const y = rand() * 512
    const tone = rand() < .48 ? '#231d13' : '#9e9071'
    c.globalAlpha = .14 + rand() * .39
    for (let j = 0; j < length; j += 2) {
      const yy = (y + j) % 512
      const xx = x + Math.sin(yy * tau / 128 + shift) * 4 + 7 * Math.sin(yy * tau / 512)
      const r = w * Math.sin(j * Math.PI / length) * .5 + rand() * 2
      c.fillStyle = tone
      c.fillRect(xx - r, yy, 2 * r, 3)
      c.fillStyle = '#271e13'
      c.fillRect(xx - r, yy, 1.1, 2.2)
    }
  }
  for (let i = 0; i < 570; i++) {
    const x = rand() * 512, y = rand() * 512
    c.globalAlpha = rand() * .43 + .1
    c.fillStyle = rand() < .66 ? '#838554' : '#bbbd9b'
    for (let j = 0; j < 16; j++) c.fillRect(x + rand() * 10, y + rand() * 13, 1 + rand() * 3, 2)
  }
  const map = new CanvasTexture(c.canvas)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 4
  const m = new MeshStandardMaterial({ map, roughness: .91 })
  m.userData.organic = true
  return m
}

// A spray has visible petioles, bifurcating twigs and two-tone blades.
// Its origin is on the lower edge, where the 3D twig terminates.
function spray(c: Context, rand: Rng, variant: number) {
  const hue = [85, 77, 97, 81][variant]
  function leaf(x: number, y: number, angle: number, h: number) {
    const w = h * (.135 + .24 * rand())
    const tilt = rand() * .67 - .33
    const lum = 22 + 21 * rand() + 7 * (1 - y / 768)
    const tone = hue + rand() * 19 - 8
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.strokeStyle = '#524a21'
    c.lineWidth = 1.5
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(w * tilt, -.24 * h)
    c.stroke()
    c.translate(w * tilt, -.21 * h)
    for (const side of [-1, 1]) {
      c.fillStyle = `hsl(${tone + side * 3},${42 + rand() * 23}%,${lum + side * 4}%)`
      c.beginPath()
      c.moveTo(-side * .65, 0)
      c.bezierCurveTo(side * w, -.13 * h, side * w + tilt * w, -.55 * h, tilt * w, -h)
      c.quadraticCurveTo(w * tilt * .18 - side, -.6 * h, -side * .65, 0)
      c.fill()
    }
    c.restore()
  }
  function twig(x: number, y: number, a: number, length: number, rank: number) {
    c.strokeStyle = rank > 1 ? '#443620' : '#66552b'
    c.lineWidth = 1.2 + rank * rank * .64
    const dx = Math.sin(a) * length, dy = -Math.cos(a) * length
    const bent = (rand() - .5) * .17
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + .5 * dx + bent * dy, y + .5 * dy - bent * dx, x + dx, y + dy)
    c.stroke()
    if (rank === 0) {
      for (let i = 0; i < 7; i++) {
        const t = .14 + .134 * i
        const bend = 2 * (1 - t) * t * bent
        const ax = x + dx * t + bend * dy, ay = y + dy * t - bend * dx
        leaf(ax, ay, a + (i % 2 ? -1 : 1) * (.48 + rand() * .98), 19 + rand() * 23)
      }
      leaf(x + dx, y + dy, a, 25 + rand() * 23)
      return
    }
    const count = rank === 1 ? 5 : 3
    for (let i = 0; i < count; i++) {
      const t = (i + 1.7) / (count + .7)
      const spread = i === count - 1 ? rand() * .47 - .235
        : (i % 2 ? -1 : 1) * (.46 + rand() * .68)
      const bend = 2 * (1 - t) * t * bent
      twig(x + dx * t + bend * dy, y + dy * t - bend * dx,
        a * .87 + spread, length * (.55 + rand() * .21), rank - 1)
    }
  }
  c.lineCap = 'round'
  for (const side of [-1, 1, 0]) {
    twig(384, 760, side * (.61 + rand() * .26) + (variant - 1.5) * .084,
      side === 0 ? 239 : 192, 3)
  }
}

function leaves() {
  const c = canvas(1536)
  const rand = random(21621)
  for (let i = 0; i < 4; i++) {
    c.save()
    c.translate((i % 2) * 768, (i >> 1) * 768)
    c.beginPath()
    c.rect(5, 5, 758, 758)
    c.clip()
    spray(c, rand, i)
    c.restore()
  }
  const map = new CanvasTexture(c.canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const m = new MeshStandardMaterial({
    map, vertexColors: true, side: DoubleSide, alphaTest: .31, roughness: .83,
  })
  m.userData = { organic: true, sway: true, finish: 'crown' }
  return m
}

function attribute(geometry: BufferGeometry, key: string, data: number[], channels = 3) {
  geometry.setAttribute(key, new Float32BufferAttribute(data, channels))
}

// Slightly folded sprays catch light on different surfaces and break up the
// silhouettes. Less detail is required on the far side of the viaduct.
function fan(variant: number, near: boolean) {
  const g = new BufferGeometry()
  const positions: number[] = [], uv: number[] = [], colors: number[] = [], index: number[] = []
  const n = near ? 2 : 1
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const u = i / n, v = j / n
      const x = u - .5
      positions.push(x, v, near ? x * x * .44 - v * v * .21 : 0)
      uv.push((u + variant % 2) / 2, (v + 1 - (variant >> 1)) / 2)
      const shade = .37 + .63 * v
      colors.push(shade, shade, shade)
      const k = j * (n + 1) + i
      if (i && j) index.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1)
    }
  }
  attribute(g, 'position', positions)
  attribute(g, 'uv', uv, 2)
  attribute(g, 'color', colors)
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function wood(path: Vector3[], base: number, tip: number, sides: number) {
  const g = new BufferGeometry()
  const points: number[] = [], uv: number[] = [], index: number[] = []
  let distance = 0
  const tangent = new Vector3(), radial = new Vector3(), cross = new Vector3()
  const normal = new Vector3(1, 0, 0)
  if (Math.abs(path[1].clone().sub(path[0]).normalize().x) > .85) normal.set(0, 0, 1)
  for (let j = 0; j < path.length; j++) {
    const t = j / (path.length - 1)
    const r = tip + (base - tip) * Math.pow(1 - t, 1.3)
    if (j > 0) distance += path[j].distanceTo(path[j - 1])
    tangent.subVectors(path[Math.min(j + 1, path.length - 1)], path[Math.max(j - 1, 0)]).normalize()
    cross.crossVectors(tangent, normal).normalize()
    normal.crossVectors(cross, tangent).normalize()
    for (let k = 0; k <= sides; k++) {
      const a = tau * k / sides
      const radius = r * (1 + .105 * Math.cos(5 * a + t * 1.86) + .087 * Math.sin(3 * a + t))
      radial.copy(path[j]).addScaledVector(normal, radius * Math.cos(a))
        .addScaledVector(cross, radius * Math.sin(a))
      points.push(radial.x, radial.y, radial.z)
      uv.push(k / sides, distance / (base * 4 + .75))
      if (k && j) {
        const i = j * (sides + 1) + k
        index.push(i - sides - 2, i - sides - 1, i, i - sides - 2, i, i - 1)
      }
    }
  }
  attribute(g, 'position', points)
  attribute(g, 'uv', uv, 2)
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export function woodland(group: Group) {
  const rand = random(62631)
  const barkMaterial = bark(), leafMaterial = leaves()
  const shapes = Array.from({length: 8}, (_, i) => fan(i % 4, i >= 4))
  const axis = new Vector3(0, 1, 0)
  const direction = new Vector3()
  const corner = new Vector3()
  const range = (a: number, b: number) => a + rand() * (b - a)

  function limb(points: Vector3[], base: number, tip: number, sides: number) {
    group.add(new Mesh(wood(points, base, tip, sides), barkMaterial))
  }

  // Allow overhanging foliage above the roof, never across the platform path.
  function reachesPlatform(m: Mesh) {
    if (Math.abs(m.position.x) > 4.3 + 1.6 * m.scale.y) return false
    m.updateMatrix()
    const points = m.geometry.attributes.position
    for (let j = 0; j < points.count; j++) {
      corner.fromBufferAttribute(points, j).applyMatrix4(m.matrix)
      if (Math.abs(corner.x) < 4.3 && corner.y < 4.34) return true
    }
    return false
  }

  function cluster(p: Vector3, size: number, near: boolean, count: number, drop = 0) {
    const start = rand() * tau
    for (let i = 0; i < count; i++) {
      const az = start + i * 2.4
      const angle = range(.14, 1.65) + drop
      const width = range(.69, 1.2) * size
      const g = shapes[(near ? 4 : 0) + Math.floor(rand() * 4)]
      const m = new Mesh(g, leafMaterial)
      direction.set(Math.sin(angle) * Math.cos(az), Math.cos(angle), Math.sin(angle) * Math.sin(az))
      m.quaternion.setFromUnitVectors(axis, direction)
      m.rotateY(range(-1.6, 1.6))
      m.position.copy(p)
      m.scale.set(width * range(.73, 1.31), width, width)
      if (!reachesPlatform(m)) group.add(m)
    }
  }

  function roots(origin: Vector3, scale: number) {
    for (let i = 0; i < 9; i++) {
      const a = i * tau / 9 + rand() * .24
      const points = [origin.clone().addScaledVector(axis, .82 * scale)]
      for (let step = 1; step <= 4; step++) {
        const r = step * .51 * scale
        const ang = a + rand() * .29
        points.push(new Vector3(origin.x + r * Math.cos(ang),
          origin.y + (.76 / step - step * .069) * scale, origin.z + r * Math.sin(ang)))
      }
      limb(points, .185 * scale, .01, 7)
    }
  }

  function branch(points: Point[], radius: number, size: number) {
    const path = points.map(v => new Vector3(...v))
    limb(path, radius, .025, 8)
    const tip = path[path.length - 1]
    cluster(tip, size, true, 7)
    for (let i = 0; i < 8; i++) {
      const az = i * 2.4 + rand() * .48
      const start = path[1 + i % (path.length - 1)]
      const reach = range(.35, .96) * size
      const middle = start.clone().add(new Vector3(.51 * reach * Math.sin(az), reach * range(-.19, .25),
        .51 * reach * Math.cos(az)))
      const end = start.clone().add(new Vector3(reach * Math.sin(az), reach * range(.19, .78), reach * Math.cos(az)))
      limb([start, middle, end], radius * .285, .008, 5)
      if (rand() < .94) cluster(end, size * range(.53, .9), true, 4)
    }
  }

  // A trunk bends toward the vacant track and splits where the messenger
  // wires pass through the fork. Fine lower branches frame the solar gap.
  function trackTree(x: number, z: number, scale: number, dir: number) {
    const pt = (dx: number, h: number, dz: number): Point =>
      [x + dx * scale, -1.52 + h * scale, z + dz * scale * dir]
    const stem = [
      pt(0, -.12, 0), pt(.05, .19, .05), pt(.16, .78, .06), pt(-.03, 1.49, -.16),
      pt(-.49, 2.6, -.81), pt(-.61, 3.44, -1.24), pt(-.43, 4.22, -1.53),
      pt(-.27, 4.94, -1.57), pt(-.34, 5.52, -1.14), pt(-.78, 6.44, -.81),
      pt(-.66, 7.44, -.67), pt(-.16, 8.21, -.93), pt(-.47, 9.03, -.55),
    ]
    const path = stem.map(v => new Vector3(...v))
    limb(path, .485 * scale, .07, 15)
    roots(path[0], scale)
    branch([stem[5], pt(-1.32, 4.15, -1.1), pt(-2.02, 4.55, -.71),
      pt(-2.28, 4.73, -.15), pt(-2.39, 5.21, .32)], .206 * scale, 1.15 * scale)
    branch([stem[6], pt(.19, 4.52, -2.27), pt(.64, 4.75, -3.37),
      pt(.75, 5.53, -4.24)], .17 * scale, 1.7 * scale)
    branch([stem[7], pt(.46, 5.2, -1.93), pt(1.29, 5.09, -2.66),
      pt(2.29, 5.81, -3.27)], .149 * scale, 1.42 * scale)
    branch([stem[7], pt(-1.14, 5.45, -2.36), pt(-1.88, 5.61, -3.47),
      pt(-2.42, 6.45, -3.82)], .163 * scale, 1.68 * scale)
    branch([stem[8], pt(-1.05, 5.73, -.04), pt(-1.84, 5.32, .72),
      pt(-2.06, 5.52, 1.63)], .143 * scale, 1.35 * scale)
    for (let i = 0; i < 6; i++) {
      const a = 2.4 * i
      const start = path[8 + i % 4]
      const arm = new Vector3(Math.cos(a) * scale, range(.18, .54) * scale, Math.sin(a) * scale)
      const j = start.clone().addScaledVector(arm, 1.39)
      const tip = start.clone().addScaledVector(arm, 2.69).addScaledVector(axis, scale)
      branch([start.toArray(), j.toArray(), tip.toArray()], .14 * scale, 1.85 * scale)
    }
    cluster(path[12], 1.91 * scale, true, 11)
    for (let i = 1; i < 5; i++) cluster(path[i], .56 * scale, true, 5)
  }

  function tree(x: number, y: number, z: number, height: number, sparse = false) {
    const stem: Vector3[] = []
    const slope = range(-.133, .133), wave = rand() * tau
    const radius = height * range(.017, .041)
    for (let i = 0; i <= 6; i++) {
      const t = i / 6
      stem.push(new Vector3(x + height * t * (slope + .053 * Math.sin(wave + i * 1.45)),
        y + height * t * .86, z + t * height * .079 * Math.cos(wave + i)))
    }
    limb(stem, radius, radius * .115, sparse ? 5 : 8)
    const boughs = sparse ? 7 : 13
    const w = range(.18, .33) * height
    for (let i = 0; i < boughs; i++) {
      const t = i / boughs
      const start = stem[2 + Math.floor(t * 4)]
      const angle = wave + i * 2.4
      const r = w * range(.71, 1.21) * (1 - t * .56)
      const end = start.clone().add(new Vector3(r * Math.cos(angle), height * range(.115, .235), r * Math.sin(angle)))
      const bend = start.clone().lerp(end, .55)
      bend.y -= .065 * height
      limb([start, bend, end], radius * (.51 - t * .23), radius * .053, sparse ? 4 : 5)
      cluster(end, height * range(.19, .29), false, sparse ? 5 : 7)
      if (!sparse && i % 2 === 0) cluster(bend, height * .19, false, 4)
    }
    cluster(stem[6], height * .257, false, 7)
  }

  function vine(points: Vector3[]) {
    limb(points, .051, .018, 5)
  }

  return { tree, trackTree, cluster, vine }
}
