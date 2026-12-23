// News of struck trees told from rider to rider (#430, work 4): the audience rules, the delay and the
// chain over the stand-in's store, and that a heat under a rule repeats and changes nothing without news.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { comparisonArms } from '../scripts/relate/comparison-plan.mjs'
import { heatSetup } from '../scripts/relate/heat-runner.mjs'
import { mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import {
  AUDIENCES,
  RULES,
  courier,
  feelingsOf,
  newsArms,
  newsSource,
  ruleOf,
} from '../scripts/relate/news.mjs'
import { effectOf } from '../scripts/relate/news-report.mjs'
import { gridHalves } from '../scripts/relate/split-field.mjs'
import { trunkMemory } from '../scripts/relate/stand-in.mjs'
import { makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/relate/lattice.js'
import { LAG } from '../src/relate/minds.js'
import { cast } from '../src/rivals/personas.js'
import { grid } from './grid.js'

const TRUNK = 1000

// Cast riders by number, each { d, line, speed, lane }, with no race of their own. turn(n) is one whole
// turn of rider n: the rows it reads. strike(n) is a strike at the trunk, seen by whoever is in view.
function field(places) {
  const riders = Object.entries(places).map(([n, place], i) => {
    const persona = cast.find((p) => p.id === 'rider-' + n)
    const race = { phase: 'ski', line: null, speed: 20, lateral: 0, ...place }
    return { id: persona.id, name: persona.name, persona, lane: i, finishedAt: null, race }
  })
  const heat = { seed: 5, ticks: 0, clock: 0, events: [], riders }
  const rider = (n) => riders.find((r) => r.id === 'rider-' + n)
  return {
    heat,
    rider,
    strike(n) {
      const { events, ticks } = heat
      events.push({
        seq: events.length,
        kind: 'tree',
        rider: 'rider-' + n,
        d: TRUNK,
        ax: 1,
        line: -1,
        t: ticks,
      })
    },
    source(name, options) {
      const costs = { turns: 0, rows: 0, links: 0, delivered: 0, wasted: 0, chains: {} }
      Object.assign(costs, { most: { rows: 0, links: 0, delivered: 0 }, lateStarts: 0, lateRecords: 0 })
      const rule = { ...ruleOf(name), ...options }
      const memory = trunkMemory(heat, {
        teach: 'strikes',
        news: rule.hops ? courier(heat, rule, costs) : null,
      })
      const since = new Map()
      // write: false reads the rows and leaves the record for the returned write().
      const turn = (n, { write = true } = {}) => {
        const r = rider(n)
        const at = { d: r.race.d, line: r.race.line, next: heat.events.length }
        const witnessed = { from: since.get(n) ?? 0, to: heat.events.length, seen: [], at, riders: [] }
        since.set(n, heat.events.length)
        const rows = memory.rows(r, at, witnessed).length
        const record = () => memory.observe(r, witnessed)
        if (!write) return { rows, write: record }
        record()
        return rows
      }
      const chainOf = (n) => memory.learned().find((l) => l.knower === 'rider-' + n)?.news?.chain
      const told = () => {
        const all = memory.learned().filter((l) => l.mail?.length || l.news)
        return all.map((l) => l.knower.slice(-2)).sort()
      }
      return { memory, costs, turn, chainOf, told }
    },
  }
}

// Friends 02 and 08, crew-mates 02 and 10, foes 07 and 08, 07 and 10, and 05 and 12 who share a crew.
const EIGHT = {
  '02': { d: TRUNK - 1 },
  '05': { d: 940 },
  '06': { d: 850 },
  '07': { d: 790 },
  '08': { d: 500 },
  10: { d: 400 },
  11: { d: 995, line: { i: 0 } },
  12: { d: 1010 },
}

test('each rule tells the riders it names, never one past the trunk, home or itself', () => {
  const audience = (name, over = {}) => {
    const f = field({ ...EIGHT, ...over })
    const s = f.source(name)
    f.strike('02')
    s.turn('02')
    return s.told().join()
  }
  assert.equal(audience('news-all'), '05,06,07,08,10,11')
  assert.equal(audience('news-crew'), '10')
  assert.equal(audience('news-friends'), '08,10')
  assert.equal(audience('news-near80'), '05,11')
  assert.equal(audience('news-near200'), '05,06,11')
  // At 20 m/s eight seconds are 160 m. A rider that stands is reckoned at 8 m/s, so 64 m.
  assert.equal(audience('news-soon'), '05,06,11')
  assert.equal(audience('news-soon', { '05': { d: 930, speed: 0 } }), '06,11')
  assert.equal(audience('news-mixed'), '05,08,10,11')
  assert.equal(audience('news-open'), '05,06,07,08,10,11')
  // Rider 08 lies 10 m behind and resents 07: nothing is told either way.
  const foes = field({ '07': { d: 999 }, '08': { d: 989 }, 11: { d: 989 } })
  for (const [name, told] of [
    ['news-open', '11'],
    ['news-mixed', '11'],
    ['news-near80', '08,11'],
  ]) {
    foes.heat.events.length = 0
    const s = foes.source(name)
    foes.strike('07')
    s.turn('07')
    assert.equal(s.told().join(), told, name)
  }
  // Crew-mates that resent each other are neither crew nor friends to each other.
  const feels = feelingsOf(field({ '05': { d: 0 }, 12: { d: 0 } }).heat)('rider-05', 'rider-12')
  assert.ok(feels.mate && feels.respect >= 0.65)
  for (const rule of ['crew', 'friends', 'open', 'mixed'])
    assert.equal(AUDIENCES[rule](feels, { d: 0 }, { d: 0, speed: 20 }, 50), false, rule)
})

test('with nobody to tell, a rider has the rows it has without news', () => {
  const rows = (name) => {
    const f = field({ '08': { d: 930 }, 11: { d: TRUNK - 1 } })
    const s = f.source(name)
    f.strike('11')
    const read = ['11', '08', '11', '08'].map((n) => s.turn(n))
    return { read, rows: s.memory.learned().map(({ told, ...row }) => row) }
  }
  // Rider 11 still stands a metre short of the trunk. It has no friend here, and news-sight is the store with news left at null.
  assert.deepEqual(rows('news-sight').read, [0, 0, 1, 1])
  assert.deepEqual(rows('news-friends'), rows('news-sight'))
})

test('news is there on the first turn that begins twelve ticks after the teller’s, from places at its start', () => {
  const f = field({ '02': { d: TRUNK - 1 }, '08': { d: 900 }, 10: { d: 1002 }, 11: { d: 950 } })
  const { heat } = f
  const s = f.source('news-all')
  f.strike('02')
  heat.ticks = 100
  const turn = s.turn('02', { write: false })
  // The engine took three ticks, in which one rider went by the trunk and another was put back before it.
  heat.ticks = 103
  f.rider('11').race.d = 1001
  f.rider('10').race.d = 990
  assert.deepEqual(s.told(), [])
  turn.write()
  assert.deepEqual(s.told(), ['08', '11'])
  assert.equal(s.costs.lateRecords, 1)
  for (heat.ticks = 104; heat.ticks < 100 + LAG; heat.ticks++) assert.equal(s.turn('08'), 0)
  assert.equal(s.turn('08'), 1)
  assert.deepEqual(s.chainOf('08'), ['rider-02', 'rider-08'])
  assert.deepEqual([s.costs.turns, s.costs.rows, s.costs.links, s.costs.delivered], [1, 1, 2, 1])
  // Never before the record is written, however short the delay.
  const quick = f.source('news-all-d0')
  heat.ticks = 200
  f.rider('02').race.d = 990
  const slow = quick.turn('02', { write: false })
  heat.ticks = 205
  assert.equal(quick.turn('08'), 0)
  slow.write()
  assert.equal(quick.turn('08'), 1)
})

test('a chain goes one link a hop, on the listener’s own feelings, and never back', () => {
  // 02 and 08 are friends, 08 and 05 crew-mates. 12 is crew to both of those, and 05 resents it.
  const places = { '02': { d: 999 }, '05': { d: 700 }, '08': { d: 500 }, 11: { d: 300 }, 12: { d: 400 } }
  const run = (name) => {
    const f = field(places)
    const s = f.source(name)
    f.strike('02')
    s.turn('02')
    f.heat.ticks = LAG - 1
    s.turn('08')
    assert.deepEqual(s.told(), ['08'])
    f.heat.ticks = LAG
    assert.equal(s.turn('08'), 0) // told, but the trunk is further off than a hold is made for
    const once = s.told()
    f.heat.ticks = 2 * LAG - 1
    s.turn('05')
    assert.equal(s.chainOf('05'), undefined)
    f.heat.ticks = 2 * LAG
    for (const n of ['05', '12', '08', '02']) s.turn(n)
    return { s, once }
  }
  assert.deepEqual(run('news-friends').once, ['08'])
  const { s, once } = run('news-friends-pass')
  assert.deepEqual(once, ['05', '08', '12'])
  assert.deepEqual(s.chainOf('05'), ['rider-02', 'rider-08', 'rider-05'])
  assert.deepEqual(s.chainOf('12'), ['rider-02', 'rider-08', 'rider-12'])
  assert.deepEqual(s.costs.chains, { 1: 1, 2: 2 })
  assert.equal(s.costs.links, 3)
  // With more hops 05 and 12 have nobody left to tell: 08 is in the chain and they resent each other.
  assert.equal(run('news-friends-chain').s.costs.links, 3)
})

test('of two that tell the same tree the first usable counts, then the shorter chain, then the lower id', () => {
  const f = field({ '05': { d: 999 }, '08': { d: 998 }, 11: { d: 600 } })
  const s = f.source('news-all')
  f.strike('08')
  s.turn('08')
  s.turn('05')
  f.heat.ticks = LAG
  s.turn('11')
  assert.deepEqual(s.chainOf('11'), ['rider-05', 'rider-11'])
  assert.deepEqual([s.costs.delivered, s.costs.wasted], [2, 1])
})

test('a rider that sees the strike itself keeps that, has it a turn later and tells of it once', () => {
  const f = field({ '02': { d: 999 }, '08': { d: 930 }, 11: { d: 600 } })
  const s = f.source('news-all')
  f.strike('02')
  s.turn('02')
  assert.equal(s.turn('08'), 0)
  assert.equal(s.turn('08'), 1)
  f.heat.ticks = LAG
  s.turn('08')
  const mine = s.memory.learned().find((l) => l.knower === 'rider-08')
  assert.equal(mine.source, 'saw')
  assert.equal(mine.news, undefined)
  assert.equal(s.costs.wasted, 1)
  // One telling by each of the two, however many turns they have.
  assert.equal(s.costs.turns, 2)
  s.turn('02')
  assert.equal(s.costs.turns, 2)
})

test('the variants tell again, shuffle the names and close the ears of half the field', () => {
  const f = field({ '02': { d: 999 }, 11: { d: 700 } })
  for (const [name, told] of [
    ['news-near80', []],
    ['news-near80-again', ['11']],
  ]) {
    f.heat.events.length = 0
    f.rider('11').race.d = 700
    const s = f.source(name)
    f.strike('02')
    s.turn('02')
    assert.deepEqual(s.told(), [])
    f.rider('11').race.d = 950
    s.turn('02')
    s.turn('02')
    assert.deepEqual(s.told(), told, name)
    assert.equal(s.costs.links, told.length)
  }
  const { heat } = field(EIGHT)
  const ids = heat.riders.map((r) => r.id)
  const pairs = ids.flatMap((a) => ids.filter((b) => b !== a).map((b) => [a, b]))
  const web = (shuffled) => {
    const feels = feelingsOf(heat, shuffled)
    return pairs.map(([a, b]) => JSON.stringify(feels(a, b)))
  }
  assert.deepEqual(web(true), web(true))
  assert.notDeepEqual(web(true), web(false))
  assert.deepEqual(web(true).sort(), web(false).sort())
  const [first, second] = gridHalves(heat.riders)
  for (const [name, hearing] of [
    ['news-all-deaf0', first],
    ['news-all-deaf1', second],
  ]) {
    const g = field({ ...EIGHT, 12: { d: 990 } })
    const s = g.source(name)
    g.strike('02')
    s.turn('02')
    const told = hearing.map((id) => id.slice(-2)).filter((n) => n !== '02')
    assert.deepEqual(s.told(), told.sort(), name)
  }
})

test('arms are named after the rules, and are not for the candidate', () => {
  assert.deepEqual(Object.keys(newsArms(Object.keys(RULES).join() + ',map')), Object.keys(RULES))
  const all = 'news-mixed-pass-shuffled-again-d42-deaf1'
  const { delay, hops, shuffled, again, deaf } = ruleOf(all)
  assert.deepEqual(
    { delay, hops, shuffled, again, deaf },
    { delay: 42, hops: 2, shuffled: true, again: true, deaf: 1 },
  )
  for (const name of [
    'news-',
    'news-other',
    'news-all-pass',
    'news-sight-d42',
    'news-now-again',
    'news-all-shuffled',
  ])
    assert.equal(ruleOf(name), null, name)
  const plan = { learning: 'off', map: 'on', ablate: 'news-all,placebo' }
  const { mind, ...arms } = comparisonArms(plan)
  assert.deepEqual(Object.keys(arms), ['news-all', 'placebo'])
  assert.deepEqual(Object.keys(arms['news-all']), [...Object.keys(mind), 'trunks'])
  assert.throws(() => comparisonArms({ ...plan, ablate: 'news-other' }), /distinct names/)
  assert.throws(() => comparisonArms({ ...plan, candidate: 'on' }), /requires --candidate off/)
})

test('differences are paired by seed, with the rule sets of a seed averaged first', () => {
  const cell = (a, b) =>
    a.map((v, i) => ({ seed: i + 1, 'news-all': { falls: v }, 'news-sight': { falls: b[i] } }))
  const falls = (h) => h.falls
  const one = effectOf([cell([1, 2, 3], [2, 4, 6])], 'news-all', 'news-sight', falls)
  assert.equal(one.mean, -2)
  const both = effectOf(
    [cell([1, 2, 3], [2, 4, 6]), cell([5, 5, 5], [5, 3, 1])],
    'news-all',
    'news-sight',
    falls,
  )
  // Seed by seed the pooled differences are -0.5, 0 and 0.5.
  assert.deepEqual([both.mean, both.seeds], [0, 3])
  assert.ok(Math.abs(both.error - 0.5 / Math.sqrt(3)) < 1e-12)
  assert.ok(both.interval[0] < 0 && both.interval[1] > 0)
})

const worker = await mindEngine({ worker: true })
const outcome = (heat) =>
  JSON.stringify([heat.events, heat.riders.map((r) => [r.id, r.finishedAt, r.race.score])])

async function race(id, seed, name) {
  const course = makeCourse(grid, id)
  const setup = heatSetup(course, { seed, riders: 8, rules: '2', difficulty: 'normal', policy: 'mind' })
  const entries = setup.make()
  const lattice = courseLattice(course)
  let source
  const { heat } = await runMindHeat(course, entries, {
    seed,
    engine: worker,
    lattice,
    lines: setup.lines,
    start: setup.start,
    brains: entries.brains,
    ...setup.options,
    trunks: (h) => (source = newsSource(h, ruleOf(name), entries.brains, lattice.trees)),
    each: (h) => source.each(h),
  })
  return { heat: outcome(heat), news: source.news() }
}

test('a heat under a rule repeats from its seed, and its measures agree with each other', async () => {
  const once = await race('rising-wolf', 1, 'news-mixed-pass-shuffled')
  assert.deepEqual(await race('rising-wolf', 1, 'news-mixed-pass-shuffled'), once)
  const { costs, passages, strikes } = once.news
  assert.ok(strikes && costs.links && passages.length)
  assert.deepEqual([costs.lateStarts, costs.lateRecords], [0, 0])
  const kept = Object.values(costs.chains).reduce((n, k) => n + k, 0)
  assert.equal(kept + costs.wasted, costs.delivered)
  assert.ok(costs.delivered <= costs.links)
  for (const p of passages) {
    assert.ok(!(p.struck && p.round) && (!p.fell || p.struck) && (!p.round || p.told))
    if (p.told) assert.equal(p.chain.at(-1), p.rider)
  }
  const silent = await race('rising-wolf', 1, 'news-sight')
  assert.notEqual(silent.heat, once.heat)
  assert.ok(silent.news.passages.length && silent.news.passages.every((p) => !p.told && !p.round))
  assert.equal(silent.news.costs.links, 0)
})

test('without a strike on the piste every rule races the same heat', async () => {
  const sight = await race('logan-pass', 1, 'news-sight')
  assert.equal(sight.news.strikes, 0)
  for (const name of ['news-now', 'news-mixed-chain'])
    assert.deepEqual(await race('logan-pass', 1, name), sight)
})

test('the report reads saved cells, pools the rulesets and joins cells raced apart', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'news-report-'))
  t.after(() => rmSync(dir, { recursive: true }))
  const none = {
    turns: 0,
    rows: 0,
    links: 0,
    delivered: 0,
    wasted: 0,
    chains: {},
    lateStarts: 0,
    lateRecords: 0,
  }
  const costs = { ...none, most: { rows: 0, links: 0, delivered: 0 } }
  const heat = (falls) => ({
    ...{
      falls,
      treeFalls: falls,
      repeatTreeFalls: 0,
      overtakesPerKm: 40,
      finishTime: 90,
      winnerTime: 85,
      turns: 9,
    },
    news: {
      strikes: 1,
      repeats: [],
      shortcutRepeats: 0,
      passages: [],
      costs,
      fourPasses: 0,
      fourPassesNeutral: 0,
    },
  })
  const cell = (rules, first, arms) => {
    const at = join(dir, `${rules}-${first}-${Object.keys(arms)[0]}`)
    mkdirSync(at)
    const settings = { rules, fps: '30' }
    writeFileSync(join(at, 'report.json'), JSON.stringify({ settings, report: [{ course: 'rising-wolf' }] }))
    const rows = [0, 1].map((i) => ({
      seed: first + i,
      v2: { ...heat(10), news: undefined },
      ...Object.fromEntries(Object.entries(arms).map(([name, falls]) => [name, heat(falls + i)])),
    }))
    writeFileSync(join(at, 'baseline.json'), JSON.stringify({ baseline: [rows] }))
  }
  for (const first of [1, 51]) {
    cell('2', first, { 'news-sight': 8, 'news-all': 5 })
    cell('3', first, { 'news-sight': 8, 'news-all': 7 })
    for (const rules of ['2', '3']) cell(rules, first, { 'news-all-d0': 4 })
  }
  const said = execFileSync(process.execPath, ['scripts/relate/news-report.mjs', dir], { encoding: 'utf8' })
  const pooled = said.slice(said.indexOf('rulesets pooled'), said.indexOf('Against news-sight, rules 2'))
  assert.match(pooled, /\| news-all \| -2\.00 \[-2\.00, -2\.00\]/)
  assert.match(pooled, /news-all-d0 minus news-all \| the variant \| -2\.00/)
  assert.match(said, /rules 2: 4 seeds, rules 3: 4 seeds/)
})
