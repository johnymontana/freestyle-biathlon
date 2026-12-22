import { bandTracker, isWide } from './carto/bands.js'
import { compose, drawTime, presets } from './carto/compose.js'
import { along, runNumber } from './carto/draw.js'
import { rect } from './carto/labels.js'
import { glacierAt, glacierReadout } from './carto/layers/glaciers.js'
import { lakeAt } from './carto/layers/water.js'
import { gazetteerNames } from './carto/names.js'
import { SEA_NAMES, drainage } from './carto/layers/divide.js'
import { watershed } from './carto/data.js'
import { legendFor, legendSignature } from './carto/legend.js'
import { furniture, key as keyStyle, legacy, scene as sceneStyle, skiMini } from './carto/style.js'
import { skiMiniView } from './carto/minimap.js'
import { clearFit, fit, makeView } from './carto/view.js'
import { compass } from './compass.js'
import { bestOf, courseFromSearch } from './course-identity.js'
import {
  DISTRICTS,
  districtById,
  districtFrames,
  districtOf,
  districtView,
  parkFrame,
} from './carto/districts.js'
import { insetBox } from './carto/layers/inset.js'
import { slopeAt } from './carto/layers/slope.js'
import { climbs, drawProfile, profileReadout } from './carto/profile.js'
import { TILE_BUDGET, divideSide } from './carto/layers/relief.js'
import { LEGACY } from './carto/bands.js'
import { flightGuidance, flightLesson } from './flight-guidance.js'
import { flightGuide } from './flight-sites.js'
import { canvasFor, flightMaps } from './flight-maps.js'
import { cover } from './terrain.js'
import { W, H, clamp, elevation, samplePath } from './geo.js'
import { sceneNames } from './carto/scene-names.js'
import { sites } from './flight-sites.js'
import { placeCard, whereAmI } from './carto/places.js'
import { placeCallouts } from './carto/callouts.js'
import { placeCardHtml } from './place-card.js'
import { RunMap, replayTrack } from './run-map.js'
import { readGhost } from './formats.js'
import {
  bedrockLine,
  bedrockToggle,
  lifeZone,
  linesFor,
  stoneFor,
  structureLine,
  zoneLine,
} from './atlas-ecology.js'
import { zoneNote } from './carto/zones.js'
import { dateOf, sight, sightingsOn } from './sightings.js'
import { sightingAt } from './carto/layers/sightings.js'
import { guideRange, guideRangeHtml } from './guide-range.js'
import { trackView } from './carto/layers/track.js'
import { announce, describe, focused, label, listFeatures, mapKey } from './atlas-access.js'
import { coordinates, setCoordinates } from './carto/coordinates.js'
import { paletteKey, setColourSafe } from './carto/palette.js'
import { flightPlate, scalePlate } from './carto/layers/furniture.js'
import {
  along as alongText,
  depth,
  distance as distanceText,
  height,
  setUnits,
  short,
  speedName,
  usUnits,
} from './carto/units.js'

const $ = (id) => document.getElementById(id)
// Scratch canvases for the slope overlay (#288).
const makeCanvas = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
// Maps narrower than this, in CSS pixels, keep the readout to three lines.
const NARROW = furniture.narrow
const seaName = (park, x, z) => SEA_NAMES[watershed(park, x, z)]
// Room the narrow course map keeps for its menu, tools and readout: top, right, bottom, left.
const PHONE_FRAME = [44, 50, 30, 0]
const safeBest = (l) => {
  try {
    return bestOf(l)
  } catch {
    return 0
  }
}
export { arrow, runNumber } from './carto/draw.js'
export { flightGuide } from './flight-sites.js'
// main.js loads this module lazily, with the park pack and the relief painter it needs.
export { atlasView, loadPark } from './carto/data.js'
export { relief } from './relief.js'

export class Atlas {
  constructor(courses, trails, relief, graphics) {
    this.graphics = graphics
    this.courses = courses
    this.boundary = trails.boundary
    this.park = trails.park
    // The side of the Divide the map's relief draws each treeline for (#289).
    this.westOf = divideSide(this.park)
    // `trails` is atlasView() of the park pack (src/carto/data.js), in local metres.
    // The 3D views name places from the gazetteer by class (#294), with the
    // named helicopter viewpoints the gazetteer lacks, such as Hidden Lake Overlook.
    const viewpoints = sites.filter((s) => s.role === 'drop' && !s.name.endsWith(' start'))
    this.places = sceneNames(trails.gazetteer, viewpoints)
    this.names = gazetteerNames(trails.gazetteer)
    this.pins = []
    this.badges = []
    // Repaint once the lettering faces arrive, in case a map opened before them.
    const fonts = document.fonts
    if (fonts)
      Promise.all(['italic 500 12px Barlow', '300 12px Barlow', '400 12px Barlow'].map((f) => fonts.load(f)))
        .then(() => fonts.ready)
        .then(() => $('atlas').hidden || this.paint())
        .catch(() => {})

    this.tracks = trails.features.flatMap(({ id, NAME, lines }) =>
      lines.map((pts) => ({ id, label: NAME, pts })),
    )
    this.tracks.sort((a, b) => b.pts.length - a.pts.length)
    const menu = new Set()
    for (const p of this.places.slice().sort((a, b) => a.name.localeCompare(b.name)))
      if (p.type !== 'creek' && !menu.has(p.name) && menu.add(p.name))
        $(p.type === 'peak' ? 'peaks' : 'landmarks').append(new Option(p.name, p.name))
    const profiles = new Set([...$('explore').options].map((o) => +o.value))
    const sections = document.createElement('optgroup')
    sections.label = 'All named NPS trail sections'
    for (const t of this.tracks.slice().sort((a, b) => (a.label ?? '').localeCompare(b.label ?? ''))) {
      if (!t.label || profiles.has(t.id) || t.pts.length < 2) continue
      sections.append(new Option(t.label + ' · ' + t.id, String(t.id)))
      profiles.add(t.id)
    }
    $('explore').append(sections)
    // The five course districts (#287), after the park view.
    const districts = document.createElement('optgroup')
    districts.label = 'Course districts'
    for (const d of DISTRICTS) districts.append(new Option(d.name, 'district:' + d.id))
    $('explore').options[1]?.after?.(districts)
    $('explore').onchange = () => this.explore()
    this.relief = relief
    this.track = bandTracker()
    // The flight maps (#291, #292, #293); trails start off on the flight chart.
    this.flight = flightMaps(this)
    this.trailsBy = { course: true, flight: false }
    this.chartCache = {}
    // Repaint when relief tiles the last paint lacked are ready.
    this.repaint = () => !$('atlas').hidden && !this.is3D && this.paint()
    this.repaintCard = () => this.preview()
    this.selected = courseFromSearch(courses, window.location.search)
    this.showTrails = true
    this.distance = null
    this.mode = 'course'
    const canvas = $('topo'),
      pointers = new Map()
    let tap
    const local = (e) => {
      const r = canvas.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    const gap = () => {
      const [a, b] = [...pointers.values()]
      return Math.hypot(a[0] - b[0], a[1] - b[1])
    }
    canvas.onwheel = (e) => {
      e.preventDefault()
      this.zoom(Math.exp(-e.deltaY * 0.0018), ...local(e))
    }
    canvas.onpointerdown = (e) => {
      const [x, z] = local(e)
      const pin = this.pins.find((p) => Math.hypot(p.x - x, p.y - z) <= p.radius)
      const badge =
        this.mode !== 'flight' && this.badges.find((p) => Math.hypot(p.x - x, p.y - z) <= p.radius)
      if (badge) {
        this.showDistrict(badge.district.id)
        return
      }
      if (pin && this.mode === 'course') {
        this.choose(pin.line)
        return
      }
      tap = this.mode === 'flight' && !pointers.size && pin ? { x, z, line: pin.line } : null
      // On the flight chart a drag from the aircraft or a pad measures (#292).
      const from =
        this.mode === 'flight' &&
        !pin &&
        !pointers.size &&
        this.flight.grab(this.view(), this.air.flight, x, z)
      this.ruler = from ? { from, to: from } : null
      this.measuring = !!from
      pointers.set(e.pointerId, local(e))
      canvas.setPointerCapture(e.pointerId)
      this.inspect(...local(e))
    }
    canvas.onpointerup = canvas.onpointercancel = (e) => {
      pointers.delete(e.pointerId)
      this.measuring = false
      if (tap && e.type === 'pointerup') this.choose(tap.line)
      tap = null
    }
    canvas.onpointermove = (e) => {
      const pos = local(e),
        prev = pointers.get(e.pointerId)
      if (prev && this.measuring) {
        pointers.set(e.pointerId, pos)
        this.ruler.to = this.flight.snap(this.view(), ...pos)
        this.paint()
        return
      }
      if (prev) {
        if (tap && Math.hypot(pos[0] - tap.x, pos[1] - tap.z) > 6) tap = null
        const dist = pointers.size > 1 ? gap() : 0
        pointers.set(e.pointerId, pos)
        if (dist) {
          this.zoom(gap() / dist, ...pos)
          return
        }
        this.x -= (pos[0] - prev[0]) / this.k
        this.z -= (pos[1] - prev[1]) / this.k
      }
      this.inspect(...pos)
    }
    canvas.setAttribute('tabindex', '0')
    canvas.onkeydown = (e) => this.key(e)
    canvas.onblur = () => {
      if (this.keyFocus == null) return
      this.keyFocus = null
      this.paint()
    }
    $('zoomIn').onclick = () => this.zoom(1.6)
    $('zoomOut').onclick = () => this.zoom(1 / 1.6)
    $('fit').onclick = () => this.choose(this.line)
    // The layers menu (#288): trails, slope and hazards, snow and names.
    this.layers = { trails: true, slope: false, snow: false, names: true }
    // The life zones (#295), off at first.
    Object.assign(this.layers, { zones: false })
    // The bedrock (#298), off at first.
    Object.assign(this.layers, { bedrock: false })
    // The wildlife sightings and goat cliffs (#296), on at first.
    Object.assign(this.layers, { sightings: true })
    $('layers').onclick = () => this.toggleLayers()
    for (const name of Object.keys(this.layers)) {
      const box = $('layer' + name[0].toUpperCase() + name.slice(1))
      box.checked = this.layers[name]
      box.onchange = () => {
        this.layers[name] = box.checked
        this.showTrails = this.layers.trails
        // Trails are remembered apart for the course map and the flight chart (#292).
        if (name === 'trails') this.trailsBy[this.air ? 'flight' : 'course'] = box.checked
        if (name === 'names' && this.air) $('mapNames').onclick()
        else this.paint()
      }
    }
    $('profile').onpointermove = $('profile').onpointerdown = (e) => {
      const rect = $('profile').getBoundingClientRect()
      const line = this.trail ?? this.line
      this.cursor = clamp((e.clientX - rect.left) / rect.width, 0, 1) * line.length
      const p = line.at(this.cursor)
      this.probe = [p.x, p.z]
      this.paint()
    }
    $('profile').onpointerleave = () => {
      this.cursor = null
      this.probe = null
      this.paint()
    }
    $('select').onclick = () => {
      if (this.mode === 'flight') {
        if (this.previewingCourse) this.air.onGuide(this.line.id)
      } else if (this.mode === 'course') {
        this.selected = this.line
        this.preview()
      }
      this.close()
    }
    $('mapNames').onclick = () => {
      this.air.names = !this.air.names
      $('mapNames').setAttribute('aria-pressed', this.air.names)
      this.air.onNames?.(this.air.names)
      this.paint()
    }
    $('closeMap').onclick = () => this.close()
    // The map key (#286): a disclosure over the map, by the zoom tools.
    this.keyOpen = false
    this.keys = new Set()
    for (const name of ['paper', 'ink', 'soft'])
      $('atlas').style?.setProperty('--key-' + name, keyStyle[name])
    $('keyToggle').onclick = () => this.toggleKey()
    $('keyClose').onclick = () => {
      this.toggleKey(false)
      $('keyToggle').focus()
    }
    // Escape closes the key before the map; K opens and closes it.
    $('atlas').onkeydown = (e) => {
      if (e.code === 'Escape' && !$('layerMenu').hidden) {
        e.stopPropagation()
        this.toggleLayers(false)
        $('layers').focus()
      } else if (
        e.code === 'KeyL' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !this.is3D &&
        e.target?.tagName !== 'SELECT'
      ) {
        e.stopPropagation()
        this.toggleLayers()
      } else if (e.code === 'Escape' && this.keyOpen) {
        e.stopPropagation()
        this.toggleKey(false)
        $('keyToggle').focus()
      } else if (
        e.code === 'KeyK' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !this.is3D &&
        e.target?.tagName !== 'SELECT'
      ) {
        e.stopPropagation()
        this.toggleKey()
      }
    }
    window.addEventListener('resize', () => {
      if (!$('atlas').hidden) this.explore()
    })
    this.preview()
  }
  preview() {
    const l = this.selected,
      v = $('preview')
    $('courseName').textContent = l.name
    // The page may mark the card, as the rifle badge does (#326).
    this.onPreview?.(l)
    $('courseCount').textContent = 'Course ' + runNumber(l) + ' / ' + this.courses.length
    $('distance').textContent = alongText(l.km * 1000)
    $('drop').textContent = height(l.drop)
    label(v, 'Map of ' + l.name + ' in the ' + placeCard(this.park, l).district + ' district')
    this.drawCard(v, l)
  }
  // The card's view: the course's district, the course in the middle third or more.
  cardView(v, l) {
    // The card draws in CSS pixels at the screen's resolution (#287), framed
    // on the course's district with the course in the middle third or more.
    const ratio = window.devicePixelRatio || 1
    const w = v.clientWidth || 264,
      h = v.clientHeight || 172
    v.width = Math.round(w * ratio)
    v.height = Math.round(h * ratio)
    const frame = districtFrames(this.courses).find((f) => f.id === districtOf(l).id) ?? {
      l: 1e9,
      t: 1e9,
      r: -1e9,
      b: -1e9,
    }
    const xs = [frame.l, frame.r, ...l.pts.map((p) => p.x)],
      zs = [frame.t, frame.b, ...l.pts.map((p) => p.z)]
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      z0 = Math.min(...zs),
      z1 = Math.max(...zs)
    // A strip along the top keeps clear for the district's name.
    const strip = 16
    const k = Math.min((0.8 * w) / Math.max(x1 - x0, 2500), (0.8 * (h - strip)) / Math.max(z1 - z0, 2500))
    return makeView({
      x: (x0 + x1) / 2,
      z: (z0 + z1) / 2 - strip / 2 / k,
      k,
      w,
      h,
      pixelWidth: v.width,
      pixelHeight: v.height,
    })
  }
  // A view of the canvas that fits the course alone (the eagles' range card, #296).
  courseView(v, l) {
    const ratio = window.devicePixelRatio || 1
    const w = v.clientWidth,
      h = v.clientHeight
    v.width = Math.round(w * ratio)
    v.height = Math.round(h * ratio)
    return trackView(l, w, h, v.width, v.height, 14)
  }
  // A course's district card on a canvas (the title screen's preview and the place card, #297).
  drawCard(v, l) {
    const view = this.cardView(v, l)
    compose(
      v.getContext('2d'),
      view,
      {
        relief: this.relief,
        repaint: this.repaintCard,
        line: l,
        park: this.park,
        courses: this.courses,
        boundary: this.boundary,
      },
      presets.card,
    )
  }
  openFlight({ flight, target, completed, onGuide, onClose, names = true, onNames, path = null }) {
    const line = this.courses.find((l) => l.id === target)
    const { distance, bearing } = flightGuide(flight, target)
    $('destination').textContent = '◎ ' + runNumber(line) + ' ' + line.name
    // Bearings on the chart are from grid north (#292).
    $('bearing').textContent = distanceText(distance) + ' · Bearing ' + compass(bearing) + ' from grid north'
    path = this.flight.route(flight, target, path)
    $('routeInfo').textContent = path ? 'Route ' + this.flight.summary(path) : ''
    $('mapHeading').textContent = 'Nose ' + compass(flight.heading)
    $('mapTrack').textContent = flight.speed ? 'Track ' + compass(flight.track) : 'Stationary'
    $('mapNames').setAttribute('aria-pressed', names)
    this.open({
      course: line,
      onClose,
      air: { flight, target, completed, onGuide, names, onNames, path },
    })
  }
  open({ course = this.selected, distance = null, lateral = 0, onClose, air = null } = {}) {
    this.air = air
    // Courses with a best on record get a tick on their pins (#287).
    this.done = new Set(this.courses.filter((l) => safeBest(l) > 0).map((l) => l.id))
    this.keyFocus = null
    this.mode = air ? 'flight' : distance === null ? 'course' : 'run'
    this.ruler = null
    this.showTrails = this.layers.trails = this.trailsBy[air ? 'flight' : 'course']
    $('layerTrails').checked = this.showTrails
    $('mapTitle').textContent = air ? 'Flight chart' : 'Course map'
    $('atlas').classList.toggle('byAir', !!air)
    $('landmarks').hidden = $('airNav').hidden = !air
    this.lateral = lateral
    this.distance = distance
    this.closeFn = onClose
    $('atlas').hidden = false
    $('choice').textContent = distance === null ? 'Select course' : 'Back to run'
    $('lineList').replaceChildren(
      ...this.courses.map((l) => {
        const b = document.createElement('button')
        b.className = 'line'
        b.disabled = distance !== null
        b.innerHTML =
          '<span>' +
          runNumber(l) +
          (air?.completed?.has(l.id) ? '✓' : '') +
          '</span><div><b>' +
          l.name +
          '</b><small>' +
          alongText(l.km * 1000) +
          ' · ' +
          height(l.drop) +
          ' ↓ · ' +
          Math.round(l.meanAngle) +
          '°' +
          '</small></div>'
        b.onclick = () => this.choose(l)
        return b
      }),
    )
    const orbit = document.createElement('button')
    orbit.className = 'line'
    orbit.id = 'orbit'
    orbit.innerHTML = '<span>3D</span><div><b>Scout course</b><small>Orbit terrain</small></div>'
    orbit.onclick = () => {
      $('explore').value = this.is3D ? 'line' : '3d'
      this.explore()
    }
    $('lineList').append(orbit)
    this.choose(course, distance === null)
    $('closeMap').focus({ preventScroll: true })
  }
  toggleLayers(open = $('layerMenu').hidden) {
    $('layerMenu').hidden = !open
    $('layers').setAttribute('aria-expanded', open)
    if (open && this.keyOpen) this.toggleKey(false)
    if (open) $('layerTrails').focus?.()
  }
  toggleKey(open = !this.keyOpen) {
    this.keyOpen = open
    $('mapKey').hidden = !open
    $('keyToggle').setAttribute('aria-expanded', open)
    // Build it before painting so names keep clear of its final size.
    if (open) this.renderKey()
    if (open) this.toggleLayers(false)
    if (!this.is3D) this.paint()
  }
  // The key lists what the last paint drew (legend.js), rebuilt only when that changes.
  renderKey() {
    const signature = legendSignature(this.keys, this.band, this.lineBand)
    if (signature === this.keySignature) return
    this.keySignature = signature
    const ratio = window.devicePixelRatio || 1
    const { w, h } = keyStyle.swatch
    const sections = legendFor(this.keys, this.band, this.lineBand).map(({ title, entries }) => {
      const section = document.createElement('section')
      const heading = document.createElement('h4')
      heading.textContent = title
      const list = document.createElement('ul')
      list.append(
        ...entries.map((entry) => {
          const row = document.createElement('li')
          const swatch = document.createElement('canvas')
          const [sw, sh] = entry.wide ? [w * 4, h + 8] : [w, h]
          swatch.width = Math.ceil(sw * ratio)
          swatch.height = Math.ceil(sh * ratio)
          swatch.style && Object.assign(swatch.style, { width: sw + 'px', height: sh + 'px' })
          swatch.setAttribute('aria-hidden', 'true')
          const c = swatch.getContext('2d')
          c.setTransform(ratio, 0, 0, ratio, 0, 0)
          entry.draw(c, sw, sh, this.band)
          const name = document.createElement('span')
          name.textContent = entry.label
          if (entry.wide) row.className = 'wide'
          row.append(swatch, name)
          return row
        }),
      )
      section.append(heading, list)
      return section
    })
    const note = document.createElement('p')
    note.className = 'mapKeyNote'
    note.textContent = 'The key lists what the map shows at this scale.'
    $('mapKeyBody').replaceChildren(...sections, note)
  }
  // The readout's height over the map's foot, from its last paint.
  readoutHeight() {
    const r = $('readout').getBoundingClientRect?.(),
      t = $('topo').getBoundingClientRect?.()
    const top = r && t ? t.bottom - r.top : 0
    return top > 0 && top < this.h / 3 ? top + 4 : 66
  }
  // The zoom tools' boxes in map pixels, grown by `pad`: one a button, as a phone wraps them
  // in two columns. Null where the page has no layout.
  toolRects(pad = 5) {
    const t = $('topo').getBoundingClientRect?.()
    const boxes = ['keyToggle', 'zoomIn', 'zoomOut', 'fit', 'layers'].map((id) =>
      $(id).getBoundingClientRect(),
    )
    if (!t || boxes.some((b) => !(b.right > b.left))) return null
    return boxes.map((b) =>
      rect(b.left - t.left - pad, b.top - t.top - pad, b.right - t.left + pad, b.bottom - t.top + pad),
    )
  }
  // The readout at its tallest: up to five lines with a glacier and the drainage line, or on a
  // narrow map its last height, up to three lines (#287).
  readoutRect(least = 0) {
    return this.w < NARROW
      ? rect(undefined, this.h - Math.max(least, this.readoutHeight()), this.w - 60)
      : rect(undefined, this.h - 132, 390)
  }
  // What lies over the course map, for framing a course clear of it: the place menu with the
  // north mark, the close button, the tools, the readout and the locator inset.
  courseFurniture() {
    const tools = this.toolRects()
    if (!tools || this.air) return []
    const box = insetBox(this.view())
    return [
      rect(undefined, undefined, 256, 62),
      rect(this.w - 72, undefined, undefined, 62),
      { ...this.readoutRect(66), ...(this.w < NARROW && { right: this.w - 124 }) },
      ...tools,
      ...(box ? [rect(box.x - 6, box.y - 6, box.x + box.w + 6, box.y + box.h + 6)] : []),
    ]
  }
  // The open key's box in map pixels, for the label engine.
  keyRect() {
    const k = $('mapKey').getBoundingClientRect(),
      t = $('topo').getBoundingClientRect()
    return rect(k.left - t.left - 4, k.top - t.top - 4, k.right - t.left + 4, k.bottom - t.top + 4)
  }
  close() {
    this.air = null
    this.request?.abort()
    this.is3D = false
    this.survey?.clear()
    $('atlas').hidden = true
    this.closeFn?.()
  }
  choose(l, overview = false) {
    this.line = l
    // The snow layer is for the descents with a snowpack, runs 8 to 14.
    $('layerSnow').disabled = !l.snow
    if (!l.snow) $('layerSnow').checked = this.layers.snow = false
    ;[...$('lineList').children].forEach((b, j) => b.setAttribute('aria-pressed', this.courses[j] === l))
    $('description').textContent =
      (l.difficulty ? 'Off-piste ' + l.difficulty + '/6 · ' : '') + l.level + ' · ' + l.desc
    listFeatures(this)
    $('zoneNote').textContent = zoneNote(l, this.westOf, placeCard(this.park, l).side)
    $('explore').value = overview ? 'area' : this.is3D ? '3d' : 'line'
    this.explore()
  }
  explore() {
    this.w = $('topo').clientWidth
    this.h = $('topo').clientHeight
    for (const el of [$('topo'), $('profile')]) {
      el.width = el.clientWidth * 2
      el.height = el.clientHeight * 2
    }
    const value = $('explore').value
    if (this.air) {
      this.previewingCourse = ['line', 'area', '3d'].includes(value)
      $('choice').textContent = this.previewingCourse
        ? 'Guide me here · ' + runNumber(this.line)
        : 'Back to flight'
    }
    this.request?.abort()
    this.survey?.clear()
    const request = (this.request = new AbortController())
    this.is3D = value === '3d'
    $('survey').hidden = !this.is3D
    $('orbit').setAttribute('aria-pressed', this.is3D)
    $('orbit').querySelector('b').textContent = this.is3D ? 'Back to map' : 'Scout course'
    $('orbit').querySelector('small').textContent = this.is3D ? 'Course view' : 'Orbit terrain'
    this.cursor = null
    this.trail = null
    if (this.is3D) {
      this.profile()
      Promise.all([
        import('./survey.js'),
        import('./materials.js').then((m) => m.materials(this.line, this.graphics.detail, request.signal)),
      ])
        .then(([{ Survey }, assets]) => {
          if (request.signal.aborted) {
            assets.release()
            return
          }
          this.survey ??= new Survey()
          this.survey.open(this.line, this.places, this.distance, assets, (update) =>
            this.drape(this.line, update),
          )
        })
        .catch((e) => {
          if (request.signal.aborted) return
          console.error(e)
          $('explore').value = 'line'
          this.explore()
        })
      return
    }
    const trail = this.tracks.find((t) => t.id === Number(value))
    const summit = this.places.find((p) => p.name === value)
    this.trail = null
    if (trail && trail.pts.length > 1) {
      const sample = samplePath(this.line.grid, trail.pts)
      this.trail = { ...sample, ranges: [], at: (m) => sample.pts[Math.round(m / 2)] }
      Object.assign(this, fit(this.trail, this.w, this.h))
    } else if (summit) {
      this.x = summit.xy[0]
      this.z = summit.xy[1]
      this.k = Math.min(this.w, this.h) / 2400
    } else if (value === 'area' && !this.air) {
      // The park view frames the boundary with a 4 percent margin (#287), and
      // on a narrow map keeps it clear of the place menu and the tools.
      Object.assign(
        this,
        parkFrame(this.boundary, this.w, this.h, 0.04, this.w < NARROW ? PHONE_FRAME : null),
      )
    } else if (value.startsWith('district:')) {
      const frame = districtFrames(this.courses).find((f) => 'district:' + f.id === value)
      Object.assign(this, districtView(frame, this.w, this.h, LEGACY.wide * 0.93))
    } else if (value === 'area') {
      this.x = W / 2
      this.z = H / 2
      this.k = Math.min(this.w / W, this.h / H)
    } else Object.assign(this, clearFit(this.line, this.w, this.h, this.courseFurniture()))
    this.probe = this.cursor = null
    this.paint()
  }
  // The 3D scout's map drape (#294): the course map's contours and slope
  // classes for a square around the course, on a clear canvas at the course
  // band, painted again as relief tiles arrive. update() follows each paint.
  drape(l, update) {
    const { metresPerPixel, pixels, cover, least } = sceneStyle.drape
    const a = l.at(0),
      b = l.at(l.length)
    const size = Math.max(least, Math.hypot(b.x - a.x, b.z - a.z) * cover)
    const w = Math.round(size / metresPerPixel),
      px = Math.min(pixels, w * 2)
    const x0 = (a.x + b.x) / 2 - size / 2,
      z0 = (a.z + b.z) / 2 - size / 2
    const view = makeView({
      x: x0 + size / 2,
      z: z0 + size / 2,
      k: w / size,
      w,
      h: w,
      pixelWidth: px,
      pixelHeight: px,
    })
    const canvas = makeCanvas(px, px),
      scratch = makeCanvas(px, px)
    let live = true
    const paint = () => {
      if (!live) return
      // The relief asks for the band's tiles; their contour overlays follow.
      const s = scratch.getContext('2d')
      s.setTransform(px / w, 0, 0, px / w, 0, 0)
      this.relief(s, view, paint)
      const c = canvas.getContext('2d')
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, px, px)
      compose(
        c,
        view,
        { relief: this.relief, line: l, layers: { slope: true }, makeCanvas },
        presets.scoutDrape,
      )
      update?.()
    }
    paint()
    return {
      canvas,
      x0,
      z0,
      size,
      dispose: () => {
        live = false
        canvas.width = scratch.width = 0
      },
    }
  }
  // The course map zooms out to a little past the park frame; the flight chart to the whole survey.
  minScale() {
    const survey = Math.min(this.w / W, this.h / H)
    return this.air ? survey : Math.max(survey, parkFrame(this.boundary, this.w, this.h).k * 0.8)
  }
  zoom(f, a = this.w / 2, b = this.h / 2) {
    const k = clamp(this.k * f, this.minScale(), 2.6)
    this.x += (a - this.w / 2) * (1 / this.k - 1 / k)
    this.z += (b - this.h / 2) * (1 / this.k - 1 / k)
    this.k = k
    this.paint()
  }
  // Frame a district with its numbered pins (#287).
  showDistrict(id) {
    $('explore').value = 'district:' + id
    this.explore()
    this.keyFocus = null
    announce(districtById(id).name + ' district. Tab moves between its courses, Enter opens one.')
  }
  // Keyboard (#300, src/atlas-access.js): Tab walks the pins and features, arrows pan.
  key(e) {
    if (!mapKey(this, e)) return
    e.preventDefault?.()
    e.stopPropagation?.()
  }
  inspect(a, b) {
    this.cursor = null
    this.probe = this.view().inverse(a, b)
    // A probe on the race line moves the profile's cursor with it (#289).
    const view = this.view(),
      line = this.trail ?? this.line
    if (!this.air && !isWide(view)) {
      let best = 12
      for (let i = 0; i < line.pts.length; i++) {
        const [x, y] = view.xy(line.pts[i].x, line.pts[i].z)
        const d = Math.hypot(x - a, y - b)
        if (d < best) [best, this.cursor] = [d, Math.min(i * 2, line.length)]
      }
    }
    this.paint()
  }
  // The cross-section (#289), drawn in CSS pixels by src/carto/profile.js.
  profile() {
    const l = this.trail ?? this.line,
      v = $('profile'),
      c = v.getContext('2d')
    const p = this.cursor ?? (this.trail ? null : this.distance)
    if (this.trail) {
      const { up, down } = climbs(l)
      $('profileHeading').textContent =
        'NPS section · ' + alongText(l.length) + ' · ↑ ' + height(up) + ' · ↓ ' + height(down)
    } else
      $('profileHeading').textContent =
        'Mean ' + l.meanAngle.toFixed(1) + '°  ·  Steepest ' + l.maxAngle + '°  ·  Trees ' + l.forest + '%'
    $('profileLabel').innerHTML =
      '<span>' +
      height(l.pts[0].alt) +
      '</span><span>' +
      (p != null ? profileReadout(l, p, this.line.grid) + lifeZone(this, l, p) : 'Elevation') +
      '</span><span>' +
      height(l.pts.at(-1).alt) +
      '</span>'
    label(v, 'Elevation profile. ' + $('profileHeading').textContent)
    const ratio = v.width / (v.clientWidth || v.width)
    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    const mid = l.pts[l.pts.length >> 1]
    drawProfile(c, v.width / ratio, v.height / ratio, l, {
      trail: !!this.trail,
      grid: this.line.grid,
      cursor: p,
      names: this.names,
      west: this.westOf(mid.x, mid.z),
    })
  }
  paint() {
    if (this.is3D) {
      if (this.survey) {
        this.survey.cursor = this.cursor
        this.survey.draw()
      }
      this.profile()
      return
    }
    const { line: l, k, w, h } = this
    this.x = clamp(this.x, 0, W)
    this.z = clamp(this.z, 0, H)
    const canvas = $('topo'),
      view = this.view(canvas)
    const wide = isWide(view)
    // Keep pins off the place menu, zoom tools and survey readout, and names
    // off those and the legend.
    const tools = this.toolRects()
    const exclude = {
      pin: this.air
        ? [
            rect(undefined, undefined, undefined, 78),
            ...(this.toolRects(20) ?? [rect(w - 70, h - 252)]),
            rect(undefined, h - 82, 190),
          ]
        : // The course map's pins and badges (#287) keep off the place menu and the tools.
          [rect(undefined, undefined, 300, 62), ...(this.toolRects(20) ?? [rect(w - 70, h - 252)])],
      place: [
        rect(undefined, h - 25),
        rect(undefined, undefined, 300, 62),
        this.readoutRect(),
        ...(tools ?? [rect(w - 74, h - 252)]),
        rect(w - 72, undefined, undefined, 72),
      ],
    }
    // The locator inset (#287) in the top right corner of the course map.
    const box = !this.air && insetBox(view)
    if (box) {
      const r = rect(box.x - 6, box.y - 6, box.x + box.w + 6, box.y + box.h + 6)
      exclude.pin.push(r)
      exclude.place.push(r)
    }
    if (this.keyOpen) {
      const box = this.keyRect()
      exclude.pin.push(box)
      exclude.place.push(box)
      // Pins of courses under the open key stay hidden rather than crowd its edge.
      exclude.under = [box]
    }
    exclude.badge = exclude.pin
    // Names and pins keep off the scale bar.
    const s = this.air ? flightPlate(view) : scalePlate(view, l)
    exclude.place.push(rect(undefined, s.t - 4, s.r + 4, s.b + 4))
    if (this.air) {
      // Nor under the readout, which grows with its text.
      const r = this.readoutRect()
      exclude.avoid = [
        { l: 0, t: s.t, r: s.r, b: s.b },
        { l: 0, t: r.top, r: r.right, b: h },
      ]
    } else exclude.pin.push(rect(undefined, s.t - 4, s.r + 4, s.b + 4))
    // The course's distance marks and range numbers keep off what the names do (#287).
    exclude.mark = exclude.place
    const out = compose(
      canvas.getContext('2d'),
      view,
      {
        relief: this.relief,
        repaint: this.repaint,
        track: this.track,
        boundary: this.boundary,
        park: this.park,
        tracks: this.tracks,
        showTrails: this.showTrails,
        courses: this.courses,
        line: l,
        active: this.air?.target ?? l.id,
        air: this.air,
        trail: this.trail,
        places: this.places,
        names: this.air ? this.flight.chartNames() : this.layers.names ? this.names : null,
        grid: this.air ? l.grid : undefined,
        cache: this.chartCache,
        surface: canvasFor,
        ruler: this.air ? this.ruler : null,
        focus: $('explore').value,
        distance: this.distance,
        lateral: this.lateral,
        probe: this.probe,
        exclude,
        keyFocus: this.keyFocus,
        focusPoint: focused(this),
        done: this.done,
        layers: this.layers,
        makeCanvas,
        westOf: this.westOf,
        stone: stoneFor(this),
        bedrockLines: linesFor(this),
        sightings: this.layers.sightings ? this.sightings() : null,
      },
      this.air ? presets.flightChart : presets.courseMap,
    )
    this.pins = out.pins ?? []
    this.badges = out.badges ?? []
    this.keys = out.keys
    bedrockToggle(this, view)
    this.band = view.band
    this.lineBand = this.relief.band?.(view)
    if (this.keyOpen) this.renderKey()
    const here = this.distance === null ? null : along(l, this.distance, this.lateral)
    const focus = focused(this)
    const pt =
      this.probe ??
      (focus && [focus.x, focus.z]) ??
      (here && $('explore').value === 'line' ? [here.x, here.z] : [this.x, this.z])
    const valid = pt[0] >= 0 && pt[0] <= W && pt[1] >= 0 && pt[1] <= H
    let near = ''
    if (!wide && this.showTrails && valid && this.probe)
      for (const t of this.tracks) {
        if (t.pts.some(([x, z]) => Math.hypot(x - pt[0], z - pt[1]) * k < 12))
          near = t.label + ' · NPS trail\n'
      }
    if (!wide && l.snow && !this.trail && this.probe) {
      const t = l.snow.trees.find((t) => Math.hypot(t.wx - pt[0], t.wz - pt[1]) < Math.max(t.radius, 5 / k))
      if (t) near = 'Tree well · ' + short(t.radius) + ' radius\n'
      else if (this.cursor != null) {
        const s = l.snow.sample(this.cursor, 0)
        near =
          (s.ice > 0.42 ? 'Ice' : s.moguls > 0.5 ? 'Moguls' : 'Powder') +
          ' · ' +
          depth(Math.round(s.powder * 100)) +
          ' loose snow\n'
      }
    }
    // A probed glacier or named lake, from the vector pack.
    if (valid && this.probe) {
      const lake = lakeAt(this.park, ...pt)
      near = (lake ? lake.name + '\n' : '') + glacierReadout(glacierAt(this.park, ...pt)) + near
      near = structureLine(this, ...pt, k) + bedrockLine(this, ...pt) + near
      // A probed sighting (#296): the species, the day first seen and how often.
      const seen = this.layers.sightings && sightingAt(this.sightings(), view, ...view.xy(...pt))
      if (seen)
        near =
          seen.species.name +
          ' · seen ' +
          dateOf(seen.time) +
          (seen.count > 1 ? ' · ' + seen.count + ' times' : '') +
          '\n' +
          near
    }
    const [px, pz] = pt
    // The slope overlay (#288) classes the same angle.
    const { angle, aspect } = slopeAt(l.grid, px, pz)
    const kind = ['Open', 'Forest', 'Rock', 'Water', 'Snow / ice'][cover(l.grid, px, pz)]
    const ground =
      height(elevation(l.grid, ...pt)) +
      ' · ' +
      angle.toFixed(1) +
      '° ' +
      (angle > 1 ? aspect : '') +
      ' · ' +
      zoneLine(this, kind, px, pz, w < NARROW)
    // The sea it drains to (#283).
    const sea = drainage(this.park, ...pt)
    // On a narrow map the readout keeps to three lines: no coordinates, the sea
    // after the ground line and at most two feature lines.
    const narrow = w < NARROW
    $('readout').textContent = valid
      ? narrow
        ? [
            ...near.split('\n').filter(Boolean).slice(0, 2),
            ground + (sea ? ' · → ' + seaName(this.park, ...pt) : ''),
          ].join('\n')
        : near + coordinates(...pt) + ' · grid north up\n' + ground + (sea ? '\n' + sea : '')
      : 'Outside survey'

    describe(this, view)
    this.profile()
  }
  // The settings the maps read (#300): units, coordinates, colours, the minimap's mode and
  // reduced motion, from the player's options and the system. main.js calls it at the start
  // and on every change of a setting.
  configure(options) {
    this.options = options
    const before = usUnits() + paletteKey()
    this.relief.limit?.(TILE_BUDGET[options.quality] ?? TILE_BUDGET[1])
    setUnits(options.units)
    setCoordinates(options.coordinates)
    setColourSafe(options.palette === 'colour-safe')
    this.stillQuery ??= window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? {}
    this.stillQuery.onchange = () => this.configure(this.options)
    // With reduced motion no map turns or eases: track-up and automatic headings give north-up.
    this.still = !!(options.reduceMotion || this.stillQuery.matches)
    this.miniMode = this.still && options.minimap === 'track' ? 'north' : options.minimap
    $('speedUnit').textContent = speedName().toUpperCase()
    if (before === usUnits() + paletteKey()) return
    this.relief.refresh?.()
    this.preview()
    if (!$('atlas').hidden) this.paint()
  }
  // Milliseconds the maps took since the last call: tiles painted and maps drawn (#301).
  spent() {
    return (this.relief.spent?.() ?? 0) + drawTime() || undefined
  }
  // Gives the map tiles back when a race or a flight loads; the minimaps paint what they need.
  free() {
    this.relief.free?.()
    this.run?.bases.clear()
  }
  // The current course-map view of the #topo canvas.
  view(canvas = $('topo')) {
    const { x, z, k, w, h } = this
    return makeView({ x, z, k, w, h, pixelWidth: canvas.width, pixelHeight: canvas.height })
  }
  // The HUD minimap (#291) and the cockpit panel's moving map (#293), in src/flight-maps.js.
  // The flight HUD (src/flight-guidance.js), here so it loads with the maps, off the entry chunk.
  flightHud(canvas, park) {
    return flightGuidance(canvas, this, park)
  }
  flightLesson(...args) {
    return flightLesson(...args)
  }
  followFlight(canvas, flight, target, completed, path = null, options = {}) {
    return this.flight.mini(canvas, { flight, target, completed, path, ...options })
  }
  cockpitMap(canvas, flight, target, completed, path = null, options = {}) {
    return this.flight.cockpit(canvas, { flight, target, completed, path, ...options })
  }
  // others: the rest of a heat's field as { d, lateral, colour }, drawn under the player (#184).
  // The minimap (#290) is track-up unless this.miniMode is 'north' (the whole course,
  // north-up) or 'off'. readout: false leaves the height strip for a later call.
  follow(l, distance, lateral = 0, grade = 0, others = [], readout = true) {
    const canvas = $('mini')
    const mode = this.miniMode ?? 'track'
    if (canvas.hidden !== (mode === 'off')) canvas.hidden = mode === 'off'
    if (mode !== 'off') this.drawMini(canvas, l, distance, lateral, others, mode === 'north')
    if (!readout) return
    const p = along(l, distance, lateral)
    $('alt').textContent =
      height(elevation(l.grid, p.x, p.z)) +
      '  ·  ' +
      (grade >= 0 ? '↘ ' : '↗ ') +
      Math.abs((Math.atan(grade) * 180) / Math.PI).toFixed(1) +
      '°  ·  ' +
      height(distance)
    label(
      canvas,
      (mode === 'north' ? 'Minimap, grid north up. ' : 'Minimap, track up. ') +
        distanceText(Math.round(distance / 100) * 100) +
        ' down ' +
        l.name,
    )
  }
  // A minimap's CSS size, read again after a resize only, so drawing every
  // frame forces no layout. The backing store follows it at the device ratio.
  miniSize(canvas) {
    this.miniSizes ??= new Map()
    let size = this.miniSizes.get(canvas)
    if (!size) {
      const w = canvas.clientWidth
      if (!w) return { w: canvas.width, h: canvas.height }
      const ratio = window.devicePixelRatio || 1
      size = { w, h: w * skiMini.aspect }
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(w * skiMini.aspect * ratio)
      this.miniSizes.set(canvas, size)
      window.addEventListener('resize', () => this.miniSizes.delete(canvas), { once: true })
    }
    return size
  }
  // The minimap in replay (#290), drawn from the tape's state at the playhead
  // alone, so a seek either way shows the same map for the same frame.
  // colours: the rivals' crew colours, in tape order.
  followReplay(canvas, l, state, colours = []) {
    const mode = this.miniMode ?? 'track'
    if (canvas.hidden !== (mode === 'off')) canvas.hidden = mode === 'off'
    if (mode === 'off' || !state) return
    const others = (state.rivals ?? []).flatMap((r, i) =>
      r && Number.isFinite(r.d)
        ? [{ d: r.d, lateral: r.lateral ?? 0, colour: colours[i] ?? legacy.course }]
        : [],
    )
    // The tape's state has no lateral getter; it is race.js lateralOf.
    const lateral = (state.x ?? 0) + (state.line?.offset?.(state.d) ?? 0)
    this.drawMini(canvas, l, state.d, lateral, others, mode === 'north')
  }
  drawMini(canvas, l, distance, lateral, others, north) {
    const { w, h } = this.miniSize(canvas)
    const view = skiMiniView({
      course: l,
      distance,
      lateral,
      w,
      h,
      north,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
    })
    const state = { relief: this.relief, park: this.park, line: l, distance, lateral, others }
    if (north) {
      compose(canvas.getContext('2d'), view, state, presets.skiMini)
      return
    }
    const compact = w < skiMini.compact
    if (compact) state.relief = null
    compose(canvas.getContext('2d'), view, state, compact ? presets.skiCompact : presets.skiTrack)
  }
  // Place cards (#297): the card's HTML for a panel, its locator map once the panel shows,
  // the pause menu's "Where am I" line and the flight callouts, once each a tour.
  placeCardHtml(l, options) {
    return placeCardHtml(placeCard(this.park, l), options)
  }
  drawPlaceMap(root, l) {
    const canvas = root?.querySelector('.placeMap')
    if (canvas?.clientWidth) this.drawCard(canvas, l)
  }
  // Wildlife (#296): the player's race's sightings after each step, every course's sightings
  // for the course map, and the guides' range card.
  sight(race) {
    this.seen ??= new WeakMap()
    if (!this.seen.has(race)) this.seen.set(race, new Set())
    return sight(race, this.records, this.seen.get(race))
  }
  sightings() {
    return this.courses.flatMap((c) => sightingsOn(this.records, c.id).map((s) => ({ ...s, course: c.id })))
  }
  guide(name, course, wild) {
    this.guideStop = name + wild
    let card = $('guideRange')
    if (!card) {
      card = document.createElement('aside')
      card.id = 'guideRange'
      $('forestGuide').append(card)
    }
    // A phone folds the card to its button; it stays open or folded from stop to stop.
    card.innerHTML = guideRangeHtml(name, course, wild, this.records, this.courses, !!this.guideOpen)
    card.classList.toggle('open', !!this.guideOpen)
    const toggle = card.querySelector('#guideRangeToggle')
    if (toggle)
      toggle.onclick = () => {
        this.guideOpen = !this.guideOpen
        toggle.setAttribute('aria-expanded', this.guideOpen)
        card.classList.toggle('open', this.guideOpen)
        this.guideMap(name, course, wild)
      }
    this.guideMap(name, course, wild)
  }
  // The card's map, drawn once the card shows it and again as relief tiles arrive.
  guideMap(name, course, wild) {
    const v = $('guideRange')?.querySelector('.rangeMap')
    if (!v?.clientWidth) return
    const { range } = guideRange(name, course, wild)
    // The eagles' flyby stretches are a few hundred metres: their map frames the course.
    const view = range?.flybys ? this.courseView(v, course) : this.cardView(v, course)
    compose(
      v.getContext('2d'),
      view,
      {
        relief: this.relief,
        repaint: () => this.guideStop === name + wild && this.guideMap(name, course, wild),
        line: course,
        park: this.park,
        courses: this.courses,
        boundary: this.boundary,
        range,
        westOf: this.westOf,
        makeCanvas,
      },
      presets.guide,
    )
  }
  whereAmI(x, z, height) {
    return whereAmI(this.park, this.courses, x, z, height)
  }
  placeCallout(x, z, dt, options) {
    this.callouts ??= placeCallouts(this.park)
    return this.callouts.update(x, z, dt, options)
  }
  resetCallouts() {
    this.callouts = null
  }
  // The run map (#299): the results screen's map of the run, and the replay panel that follows
  // the playhead and seeks where the track is tapped.
  runMap(el, tape, { ghost, rules, colours, title, time }) {
    ghost ??= readGhost(globalThis.localStorage, tape.course.id, rules)
    this.run = new RunMap(this, tape, { ghost, colours })
    this.run.mount(el, { title, time })
    return this.run
  }
  replayTrack(replay, tape, colours) {
    if (this.run?.tape !== tape) this.run = new RunMap(this, tape, { colours })
    this.replayPanel?.close()
    this.replayPanel = replayTrack(this.run, replay)
  }
  drawReplayTrack(state) {
    this.replayPanel?.draw(state)
  }
  closeReplayTrack() {
    this.replayPanel?.close()
    this.replayPanel = null
  }
}
