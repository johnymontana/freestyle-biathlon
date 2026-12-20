// Screen-space speed lines (#159). One canvas of radial streaks is drawn once; each frame only
// its opacity and a small turn change, so the compositor does the work and WebGL draws nothing.
const SIZE = 512

function streaks(canvas) {
  const c = canvas.getContext('2d')
  if (!c) return
  const mid = SIZE / 2
  // A fixed pattern: the frame-to-frame turn makes it flicker.
  let seed = 7
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  c.lineCap = 'round'
  for (let i = 0; i < 90; i++) {
    const a = random() * Math.PI * 2
    // The canvas is 150vmax across, so the screen's corners sit near 0.8 of its radius. Keep
    // the middle, where the rider is, clear.
    const inner = mid * (0.3 + random() * 0.25)
    const outer = mid * (0.62 + random() * 0.3)
    const g = c.createLinearGradient(
      mid + Math.cos(a) * inner,
      mid + Math.sin(a) * inner,
      mid + Math.cos(a) * outer,
      mid + Math.sin(a) * outer,
    )
    g.addColorStop(0, 'rgba(255,255,255,0)')
    // White reads against the sky and rock, a dark streak against the snow.
    const tone = i % 3 === 2 ? '10,32,64' : '240,250,255'
    g.addColorStop(1, `rgba(${tone},${(i % 3 === 2 ? 0.3 : 0.5) + random() * 0.4})`)
    c.strokeStyle = g
    c.lineWidth = 0.6 + random() * 1.4
    c.beginPath()
    c.moveTo(mid + Math.cos(a) * inner, mid + Math.sin(a) * inner)
    c.lineTo(mid + Math.cos(a) * outer, mid + Math.sin(a) * outer)
    c.stroke()
  }
}

export class SpeedLines {
  level = 0
  constructor(parent) {
    if (typeof document === 'undefined' || !parent) return
    const canvas = (this.el = document.createElement('canvas'))
    canvas.width = canvas.height = SIZE
    canvas.setAttribute('aria-hidden', 'true')
    // Cover the longest diagonal so the turn never shows a corner.
    Object.assign(canvas.style, {
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: '150vmax',
      height: '150vmax',
      margin: '-75vmax 0 0 -75vmax',
      pointerEvents: 'none',
      opacity: '0',
      visibility: 'hidden',
      willChange: 'opacity, transform',
    })
    streaks(canvas)
    // Clip the oversized canvas, so it never makes the game area scrollable.
    const box = (this.box = document.createElement('div'))
    Object.assign(box.style, { position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none' })
    box.style.overflow = 'clip'
    box.appendChild(canvas)
    parent.appendChild(box)
  }
  // level from 0 to 1. Writes styles only when something shows or has just stopped showing.
  set(level) {
    if (!this.el) return
    const shown = level > 0.01
    if (!shown && this.level === 0) return
    this.level = shown ? level : 0
    const s = this.el.style
    s.visibility = shown ? 'visible' : 'hidden'
    s.opacity = shown ? (0.15 + 0.65 * level).toFixed(3) : '0'
    if (shown)
      s.transform = `rotate(${(Math.random() * 360).toFixed(1)}deg) scale(${(1 + 0.04 * level).toFixed(3)})`
  }
}
