import { courseFromSearch } from './course-identity.js'
import { tileAt, cover, west, north } from './terrain.js'
import { W, H, places, project, coords, clamp, elevation, samplePath } from './geo.js'

const $ = (id) => document.getElementById(id)
const acid = '#ddff31',
  ink = '#04172b'
function stroke(c, style, width, dash = []) {
  c.strokeStyle = style
  c.lineWidth = width
  c.setLineDash(dash)
  c.stroke()
  c.setLineDash([])
}
function dot(c, x, y, r, color, border = ink, width = 2) {
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  c.fillStyle = color
  c.fill()
  stroke(c, border, width)
}
function label(c, text, x, y, color = 'white', size = 13) {
  c.fillStyle = color
  c.font = '700 ' + size + 'px Barlow, sans-serif'
  c.lineWidth = 3
  c.strokeStyle = '#061b32bd'
  c.strokeText(text, x, y)
  c.fillText(text, x, y)
}
function bounds(course, w, h) {
  const xs = course.pts.map((p) => p.x),
    zs = course.pts.map((p) => p.z)
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...zs),
    b = Math.max(...zs)
  return { x: (l + r) / 2, z: (t + b) / 2, k: 0.7 * Math.min(w / (r - l), h / (b - t)) }
}
function mapContext(canvas, world, w = canvas.width, h = canvas.height) {
  const c = canvas.getContext('2d')
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
  const { x, z, k } = world
  const xy = (a, b) => [(a - x) * k + w / 2, (b - z) * k + h / 2]
  c.fillStyle = ink
  c.fillRect(0, 0, w, h)
  world.relief(c, xy, k, w, h)
  c.lineJoin = c.lineCap = 'round'
  c.textAlign = 'center'
  return { c, xy }
}
function route(c, xy, course, size = 4, end = course.length, color = acid, markers = true) {
  c.beginPath()
  for (let i = 0; i <= end / 2; i += 2) {
    const p = course.pts[i]
    c.lineTo(...xy(p.x, p.z))
  }
  const p = course.at(end)
  c.lineTo(...xy(p.x, p.z))
  stroke(c, ink, size + 3)
  stroke(c, color, size)
  if (markers)
    for (const m of [0, course.length]) {
      const p = course.at(m)
      dot(c, ...xy(p.x, p.z), size * 1.48, ink, color, Math.max(2, size * 0.55))
    }
}

function location(l, d, x) {
  const p = l.at(d)
  return { ...p, x: p.x - p.dz * x, z: p.z + p.dx * x }
}
function forks(c, xy, course, width) {
  for (const line of course.glades) {
    c.beginPath()
    for (let d = line.enter; d <= line.exit; d += 2) {
      const p = location(course, d, line.offset(d))
      c.lineTo(...xy(p.x, p.z))
    }
    stroke(c, '#061c32', width + 2)
    stroke(c, '#41ecff', width)
  }
}
export class Atlas {
  constructor(courses, trails, relief, graphics) {
    this.graphics = graphics
    this.courses = courses
    this.boundary = trails.boundary
    const peaks = trails.peaks
      .map(([name, lon, lat, feet]) => ({ name, type: 'peak', xy: project(lon, lat), feet }))
      .filter((p) => !places.some((q) => Math.hypot(q.xy[0] - p.xy[0], q.xy[1] - p.xy[1]) < 130))
    const water = trails.lakes
      .map(([name, lon, lat]) => ({ name, type: 'water', xy: project(lon, lat) }))
      .filter((p) => !places.some((q) => q.name === p.name))
    this.places = [
      ...water.slice(0, 10),
      ...peaks.slice(0, 10),
      ...places,
      ...water.slice(10),
      ...peaks.slice(10),
    ]
    this.pins = []

    this.tracks = trails.features.flatMap(({ geometry: g, properties: p, id }) =>
      (g.type === 'LineString' ? [g.coordinates] : g.coordinates).map((line) => ({
        id,
        label: p.NAME,
        pts: line.map((a) => project(...a)),
      })),
    )
    this.tracks.sort((a, b) => b.pts.length - a.pts.length)
    for (const p of this.places.filter((p) => p.type === 'peak').sort((a, b) => a.name.localeCompare(b.name)))
      $('peaks').append(new Option(p.name, p.name))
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
    this.selected = courseFromSearch(courses, window.location.search)
    this.showTrails = true
    this.distance = null
    const canvas = $('topo'),
      pointers = new Map()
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
      const pin = this.pins.find((p) => Math.hypot(p.x - x, p.y - z) < 15)
      if (pin && this.distance === null) {
        this.choose(pin.line)
        return
      }
      pointers.set(e.pointerId, local(e))
      canvas.setPointerCapture(e.pointerId)
      this.inspect(...local(e))
    }
    canvas.onpointerup = canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
    canvas.onpointermove = (e) => {
      const pos = local(e),
        prev = pointers.get(e.pointerId)
      if (prev) {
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
      if (this.distance === null) {
        this.selected = this.line
        this.preview()
      }
      this.close()
    }
    $('closeMap').onclick = () => this.close()
    window.addEventListener('resize', () => {
      if (!$('atlas').hidden) this.explore()
    })
    this.preview()
  }
  preview() {
    const l = this.selected,
      v = $('preview')
    $('courseName').textContent = l.name
    $('courseCount').textContent = 'Course ' + String(l.run).padStart(2, '0') + ' / ' + this.courses.length
    $('distance').textContent = l.km + ' km'
    $('drop').textContent = l.drop + ' m'
    v.width = 264
    v.height = 172
    const { c, xy } = mapContext(v, { ...bounds(l, v.width, v.height), relief: this.relief })
    route(c, xy, l, 6)
  }
  open(distance = null, closeFn, lateral = 0) {
    this.lateral = lateral
    this.distance = distance
    this.closeFn = closeFn
    $('atlas').hidden = false
    $('choice').textContent = distance === null ? 'Select course' : 'Back to run'
    $('lineList').replaceChildren(
      ...this.courses.map((l) => {
        const b = document.createElement('button')
        b.className = 'line'
        b.disabled = distance !== null
        b.innerHTML =
          '<span>' +
          String(l.run).padStart(2, '0') +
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
    this.choose(this.selected, distance === null)
    $('closeMap').focus({ preventScroll: true })
  }
  close() {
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
      Object.assign(this, bounds(this.trail, this.w, this.h))
    } else if (summit) {
      this.x = summit.xy[0]
      this.z = summit.xy[1]
      this.k = Math.min(this.w, this.h) / 2400
    } else if (value === 'area') {
      this.x = W / 2
      this.z = H / 2
      this.k = Math.min(this.w / W, this.h / H)
    } else Object.assign(this, bounds(this.line, this.w, this.h))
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
    this.probe = [this.x + (a - this.w / 2) / this.k, this.z + (b - this.h / 2) / this.k]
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
    stroke(c, this.trail ? '#63eaff' : acid, 4)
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
    const { c, xy } = mapContext($('topo'), this, w, h)
    const wide = k < 0.043
    const space = [50, 100, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((n) => n * k >= 66) ?? 50000
    c.beginPath()
    for (let x = (space - (west % space)) % space; x < W; x += space) {
      const [a] = xy(x, 0)
      c.moveTo(a, 0)
      c.lineTo(a, h)
    }
    for (let z = north % space; z < H; z += space) {
      const [, b] = xy(0, z)
      c.moveTo(0, b)
      c.lineTo(w, b)
    }
    stroke(c, '#d4edff25', 1)
    c.beginPath()
    c.rect(0, 0, w, h)
    for (const ring of this.boundary) {
      c.moveTo(...xy(...ring[0]))
      for (const p of ring) c.lineTo(...xy(...p))
      c.closePath()
    }
    c.fillStyle = '#0013288a'
    c.fill('evenodd')
    if (wide) {
      c.beginPath()
      for (const ring of this.boundary) {
        c.moveTo(...xy(...ring[0]))
        for (const p of ring) c.lineTo(...xy(...p))
      }
      stroke(c, '#9cc9d6', 1.3, [6, 3])
    }
    if (this.showTrails)
      for (const t of this.tracks) {
        if (
          !t.pts.some(
            (p) =>
              Math.abs((p[0] - this.x) * k) < w * 0.52 + 35 && Math.abs((p[1] - this.z) * k) < h * 0.52 + 35,
          )
        )
          continue
        c.beginPath()
        for (const v of t.pts) c.lineTo(...xy(...v))
        stroke(c, wide ? '#bcd9ef77' : '#d2e8faac', wide ? 0.84 : 1.6, [4, 5])
      }
    this.pins = []
    const tagged = wide ? [] : [xy(l.pts[0].x, l.pts[0].z), xy(l.pts.at(-1).x, l.pts.at(-1).z)]
    if (wide) {
      for (const line of this.courses)
        route(c, xy, line, 2, line.length, line.id === l.id ? acid : '#dcf4ff', false)
      for (const line of this.courses) {
        const p = line.at(0.5 * line.length),
          [a, b] = xy(p.x, p.z)
        const selected = line.id === l.id
        // Try concentric rings around the projected midpoint. Resolve
        // dense groups after every zoom, including on narrow touch screens.
        let x, y
        for (let j = 0; j < 60; j++) {
          const angle = line.seed * 2.4 + j * 0.524,
            radius = 22 + Math.floor(j / 12) * 21
          x = a + Math.cos(angle) * radius
          y = b + Math.sin(angle) * radius
          if (
            x > 15 &&
            y > 15 &&
            x < w - 15 &&
            y < h - 15 &&
            !this.pins.some((p) => Math.hypot(x - p.x, y - p.y) < 32)
          )
            break
        }
        if (x < 0 || x > w || y < 0 || y > h) continue
        c.beginPath()
        c.moveTo(a, b)
        c.lineTo(x, y)
        stroke(c, selected ? acid : 'white', 1.5)
        this.pins.push({ x, y, line })
        tagged.push([x, y])
      }
      for (const { x, y, line } of this.pins) {
        const selected = line.id === l.id
        dot(c, x, y, 13, selected ? acid : '#0e243c', selected ? '#172d40' : '#d2edff', 2)
        c.fillStyle = selected ? ink : 'white'
        c.font = '700 14px Barlow'
        c.fillText(String(line.run).padStart(2, '0'), x, y + 5)
      }
    } else {
      forks(c, xy, l, 2.6)
      route(c, xy, l)
      if (l.snow && k > 0.4) {
        for (const t of l.snow.trees) {
          const [a, b] = xy(t.wx, t.wz)
          dot(c, a, b, Math.max(2, t.radius * k), '#062738c9', '#d4fbff', 1)
          if (k > 2) dot(c, a, b, t.trunk * k, '#ffc882', '#13333d', 1)
        }
      }

      for (const m of l.ranges) {
        const p = l.at(m),
          [a, b] = xy(p.x, p.z)
        dot(c, a, b, 7, ink, '#ff8b49', 3)
        dot(c, a, b, 3, '#ff8b49', ink, 1)
      }
      for (const [index, p] of [l.pts[0], l.pts.at(-1)].entries()) {
        const [a, b] = xy(p.x, p.z)
        label(c, index ? 'FINISH' : 'START', a, b - 15, acid, 11)
      }
    }
    if (this.trail) route(c, xy, this.trail, 3.5, this.trail.length, '#63eaff')
    for (const place of this.places) {
      const [a, b] = xy(...place.xy)
      if (
        a < 0 ||
        a > w ||
        b < 0 ||
        b > h - 25 ||
        (b < 48 && a < 290) ||
        (b > h - 115 && a < 210) ||
        (b > h - 180 && a > w - 74)
      )
        continue
      const peak = place.type === 'peak'
      if (tagged.some(([x, y]) => Math.abs(x - a) < 120 && Math.abs(y - b) < 42)) continue
      if (peak) label(c, '▲', a, b, '#fff', 14)
      else if (
        place.type !== 'water' &&
        [l.pts[0], l.pts.at(-1)].every((p) => Math.hypot(p.x - place.xy[0], p.z - place.xy[1]) * k > 18)
      )
        dot(c, a, b, 3, 'white')
      label(
        c,
        place.name,
        clamp(a, 68, w - 68),
        b + 17,
        place.type === 'water' ? '#8eeaff' : '#ebf6ff',
        w < 500 ? 11 : 13,
      )
      if (peak && k > 0.11)
        label(c, Math.round(elevation(l.grid, ...place.xy)) + ' m', a, b + 31, '#c2e1f6', 11)
      tagged.push([a, b])
    }
    if (this.distance !== null) {
      const p = location(l, this.distance, this.lateral)
      dot(c, ...xy(p.x, p.z), 7, '#0cf', 'white', 3)
    }
    const here = this.distance === null ? null : location(l, this.distance, this.lateral)
    const pt = this.probe ?? (here && $('explore').value === 'line' ? [here.x, here.z] : [this.x, this.z])
    if (this.probe) dot(c, ...xy(...pt), 4, '#fff')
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
    const [px, pz] = pt,
      s = tileAt(l.grid, px, pz).step
    const dx = elevation(l.grid, px + s, pz) - elevation(l.grid, px - s, pz)
    const dz = elevation(l.grid, px, pz + s) - elevation(l.grid, px, pz - s)
    const angle = (Math.atan(Math.hypot(dx, dz) / (2 * s)) * 180) / Math.PI
    const aspect = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
      Math.round((Math.atan2(-dx, dz) * 4) / Math.PI + 8) % 8
    ]
    const kind = ['Open', 'Forest', 'Rock', 'Water', 'Snow / ice'][cover(l.grid, px, pz)]
    $('readout').textContent = valid
      ? near +
        coords(...pt) +
        '\n' +
        Math.round(elevation(l.grid, ...pt)) +
        ' m · ' +
        angle.toFixed(1) +
        '° ' +
        (angle > 1 ? aspect : '') +
        ' · ' +
        kind
      : 'Outside survey'

    const m =
      [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((n) => n * k >= 50) ?? 50000
    c.beginPath()
    c.moveTo(20, h - 96)
    c.lineTo(20, h - 90)
    c.lineTo(20 + m * k, h - 90)
    c.lineTo(20 + m * k, h - 96)
    stroke(c, 'white', 2)
    label(c, m >= 1000 ? m / 1000 + ' km' : m + ' m', 20 + (m * k) / 2, h - 100, 'white', 11)
    this.profile()
  }
  follow(distance, lateral = 0, grade = 0) {
    const l = this.selected,
      p = location(l, distance, lateral)
    const { c, xy } = mapContext($('mini'), { ...bounds(l, 380, 266), relief: this.relief })
    forks(c, xy, l, 3)
    route(c, xy, l, 5, l.length, '#deebf7')
    route(c, xy, l, 6, distance, acid, false)
    for (const d of l.ranges) {
      const q = l.at(d)
      dot(c, ...xy(q.x, q.z), 6, '#ff8747')
    }
    dot(c, ...xy(p.x, p.z), 10, '#0daaff', 'white', 4)
    $('alt').textContent =
      Math.round(elevation(l.grid, p.x, p.z)) +
      ' m  ·  ' +
      (grade >= 0 ? '↘ ' : '↗ ') +
      Math.abs((Math.atan(grade) * 180) / Math.PI).toFixed(1) +
      '°  ·  ' +
      Math.round(distance) +
      ' m'
  }
}
