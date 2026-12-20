import * as T from 'three'
import { landscape } from './mountains.js'
import { symbol } from './carto/symbols.js'
import { clamp } from './terrain.js'
import { pixelRatio } from './graphics.js'

// An on-demand orbit view. The underlying landscape is shown before the ski
// corridor is cut. A projected overlay keeps route details visible over ridges.
export class Survey {
  constructor() {
    this.canvas = document.getElementById('markers')
    this.context = this.canvas.getContext('2d')
    this.renderer = new T.WebGLRenderer({ canvas: document.getElementById('landscape'), antialias: true })
    this.camera = new T.PerspectiveCamera(46, 1, 2, 35000)
    const fingers = new Map(),
      c = this.canvas
    c.onpointerdown = (e) => {
      c.setPointerCapture(e.pointerId)
      fingers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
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
    const materials = new Set()
    this.scene?.traverse((obj) => {
      obj.geometry?.dispose()
      if (obj.material) materials.add(obj.material)
    })
    materials.forEach((m) => m.dispose())
    this.sky = this.height = this.scene = null
    this.renderer.renderLists.dispose()
  }
  open(line, places, distance, assets) {
    this.clear()
    this.line = line
    this.distance = distance
    this.cursor = null
    this.places = places
    this.scene = new T.Scene()
    this.profile = assets.profile
    const { sky, height } = landscape(this.scene, line, assets, true)
    this.sky = sky
    this.height = height
    assets.releaseLayers()
    this.sky.material.uniforms.cloudSteps.value = this.profile.clouds
    const a = line.at(0),
      b = line.at(line.length)
    this.center = new T.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    this.bearing = Math.atan2(a.x - b.x, a.z - b.z) + (line.id === 'hidden-lake' ? -1.35 : 1.22)
    this.tilt = 0.58
    this.scale = 1
    this.draw()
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
    const radius = Math.max(1.34, 1.68 / camera.aspect) * line.length * this.scale
    const d = radius * Math.cos(this.tilt)
    camera.position.set(
      center.x + Math.sin(this.bearing) * d,
      center.y + radius * Math.sin(this.tilt),
      center.z + Math.cos(this.bearing) * d,
    )
    camera.position.y = Math.max(camera.position.y, this.height(camera.position.x, camera.position.z) + 265)
    camera.lookAt(center)
    this.sky.position.copy(camera.position)
    renderer.render(this.scene, camera)
    const project = (x, y, z) => {
      const v = new T.Vector3(x, y, z).project(camera)
      return [((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2, v.z]
    }
    const track = (s, branch) => {
      const p = line.at(s),
        offset = branch?.offset(s) ?? 0
      const x = p.x - p.dz * offset,
        z = p.z + p.dx * offset
      return project(x, this.height(x, z) + 8, z)
    }
    function stroke(start, end, branch) {
      c.beginPath()
      for (let i = start; i < end; i += 7) c.lineTo(...track(i, branch).slice(0, 2))
      c.lineTo(...track(end, branch).slice(0, 2))
      c.lineWidth = branch ? 4 : 7
      c.strokeStyle = '#001b35cd'
      c.stroke()
      c.lineWidth = branch ? 2 : 4
      c.strokeStyle = branch ? '#35ecff' : '#e1ff28'
      c.stroke()
    }
    for (const g of line.glades) stroke(g.enter, g.exit, g)
    stroke(0, line.length)
    const occupied = []
    // id names a map symbol (src/carto/symbols.js) to draw at the point instead of a dot (#286).
    function mark(point, text, color, small = false, id = null) {
      const [x, y, depth] = point
      if (depth > 1 || depth < 0 || x < 0 || y < 0 || x > w || y > h) return
      if (
        small &&
        (y < 85 ||
          x < 64 ||
          x > w - 68 ||
          y > h - 58 ||
          occupied.some(([a, b]) => Math.abs(x - a) < 102 && Math.abs(y - b) < 34))
      )
        return
      c.fillStyle = '#031830dc'
      if (id) symbol(c, id, x, y)
      else {
        c.strokeStyle = color
        c.lineWidth = 2.5
        c.beginPath()
        c.arc(x, y, small ? 3 : 5, 0, Math.PI * 2)
        c.fill()
        c.stroke()
      }
      c.font = small ? '700 12px Barlow' : '700 14px Barlow Condensed'
      const width = c.measureText(text).width + 14
      const left = clamp(x - width / 2, 5, w - width - 5)
      const ty = y + (y < 81 ? 11 : -34)
      c.beginPath()
      c.roundRect(left, ty, width, 23, 5)
      c.fill()
      c.textAlign = 'center'
      c.fillStyle = color
      c.fillText(text, left + width / 2, ty + 16)
      occupied.push([x, y])
    }
    mark(track(0), 'START  ' + line.start + ' M', '#e1ff28', false, 'start')
    mark(track(line.length), 'FINISH  ' + line.finish + ' M', '#e1ff28', false, 'finish')
    line.ranges.forEach((s, i) => mark(track(s), 'R' + (i + 1), '#ffab64', false, 'range'))
    const focus = this.cursor ?? this.distance
    if (focus != null) mark(track(focus), Math.round(line.at(focus).alt) + ' M', '#60edff')
    for (const p of this.places) {
      if (!['peak', 'water'].includes(p.type)) continue
      const [x, z] = p.xy,
        alt = this.height(x, z)
      if (Math.hypot(x - center.x, z - center.z) > 10000) continue
      const v = project(x, alt + 16, z)
      if (v[2] > 1 || v[2] < 0) continue
      // Cull place labels hidden by a nearer ridge.
      let hidden = false
      for (let i = 0.025; i < 0.98; i += 0.025) {
        if (
          this.height(x + (camera.position.x - x) * i, z + (camera.position.z - z) * i) >
          alt + 18 + (camera.position.y - alt) * i
        ) {
          hidden = true
          break
        }
      }
      if (!hidden)
        mark(v, p.name, p.type === 'water' ? '#94f0ff' : '#fff', true, p.type === 'peak' ? 'peak' : null)
    }
  }
}
