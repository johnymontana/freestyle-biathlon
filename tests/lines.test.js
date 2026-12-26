import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import {
  PAR_RULES,
  SEEDS,
  APPROACH_QUANTILES,
  bakeFits,
  bakeLines,
  jumpSpeeds,
  simulate,
  zones,
} from '../scripts/relate/bake.mjs'
import { buildCourseGraph } from '../scripts/relate/course-graph.mjs'
import { loadEngine, rows } from '../scripts/relate/engine.mjs'
import { moves, rampRise } from '../src/freestyle.js'
import { lines, makeCourse } from '../src/geo.js'
import { LANES, cellId, courseLattice, laneSpread, latticeHash } from '../src/relate/lattice.js'
import { branchOf } from '../src/speed.js'
import { LINES_FORMAT, loadLines, parFor } from '../src/relate/lines.js'
import { plan, prepare } from '../src/relate/planner.js'
import { Race } from '../src/race.js'
import * as statements from '../src/relate/statements/course.js'
import { grid } from './grid.js'

const read = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
const courses = lines.map(({ id }) => ({ baked: read(id), lattice: courseLattice(makeCourse(grid, id)) }))
const profiles = ['fast', 'safe', 'show']

test('a lines file exists for each of the 14 course ids, with the right run', () => {
  assert.equal(courses.length, 14)
  for (const { baked, lattice } of courses) {
    assert.equal(baked.id, lattice.meta.id)
    assert.equal(baked.run, lattice.meta.run, baked.id)
    assert.equal(baked.format, LINES_FORMAT)
    assert.equal(baked.seeds, SEEDS, baked.id)
  }
})

test('each latticeHash matches the lattice built from current code', async () => {
  for (const { baked, lattice } of courses)
    assert.equal(
      baked.latticeHash,
      await latticeHash(lattice),
      `${baked.id}: the lattice changed since the lines were baked; run pnpm relate:bake`,
    )
})

test('every line costs what plan() finds to three decimals', () => {
  for (const { baked, lattice } of courses) {
    const g = prepare(lattice)
    const to = (lattice.meta.stations - 1) * 9 + 4
    for (const p of profiles) {
      const { cost } = plan(g, 4, to, { fast: 0, safe: 0, show: 0, [p]: 1 })
      assert.equal(baked.lines[p].cost.toFixed(3), cost.toFixed(3), `${baked.id} ${p}`)
    }
  }
})

test('lines have one entry per station, change one lane at a time and enter forks from their side', () => {
  for (const { baked, lattice } of courses) {
    const { stations } = lattice.meta
    for (const p of profiles) {
      const { lane, x, glade } = baked.lines[p]
      const where = `${baked.id} ${p}`
      assert.equal(lane.length, stations, where)
      assert.equal(x.length, stations, where)
      assert.equal(glade.length, stations, where)
      for (let s = 1; s < stations; s++) {
        const [from, to] = [glade[s - 1], glade[s]]
        if (from === to) assert.ok(Math.abs(lane[s] - lane[s - 1]) <= 1, `${where} station ${s}`)
        else if (to >= 0) {
          const side = lattice.glades[to].side === 1 ? [6, 7, 8] : [0, 1, 2]
          assert.equal(from, -1, `${where} station ${s}`)
          assert.ok(side.includes(lane[s - 1]), `${where} enters fork ${to} from lane ${lane[s - 1]}`)
        }
      }
    }
  }
})

test('in a shortcut every line leaves room for a rider in any lane beside it', () => {
  let shortcuts = 0
  for (const { baked } of courses) {
    const { glades } = makeCourse(grid, baked.id)
    for (const p of profiles)
      baked.lines[p].glade.forEach((i, s) => {
        const { type, name, offset } = i < 0 ? {} : glades[i]
        const { narrow } = branchOf(type)
        if (i < 0 || narrow === Infinity) return
        shortcuts++
        const off = Math.abs(baked.lines[p].x[s] - offset(s * baked.step))
        assert.ok(
          off + laneSpread <= narrow,
          `${baked.id} ${p}, ${name} station ${s}: ${off.toFixed(1)} m off`,
        )
      })
  }
  assert.ok(shortcuts > 1000)
})

test('the three lines differ on at least 10 of the 14 courses', () => {
  // Lane numbers are unique per cell in a station, forks included.
  const same = ({ fast, safe, show }) =>
    String(fast.lane) === String(safe.lane) && String(fast.lane) === String(show.lane)
  assert.ok(courses.filter(({ baked }) => !same(baked.lines)).length >= 10)
})

test('every shipped lines file has the current format', () => {
  const dir = new URL('../src/assets/lines/', import.meta.url)
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'))
  assert.equal(files.length, lines.length)
  for (const f of files) assert.equal(JSON.parse(readFileSync(new URL(f, dir))).format, LINES_FORMAT, f)
})

test('loadLines warns and returns null for a format it no longer reads', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const files = { '../assets/lines/rising-wolf.json': async () => ({ format: 2, run: 13 }) }
  assert.equal(await loadLines({ id: 'rising-wolf' }, files), null)
  assert.equal(warn.mock.callCount(), 1)
  assert.match(warn.mock.calls[0].arguments[0], /rising-wolf.*format 2/)
})

test('loadLines still reads a format 4 file, with no rules 2 par, and parFor falls back', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const par = { expert: [0, 9], field: [0, 10] }
  const files = {
    '../assets/lines/rising-wolf.json': async () => ({ format: 4, run: 13, par, towZones: [] }),
  }
  const old = await loadLines({ id: 'rising-wolf' }, files)
  assert.deepEqual(old, { format: 4, run: 13, par, towZones: [], rulesPar: {} })
  assert.equal(parFor(old, '2'), par)
  assert.equal(parFor(null, '2'), null)
  assert.equal(warn.mock.callCount(), 0)
})

test('every course carries a par for rules 2, 3 and 1b with marks that never decrease, and parFor picks it', () => {
  for (const { baked } of courses) {
    assert.deepEqual(Object.keys(baked.rulesPar), PAR_RULES, baked.id)
    for (const rules of PAR_RULES) {
      const par = baked.rulesPar[rules]
      for (const marks of [par.expert, par.field]) {
        assert.equal(marks.length, baked.par.expert.length, baked.id)
        assert.equal(marks[0], 0, baked.id)
        for (let i = 1; i < marks.length; i++) assert.ok(marks[i] >= marks[i - 1], `${baked.id} mark ${i}`)
      }
      assert.ok(par.expert.at(-1) <= par.field.at(-1), `${baked.id} rules ${rules}`)
      assert.equal(parFor(baked, rules), par)
    }
    assert.equal(parFor(baked, '1'), baked.par)
    assert.equal(parFor(baked), baked.par)
    // The graded range's clean stage is seconds longer than the old range's, on the mat and between
    // shots (#328): its par is later at the finish, and level with the old one before the first range.
    for (const [graded, old] of [
      ['3', baked.rulesPar['2']],
      ['1b', baked.par],
    ]) {
      const par = baked.rulesPar[graded]
      for (const level of ['expert', 'field'])
        assert.ok(par[level].at(-1) - old[level].at(-1) > 8, `${baked.id} ${graded} ${level}`)
      assert.deepEqual(par.field.slice(0, 3), old.field.slice(0, 3), baked.id)
    }
    // A file baked before they had one falls back to the old range's.
    const before = { ...baked, rulesPar: { 2: baked.rulesPar['2'] } }
    assert.equal(parFor(before, '3'), baked.rulesPar['2'])
    assert.equal(parFor(before, '1b'), baked.par)
  }
})

test('loadLines still reads a format 3 file, with no tow zones', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const files = {
    '../assets/lines/rising-wolf.json': async () => ({ format: 3, run: 13, passZones: [[1, 4]] }),
  }
  assert.deepEqual(await loadLines({ id: 'rising-wolf' }, files), {
    format: 3,
    run: 13,
    passZones: [[1, 4]],
    towZones: [],
    rulesPar: {},
  })
  assert.equal(warn.mock.callCount(), 0)
})

test('loadLines returns null for an unknown course id or format', async (t) => {
  t.mock.method(console, 'warn', () => {})
  const files = Object.fromEntries(
    courses.map(({ baked }) => ['../assets/lines/' + baked.id + '.json', async () => baked]),
  )
  assert.equal(await loadLines({ id: 'no-such-run' }, files), null)
  assert.equal(await loadLines({ id: 'rising-wolf' }), null) // Node has no import.meta.glob
  assert.equal((await loadLines({ id: 'rising-wolf' }, files)).run, 13)
  const future = { '../assets/lines/rising-wolf.json': async () => ({ format: LINES_FORMAT + 1 }) }
  assert.equal(await loadLines({ id: 'rising-wolf' }, future), null)
})

test('par.expert has one entry per 50 m mark and never decreases', () => {
  for (const { baked, lattice } of courses) {
    const { expert, field } = baked.par
    assert.equal(expert.length, Math.floor(lattice.meta.length / 50) + 1, baked.id)
    assert.equal(field.length, expert.length, baked.id)
    assert.equal(expert[0], 0, baked.id)
    for (let i = 1; i < expert.length; i++) assert.ok(expert[i] >= expert[i - 1], `${baked.id} mark ${i}`)
  }
})

test('par.expert is at or below par.field at the last mark', () => {
  for (const { baked } of courses) assert.ok(baked.par.expert.at(-1) <= baked.par.field.at(-1), baked.id)
})

test('par times are rounded to 0.01 s and hot keeps at most the ten worst cells', () => {
  const hundredths = (t) => Math.abs(t * 100 - Math.round(t * 100)) < 1e-6
  for (const { baked } of courses) {
    assert.ok([...baked.par.expert, ...baked.par.field].every(hundredths), baked.id)
    assert.ok(baked.hot.length <= 10, baked.id)
    for (let i = 1; i < baked.hot.length; i++) assert.ok(baked.hot[i].crashes <= baked.hot[i - 1].crashes)
  }
})

test('pass zones and pinch points do not overlap and lie inside the course', () => {
  for (const { baked, lattice } of courses) {
    const seen = new Set()
    for (const [from, to] of [...baked.passZones, ...baked.pinches]) {
      assert.ok(from >= 0 && from <= to && to < lattice.meta.stations, `${baked.id} [${from}, ${to}]`)
      for (let s = from; s <= to; s++) {
        assert.ok(!seen.has(s), `${baked.id} station ${s} is in two zones`)
        seen.add(s)
      }
    }
  }
})

test('a hand-made lattice with one narrow corridor yields one pinch point there', () => {
  // Ten stations of nine piste lanes. Any edge to or from a lane other than 4 at
  // stations 4 to 6 costs 10, so only lane 4 is cheap there.
  const stations = 10
  const cells = []
  for (let station = 0; station < stations; station++)
    LANES.forEach((x, lane) => cells.push({ id: cellId(station, lane), station, lane, x, line: -1 }))
  const narrow = (c) => c.lane !== 4 && c.station >= 4 && c.station <= 6
  const edges = []
  for (const a of cells)
    for (const b of cells)
      if (b.station === a.station + 1 && Math.abs(b.lane - a.lane) <= 1) {
        const fast = narrow(a) || narrow(b) ? 10 : 1
        edges.push({ from: a.id, to: b.id, fast, safe: fast, show: fast, risk: 0 })
      }
  const found = zones({ meta: { stations }, cells, edges })
  assert.deepEqual(found.pinches, [[4, 6]])
  assert.deepEqual(found.cells.pinch, [cellId(4, 4), cellId(5, 4), cellId(6, 4)])
  assert.deepEqual(found.passZones, [[0, 3]])
  // Riders line up in the corridor, from the station whose straight edges lead into it.
  assert.deepEqual(found.towZones, [[3, 6]])
})

test('a corridor one lane wide for five stations is a tow zone; open piste is not', () => {
  // Twelve stations of nine piste lanes. Any edge to or from a lane other than 4 at stations 2 to
  // 5 costs 10, so riders line up in lane 4 there; everywhere else every lane is as fast.
  const stations = 12
  const cells = []
  for (let station = 0; station < stations; station++)
    LANES.forEach((x, lane) => cells.push({ id: cellId(station, lane), station, lane, x, line: -1 }))
  const narrow = (c) => c.lane !== 4 && c.station >= 2 && c.station <= 5
  const edges = []
  for (const a of cells)
    for (const b of cells)
      if (b.station === a.station + 1 && Math.abs(b.lane - a.lane) <= 1) {
        const fast = narrow(a) || narrow(b) ? 10 : 1
        edges.push({ from: a.id, to: b.id, fast, safe: fast, show: fast, risk: 0 })
      }
  const found = zones({ meta: { stations }, cells, edges })
  // The straight edges into station 2 already favour lane 4, so the stretch starts at station 1.
  assert.deepEqual(found.towZones, [[1, 5]])
})

test('jumpSpeeds samples a take-off speed per rider at each jump of a heat', () => {
  const course = makeCourse(grid, 'logan-pass')
  const lattice = courseLattice(course)
  const speeds = jumpSpeeds(lattice, simulate(course, 1))
  const jumps = lattice.features.filter((f) => f.kind === 'jump')
  assert.equal(speeds.size, jumps.length)
  for (const s of speeds.values()) {
    assert.ok(s.length > 0 && s.length <= 8)
    assert.ok(s.every((v, i) => v > 0 && (i === 0 || v >= s[i - 1])))
  }
})

const byId = (id) => courses.find(({ baked }) => baked.id === id)
const exported = (baked) =>
  baked.jumps.flatMap((j) =>
    Object.keys(APPROACH_QUANTILES).flatMap((speed) => j.fits[speed].map((f) => ({ j, speed, ...f }))),
  )

test('every jump reached in the heats has up to three fits per speed, of one to three known moves', () => {
  for (const { baked, lattice } of courses) {
    assert.ok(baked.jumps.length > 0, baked.id)
    for (const j of baked.jumps) {
      assert.equal(lattice.features[j.id].kind, 'jump', `${baked.id} ${j.id}`)
      assert.ok(j.speeds.slow <= j.speeds.typical && j.speeds.typical <= j.speeds.fast, `${baked.id} ${j.id}`)
      for (const speed of Object.keys(APPROACH_QUANTILES))
        assert.ok(j.fits[speed].length > 0 && j.fits[speed].length <= 3)
    }
    for (const f of exported(baked)) {
      assert.ok(f.moves.length >= 1 && f.moves.length <= 3, `${baked.id} ${f.j.id} ${f.moves}`)
      assert.ok(
        f.moves.every((m) => Object.hasOwn(moves, m)),
        `${baked.id} ${f.moves}`,
      )
      assert.ok(f.margin >= 0, `${baked.id} ${f.j.id} ${f.moves}`)
    }
  }
})

test('a Race launched from a jump at its baked speed lands every exported sequence', () => {
  for (const id of ['logan-pass', 'rising-wolf']) {
    const { baked, lattice } = byId(id)
    const course = makeCourse(grid, id)
    // A small and a large jump on the piste and one on a forest fork.
    const picks = [
      (j) => j.line === -1 && !lattice.features[j.id].large,
      (j) => j.line === -1 && lattice.features[j.id].large,
      (j) => j.line >= 0,
    ].map((pick) => baked.jumps.find(pick))
    for (const j of picks)
      for (const speed of Object.keys(APPROACH_QUANTILES))
        for (const { moves: seq } of j.fits[speed]) {
          const r = new Race(course)
          const item = r.items.filter((it) => it.kind !== 'animal')[j.id]
          assert.equal(item.kind, 'jump')
          Object.assign(r, {
            phase: 'ski',
            d: item.d,
            line: item.line,
            next: course.ranges.filter((v) => v < item.d).length,
            grade: course.at(item.d).grade,
            speed: j.speeds[speed],
            launchReady: true,
            lift: rampRise(item, item.d),
          })
          r.jump(item)
          assert.ok(r.air, `${id} jump ${j.id} launches`)
          for (const type of seq) r.trick(type)
          for (let i = 0; i < 600 && r.air; i++) r.updateAir(1 / 60, new Set())
          assert.equal(r.air, null, `${id} jump ${j.id} lands`)
          assert.equal(r.impact.tricks, seq.length, `${id} jump ${j.id} ${speed} ${seq}`)
        }
  }
})

test('a large jump offers at least the best score of a small one on the same course, with more margin', () => {
  // Three moves already reach the top combination score on a small kicker, so a large one
  // matches its best score and leaves more air after the same sequence.
  for (const { baked, lattice } of courses) {
    const best = (large) =>
      baked.jumps
        .filter((j) => lattice.features[j.id].large === large)
        .map((j) => j.fits.typical[0])
        .reduce((a, b) => (b.score > a.score || (b.score === a.score && b.margin < a.margin) ? b : a))
    const [small, large] = [best(false), best(true)]
    assert.ok(large.score >= small.score, baked.id)
    if (large.score === small.score) assert.ok(large.margin > small.margin, baked.id)
  }
})

test('threeMoveJumps returns the jumps a JavaScript filter of the lines file finds', async () => {
  const engine = await loadEngine()
  for (const id of ['logan-pass', 'rising-wolf']) {
    const { baked, lattice } = byId(id)
    const db = await buildCourseGraph(engine, lattice)
    bakeLines(db, lattice)
    const fits = exported(baked).map(({ j, speed, moves, score, margin }) => ({
      id: j.id,
      speed,
      i: j.fits[speed].findIndex((f) => f.moves.join() === moves.join()),
      moves,
      score,
      margin,
    }))
    assert.deepEqual(bakeFits(db, { jumps: baked.jumps.map(({ fits, ...j }) => j), fits }), baked.jumps, id)
    for (const profile of profiles) {
      const three = (j) =>
        Object.values(j.fits).some((fs) => fs.some((f) => f.moves.length === 3 && f.margin >= 0.2))
      const expected = baked.lines[profile].jumps
        .filter((n) => baked.jumps.some((j) => j.id === n && three(j)))
        .toSorted((a, b) => a - b)
      const found = rows(db, statements.threeMoveJumps, { profile }).map((r) => r.id)
      assert.deepEqual(found, [...new Set(expected)], `${id} ${profile}`)
    }
  }
})
