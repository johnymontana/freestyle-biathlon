// The graded range in replay (#327, ADR 0050), drawn over the scene from the tape alone: in the
// target view the recorded sight rings with the last second of their path, and with the Shooter
// camera the targets inset beside the rider on the mat. Nothing here runs the range's model.
import { TARGETS } from './marksmanship.js'
import { BELOW, RIM, plateSize } from './range-bank.js'
import { rangeSetup } from './range-grades.js'
import { rangeIndex } from './race.js'
import { clamp } from './terrain.js'

// Seconds of the sight's path the trail keeps.
export const TRAIL = 1
// The front ring in the stage's hit radii, as main.js draws the live sight (#318).
const FRONT_RING = 1.6
const INK = '#0b1118',
  PAPER = '#f2f5f7',
  ACID = '#dcff2e',
  MISS = '#ff9d5c'

function circle(ctx, { x, y }, r) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, 2 * Math.PI)
}
// The trail, fading with age, a mark where each shot broke, and the rings. at maps target units to
// pixels and unit is a target unit's length there.
function drawSight(ctx, { points, shots }, scope, t, radius, at, unit) {
  // The whole path's dark edge first, so it never covers the bright line.
  const path = points.map((p) => ({ ...at(p), age: (t - p.t) / TRAIL }))
  for (const [width, colour] of [
    [4, INK],
    [2, ACID],
  ]) {
    ctx.lineWidth = width
    ctx.strokeStyle = colour
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      if (a.x == null || b.x == null) continue
      ctx.globalAlpha = clamp(1 - b.age, 0, 1)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
  }
  for (const shot of shots) {
    const p = shot.sight && at(shot.sight)
    if (!p) continue
    ctx.globalAlpha = Math.max(0.25, 1 - (t - shot.t) / TRAIL)
    circle(ctx, p, 5)
    ctx.fillStyle = shot.hit ? ACID : MISS
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = INK
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  const eye = scope && at(scope)
  if (!eye) return
  const front = Math.max(7, FRONT_RING * radius * unit)
  for (const [width, colour] of [
    [5, '#ffffffa8'],
    [3, INK],
  ]) {
    circle(ctx, eye, front)
    ctx.lineWidth = width
    ctx.strokeStyle = colour
    ctx.stroke()
  }
}
// A rider's targets as a small plate, with where each hit landed.
function drawTargets(ctx, targets, shots, radius, at, unit) {
  const size = plateSize(radius)
  const corner = at({ x: -size.width / 2, y: radius + RIM })
  ctx.fillStyle = PAPER
  ctx.fillRect(corner.x, corner.y, size.width * unit, (2 * (radius + RIM) + BELOW) * unit)
  TARGETS.forEach((target, n) => {
    circle(ctx, at(target), radius * unit)
    ctx.fillStyle = targets?.[n] ? '#ffffff' : INK
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = INK
    ctx.stroke()
  })
  for (const { hit, x, y } of shots) {
    if (!hit || x == null) continue
    circle(ctx, at({ x, y }), Math.max(2, 0.14 * radius * unit))
    ctx.fillStyle = '#12304f'
    ctx.fill()
  }
}

export class RangeOverlay {
  constructor(parent) {
    this.canvas = document.createElement('canvas')
    this.canvas.id = 'replayRange'
    this.canvas.setAttribute('aria-hidden', 'true')
    parent.prepend(this.canvas)
    this.ctx = this.canvas.getContext('2d')
  }
  // Draws tape time t. state: the player's sampled state; rider: the state shown, the player's or
  // a followed rival's, with its track; inset: draw the targets as an inset, clear of the rider,
  // from top down: at the left edge on a wide view, across a narrow one.
  draw({ tape, t, state, rider = state, track = null, inset, edge, top }, world) {
    const ranging = rider.phase === 'range' || rider.phase === 'leaving'
    // The target view is up while the world has the graded bank in the sight.
    const targetView = !inset && !track && !!state.rangePose && !!world.rangeBank
    this.canvas.hidden = !ranging || !(targetView || (inset && rider.rangePose))
    if (this.canvas.hidden) return
    const { canvas, ctx } = this
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (
      canvas.width !== Math.round(innerWidth * ratio) ||
      canvas.height !== Math.round(innerHeight * ratio)
    ) {
      canvas.width = Math.round(innerWidth * ratio)
      canvas.height = Math.round(innerHeight * ratio)
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    const i = rangeIndex(rider)
    const { radius } = rangeSetup(tape.course, i)
    const trail = track ? { points: [], shots: [] } : tape.sightTrail(t, TRAIL)
    const scope = track ? null : rider.scope
    if (!inset) {
      drawSight(ctx, trail, scope, t, radius, (p) => world.rangePoint(p), world.rangeScale(1))
      return
    }
    const size = plateSize(radius)
    // Room round the plate for a sight that wanders off it.
    const pad = 0.8
    const wide = innerWidth > 760
    const width = wide ? 0.27 * innerWidth : innerWidth - 32
    const unit = width / (size.width + 2 * pad)
    const height = (size.height + 2 * pad) * unit
    const left = wide ? edge : 16
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(left, top, width, height, 10)
    ctx.fillStyle = '#04162ae8'
    ctx.fill()
    ctx.clip()
    const at = (p) => ({
      x: left + width / 2 + p.x * unit,
      y: top + (pad + radius + RIM - p.y) * unit,
    })
    drawTargets(ctx, rider.targets, tape.shotsAt(t, i, track), radius, at, unit)
    drawSight(ctx, trail, scope, t, radius, at, unit)
    ctx.restore()
  }
  remove() {
    this.canvas.remove()
  }
}
