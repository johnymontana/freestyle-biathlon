// Calls are chosen while the event is live. Never queue a stale play-by-play.
function choices(event, race) {
  const { air, impact } = race
  switch (event) {
    case 'start':
      return ['intro', 'mountain', 'back']
    case 'go':
      return ['go', 'drop', 'send']
    case 'bigAir':
      return ['air', 'orbit', 'lift']
    case 'trick':
      if (air.rot.length === 1) return [air.rot[0].type]
      if (air.rot.length === 2 && air.duration - air.t > 1.4) return ['double', 'chain']
      break
    case 'land':
      if (impact.stomp) return ['stomp', 'ice', 'bolt']
      if (impact.tricks > 1) return ['combo', 'crush']
      if (impact.tricks || impact.speed > 14) return ['clean', 'smooth']
      break
    case 'rush':
      return impact.tricks === 3 ? ['triple', 'rush', 'fire'] : ['rush', 'fire', 'crush']
    case 'fork':
      return ['forest', 'woods', 'secret']
    case 'score':
      if (race.streak === 5) return ['gates']
      if (race.streak > 5 && race.streak % 5 === 0) return ['streak']
      break
    case 'boost':
      if (!race.rush) return ['fast']
      break
    case 'range':
      return ['range', 'steady']
    case 'bull':
      return ['bull', 'dead']
    case 'sweep':
      // Five for five: no round spent beyond the five targets, whatever the magazine holds (eight
      // alone, five in a rules 2 heat; ADR 0036).
      return race.ammo === (race.ruleset?.ammo ?? 8) - 5 ? ['five', 'sweep'] : ['sweep']
    case 'exit':
      if (race.next === 1) return ['last']
      break
    case 'finish':
      return ['finish', 'wrap']
    case 'best':
      return ['best']
    case 'check':
      return ['check', 'mountain', 'fire']
    // Stories (#65), on clips that already fit until #181 renders lines that name riders.
    // playerPassed has none: a caption only.
    case 'playerPass':
    case 'duel':
      return ['fast']
    case 'leadChange':
    case 'comeback':
    case 'stompPass':
      return ['fire']
    case 'rangeSwing':
      return ['check']
  }
}

export const priority = new Set(['start', 'go', 'rush', 'range', 'sweep', 'finish', 'best', 'check'])
const cooldown = {
  trick: 5,
  land: 5,
  bigAir: 10,
  boost: 22,
  bull: 8,
  rush: 4,
  playerPass: 8,
  duel: 15,
  leadChange: 10,
  comeback: 15,
  stompPass: 10,
  rangeSwing: 15,
}

export class Announcer {
  last = {}
  reset() {
    this.busy = 0
    this.next = {}
  }
  constructor() {
    this.reset()
  }
  // rnd picks among the clips: a story passes the heat's seeded generator (#65).
  cue(event, race, now, bank, rnd = Math.random) {
    const lines = choices(event, race)
    if (!lines || this.next[event] > now) return
    const gap = priority.has(event)
      ? 0.04
      : event === 'boost'
        ? 4
        : event === 'land' && race.impact.stomp
          ? 0.3
          : 1.55
    if (this.busy && this.busy + gap > now) return
    const fresh = lines.filter((key) => this.last[event] !== key && !(this.next[key] > now))
    const pool = fresh.length ? fresh : lines.filter((key) => !(this.next[key] > now))
    if (!pool.length) return
    const key = pool[Math.floor(rnd() * pool.length)]
    this.busy = now + bank[key][1]
    this.last[event] = key
    this.next[event] = now + (cooldown[event] ?? 0)
    if (!priority.has(event)) this.next[key] = now + 12
    return key
  }
}

// Convert the physics state into normalized controls for independent sample loops.
export function snowMix(race) {
  const { powder = 0, ice = 0, pressure: normal = 1 } = race.contact ?? {}
  const { air, speed, turn, bend, braking, edgeChange, v, boosting, line } = race
  const pace = Math.min(1, (air?.forward ?? speed) / 41)
  const carve = Math.max(-1, Math.min(1, turn + bend + v * 0.012))
  const pressure = Math.min(1, Math.abs(carve) * 0.74 + 0.56 * Math.abs(edgeChange) + braking)
  const contact = air ? 0 : Math.sqrt(pace * normal)
  const arc = air ? Math.sin((Math.PI * air.t) / air.duration) * Math.min(1, air.height / 11) : 0
  return {
    pace,
    carve,
    pressure,
    arc,
    wind: 0.055 + pace * (0.24 + (boosting ? 0.27 : 0.055)) + arc * 0.22,
    snow: contact * (line ? 0.21 : 0.37) * (1 - 0.68 * powder),
    edge: contact * (pressure + 0.21 * ice) * (line ? 0.47 : 0.89) * (1 + 0.47 * ice - 0.72 * powder),
    powder:
      contact * (1 - 0.84 * ice) * (0.74 * powder + (line ? 0.35 : 0.015) + pressure * 0.32 + braking * 0.36),
  }
}
