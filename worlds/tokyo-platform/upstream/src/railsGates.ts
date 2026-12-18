import { Group } from 'three'
import { box, rod, paint, slab } from './parts'
import { face, doorArt } from './railsArt'

const inox = paint(0xc6cbc6, .32, .69)
const polish = paint(0xd9dcd6, .21, .77)
const satin = paint(0x898981, .56, .56)
const black = paint(0x202322, .75)
const rubber = paint(0x343836, .81)
const orange = paint(0xe75e10, .48)
const yellow = paint(0xfab620, .47)
const ivory = paint(0xd6d8d1, .47, .18)
const light = paint(0xa1fdb6, .18, .15, 1.4)
type Graphics = ReturnType<typeof doorArt>

// Sliding glazing is mounted behind the fixed faces in a black gasket.
function leaf(g: Group, dir: number, art: Graphics) {
  const x = dir * .55
  face(g, art.glass, x, .614, 0, 1.048, .815)
  for (const [y, h] of [[.171, .104], [1.05, .126]]) {
    slab(g, inox, x, y, 0, 1.089, h, .069, .008)
    box(g, black, x, y > .5 ? .984 : .226, .003, 1.08, .014, .043)
    box(g, polish, x, y + h / 2 - .006, .035, 1.076, .008, .004)
  }
  box(g, rubber, dir * .009, .618, 0, .017, .966, .054)
  box(g, black, dir * .065, .604, 0, .017, .762, .037)
  box(g, inox, dir * .041, .611, 0, .049, .819, .061)
  box(g, yellow, dir * .04, .611, .031, .036, .81, .003)
  box(g, black, dir * 1.079, .601, 0, .025, .8, .069)
  box(g, orange, x, 1.038, .0356, 1.054, .049, .003)
  box(g, orange, x, .154, .035, 1.048, .011, .003)
  for (const i of [0, 1]) {
    for (const sign of [-1, 1]) {
      box(g, ivory, dir * (.124 + i * .033), 1.038 + sign * .01, .038, .01, .03, .002,
        0, 0, dir * sign * .78)
    }
  }
  if (dir === 1) face(g, art.red, .906, .775, .004, .106, .12)
}

// Motor cabinets flank the aperture. Local x increases along the train.
function cabinet(g: Group, dir: number, n: number, art: Graphics) {
  const x = dir * 1.39
  box(g, rubber, x, .026, 0, .61, .05, .348)
  box(g, satin, x, .089, 0, .555, .095, .29)
  slab(g, ivory, x, .646, 0, .58, 1.111, .307, .02)
  box(g, black, x, .654, .151, .534, 1.064, .012)
  face(g, art.panels[(n + dir + 3) % 3], x, .654, .159, .527, 1.056)
  slab(g, satin, x, 1.209, 0, .574, .038, .307, .009)
  slab(g, inox, x, 1.229, 0, .582, .033, .315, .013)
  face(g, art.brushed, x, 1.246, 0, .555, .287).rotation.x = -Math.PI / 2
  if (dir > 0 && n % 4 !== 0) {
    face(g, art.notice, x, 1.247, .008, .312, .081).rotation.x = -Math.PI / 2
  } else {
    box(g, black, x, 1.248, .044, .202, .004, .049)
    box(g, rubber, x, 1.251, .044, .177, .003, .029)
    box(g, light, x, 1.253, .044, .118, .002, .013)
  }
  box(g, rubber, dir * 1.096, .657, 0, .017, 1.067, .217)
  box(g, black, dir * 1.112, 1.061, .073, .034, .244, .085)
  box(g, yellow, dir * 1.12, .615, .146, .012, 1.013, .016)
  for (const s of [-1, 1]) {
    // Captive bolt heads, escutcheons and fasteners
    for (const y of [.166, 1.142]) {
      const bx = x + .229 * s
      rod(g, satin, bx, y, .159, bx, y, .164, .009, 6)
      box(g, black, bx, y, .1645, .009, .0026, .001, 0, 0, s * .69)
    }
    rod(g, inox, x + s * .172, .046, .156, x + s * .172, .062, .156, .018, 6)
  }
  rod(g, satin, x, .866, .159, x, .866, .174, .021, 10)
  box(g, black, x, .866, .175, .006, .022, .002)
  box(g, black, x, 1.196, .155, .243, .026, .012)
  box(g, light, x, 1.196, .162, .149, .012, .005)
  if (dir === 1) {
    face(g, art.boards, x, 1.047, .162, .313, .118, n)
    if (n % 4 === 0) {
      face(g, art.stop, x, .656, .162, .192, .184)
      rod(g, black, x, .656, .163, x, .656, .187, .054, 12)
      rod(g, red, x, .656, .187, x, .656, .219, .042, 12)
      box(g, inox, x, .745, .213, .206, .008, .104)
    } else {
      face(g, art.notice, x, .693, .161, .359, .094)
    }
  } else {
    face(g, art.red, x, 1.046, .161, .091, .102)
  }
}

const red = paint(0xbf2314, .45)
function fixedPanel(g: Group, n: number, art: Graphics) {
  box(g, black, 2.5, 1.186, 0, 1.646, .045, .242)
  slab(g, inox, 2.5, 1.213, 0, 1.636, .05, .258, .012)
  slab(g, ivory, 2.5, 1.061, 0, 1.637, .242, .217, .014)
  box(g, orange, 2.5, 1.037, .109, 1.63, .086, .004)
  box(g, orange, 2.5, .972, .109, 1.63, .015, .004)
  box(g, satin, 2.5, .925, 0, 1.64, .037, .151)
  box(g, satin, 2.5, .105, 0, 1.64, .133, .182)
  box(g, ivory, 2.5, .195, 0, 1.64, .083, .2)
  if (n % 4 === 3) {
    box(g, rubber, 2.5, .566, 0, 1.641, .69, .158)
    for (const s of [-1, 1]) {
      const x = 2.5 + s * .407
      slab(g, ivory, x, .57, .054, .808, .667, .093, .01)
      for (const y of [.34, .81]) {
        rod(g, inox, x + s * .39, y - .045, .113, x + s * .39, y + .045, .113, .014, 8)
      }
      box(g, black, x - s * .317, .622, .104, .069, .108, .01)
      box(g, inox, x - s * .317, .617, .115, .024, .077, .012)
    }
    face(g, art.notice, 2.5, 1.058, .117, .434, .113)
  } else {
    for (let i = -5; i <= 5; i++) {
      box(g, inox, 2.5 + i * .14, .57, -.003, i ? .025 : .049, .69, .052)
    }
  }
}

// 21 openings on each platform edge. Left-hand geometry is rotated, not mirrored,
// so glass markings, cabinet lettering, and the order of cars stay readable.
export function buildGates(scene: Group) {
  const art = doorArt()
  for (const side of [1, -1]) {
    for (let i = 0; i <= 20; i++) {
      const g = new Group()
      g.rotation.y = -side * Math.PI / 2
      g.position.set(side * 3.9, 0, (i - 10) * 5 * side)
      scene.add(g)
      for (const dir of [-1, 1]) {
        leaf(g, dir, art)
        cabinet(g, dir, i, art)
      }
      if (i < 20) fixedPanel(g, i, art)
      else endRail(g, 1)
      if (i === 0) endRail(g, -1)
    }
  }
}

function endRail(g: Group, dir: number) {
  for (let i = 0; i < 12; i++) {
    const x = dir * (1.77 + i * .164)
    rod(g, satin, x, .159, 0, x, 1.121, 0, .013)
  }
  for (const i of [2.68, 3.65]) {
    box(g, satin, dir * i, .566, 0, .077, 1.132, .077)
    box(g, black, dir * i, .022, 0, .161, .044, .193)
  }
  for (const y of [.159, 1.121]) rod(g, inox, dir * 1.68, y, 0, dir * 3.72, y, 0, .034)
}
