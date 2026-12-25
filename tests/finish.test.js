import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { register } from 'node:module'
import test from 'node:test'
import { Circuit } from '../src/circuit.js'
import { makeCourse } from '../src/geo.js'
import { SUBSTEP } from '../src/race.js'
import { finisher, FINISH_LIMIT, rivals, startHeat } from '../src/rivals/field.js'
import { rival } from '../src/rivals/policy.js'
import { heatRun } from '../src/rivals/run.js'
import { awards, boardRows, lineGap, PlaceTrace, CLOSE_FINISH } from '../src/finish/awards.js'
import { FinishFlow, PODIUM_HOLD, RUNOUT, SLOW, SLOW_FOR } from '../src/finish/flow.js'
import { STEPS, podiumSpot, podiumStage, stepAt } from '../src/finish/stage.js'
import { awardsHtml, boardTable } from '../src/finish/board.js'
import { grid } from './grid.js'
import { shootNextTarget } from './race-input.js'

// finale.js imports its stylesheet, which Vite bundles and Node cannot load.
register(
  'data:text/javascript,' +
    encodeURIComponent(
      `export const load = (url, context, next) =>
        url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context)`,
    ),
)
const { finale } = await import('../src/finish/finale.js')

const logan = makeCourse(grid, 'logan-pass')
const baked = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))

// One armed heat of seven rivals run to the player's finish, with places traced as main.js does.
function raced() {
  const heat = startHeat(logan, 7, { seed: 11, rules: '2', policy: rival, lines: baked('logan-pass') })
  const trace = new PlaceTrace()
  for (let k = 0; k < 300 / SUBSTEP && heat.player.race.phase !== 'done'; k++) {
    shootNextTarget(heat.player.race)
    heat.update(SUBSTEP, new Set(['ArrowUp']), 0)
    if (k % 45 === 0) trace.sample(heat)
  }
  return { heat, trace }
}
const { heat, trace } = raced()
const gapAtLine = lineGap(heat)
assert.ok(finisher(heat).finish())

test('the board lists every rider in Heat.standings() order with misses and best trick', () => {
  const rows = boardRows(heat)
  assert.deepEqual(
    rows.map((r) => r.id),
    heat.standings().map((r) => r.id),
  )
  assert.deepEqual(
    rows.map((r) => r.place),
    rows.map((_, i) => i + 1),
  )
  for (const row of rows) {
    const rider = heat.riders.find((r) => r.id === row.id)
    assert.equal(row.bestTrick, rider.race.bestCombo)
    const shots = heat.events.filter((e) => e.rider === row.id && (e.kind === 'hit' || e.kind === 'miss'))
    assert.equal(row.misses, shots.filter((e) => e.kind === 'miss').length)
  }
  const html = boardTable(rows, true, (t) => t.toFixed(1))
  assert.equal(html.match(/<tr/g).length, rows.length + 1)
  assert.match(html, /class="you"/)
  assert.match(html, /Best trick/)
})

test('awards come from the heat: biggest air, cleanest range, most passes and best comeback', () => {
  const list = awards(heat, trace.worst)
  const by = new Map(list.map((a) => [a.id, a]))
  const rider = (id) => heat.riders.find((r) => r.id === id)
  const air = by.get('air')
  assert.ok(air, 'someone lands a jump')
  assert.equal(rider(air.rider).race.bestAir, Math.max(...heat.riders.map((r) => r.race.bestAir)))
  const range = by.get('range')
  assert.ok(range)
  assert.equal(rider(range.rider).race.hits, Math.max(...heat.riders.map((r) => r.race.hits)))
  const passes = by.get('passes')
  if (passes) {
    const n = (id) => heat.events.filter((e) => e.kind === 'overtake' && e.rider === id).length
    assert.equal(n(passes.rider), Math.max(...heat.riders.map((r) => n(r.id))))
  }
  const back = by.get('comeback')
  if (back) {
    const final = heat.standings().findIndex((r) => r.id === back.rider) + 1
    assert.ok(trace.worst.get(back.rider) - final >= 2)
  }
  assert.ok(list.every((a) => typeof a.name === 'string' && a.text))
  assert.equal(list.filter((a) => a.player).length, list.filter((a) => a.rider === heat.player.id).length)
  assert.match(awardsHtml(list), /Biggest air/)
  assert.equal(awardsHtml([]), '')
  // Without a trace there is no comeback award; a heat with no events has no passes award.
  assert.ok(!awards(heat).some((a) => a.id === 'comeback'))
})

test('the line gap times the nearest rival to the line, and an interval start has none', () => {
  assert.ok(gapAtLine === null || gapAtLine >= 0)
  const player = { finishedAt: 100, race: {} }
  const course = { length: 1000 }
  const fake = (others, type = 'mass') => ({
    player,
    start: { type },
    riders: [player, ...others],
  })
  const near = { finishedAt: 99.8, race: { course } }
  const coming = { finishedAt: null, race: { course, d: 995, speed: 20 } }
  assert.ok(Math.abs(lineGap(fake([near])) - 0.2) < 1e-9)
  assert.equal(lineGap(fake([coming])), 0.25)
  assert.ok(lineGap(fake([coming])) < CLOSE_FINISH)
  assert.equal(lineGap(fake([near], 'interval')), null)
  assert.equal(lineGap(fake([])), null)
})

test('the flow runs out, waits on the board, holds the podium, and one input skips it all', () => {
  const close = new FinishFlow({ close: true })
  assert.equal(close.update(0.5), 0.5 * SLOW, 'slow motion at a close finish')
  close.update(SLOW_FOR)
  assert.equal(close.update(0.1), 0.1, 'then real time')
  const flow = new FinishFlow()
  assert.equal(flow.rate, 1)
  flow.update(RUNOUT)
  assert.equal(flow.stage, 'board')
  flow.update(100)
  assert.equal(flow.stage, 'board', 'the board waits for the player')
  flow.next()
  assert.equal(flow.stage, 'podium')
  assert.equal(flow.update(PODIUM_HOLD), 0)
  assert.ok(flow.done)
  const noPodium = new FinishFlow({ podium: false })
  noPodium.next()
  noPodium.next()
  assert.ok(noPodium.done, 'without a podium the board leads to the results')
  for (const stage of ['runout', 'board', 'podium']) {
    const f = new FinishFlow()
    f.go(stage)
    f.skip()
    assert.ok(f.done, 'one input skips from ' + stage)
  }
})

test('the run-out and fast-forward give the same results however the field is stepped', () => {
  const again = raced().heat
  const run = heatRun(again)
  // Slow motion: many small slices of whole steps, as the finale feeds them.
  let owed = 0
  for (let i = 0; i < 200; i++) {
    owed += (1 / 60) * SLOW
    const steps = Math.floor(owed / SUBSTEP)
    if (!steps) continue
    owed -= steps * SUBSTEP
    run.finish((steps - 0.5) * SUBSTEP)
  }
  run.finish()
  assert.deepEqual(
    again.standings().map((r) => [r.id, r.finishedAt]),
    heat.standings().map((r) => [r.id, r.finishedAt]),
  )
})

test('the top three stand on the podium steps and the rest are off stage', () => {
  const spot = podiumSpot(logan)
  assert.ok(spot.d > logan.length)
  const top = heat.standings()
  const stage = podiumStage(heat, top, logan)
  assert.equal(stage.rivals.length, rivals(heat).length)
  const all = [stage.player, ...stage.rivals]
  const on = all.filter((s) => s.podium)
  assert.equal(on.length, 3)
  top.slice(0, 3).forEach((r, place) => {
    const s = r === heat.player ? stage.player : stage.rivals[rivals(heat).indexOf(r)]
    const at = stepAt(spot, place)
    assert.equal(s.d, at.d)
    assert.equal(s.x, at.x)
    assert.equal(s.lift + s.stand, STEPS[place].height)
    assert.equal(s.phase, 'done')
    assert.equal(s.mood, 1)
    // The stage leaves the race itself alone.
    assert.notEqual(r.race.d, s.d)
  })
  assert.equal(stage.player.course, logan)
})

test('a player off the podium is hidden beside it, so the scene centres there', () => {
  const spot = podiumSpot(logan)
  const top = [...rivals(heat), heat.player]
  const stage = podiumStage(heat, top, logan)
  assert.equal(stage.player.hidden, true)
  assert.equal(stage.player.podium, undefined)
  assert.equal(stage.player.d, spot.d)
  assert.equal(stage.rivals.filter((s) => s.podium).length, 3)
  // Rivals off the podium stay far up the course, where nothing draws them.
  assert.ok(stage.rivals.filter((s) => !s.podium).every((s) => s.d === 0))
})

// The finale on a stub page, as main.js runs it: a frame is 1/60 s, a panel's buttons are pressed
// by name, and every call out is counted. `log` keeps their order.
function staged(t, { heat, trace } = raced(), { onSettled = () => {} } = {}) {
  // A node keeps its children and one node per selector, so a test can press the bar and see it go.
  const node = () => {
    const found = new Map()
    const self = {
      hidden: false,
      parent: null,
      children: [],
      append(child) {
        child.parent = self
        self.children.push(child)
      },
      remove() {
        if (self.parent) self.parent.children = self.parent.children.filter((c) => c !== self)
        self.parent = null
      },
      querySelector(selector) {
        if (!found.has(selector)) found.set(selector, node())
        return found.get(selector)
      },
    }
    return self
  }
  const page = node()
  const board = {}
  globalThis.document = {
    createElement: node,
    getElementById: (id) => (id === 'board' && buttons ? board : null),
  }
  t.after(() => delete globalThis.document)
  let buttons = null
  const log = []
  const run = heatRun(heat)
  const world = {}
  const flow = finale({
    run,
    world,
    hud: { parentElement: page },
    panel: (kicker, title, html, actions) => (buttons = new Map(actions)),
    hidePanel: () => (buttons = null),
    time: String,
    trace,
    onSettled() {
      log.push('settled')
      onSettled(run)
    },
    onResults: () => log.push('results'),
  })
  return {
    flow,
    run,
    heat,
    trace,
    world,
    log,
    press: (name) => buttons.get(name)(),
    // The bar's own Skip button; the click reaches the bar too unless the button stops it.
    pressBar() {
      const [bar] = page.children
      let stopped = false
      bar.querySelector('button').onclick({ stopPropagation: () => (stopped = true) })
      if (!stopped) bar.onclick()
    },
    // The bars on the page: one while the flow runs, none after it.
    bars: () => page.children.length,
    frames(n) {
      for (let i = 0; i < n; i++) flow.frame(1 / 60)
    },
    // Frames until the results show, or a second more than the longest fast-forward and the podium.
    finish() {
      let n = 0
      while (!log.includes('results') && n < FINISH_LIMIT / 2 + PODIUM_HOLD * 60 + 60) {
        flow.frame(1 / 60)
        n++
      }
      return n
    },
  }
}
// Everything the results, the career and the heat log read from a finished heat.
const outcome = ({ heat, run, trace }) =>
  structuredClone({
    results: run.results(),
    board: boardRows(heat),
    awards: awards(heat, trace.worst),
    riders: heat.riders.map((r) => [r.id, r.finishedAt, r.race.score, r.race.hits, r.splits]),
    events: heat.events,
  })

// Each way off the finish screens before the field is home.
const early = {
  'Escape on the run-out': (s) => assert.ok(s.flow.key('Escape')),
  'the Skip button on the run-out': (s) => s.pressBar(),
  'B on a controller': (s) => assert.ok(s.flow.pad((code) => code === 'ShiftLeft')),
  'Skip to results on the board': (s) => {
    s.flow.key('Enter')
    s.frames(1)
    s.press('Skip to results')
  },
  'continuing twice': (s) => {
    s.flow.key('Enter')
    s.press('Continue')
  },
  'continuing three times': (s) => {
    s.flow.key('Enter')
    s.press('Continue')
    s.press('Continue')
  },
}
// The same heat with nobody skipping: the run-out plays, and the player continues once all are home.
let watched = null
function unskipped(t) {
  if (watched) return watched
  const s = staged(t)
  while (!s.run.settled || s.flow.stage === 'runout') s.frames(1)
  s.press('Continue')
  assert.equal(s.flow.stage, 'podium')
  s.finish()
  assert.deepEqual(s.log, ['settled', 'results'])
  return (watched = outcome(s))
}

for (const [name, leave] of Object.entries(early))
  test(`${name} before the field is home runs it on to the same results`, (t) => {
    const s = staged(t)
    assert.equal(s.run.settled, false, 'rivals are still on the course')
    s.frames(3)
    leave(s)
    assert.equal(s.run.settled, false, 'the input does not run the field in one go')
    assert.deepEqual(s.log, [])
    const active = s.flow.active
    assert.equal(s.bars(), 1)
    s.finish()
    assert.deepEqual(s.log, ['settled', 'results'], 'the field is settled once, then the results show')
    assert.ok(active, 'the flow keeps the keys until the results show')
    assert.equal(s.flow.active, false)
    assert.equal(s.bars(), 0, 'the bar goes when the results show')
    s.frames(120)
    s.flow.key('Escape')
    assert.deepEqual(s.log, ['settled', 'results'], 'nothing fires again')
    assert.deepEqual(outcome(s), unskipped(t))
  })

test('a field that gets home during the run-out is settled once', (t) => {
  const late = raced()
  // All but the last second of the field's run, before the player's finish flow starts.
  const last = Math.max(...heat.riders.map((r) => r.finishedAt))
  finisher(late.heat).finish(last - late.heat.player.finishedAt - 1)
  const s = staged(t, late)
  assert.equal(s.run.settled, false, 'the last rival is still on the course')
  while (!s.run.settled && s.flow.stage === 'runout') s.frames(1)
  assert.equal(s.flow.stage, 'runout', 'the field is home before the run-out ends')
  assert.deepEqual(s.log, ['settled'])
  while (s.flow.stage === 'runout') s.frames(1)
  s.press('Continue')
  s.finish()
  assert.deepEqual(s.log, ['settled', 'results'])
  assert.deepEqual(outcome(s), unskipped(t))
})

test('more input while a skip waits for the field changes nothing', (t) => {
  const s = staged(t)
  s.flow.key('Enter')
  s.press('Skip to results')
  s.press('Continue')
  s.press('Skip to results')
  s.flow.key('Escape')
  s.flow.pad(() => true)
  s.finish()
  assert.deepEqual(s.log, ['settled', 'results'])
  assert.deepEqual(outcome(s), unskipped(t))
})

test('a skipped circuit heat is recorded once and leads to the same next round', (t) => {
  const played = Object.values(early).map((leave) => {
    const circuit = new Circuit({ data: { circuit: null, medals: {} }, save() {} }, { newSeed: () => 5 })
    circuit.begin('logan-pass')
    const records = []
    const s = staged(t, raced(), { onSettled: (run) => records.push(circuit.record(run.results())) })
    leave(s)
    s.finish()
    assert.deepEqual(s.log, ['settled', 'results'])
    assert.equal(records.length, 1)
    return { outcome: records[0], next: circuit.lineup() }
  })
  const circuit = new Circuit({ data: { circuit: null, medals: {} }, save() {} }, { newSeed: () => 5 })
  circuit.begin('logan-pass')
  const record = circuit.record(unskipped(t).results)
  for (const p of played) assert.deepEqual(p, { outcome: record, next: circuit.lineup() })
})

test('a skip once everyone is home shows the results at once', (t) => {
  const s = staged(t, { heat, trace })
  assert.deepEqual(s.log, ['settled'], 'a field already home is settled at the start')
  s.flow.key('Escape')
  assert.deepEqual(s.log, ['settled', 'results'])
  assert.equal(s.flow.active, false)
  s.frames(5)
  assert.deepEqual(s.log, ['settled', 'results'])
})

test('a finale closed while a skip waits for the field leaves the next heat clean', (t) => {
  const first = staged(t)
  first.flow.key('Escape')
  first.frames(1)
  assert.equal(first.bars(), 1)
  first.flow.dispose()
  assert.equal(first.bars(), 0, 'closing it takes the bar away')
  const second = staged(t)
  assert.ok(second.flow.active)
  assert.equal(second.flow.stage, 'runout')
  second.flow.key('Escape')
  second.finish()
  assert.deepEqual(second.log, ['settled', 'results'])
  assert.deepEqual(first.log, [], 'the closed one calls nothing')
})
