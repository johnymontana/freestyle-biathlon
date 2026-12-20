import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { Group } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { natureLoader } from '../src/nature.js'
import { poseClock, skier } from '../src/rider.js'
import { makeCourse } from '../src/geo.js'
import { profiles } from '../src/graphics.js'
import { grid } from './grid.js'
import { rivals, startHeat } from '../src/rivals/field.js'
import { rival } from '../src/rivals/policy.js'
import { EFFECTS_WITHIN, POOL, riderEffects } from '../src/spray.js'

// Track textures draw on a canvas; Node has none, so give them a blank one.
globalThis.document ??= {
  createElement: () => ({
    // Every call answers with the same stub, so gradients take colour stops.
    getContext: () => {
      const stub = new Proxy({}, { get: () => () => stub })
      return stub
    },
  }),
}

const bytes = await readFile(new URL('../src/assets/models/skier.glb', import.meta.url))
const { scene: source } = await natureLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  '',
)
const logan = makeCourse(grid, 'logan-pass')
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
const renderer = { domElement: { height: 800 } }
const [battery, balanced] = profiles

// Eight skiers on a straight line down -z, placed from a heat's riders. A frame records each
// rider's race state, so the same frames can be played back like a replay tape.
const rigs = Array.from({ length: 8 }, () => skier(null, clone(source)))
function record(seconds, n = 8) {
  const h = startHeat(logan, n - 1, { seed: 5, policy: rival, lines })
  const frames = []
  for (let t = 0; t < seconds; t += 1 / 60) {
    h.update(1 / 60, new Set(['ArrowUp']), 0)
    frames.push({
      t,
      races: [h.player, ...rivals(h)].map(({ race }) => ({
        ...race,
        speed: race.speed,
        contact: race.contact && { ...race.contact },
      })),
    })
  }
  return frames
}
function riders(frame, near = () => true) {
  const lead = frame.races[0]
  return frame.races.map((race, i) => {
    const { root, sides, pose } = rigs[i]
    root.position.set(race.x, 0, -race.d)
    root.rotation.set(0, 0, 0)
    root.visible = true
    return {
      key: i ? 'rider-' + i : 'player',
      player: i === 0,
      race,
      pose: pose(race, poseClock(race), null),
      root,
      sides,
      distance: near(i) ? Math.abs(race.d - lead.d) : EFFECTS_WITHIN + 1,
    }
  })
}
// cutAt: the index of a frame played as a seek.
function play(frames, limit, each = () => {}, near, cutAt = 0) {
  const parent = new Group()
  const fx = riderEffects(parent)
  frames.forEach((f, i) => {
    fx.update(riders(f, near), f.t, renderer, limit, i === 0 || i === cutAt)
    each(fx, parent, f)
  })
  return { fx, parent }
}
const frames = record(12)

test('a full field of effects draws in four objects, as the player alone did', () => {
  const { parent } = play(frames.slice(600, 640), balanced.spray)
  assert.equal(parent.children.length, 4)
  assert.equal(parent.children.filter((c) => c.isPoints).length, 1)
  assert.equal(parent.children.filter((c) => c.isInstancedMesh).length, 1)
})

test('Battery saver never holds more than 1,400 specks, and the pool never more than its size', () => {
  assert.equal(battery.spray, 1400)
  let most = 0
  play(frames.slice(300), battery.spray, (fx) => (most = Math.max(most, fx.live)))
  assert.ok(most > 0 && most <= 1400, `${most} specks`)
  for (const p of profiles) assert.ok(p.spray <= POOL, p.name)
})

// The live specks of a frame as sorted rows of position and state, wherever they sit in the pool.
function specks(parent) {
  const points = parent.children.find((c) => c.isPoints)
  const { position, flake } = points.geometry.attributes
  const rows = []
  for (let i = 0; i < Math.min(points.geometry.drawRange.count, position.count); i++)
    if (flake.getY(i) > 0)
      rows.push([position.getX(i), position.getY(i), position.getZ(i), flake.getX(i)].join())
  return rows.sort()
}

test('rivals past EFFECTS_WITHIN throw no snow, and rivals within it do', () => {
  const clip = frames.slice(200, 340)
  const counts = (near) => {
    const seen = []
    play(clip, balanced.spray, (fx) => seen.push(fx.live), near)
    return seen
  }
  const alone = counts((i) => i === 0)
  const playerOnly = []
  const fx = riderEffects(new Group())
  for (const f of clip) {
    fx.update(riders(f).slice(0, 1), f.t, renderer, balanced.spray, f === clip[0])
    playerOnly.push(fx.live)
  }
  assert.deepEqual(alone, playerOnly)
  const field = counts()
  assert.ok(Math.max(...alone) > 0)
  assert.ok(Math.max(...field) > Math.max(...alone), `${Math.max(...field)} with the field`)
})

test('the same frames give the same spray, as a replay does, including after a seek', () => {
  const clip = frames.slice(200, 340)
  const a = play(clip, balanced.spray)
  const b = play(clip, balanced.spray)
  assert.ok(a.fx.live > 0)
  assert.deepEqual(specks(a.parent), specks(b.parent))
  // A seek clears old spray, so a moment looks the same however it is reached.
  const seek = clip.slice(60)
  const c = play([...clip.slice(0, 90), ...seek], balanced.spray, () => {}, undefined, 90)
  const d = play(seek, balanced.spray)
  assert.deepEqual(specks(c.parent), specks(d.parent))
})

test('a landing bursts once, even when the tape rebuilds its impact every frame', () => {
  const clip = frames.slice(240, 250)
  // Live: one impact object a rider, ageing. Tape: a fresh object every frame.
  const shared = clip[0].races.map(() => ({ t: 0, speed: 15, side: 0 }))
  const steadyFrames = clip.map((f) => ({
    ...f,
    races: f.races.map((r, i) => ({ ...r, impact: shared[i] })),
  }))
  const fresh = clip.map((f, k) => ({
    ...f,
    races: f.races.map((r) => ({ ...r, impact: { t: 0.01 * k, speed: 15, side: 0 } })),
  }))
  let steady = 0
  play(steadyFrames, balanced.spray, (fx, parent, f) => {
    steady = fx.live
    for (const s of shared) s.t = 0.01 * (steadyFrames.indexOf(f) + 1)
  })
  let taped = 0
  play(fresh, balanced.spray, (fx) => (taped = fx.live))
  assert.ok(steady > 0)
  assert.equal(taped, steady)
})

test('the particle loop stops once the spray has died, and Battery saver draws 1,400 points', () => {
  const moving = frames.slice(240, 280)
  const still = frames.slice(280, 400).map((f) => ({ ...f, races: f.races.map((r) => ({ ...r, speed: 0 })) }))
  let most = 0
  const { fx, parent } = play([...moving, ...still], battery.spray, (fx) => (most = Math.max(most, fx.live)))
  assert.ok(most > 0)
  assert.equal(fx.live, 0)
  const points = parent.children.find((c) => c.isPoints)
  assert.equal(points.visible, false)
  assert.equal(points.geometry.drawRange.count, 1400)
})

test('effects for a player and seven rivals take under 1 ms a frame on average', () => {
  const clip = frames.slice(300, 600)
  const parent = new Group()
  const fx = riderEffects(parent)
  const prepared = clip.map((f) => riders(f))
  let spent = 0
  prepared.forEach((list, i) => {
    const start = performance.now()
    fx.update(list, clip[i].t, renderer, balanced.spray, i === 0)
    spent += performance.now() - start
  })
  const mean = spent / clip.length
  console.log('effects ms a frame:', mean.toFixed(3), 'specks:', fx.live)
  assert.ok(mean < 1, `${mean.toFixed(3)} ms`)
})
