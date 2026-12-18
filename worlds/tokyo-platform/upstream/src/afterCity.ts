import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Group, Mesh, MeshStandardMaterial, Shape, Vector3,
} from 'three'
import { box, paint, random, rod } from './parts'
import { woodland } from './wildTrees'

type Grove = ReturnType<typeof woodland>
type Rng = () => number
const concrete = paint(0x716b5e, .91, .06)
const iron = paint(0x4b3426, .76, .52)
const voidWall = paint(0x292821, .93, .03)

// The original buildings are hollow: individual wall bays, a rear plane and
// a roof. Add depth behind torn panels to retain the silhouettes of rooms.
function brokenBay(wall: Mesh, rand: Rng, open: boolean) {
  const w = wall.scale.x, h = wall.scale.y
  const recess = new Group()
  recess.position.copy(wall.position)
  recess.quaternion.copy(wall.quaternion)
  wall.parent!.add(recess)
  wall.visible = false
  box(recess, voidWall, 0, 0, -1.61, w, h, .17)
  box(recess, concrete, 0, -h / 2 + .11, -.78, w, .22, 1.72)
  for (const sign of [-1, 1]) {
    box(recess, voidWall, sign * (w * .5 - .09), 0, -.88, .16, h, 1.48)
    if (!open || rand() < .58) box(recess, concrete, sign * (w * .5 - .09), 0, -.09, .18, h, .26)
  }
  const remains = open ? .12 : .38
  const vertices: number[] = [], index: number[] = []
  for (let i = 0; i <= 10; i++) {
    const x = (i / 10 - .5) * w
    const top = h * (-.42 + rand() * remains + .064 * Math.abs(i - 5))
    vertices.push(x, -.49 * h, 0, x, top, -.08 * rand())
    if (i) index.push(i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2 - 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  recess.add(new Mesh(geometry, concrete))
  if (!open) {
    box(recess, iron, 0, h * .31, -.05, w, .094, .11)
    box(recess, iron, rand() - .5, .12, -.06, .08, h * .68, .08, -.19, 0, rand() * .27)
  }
  for (let i = 0; i < 3; i++) {
    const x = (rand() - .5) * w
    rod(recess, iron, x, -.38 * h, -.072, x + rand() * .37, -.51 + rand() * 1.16, .33 * rand(), .019, 4)
  }
}

function cutRoof(g: Group, w: number, d: number, h: number, side: number, gap: number, depth: number, rand: Rng) {
  const edge = w * .5, corner = (edge - gap) * side
  const shape = new Shape().moveTo(-edge * side, 0).lineTo(corner, 0)
  for (let i = 1; i <= 12; i++) {
    const step = i / 12
    const x = corner + side * (gap * step + (rand() - .5) * .51)
    const y = depth * (.53 * Math.sqrt(step) + .47 * step) + rand() * .37
    shape.lineTo(x, y)
    if (i % 2 === 1) {
      rod(g, iron, x, h, -y - .42, x + .04, h + rand() * .5 - .3, -y + .54, .022, 4)
    }
  }
  shape.lineTo(edge * side, depth + .41).lineTo(edge * side, d).lineTo(-edge * side, d).closePath()
  const slab = new Mesh(new ExtrudeGeometry(shape, { depth: .24, bevelEnabled: false }), concrete)
  slab.rotation.x = -Math.PI / 2
  slab.position.y = h - .13
  g.add(slab)
  box(g, concrete, corner, h - 1.38, -.066, .22, 2.79, .28)
  box(g, concrete, edge * side, h - 1.35, -depth, .29, 2.84, .33)
  for (let i = 0; i < 4; i++) {
    const x = corner + rand() * .15
    rod(g, iron, x, h - .05, -.04, x + rand() * .28, h + .32 + rand() * .75, -.16, .02, 4)
  }
}

function reclaim(g: Group, grove: Grove, rand: Rng) {
  const rear = g.children[0]
  if (!(rear instanceof Mesh) || !rear.material.metalnessMap || Math.abs(rear.rotation.y - Math.PI) > .01) return
  const w = rear.scale.x, h = rear.scale.y, d = -rear.position.z
  const near = Math.abs(g.position.x) < 38
  const old = [...g.children].filter((m): m is Mesh => m instanceof Mesh)
  const front = old.find(m => m.material === rear.material && Math.abs(m.position.z) < .001 && m !== rear)
  if (!front || d < 7) return
  const floor = front.scale.y
  const side = rand() < .5 ? -1 : 1
  const missing = front.scale.x * (w > 9 && rand() < .4 ? 2 : 1)
  const depth = d / Math.round(d / 3.43)
  const broken = rand() < .46
  const z = g.position.z
  const sunGap = g.position.x > 0 && z > -55 && z < -9
  const outage = rand() < .76
  for (const m of old) {
    const {x, y, z: localZ} = m.position
    if (m === rear) continue
    const byCorner = side * x > w / 2 - missing - .04 && localZ > -depth - .02
    if (m.material === rear.material) {
      if (broken && byCorner && y > h - floor) {
        brokenBay(m, rand, true)
      } else if (near && y > 4 && Math.abs(x) <= w / 2 && rand() < .13) {
        brokenBay(m, rand, false)
      }
      continue
    }
    if (broken && (y >= h || (y > h - floor && byCorner))) {
      m.visible = false
      continue
    }
    // Lose the printed face first, leaving the corroded steel lightbox.
    if (outage && m.material instanceof MeshStandardMaterial && m.material.polygonOffset && m.material.map && m.geometry.type === 'PlaneGeometry') {
      m.visible = false
    }
    if (broken && y + m.scale.y / 2 >= h && byCorner && m.scale.y > floor + .2) {
      const cut = Math.min(floor, m.scale.y - .13)
      m.scale.y -= cut
      m.position.y -= cut * .5
    }
  }
  if (broken) cutRoof(g, w, d, h, side, missing, depth, rand)

  // Vegetation roots in the roof slab and spreads down the rain paths.
  const roof = h + g.position.y
  const world = (x: number, y: number, localZ: number) =>
    new Vector3(x, y, localZ).applyQuaternion(g.quaternion).add(g.position)
  if (rand() < (near ? .73 : .42)) {
    const point = world(-side * w * .27, h + .07, -d * .39)
    const height = sunGap ? 1.1 + rand() * 1.2 : 2.2 + rand() * 4.35
    grove.tree(point.x, point.y, point.z, height, true)
  }
  if (!near) return
  for (let i = 0; i < 8; i++) {
    const x = (rand() - .5) * (w - .36)
    const lost = broken && side * x > w / 2 - missing
    const top = lost ? h - floor + .15 : h + .34
    const size = .72 + rand() * 1.29
    const p = world(x, top, -.17)
    grove.cluster(p, size, false, 6)
    if (i % 2 === 0) continue
    const count = Math.floor(3 + 6 * rand())
    const mouth = world(x, top, .35)
    const tendril = [p, mouth.clone()]
    for (let j = 0; j < count; j++) {
      mouth.x -= Math.sign(g.position.x) * .071
      mouth.y = Math.min(roof + .33, mouth.y) - .52
      mouth.z += rand() * .37 - .185
      tendril.push(mouth.clone())
      grove.cluster(mouth, size * (1 - .69 * j / count), false, 4, 1.72)
    }
    grove.vine(tendril)
  }
}

function concreteGarden(grove: Grove, rand: Rng) {
  for (const side of [1, -1]) {
    const x = side > 0 ? 8.51 : -16
    for (let j = 0; j < 2; j++) {
      for (let z = -86; z < 92; z += 4.3 + rand() * 6.7) {
        const offset = 1.57 + j * 3.95 + rand() * 1.93
        const gap = side > 0 && z < 3.5 && z > -13
        const height = gap ? 9.82 + rand() * 2.93 : 11.75 + rand() * 7.53
        grove.tree(x + side * offset, -7.5, z, height, j > 0 || Math.abs(z) > 56)
      }
    }
    // Small colonies along the expansion joints in the viaduct. Low plants
    // on the sun side preserve openings below the overhanging tree crowns.
    for (let z = -66; z < 66; z += 1.43 + rand() * 3.89) {
      const tall = rand() < .21 && !(side > 0 && z > -7 && z < 9)
      const p = new Vector3(x, .04, z)
      if (tall) grove.tree(p.x, p.y, p.z, 1.86 + rand() * 2.89, true)
      for (let i = 0; i < 3; i++) {
        grove.cluster(p, .56 + rand() * 1.1, true, 6)
        p.z += .33 + rand() * .49
      }
      if (tall || rand() < .37) {
        p.x -= .21 * side
        grove.cluster(p, 1.27, true, 5, 1.65)
      }
    }
  }
}

export function afterCity(root: Group) {
  const forest = new Group()
  const grove = woodland(forest)
  const rand = random(991877)
  grove.trackTree(7.84, -.85, 1, 1)
  grove.trackTree(7.91, -12.84, 1.15, -1)
  for (const item of root.children) {
    if (item instanceof Group && item.position.y === -7.5 && Math.abs(item.position.x) > 17) {
      reclaim(item, grove, rand)
    }
  }
  concreteGarden(grove, rand)
  for (const [x, z, height] of [
    [7.5, -47.25, 8.56], [7.72, -28.08, 5.6], [7.89, 24.63, 8.92],
    [7.14, 41.45, 6.45], [-7.47, 11.52, 7.82], [-7.11, 34.05, 8.04],
    [2.6, -60.3, 12.04], [-3.27, -62.6, 9.34], [.35, -73, 15.5],
    [3.87, 58, 9.58], [-4.63, 63.2, 11.32], [.08, 70.1, 14.5],
  ]) grove.tree(x, -1.47, z, height)
  root.add(forest)
}
