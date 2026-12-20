import { bandTracker, isWide } from './carto/bands.js'
import { compose, presets } from './carto/compose.js'
import { along, runNumber, stroke } from './carto/draw.js'
import { rect } from './carto/labels.js'
import { glacierAt, glacierReadout } from './carto/layers/glaciers.js'
import { lakeAt } from './carto/layers/water.js'
import { gazetteerNames } from './carto/names.js'
import { SEA_NAMES, drainage } from './carto/layers/divide.js'
import { watershed } from './carto/data.js'
import { legendFor, legendSignature } from './carto/legend.js'
import { key as keyStyle, legacy, skiMini } from './carto/style.js'
import { skiMiniView } from './carto/minimap.js'
import { fit, makeView } from './carto/view.js'
import { compass } from './compass.js'
import { courseFromSearch } from './course-identity.js'
import { dropFor, flightGuide } from './flight-sites.js'
import { tileAt, cover } from './terrain.js'
import { W, H, places, coords, clamp, elevation, samplePath } from './geo.js'

const $ = (id) => document.getElementById(id)
// Maps narrower than this, in CSS pixels, keep the readout to three lines.
const NARROW = 480
const seaName = (park, x, z) => SEA_NAMES[watershed(park, x, z)]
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
    // `trails` is atlasView() of the park pack (src/carto/data.js), in local metres.
    const peaks = trails.peaks
      .map(({ name, x, z, feet }) => ({ name, type: 'peak', xy: [x, z], feet }))
      .filter((p) => !places.some((q) => Math.hypot(q.xy[0] - p.xy[0], q.xy[1] - p.xy[1]) < 130))
    const water = trails.lakes
      .map(({ name, x, z }) => ({ name, type: 'water', xy: [x, z] }))
      .filter((p) => !places.some((q) => q.name === p.name))
    this.places = [
      ...water.slice(0, 10),
      ...peaks.slice(0, 10),
      ...places,
      ...water.slice(10),
      ...peaks.slice(10),
    ]
    // The 2D maps name places from the gazetteer; the 3D views keep this.places.
    this.names = gazetteerNames(trails.gazetteer)
    this.pins = []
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
    for (const p of this.places.slice().sort((a, b) => a.name.localeCompare(b.name)))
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
    $('explore').onchange = () => this.explore()
    this.relief = relief
    this.track = bandTracker()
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
      if (pin && this.mode === 'course') {
        this.choose(pin.line)
        return
      }
      tap = this.mode === 'flight' && !pointers.size && pin ? { x, z, line: pin.line } : null
      pointers.set(e.pointerId, local(e))
      canvas.setPointerCapture(e.pointerId)
      this.inspect(...local(e))
    }
    canvas.onpointerup = canvas.onpointercancel = (e) => {
      pointers.delete(e.pointerId)
      if (tap && e.type === 'pointerup') this.choose(tap.line)
      tap = null
    }
    canvas.onpointermove = (e) => {
      const pos = local(e),
        prev = pointers.get(e.pointerId)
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
    $('zoomIn').onclick = () => this.zoom(1.6)
    $('zoomOut').onclick = () => this.zoom(1 / 1.6)
    $('fit').onclick = () => this.choose(this.line)
    $('trails').onclick = () => {
      this.showTrails = !this.showTrails
      $('trails').setAttribute('aria-pressed', this.showTrails)
      this.paint()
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
      if (e.code === 'Escape' && this.keyOpen) {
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
    $('courseCount').textContent = 'Course ' + runNumber(l) + ' / ' + this.courses.length
    $('distance').textContent = l.km + ' km'
    $('drop').textContent = l.drop + ' m'
    v.width = 264
    v.height = 172
    const view = makeView({ ...fit(l, v.width, v.height), w: v.width, h: v.height })
    compose(
      v.getContext('2d'),
      view,
      { relief: this.relief, repaint: this.repaintCard, line: l, park: this.park },
      presets.card,
    )
  }
  openFlight({ flight, target, completed, onGuide, onClose, names = true, onNames, path = null }) {
    const line = this.courses.find((l) => l.id === target)
    const { distance, bearing } = flightGuide(flight, target)
    $('destination').textContent = '◎ ' + runNumber(line) + ' ' + line.name
    $('bearing').textContent = Math.round(distance).toLocaleString() + ' m · Bearing ' + compass(bearing)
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
    this.mode = air ? 'flight' : distance === null ? 'course' : 'run'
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
          l.km +
          ' km · ' +
          l.drop +
          ' m ↓ · ' +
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
  toggleKey(open = !this.keyOpen) {
    this.keyOpen = open
    $('mapKey').hidden = !open
    $('keyToggle').setAttribute('aria-expanded', open)
    // Build it before painting so names keep clear of its final size.
    if (open) this.renderKey()
    if (!this.is3D) this.paint()
  }
  // The key lists what the last paint drew (legend.js), rebuilt only when that changes.
  renderKey() {
    const signature = legendSignature(this.keys, this.band)
    if (signature === this.keySignature) return
    this.keySignature = signature
    const ratio = window.devicePixelRatio || 1
    const { w, h } = keyStyle.swatch
    const sections = legendFor(this.keys, this.band).map(({ title, entries }) => {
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
    ;[...$('lineList').children].forEach((b, j) => b.setAttribute('aria-pressed', this.courses[j] === l))
    $('description').textContent =
      (l.difficulty ? 'Off-piste ' + l.difficulty + '/6 · ' : '') + l.level + ' · ' + l.desc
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
          this.survey.open(this.line, this.places, this.distance, assets)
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
    } else if (value === 'area') {
      this.x = W / 2
      this.z = H / 2
      this.k = Math.min(this.w / W, this.h / H)
    } else Object.assign(this, fit(this.line, this.w, this.h))
    this.probe = this.cursor = null
    this.paint()
  }
  zoom(f, a = this.w / 2, b = this.h / 2) {
    const k = clamp(this.k * f, Math.min(this.w / W, this.h / H), 2.6)
    this.x += (a - this.w / 2) * (1 / this.k - 1 / k)
    this.z += (b - this.h / 2) * (1 / this.k - 1 / k)
    this.k = k
    this.paint()
  }
  inspect(a, b) {
    this.cursor = null
    this.probe = this.view().inverse(a, b)
    this.paint()
  }
  profile() {
    const l = this.trail ?? this.line,
      v = $('profile'),
      w = v.width,
      h = v.height,
      c = v.getContext('2d')
    const p = this.cursor ?? (this.trail ? null : this.distance)
    $('profileHeading').textContent = this.trail
      ? 'NPS section · ' + (l.length / 1000).toFixed(2) + ' km'
      : 'Mean ' + l.meanAngle.toFixed(1) + '°  ·  Steepest ' + l.maxAngle + '°  ·  Trees ' + l.forest + '%'
    const min = Math.min(...l.pts.map((p) => p.alt)) - 10,
      max = Math.max(...l.pts.map((p) => p.alt)) + 10
    $('profileLabel').innerHTML =
      '<span>' +
      l.start +
      ' m</span><span>' +
      (p != null ? Math.round(l.at(p).alt) + ' m at ' + (p / 1000).toFixed(2) + ' km' : 'Elevation') +
      '</span><span>' +
      l.finish +
      ' m</span>'
    c.clearRect(0, 0, w, h)
    c.beginPath()
    l.pts.forEach(({ alt }, i) => c.lineTo(((i * 2) / l.length) * w, (h * (max - alt)) / (max - min)))
    stroke(c, this.trail ? '#63eaff' : legacy.acid, 4)
    c.lineTo(w, h)
    c.lineTo(0, h)
    c.closePath()
    const grad = c.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, this.trail ? '#63eaff66' : '#dcff3266')
    grad.addColorStop(1, '#dcff3210')
    c.fillStyle = grad
    c.fill()
    for (const d of [...l.ranges, p]) {
      if (d == null) continue
      const a = (d / l.length) * w
      c.beginPath()
      c.moveTo(a, 0)
      c.lineTo(a, h)
      stroke(c, d === p ? 'white' : '#ff914f', 3, d === p ? [] : [7, 6])
    }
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
    const exclude = {
      pin: this.air
        ? [rect(undefined, undefined, undefined, 78), rect(w - 70, h - 252), rect(undefined, h - 82, 190)]
        : [],
      place: [
        rect(undefined, h - 25),
        rect(undefined, undefined, 300, 62),
        // The readout, up to five lines with a glacier and the drainage line.
        rect(undefined, h - 132, 330),
        rect(w - 74, h - 252),
        rect(w - 72, undefined, undefined, 72),
      ],
    }
    if (this.keyOpen) {
      const box = this.keyRect()
      exclude.pin.push(box)
      exclude.place.push(box)
    }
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
        names: this.names,
        focus: $('explore').value,
        distance: this.distance,
        lateral: this.lateral,
        probe: this.probe,
        exclude,
      },
      this.air ? presets.flightChart : presets.courseMap,
    )
    this.pins = out.pins ?? []
    this.keys = out.keys
    this.band = view.band
    if (this.keyOpen) this.renderKey()
    const here = this.distance === null ? null : along(l, this.distance, this.lateral)
    const pt = this.probe ?? (here && $('explore').value === 'line' ? [here.x, here.z] : [this.x, this.z])
    const valid = pt[0] >= 0 && pt[0] <= W && pt[1] >= 0 && pt[1] <= H
    let near = ''
    if (!wide && this.showTrails && valid && this.probe)
      for (const t of this.tracks) {
        if (t.pts.some(([x, z]) => Math.hypot(x - pt[0], z - pt[1]) * k < 12))
          near = t.label + ' · NPS trail\n'
      }
    if (!wide && l.snow && !this.trail && this.probe) {
      const t = l.snow.trees.find((t) => Math.hypot(t.wx - pt[0], t.wz - pt[1]) < Math.max(t.radius, 5 / k))
      if (t) near = 'Tree well · ' + t.radius.toFixed(1) + ' m radius\n'
      else if (this.cursor != null) {
        const s = l.snow.sample(this.cursor, 0)
        near =
          (s.ice > 0.42 ? 'Ice' : s.moguls > 0.5 ? 'Moguls' : 'Powder') +
          ' · ' +
          Math.round(s.powder * 100) +
          ' cm loose snow\n'
      }
    }
    // A probed glacier or named lake, from the vector pack.
    if (valid && this.probe) {
      const lake = lakeAt(this.park, ...pt)
      near = (lake ? lake.name + '\n' : '') + glacierReadout(glacierAt(this.park, ...pt)) + near
    }
    const [px, pz] = pt,
      s = tileAt(l.grid, px, pz).step
    const dx = elevation(l.grid, px + s, pz) - elevation(l.grid, px - s, pz)
    const dz = elevation(l.grid, px, pz + s) - elevation(l.grid, px, pz - s)
    const angle = (Math.atan(Math.hypot(dx, dz) / (2 * s)) * 180) / Math.PI
    const aspect = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
      Math.round((Math.atan2(-dx, dz) * 4) / Math.PI + 8) % 8
    ]
    const kind = ['Open', 'Forest', 'Rock', 'Water', 'Snow / ice'][cover(l.grid, px, pz)]
    const ground =
      Math.round(elevation(l.grid, ...pt)) +
      ' m · ' +
      angle.toFixed(1) +
      '° ' +
      (angle > 1 ? aspect : '') +
      ' · ' +
      kind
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
        : near + coords(...pt) + '\n' + ground + (sea ? '\n' + sea : '')
      : 'Outside survey'

    this.profile()
  }
  // The current course-map view of the #topo canvas.
  view(canvas = $('topo')) {
    const { x, z, k, w, h } = this
    return makeView({ x, z, k, w, h, pixelWidth: canvas.width, pixelHeight: canvas.height })
  }
  followFlight(canvas, flight, target, completed, path = null) {
    // Draw in CSS-sized units independently of the canvas backing resolution.
    const w = 180,
      h = (w * canvas.height) / canvas.width
    const k = Math.min(0.044, h / 5200)
    const view = makeView({
      x: flight.x,
      z: flight.z,
      k,
      w,
      h,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
    })
    const courses = this.courses.filter((line) => {
      const site = dropFor(line.id)
      return (
        Math.hypot(site.x - flight.x, site.z - flight.z) <=
        Math.hypot(w, h) / (2 * k) + line.length + site.offset
      )
    })
    const air = { flight, target, completed, path }
    const state = {
      relief: this.relief,
      park: this.park,
      boundary: this.boundary,
      courses,
      active: target,
      air,
    }
    compose(canvas.getContext('2d'), view, state, presets.flightMini)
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
      Math.round(elevation(l.grid, p.x, p.z)) +
      ' m  ·  ' +
      (grade >= 0 ? '↘ ' : '↗ ') +
      Math.abs((Math.atan(grade) * 180) / Math.PI).toFixed(1) +
      '°  ·  ' +
      Math.round(distance) +
      ' m'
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
    // North-up keeps the whole-course map's units: 380 across, whatever the screen size.
    const css = this.miniSize(canvas)
    const { w, h } = north ? { w: 380, h: (380 * css.h) / css.w } : css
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
}
