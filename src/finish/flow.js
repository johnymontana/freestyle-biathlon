// The finish flow's stages (#186), as a clock with no DOM, three or audio:
//
//   runout   the finish camera watches the line while the field skis in, for RUNOUT seconds;
//            the first SLOW_FOR of them in slow motion when the finish was close
//   board    the results board and the awards, until the player continues
//   podium   the top three on the podium, for PODIUM_HOLD seconds or until the player continues
//   results  the results panel, where the flow ends
//
// skip() goes straight to results from any stage: one input skips the whole flow. The field
// runs on in whole steps of race time whatever the playback rate, so slow motion and skipping
// never change a result.

export const RUNOUT = 4
export const SLOW_FOR = 1.8
export const SLOW = 0.3
export const PODIUM_HOLD = 6
export const STAGES = ['runout', 'board', 'podium', 'results']

export class FinishFlow {
  // close: the finish was within CLOSE_FINISH at the line (see lineGap). podium: there are three
  // riders to stand on it.
  constructor({ close = false, podium = true } = {}) {
    this.close = close
    this.podium = podium
    this.stage = 'runout'
    this.t = 0
  }
  get done() {
    return this.stage === 'results'
  }
  // Playback rate during the run-out.
  get rate() {
    return this.stage === 'runout' && this.close && this.t < SLOW_FOR ? SLOW : 1
  }
  // Advances dt real seconds. Returns the race seconds the field should run this frame: dt at
  // the playback rate in the run-out, and none after it, where the caller fast-forwards the rest.
  update(dt) {
    if (this.stage === 'runout') {
      const slice = dt * this.rate
      this.t += dt
      if (this.t >= RUNOUT) this.go('board')
      return slice
    }
    if (this.stage === 'podium') {
      this.t += dt
      if (this.t >= PODIUM_HOLD) this.go('results')
    }
    return 0
  }
  // The player continues: run-out to board, board to podium (or results without one), podium
  // to results.
  next() {
    if (this.stage === 'runout') this.go('board')
    else if (this.stage === 'board') this.go(this.podium ? 'podium' : 'results')
    else if (this.stage === 'podium') this.go('results')
  }
  skip() {
    this.go('results')
  }
  go(stage) {
    this.stage = stage
    this.t = 0
  }
}
