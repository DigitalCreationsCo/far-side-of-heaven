import {
  Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  PlaneGeometry, Shape, ShapeGeometry,
} from 'three'
import { box, label, paint, random, rod, slab } from './parts'
import { group, sheet, txt } from './stationArt'

const scale = paint(0x5d3426, .83, .2)
const iron = paint(0x342421, .83, .2)
const rust = paint(0x8b4b2b, .83, .2)
const seam = paint(0x231f1d, .83, .2)
const chalk = paint(0xb4a286, .83, .2)
const steel = paint(0x877864, .65, .38)
const seat = paint(0x5e453b, .91, 0)
const broken = new MeshStandardMaterial({
  color: 0x48615a, roughness: .23, metalness: .32, side: DoubleSide,
  transparent: true, opacity: .67, depthWrite: false, forceSinglePass: true,
})
const skin = new MeshStandardMaterial({
  roughness: .83, metalness: .27, side: DoubleSide, vertexColors: true,
})

type Dice = () => number

// Roll the roof over the ribs. On the side sheets, corrosion spreads in
// vertical runs beneath failed seams. Areas eaten through are real holes.
function plate(g: Group, dice: Dice, x: number, y: number, z: number,
  w: number, h: number, damage: number, roof = false) {
  const nx = Math.max(3, Math.ceil(w * 10)), ny = Math.max(3, Math.ceil(h * 12))
  const geo = new PlaneGeometry(w, h, nx, ny)
  const pos = geo.attributes.position
  const erosion = new Float32Array(pos.count)
  const rgb = new Float32Array(pos.count * 3)
  const pits = Array.from({length: Math.ceil(w * h * 2.5 + damage)}, () => ({
    x: w * (dice() - .5), y: h * (dice() - .5),
    width: .06 + dice() ** 2 * .48, height: .11 + dice() * .39,
  }))
  const col = new Color()
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i)
    const u = i % (nx + 1), v = Math.floor(i / (nx + 1))
    let oxide = .065 + .18 * damage + dice() * .19
    for (const pit of pits) {
      const dx = (px - pit.x) / pit.width
      const dy = (py - pit.y) / pit.height
      oxide += Math.max(0, 1 - dx * dx - dy * dy) * (.5 + damage * .59)
    }
    const border = u === 0 || v === 0 || u === nx || v === ny
    if (border) oxide += dice() * .24
    erosion[i] = oxide
    const depth = roof ? .206 * (1 - (px / 1.42) ** 6) : 0
    const curl = Math.min(.13, .013 + oxide ** 4 * .05)
    const jitter = border ? .009 : .051
    pos.setXYZ(i, px + (dice() - .5) * jitter, py + (dice() - .5) * jitter,
      depth + (dice() - .52) * curl)
    const stripe = !roof && (Math.abs(y + py - .445) < .13 || Math.abs(y + py - 2.323) < .039)
    col.set(stripe ? 0xe78728 : roof ? 0xb5b8ab : 0xede6c9)
    col.lerp(rust.color, Math.min(1, oxide ** 2.2 * 1.29))
    col.lerp(iron.color, Math.min(1, Math.max(0, oxide - .71) * 2.25))
    col.multiplyScalar(.74 + dice() * .36).toArray(rgb, i * 3)
  }
  const source = geo.index!
  const keep: number[] = []
  for (let i = 0; i < source.count; i += 3) {
    const a = source.getX(i), b = source.getX(i + 1), c = source.getX(i + 2)
    if (erosion[a] + erosion[b] + erosion[c] < 3.28 - .77 * damage) keep.push(a, b, c)
  }
  geo.setIndex(keep)
  geo.setAttribute('color', new Float32BufferAttribute(rgb, 3))
  geo.computeVertexNormals()
  const m = new Mesh(geo, skin)
  m.position.set(x, y, z)
  if (roof) m.rotation.x = -Math.PI / 2
  g.add(m)
  return m
}

// Thin irregular shards held in the channels. The clear centre is open,
// so the viewer can see across both window rows to the far platform.
function shards(g: Group, dice: Dice, x: number, y: number, z: number,
  w: number, h: number, glassLeft: number) {
  for (const d of [-1, 1]) {
    if (dice() > .41 + glassLeft) continue
    const shape = new Shape()
    shape.moveTo(-w / 2, 0)
    shape.lineTo(w / 2, 0)
    const count = Math.ceil(w * 14)
    for (let i = count; i >= 0; i--) {
      const u = i / count
      const depth = glassLeft * (.13 + (u - .5) ** 2 * 2.2) + .22 * dice() ** 3
      shape.lineTo((u - .5) * w, -d * h * Math.min(.463, depth))
    }
    shape.closePath()
    const m = new Mesh(new ShapeGeometry(shape), broken)
    m.position.set(x, y + d * h / 2, z)
    g.add(m)
  }
}

function underframe(g: Group, dice: Dice, car: number) {
  for (const side of [-1, 1]) {
    box(g, iron, side * 1.31, -.115, 0, .148, .229, 19.45)
    box(g, scale, side * 1.407, -.049, 0, .056, .074, 19.5)
    rod(g, seam, side * .937, -.202, -9.6, side * .937, -.202, 9.6, .053)
  }
  for (let i = -9; i <= 9; i++) {
    box(g, scale, 0, -.143, i, 2.623, .126, .117)
    if (car < 2 || dice() > .38) {
      box(g, paint(0x423c30, .91, 0), 0, -.052, i, 2.62, .092, .992)
    }
  }
  for (const base of [-6.65, 6.65]) {
    for (const t of [-1, 1]) {
      const z = base + t * .978
      rod(g, iron, -.883, -.695, z, .883, -.695, z, .096, 10)
      for (const d of [-1, 1]) {
        rod(g, scale, d * .498, -.695, z, d * .631, -.695, z, .41, 18)
        rod(g, iron, d * .632, -.695, z, d * .677, -.695, z, .303, 16)
        rod(g, rust, d * .79, -.695, z, d * .926, -.695, z, .137, 10)
        box(g, iron, d * .849, -.584, z, .197, .269, .351)
      }
    }
    for (const s of [-1, 1]) {
      box(g, scale, s * .878, -.531, base, .22, .238, 2.72)
      rod(g, iron, s * .78, -.54, base, s * .78, -.192, base, .233)
    }
  }
  for (let i = -3; i <= 3; i++) {
    const h = dice() * .138
    box(g, i % 2 ? iron : scale, 0, -.413 - h, i, 2.21, .405, .974, 0, 0, h - .05)
    for (let j = 0; j < 6; j++) box(g, seam, 1.102, -.456 + j * .043 - h, i, .023, .024, .766)
  }
}

function roof(g: Group, dice: Dice, car: number) {
  for (let i = -9; i <= 9; i++) {
    const fallen = car === 2 && i < -1
    if (fallen && dice() < .47) continue
    const support = group(g, 0, fallen ? .22 + dice() * .74 : 2.38, i)
    if (fallen) support.rotation.z = dice() * .48 - .24
    for (const d of [-1, 1]) {
      rod(support, scale, d * 1.411, 0, 0, d * 1.135, .145, 0, .044, 6)
      rod(support, iron, d * 1.135, .145, 0, d * .758, .201, 0, .042, 6)
    }
    box(support, scale, 0, .202, 0, 1.558, .073, .078)
  }
  for (const d of [-1, 1]) {
    if (car < 2) box(g, iron, d * .792, 2.526, 0, .085, .108, 19.5)
    rod(g, rust, d * 1.383, 2.381, car < 2 ? -9.7 : -.94, d * 1.383, 2.381, 9.732, .045)
  }
  for (let i = -6; i <= 6; i++) {
    if (car === 2 && i < 0) continue
    if ((car > 0 || i < 0) && dice() < .23 + .146 * car) continue
    plate(g, dice, 0, 2.412, i * 1.5, 2.844, 1.498, .45 + .2 * car, true)
  }
  if (car === 2) return
  const vents = group(g, 0, 2.582, 0)
  box(vents, iron, 0, .044, 0, 1.794, .123, 4.364)
  for (let i = -13; i <= 13; i++) {
    if (dice() > .79) continue
    box(vents, scale, 0, .158, i * .155, 1.822, .128, .046, dice() * .46)
  }
  if (car === 1) {
    box(g, seam, 0, 2.648, 5.34, 1.657, .092, 1.917)
    for (const d of [-1, 1]) {
      rod(g, iron, d * .246, 2.699, 5, d * .246, 3.06, 6.242, .041)
      rod(g, rust, d * .246, 3.06, 6.242, .426 + d * .246, 2.89, 5.088, .034)
    }
    rod(g, seam, -.271, 2.967, 5.04, 1.215, 2.785, 5.091, .034)
  }
}

function passengerBay(g: Group, dice: Dice, x: number, collapse: boolean, damage: number) {
  const upper = collapse ? .94 : 2.34
  // Seat pans survive long after the cloth and stuffing have gone.
  for (let i = -3; i <= 3; i++) {
    const cx = x + i * .439
    if (dice() > .78) continue
    const torn = dice() < .13 + damage * .4
    const chair = group(g, cx, torn ? .119 : .386, torn ? -.8 : -.367)
    if (torn) chair.rotation.set(-.31, .14, dice() - .52)
    box(chair, scale, 0, 0, 0, .425, .062, .526)
    if (dice() > .34) slab(chair, seat, 0, .071, 0, .409, .103, .479, .039)
    box(chair, seat, 0, .298, .213, .414, .536, .091, .11)
    if (i % 2 === 0 && !torn) box(g, iron, cx, .174, -.49, .054, .351, .044)
  }
  box(g, iron, x, .321, -.387, 3.201, .116, .203)
  box(g, scale, x, .692, 0, 3.11, .068, .077)
  for (const d of [-1, 1]) {
    const post = x + d * 1.487
    rod(g, steel, post, .323, -.571, post + (dice() - .5) * .182, upper, -.556, .023)
    box(g, iron, post, upper / 2, 0, .058, upper, .071)
  }
  if (collapse) return
  box(g, seam, x, 1.886, 0, 3.039, .061, .067)
  if (dice() > .19) {
    box(g, iron, x, 1.288, 0, .043, 1.149, .044, 0, 0, (dice() - .5) * .076)
    for (const d of [-1, 1]) {
      shards(g, dice, x + d * .746, 1.289, .003, 1.46, 1.149, dice() * .79)
    }
  }
  if (dice() > .4) {
    const sag = dice() ** 3 * .43
    rod(g, steel, x - 1.51, 1.016, .026, x + 1.51, 1.016 - sag, .026, .013)
  }
  // A few brittle straps still hang from the overhead grab rail.
  rod(g, scale, x - 1.63, 2.233, -.69, x + 1.63, 2.233, -.69, .027)
  for (const d of [-1, 1]) {
    rod(g, iron, x + d * 1.51, 2.225, -.69, x + d * 1.51, 2.392, -.048, .023)
  }
  for (let j = -3; j <= 3; j++) {
    if (dice() > .61) continue
    const px = x + j * .416
    const base = 1.845 + .095 * dice()
    box(g, chalk, px, (base + 2.24) * .5, -.69, .024, 2.24 - base, .012)
    if (dice() > .71) continue
    for (const s of [-1, 1]) {
      rod(g, steel, px, base, -.69, px + .065 * s, base - .109, -.69, .012, 5)
    }
    box(g, steel, px, base - .109, -.69, .132, .022, .019)
  }
}

function doorPair(g: Group, dice: Dice, x: number, collapse: boolean, damage: number) {
  for (const d of [-1, 1]) {
    box(g, scale, x + d * .686, 1.024, 0, .054, 2.043, .079)
    if (collapse || dice() < damage * .66) continue
    const stuck = dice()
    const jam = stuck < .31 ? .463 : stuck < .48 ? .166 : 0
    const leaf = group(g, x + d * (.33 + jam), .016, jam ? -.078 : .012)
    if (stuck > .66 && damage > .37) {
      leaf.rotation.x = -.14 - .39 * dice()
      leaf.rotation.z = d * .027
    }
    plate(leaf, dice, 0, .424, 0, .638, .808, damage)
    plate(leaf, dice, 0, 1.899, 0, .638, .189, damage)
    for (const dir of [-1, 1]) {
      const dx = dir * .268
      box(leaf, dir === d ? scale : iron, dx, 1.01, 0, .099, 2.008, .048)
      box(leaf, seam, dir * .315, 1.01, .018, .017, 2.008, .039)
    }
    for (const h of [.822, 1.81]) box(leaf, seam, 0, h, .006, .447, .057, .065)
    shards(leaf, dice, 0, 1.31, .007, .446, .983, .27 + dice() * .48)
    box(leaf, steel, d * .28, .898, .039, .023, .138, .012)
    box(leaf, iron, 0, .036, 0, .628, .061, .042)
  }
  box(g, iron, x, 2.045, 0, 1.442, .065, .09)
  box(g, steel, x, .011, .019, 1.418, .037, .116)
  if (!collapse) plate(g, dice, x, 2.214, .043, 1.334, .321, damage)
}

function sides(g: Group, dice: Dice, car: number) {
  const wear = [.35, .59, .85][car]
  for (const d of [-1, 1]) {
    const side = group(g, d * 1.421, 0, 0, d * Math.PI / 2)
    for (const x of [-5, 0, 5]) {
      const lost = car === 2 && x * d > 0
      passengerBay(side, dice, x, lost, wear)
      plate(side, dice, x, .338, .042, 3.596, .663, wear)
      if (!lost) {
        plate(side, dice, x, 2.136, .042, 3.592, .467, wear)
        for (const s of [-1, 1]) {
          plate(side, dice, x + s * 1.642, 1.294, .041, .287, 1.211, wear)
        }
      }
      // Ribbons of the outer skirt peel away from the sill.
      if (dice() < .72) {
        const flap = plate(side, dice, x - .44, .297, .064, 1.422, .098, wear)
        flap.rotation.set(.144, .066, -.225)
      }
    }
    for (const x of [-7.5, -2.5, 2.5, 7.5]) {
      const fallen = car === 2 && x * d > 0
      doorPair(side, dice, x, fallen, wear)
    }
    for (const end of [-1, 1]) {
      const cab = end === -d && car === 0
      const x = end * 8.977
      plate(side, dice, x, .361, .042, 1.538, .711, wear)
      if (car === 2 && end === d) continue
      for (const s of [-1, 1]) {
        const px = x + s * .592
        box(side, iron, px, 1.194, 0, .088, 2.358, .068)
        plate(side, dice, px, 1.347, .045, .325, 1.277, wear)
      }
      plate(side, dice, x, 2.168, .041, 1.536, .442, wear)
      shards(side, dice, x, 1.335, .003, .857, 1.251, cab ? .67 : .23)
      for (const y of [.718, 1.956]) box(side, seam, x, y, 0, .937, .061, .094)
      if (cab) box(side, steel, x + end * .542, 1.044, .073, .043, .23, .041)
    }
    for (let i = -9; i <= 9; i++) {
      const z = -i * d
      const short = car === 2 && z < -1
      const h = short ? .474 + .893 * dice() : 2.284
      if (Math.abs(i) % 5 === 2 && !short) continue
      if (i % 5 === 0 && !short) continue
      const tilt = short ? .36 * (dice() - .5) : 0
      // Uprights terminate at the sill and header around each window.
      box(side, scale, i, .327, -.047, .049, .651, .091)
      if (short) box(side, scale, i, h * .5, -.047, .061, h, .084, tilt)
      else box(side, scale, i, 2.11, -.047, .049, .443, .091)
    }
  }
}

function cab(g: Group, dice: Dice) {
  const front = group(g, 0, 0, 9.748)
  // The rounded surround is broken into sections to leave the windscreen
  // and the space below the instrument panel open to the light.
  slab(front, iron, 0, 2.329, .017, 2.855, .493, .343, .131)
  slab(front, seam, 0, 2.303, .127, 2.662, .372, .185, .089)
  slab(front, scale, 0, .132, .037, 2.745, .25, .37, .108)
  slab(front, iron, 0, .755, .048, 2.677, .189, .341, .076)
  plate(front, dice, 0, .424, .223, 2.726, .653, .273)
  box(front, seam, 0, .817, .227, 2.609, .104, .057)
  box(front, rust, 0, 1.482, .159, .064, 1.272, .086, 0, 0, -.027)
  box(front, steel, 0, 1.482, .213, .032, 1.278, .018, 0, 0, -.027)
  const badge = label(640, 118, ctx => {
    ctx.fillStyle = '#242320'
    ctx.fillRect(0, 0, 640, 118)
    txt(ctx, 'クハ E233 - 27', 320, 58, 78, '#c3b692')
    for (let i = 0; i < 1772; i++) {
      ctx.fillStyle = i % 2 ? '#271d1b98' : '#73402279'
      ctx.fillRect(dice() * 640, dice() * 118, dice() ** 4 * 18, dice() * 9)
    }
  })
  sheet(front, badge, -.718, .723, .263, .683, .126, 0, 0, -.046)
  slab(front, seam, 0, 2.348, .231, 1.455, .263, .049, .018)
  for (let j = 0; j < 5; j++) {
    box(front, iron, 0, 2.25 + j * .046, .258, 1.384, .017, .006)
  }
  for (const d of [-1, 1]) {
    slab(front, scale, d * 1.35, 1.28, .017, .187, 2.391, .328, .083)
    box(front, seam, d * 1.255, 1.484, .164, .061, 1.398, .083)
    box(front, steel, d * 1.389, 1.401, .146, .056, 1.744, .042, 0, 0, d * .035)
    const x = d * 1.007
    slab(front, steel, x, 2.319, .221, .431, .201, .079, .038)
    box(front, seam, x, 2.319, .262, .38, .167, .024)
    for (const k of [-1, 1]) {
      rod(front, rust, x + k * .091, 2.319, .268, x + k * .091, 2.319, .306, .073, 14)
      rod(front, seam, x + k * .091, 2.319, .304, x + k * .091, 2.319, .309, .058, 14)
      if (d > 0) rod(front, steel, x + k * .091, 2.319, .308, x + k * .091, 2.319, .315, .027, 10)
    }
    shards(front, dice, d * .633, 1.491, .164, 1.209, 1.277, d > 0 ? .86 : .45)
    rod(front, iron, d * .746, .832, .249, d * .41, d > 0 ? 1.226 : .891, .278, .018)
    box(front, seam, d * .489, d > 0 ? 1.172 : .938, .287, .702, .034, .027, 0, 0, d > 0 ? .151 : -.073)
    box(front, scale, d * .863, -.314, .056, .876, .447, .225, .193, 0, -.147 * d)
    rod(front, iron, d * .682, -.139, .11, d * .476, -.546, -.03, .042)
    rod(front, seam, d * .51, -.55, 0, d * .281, -.326, .088, .024)
  }
  // Detached glazing gasket and a length of the windscreen heater loom.
  let last = [1.252, 1.926, .203]
  for (let i = 1; i <= 12; i++) {
    const t = i / 12
    const pt = [1.252 - .176 * Math.sin(t * 4.14), 1.926 - t * 1.123, .203 + .23 * t * t]
    rod(front, seam, last[0], last[1], last[2], pt[0], pt[1], pt[2], .015, 6)
    last = pt
  }
  for (const [x, y] of [[-.983, 2.31], [-1.056, 2.274]]) {
    rod(front, scale, x, y, .285, x + .052, y - .11, .383, .009, 5)
    rod(front, seam, x + .052, y - .11, .383, x + .061, y - .412, .341, .009, 5)
  }
  box(front, iron, 0, -.175, .203, .563, .354, .632)
  box(front, scale, 0, -.194, .536, .686, .329, .197, .034, 0, -.102)
  box(front, seam, 0, -.171, .635, .39, .082, .024)
  // Through the broken windshield: a desk, a seat and the cab partition.
  box(front, iron, 0, .777, -.281, 2.422, .116, .646)
  box(front, seam, .43, .897, -.351, 1.283, .207, .289, -.263)
  for (let j = 0; j < 4; j++) {
    rod(front, steel, .086 + .202 * j, .961, -.415, .086 + .202 * j, 1.048, -.426, .055, 10)
  }
  rod(front, scale, .648, 0, -1.07, .648, .66, -1.07, .062)
  slab(front, seat, .648, .638, -1.07, .571, .157, .527, .057)
  slab(front, seat, .648, 1.022, -1.32, .507, .773, .153, .059, -.256)
  for (const d of [-1, 1]) {
    plate(front, dice, d * .881, .569, -1.578, .982, 1.123, .53)
    box(front, iron, d * .415, 1.145, -1.574, .084, 2.284, .084)
  }
}

function vestibule(g: Group, dice: Dice, d: number) {
  const end = group(g, 0, 0, 9.682 * d)
  for (const s of [-1, 1]) {
    plate(end, dice, s * .951, 1.171, 0, .913, 2.321, .72)
    box(end, iron, s * .508, 1.102, 0, .123, 2.21, .119)
    for (let j = 0; j < 3; j++) {
      box(end, seam, s * .628, 1.09, (.072 + j * .094) * d, .098, 2.239, .051)
    }
  }
  box(end, iron, 0, 2.217, 0, 1.281, .171, .166)
  box(end, scale, 0, -.143, 0, .565, .312, .688)
}

export function wreck(root: Group) {
  const dice = random(217033)
  const train = group(root, -5.99, 0, -12.25)
  for (let car = 0; car < 3; car++) {
    const g = group(train, 0, -.06 * car, -20 * car)
    g.rotation.z = [0, -.017, .042][car]
    underframe(g, dice, car)
    roof(g, dice, car)
    sides(g, dice, car)
    if (car === 0) cab(g, dice)
    else vestibule(g, dice, 1)
    if (car !== 2) vestibule(g, dice, -1)
    // Dislodged trim, chips of oxidised metal and the remains of padding.
    for (let j = 0; j < 166; j++) {
      const x = (dice() - .5) * 2.586, z = (dice() - .5) * 18.4
      const piece = j % 4 === 0 ? chalk : j % 3 ? rust : iron
      box(g, piece, x, dice() * .04, z, .027 + dice() ** 3 * .21, .024, .082 + dice() ** 4 * .41,
        .016, dice() * Math.PI, dice() * .123)
    }
  }
}
