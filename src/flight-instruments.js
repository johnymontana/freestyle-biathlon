import { arrow } from './carto/draw.js'
import { distance as ground, height as heightText, rate, rateName, rateNumber, short } from './carto/units.js'
import { density } from './flight-air.js'
import { ASSISTED, AVAILABLE, cushion, groundEffectHeight, required } from './flight-power.js'
import { landingLimits } from './touchdown.js'
import { clamp, mix } from './terrain.js'

// The instruments of flight rules 2 (#356): power against what a hover here would need, the wind
// from the nose, the vertical speed and where it is going, the radar height and the slip. The
// numbers come first, from the flight's own state, then the cockpit panel's dials and the overlay's
// column that draw them. Every warning changes a label or a shape as well as its colour.
export const FULL = 1.1, // the end of the power scale
  HIGH = 0.9, // amber from here, and red from full power
  RADAR = 60, // metres: below this the height reads large, with its bar
  NEAR = 160, // metres from a pad and above the ground: the landing instrument is up
  TILTED = (12 * Math.PI) / 180, // the chase view's horizon shows past this
  TREND = 3 // seconds the vertical-speed arrow looks ahead
const TONES = [
    { at: 10, clear: 13, rate: 0.75 },
    { at: 3, clear: 5, rate: 1 },
  ], // metres where a soft tone sounds on the way down, and above which it can again
  SMOOTH = 0.4,
  WINDOW = 10, // seconds the gust figure remembers
  INTO = Math.PI / 12, // either side of the wind: the sector for full landing marks
  DIRECT = 1 // m/s of wind or vertical air worth an arrow
const lime = '#ddff31',
  cyan = '#7ceaff',
  sky = '#a3e5ff',
  amber = '#ffb663',
  red = '#ff6a55',
  green = '#59d68a',
  ink = '#07172b'

// What the instruments remember of each flight, on its own clock, so a pause holds them still.
const memory = new WeakMap()
function remember(flight) {
  const { clock = 0, vy } = flight
  const wind = flight.wind?.speed ?? 0
  let m = memory.get(flight)
  if (!m || clock < m.clock) memory.set(flight, (m = { clock, vy, climb: 0, peaks: [] }))
  const dt = clock - m.clock
  if (dt > 0) {
    // A strike puts the aircraft elsewhere: that jump is no trend.
    const jump = Math.abs(vy - m.vy) > 40 * dt + 1
    m.climb = jump ? 0 : mix(m.climb, (vy - m.vy) / dt, 1 - Math.exp(-dt / SMOOTH))
    m.clock = clock
    m.vy = vy
  }
  // The strongest wind of each second, for the gust figure.
  const second = Math.floor(clock)
  if (m.peaks.at(-1)?.second !== second) m.peaks.push({ second, wind })
  else m.peaks.at(-1).wind = Math.max(m.peaks.at(-1).wind, wind)
  while (m.peaks[0].second <= second - WINDOW) m.peaks.shift()
  return m
}

// Full power for this Handling, which every power reading is a share of.
const full = (flight) => AVAILABLE + (flight.handling === 'assisted' ? ASSISTED : 0)

// The power a hover right here would take: over this spot, in this wind, with this load.
export function hoverPower(flight) {
  const { x, y, z, height, ground, wind, heading } = flight
  const soft = height < groundEffectHeight ? cushion(ground, x, z, Math.sin(heading), -Math.cos(heading)) : 1
  return required({
    airspeed: wind?.speed ?? 0,
    height,
    density: wind?.density ?? density(y),
    load: flight.load,
    cushion: soft,
  })
}

export function instruments(flight) {
  const m = remember(flight)
  const { wind, vy } = flight
  const level = full(flight)
  const power = flight.power / level
  const speed = wind?.speed ?? 0
  const gust = Math.max(...m.peaks.map((p) => p.wind))
  return {
    power,
    hover: hoverPower(flight) / level,
    state: flight.spent
      ? 'limited'
      : flight.overTorque || power > 1 + 1e-6
        ? 'torque'
        : power >= HIGH
          ? 'high'
          : 'normal',
    air: flight.airspeed ?? flight.speed,
    // Clockwise from the nose to where the wind comes from.
    wind: { speed, gust, from: speed ? wind.from - flight.heading : 0 },
    vy,
    trend: clamp(m.climb * TREND, -10, 10),
    updraft: Math.abs(flight.updraft) > DIRECT ? flight.updraft : 0,
    // The ball falls to the side the nose must turn toward.
    ball: clamp(-(flight.slip ?? 0), -1, 1),
  }
}

const states = {
  normal: ['Power', green],
  high: ['High', amber],
  torque: ['Torque', red],
  limited: ['Limited', red],
}
export const windText = ({ speed, gust }) => {
  const now = rateNumber(speed, 0),
    peak = rateNumber(gust, 0)
  return +peak > +now ? now + ' G' + peak : now
}
// Metres to go before the ground as a share of the bar, full on the snow.
export const radarFill = (height) => 1 - clamp(height / RADAR, 0, 1)

// How far up the tape a vertical speed sits, −1 to 1, stretched near zero where landings are.
export const tape = (v) => Math.sign(v) * Math.sqrt(Math.min(1, Math.abs(v) / 10))

// The power arc: green, amber and red bands round the outside, the power inside them and the mark
// for a hover here across both.
const FROM = 0.75 * Math.PI,
  SWEEP = 1.5 * Math.PI
export const dialAngle = (share) => FROM + (SWEEP * clamp(share, 0, FULL)) / FULL
function gauge(c, x, y, r, { power, hover, state }) {
  const band = r * 0.13
  c.lineCap = 'butt'
  for (const [a, b, color] of [
    [0, HIGH, green],
    [HIGH, 1, amber],
    [1, FULL, red],
  ]) {
    c.beginPath()
    c.arc(x, y, r, dialAngle(a), dialAngle(b))
    c.strokeStyle = color
    c.lineWidth = band
    c.stroke()
  }
  c.beginPath()
  c.arc(x, y, r - 2 * band, dialAngle(0), dialAngle(power))
  c.strokeStyle = states[state][1]
  c.lineWidth = band * 2
  c.stroke()
  c.save()
  c.translate(x, y)
  c.rotate(dialAngle(hover))
  c.fillStyle = 'white'
  c.fillRect(r - 3.4 * band, -band * 0.3, 4.4 * band, band * 0.6)
  c.beginPath()
  c.moveTo(r + band * 0.7, 0)
  c.lineTo(r + band * 2.6, -band * 1.1)
  c.lineTo(r + band * 2.6, band * 1.1)
  c.closePath()
  c.fill()
  c.restore()
  c.lineCap = 'round'
}

// A level tube with the ball in it.
function slipBall(c, x, y, w, h, ball) {
  c.beginPath()
  c.roundRect(x - w, y - h, 2 * w, 2 * h, h)
  c.fillStyle = '#e8eef4'
  c.fill()
  c.fillStyle = ink
  for (const side of [-1, 1]) c.fillRect(x + side * h * 1.25 - 1, y - h, 2, 2 * h)
  c.beginPath()
  c.arc(x + ball * (w - h), y, h * 0.86, 0, 2 * Math.PI)
  c.fill()
}

// The cockpit panel's dials, each side of the moving map, on its 1020 × 360 canvas.
export function dials(c, contact, { height, altitude, speed }, away, attitude) {
  const { flight, reading: r } = contact
  const near = r.distance < NEAR && height < NEAR
  const now = instruments(flight)
  c.fillStyle = ink
  c.fillRect(0, 0, 345, 360)
  c.fillRect(690, 0, 330, 360)
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  function text(label, x, y, size, color, width) {
    c.font = '700 ' + size + 'px Barlow, sans-serif'
    c.fillStyle = color
    c.fillText(label, x, y, width)
  }
  function reading(label, value, x, y, color = 'white', tint = sky) {
    text(label, x, y + 31, 36, tint, 148)
    text(value, x, y + 76, 46, color, 148)
  }

  // The attitude the landing limits test, as the chase cue shows it, without the drawn lean.
  attitude(c, 112, 110, 104, flight.bank, flight.pitch)
  slipBall(c, 112, 236, 84, 12, now.ball)
  const { wind } = now
  if (wind.speed >= DIRECT) arrow(c, 36, 310, wind.from + Math.PI, lime, 27)
  reading('WIND', windText(wind), 148, 264, lime)

  // Vertical speed, with where it is heading and the air it is moving through.
  const x = 288,
    zero = 176,
    span = 122
  const at = (v) => zero - span * tape(v)
  const steep = near && r.reasons.descent
  text(steep ? 'SINK' : 'V/S', x, 31, 36, steep ? amber : sky, 100)
  c.fillStyle = '#1c3450'
  c.fillRect(x - 17, zero - span, 34, 2 * span)
  c.fillStyle = 'white'
  for (const v of [-10, -5, -2, -1, 0, 1, 2, 5, 10]) c.fillRect(x - 17, at(v) - 1.5, v ? 12 : 34, 3)
  c.fillStyle = steep ? amber : cyan
  c.fillRect(x - 1, Math.min(zero, at(now.vy)), 18, Math.abs(at(now.vy) - zero))
  if (near) {
    c.fillStyle = red
    c.fillRect(x - 26, at(-landingLimits.descent) - 2.5, 52, 5)
  }
  if (Math.abs(now.trend) > 0.5) {
    const to = at(now.vy + now.trend)
    c.fillStyle = 'white'
    c.fillRect(x + 24, Math.min(to, at(now.vy)), 5, Math.abs(to - at(now.vy)))
    arrow(c, x + 26, to, now.trend > 0 ? 0 : Math.PI, 'white', 9)
  }
  if (now.updraft) arrow(c, x - 36, zero, now.updraft > 0 ? 0 : Math.PI, now.updraft > 0 ? lime : amber, 17)
  text((now.vy > 0 ? '+' : '') + rateNumber(now.vy), x, 344, 44, steep ? amber : 'white', 104)

  const [label, color] = states[now.state]
  gauge(c, 772, 88, 66, now)
  text(Math.round(100 * now.power) + '%', 772, 103, 40, 'white', 84)
  text(label.toUpperCase(), 772, 180, 36, now.state === 'normal' ? sky : color, 158)
  const low = height < RADAR
  text(low ? 'RADAR' : 'HEIGHT', 926, 31, 36, sky, 150)
  text(short(height), 926, low ? 106 : 90, low ? 64 : 46, 'white', 150)
  if (low) {
    c.fillStyle = '#1c3450'
    c.fillRect(1003, 10, 12, 166)
    c.fillStyle = lime
    c.fillRect(1003, 10, 12, 166 * radarFill(height))
    c.fillStyle = 'white'
    c.fillRect(996, 173, 24, 4)
  }
  const fast = near && r.reasons.speed
  reading(fast ? 'SLOW' : 'GND', rate(speed), 772, 192, fast ? amber : near ? lime : cyan, fast ? amber : sky)
  reading('AIR', rate(now.air), 937, 192)
  reading('DEST', away == null ? '—' : ground(away), 772, 278, lime)
  reading('ALT', heightText(altitude), 937, 278)
}

// The screen box of the cockpit panel, which scene labels keep out of.
export function panelBox(camera, screen, w, h) {
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
  for (const x of [-0.51, 0.51])
    for (const y of [-0.18, 0.18]) {
      const p = screen.localToWorld(screen.position.clone().set(x, y, 0)).project(camera)
      const a = (w * (1 + p.x)) / 2,
        b = (h * (1 - p.y)) / 2
      box.left = Math.min(box.left, a)
      box.right = Math.max(box.right, a)
      box.top = Math.min(box.top, b)
      box.bottom = Math.max(box.bottom, b)
    }
  return box
}

// The landing instrument's `value / limit`, which never rounds an excess down to the limit.
function limited(name, value, limit, over) {
  const max = rateNumber(limit),
    v = rateNumber(value)
  return name + '  ' + (over && v === max ? '>' : '') + v + ' / ' + max + ' ' + rateName()
}

// The rows of the overlay's left column that fit in `room` rows, in the order drawn. A short
// screen drops the altitude, then the airspeed, and folds the power and wind onto one line.
export function columnRows({ low, near, updraft }, room) {
  const rows = [
    { id: 'gauges', rows: 3.6 },
    { id: 'height', rows: low ? 1.7 : 1 },
    { id: 'speed', rows: 1 },
    { id: 'vertical', rows: 1 },
    ...(updraft ? [{ id: 'updraft', rows: 1 }] : []),
    ...(near ? [] : [{ id: 'air', rows: 1 }]),
    { id: 'altitude', rows: 1 },
  ]
  const tall = () => rows.reduce((sum, r) => sum + r.rows, 0)
  const without = (id) => {
    const i = rows.findIndex((r) => r.id === id)
    if (i >= 0) rows.splice(i, 1)
  }
  if (tall() > room) without('altitude')
  if (tall() > room) without('air')
  if (tall() > room) rows[0] = { id: 'line', rows: 1 }
  if (tall() > room) rows.find((r) => r.id === 'height').rows = 1
  if (tall() > room) without('updraft')
  return rows
}

export function column({ c, text, panel }, contact, { x, y, left, side, font, row, bottom, near }) {
  const { flight, reading: r } = contact
  const now = instruments(flight)
  const { height } = flight
  const low = height < RADAR
  const list = columnRows({ low, near, updraft: now.updraft }, (bottom - y - 9) / row)
  panel(x, y, side, list.reduce((sum, item) => sum + item.rows, 0) * row + 8)
  const [name, color] = states[now.state]
  const percent = Math.round(100 * now.power) + '%'
  const { wind } = now
  let top = y + 4
  for (const { id, rows } of list) {
    const middle = top + (rows * row) / 2
    if (id === 'gauges') {
      const gx = left + side * 0.27,
        wx = left + side * 0.75
      const radius = Math.min(side * 0.2, row * 1.15)
      gauge(c, gx, top + radius + 6, radius, now)
      text(percent, gx, top + radius + 6, radius * 1.7, 'white', font - 1)
      text(name, gx, top + row * 3.1, side * 0.5, now.state === 'normal' ? cyan : color)
      if (wind.speed >= DIRECT) arrow(c, wx, top + row * 0.75, wind.from + Math.PI, lime, row * 0.55)
      text(windText(wind) + ' ' + rateName(), wx, top + row * 1.85, side * 0.5, lime)
      slipBall(c, wx, top + row * 3.1, side * 0.18, 5, now.ball)
    } else if (id === 'line') {
      // A bar with the same bands' colours and the hover mark, beside the wind.
      const bx = left + 7,
        width = side * 0.5 - 10
      const share = (v) => (width * clamp(v, 0, FULL)) / FULL
      text(name + ' ' + percent, bx + width / 2, middle - 1, width + 10, color, font - 1)
      c.fillStyle = '#ffffff40'
      c.fillRect(bx, top + row - 3, width, 3)
      c.fillStyle = color
      c.fillRect(bx, top + row - 3, share(now.power), 3)
      c.fillStyle = 'white'
      c.fillRect(bx + share(now.hover) - 1, top + row - 7, 2, 7)
      if (wind.speed >= DIRECT) arrow(c, left + side * 0.58, middle, wind.from + Math.PI, lime, 7)
      text(windText(wind) + ' ' + rateName(), left + side * 0.8, middle, side * 0.4, lime, font - 1)
    } else if (id === 'height') {
      const big = rows > 1
      const size = big ? font * 1.6 : font + 2
      text((big ? '' : 'Height  ') + short(height), x, middle, side - (low ? 34 : 0), 'white', size)
      if (low) {
        const tall = rows * row - 4
        for (const [share, shade] of [
          [1, '#ffffff40'],
          [radarFill(height), lime],
        ]) {
          c.fillStyle = shade
          c.fillRect(left + side - 14, top + 1, 6, tall * share)
        }
        c.fillStyle = 'white'
        c.fillRect(left + side - 18, top + 1 + tall, 14, 2)
      }
    } else if (id === 'speed') {
      if (r.speed) arrow(c, left + 12, middle, flight.track - flight.heading, cyan, 7)
      const over = r.reasons.speed
      const label = near
        ? limited('Drift', r.speed, landingLimits.speed, over)
        : 'Ground speed  ' + rate(r.speed)
      text(label, x + 8, middle, side - 16, near && over ? amber : near ? lime : cyan)
    } else if (id === 'vertical') {
      const over = r.reasons.descent
      const label = near
        ? limited('Descent', r.descent, landingLimits.descent, over)
        : 'Vertical  ' + (now.vy > 0 ? '+' : '') + rate(now.vy)
      if (Math.abs(now.trend) > 0.5)
        arrow(
          c,
          left + 12,
          middle,
          now.trend > 0 ? 0 : Math.PI,
          'white',
          4 + Math.min(4, Math.abs(now.trend)),
        )
      text(label, x + 8, middle, side - 16, near && over ? amber : 'white')
    } else if (id === 'updraft') {
      const up = now.updraft > 0
      arrow(c, left + 12, middle, up ? 0 : Math.PI, up ? lime : amber, 7)
      text(
        (up ? 'Lift  ' : 'Sink  ') + rate(Math.abs(now.updraft)),
        x + 8,
        middle,
        side - 16,
        up ? lime : amber,
      )
    } else if (id === 'air') text('Airspeed  ' + rate(now.air), x, middle, side)
    else text('Altitude  ' + heightText(flight.altitude), x, middle, side, cyan)
    top += rows * row
  }
}

// At most two lines of banner: what the pilot must act on first. They keep the order given.
const RANK = [
  'impact',
  'warning',
  'cue',
  'step',
  'caption',
  'autopilot',
  'parked',
  'lesson',
  'cruise',
  'callout',
]
export function fewest(items) {
  const rank = ({ kind }) => RANK.indexOf(kind)
  const kept = [...items].sort((a, b) => rank(a) - rank(b)).slice(0, 2)
  return items.filter((item) => kept.includes(item))
}

// The chase view's attitude cue: a faint level line through the aircraft and its own wings and
// nose against it, near a pad or in a steep attitude. It reads the physical attitude, which the
// landing limits test and the cockpit ball shows too. The drawn cabin can sit a few degrees off it
// while the hover hold leans it (#342).
export const horizonShows = (flight, near) => near || Math.hypot(flight.pitch, flight.bank) > TILTED
export function horizon(c, { flight }, camera, near, project) {
  if (!horizonShows(flight, near)) return
  const at = project({ x: flight.x, y: flight.y + 1.6, z: flight.z })
  if (!at) return
  // The camera may roll a little with the bank, so level is where the world has it.
  const level = Math.asin(clamp(camera.up.clone().set(1, 0, 0).applyQuaternion(camera.quaternion).y, -1, 1))
  c.save()
  c.translate(...at)
  c.rotate(level)
  c.lineCap = 'round'
  c.beginPath()
  for (const side of [-1, 1]) {
    c.moveTo(side * 64, 0)
    c.lineTo(side * 118, 0)
  }
  c.lineWidth = 2
  c.strokeStyle = '#ffffff99'
  c.stroke()
  const steep = Math.hypot(flight.pitch, flight.bank) > landingLimits.tilt
  c.translate(0, -flight.pitch * 160)
  c.rotate(flight.bank)
  c.beginPath()
  for (const side of [-1, 1]) {
    c.moveTo(side * 62, 0)
    c.lineTo(side * 90, 0)
    // Past the landing limit the tips turn down, so the shape warns as well as the colour.
    if (steep) c.lineTo(side * 90, 10)
  }
  for (const [width, color] of [
    [6, '#04182e99'],
    [3, steep ? amber : lime],
  ]) {
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  c.restore()
}

// On the landing instrument's plan view, with the nose up: a lime sector on the ring where the
// wind comes from, and its arrow blowing in over it.
export function windMark(c, flight, x, y, ring) {
  const { wind } = instruments(flight)
  if (wind.speed < DIRECT || ring < 6) return
  const from = wind.from - Math.PI / 2
  c.beginPath()
  c.moveTo(x, y)
  c.arc(x, y, ring, from - INTO, from + INTO)
  c.closePath()
  c.fillStyle = '#ddff3155'
  c.fill()
  arrow(c, x + ring * Math.cos(from), y + ring * Math.sin(from), wind.from + Math.PI, lime, 7)
}

// Soft tones at 10 m and 3 m on the way down to a landing, for the ear: the playback rate for the
// tone to sound now, or null. The radar height shows the same. Each sounds once until the aircraft
// has climbed clear of its line, so a hover across one stays quiet.
export function heightTone({ flight, parked, reading }) {
  const { height } = flight
  const armed = (flight.toned ??= TONES.map(({ at }) => height > at))
  let sound = null
  TONES.forEach(({ at, clear, rate }, i) => {
    if (height > clear) armed[i] = true
    if (height > at || !armed[i]) return
    armed[i] = false
    sound ??= rate
  })
  return parked || flight.striking || !(reading?.distance <= NEAR) ? null : sound
}
