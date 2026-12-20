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
  land: ['land', 0.62, (e) => 1.2 - 0.35 * Math.min(1, e.speed / 18)],
  rush: ['land', 0.7, 0.9],
  boost: ['boost', 0.5, 1],
  fall: ['fall', 0.7, 1],
  bump: ['shove', 0.66, 1],
  hit: ['rifle', 0.6, 1],
  miss: ['rifle', 0.6, 1],
  shot: ['rifle', 0.6, 1],
}

// A rules 2 shot is logged twice: as the Race's hit or miss and as the heat's shot event. Play
// the Race's and let the target ring follow a hit.
const follow = { hit: 'ring' }

export function rivalCue(event, out = {}) {
  const row = event.kind === 'shot' ? null : table[event.kind]
  if (!row) return null
  const [cue, volume, rate] = row
  const j = jitter(event.seq)
  out.cue = cue
  out.volume = volume * (0.9 + 0.2 * j)
  out.rate = (typeof rate === 'function' ? rate(event) : rate) * (0.96 + 0.08 * j)
  out.then = follow[event.kind] ?? null
  return out
}

// Cues the first bank may lack, with the slope cue that stands in until #179 renders them.
export const standIns = {
  carve: 'snow',
  scrape: 'edge',
  fall: 'land',
  shove: 'land',
  whoosh: 'cut',
  rifle: 'shot',
  ring: 'steel',
}

export const resolve = (bank, cue) => (cue in bank ? cue : standIns[cue] in bank ? standIns[cue] : null)
