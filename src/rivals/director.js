import { clamp } from '../terrain.js'

// Pack pacing and difficulty (#153), with no rider's speed scaled. A difficulty picks the field:
// which riders of the cast race and how often they pick a weaker tactic. The heat director gives
// each policy v2 rival an intent: one rider to chase, one to hold off, and whether to conserve
// (far in the lead) or take risks (far behind). Intents only change which tactic a rider picks
// (src/rivals/tactics.js); nothing here reads or writes a rider's speed or acceleration.

// Each difficulty races riders of the cast whose skill lies in skill, with their mistake trait
// times mistake and, where it sets accuracy, their shooting accuracy capped there. Start values,
// tuned with pnpm relate:quality -- --difficulty and --fields. Normal caps accuracy at 0.8 so the
// two most accurate riders in its range do not win most heats from the range (#153): under rules 2
// each miss is a hold, and a field of six or eight nearly always holds one of them. The cap changes
// shooting only, its aim and how fast a rider fires, never a rider's ski speed (ADR 0044).
// aim caps the skill at each stage, prone and standing, that policy v3 shoots the graded range with
// (#328): it reads those traits, which the accuracy cap does not reach. No other policy reads them,
// so races under the old range stay as they were.
export const DIFFICULTIES = Object.freeze({
  easy: Object.freeze({ skill: [0.45, 0.8], mistake: 1.5, aim: 0.75 }),
  normal: Object.freeze({ skill: [0.6, 0.9], mistake: 1, accuracy: 0.8, aim: 0.85 }),
  hard: Object.freeze({ skill: [0.7, 1], mistake: 0.5 }),
})
export const DIFFICULTY = Object.keys(DIFFICULTIES)
// The difficulty for each choice of the game's difficulty setting (src/controls.js).
export const fromSetting = Object.freeze({ relaxed: 'easy', standard: 'normal', expert: 'hard' })

// The cast a difficulty races: the riders in its skill range, each with its mistake trait scaled
// and its accuracy and stage skills capped where the difficulty sets a cap.
export function difficultyCast(name, cast) {
  const d = DIFFICULTIES[name]
  if (!d) throw new Error(`unknown difficulty ${name}; use ${DIFFICULTY.join(', ')}`)
  const [lo, hi] = d.skill
  return cast
    .filter((p) => p.skill >= lo && p.skill <= hi)
    .map((p) =>
      Object.freeze({
        ...p,
        mistake: clamp((p.mistake ?? 0.5) * d.mistake, 0, 1),
        ...(d.accuracy !== undefined && { accuracy: Math.min(p.accuracy, d.accuracy) }),
        ...(d.aim !== undefined && {
          prone: Math.min(p.prone ?? p.accuracy, d.aim),
          standing: Math.min(p.standing ?? p.accuracy, d.aim),
        }),
      }),
    )
}

// Start values. The director decides every `every` seconds of heat clock. A leader more than
// `conserve` seconds clear of second conserves; a rider more than `risk` seconds behind the
// leader takes risks. No intent changes in the last `final` share of the course, or for a rival
// within `near` seconds of the player. Under the graded range a rider is sent no catch-up help, no
// risk mode, for `settle` seconds after it leaves a range, so the range result stands (#324).
export const DIRECTOR = Object.freeze({ every: 0.5, conserve: 3, risk: 5, final: 0.2, near: 3, settle: 5 })

// Seconds between two riders at the slower one's pace, plus the difference in their start
// delays, so a pursuit's handicap counts as time already served: positive when a is ahead.
const seconds = (a, b) =>
  (a.race.d - b.race.d) / Math.max(8, Math.min(a.race.speed, b.race.speed)) + (a.start ?? 0) - (b.start ?? 0)

// The heat director. player names the player's rider id (the human rider by default). update(heat)
// decides at most once per `every` seconds and sets rider.intent on each rival:
// { chase, hold, mode }, where chase and hold are rider ids or null and mode is 'conserve', 'risk'
// or null. It reads the riders' distances and speeds and writes nothing else.
export function director({ player = null } = {}) {
  let last = -Infinity
  let heat = null
  // Under the graded range, the heat clock each rider was last seen at a range.
  let ranged = new Map()
  let tick = -1
  function update(h) {
    if (h !== heat) {
      heat = h
      last = -Infinity
      ranged = new Map()
      tick = -1
    }
    // Once a heat update, though every rival's drive calls this.
    if (h.ruleset?.range === 2 && h.ticks !== tick) {
      tick = h.ticks
      for (const r of h.riders)
        if (r.race.phase === 'range' || r.race.phase === 'leaving') ranged.set(r, h.clock)
    }
    if (h.clock - last < DIRECTOR.every) return
    last = h.clock
    const you = h.riders.find((r) => r.id === player) ?? h.player
    // Riders still racing, leader first by time; finishers set no pace.
    const order = h.riders.filter((r) => r.race.phase !== 'done').sort((a, b) => seconds(b, a))
    const [first, second] = order
    const length = h.course.length
    order.forEach((r, k) => {
      if (r === you || r.race.phase === 'done') return
      // Late in the course and close to the player the race is left alone.
      const late = r.race.d > (1 - DIRECTOR.final) * length
      const close = you && you.race.phase !== 'done' && Math.abs(seconds(r, you)) < DIRECTOR.near
      if (r.intent !== undefined && (late || close)) return
      if (late || close) {
        r.intent = null
        return
      }
      // The player first: chase the player when ahead, hold the player off when behind.
      const ahead = you && seconds(you, r) > 0 ? you : (order[k - 1] ?? null)
      const behind = you && seconds(r, you) > 0 ? you : (order[k + 1] ?? null)
      let mode = null
      if (r === first && second && seconds(first, second) > DIRECTOR.conserve) mode = 'conserve'
      else if (
        seconds(first, r) > DIRECTOR.risk &&
        !(h.clock - (ranged.get(r) ?? -Infinity) < DIRECTOR.settle)
      )
        mode = 'risk'
      r.intent = { chase: ahead?.id ?? null, hold: behind?.id ?? null, mode }
    })
  }
  return { update }
}

// Entries whose drives run the director before they decide. It decides at most every
// DIRECTOR.every seconds, so the calls after the first in a tick return at once. The player's
// entry, and any other with no persona, keeps its drive.
export function directed(entries, dir) {
  return entries.map((e) =>
    e.persona
      ? {
          ...e,
          drive: (rider, heat, dt) => {
            dir.update(heat)
            e.drive(rider, heat, dt)
          },
        }
      : e,
  )
}
