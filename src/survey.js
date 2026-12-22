import * as T from 'three'
import { landscape } from './mountains.js'
import { lakeAxis } from './carto/names.js'
import { heightLabel } from './carto/scene-names.js'
import { furniture, scene as style, typeClasses } from './carto/style.js'
import { symbol } from './carto/symbols.js'
import { font } from './carto/text.js'
import { height } from './carto/units.js'
import { summit } from './summits.js'
import { clamp } from './terrain.js'
import { pixelRatio } from './graphics.js'
import {
  TILT,
  hidden,
  northBearing,
  northOnScreen,
  openingBearing,
  orbitCentre,
  orbitEye,
  orbitRadius,
  scaleBarEnds,
  scaleLength,
} from './scout.js'

// Map types for the place types the 3D views name (src/carto/scene-names.js).
const TYPE = {
  peak: 'peak',
  water: 'water',
  pass: 'pass',
  glacier: 'glacier',
  creek: 'water',
  point: 'facility',
}
const SYMBOL = { peak: 'peak', pass: 'pass', point: 'place' }
// Ground names go after the game plates, lakes first, then peaks, passes,
// glaciers, viewpoints and creeks.
const ORDER = ['water', 'peak', 'pass', 'glacier', 'point', 'creek']

// The map drape (#294): the course map's contours and slope classes, a canvas
// laid over every terrain tile by its ground position.
const drapeVertex = `
uniform vec2 origin;
uniform float size;
varying vec2 vUv;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vUv = (world.xz - origin) / size;
  gl_Position = projectionMatrix * viewMatrix * world;
}`
const drapeFragment = `
uniform sampler2D map;
uniform float opacity;
varying vec2 vUv;
void main() {
  if (vUv.x < 0.0 || vUv.y < 0.0 || vUv.x > 1.0 || vUv.y > 1.0) discard;
  vec4 c = texture2D(map, vUv);
  gl_FragColor = vec4(c.rgb, c.a * opacity);
}`

const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]

// An on-demand orbit view. The underlying landscape is shown before the ski
// corridor is cut. A projected overlay keeps route details visible over ridges:
// the game features on plates, the ground's names in the maps' lettering, a
// compass and a 500 m scale bar (#294).
export class Survey {
  constructor() {
    this.canvas = document.getElementById('markers')
    this.context = this.canvas.getContext('2d')
    this.renderer = new T.WebGLRenderer({ canvas: document.getElementById('landscape'), antialias: true })
    this.camera = new T.PerspectiveCamera(46, 1, 2, 35000)
    this.north = document.getElementById('scoutNorth')
    this.drapeButton = document.getElementById('scoutDrape')
    this.draping = false
    this.north.onclick = () => this.turnTo(northBearing(this.bearing))
    this.drapeButton.onclick = () => this.setDrape(!this.draping)
    const fingers = new Map(),
      c = this.canvas
    c.onpointerdown = (e) => {
      c.setPointerCapture(e.pointerId)
      fingers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
      cancelAnimationFrame(this.turning)
    }
    c.onpointermove = (e) => {
      const prev = fingers.get(e.pointerId)
      if (!prev) return
      const p = new T.Vector2(e.clientX, e.clientY)
      if (fingers.size === 1) {
        this.bearing -= (p.x - prev.x) * 0.008
        this.tilt = clamp(this.tilt + (p.y - prev.y) * 0.006, 0.15, 1.51)
      } else {
        const other = [...fingers.values()].find((v) => v !== prev)
        this.scale = clamp(
          (this.scale * prev.distanceTo(other)) / Math.max(1, p.distanceTo(other)),
          0.34,
          3.8,
        )
      }
      fingers.set(e.pointerId, p)
      this.draw()
    }
    c.onpointerup = c.onpointercancel = (e) => fingers.delete(e.pointerId)
    c.onwheel = (e) => {
      e.preventDefault()
      this.scale = clamp(this.scale * Math.exp(e.deltaY * 0.0016), 0.34, 3.8)
      this.draw()
    }
  }
  clear() {
    if (this.turning) cancelAnimationFrame(this.turning)
    this.drapeSource?.dispose?.()
    this.drapeTexture?.dispose()
    this.drapeSource = this.drapeTexture = this.drapeMeshes = null
    const materials = new Set()
    this.scene?.traverse((obj) => {
      obj.geometry?.dispose()
      if (obj.material) materials.add(obj.material)
    })
    materials.forEach((m) => m.dispose())
    this.sky = this.height = this.scene = null
    this.renderer.renderLists.dispose()
  }
  // drape(update) returns { canvas, x0, z0, size, dispose } and calls update()
  // when the canvas changes; it may be null.
  open(line, places, distance, assets, drape = null) {
    this.clear()
    this.line = line
    this.distance = distance
    this.cursor = null
    this.scene = new T.Scene()
    this.profile = assets.profile
    const { sky, height } = landscape(this.scene, line, assets, true)
    this.sky = sky
    this.height = height
    assets.releaseLayers()
    this.sky.material.uniforms.cloudSteps.value = this.profile.clouds
    this.center = new T.Vector3().copy(orbitCentre(line))
    this.bearing = openingBearing(line)
    this.tilt = TILT
    this.scale = 1
    this.bar = scaleBarEnds(line, this.bearing)
    this.names = this.placeNames(places)
    this.makeDrape = drape
    if (this.draping) this.buildDrape()
    this.drapeButton.setAttribute('aria-pressed', this.draping)
    this.draw()
  }
  // The places within reach, each with its ground point, in drawing order.
  placeNames(places) {
    const { center, line, height } = this
    const tiles = this.scene.children.filter((m) => m.userData.dem)
    const out = []
    for (const p of places) {
      if (!ORDER.includes(p.type)) continue
      const [x, z] = p.xy
      const far = Math.hypot(x - center.x, z - center.z)
      if (far > style.reach) continue
      let point = null,
        axis = null
      if (p.type === 'peak') point = summit(tiles, x, z)
      if (p.type === 'water') {
        axis = lakeAxis(line.grid, { x, z })
        if (axis) point = new T.Vector3(axis.x, height(axis.x, axis.z), axis.z)
      }
      point ??= new T.Vector3(x, height(x, z), z)
      out.push({ ...p, point, axis, far })
    }
    const order = (p) => ORDER.indexOf(p.type)
    return out.sort((a, b) => order(a) - order(b) || a.rank - b.rank || a.far - b.far)
  }
  setDrape(on) {
    this.draping = on
    this.drapeButton.setAttribute('aria-pressed', on)
    if (on && !this.drapeMeshes) this.buildDrape()
    for (const m of this.drapeMeshes ?? []) m.visible = on
    this.draw()
  }
  buildDrape() {
    if (!this.scene || !this.makeDrape) return
    const d = this.makeDrape(() => {
      if (!this.drapeTexture) return
      this.drapeTexture.needsUpdate = true
      this.draw()
    })
    this.drapeSource = d
    const texture = (this.drapeTexture = new T.CanvasTexture(d.canvas))
    // The canvas's top row is the drape's north edge, at v = 0.
    texture.flipY = false
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    const material = new T.ShaderMaterial({
      uniforms: {
        map: { value: texture },
        origin: { value: new T.Vector2(d.x0, d.z0) },
        size: { value: d.size },
        opacity: { value: style.drape.opacity },
      },
      vertexShader: drapeVertex,
      fragmentShader: drapeFragment,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    })
    this.drapeMeshes = []
    for (const m of this.scene.children.filter((m) => m.userData.dem)) {
      m.updateMatrixWorld()
      const o = new T.Mesh(m.geometry, material)
      o.matrixAutoUpdate = false
      o.matrix.copy(m.matrixWorld)
      o.renderOrder = 1
      o.visible = this.draping
      this.drapeMeshes.push(o)
      this.scene.add(o)
    }
  }
  // Turn the view to a bearing over a third of a second.
  turnTo(target) {
    cancelAnimationFrame(this.turning)
    const from = this.bearing,
      start = performance.now()
    const step = (now) => {
      const f = Math.min(1, (now - start) / 350)
      this.bearing = from + (target - from) * f * (2 - f)
      this.draw()
      if (f < 1) this.turning = requestAnimationFrame(step)
    }
    this.turning = requestAnimationFrame(step)
  }
  draw() {
    if (!this.scene) return
    const { canvas, context: c, renderer, camera, center, line } = this
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const ratio = pixelRatio(this.profile, w, h, devicePixelRatio)
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
      renderer.setSize(canvas.width, canvas.height, false)
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    c.clearRect(0, 0, w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const phone = w < furniture.narrow || h < furniture.short ? style.phone : null
    const eye = orbitEye(
      center,
      this.bearing,
      this.tilt,
      orbitRadius(line, camera.aspect, this.scale * (phone?.back ?? 1)),
      this.height,
    )
    camera.position.set(eye.x, eye.y, eye.z)
    camera.lookAt(center)
    this.sky.position.copy(camera.position)
    renderer.render(this.scene, camera)
    const project = (x, y, z) => {
      const v = new T.Vector3(x, y, z).project(camera)
      return [((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2, v.z]
    }
    const ground = (x, z, lift = 8) => project(x, this.height(x, z) + lift, z)
    // The compass points to grid north at any orbit angle.
    const north = northOnScreen(project, center)
    this.north.style.setProperty('--north', north.toFixed(4) + 'rad')
    const track = (s, branch) => {
      const p = line.at(s),
        offset = branch?.offset(s) ?? 0
      return ground(p.x - p.dz * offset, p.z + p.dx * offset)
    }
    function stroke(start, end, branch) {
      c.beginPath()
      for (let i = start; i < end; i += 7) c.lineTo(...track(i, branch).slice(0, 2))
      c.lineTo(...track(end, branch).slice(0, 2))
      c.lineWidth = branch ? 4 : 7
      c.strokeStyle = style.casing
      c.stroke()
      c.lineWidth = branch ? 2 : 4
      c.strokeStyle = branch ? style.glade : style.line
      c.stroke()
    }
    for (const g of line.glades) stroke(g.enter, g.exit, g)
    stroke(0, line.length)
    const occupied = []
    const inView = ([x, y, depth]) => depth <= 1 && depth >= 0 && x >= 0 && y >= 0 && x <= w && y <= h
    // Game features on dark plates. id names a map symbol (src/carto/symbols.js)
    // to draw at the point instead of a dot (#286).
    function plate(point, text, color, id = null) {
      if (!inView(point)) return
      const [x, y] = point
      c.fillStyle = style.plate
      if (id) symbol(c, id, x, y)
      else {
        c.strokeStyle = color
        c.lineWidth = 2.5
        c.beginPath()
        c.arc(x, y, 5, 0, Math.PI * 2)
        c.fill()
        c.stroke()
      }
      c.font = '700 14px Barlow Condensed'
      const width = c.measureText(text).width + 14
      const left = clamp(x - width / 2, 5, w - width - 5)
      const ty = y + (y < 81 ? 11 : -34)
      c.beginPath()
      c.roundRect(left, ty, width, 23, 5)
      c.fill()
      c.textAlign = 'center'
      c.textBaseline = 'alphabetic'
      c.fillStyle = color
      c.fillText(text, left + width / 2, ty + 16)
      occupied.push([left, ty, left + width, ty + 23], [x - 7, y - 7, x + 7, y + 7])
    }
    plate(track(0), 'START  ' + height(line.start).toUpperCase(), style.line, 'start')
    plate(track(line.length), 'FINISH  ' + height(line.finish).toUpperCase(), style.line, 'finish')
    line.ranges.forEach((s, i) => plate(track(s), 'R' + (i + 1), style.range, 'range'))
    const focus = this.cursor ?? this.distance
    if (focus != null) plate(track(focus), height(line.at(focus).alt).toUpperCase(), style.cursor)
    // Keep names off the menu, the close button, the compass, the drape toggle
    // and the hint along the bottom.
    occupied.push(
      [0, 0, 270, 62],
      [w - 64, 0, w, 120],
      [w - 104, 118, w, 160],
      [w / 2 - 130, h - 48, w / 2 + 130, h],
    )
    this.drawBar(c, ground, occupied, eye)
    this.drawNames(c, project, occupied, eye, w, h, phone)
  }
  // Text with the maps' halo under it, centred on x, y.
  letter(c, text, x, y, f, colour) {
    const { halo } = style
    c.font = f
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.globalAlpha = halo.alpha
    c.lineWidth = halo.width
    c.strokeStyle = halo.colour
    c.strokeText(text, x, y)
    c.globalAlpha = 1
    c.fillStyle = colour
    c.fillText(text, x, y)
  }
  // The scale bar on the ground beside the course, in five blocks.
  drawBar(c, ground, occupied, eye) {
    const ends = this.bar
    const [mx, mz] = ends[Math.floor(ends.length / 2)]
    if (hidden(this.height, eye, mx, this.height(mx, mz) + 3, mz, 4)) return
    const blocks = ends.slice(1).map((end, i) => {
      const [x0, z0] = ends[i],
        pts = []
      for (let t = 0; t <= 1.001; t += 0.2)
        pts.push(ground(x0 + (end[0] - x0) * t, z0 + (end[1] - z0) * t, 3))
      return pts
    })
    const all = blocks.flat()
    if (all.some((p) => p[2] > 1 || p[2] < 0)) return
    const xs = all.map((p) => p[0]),
      ys = all.map((p) => p[1])
    const box = [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4]
    if (occupied.some((o) => hit(o, box))) return
    const { bar } = style
    const path = (pts) => {
      c.beginPath()
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    }
    c.lineCap = 'butt'
    c.lineJoin = 'round'
    path(all)
    c.lineWidth = bar.width + 3
    c.strokeStyle = bar.halo
    c.stroke()
    blocks.forEach((pts, i) => {
      path(pts)
      c.lineWidth = bar.width
      c.strokeStyle = i % 2 ? bar.paper : bar.ink
      c.stroke()
    })
    const t = typeClasses.peak
    const [lx, ly] = all.at(-1)
    const [fx, fy] = all[0]
    const right = lx >= fx ? [lx, ly] : [fx, fy]
    c.font = font(t, Math.round(t.size * style.scale))
    const tw = c.measureText(height(scaleLength())).width
    const x = right[0] + tw / 2 + 8,
      y = right[1]
    this.letter(c, height(scaleLength()), x, y, c.font, bar.ink)
    occupied.push(box, [x - tw / 2 - 3, y - 9, x + tw / 2 + 3, y + 9])
  }
  // Ground names in the maps' lettering: peaks with heights, lakes in italic
  // blue lying on the water, passes, glaciers, viewpoints and creeks, each
  // hidden behind a nearer ridge.
  // On a phone fewer names, best rank first, and a name with no room by its symbol
  // stands over it on a leader.
  drawNames(c, project, occupied, eye, w, h, phone) {
    const most = phone?.most ?? Math.max(5, Math.round((w * h) / 16000))
    const scale = phone?.scale ?? style.scale
    const names = phone ? this.names.toSorted((a, b) => a.rank - b.rank) : this.names
    let count = 0
    for (const p of names) {
      if (count >= most) break
      const { point } = p
      if (phone && p.type === 'water' && p.axis) {
        if (this.phoneLake(c, p, project, occupied, eye, w, h, scale)) count++
        continue
      }
      const v = project(point.x, point.y + (p.type === 'peak' ? 4 : 2), point.z)
      if (v[2] > 1 || v[2] < 0 || v[0] < -40 || v[0] > w + 40 || v[1] < -40 || v[1] > h + 40) continue
      if (hidden(this.height, eye, point.x, point.y, point.z, p.type === 'peak' ? 18 : 6)) continue
      const t = typeClasses[TYPE[p.type]]
      const size = Math.round(t.size * scale * (p.type === 'creek' ? 0.9 : 1))
      const f = font(t, size)
      const lake =
        p.type === 'water' && p.axis ? this.lakeName(c, p, project, f, t.colour, occupied, w, h) : null
      if (lake !== null) {
        if (lake) count++
        continue
      }
      c.font = f
      const tw = c.measureText(p.name).width
      const id = SYMBOL[p.type]
      const lines = [[p.name, f, t.colour, tw, size]]
      if (p.type === 'peak') {
        const e = t.elevation,
          s = Math.round(size * e.scale),
          ef = font(t, s, e.weight)
        c.font = ef
        const text = heightLabel(p.elev ?? point.y)
        lines.push([text, ef, e.colour, c.measureText(text).width, s])
      }
      const bw = Math.max(...lines.map((l) => l[3])),
        bh = lines.reduce((s, l) => s + l[4] * 1.15, 0)
      const [x, y] = v
      const mark = id ? [x - 7, y - 7, x + 7, y + 7] : null
      // Above the symbol first, then right, left and below it.
      const slots = id
        ? [
            [x, y - 9 - bh / 2],
            [x + 11 + bw / 2, y],
            [x - 11 - bw / 2, y],
            [x, y + 10 + bh / 2],
          ]
        : [[x, y]]
      // Over the symbol on a leader, moved in from the map's edge.
      if (id && phone) {
        const over = clamp(x, bw / 2 + 7, w - bw / 2 - 7)
        for (const lift of phone.lifts)
          for (const cx of [over, x + bw / 2 - 6, x - bw / 2 + 6])
            slots.push([cx, y - 9 - lift - bh / 2, lift])
      }
      for (const [cx, cy, lift] of slots) {
        const box = [cx - bw / 2 - 2, cy - bh / 2 - 1, cx + bw / 2 + 2, cy + bh / 2 + 1]
        if (box[0] < 4 || box[2] > w - 4 || box[1] < 4 || box[3] > h - 4) continue
        if (mark && (mark[0] < 2 || mark[2] > w - 2 || mark[1] < 2 || mark[3] > h - 2)) continue
        if (occupied.some((o) => hit(o, box) || (mark && hit(o, mark)))) continue
        if (lift) {
          c.beginPath()
          c.moveTo(x, y - 6)
          c.lineTo(x, cy + bh / 2)
          c.lineWidth = phone.leader + 2
          c.strokeStyle = style.halo.colour
          c.stroke()
          c.lineWidth = phone.leader
          c.strokeStyle = t.colour
          c.stroke()
        }
        if (id) symbol(c, id, x, y)
        let ly = cy - bh / 2
        for (const [text, lf, colour, , s] of lines) {
          this.letter(c, text, cx, ly + s * 0.575, lf, colour)
          ly += s * 1.15
        }
        occupied.push(box)
        if (mark) occupied.push(mark)
        count++
        break
      }
    }
  }
  // A lake on a phone: on the water where that fits, else upright by any part of the
  // lake in view, over the water first and then just off it.
  phoneLake(c, p, project, occupied, eye, w, h, scale) {
    const { axis, point } = p
    const t = typeClasses[TYPE.water]
    const size = Math.round(t.size * scale),
      f = font(t, size)
    const parts = [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45]
      .map((s) => [
        point.x + Math.cos(axis.angle) * axis.length * s,
        point.z + Math.sin(axis.angle) * axis.length * s,
      ])
      .filter(([x, z]) => !hidden(this.height, eye, x, point.y, z, 6))
      .map(([x, z]) => project(x, point.y + 2, z))
      .filter(([x, y, d]) => d <= 1 && d >= 0 && x >= 0 && y >= 0 && x <= w && y <= h)
    if (!parts.length) return false
    if (this.lakeName(c, p, project, f, t.colour, occupied, w, h)) return true
    c.font = f
    const bw = c.measureText(p.name).width,
      bh = size * 1.15
    for (const off of [0, bh, -bh, 2 * bh, -2 * bh])
      for (const [x, y] of parts) {
        const cx = clamp(x, bw / 2 + 7, w - bw / 2 - 7),
          cy = clamp(y + off, bh / 2 + 6, h - bh / 2 - 6)
        // Still by the water once moved in from the map's edge.
        if (Math.abs(cx - x) > bw / 2) continue
        const box = [cx - bw / 2 - 2, cy - bh / 2 - 1, cx + bw / 2 + 2, cy + bh / 2 + 1]
        if (occupied.some((o) => hit(o, box))) continue
        this.letter(c, p.name, cx, cy, f, t.colour)
        occupied.push(box)
        return true
      }
    return false
  }
  // A lake's name laid on the water along its long axis, read left to right
  // and foreshortened like the lake, no flatter than style.flattest. True when
  // drawn, false when it found no room, null when the lake is too small on the
  // screen for its name, which then stands upright.
  lakeName(c, p, project, f, colour, occupied, w, h) {
    const { axis, point } = p
    const reach = 100
    const ux = Math.cos(axis.angle),
      uz = Math.sin(axis.angle)
    const o = project(point.x, point.y, point.z),
      a = project(point.x + ux * reach, point.y, point.z + uz * reach),
      b = project(point.x - uz * reach, point.y, point.z + ux * reach)
    let ax = (a[0] - o[0]) / reach,
      ay = (a[1] - o[1]) / reach,
      bx = (b[0] - o[0]) / reach,
      by = (b[1] - o[1]) / reach
    if (ax < 0) {
      ax = -ax
      ay = -ay
    }
    const along = Math.hypot(ax, ay)
    if (!along) return null
    c.font = f
    const tw = c.measureText(p.name).width
    // Too small on the screen for the name, or seen edge on: an upright name.
    if (along * axis.length * 0.9 < tw) return null
    // Text pixels along the axis stay pixels; across it they shorten as the lake does.
    const ix = ax / along,
      iy = ay / along
    let jx = bx / along,
      jy = by / along
    if (jy < 0) {
      jx = -jx
      jy = -jy
    }
    const flat = Math.hypot(jx, jy)
    if (flat < style.flattest) {
      jx *= style.flattest / flat
      jy *= style.flattest / flat
    }
    const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(f)[1])
    const corners = [
      [-tw / 2, -size / 2],
      [tw / 2, -size / 2],
      [tw / 2, size / 2],
      [-tw / 2, size / 2],
    ].map(([u, v]) => [o[0] + ix * u + jx * v, o[1] + iy * u + jy * v])
    const xs = corners.map((q) => q[0]),
      ys = corners.map((q) => q[1])
    const box = [Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2]
    if (box[0] < 4 || box[2] > w - 4 || box[1] < 4 || box[3] > h - 4) return false
    if (occupied.some((q) => hit(q, box))) return false
    c.save()
    c.transform(ix, iy, jx, jy, o[0], o[1])
    this.letter(c, p.name, 0, 0, f, colour)
    c.restore()
    occupied.push(box)
    return true
  }
}
