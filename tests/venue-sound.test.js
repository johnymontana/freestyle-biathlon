import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { makeCourse } from '../src/geo.js'
import { Venue, venuePoints } from '../src/audio/venue.js'
import { placements } from '../src/venue.js'
import { audible, uiCue, uiLevels } from '../src/audio/ui.js'
import { grid } from './grid.js'

// Venue, crowd and interface sound (#183).
const logan = makeCourse(grid, 'logan-pass')
const sheet = JSON.parse(readFileSync(new URL('../src/assets/audio/slope.json', import.meta.url)))

// A Web Audio stand-in that records where every node connects.
function fakeContext() {
  const made = []
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {} })
  const node = (kind, extra = {}) => {
    const n = { kind, to: null, connect: (to) => ((n.to = to), to), disconnect() {}, ...extra }
    made.push(n)
    return n
  }
  return {
    made,
    state: 'running',
    currentTime: 0,
    createBiquadFilter: () => node('filter', { frequency: param() }),
    createStereoPanner: () => node('panner', { pan: param() }),
    createGain: () => node('gain', { gain: param() }),
    createBufferSource: () => node('source', { start() {}, stop() {} }),
  }
}

// Follows connections from a node to where they end.
const sink = (n) => (n.to && n.to.kind ? sink(n.to) : n.to)

function cameraAt(d) {
  const camera = new T.PerspectiveCamera()
  const p = logan.at(d)
  camera.position.set(p.x, p.y + 2, p.z)
  camera.lookAt(p.x + p.dx, p.y + 2, p.z + p.dz)
  camera.updateMatrixWorld()
  return camera
}

test('the new venue and interface cues are in the slope bank', () => {
  for (const cue of [
    'crowd',
    'cheer',
    'beep',
    'horn',
    'clack',
    'podium',
    'medal',
    'move',
    'select',
    'back',
    'flip',
  ])
    assert.ok(sheet[cue]?.[1] > 0.05, cue)
  assert.deepEqual(Object.keys(uiLevels), ['move', 'select', 'back', 'flip'])
})

test('the crowd stands at the start, each range and the finish, and swells once each', () => {
  const points = venuePoints(logan)
  // The start and finish stands are the venue kit's crowd cards (#168), one point a side.
  const cards = placements(logan)
    .flatMap((s) => s.items)
    .filter((item) => item.piece === 'CrowdCard')
  assert.equal(points.filter((p) => p.kind !== 'range').length, cards.length)
  for (const card of cards) assert.ok(points.some((p) => p.d === card.d && p.lateral === card.x))
  assert.deepEqual([...new Set(points.map((p) => p.kind))], ['start', 'range', 'finish'])
  assert.deepEqual(
    points.filter((p) => p.kind === 'range').map((p) => p.d),
    logan.ranges,
  )
  const ctx = fakeContext()
  const effects = { kind: null, name: 'effects' }
  const venue = new Venue(ctx, effects, sheet)
  venue.buffer = {}
  venue.setCourse(logan)
  venue.update(cameraAt(10), true)
  const built = ctx.made.length
  // Every chain ends in the effects bus, so muting that bus silences the crowd.
  for (const n of ctx.made) assert.equal(sink(n), effects)
  for (let k = 0; k < 100; k++) venue.update(cameraAt(10 + k), true)
  assert.equal(ctx.made.length, built, 'the per-frame update makes no nodes')
  assert.equal(venue.event('go', 0), true)
  assert.equal(venue.event('go', 0), false, 'once a race')
  // Far from the camera the swell is spent but not heard.
  assert.equal(venue.event('range', logan.ranges[0] + 20), false)
  assert.equal(venue.event('range', logan.ranges[0] + 30), false, 'spent while unheard')
  venue.update(cameraAt(logan.ranges[1] - 10), true)
  assert.equal(venue.event('range', logan.ranges[1] + 20), true)
  assert.equal(venue.event('range', logan.ranges[1] + 25), false)
  assert.equal(venue.event('range', logan.ranges[0] - 200), false, 'only near a range')
  assert.equal(venue.event('jump', 400), false)
  venue.reset()
  venue.update(cameraAt(10), true)
  assert.equal(venue.event('go', 0), true, 'a new race swells again')
  for (const n of ctx.made) assert.equal(sink(n), effects)
})

test('interface sounds wait for a gesture and tell back from select', () => {
  assert.equal(audible(null), false)
  assert.equal(audible({ state: 'suspended' }), false)
  assert.equal(audible({ state: 'running' }), true)
  const button = (label, text = '') => ({ getAttribute: () => label, textContent: text })
  assert.equal(uiCue(button('Close')), 'back')
  assert.equal(uiCue(button('Exit replay (Esc)')), 'back')
  assert.equal(uiCue(button(null, 'Main menu')), 'back')
  assert.equal(uiCue(button(null, 'Quick Run')), 'select')
  assert.equal(uiCue(button('Play or pause music')), 'select')
})
