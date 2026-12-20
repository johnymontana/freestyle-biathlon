import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { SUBSTEP } from '../src/race.js'
import { finisher, rivals, startHeat } from '../src/rivals/field.js'
import { rival } from '../src/rivals/policy.js'
import { heatRun } from '../src/rivals/run.js'
import { awards, boardRows, lineGap, PlaceTrace, CLOSE_FINISH } from '../src/finish/awards.js'
import { FinishFlow, PODIUM_HOLD, RUNOUT, SLOW, SLOW_FOR } from '../src/finish/flow.js'
import { STEPS, podiumSpot, podiumStage, stepAt } from '../src/finish/stage.js'
import { awardsHtml, boardTable } from '../src/finish/board.js'
import { grid } from './grid.js'
import { shootNextTarget } from './race-input.js'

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
