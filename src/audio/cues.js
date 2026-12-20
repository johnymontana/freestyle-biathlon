// Which effect a rival's heat event plays (#178, #179): a cue from the slope bank, its level and
// rate. Variation comes from the event's sequence number, never Math.random, so a seeded heat
// plays the same sounds each run. Events with no entry are silent for rivals: scoring chimes
// and the announcer belong to the player.

// A cheap hash of the event's place in the heat log, in [0, 1).
const jitter = (seq) => (((seq * 2654435761) >>> 0) % 1000) / 1000

// kind: [cue, volume, rate]. rate may depend on the event.
const table = {
  jump: ['pop', 0.5, 1.05],
  trick: ['spin', 0.42, 1.1],
  land: ['thud', 0.66, (e) => 1.15 - 0.3 * Math.min(1, e.speed / 18)],
  rush: ['thud', 0.75, 0.9],
  boost: ['surge', 0.55, 1],
  fall: ['fall', 0.72, 1],
  bump: ['shove', 0.66, 1],
  // A shove that lands (#147) is heavier than a bump. A knockdown is the victim's impact; the
  // fall that follows it plays its own cue.
  shove: ['shove', 0.8, 0.92],
  knockdown: ['thud', 0.72, 0.82],
  hit: ['rifle', 0.6, 1],
  miss: ['rifle', 0.6, 1],
}

// A rules 2 shot is logged twice: as the Race's hit or miss and as the heat's shot event. Play
// the Race's and let the target ring follow a hit. Under the graded range (#322) a miss's thud
// in the snow bank follows it too, so a neighbour's miss is heard as one, not only as no ring.
const follow = { hit: 'ring' }
const gradedFollow = { hit: 'ring', miss: 'thud' }
// The rate of what follows: the bank's thud low and dull.
const followRate = { ring: 1, thud: 0.62 }

// graded: whether the heat races the graded range (range: 2).
export function rivalCue(event, out = {}, graded = false) {
  const row = table[event.kind]
  if (!row) return null
  const [cue, volume, rate] = row
  const j = jitter(event.seq)
  out.cue = cue
  out.volume = volume * (0.9 + 0.2 * j)
  out.rate = (typeof rate === 'function' ? rate(event) : rate) * (0.96 + 0.08 * j)
  out.then = (graded ? gradedFollow : follow)[event.kind] ?? null
  out.thenRate = out.then ? followRate[out.then] : 1
  return out
}
