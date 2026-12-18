import { Group, Mesh, PlaneGeometry, type Material, type Object3D } from 'three'

export type Page = CanvasRenderingContext2D
export const ink = '#121820'
export const orange = '#f06415'
export const white = '#fafbf3'
export const mincho = '"Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", serif'

export function rect(c: Page, color: string, x: number, y: number, w: number, h: number, r = 0) {
  c.fillStyle = color
  if (r === 0) c.fillRect(x, y, w, h)
  else {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
}

export function txt(c: Page, words: string, x: number, y: number, size: number, color = ink,
    weight = 700, family = 'Arial, "BIZ UDGothic", Meiryo, sans-serif') {
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = weight + ' ' + size + 'px ' + family
  c.fillText(words, x, y)
}

export function group(parent: Object3D, x: number, y: number, z: number, ry = 0) {
  const g = new Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  parent.add(g)
  return g
}

// All signs use +Z as the viewing side, with the origin centred on the print.
export function sheet(parent: Object3D, mat: Material, x: number, y: number, z: number,
    w: number, h: number, ry = 0, rx = 0, rz = 0) {
  const p = new Mesh(new PlaneGeometry(w, h), mat)
  p.position.set(x, y, z)
  p.rotation.set(rx, ry, rz, 'YXZ')
  parent.add(p)
  return p
}
