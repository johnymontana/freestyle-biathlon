import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { cast } from '../src/rivals/personas.js'
import { v2 } from '../src/rivals/policy.js'
import { pick, tactics } from '../src/rivals/tactics.js'
import { startHeat, PLAYER } from '../src/rivals/field.js'
import {
  DIFFICULTIES,
  DIRECTOR,
  difficultyCast,
  directed,
  director,
  fromSetting,
} from '../src/rivals/director.js'
import { grid } from './grid.js'

const logan = makeCourse(grid, 'logan-pass')
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
const dt = 1 / 60

test('each difficulty races its skill range of the cast with its mistake rate and accuracy cap', () => {
  for (const [name, d] of Object.entries(DIFFICULTIES)) {
    const riders = difficultyCast(name, cast)
    assert.ok(riders.length >= 7, `${name} fields a full Quick Run heat: ${riders.length}`)
    for (const p of riders) {
      assert.ok(p.skill >= d.skill[0] && p.skill <= d.skill[1])
      const base = cast.find((c) => c.id === p.id)
      assert.ok(Math.abs(p.mistake - Math.min(1, base.mistake * d.mistake)) < 1e-9)
      assert.equal(p.accuracy, Math.min(base.accuracy, d.accuracy ?? 1))
      // The stage skills policy v3 shoots with (#328) are the rider's own up to the aim cap.
      for (const stage of ['prone', 'standing'])
        assert.equal(
          p[stage],
          d.aim === undefined ? base[stage] : Math.min(base[stage] ?? base.accuracy, d.aim),
        )
      // Nothing but the mistake rate, accuracy and stage skills changes; no trait scales speed.
      const rest = { mistake: 0, accuracy: 0, prone: 0, standing: 0 }
      assert.deepEqual({ ...p, ...rest }, { ...base, ...rest })
    }
  }
  const mean = (name) => {
    const rs = difficultyCast(name, cast)
    return rs.reduce((s, p) => s + p.skill, 0) / rs.length
  }
  assert.ok(mean('easy') < mean('normal') && mean('normal') < mean('hard'))
  // Normal's cap reaches the sharpshooters, Rider Five (0.97) and Rider Twelve (0.85), and no one else.
  const capped = difficultyCast('normal', cast).filter(
    (p) => p.accuracy !== cast.find((c) => c.id === p.id).accuracy,
  )
  assert.deepEqual(capped.map((p) => p.id).sort(), ['rider-05', 'rider-12'])
  assert.throws(() => difficultyCast('brutal', cast), /unknown difficulty/)
  assert.deepEqual(Object.values(fromSetting).sort(), Object.keys(DIFFICULTIES).sort())
})

// A heat of n riders standing still, placed by hand: id 'p' is the player.
function placed(ds, speed = 20) {
  const still = (r) => {
    r.input.keys.clear()
    r.input.steer = 0
  }
  const heat = new Heat(
    logan,
    ds.map((_, i) => ({ id: i ? 'r' + i : 'p', name: 'R' + i, drive: still })),
    { seed: 1, rules: '2' },
  )
  while (heat.riders[0].race.phase !== 'ski') heat.update(dt, new Set(), 0)
  heat.riders.forEach((r, i) => Object.assign(r.race, { d: ds[i], speed }))
  return heat
}

test('the director names one rider to chase and one to hold off, the player first', () => {
  // Order: r1 300, p 200, r2 150, r3 60. Gaps at 20 m/s: 5 s, 2.5 s, 4.5 s.
  const heat = placed([200, 300, 150, 60])
  const dir = director({ player: 'p' })
  dir.update(heat)
  const [p, r1, r2, r3] = heat.riders
  assert.equal(p.intent, undefined, 'the player gets no intent')
  // r1 leads by 5 s: it conserves, and holds off the player behind it.
  assert.deepEqual(r1.intent, { chase: null, hold: 'p', mode: 'conserve' })
  // r2 is within 3 s of the player, so the director leaves it alone.
  assert.equal(r2.intent, null)
  // r3 is 12 s off the lead: it takes risks, chasing the player ahead of it.
  assert.deepEqual(r3.intent, { chase: 'p', hold: null, mode: 'risk' })
})

test('no intent changes in the last fifth of the course or near the player', () => {
  const heat = placed([200, 300, 150, 60])
  const dir = director({ player: 'p' })
  dir.update(heat)
  const [p, r1, , r3] = heat.riders
  const before = { r1: r1.intent, r3: r3.intent }
  // r1 enters the last fifth, r3 comes within 3 s of the player; both would change otherwise.
  r1.race.d = (1 - DIRECTOR.final / 2) * logan.length
  p.race.d = 80
  heat.clock += DIRECTOR.every
  dir.update(heat)
  assert.equal(r1.intent, before.r1)
  assert.equal(r3.intent, before.r3)
  // Away from both the director decides again.
  r3.race.d = 0
  p.race.d = 200
  heat.clock += DIRECTOR.every
  dir.update(heat)
  assert.notEqual(r3.intent, before.r3)
})

test('the director decides at most every DIRECTOR.every seconds and reads riders only', () => {
  const heat = placed([200, 300, 150, 60])
  // Every race read-only: any write throws, so no pacing term touches speed or acceleration.
  for (const r of heat.riders) {
    const race = r.race
    r.race = new Proxy(race, {
      set: (_, key) => {
        throw new Error(`the director wrote race.${String(key)}`)
      },
    })
  }
  const dir = director({ player: 'p' })
  dir.update(heat)
  const first = heat.riders[1].intent
  heat.riders[1].race // still readable
  dir.update(heat)
  assert.equal(heat.riders[1].intent, first, 'no second decision in the same moment')
  // The source has no speed, acceleration or tow term to scale.
  const source = readFileSync(new URL('../src/rivals/director.js', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')
  assert.doesNotMatch(source, /\.(speed|accel\w*|tow|boost)\s*[*+\-/]?=(?!=)/)
  assert.doesNotMatch(source, /towAccel|targetSpeed|speedEase/)
})

test('intents steer v2 tactics: risk sends, conserve conserves, hold blocks', () => {
  const p = { ...cast[0], aggression: 0.8, mistake: 0 }
  const view = (over) => ({
    down: false,
    balance: 1,
    canShove: false,
    beside: [],
    ahead: null,
    behind: null,
    tow: 0,
    boost: 50,
    inside: 0,
    place: 3,
    lead: 0,
    lastLeg: false,
    toLeader: 1,
    mode: null,
    chase: null,
    hold: null,
    lateral: 0,
    ...over,
  })
  assert.equal(pick(view({ mode: 'risk' }), p), 'send')
  assert.equal(pick(view({ mode: 'conserve' }), p), 'conserve')
  assert.deepEqual(tactics.conserve(view({ mode: 'conserve' })), { tuck: true, boost: false, forks: false })
  const behind = { i: 2, gap: 6, across: 0, speed: 20, down: false, air: false }
  const hold = { ...behind, i: 3, gap: 9 }
  // Told to hold off rider 3, the rider covers 3, not the nearer rider behind.
  const v = view({ hold, behind })
  assert.equal(pick(v, p), 'block')
  assert.equal(tactics.block(v).aim.follow, 3)
  assert.equal(pick(view({ behind }), p), 'settle', 'without the intent only the leader blocks')
  // The rider to chase never replaces the nearest rider ahead: a near rider is still drafted.
  const near = { i: 1, gap: 6, across: 0, speed: 20, down: false, air: false }
  const far = { ...near, i: 4, gap: 25 }
  const drafting = view({ ahead: near, chase: far })
  assert.equal(pick(drafting, p), 'draft')
  assert.equal(tactics.draft(drafting).aim.follow, 1)
  // With nothing to draft, a chasing rider takes the faster side.
  assert.equal(pick(view({ chase: far, inside: 1 }), p), 'undercut')
  // Under rules 1 there is no tow to draft and no contact to block with.
  assert.equal(pick(view({ ahead: near, tows: false }), p), 'settle')
  assert.equal(pick(view({ hold, behind, contact: false }), p), 'settle')
})

// The inputs a tactic may set: the rider's own controls and aim, nothing of its speed.
const INPUTS = new Set(['aim', 'tuck', 'boost', 'brake', 'send', 'shove', 'reset', 'forks'])

test('no pacing term multiplies speed or acceleration', () => {
  // Every tactic, under every intent, returns only rider inputs.
  const rider = { i: 1, gap: 6, across: 1, side: 1, speed: 20, down: false, air: false, knockable: true }
  for (const mode of [null, 'conserve', 'risk'])
    for (const name of Object.keys(tactics)) {
      const out = tactics[name]({
        ...{ ahead: rider, behind: rider, beside: [rider], chase: rider, hold: rider, inside: 1 },
        ...{ lateral: 0, boost: 50, place: 1, mode },
      })
      for (const key of Object.keys(out)) assert.ok(INPUTS.has(key), `${name} sets ${key}`)
    }
  // And no pacing source writes a speed, an acceleration or a tow, or reads a speed table.
  for (const file of ['director.js', 'tactics.js', 'policy.js']) {
    const source = readFileSync(new URL('../src/rivals/' + file, import.meta.url), 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n')
    assert.doesNotMatch(source, /\.(speed|accel\w*|tow|towAccel|maxSpeed)\s*[*+\-/]?=(?!=)/, file)
    assert.doesNotMatch(source, /Object\.assign\(\s*\w*race\b/, file)
  }
})

test('a directed heat at each difficulty repeats from its seed and keeps the player', () => {
  for (const [difficulty, rules] of [...Object.keys(DIFFICULTIES).map((d) => [d, '2']), ['normal', '1']]) {
    const once = () => {
      const heat = startHeat(logan, 5, { seed: 7, rules, policy: v2, lines, difficulty })
      for (let k = 0; k < 400 / dt && !heat.done; k++) heat.update(dt, new Set(['ArrowUp']), 0)
      return heat
    }
    const a = once()
    assert.ok(a.done)
    assert.equal(a.player.id, PLAYER)
    assert.deepEqual(a.events, once().events)
    for (const r of a.riders.slice(1)) assert.ok(difficultyCast(difficulty, cast).some((p) => p.id === r.id))
  }
})

test('directed leaves entries without a persona alone, and pursuit pacing staggers the start', () => {
  const own = () => {}
  const dir = director()
  const [player, rival] = directed(
    [
      { id: 'p', drive: own },
      { id: 'r', persona: cast[0], drive: own },
    ],
    dir,
  )
  assert.equal(player.drive, own)
  assert.notEqual(rival.drive, own)
  const heat = startHeat(logan, 4, {
    seed: 3,
    rules: '2',
    policy: v2,
    lines,
    difficulty: 'normal',
    pacing: 'pursuit',
  })
  assert.equal(heat.start.type, 'pursuit')
  assert.ok(new Set(heat.riders.map((r) => r.start)).size > 1, 'riders start at different times')
  assert.equal(startHeat(logan, 4, { seed: 3, policy: v2, lines }).start.type, 'mass')
})

test('a given cast, such as a Circuit field, races as it is under the director', () => {
  // Riders outside Hard's skill range, with their own mistake rates.
  const field = cast.filter((p) => p.skill < 0.7).slice(0, 3)
  const heat = startHeat(logan, 3, {
    seed: 4,
    rules: '2',
    policy: v2,
    lines,
    difficulty: 'hard',
    cast: field,
  })
  assert.deepEqual(
    heat.riders
      .slice(1)
      .map((r) => r.id)
      .sort(),
    field.map((p) => p.id).sort(),
  )
  for (const r of heat.riders.slice(1))
    assert.equal(r.persona.mistake, cast.find((p) => p.id === r.id).mistake, 'mistake rate kept')
  for (let k = 0; k < 30 / dt; k++) heat.update(dt, new Set(['ArrowUp']), 0)
  assert.ok(
    heat.riders.slice(1).some((r) => r.intent !== undefined),
    'the director sets intents',
  )
})

test("a given cast keeps its accuracy: Normal's cap reaches only the riders the difficulty picks", () => {
  // A Circuit field (ADR 0041) with both riders Normal would cap.
  const field = cast.filter((p) => p.id === 'rider-05' || p.id === 'rider-12')
  const heat = startHeat(logan, 2, {
    seed: 4,
    rules: '2',
    policy: v2,
    lines,
    difficulty: 'normal',
    cast: field,
  })
  for (const r of heat.riders.slice(1))
    assert.equal(r.persona.accuracy, cast.find((p) => p.id === r.id).accuracy, 'accuracy kept')
  assert.ok(
    heat.riders.some((r) => r.persona?.accuracy > 0.8),
    'Rider Five still shoots at 0.97',
  )
})
