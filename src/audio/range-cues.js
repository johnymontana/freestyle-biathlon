// The graded range's sound cues (#322, ADR 0050), from one step of race state to the next. Pure:
// no Web Audio, three or DOM, so a test can count them. Fed once a step (SUBSTEP) while the race
// runs, a tracker gives:
// - beat: one on each step a heartbeat lands (state.beat), held when the breath is held;
// - shot: one for each round spent (race.fired);
// - hit or miss: one for each shot, hit when the shot left a new impact in race.impacts, at the
//   target's index i; a miss carries where it landed across the bank, x in target units;
// - bolt: halfway through the bolt's cycle after a shot (#312);
// - click: one for each sight click made (#315);
// - load: a spare dropping into the breech, once loaded by hand (#316);
// - wind: the wind rising or easing by WIND_STEP from where it last cued (#314), rising true or
//   false.
// A new stint at a range starts afresh: what the state holds as the rider arrives cues nothing.

export const WIND_STEP = 0.15

export const rangeTracker = () => ({
  at: null,
  fired: 0,
  hits: 0,
  clicks: 0,
  chamber: null,
  bolt: 0,
  wind: 0,
})

const impacted = (impacts) => impacts.reduce((n, p) => (p ? n + 1 : n), 0)

// Fills out with this step's cues for race, in the order they happened, and returns it.
export function rangeCues(track, race, out = []) {
  out.length = 0
  const s = race.shooting
  // The range being shot, or the one just left: the step that clears it fires its last shot.
  const at = !s ? null : race.phase === 'range' ? race.next : race.phase === 'leaving' ? race.next - 1 : null
  if (at === null || (race.phase === 'leaving' && track.at !== at)) {
    track.at = null
    return out
  }
  if (track.at !== at) {
    Object.assign(track, {
      at,
      fired: race.fired,
      hits: impacted(race.impacts),
      clicks: race.clicks ?? 0,
      chamber: race.chamber ?? null,
      bolt: 0,
      wind: Math.abs(s.wind ?? 0),
    })
    return out
  }
  if (race.phase === 'range' && s.beat) out.push({ kind: 'beat', held: !!s.held })
  const shots = race.fired - track.fired
  if (shots > 0) {
    const hits = impacted(race.impacts) - track.hits
    for (let k = 0; k < shots; k++) {
      out.push({ kind: 'shot' })
      // A step holds one shot at most (the bolt), so a hit is the last one's.
      if (k === shots - 1 && hits > 0) out.push({ kind: 'hit', i: race.lastHit?.i ?? 0 })
      else out.push({ kind: 'miss', x: race.lastShot?.x ?? 0 })
    }
    track.fired = race.fired
    track.hits += hits
    track.bolt = race.bolt ?? 0
  }
  if (track.bolt && race.cooldown <= track.bolt / 2) {
    track.bolt = 0
    if (race.phase === 'range') out.push({ kind: 'bolt' })
  }
  const clicks = race.clicks ?? 0
  for (let k = Math.abs(clicks - track.clicks); k > 0; k--) out.push({ kind: 'click' })
  track.clicks = clicks
  if (track.chamber === 'loading' && race.chamber === 'ready') out.push({ kind: 'load' })
  track.chamber = race.chamber ?? null
  const wind = Math.abs(s.wind ?? 0)
  if (Math.abs(wind - track.wind) >= WIND_STEP) {
    out.push({ kind: 'wind', rising: wind > track.wind })
    track.wind = wind
  }
  if (race.phase === 'leaving') track.at = null
  return out
}
