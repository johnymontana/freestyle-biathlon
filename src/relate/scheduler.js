// When rider minds think (#59): one rider a frame, in rotation, each at most `rate` times a second
// of heat clock. No Relate here; src/relate/minds.js asks pick() once a frame.

// Turns a second per graphics profile level (src/graphics.js): Battery saver 2, Balanced and
// Ultra 5.
export const rateFor = (level) => (level <= 0 ? 2 : 5)

// The Relate milliseconds a frame may already have spent before a turn is skipped.
export const FRAME_BUDGET_MS = 2

// The game paces a turn's engine calls (openMinds callMs in ./minds.js): a frame lets one call
// through, and more while that frame's calls have taken under this many ms.
export const FRAME_CALL_MS = 1

// No turn starts in the countdown's last half second, when every rider is about to go.
export const QUIET_COUNT = 0.5

// n riders by index. Each pick() is one frame; it returns the index of the rider to think, or
// null for none. `due(i)` says whether rider i may think at all now (skiing, mind open).
export function scheduler(n, { rate = 5, budgetMs = FRAME_BUDGET_MS } = {}) {
  const gap = 1 / rate
  const last = new Array(n).fill(-Infinity)
  let next = 0
  let skipped = 0
  let queued = 0
  let yielded = false
  return {
    get skipped() {
      return skipped
    },
    get queueSkips() {
      return queued
    },
    // clock: the heat clock. spent: Relate ms already spent this frame. count: seconds left in the
    // countdown, or null once the race is under way.
    pick({ clock, spent = 0, busy = false, paused = false, replay = false, count = null, due = () => true }) {
      if (paused || replay || n === 0) return null
      if (count !== null && count < QUIET_COUNT) return null
      for (let k = 0; k < n; k++) {
        const i = (next + k) % n
        if (clock - last[i] < gap || !due(i)) continue
        if (spent >= budgetMs) {
          skipped++
          return null
        }
        // The worker reports spent time on reply. Give an outstanding
        // request one draw to finish before starting the decision clock.
        // A steady stream of other reads must not starve this rider.
        if (busy && !yielded) {
          skipped++
          queued++
          yielded = true
          return null
        }
        yielded = false
        last[i] = clock
        next = (i + 1) % n
        return i
      }
      return null
    },
  }
}
