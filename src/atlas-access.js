// The course map's keyboard and screen reader side (#300), split from atlas.js. The map canvas
// is one widget: Tab walks the badges, pins or course features on it and then leaves it, the
// arrows pan, + and - zoom and 0 frames the course again. What the keyboard reaches is said
// once in a status line; the canvas's own label carries the course, the scale and the readout.
import { isWide } from './carto/bands.js'
import { courseList } from './carto/course-list.js'
import { convergenceNote } from './carto/coordinates.js'
import { districtOf } from './carto/districts.js'
import { runNumber } from './carto/draw.js'
import { scalePlate } from './carto/layers/furniture.js'
import { distance } from './carto/units.js'

const $ = (id) => document.getElementById(id)
// CSS pixels an arrow key pans.
const PAN = 80
// A feature opened with Enter shows at least at this scale, pixels a metre (the detail band).
const CLOSE = 1.4

// The course's features while the map shows the course itself, each with a focus id.
export function features(atlas) {
  if (atlas.air || atlas.trail || atlas.is3D || !atlas.k || isWide(atlas.view())) return []
  return courseList(atlas.line).map((f) => ({ ...f, feature: true, id: 'feature:' + f.id }))
}
// The keyboard's targets on the last paint: badges, else pins, west to east, else features in
// order down the course.
export function targets(atlas) {
  const list = atlas.badges.length
    ? atlas.badges.map((b) => ({ ...b, id: 'district:' + b.district.id }))
    : atlas.pins.map((p) => ({ ...p, id: p.line.id }))
  return list.length ? list.sort((a, b) => a.x - b.x) : features(atlas)
}
export const focused = (atlas) =>
  atlas.keyFocus?.startsWith('feature:') ? features(atlas).find((f) => f.id === atlas.keyFocus) : null

const spoken = (t) =>
  t.feature
    ? t.text
    : t.district
      ? t.district.name + ', ' + t.district.courses.length + ' courses. Enter opens the district.'
      : runNumber(t.line) + ' ' + t.line.name + '. Enter selects the course.'

// Returns true when the key was the map's.
export function mapKey(atlas, e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false
  const pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (pan) {
    atlas.x += (pan[0] * PAN) / atlas.k
    atlas.z += (pan[1] * PAN) / atlas.k
    atlas.probe = null
    atlas.paint()
  } else if (e.key === '+' || e.key === '=') atlas.zoom(1.6)
  else if (e.key === '-' || e.key === '_') atlas.zoom(1 / 1.6)
  else if (e.key === '0') atlas.explore()
  else if (e.key === 'Tab') return step(atlas, e.shiftKey ? -1 : 1)
  else if (e.key === 'Enter') return open(atlas)
  else return false
  return true
}

function step(atlas, by) {
  const list = targets(atlas)
  const at = list.findIndex((t) => t.id === atlas.keyFocus)
  const next = at < 0 ? list.at(by > 0 ? 0 : -1) : list[at + by]
  if (!next) {
    // Past the last target Tab goes on to the next control.
    if (atlas.keyFocus != null) {
      atlas.keyFocus = null
      atlas.paint()
    }
    return false
  }
  atlas.keyFocus = next.id
  atlas.probe = null
  if (next.feature) {
    // Bring a feature off the map's edge, or under its furniture, to the middle.
    const [u, v] = atlas.view().xy(next.x, next.z)
    if (u < 40 || v < 70 || u > atlas.w - 80 || v > atlas.h - 90)
      Object.assign(atlas, { x: next.x, z: next.z })
    atlas.cursor = next.d
  }
  atlas.paint()
  announce(spoken(next))
  return true
}

function open(atlas) {
  const t = targets(atlas).find((t) => t.id === atlas.keyFocus)
  if (!t) return false
  if (t.district) atlas.showDistrict(t.district.id)
  else if (t.feature) {
    Object.assign(atlas, { x: t.x, z: t.z, k: Math.max(atlas.k, CLOSE) })
    atlas.paint()
    announce(t.text + '. ' + $('readout').textContent.replaceAll('\n', '. '))
  } else {
    atlas.keyFocus = null
    atlas.choose(t.line)
    announce(t.line.name + ' selected.')
  }
  return true
}

// Said once by a screen reader, without moving the focus.
export const announce = (text) => {
  $('mapStatus').textContent = text
}

// Writes a label only when it changes, so a paint a frame does not flood assistive technology.
export function label(el, text) {
  if (el && el.mapLabel !== text) el.setAttribute('aria-label', (el.mapLabel = text))
}

// After each paint: the map's label, the feature list and the credits' note on north.
export function describe(atlas, view) {
  const l = atlas.line
  label(
    $('topo'),
    (atlas.air ? 'Flight chart, ' : 'Course map, ') +
      l.name +
      ', ' +
      districtOf(l).name +
      '. Scale bar ' +
      distance(scalePlate(view, l).metres) +
      '. ' +
      $('readout').textContent.replaceAll('\n', '. '),
  )
  const note = convergenceNote(atlas.x, atlas.z)
  if ($('gridNorth').textContent !== note) $('gridNorth').textContent = note
}
export function listFeatures(atlas) {
  $('courseFeatures').replaceChildren(
    ...courseList(atlas.line).map((f) => {
      const li = document.createElement('li')
      li.textContent = f.text
      return li
    }),
  )
}
