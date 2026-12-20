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
