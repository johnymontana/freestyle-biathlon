import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Announcer, snowMix } from '../src/radio.js'
import { moves } from '../src/freestyle.js'

const load = (name) => readFileSync(new URL('../src/assets/audio/' + name, import.meta.url))
const bank = JSON.parse(load('booth.json'))

test('audio banks contain separate, ordered cue points and a voice for every trick', () => {
  for (const file of ['booth', 'slope']) {
    let end = 0
    for (const [offset, length] of Object.values(JSON.parse(load(file + '.json')))) {
      assert.ok(offset >= end && length > 0.1)
      end = offset + length
    }
    // The banks are encoded at constant bit rate with short guard intervals.
    const seconds = (load(file + '.mp3').length * 8) / (file === 'booth' ? 96000 : 128000)
    assert.ok(seconds > end && seconds < end + 0.5)
  }
  for (const type in moves) {
    const dj = new Announcer()
    const air = { rot: [{ type }] }
    assert.equal(dj.cue('trick', { air }, 0, bank), type)
    assert.equal(dj.cue('trick', { air }, 6, bank), undefined)
  }
})

test('carving pans and loads the edges, braking digs in, snow stops in flight', () => {
  const ski = { speed: 25, turn: 0, v: 0, bend: 0, braking: 0, edgeChange: 0 }
  const straight = snowMix(ski)
  assert.equal(straight.edge, 0)
  assert.ok(straight.snow > 0)
  assert.ok(snowMix({ ...ski, boosting: true }).wind > straight.wind)
  assert.ok(snowMix({ ...ski, line: {} }).powder > straight.powder)
  assert.ok(snowMix({ ...ski, braking: 1 }).edge > 0.6)
  for (const side of [-1, 1]) {
    const edge = snowMix({ ...ski, turn: side })
    assert.equal(edge.carve, side)
    assert.ok(edge.edge > 0.4)
    const air = snowMix({ ...ski, turn: side, air: { t: 1.5, duration: 3, height: 12, forward: 25 } })
    assert.equal(air.snow + air.edge + air.powder, 0)
    assert.ok(air.wind > straight.wind)
  }
})

test('announcer leaves room between lines and gives big moments priority', () => {
  const dj = new Announcer()
  const trick = { air: { rot: [{ type: 'cork' }] } }
  assert.equal(dj.cue('trick', trick, 0, bank), 'cork')
  assert.equal(dj.cue('fork', {}, 0.2, bank), undefined)
  const next = bank.cork[1] + 0.1
  assert.equal(dj.cue('bigAir', {}, next, bank), undefined)
  const key = dj.cue('rush', { impact: { tricks: 3 } }, next, bank)
  assert.ok(['rush', 'triple', 'fire'].includes(key))
  assert.equal(dj.cue('boost', { rush: 3.6 }, next + 0.1, bank), undefined)
  dj.reset()
  assert.equal(dj.cue('trick', trick, 0, bank), 'cork')
  assert.equal(dj.cue('sweep', { ammo: 1 }, 4, bank), 'sweep')
  assert.equal(dj.cue('sweep', { ammo: 3 }, 7, bank), 'five')
  assert.equal(dj.cue('score', { streak: 4 }, 10, bank), undefined)
  assert.equal(dj.cue('score', { streak: 5 }, 10, bank), 'gates')
  // Under rules 2 the magazine holds five, so a clean sweep leaves none and two misses are no sweep.
  const two = new Announcer()
  assert.equal(two.cue('sweep', { ammo: 3, ruleset: { ammo: 5 } }, 4, bank), 'sweep')
  assert.equal(two.cue('sweep', { ammo: 0, ruleset: { ammo: 5 } }, 7, bank), 'five')
})

// Positional audio (#178).
import * as T from 'three'
import { makeCourse } from '../src/geo.js'
import { rival } from '../src/rivals/policy.js'
import { rivals, startHeat } from '../src/rivals/field.js'
import { FieldSound, seekEvents } from '../src/audio/field.js'
import { rivalCue } from '../src/audio/cues.js'
import {
  FADE,
  LOOPS,
  NEAR,
  RANGE,
  VOICES,
  VoicePool,
  WIDTH,
  hear,
  heard,
  listenFrom,
  listener,
  nearest,
  point,
  pointOn,
} from '../src/audio/space.js'
import { grid } from './grid.js'

const logan = makeCourse(grid, 'logan-pass')
const slopeSheet = JSON.parse(load('slope.json'))

test('an emitter fades and closes its filter with distance and pans by bearing', () => {
  const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }
  let last = { gain: Infinity, cutoff: Infinity }
  for (const m of [0, 3, NEAR, 10, 25, 60, FADE, 150, RANGE - 1]) {
    const h = hear(ear, { x: 0, y: 0, z: -m }, heard())
    assert.ok(h.gain <= last.gain && h.cutoff <= last.cutoff, `monotonic at ${m} m`)
    assert.ok(Math.abs(h.pan) < 1e-9, 'straight ahead is centred')
    last = h
  }
  assert.equal(hear(ear, { x: 0, y: 0, z: -NEAR }, heard()).gain, 1)
  assert.ok(Math.abs(hear(ear, { x: 0, y: 0, z: -60 }, heard()).gain - NEAR / 60) < 1e-9)
  assert.equal(hear(ear, { x: 0, y: 0, z: -RANGE }, heard()).gain, 0)
  assert.ok(Math.abs(hear(ear, { x: 30, y: 0, z: 0 }, heard()).pan - WIDTH) < 1e-9)
  assert.ok(Math.abs(hear(ear, { x: -30, y: 0, z: 0 }, heard()).pan + WIDTH) < 1e-9)
  const quarter = hear(ear, { x: 20, y: 0, z: -20 }, heard()).pan
  assert.ok(quarter > 0.5 && quarter < WIDTH)
})

test('the listener follows a three.js camera and rider points sit where the world draws them', () => {
  const camera = new T.PerspectiveCamera()
  camera.position.set(5, 2, 9)
  camera.lookAt(5 + 1, 2, 9)
  camera.updateMatrixWorld()
  const ear = listenFrom(camera.matrixWorld.elements, listener())
  assert.deepEqual([ear.x, ear.y, ear.z], [5, 2, 9])
  // Looking east, the right hand points south (+z).
  assert.ok(Math.abs(ear.rx) < 1e-9 && Math.abs(ear.rz - 1) < 1e-9)
  for (const [d, lateral] of [
    [0, 0],
    [431.3, 3],
    [1200.8, -6.5],
  ]) {
    const p = logan.at(d)
    const q = pointOn(logan, d, lateral, point())
    assert.ok(Math.hypot(q.x - (p.x - p.dz * lateral), q.z - (p.z + p.dx * lateral)) < 1e-9)
    assert.ok(Math.abs(q.y - p.y) < 1e-9)
  }
})

test('voices are capped, the nearest steal from the farthest and ended voices are free', () => {
  const pool = new VoicePool(VOICES)
  for (let i = 0; i < VOICES; i++) assert.equal(pool.claim(10 + i, 0, 1), i)
  assert.equal(pool.busy(0), VOICES)
  assert.equal(pool.claim(50, 0, 1), -1, 'a farther sound is dropped')
  assert.equal(pool.claim(5, 0, 1), VOICES - 1, 'a nearer sound takes the farthest voice')
  assert.equal(pool.claim(15.5, 0, 1), VOICES - 2)
  assert.equal(pool.busy(0.5), VOICES)
  assert.equal(pool.claim(100, 1, 2), 0, 'an ended voice is free whatever the distance')
  const order = new Int8Array(LOOPS)
  nearest(Float64Array.from([40, Infinity, 3, 90, 12, 500]), 6, LOOPS, order)
  assert.deepEqual([...order], [2, 4, 0])
  nearest(Float64Array.from([Infinity, 7]), 2, LOOPS, order)
  assert.deepEqual([...order], [1, -1, -1])
})

// A Web Audio stand-in that counts the nodes made.
function fakeContext() {
  const made = { count: 0 }
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {} })
  const node = (extra = {}) => {
    made.count++
    return { connect: (to) => to, disconnect() {}, ...extra }
  }
  return {
    made,
    currentTime: 0,
    createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createStereoPanner: () => node({ pan: param() }),
    createGain: () => node({ gain: param() }),
    createBufferSource: () => node({ playbackRate: param(), start() {}, stop() {} }),
  }
}

const near = (d, x = 0) => ({ d, lateral: x, x, speed: 20, phase: 'ski', air: null, down: null })

test('the field builds nothing alone, then a fixed set of emitters, and holds the voice limit', () => {
  const ctx = fakeContext()
  const field = new FieldSound(ctx, {}, slopeSheet)
  field.buffer = {}
  const camera = new T.PerspectiveCamera()
  const p = logan.at(400)
  camera.position.set(p.x, p.y + 2, p.z)
  camera.lookAt(p.x + p.dx, p.y + 2, p.z + p.dz)
  camera.updateMatrixWorld()
  field.listen(camera)
  // Without rivals the mix is unchanged: no node is made.
  for (let k = 0; k < 10; k++) field.update(logan, [], true)
  assert.equal(ctx.made.count, 0)
  const states = [near(402, 2), near(380, -3), near(420), near(500, 4), near(395, 1)]
  field.update(logan, states, true)
  const built = ctx.made.count
  assert.equal(built, (VOICES + LOOPS) * 3 + LOOPS)
  // The per-frame update makes no nodes.
  for (let k = 0; k < 200; k++) field.update(logan, states, true)
  assert.equal(ctx.made.count, built)
  assert.deepEqual([...field.pick], [0, 4, 2])
  // Thirty events at once play at most VOICES sounds; each makes only its buffer source.
  let played = 0
  for (let k = 0; k < 30; k++) {
    const before = ctx.made.count
    field.play(logan, { seq: k, kind: 'land', d: 400 + k, ax: 0, speed: 15 })
    played += ctx.made.count - before
  }
  assert.equal(played, VOICES, 'farther events are dropped once every voice is busy')
  assert.equal(field.pool.busy(0), VOICES)
  const before = ctx.made.count
  assert.equal(field.shot('land', 1, 1), -1)
  field.play(logan, { seq: 99, kind: 'land', d: 400, ax: 0, speed: 15 })
  assert.equal(ctx.made.count, before + 1, 'a nearer event steals a voice')
})

test('replay plays recorded rival events as playback passes them and skips them on a seek', () => {
  const ctx = fakeContext()
  const field = new FieldSound(ctx, {}, slopeSheet)
  field.buffer = {}
  const events = [1, 2, 3, 4].map((t) => ({ t, event: { seq: t, kind: 'jump', d: 10, ax: 0, speed: 10 } }))
  const shots = []
  field.shot = (name) => shots.push(name)
  assert.equal(seekEvents(events, 2.5), 2)
  field.replay(logan, events, 0.9, true)
  field.replay(logan, events, 1.2, true)
  field.replay(logan, events, 1.6, true)
  assert.equal(shots.length, 1)
  field.replay(logan, events, 3.9, true) // a seek
  assert.equal(shots.length, 1)
  field.replay(logan, events, 4.1, true)
  assert.equal(shots.length, 2)
  field.replay(logan, events, 1.5, false)
  field.replay(logan, events, 1.5, true)
  field.replay(logan, events, 1.8, true)
  field.replay(logan, events, 2.2, true)
  assert.equal(shots.length, 3)
})

test('a seeded heat produces the same rival sound events each run', () => {
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
  const record = () => {
    const out = []
    const hearRival = (rider, event) => {
      if (rider === heat.player) return
      const cue = rivalCue(event)
      if (cue) out.push([event.rider, event.kind, cue.cue, cue.volume, cue.rate, event.d, event.ax].join())
    }
    const heat = startHeat(logan, 3, { seed: 11, policy: rival, lines, hear: hearRival })
    for (let k = 0; k < 90 * 90; k++) heat.update(1 / 90, new Set(['ArrowUp']), 0)
    assert.equal(rivals(heat).length, 3)
    return out
  }
  const first = record()
  assert.ok(first.length > 10, `${first.length} rival sounds`)
  assert.deepEqual(record(), first)
  for (const kind of [
    'jump',
    'trick',
    'land',
    'rush',
    'boost',
    'fall',
    'bump',
    'hit',
    'miss',
    'shove',
    'knockdown',
  ]) {
    const { cue, then } = rivalCue({ kind, seq: 3, speed: 12 })
    assert.ok(cue in slopeSheet && (!then || then in slopeSheet), `${kind} plays a cue in the slope bank`)
  }
  // A rules 2 shot is heard once, through the Race's hit or miss.
  assert.equal(rivalCue({ kind: 'shot', seq: 1 }), null)
})

test('the rival set is in the slope bank, and nearby rivals scrape and whoosh past', () => {
  for (const cue of ['carve', 'scrape', 'thud', 'surge', 'whoosh', 'fall', 'shove', 'rifle', 'ring'])
    assert.ok(slopeSheet[cue]?.[1] > 0.3, cue)
  const ctx = fakeContext()
  const field = new FieldSound(ctx, {}, slopeSheet)
  field.buffer = {}
  const played = []
  const shot = field.shot.bind(field)
  field.shot = (name, ...rest) => (played.push(name), shot(name, ...rest))
  const p = logan.at(600)
  field.ear = { x: p.x, y: p.y + 2, z: p.z, rx: -p.dz, rz: p.dx }
  // Shaped like a replayed player state: x and line, no lateral getter.
  const self = { d: 600, x: 0, line: null, speed: 14, phase: 'ski', air: null }
  const rival = { ...near(620, 1.5), speed: 21, edgeChange: 0, braking: 0 }
  const run = () => field.update(logan, [rival], true, self)
  run()
  assert.deepEqual(played, [])
  rival.d = 601
  run()
  assert.deepEqual(played, ['whoosh'])
  rival.d = 600.5
  run()
  assert.deepEqual(played, ['whoosh'], 'once per approach')
  rival.speed = 16
  rival.d = 590
  run()
  rival.d = 599
  run()
  assert.deepEqual(played, ['whoosh'], 'not at a small speed difference')
  rival.braking = 1
  run()
  run()
  assert.deepEqual(played, ['whoosh', 'scrape'], 'one scrape until the cooldown ends')
  ctx.currentTime = 1
  run()
  assert.deepEqual(played, ['whoosh', 'scrape', 'scrape'])
})
