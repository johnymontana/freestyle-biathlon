import { Vector3 } from 'three'
import { elevation } from './terrain.js'
import { mountainHeight } from './crests.js'

// Snap the map location to the local high vertex on the *rendered* DEM.
// Distant patches have wider samples so the full-resolution height can
// otherwise leave an annotation floating above a decimated ridge.
export function summits(scene, places) {
  const tiles = scene.children.filter((m) => m.userData.dem)
  const points = []
  for (const {
    name,
    xy: [east, south],
    type,
    feet,
  } of places) {
    if (type !== 'peak') continue
    let best = -Infinity,
      point
    for (const m of tiles) {
      const { x, z, step, n, top = (n + 1) ** 2 } = m.userData.dem
      const radius = 1.5 * step
      if (
        east < x - radius ||
        east > x + n * step + radius ||
        south < z - radius ||
        south > z + n * step + radius
      )
        continue
      const attr = m.geometry.attributes.position
      for (let k = 0; k < top; k++) {
        const dx = attr.getX(k) - east,
          dz = attr.getZ(k) - south
        if (Math.abs(dx) > radius || Math.abs(dz) > radius) continue
        const s = attr.getY(k) - 0.28 * Math.hypot(dx, dz)
        if (s <= best) continue
        best = s
        point = new Vector3().fromBufferAttribute(attr, k)
      }
    }
    if (point)
      points.push({
        point,
        name,
        altitude: Math.round(feet ? feet * 0.3048 : point.y),
        screen: new Vector3(),
      })
  }
  return points
}

export function sightline(grid, eye, point, height = (x, z) => elevation(grid, x, z)) {
  const dx = point.x - eye.x,
    dz = point.z - eye.z,
    dy = point.y - eye.y
  const distance = Math.hypot(dx, dz)
  // Offset by a fraction of one cell to account for raster quantization.
  for (let s = 35; s < distance - 30; s += s < 280 ? 12 : 36) {
    const t = s / distance
    if (height(eye.x + t * dx, eye.z + t * dz) > eye.y + dy * t + 5 + t * 12) return false
  }
  return true
}

export class Skyline {
  constructor(el, places) {
    this.places = places
    this.enabled = true
    this.nodes = Array.from({ length: 4 }, () => {
      const tag = document.createElement('div')
      tag.className = 'summit'
      tag.hidden = true
      tag.append(document.createElement('b'), document.createElement('small'))
      el.append(tag)
      return tag
    })
  }
  load(scene, course) {
    this.grid = course.grid
    this.height = mountainHeight(scene, course.grid)
    this.peaks = summits(scene, this.places)
    this.previous = new Vector3(Infinity, 0, 0)
  }
  clear() {
    this.height = null
    this.peaks = []
    this.hide()
  }
  hide() {
    // Cuts, replay seeks and hidden views invalidate the previous eye.
    if (this.previous && this.previous.x !== Infinity) {
      this.previous.set(Infinity, 0, 0)
      for (const p of this.peaks) p.clear = null
    }
    for (const n of this.nodes) n.hidden = true
  }
  draw(camera, state, panorama = false) {
    if (!this.enabled || state.fog > 0.54 || state.snowfall > 0.63) return this.hide()
    const eye = camera.position
    if (this.panorama !== panorama || this.previous.distanceToSquared(eye) > 16) {
      this.panorama = panorama
      this.previous.copy(eye)
      for (const p of this.peaks) {
        p.distance = eye.distanceTo(p.point)
        p.clear = null
      }
      this.peaks.sort((a, b) => a.distance - b.distance)
    }
    const w = innerWidth,
      h = innerHeight
    const used = []
    for (const p of this.peaks) {
      if (p.distance < 160 || p.distance > 16500 * (1 - state.fog)) continue
      const v = p.screen.copy(p.point).project(camera)
      if (v.z > 1 || v.z < 0 || Math.abs(v.x) > 1) continue
      const x = (1 + v.x) * w * 0.5,
        y = (1 - v.y) * h * 0.5
      const width = Math.max(100, p.name.length * 6.6 + 20)
      if (x < width * 0.5 || x > w - width * 0.5 || y < 67 || y > h * (panorama ? 0.71 : 0.49)) continue
      if (!panorama && y < 145 && (x < 195 || x > w - 190 || Math.abs(x - w * 0.5) < w * 0.16 + 50)) continue
      const panel = this.exclusion
      if (
        !panorama &&
        panel &&
        x + width / 2 > panel.left - 8 &&
        x - width / 2 < panel.right + 8 &&
        y > panel.top &&
        y - 80 < panel.bottom
      )
        continue
      if (panorama && y < 134 && (x < 185 || x > w - 245)) continue
      if (used.some((a) => Math.abs(a.x - x) < (width + a.width) * 0.5 + 12 && Math.abs(a.y - y) < 76))
        continue
      p.clear ??= sightline(this.grid, eye, p.point, this.height)
      if (!p.clear) continue
      const tag = this.nodes[used.length]
      if (tag.firstChild.textContent !== p.name) tag.firstChild.textContent = p.name
      const info =
        p.altitude.toLocaleString('en-US') +
        ' m' +
        (panorama ? '  ·  ' + (p.distance / 1000).toFixed(1) + ' km' : '')
      if (tag.lastChild.textContent !== info) tag.lastChild.textContent = info
      tag.style.transform =
        'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,calc(-100% - 23px))'
      tag.hidden = false
      used.push({ x, y, width })
      if (used.length === (w < 650 ? 2 : panorama ? 4 : 3)) break
    }
    for (let i = used.length; i < this.nodes.length; i++) this.nodes[i].hidden = true
  }
}
