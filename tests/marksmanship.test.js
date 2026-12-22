import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  AIM_RATE,
  ASSIST,
  ASSIST_TAU,
  STEADIER,
  assistAim,
  assistFor,
  BANK,
  BREATH,
  CLICK,
  DRIFT,
  KICK,
  MAT,
  PULL,
  RECOIL,
  SNATCH,
  SPACING,
  TARGETS,
  TARGET_UNIT,
  aimAt,
  createRange,
  createWind,
  driftOf,
  gustTerm,
  rangeWind,
  impact,
  inRhythm,
  offsetFrom,
  rangeRandom,
  SWIRL,
  recoil,
  shotPoint,
  sight,
  stepRange,
  targetAt,
  targetX,
  toTarget,
  zeroFor,
} from '../src/marksmanship.js'
import { targetX as raceTargetX } from '../src/race.js'
import { GRADES, COURSE_GRADES, rangeSetup } from '../src/range-grades.js'

const setup = rangeSetup('lake-mcdonald', 'standing')
const fresh = (seed = 11) => createRange({ grade: setup, stage: setup.stage, random: rangeRandom(seed, 1) })
const still = (state) => {
  state.hold.x = state.hold.y = 0
  return state
}

// A scripted bout: aim at each target in turn with the keys, settle, breathe and fire.
function bout(seed) {
  const state = fresh(seed)
  const shots = []
  for (const target of TARGETS) {
    for (let k = 0; k < 90; k++) {
      const ax = Math.sign(target.x - state.aim.x) * Math.min(1, Math.abs(target.x - state.aim.x) * 4)
      stepRange(state, 1 / 90, { ax, ay: -state.aim.y, bpm: 150 - k * 0.3, breath: k > 60 })
    }
    shots.push(impact(state))
  }
  return shots
}

test('a fixed seed and input script gives the same impacts on every run, and the seed matters', () => {
  const a = bout(5)
  assert.deepEqual(bout(5), a)
  assert.notDeepEqual(bout(6), a)
  assert.ok(a.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)))
})

test('an aim held on a target centre with zero hold hits it, just outside the radius misses', () => {
  const state = fresh()
  for (const [i, t] of TARGETS.entries()) {
    aimAt(state, t)
    still(state)
    assert.equal(targetAt(impact(state)), i)
    assert.deepEqual(offsetFrom(impact(state), i), { dx: 0, dy: 0 })
    aimAt(state, { x: t.x + 1.001, y: 0 })
    assert.equal(targetAt(impact(state)), -1)
    aimAt(state, { x: t.x, y: 0.999 })
    assert.equal(targetAt(impact(state)), i)
    // A larger radius share, as touch has, reaches further.
    aimAt(state, { x: t.x + 1.2, y: 0 })
    assert.equal(targetAt(impact(state)), -1)
    assert.equal(targetAt(impact(state), 1.3), i)
  }
})

test('the graded targets sit SPACING apart in target units, clear of each other at radius 1', () => {
  assert.equal(raceTargetX, targetX)
  assert.equal(TARGETS.length, 5)
  TARGETS.forEach((t, i) => {
    assert.ok(Math.abs(t.x - (i - 2) * SPACING) < 1e-12)
    assert.deepEqual([t.y, t.r], [0, 1])
  })
  // The 10 m bank of range 1 keeps its own spacing in metres; the graded bank is drawn at its own
  // scale (#318), so its targets are closer together than the 10 m bank's in target units.
  assert.ok(SPACING > 2 && SPACING < toTarget(targetX(1) - targetX(0)))
  assert.equal(toTarget(TARGET_UNIT), 1)
  assert.ok(TARGETS[0].x < TARGETS[4].x && TARGETS[2].x === 0)
})

test('keys move the aim at AIM_RATE and clamp to the bank; a pointer moves it at once', () => {
  const state = fresh()
  stepRange(state, 0.5, { ax: 1, ay: 0 })
  assert.ok(Math.abs(state.aim.x - AIM_RATE * 0.5) < 1e-9)
  stepRange(state, 0.1, { ax: 0, ay: -1 })
  assert.ok(Math.abs(state.aim.y + AIM_RATE * 0.1) < 1e-9)
  for (let k = 0; k < 100; k++) stepRange(state, 0.1, { ax: 5, ay: 5 })
  assert.deepEqual(state.aim, { x: BANK.x, y: BANK.y })
  stepRange(state, 0.01, { to: { x: -2, y: 0.5 } })
  assert.deepEqual(state.aim, { x: -2, y: 0.5 })
  stepRange(state, 0.01, { to: { x: -99, y: -99 } })
  assert.deepEqual(state.aim, { x: -BANK.x, y: -BANK.y })
})

// The spread of a list of points: the root mean square distance from their mean.
function spread(points) {
  const mx = points.reduce((a, p) => a + p.x, 0) / points.length
  const my = points.reduce((a, p) => a + p.y, 0) / points.length
  return Math.sqrt(points.reduce((a, p) => a + (p.x - mx) ** 2 + (p.y - my) ** 2, 0) / points.length)
}
const SEEDS = 40
// The hold sampled at 90 Hz from `from` to `to` seconds over many seeds, at a fixed pulse, with the
// breath held from `held` seconds (never, when null). part picks what to sample from the state.
function sample(
  stage,
  { bpm = 120, from = 2, to = 8, held = null, seeds = SEEDS, part = (s) => ({ ...s.hold }) } = {},
) {
  const grade = rangeSetup('lake-mcdonald', stage)
  const out = []
  for (let seed = 1; seed <= seeds; seed++) {
    const state = createRange({ grade, stage, random: rangeRandom(seed, 0) })
    for (let k = 1; k <= Math.round(to * 90); k++) {
      stepRange(state, 1 / 90, { bpm, breath: held !== null && k / 90 >= held })
      if (k / 90 >= from) out.push(part(state))
    }
  }
  return out
}
// Breath and heartbeat only: the hold without its tremor, vertical.
const paced = (s) => ({ x: 0, y: s.hold.y - s.tremor.y })

test('a held breath stops the bob inside its window, then strains past it (#310)', () => {
  for (const stage of ['prone', 'standing']) {
    const { breath } = rangeSetup('lake-mcdonald', stage)
    const free = sample(stage, { part: paced })
    // Held from 2 s: past the 0.3 s ease to the low point, up to the end of the window.
    const inside = { held: 2, from: 2 + BREATH.ease, to: 2 + breath }
    const still = sample(stage, { ...inside, part: paced })
    assert.ok(spread(still) < 0.25 * spread(free), stage + ': vertical motion inside the window')
    // The whole hold, tremor too, settles.
    assert.ok(spread(sample(stage, inside)) < 0.75 * spread(sample(stage)), stage + ': the whole hold')
    // Two seconds past the window the hold is worse than breathing freely.
    const past = sample(stage, { held: 2, from: 4 + breath, to: 4.5 + breath })
    assert.ok(spread(past) > spread(sample(stage)), stage + ': two seconds past the window')
  }
})

test('strain builds past the window, recovers twice as fast once let go, and a hold waits 0.5 s', () => {
  const state = fresh()
  const step = (seconds, breath) => {
    for (let k = 0; k < Math.round(seconds * 90); k++) stepRange(state, 1 / 90, { bpm: 140, breath })
  }
  step(1, true)
  assert.equal(state.held, true)
  assert.equal(state.strain, 0)
  // The breath eased to its low point and stopped there.
  assert.ok(Math.abs(state.breath + 1) < 1e-9)
  step(setup.breath - 1 + 1.5, true)
  assert.ok(Math.abs(state.strain - 1.5 / BREATH.most) < 0.02)
  step(0.5, false)
  assert.equal(state.held, false)
  assert.ok(Math.abs(state.strain - 0.5 / BREATH.most) < 0.02)
  step(0.3, true)
  assert.equal(state.held, true, 'the hold starts again once the 0.5 s lock is over')
  step(0.1, false)
  step(0.3, true)
  assert.equal(state.held, false, 'no new hold inside the lock')
  step(1, false)
  assert.equal(state.strain, 0)
})

test('the hold grows with the pulse: at 170 bpm at least twice its spread at 110 (#310)', () => {
  for (const stage of ['prone', 'standing'])
    assert.ok(spread(sample(stage, { bpm: 170 })) > 2 * spread(sample(stage, { bpm: 110 })), stage)
})

test('breath phase, strain and heartbeats are exposed, and beats land at the pulse', () => {
  const state = fresh()
  let beats = 0
  for (let k = 0; k < 900; k++) {
    stepRange(state, 1 / 90, { bpm: 120 })
    if (state.beat) beats++
    assert.ok(state.breath >= -1 && state.breath <= 1)
    assert.ok(state.strain >= 0 && state.strain <= 1)
  }
  assert.ok(Math.abs(beats - 20) <= 1)
})

// A scripted bout at a fixed pulse: aim at each target centre and fire five shots, either inside
// one held breath (0.4 s into it and every 0.5 s after) or, never holding, every half second.
// Waits for the mat first where the state has one. Returns the hits.
function scriptedBout(course, stage, seed, { bpm = 120, hold = true } = {}) {
  const grade = rangeSetup(course, stage)
  const state = createRange({ grade, stage: grade.stage, random: rangeRandom(seed, 0) })
  let hits = 0
  for (const [i, target] of TARGETS.entries()) {
    for (let k = 1; ; k++) {
      const ready = !(state.mat > 0)
      stepRange(state, 1 / 90, { to: target, breath: hold && ready, bpm })
      if (!ready) continue
      if (hold ? state.held && state.heldFor >= 0.4 + 0.5 * i - 1e-9 : k >= 45) {
        if (targetAt(impact(state), grade.radius) === i) hits++
        break
      }
    }
  }
  return hits
}

test('grade 7 standing at 120 bpm: shooting inside the window clears, never holding does not (#310)', () => {
  const held = [],
    free = []
  for (let seed = 1; seed <= 100; seed++) {
    held.push(scriptedBout('lake-mcdonald', 'standing', seed))
    free.push(scriptedBout('lake-mcdonald', 'standing', seed, { hold: false }))
  }
  const fives = held.filter((h) => h === 5).length
  const mean = free.reduce((a, h) => a + h, 0) / free.length
  assert.ok(fives >= 90, fives + ' of 100 clean with the breath held')
  assert.ok(mean < 4, mean + ' hits on average never holding')
})

test('marksmanship.js stays free of three, the DOM, audio and Math.random', () => {
  const source = readFileSync(new URL('../src/marksmanship.js', import.meta.url), 'utf8').replace(
    /\/\/.*$/gm,
    '',
  )
  // Its one import is the portable maths that keeps a seeded shot the same on every platform (ADR 0045).
  assert.deepEqual(
    [...source.matchAll(/^import .* from '(.*)'$/gm)].map((m) => m[1]),
    ['./portable-math.js'],
  )
  assert.equal(source.match(/^import /gm).length, 1)
  assert.doesNotMatch(source, /document|window|innerWidth|innerHeight|Math\.random/)
})

test('prone and standing hold differently over 200 seeds at grade 7: tremor standing, breath prone (#313)', () => {
  const tremor = (s) => ({ ...s.tremor })
  // The breath alone: the hold's vertical part less tremor and heartbeat.
  const breath = (s) => ({ x: 0, y: s.hold.y - s.tremor.y - KICK.y * s.kick })
  const at = (stage, part) => spread(sample(stage, { seeds: 200, from: 2, to: 5, part }))
  assert.ok(at('standing', tremor) >= 3 * at('prone', tremor))
  assert.ok(at('prone', breath) > at('standing', breath))
})

test('the mat comes before the first shot: 1.4 s prone, 0.8 s standing, and the sight settles', () => {
  for (const stage of ['prone', 'standing']) {
    const grade = rangeSetup('lake-mcdonald', stage)
    const state = createRange({ grade, stage, random: rangeRandom(3, 0) })
    assert.equal(state.mat, MAT[stage])
    const early = sample(stage, { from: 0, to: 0.3 * MAT[stage] })
    const late = sample(stage, { from: MAT[stage] + 0.5, to: MAT[stage] + 3 })
    assert.ok(spread(early) > spread(late), stage + ': the sight settles on the mat')
    for (let k = 0; k < Math.round(MAT[stage] * 90) + 1; k++) stepRange(state, 1 / 90, { bpm: 120 })
    assert.equal(state.mat, 0)
  }
})

test('one scripted player hits within 10 points on the two stages at every grade (#313)', () => {
  const rates = []
  for (const course of Object.keys(COURSE_GRADES)) {
    const rate = (stage) => {
      let hits = 0
      for (let seed = 1; seed <= 100; seed++) hits += scriptedBout(course, stage, seed)
      return hits / 500
    }
    const prone = rate('prone'),
      standing = rate('standing')
    rates.push([COURSE_GRADES[course], prone, standing])
    assert.ok(
      Math.abs(prone - standing) <= 0.1,
      `grade ${COURSE_GRADES[course]}: ${prone} prone, ${standing} standing`,
    )
  }
  assert.equal(rates.length, Object.keys(COURSE_GRADES).length)
  // Courses may share a grade; every grade is shot.
  assert.equal(new Set(rates.map(([grade]) => grade)).size, GRADES.length)
})

// A range at a course's grade and stage, stepped seconds at 90 Hz with this input each step.
function stepped(course, stage, seconds, input = () => ({}), seed = 4) {
  const grade = rangeSetup(course, stage)
  const state = createRange({ grade, stage, random: rangeRandom(seed, 0), shots: rangeRandom(seed + 1, 0) })
  for (let k = 1; k <= Math.round(seconds * 90); k++) stepRange(state, 1 / 90, { bpm: 130, ...input(k / 90) })
  return state
}
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps

test('a shot from a still aim lands on the sight; one fired mid-swing is pulled along the travel (#312)', () => {
  const still = stepped('lake-mcdonald', 'standing', 1.5)
  assert.deepEqual(shotPoint(still), sight(still))
  // Keys swing the aim right at AIM_RATE, four times SNATCH.
  for (const [ax, ay] of [
    [1, 0],
    [-1, 0],
    [0, 1],
  ]) {
    // The last 0.3 s, from below the centre so the bank's frame never stops it.
    const swing = stepped('lake-mcdonald', 'standing', 1.5, (t) =>
      t > 1.2 ? { ax, ay } : { to: { x: 0, y: -1.2 * ay } },
    )
    const at = sight(swing),
      shot = shotPoint(swing)
    const dx = shot.x - at.x,
      dy = shot.y - at.y
    const size = Math.hypot(dx, dy)
    const most = Math.min(PULL.most, PULL.rate * (AIM_RATE - SNATCH))
    assert.ok(size >= 0.5 * most - 1e-9 && size <= most + 1e-9, String(size))
    assert.ok(near(dx, ax * size, 1e-6) && near(dy, ay * size, 1e-6), 'along the travel')
  }
  // Grades 1 and 2 never pull.
  for (const course of ['logan-pass', 'hidden-lake']) {
    const swing = stepped(course, 'standing', 1.5, (t) => (t > 1 ? { ax: 1 } : {}))
    assert.deepEqual(shotPoint(swing), sight(swing), course)
  }
  // Under SNATCH a moving aim is not pulled either.
  const slow = stepped('lake-mcdonald', 'standing', 1.5, (t) => ({ to: { x: t, y: 0 } }))
  assert.deepEqual(shotPoint(slow), sight(slow))
})

test('lifting the finger after a slow drag is not a pulled shot (#312)', () => {
  // A finger drags 1 unit a second; the lift gives the last point with the shot, as Race.fire does.
  const state = stepped('rising-wolf', 'standing', 2, (t) => ({ to: { x: -1 + t, y: 0.2 } }))
  aimAt(state, { x: 1.03, y: 0.21 })
  assert.deepEqual(shotPoint(state), sight(state))
  // A tap that moves the aim with the shot is not a swing either.
  aimAt(state, { x: -3, y: 0 })
  assert.deepEqual(shotPoint(state), sight(state))
})

test('a shot kicks the hold up and right, half as much prone, easing back over 0.35 s (#312)', () => {
  for (const stage of ['standing', 'prone']) {
    const a = stepped('lake-mcdonald', stage, 2)
    const b = stepped('lake-mcdonald', stage, 2)
    recoil(b)
    stepRange(a, 1 / 90, { bpm: 130 })
    stepRange(b, 1 / 90, { bpm: 130 })
    const k = (stage === 'prone' ? RECOIL.prone : 1) * (1 - 1 / 90 / RECOIL.ease)
    assert.ok(near(b.hold.x - a.hold.x, RECOIL.x * k, 1e-9), stage)
    assert.ok(near(b.hold.y - a.hold.y, RECOIL.y * k, 1e-9), stage)
    for (let i = 0; i < Math.ceil(RECOIL.ease * 90); i++) {
      stepRange(a, 1 / 90, { bpm: 130 })
      stepRange(b, 1 / 90, { bpm: 130 })
    }
    assert.deepEqual(b.hold, a.hold, stage + ': eased back, and the hold drew the same noise')
  }
})

test('five shot times keep a rhythm when their gaps differ by under a quarter of their mean (#312)', () => {
  assert.equal(inRhythm([0, 2, 4, 6, 8]), true)
  assert.equal(inRhythm([0, 2, 4.2, 6, 8.1]), true)
  assert.equal(inRhythm([0, 2, 4, 7, 9]), false)
  assert.equal(inRhythm([0, 1, 2, 3]), false)
})

// A grade's wind at a moment, with the weather's gusts.
const windAt = (grade, seconds, gusts, seed = 9, side = 1) =>
  rangeWind(
    (windAt.cache[grade + '/' + seed + '/' + side] ??= createWind({
      wind: GRADES[grade - 1].wind,
      side,
      seed,
    })),
    seconds,
    gusts,
  )
windAt.cache = {}

test('no wind at grades 1 to 3, and the mean strength never falls with grade (#314)', () => {
  let last = 0
  for (const { grade, wind } of GRADES) {
    // Its strength: the wind with its side held, so a swirl's calm moments do not count.
    const held = createWind({ wind: { ...wind, swirl: 0 } })
    let sum = 0,
      n = 0
    for (let t = 0; t < 120; t += 0.25)
      for (const gusts of [0.13, 0.4, 0.7, 1]) {
        assert.equal(Math.abs(windAt(grade, t, gusts)) <= rangeWind(held, t, gusts) + 1e-12, true)
        sum += rangeWind(held, t, gusts)
        n++
      }
    const mean = sum / n
    if (grade <= 3) assert.equal(mean, 0, 'grade ' + grade)
    assert.ok(mean >= last - 1e-12, `grade ${grade}: ${mean} after ${last}`)
    last = mean
  }
  // Gusts come from the weather: a Bluebird's calm brings none, a Snow squall nearly all.
  assert.equal(gustTerm(0.13), 0)
  assert.ok(gustTerm(0.95) > 0.9)
})

test('the side never flips without swirl; with swirl at most once every 4 s, easing through calm (#314)', () => {
  for (const { grade, wind } of GRADES) {
    for (const seed of [1, 2, 3, 4, 5]) {
      const signs = []
      let flips = 0,
        last = null
      for (let t = 0; t < 400; t += 1 / 30) {
        const w = windAt(grade, t, 0.6, seed, seed % 2 ? 1 : -1)
        if (w === 0) continue
        const sign = Math.sign(w)
        if (last !== null && sign !== last.sign) {
          flips++
          assert.ok(t - last.flip >= SWIRL.every - 1e-6, `grade ${grade}: two flips ${t - last.flip} s apart`)
          last.flip = t
        }
        last = { sign, flip: last?.flip ?? -Infinity }
        signs.push(sign)
      }
      if (!wind.swirl) assert.equal(flips, 0, 'grade ' + grade)
      if (wind.swirl >= 0.4 && seed === 1) assert.ok(flips > 0, 'grade ' + grade + ' swirls')
    }
  }
  // A flip passes through calm over 1.5 s rather than jumping.
  const w = createWind({ wind: GRADES[12].wind, side: 1, seed: 3 })
  let jump = 0
  for (let t = 0; t < 300; t += 1 / 90)
    jump = Math.max(jump, Math.abs(rangeWind(w, t + 1 / 90, 1) - rangeWind(w, t, 1)))
  assert.ok(jump < 0.05, String(jump))
})

test('with a centred hold and no clicks a full-wind shot misses at grade 13, and still hits standing at grade 4 (#314)', () => {
  for (const [course, hits] of [
    ['rising-wolf', false],
    ['many-glacier', true],
  ]) {
    for (const stage of ['standing', 'prone']) {
      const grade = rangeSetup(course, stage)
      const state = createRange({ grade, stage, random: rangeRandom(1, 0) })
      state.wind = Math.min(1, grade.wind.mean + grade.wind.gust)
      aimAt(state, TARGETS[2])
      still(state)
      const p = impact(state)
      if (stage === 'standing' || !hits)
        assert.equal(targetAt(p, grade.radius) === 2, hits, course + ' ' + stage)
      assert.ok(Math.abs(p.x - DRIFT * state.wind) < 1e-12, 'sideways by DRIFT times the wind')
      assert.deepEqual(driftOf(state).x, p.x)
    }
  }
})

test('standing, the wind pushes the hold its way; prone it does not (#314)', () => {
  const meanX = (stage, wind) => {
    const grade = rangeSetup('josephine-bowl', stage)
    let sum = 0,
      n = 0
    for (let seed = 1; seed <= 20; seed++) {
      const state = createRange({ grade, stage, random: rangeRandom(seed, 0) })
      state.wind = wind
      for (let k = 1; k <= 6 * 90; k++) {
        stepRange(state, 1 / 90, { bpm: 120 })
        if (k > 2 * 90) {
          sum += state.hold.x
          n++
        }
      }
    }
    return sum / n
  }
  assert.ok(meanX('standing', 0.8) - meanX('standing', 0) > 0.15)
  assert.ok(meanX('standing', -0.8) - meanX('standing', 0) < -0.15)
  assert.ok(Math.abs(meanX('prone', 0.8) - meanX('prone', 0)) < 1e-9)
})

test('the clicks for a steady wind put a centred shot within half a click of centre (#315)', () => {
  const grade = rangeSetup('bowman-lake', 'prone')
  for (let w = -1; w <= 1; w += 0.05) {
    const state = createRange({ grade, stage: 'prone', random: rangeRandom(1, 0) })
    state.wind = w
    state.clicks = zeroFor(w)
    assert.equal(Math.abs(state.clicks), Math.round((DRIFT * Math.abs(w)) / CLICK))
    aimAt(state, TARGETS[2])
    still(state)
    assert.ok(Math.abs(impact(state).x) <= CLICK / 2 + 1e-12, `wind ${w}: ${impact(state).x}`)
  }
})

// A scripted bout at a steady wind with these clicks: aim at each target centre and fire inside a
// held breath, never reading the wind. Returns the hits.
function windyBout(course, stage, seed, wind, clicks) {
  const grade = rangeSetup(course, stage)
  const state = createRange({ grade, stage, random: rangeRandom(seed, 0) })
  state.wind = wind
  state.clicks = clicks
  let hits = 0
  for (const [i, target] of TARGETS.entries())
    for (;;) {
      const ready = !(state.mat > 0)
      stepRange(state, 1 / 90, { to: target, breath: ready, bpm: 130 })
      if (ready && state.held && state.heldFor >= 0.4 + 0.5 * i - 1e-9) {
        if (targetAt(impact(state), grade.radius) === i) hits++
        break
      }
    }
  return hits
}

test('at grade 6 a player who clicks correctly hits as often as at grade 5; one with no clicks at all, under half (#315)', () => {
  const rate = (course, clicks) => {
    let hits = 0,
      shots = 0
    for (const stage of ['prone', 'standing'])
      for (let seed = 1; seed <= 60; seed++)
        for (const side of [1, -1]) {
          const w = rangeSetup(course, stage).wind.mean * side
          hits += windyBout(course, stage, seed, w, clicks(w))
          shots += 5
        }
    return hits / shots
  }
  // Grade 5 zeroes the sight for the player, as Race does; grade 6 leaves half of it to them (#328).
  const five = rate('two-medicine', zeroFor)
  const clicked = rate('bowman-lake', zeroFor)
  const never = rate('bowman-lake', () => 0)
  const half = rate('bowman-lake', (w) => zeroFor(w * rangeSetup('bowman-lake', 0).zero))
  assert.ok(clicked >= five - 0.05, `clicked ${clicked} at grade 6, ${five} at grade 5`)
  assert.ok(never < 0.5, `no clicks: ${never}`)
  assert.ok(half > never + 0.1 && half < clicked, `left as it came: ${half}`)
})

// Aim assist by grade (#320).
test('the assist follows the grade: full, half, touch only, or off, and the setting turns it off', () => {
  assert.deepEqual(assistFor('full', 'mouse'), { pull: 0.19, within: 1.55 })
  assert.deepEqual(assistFor('full', 'touch'), ASSIST.full)
  assert.deepEqual(assistFor('half', 'pad'), { pull: 0.1, within: 1.2 })
  assert.deepEqual(assistFor('touch', 'touch'), ASSIST.half)
  for (const device of ['mouse', 'keys', 'pad']) assert.equal(assistFor('touch', device), null)
  for (const device of ['touch', 'mouse', 'keys', 'pad']) assert.equal(assistFor('off', device), null)
  for (const level of ['full', 'half', 'touch', 'off'])
    for (const device of ['touch', 'mouse', 'keys', 'pad'])
      assert.equal(assistFor(level, device, false), null)
  // Every grade's level is one of these, and grades 12 and 13 have none.
  for (const g of GRADES) assert.ok(['full', 'half', 'touch', 'off'].includes(g.assist))
  assert.deepEqual(
    GRADES.filter((g) => g.assist === 'off').map((g) => g.grade),
    [12, 13],
  )
})

test('the assist pulls by its share inside its reach, and never onto a hit target', () => {
  const none = [false, false, false, false, false]
  const t = TARGETS[2]
  for (const [level, radius] of [
    ['full', 1],
    ['half', 0.5],
  ]) {
    const a = ASSIST[level]
    // Just inside the reach: pulled the level's share of the way to the centre.
    const near = { x: t.x, y: a.within * radius * 0.99 }
    const pulled = assistAim(near, a, radius, none)
    assert.ok(Math.abs(pulled.y - near.y * (1 - a.pull)) < 1e-12 && pulled.x === t.x)
    // Just outside: left alone.
    const far = { x: t.x, y: a.within * radius * 1.01 }
    assert.deepEqual(assistAim(far, a, radius, none), far)
  }
  // A hit target pulls nothing.
  const hit = [false, false, true, false, false]
  const near = { x: t.x + 0.5, y: 0.2 }
  assert.deepEqual(assistAim(near, ASSIST.full, 1, hit), near)
  // No pull lands on a hit target, from anywhere on the bank, at any grade's radius.
  for (const g of GRADES)
    for (const radius of [g.radius.standing, g.radius.prone])
      for (let i = 0; i < 5; i++) {
        const hits = none.map((_, k) => k !== i)
        for (let x = -BANK.x; x <= BANK.x; x += 0.05)
          for (let y = -1.5; y <= 1.5; y += 0.1) {
            const from = targetAt({ x, y }, radius)
            if (from >= 0 && hits[from]) continue
            const to = assistAim({ x, y }, ASSIST.full, radius, hits)
            const lands = targetAt(to, radius)
            assert.ok(lands < 0 || !hits[lands], `pulled onto hit target ${lands} from ${x}, ${y}`)
          }
      }
})

test('keys and stick are pulled only while they move, a pointer at once (#320)', () => {
  const help = { ...ASSIST.full, radius: 1, hits: [false, false, false, false, false] }
  const t = TARGETS[2]
  const state = still(fresh())
  aimAt(state, { x: t.x, y: 1.2 })
  // At rest, nothing moves the aim.
  stepRange(state, 0.1, { assist: help })
  assert.equal(state.aim.y, 1.2)
  // Moving down for one ASSIST_TAU, in small steps, pulls about the level's share besides the move.
  const steps = 25
  for (let i = 0; i < steps; i++) stepRange(state, ASSIST_TAU / steps, { ay: -0.05, assist: help })
  const moved = 1.2 - 0.05 * AIM_RATE * ASSIST_TAU
  assert.ok(state.aim.y < moved - 0.15, `pulled toward the centre: ${state.aim.y} vs ${moved}`)
  assert.ok(state.aim.y > 0, 'but not all the way')
  // A pointer's point is pulled by the share at once.
  const point = still(fresh())
  stepRange(point, 0.01, { to: { x: t.x, y: 1 }, assist: help })
  assert.ok(Math.abs(point.aim.y - 0.81) < 1e-12)
  // With no assist the same input lands where it points.
  const plain = still(fresh())
  stepRange(plain, 0.01, { to: { x: t.x + 1, y: 0 } })
  assert.equal(plain.aim.x, t.x + 1)
})

test('Range help Steadier scales the hold by STEADIER (#320)', () => {
  assert.equal(STEADIER, 0.7)
  const calm = { ...setup, motion: setup.motion * STEADIER }
  const a = createRange({ grade: setup, stage: setup.stage, random: rangeRandom(5, 1) })
  const b = createRange({ grade: calm, stage: setup.stage, random: rangeRandom(5, 1) })
  let sa = 0,
    sb = 0
  for (let i = 0; i < 400; i++) {
    stepRange(a, 1 / 60, { bpm: 150 })
    stepRange(b, 1 / 60, { bpm: 150 })
    sa += Math.hypot(a.hold.x, a.hold.y)
    sb += Math.hypot(b.hold.x, b.hold.y)
  }
  assert.ok(Math.abs(sb / sa - STEADIER) < 0.05, `hold ratio ${sb / sa}`)
})
