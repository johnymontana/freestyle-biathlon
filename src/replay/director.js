// Which rider the replay camera follows (#187). A pure function of the playhead, so seeking
// lands on the same shot however it is reached, and nothing here reads or writes a race.
//
// Cues are { t, rider, other } in tape seconds. Until the heat event graph (#67) supplies its
// replay moments as tape.cues, they come from the heat's own event log: passes, bumps and
// falls.

// Heat event kinds that are worth a cut.
export const CUE_KINDS = new Set(['overtake', 'bump', 'fall'])
// Seconds the camera arrives before a cue and stays after it.
export const LEAD = 1
export const HOLD = 2.5
// Metres within which a second rider is framed with the one followed.
export const PAIR_WITHIN = 10

// Cues from a heat's event log. clockAt: the heat clock at the tape's first frame. player: the
// player's rider id; events about the player alone are left to the player's own camera.
export function heatCues(events, clockAt, player) {
  if (!events || clockAt == null) return []
  const cues = []
  for (const e of events) {
    if (!CUE_KINDS.has(e.kind)) continue
    const t = e.t - clockAt
    if (t < 0) continue
    const other = e.passed ?? e.other ?? e.actor ?? null
    // A pass or bump between the player and a rival shows the rival.
    const rider = e.rider === player ? other : e.rider
    if (!rider || rider === player) continue
    cues.push({ t, rider, other, kind: e.kind })
  }
  return cues.sort((a, b) => a.t - b.t)
}

// The cues a tape cuts on: the event graph's when #67 sets tape.cues, else the heat log's.
export function tapeCues(tape) {
  return tape.cues ?? heatCues(tape.events, tape.clockAt, tape.riders[0])
}

// The rider id to follow at t, or null for the player. A cue opens a shot from LEAD before it to
// HOLD after it. A cue about the same rider extends the open shot, and a cue about another rider
// waits for the open shot to end, or is dropped if it ends first, so a busy grid never flickers.
// A highlighted pair already has its own shot, centred on the player and the named
// rival. An unrelated cue must not cut away from that pair until the loop ends.
export function directed(cues, t, pair = null) {
  if (pair != null) return null
  let shot = null
  for (const c of cues) {
    const start = c.t - LEAD
    if (start > t) break
    const end = c.t + HOLD
    if (shot && start <= shot.end) {
      if (c.rider === shot.rider) shot.end = end
      continue
    }
    shot = { rider: c.rider, end }
  }
  return shot && t <= shot.end ? shot.rider : null
}
