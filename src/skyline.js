// Skyline names in the race and the weather panorama (#294): peaks from the
// gazetteer, with lakes, passes and glaciers at a lower priority, lettered as
// the maps letter them. Only the lazy world chunk loads this; src/summits.js
// stays small for the flight terrain in the entry chunk.
import { Vector3 } from 'three'
import { lakeAxis } from './carto/names.js'
import { SKYLINE_WEIGHT, heightLabel, onSkyline } from './carto/scene-names.js'
import { scene as sceneStyle, typeClasses } from './carto/style.js'
import { symbol } from './carto/symbols.js'
import { distance } from './carto/units.js'
import { sightline, summits } from './summits.js'

// Eye positions within one cell of this many metres share their ranking and
// sight lines, so a replay frame shows the same labels however it was reached.
export const EYE_CELL = 4
// The farthest a skyline label shows, in metres from the eye, in clear air.
export const REACH = 16500

// Lakes, passes and glaciers on the skyline (#294): lakes at the middle of the
// water, the others on the ground at their gazetteer point.
export function landmarks(places, grid, height) {
  const out = []
  for (const p of places) {
    if (p.type === 'peak' || !onSkyline(p)) continue
    let [x, z] = p.xy
    if (p.type === 'water') {
      const axis = lakeAxis(grid, { x, z })
      if (axis) [x, z] = [axis.x, axis.z]
    }
    const y = height(x, z)
    if (y == null) continue
    out.push({ name: p.name, type: p.type, point: new Vector3(x, y + 2, z), screen: new Vector3() })
  }
  return out
}

// The maps' symbols the tags draw at the foot of the leader (#286); lakes and
// glaciers go by their colour alone.
const SYMBOLS = { peak: 'peak', pass: 'pass', point: 'place' }

export class Skyline {
  constructor(el, places) {
    this.places = places
    this.enabled = true
    // The maps' lettering (#294): ink, height and halo colours from src/carto/style.js.
    const t = typeClasses
    for (const [name, value] of [
      ['--sky-ink', t.peak.colour],
      ['--sky-soft', t.peak.elevation.colour],
      ['--sky-water', t.water.colour],
      ['--sky-ice', t.glacier.colour],
      ['--sky-halo', sceneStyle.halo.colour],
    ])
      el.style?.setProperty(name, value)
    this.nodes = Array.from({ length: 4 }, () => {
      const tag = document.createElement('div')
      tag.className = 'summit'
      tag.hidden = true
      const mark = document.createElement('canvas')
      mark.width = mark.height = 36
      tag.append(document.createElement('b'), document.createElement('small'), mark)
      el.append(tag)
      return tag
    })
  }
  load(scene, course, height) {
    this.grid = course.grid
    this.height = height
    // Labels show within REACH of the eye, which stays on the course, so no
    // farther than REACH and half the course from both of its ends.
    const a = course.at(0),
      b = course.at(course.length)
    const near = this.places.filter(
      ({ xy: [x, z] }) =>
        Math.min(Math.hypot(x - a.x, z - a.z), Math.hypot(x - b.x, z - b.z)) < REACH + course.length / 2,
    )
    const peaks = summits(scene, near).map((p) => ({ ...p, type: 'peak' }))
    this.peaks = [...peaks, ...landmarks(near, course.grid, height)]
    this.peaks.forEach((p, i) => (p.index = i))
    this.cell = null
    this.eye = new Vector3()
  }
  clear() {
    this.height = null
    this.peaks = []
    this.hide()
  }
  hide() {
    // Cuts, replay seeks and hidden views invalidate the ranking.
    if (this.cell != null) {
      this.cell = null
      for (const p of this.peaks) p.clear = null
    }
    for (const n of this.nodes) n.hidden = true
  }
  // Rank the labels from the eye's cell: nearest first, a lake, pass or glacier
  // weighed as farther than a peak (SKYLINE_WEIGHT). Returns whether it changed.
  rank(position, panorama) {
    const cell =
      Math.round(position.x / EYE_CELL) +
      ',' +
      Math.ceil(position.y / EYE_CELL) +
      ',' +
      Math.round(position.z / EYE_CELL) +
      (panorama ? 'p' : '')
    if (cell === this.cell) return false
    this.cell = cell
    const eye = this.eye.set(
      Math.round(position.x / EYE_CELL) * EYE_CELL,
      // Never below the eye, so a cell sees no less than its eyes do.
      Math.ceil(position.y / EYE_CELL) * EYE_CELL,
      Math.round(position.z / EYE_CELL) * EYE_CELL,
    )
    for (const p of this.peaks) {
      p.distance = eye.distanceTo(p.point)
      p.score = p.distance * SKYLINE_WEIGHT[p.type]
      p.clear = null
    }
    this.peaks.sort((a, b) => a.score - b.score || a.index - b.index)
    return true
  }
  draw(camera, state, panorama = false) {
    if (!this.enabled || state.fog > 0.54 || state.snowfall > 0.63) return this.hide()
    this.rank(camera.position, panorama)
    const w = innerWidth,
      h = innerHeight
    const used = []
    for (const p of this.peaks) {
      if (p.distance < 160 || p.distance > REACH * (1 - state.fog)) continue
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
      p.clear ??= sightline(this.grid, this.eye, p.point, this.height)
      if (!p.clear) continue
      const tag = this.nodes[used.length]
      const [name, info, mark] = tag.children
      if (name.textContent !== p.name) name.textContent = p.name
      const text =
        (p.type === 'peak' ? heightLabel(p.altitude) : '') +
        (panorama ? (p.type === 'peak' ? '  ·  ' : '') + distance(p.distance) : '')
      if (info.textContent !== text) info.textContent = text
      if (tag.dataset.type !== p.type) {
        tag.dataset.type = p.type
        const g = mark.getContext?.('2d')
        if (g) {
          g.clearRect(0, 0, mark.width, mark.height)
          if (SYMBOLS[p.type]) {
            g.setTransform(2, 0, 0, 2, 0, 0)
            symbol(g, SYMBOLS[p.type], 9, 9)
          }
        }
      }
      tag.style.transform =
        'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,calc(-100% - 23px))'
      tag.hidden = false
      used.push({ x, y, width })
      if (used.length === (w < 650 ? 2 : panorama ? 4 : 3)) break
    }
    for (let i = used.length; i < this.nodes.length; i++) this.nodes[i].hidden = true
  }
}
