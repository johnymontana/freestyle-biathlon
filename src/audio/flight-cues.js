import { heightTone } from '../flight-instruments.js'
import { clamp } from '../terrain.js'

// What flight rules 2 sounds like (#360), as plain numbers and names from the flight's own state:
// how loud each bed is, and which cue is due. No Web Audio here; src/audio/flight-sound.js plays
// them. Every cue marks something the screen shows as well: a banner, the radar height, a caption
// or the contact itself.
const DEG = Math.PI / 180
const CONTACT = 0.02, // metres under the skids that count as touching
  AGAIN = 0.9, // seconds between repeats of the terrain and sink tone
  LANDING = { speed: 6, distance: 200 }, // slower and nearer a pad than this, the snow is meant to be close
  LULL = 10, // seconds without a terrain warning before another is new
  REST = 4, // seconds before the master tone may sound again
  DROOP = 1.2, // seconds the rotor sags at the torque limit
  SAG = 0.03
const smooth = (x, a, b) => {
  const u = clamp((x - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}

const memory = new WeakMap()
const recall = (flight) => {
  let m = memory.get(flight)
  if (!m) memory.set(flight, (m = { clock: flight.clock ?? 0 }))
  return m
}

// The blades slap with power, and with the disc loaded in a descending turn or a flare.
export function slap({ power, rotor = 1, vy, bank, pitch, speed, height }) {
  const turn = smooth(-vy, 2, 5) * smooth(Math.abs(bank), 7 * DEG, 18 * DEG)
  const flare = smooth(pitch, 6 * DEG, 14 * DEG) * smooth(speed, 5, 15) * (1 - smooth(height, 60, 120))
  return rotor * clamp(smooth(power, 0.75, 1.05) + 0.45 * turn + 0.45 * flare, 0, 1)
}

// Bed levels and playback rates now. The wind is the air past the cabin, so a hover in a
// headwind is heard and a tailwind is not.
export function beds(flight, view) {
  const { power, rotor, airspeed = 0, rough = 0, cloud = 0, clock = 0 } = flight
  const m = recall(flight)
  const limited = !!(flight.overTorque || flight.spent)
  if (limited && !m.limited) m.droop = clock
  m.limited = limited
  const sag = m.droop !== undefined && clock >= m.droop && clock - m.droop < DROOP ? SAG : 0
  const cabin = view === 'cockpit'
  const pace = airspeed / (airspeed + 45)
  // Two slow beats against each other, so gusts never settle into a throb.
  const flutter = 1 + 0.45 * Math.min(1, rough) * Math.sin(9.1 * clock) * Math.sin(3.7 * clock + 1)
  return {
    rotor: 0.68 * rotor,
    turn: Math.max(0.05, rotor * (1 - sag)),
    slap: 0.5 * slap(flight),
    turbine: 0.4 * power,
    spool: 0.53 + 0.52 * power,
    wind: 1.2 * pace * flutter,
    rush: 0.8 + 0.78 * pace,
    hiss: 0.2 * cloud,
    rattle: cabin ? 0.16 * smooth(rough, 0.1, 1) : 0,
    // The cabin closes everything outside to a dull roar.
    outside: cabin ? 0.5 : 1,
    cutoff: cabin ? 1100 : 18500,
  }
}

// The cues due since the last call, once a step or once a frame. `caption` is the radio's.
export function cues(contact, event, caption) {
  const { flight, reading, parked } = contact
  const m = recall(flight)
  const { clock = 0 } = flight
  const due = []
  const touching = (reading?.skidGap ?? 1) <= CONTACT
  const landed = touching && m.touching === false
  const { down = 0 } = m
  m.touching = touching
  m.down = Math.max(0, -(flight.vy ?? 0))
  const type = event?.type
  const level = clamp(0.25 + down / 2, 0.25, 1)
  if (type === 'impact') due.push({ kind: 'strike' })
  else if (!flight.striking && (landed || type === 'firm')) {
    m.skids = 1 - (m.skids ?? 1)
    due.push({ kind: 'skid', which: m.skids, level: type === 'firm' ? 1 : level })
    if (type === 'firm') due.push({ kind: 'scrape', level: clamp(0.35 + flight.speed / 6, 0, 1) })
  }
  // The radio keys up as a caption opens, not as one a warning hid comes back.
  if (caption && caption !== m.caption) due.push({ kind: 'squelch' })
  m.caption = caption ?? m.caption
  // One pip at 10 m, two at 3 m.
  const near = heightTone(contact)
  if (near) due.push({ kind: 'low', times: near < 1 ? 1 : 2 })
  const quiet = parked || flight.striking
  // Terrain ahead repeats in cruise. Landing, where the warning comes and goes, it sounds once.
  const terrain = !quiet && !!flight.terrainWarning
  const landing = flight.speed < LANDING.speed && reading?.distance < LANDING.distance
  const heard = clock - m.terrain < LULL
  if (terrain) m.terrain = clock
  const high = (terrain && !(landing && heard)) || (!quiet && flight.settlingRisk > 0.5 && !flight.settling)
  if (high && !(clock - m.high < AGAIN)) {
    due.push({ kind: 'high' })
    m.high = clock
  }
  const master = !quiet && !!(flight.settling || flight.overTorque || flight.spent)
  if (master && !m.master && !(clock - m.rang < REST)) {
    due.push({ kind: 'master' })
    m.rang = clock
  }
  m.master = master
  return due
}
