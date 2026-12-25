import { SUBSTEP } from '../race.js'
import { ordinal } from '../rivals/standings.js'
import { awards, boardRows, lineGap, CLOSE_FINISH } from './awards.js'
import { FinishFlow } from './flow.js'
import { finishCamera, podiumCamera, podiumStage } from './stage.js'
import { awardsHtml, boardTable } from './board.js'
import './finish.css'

// Seconds of race time a frame runs the field on after the run-out, as the results panel did.
const CATCH_UP = 2

// The finish flow (#186) once the player crosses the line in a heat with rivals: the finish
// camera while the field skis in, the results board with awards, the podium, then the results
// panel. Owns its DOM, its cameras and World's podium stage; main.js calls frame() each drawn
// frame and passes keys and pad presses on. Every stage is skipped by one input.

// run: from src/rivals/run.js, with a heat. panel(kicker, title, html, actions): main's panel.
// hidePanel(): closes it. time: formats a race time. trace: a PlaceTrace. onSettled(): the field
// is done, called once, at the start if it is already home. onResults(): the flow is over; show
// the results panel.
export function finale({ run, world, hud, panel, hidePanel, time, trace, onSettled, onResults }) {
  const heat = run.heat
  const course = heat.player.race.course
  const gap = lineGap(heat)
  const flow = new FinishFlow({ close: gap !== null && gap < CLOSE_FINISH, podium: heat.riders.length > 1 })
  let settled = run.settled
  let staged = null
  // Race seconds owed to the field: it runs in whole steps, so slow motion is a slower beat of
  // the same steps the fast-forward takes.
  let owed = 0

  const bar = document.createElement('div')
  bar.className = 'finale'
  bar.innerHTML =
    '<b></b><button type="button" class="secondary">Skip <kbd>Esc</kbd></button>' +
    '<span class="hint">Enter, A or a tap continues</span>'
  hud.parentElement.append(bar)
  const caption = bar.querySelector('b')
  bar.querySelector('button').onclick = (e) => {
    e.stopPropagation()
    skip()
  }
  bar.onclick = () => next()

  world.raceCamera = finishCamera(course)
  caption.textContent = flow.close ? 'Photo finish · ' + gap.toFixed(2) + ' s' : 'Finish'
  // A field already home when the player crosses the line is settled once, here.
  if (settled) onSettled()

  function board() {
    // The finish camera stays behind the board.
    bar.hidden = true
    const placed = heat.standings().indexOf(heat.player) + 1
    panel(
      'Results',
      ordinal(placed) + ' of ' + heat.riders.length,
      '<div class="standings board" id="board">' +
        boardTable(boardRows(heat), settled, time) +
        '</div>' +
        awardsHtml(awards(heat, trace.worst)),
      [
        ['Continue', next],
        ['Skip to results', skip],
      ],
    )
  }
  function podium() {
    hidePanel()
    const top = heat.standings()
    world.stage = staged = podiumStage(heat, top, course)
    world.raceCamera = podiumCamera(course)
    bar.hidden = false
    caption.textContent = top
      .slice(0, 3)
      .map((r, i) => ordinal(i + 1) + ' ' + r.name)
      .join(' · ')
  }
  function end() {
    bar.remove()
    // The podium stays behind the results panel, under its camera; anything that restarts
    // clears both.
    if (!staged) {
      world.raceCamera = null
      hidePanel()
    }
    onResults()
  }
  let shown = flow.stage
  function enter() {
    if (flow.stage === shown) return
    // The podium and the results need the whole field home. Until then frame() runs it on a few
    // seconds a frame, as the results panel did, so a skip never blocks a frame.
    if (!settled && (flow.stage === 'podium' || flow.stage === 'results')) return
    shown = flow.stage
    if (shown === 'board') board()
    else if (shown === 'podium') podium()
    else if (shown === 'results') end()
  }
  function next() {
    if (flow.done) return
    flow.next()
    enter()
  }
  function skip() {
    if (flow.done) return
    flow.skip()
    enter()
  }

  return {
    // Until the results show: a skip reaches the flow's last stage before the field is home.
    get active() {
      return shown !== 'results'
    },
    get stage() {
      return flow.stage
    },
    // Each drawn frame: runs the field on at the flow's rate in the run-out, and fast-forwards
    // it a few seconds of race time a frame after that, as the results panel did.
    // A skip leaves the rest of the field to these frames, so only the shown results stop them.
    frame(dt) {
      if (shown === 'results') return
      const slice = flow.update(dt)
      if (slice > 0 && !settled) {
        owed += slice
        const steps = Math.floor(owed / SUBSTEP)
        if (steps) {
          owed -= steps * SUBSTEP
          // Half a step short of the whole steps, so float error never adds one.
          settled = run.finish((steps - 0.5) * SUBSTEP)
          if (settled) onSettled()
        }
      } else if (flow.stage !== 'runout' && !settled) {
        settled = run.finish(CATCH_UP)
        if (settled) onSettled()
        const el = shown === 'board' && document.getElementById('board')
        if (el) el.innerHTML = boardTable(boardRows(heat), settled, time)
      }
      enter()
    },
    // Keys while the flow runs: Escape skips it all; Enter or Space continues outside the board,
    // where the panel's own buttons take them. Returns true when the key was used.
    key(code) {
      if (flow.done) return false
      if (code === 'Escape') skip()
      else if (flow.stage !== 'board' && (code === 'Enter' || code === 'Space')) next()
      else return false
      return true
    },
    // Pad presses outside the board: A continues, B (boost) skips.
    pad(pressed) {
      if (flow.done || flow.stage === 'board') return false
      if (pressed('Space')) next()
      else if (pressed('ShiftLeft')) skip()
      return true
    },
    dispose() {
      bar.remove()
      if (world.stage === staged) world.stage = null
    },
  }
}
