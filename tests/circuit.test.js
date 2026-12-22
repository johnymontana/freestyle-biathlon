import assert from 'node:assert/strict'
import test from 'node:test'
import { randomFrom } from '../src/botany.js'
import {
  CIRCUIT_VERSION,
  Circuit,
  LADDER,
  TIERS,
  advancing,
  better,
  difficultyOf,
  fieldSize,
  pickField,
  readEvent,
  stageBand,
  tierOpen,
} from '../src/circuit.js'
import { DIFFICULTIES as PACING, difficultyCast } from '../src/rivals/director.js'
import { personalBest } from '../src/course-identity.js'
import { grid } from './grid.js'
import { lines, makeCourse } from '../src/geo.js'
import { startHeat } from '../src/rivals/field.js'
import { PROFILE_KEY, Profile } from '../src/profile.js'
import { cast } from '../src/rivals/personas.js'
import { Tour } from '../src/tour-records.js'
import { store } from './storage.js'

const logan = makeCourse(grid, 'logan-pass')

const seeds = (start = 1) => {
  const random = randomFrom(start)
  return () => Math.floor(random() * 2 ** 32)
}
const open = (storage = store()) => {
  const profile = new Profile({ storage })
  return { storage, profile, circuit: new Circuit(profile, { newSeed: seeds() }) }
}
// A heat's results with the player at `place` and the rivals in line-up order around it.
const rows = (lineup, place) => {
  const ids = lineup.rivals.map((p) => p.id)
  ids.splice(place - 1, 0, 'player')
  return ids.map((id, i) => ({ id, place: i + 1, player: id === 'player' }))
}

test('the four tiers hold every course once, by permanent id, easiest first', () => {
  const all = TIERS.flatMap((t) => t.courses)
  assert.deepEqual(all.toSorted(), lines.map((l) => l.id).toSorted())
  assert.equal(new Set(all).size, all.length)
  assert.deepEqual(
    TIERS.map((t) => t.id),
    ['foothills', 'valleys', 'ridges', 'summits'],
  )
  // The off-piste descents climb in difficulty through the tiers.
  const hardest = (t) => Math.max(...t.courses.map((id) => lines.find((l) => l.id === id).difficulty ?? 0))
  for (let i = 1; i < TIERS.length; i++) assert.ok(hardest(TIERS[i]) >= hardest(TIERS[i - 1]))
})

test('a tier opens with medals in most of the tier below', () => {
  assert.ok(tierOpen(0, {}))
  assert.ok(!tierOpen(1, { 'logan-pass': 'gold' }))
  assert.ok(tierOpen(1, { 'logan-pass': 'bronze', 'hidden-lake': 'silver' }))
  // Medals in a higher tier do not open a lower one's successor.
  assert.ok(!tierOpen(2, { 'logan-pass': 'gold', 'hidden-lake': 'gold', 'bowman-lake': 'gold' }))
  // Valleys has four events, so most of them is three.
  const valleys = { 'two-medicine': 'gold', 'lake-mcdonald': 'bronze' }
  assert.ok(!tierOpen(2, valleys))
  assert.ok(tierOpen(2, { ...valleys, 'iceberg-lake': 'silver' }))
  assert.ok(!tierOpen(3, { 'reynolds-creek': 'gold' }))
  assert.ok(tierOpen(3, { 'reynolds-creek': 'gold', 'numa-woods': 'silver' }))
  assert.ok(!tierOpen(1, { 'logan-pass': 'tin', 'hidden-lake': 'tin' }))
})

test('settings map onto circuit difficulty and field size', () => {
  assert.equal(difficultyOf('relaxed'), 'easy')
  assert.equal(difficultyOf('standard'), 'normal')
  assert.equal(difficultyOf('expert'), 'hard')
  assert.equal(difficultyOf('hard'), 'hard')
  assert.equal(difficultyOf(undefined), 'normal')
  assert.equal(fieldSize('auto', false), 6)
  assert.equal(fieldSize('auto', true), 4)
  assert.equal(fieldSize('2', false), 2)
  assert.equal(advancing(6), 3)
  assert.equal(advancing(5), 3)
  assert.equal(advancing(2), 1)
  assert.equal(better('bronze', 'gold'), 'gold')
  assert.equal(better('gold', 'bronze'), 'gold')
  assert.equal(better(null, 'silver'), 'silver')
  assert.equal(better('silver', null), 'silver')
})

test('field picking is repeatable, keeps the riders through and follows difficulty', () => {
  const a = pickField({ rivals: 5, seed: 7 })
  assert.deepEqual(
    a.map((p) => p.id),
    pickField({ rivals: 5, seed: 7 }).map((p) => p.id),
  )
  assert.equal(new Set(a.map((p) => p.id)).size, 5)
  const kept = pickField({ rivals: 5, seed: 7, stage: 1, keep: ['rider-05', 'rider-06'] })
  assert.deepEqual(
    kept.slice(0, 2).map((p) => p.id),
    ['rider-05', 'rider-06'],
  )
  assert.equal(new Set(kept.map((p) => p.id)).size, 5)
  // A kept rider outside the stage's band is replaced, not raced: rider-01 (0.95) is above the
  // Easy band, which Normal's semi-final races.
  const above = pickField({ rivals: 5, seed: 7, stage: 1, keep: ['rider-01', 'rider-05'] })
  assert.ok(!above.some((p) => p.id === 'rider-01'))
  assert.equal(above.length, 5)
  // More riders than the band holds gives the whole band.
  const { range } = stageBand('normal', 0)
  assert.equal(
    pickField({ rivals: 20, seed: 1 }).length,
    cast.filter((p) => p.skill >= range[0] && p.skill <= range[1]).length,
  )
  const mean = (difficulty) => {
    let sum = 0
    for (let seed = 1; seed <= 300; seed++)
      sum += pickField({ rivals: 5, seed, difficulty }).reduce((s, p) => s + p.skill, 0) / 5
    return sum / 300
  }
  const [easy, normal, hard] = ['easy', 'normal', 'hard'].map(mean)
  // Easy and Normal race the same #153 band until Normal's final (LADDER), so Easy only matches it.
  assert.ok(easy <= normal && normal < hard, `${easy} <= ${normal} < ${hard}`)
})

test('the crew spread caps riders from one crew while others are left', () => {
  const crews = cast.map((p, i) => ({ ...p, crew: ['ice', 'pine', 'lake', 'peak'][i % 4] }))
  for (let seed = 1; seed <= 50; seed++) {
    const field = pickField({ pool: crews, rivals: 5, seed, spread: 2 })
    const per = Map.groupBy(field, (p) => p.crew)
    assert.ok(
      [...per.values()].every((g) => g.length <= 2),
      `seed ${seed}`,
    )
  }
  // Riders with no crew yet (#163) count as crews of their own, so the spread never binds.
  assert.equal(pickField({ rivals: 5, seed: 3, spread: 1 }).length, 5)
})

test('an event runs quarter-final, semi-final and final, and keeps the riders through', () => {
  const { circuit, profile } = open()
  circuit.begin('logan-pass', { size: 6 })
  let lineup = circuit.lineup()
  assert.equal(lineup.stageName, 'Quarter-final')
  assert.equal(lineup.rivals.length, 5)
  assert.deepEqual(lineup.through, [])
  assert.equal(circuit.advanced(), null)

  // Third of six goes through, with the two rivals ahead.
  const quarter = rows(lineup, 3)
  let outcome = circuit.record(quarter)
  assert.deepEqual(
    { stage: outcome.stage, place: outcome.place, through: outcome.through, done: outcome.done },
    { stage: 0, place: 3, through: true, done: false },
  )
  lineup = circuit.lineup()
  assert.equal(lineup.stageName, 'Semi-final')
  const ahead = quarter.slice(0, 2).map((r) => r.id)
  assert.deepEqual(lineup.through.toSorted(), ahead.toSorted())
  assert.deepEqual(circuit.advanced(), [...ahead, 'player'])
  assert.equal(lineup.rivals.length, 5)

  circuit.record(rows(lineup, 1))
  lineup = circuit.lineup()
  assert.ok(lineup.final)
  outcome = circuit.record(rows(lineup, 2))
  assert.equal(outcome.medal, 'silver')
  assert.ok(outcome.done)
  assert.equal(outcome.attempts, 1)
  assert.equal(circuit.event, null)
  assert.equal(profile.data.medals['logan-pass'], 'silver')
  assert.equal(profile.data.circuit.event, null)
})

test('a heat not got through is raced again against the same riders, at no cost', () => {
  const { circuit } = open()
  circuit.begin('hidden-lake')
  const first = circuit.lineup()
  const outcome = circuit.record(rows(first, 6))
  assert.equal(outcome.through, false)
  const again = circuit.lineup()
  assert.equal(again.stage, 0)
  assert.equal(again.attempts, 2)
  assert.deepEqual(
    again.rivals.map((p) => p.id),
    first.rivals.map((p) => p.id),
  )
  assert.notEqual(again.seed, first.seed)
  // A final off the podium is retried too, and a better medal replaces a worse one only.
  circuit.record(rows(again, 1))
  const semi = circuit.lineup()
  assert.equal(semi.through.length, 2)
  assert.equal(circuit.record(rows(semi, 6)).through, false)
  // A retried semi-final still marks the riders who came through the quarter-final.
  assert.deepEqual(circuit.lineup().through, semi.through)
  assert.ok(circuit.lineup().retry)
  assert.equal(circuit.advanced().length, 3)
  circuit.record(rows(circuit.lineup(), 1))
  assert.equal(circuit.record(rows(circuit.lineup(), 4)).through, false)
  assert.equal(circuit.lineup().stageName, 'Final')
  assert.equal(circuit.record(rows(circuit.lineup(), 1)).medal, 'gold')
  circuit.begin('hidden-lake')
  circuit.record(rows(circuit.lineup(), 1))
  circuit.record(rows(circuit.lineup(), 1))
  circuit.record(rows(circuit.lineup(), 3))
  assert.equal(circuit.medals['hidden-lake'], 'gold')
})

test('a closed tier cannot be entered, and medals open the next', () => {
  const { circuit } = open()
  assert.throws(() => circuit.begin('two-medicine'), /not open/)
  for (const id of ['logan-pass', 'bowman-lake']) circuit.play(id, (l) => rows(l, 1))
  assert.ok(circuit.isOpen('two-medicine'))
  assert.ok(!circuit.isOpen('reynolds-creek'))
  assert.deepEqual(
    circuit.tiers().map((t) => t.open),
    [true, true, false, false],
  )
})

test('progress survives a reload in the middle of an event', () => {
  const storage = store()
  const before = open(storage).circuit
  before.begin('bowman-lake', { difficulty: 'hard', size: 4 })
  before.record(rows(before.lineup(), 1))
  const lineup = before.lineup()

  const after = new Circuit(new Profile({ storage }), { newSeed: seeds(2) })
  assert.deepEqual(after.lineup(), lineup)
  assert.equal(after.event.difficulty, 'hard')
  assert.equal(after.event.size, 4)
  assert.equal(JSON.parse(storage.getItem(PROFILE_KEY)).circuit.version, CIRCUIT_VERSION)
  // The resumed event plays on to a medal.
  after.record(rows(after.lineup(), 2))
  assert.equal(after.record(rows(after.lineup(), 3)).medal, 'bronze')
})

test('an unreadable stored event starts the circuit fresh and keeps the medals', () => {
  const event = {
    course: 'logan-pass',
    stage: 1,
    difficulty: 'normal',
    seed: 5,
    size: 3,
    field: ['rider-01', 'rider-02'],
    out: [],
    attempts: 1,
    last: null,
  }
  assert.ok(readEvent({ version: CIRCUIT_VERSION, event }))
  for (const bad of [
    { ...event, course: 'nowhere' },
    { ...event, stage: 3 },
    { ...event, field: ['rider-01', 'rider-99'] },
    { ...event, field: ['rider-01', 'rider-01'] },
    { ...event, size: 6 },
    { ...event, seed: -1 },
    { ...event, attempts: 0 },
    { ...event, difficulty: 'nightmare' },
  ])
    assert.equal(readEvent({ version: CIRCUIT_VERSION, event: bad }), null)
  assert.equal(readEvent({ version: 99, event }), null)
  assert.equal(readEvent(null), null)

  const storage = store({
    [PROFILE_KEY]: JSON.stringify({
      version: 1,
      medals: { 'logan-pass': 'gold' },
      circuit: { version: CIRCUIT_VERSION, event: { ...event, stage: 'x' } },
    }),
  })
  const { circuit } = open(storage)
  assert.equal(circuit.event, null)
  assert.equal(circuit.medals['logan-pass'], 'gold')
})

test('Quick Run, the Tour and a profile export leave an event in progress as it was', () => {
  const { storage, profile, circuit } = open()
  circuit.begin('logan-pass')
  circuit.record(rows(circuit.lineup(), 2))
  const saved = storage.getItem(PROFILE_KEY)

  // A Quick Run best and a tour run write their own keys only.
  personalBest(
    lines.find((l) => l.id === 'logan-pass'),
    9000,
    storage,
  )
  const tour = new Tour(storage)
  tour.start()
  tour.target('hidden-lake')
  assert.equal(storage.getItem(PROFILE_KEY), saved)

  // Export then import into a fresh browser resumes the same heat.
  const elsewhere = store()
  new Profile({ storage: elsewhere }).import(profile.export())
  assert.deepEqual(new Circuit(new Profile({ storage: elsewhere })).lineup(), circuit.lineup())
})

test('every event ends in a medal, and a harder field takes more attempts', () => {
  // A quick model of a heat: each rider's strength is its skill plus seeded noise, the player at
  // the cast's middle skill. It checks the circuit's rules, not the tuning: the real heats are
  // raced by pnpm circuit:sim, which checks #192's start band over 200 circuits.
  const mean = (difficulty) => {
    const random = randomFrom(11)
    const noise = () => (random() + random() + random() - 1.5) * 0.25
    const race = (lineup) =>
      [{ id: 'player', s: 0.7 + noise() }, ...lineup.rivals.map((p) => ({ id: p.id, s: p.skill + noise() }))]
        .toSorted((a, b) => b.s - a.s)
        .map((r, i) => ({ id: r.id, place: i + 1, player: r.id === 'player' }))
    let sum = 0
    for (let i = 0; i < 200; i++) {
      const { circuit } = open()
      circuit.newSeed = seeds(i + 1)
      const outcome = circuit.play(TIERS[0].courses[i % 3], race, { difficulty })
      assert.ok(outcome?.medal, `${difficulty} circuit ${i} ended without a medal`)
      sum += outcome.attempts
    }
    return sum / 200
  }
  const normal = mean('normal')
  const hard = mean('hard')
  assert.ok(normal < hard, `${normal} < ${hard}`)
})

test("each stage draws its field from one of #153's bands and races under it", () => {
  assert.deepEqual(Object.keys(LADDER).sort(), Object.keys(PACING).sort())
  for (const [difficulty, stages] of Object.entries(LADDER)) {
    assert.equal(stages.length, 3, difficulty)
    for (let stage = 0; stage < 3; stage++) {
      const band = stageBand(difficulty, stage)
      assert.ok(band.pace in PACING, `${difficulty} ${stage}`)
      assert.deepEqual(band.range, PACING[band.pace].skill)
      assert.ok(band.skill >= band.range[0] && band.skill <= band.range[1], `${difficulty} ${stage}`)
      // Every rival picked for the stage lies in the band's range.
      for (const p of pickField({ rivals: 5, seed: 11 + stage, difficulty, stage }))
        assert.ok(p.skill >= band.range[0] && p.skill <= band.range[1], `${difficulty} ${stage} ${p.id}`)
    }
    // A stage never draws an easier band than the one before it.
    const order = Object.keys(PACING)
    const paces = [0, 1, 2].map((s) => order.indexOf(stageBand(difficulty, s).pace))
    assert.deepEqual(paces, paces.toSorted(), difficulty)
  }
  const circuit = new Circuit(new Profile({ storage: store() }), { newSeed: seeds(5) })
  circuit.begin('logan-pass', { difficulty: 'hard' })
  assert.equal(circuit.lineup().pace, stageBand('hard', 0).pace)
})

test('a circuit heat races every rival its line-up names, whatever the order of the heat before', () => {
  for (const difficulty of Object.keys(LADDER)) {
    for (const size of [4, 6, 8]) {
      for (let s = 0; s < 12; s++) {
        let seed = s * 7 + 1
        const circuit = new Circuit(new Profile({ storage: store() }), { newSeed: () => seed++ })
        circuit.begin('logan-pass', { difficulty, size })
        const random = randomFrom(s + 99)
        for (let k = 0; k < 12 && circuit.event; k++) {
          const l = circuit.lineup()
          // The heat as the game starts it, without a policy so it stays cheap.
          const heat = startHeat(logan, l.rivals.length, { seed: l.seed, cast: l.rivals, difficulty: l.pace })
          const raced = heat.riders.filter((r) => r !== heat.player).map((r) => r.id)
          assert.deepEqual(
            raced.toSorted(),
            l.rivals.map((p) => p.id).toSorted(),
            `${difficulty} ${size} stage ${l.stage}`,
          )
          // startHeat races the line-up's riders as they are: their band's mistake rates, scaled once.
          const mistakes = new Map(l.rivals.map((p) => [p.id, p.mistake]))
          for (const r of heat.riders)
            if (r !== heat.player)
              assert.equal(r.persona.mistake, mistakes.get(r.id), `${difficulty} ${r.id}`)
          const ids = ['player', ...raced].sort(() => random() - 0.5)
          circuit.record(ids.map((id, i) => ({ id, place: i + 1, player: id === 'player' })))
        }
      }
    }
  }
})

test('an event stored with riders outside its stage band loads with them replaced', () => {
  const storage = store()
  const profile = new Profile({ storage })
  // A Normal semi-final as the first circuit picked it: rider-01, rider-02 and rider-12 are above
  // the Easy band that Normal's semi-final now races.
  profile.data.circuit = {
    version: CIRCUIT_VERSION,
    event: {
      course: 'logan-pass',
      format: 'race',
      stage: 1,
      difficulty: 'normal',
      seed: 42,
      size: 6,
      field: ['rider-01', 'rider-03', 'rider-04', 'rider-12', 'rider-02'],
      out: [],
      attempts: 1,
      advanced: ['player', 'rider-01', 'rider-03'],
    },
  }
  const circuit = new Circuit(profile, { newSeed: seeds() })
  const l = circuit.lineup()
  const { range } = stageBand('normal', 1)
  assert.equal(l.rivals.length, 5)
  assert.ok(l.rivals.every((p) => p && p.skill >= range[0] && p.skill <= range[1]))
  assert.deepEqual(
    l.rivals.slice(0, 2).map((p) => p.id),
    ['rider-03', 'rider-04'],
  )
  assert.deepEqual(l.through, ['rider-03'])
  // The same on every load.
  assert.deepEqual(new Circuit(profile, { newSeed: seeds() }).lineup().rivals, l.rivals)
})

test("a line-up's rivals carry their stage band's mistake rates, as startHeat races a given cast", () => {
  for (const difficulty of Object.keys(LADDER)) {
    let seed = 3
    const circuit = new Circuit(new Profile({ storage: store() }), { newSeed: () => seed++ })
    circuit.begin('logan-pass', { difficulty })
    const l = circuit.lineup()
    const scaled = new Map(difficultyCast(l.pace, cast).map((p) => [p.id, p.mistake]))
    for (const p of l.rivals) assert.equal(p.mistake, scaled.get(p.id), `${difficulty} ${p.id}`)
  }
})
