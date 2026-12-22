import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Group } from 'three'
import { unpack } from '../src/terrain.js'
import { makeCourse } from '../src/geo.js'
import { Heat, human } from '../src/heat.js'
import { Playback, ReplayTape } from '../src/replay.js'
import { writeTape, readTape } from '../src/replay/file.js'
import { replayThoughts, thoughtAt } from '../src/replay/thoughts.js'
import { reasonText } from '../src/relate/reasons.js'

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const course = makeCourse(
  unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)),
  'rising-wolf',
)
const block = [
  { label: 'Tactic', key: 'block', rel: '' },
  { label: 'Rival', key: 'player', rel: 'FEELS' },
  { label: 'Cause', key: '1:42', rel: 'BECAUSE' },
]
const surprise = [
  { label: 'Belief', key: 'ice@r13:s5:l4', rel: '' },
  { label: 'Revision', key: '11', rel: 'WAS' },
  { label: 'Revision', key: '10', rel: 'BEFORE' },
  { label: 'Seen', key: '3', rel: 'BECAUSE' },
]
const reason = (t, rider, path) => ({
  t,
  rider,
  kind: path === block ? 'block' : 'surprise',
  text: reasonText(path),
  station: 5,
  lane: 4,
  path,
})

function recording(line = null) {
  const heat = new Heat(course, [
    { id: 'player', name: 'You', drive: human },
    { id: 'a', name: 'Ada', drive() {} },
    { id: 'b', name: 'Bo', drive() {} },
  ])
  const race = heat.player.race
  const tape = new ReplayTape(race, heat)
  for (const [i, rider] of heat.riders.entries())
    Object.assign(rider.race, { phase: 'ski', x: [0, 7, 2][i], speed: 10 })
  const env = { mode: 1, seconds: 12, drift: 15 }
  heat.clock = 4
  heat.riders[2].race.line = line
  tape.record(race, 0, env)
  heat.riders[2].race.line = null
  heat.reasons = [reason(6, 'b', block), reason(10, 'b', surprise)]
  heat.intents.push(
    { tick: 540, t: 6, rider: 'b', tactic: 'block', expiry: 7, because: block },
    { tick: 630, t: 7, rider: 'b', tactic: null, reason: 'rule' },
  )
  heat.clock = 14
  tape.record(race, 10, env)
  heat.reasons.push(reason(15, 'b', block))
  heat.clock = 15
  tape.markHeat(true)
  return { tape, race, heat }
}

test('tape times, rider choice, paths and moments survive closing the heat and seeking backwards', () => {
  const { tape, race, heat } = recording()
  assert.deepEqual(
    heat.reasons.map((r) => r.t),
    [6, 10, 15],
  )
  assert.deepEqual(
    tape.reasons.map((r) => r.t),
    [2, 6],
  )
  const read = readTape(writeTape(tape), race)
  assert.deepEqual(read.reasons, tape.reasons)
  assert.deepEqual(read.intents, heat.intents)
  const moments = read.moments.filter((m) => m.type === 'reason')
  assert.deepEqual(
    moments.map((m) => [m.at, m.rider]),
    [
      [2, 'b'],
      [6, 'b'],
    ],
  )
  const view = new Playback(read)
  view.highlight(moments[1])
  assert.equal(view.pair, 'b')
  view.playing = false
  const at = (t, rider) => {
    view.seek(t)
    return thoughtAt(read, view.advance(0), view.position, rider)
  }
  assert.equal(at(9).reason, undefined)
  assert.deepEqual(at(6).reason.path, surprise)
  assert.equal(at(3).intent, null)
  assert.equal(at(2).name, 'Bo')
  assert.deepEqual(at(2).intent.because, block)
  assert.equal(at(2).reason.text, reasonText(block))
  assert.equal(at(2, 'a').name, 'Ada')
  assert.equal(at(2, 'a').reason, undefined)
  assert.equal(at(1.99).reason, undefined)
})

test('a piste lane ignored on a fork never explains a move, even when seeking past its exit', () => {
  const avoid = [
    { label: 'Tactic', key: 'settle', rel: '' },
    { label: 'Belief', key: 'ice@r13:s24:l0', rel: '' },
    { label: 'Spot', key: 'r13:s24:l0', rel: 'ABOUT' },
  ]
  const fork = course.glades.find((g) => g.type === 'shortcut')
  assert.ok(fork)
  for (const line of [fork, null]) {
    const { tape, race } = recording(line)
    tape.intents = [
      {
        tick: 1170,
        t: 13,
        rider: 'b',
        tactic: 'settle',
        reason: 'hazard',
        lane: -7.5,
        expiry: 13.3,
        because: avoid,
      },
    ]
    tape.reasons = [{ ...reason(9, 'b', avoid), kind: 'avoid', station: 24, lane: 0 }]
    const read = readTape(writeTape(tape), race)
    for (const t of [10, 9.1, 10]) {
      const pose = read.sample(t)
      assert.equal(!!pose.rivals.find((r) => r.id === 'b').line, !!line && t < 10)
      const thought = thoughtAt(read, pose, t, 'b')
      assert.equal(!!thought.reason, !line)
      assert.equal(!!thought.intent, !line && t < 9.3)
    }
    assert.deepEqual(read.intents, tape.intents)
    assert.deepEqual(read.reasons, tape.reasons)
  }
})

test('captions and decisions can each round-trip without the other log', () => {
  const { tape, race } = recording()
  const { reasons, intents } = tape
  delete tape.intents
  const captions = readTape(writeTape(tape), race)
  assert.deepEqual(captions.reasons, reasons)
  assert.deepEqual(captions.intents, [])
  delete tape.reasons
  assert.deepEqual(readTape(writeTape(tape), race).intents, [])
  tape.intents = intents
  const decisions = readTape(writeTape(tape), race)
  assert.deepEqual(decisions.intents, intents)
  assert.deepEqual(decisions.reasons, [])
})

test('Thoughts renders tape text literally, fades on tape time and removes its snow marker', () => {
  const { tape, race } = recording()
  const view = new Playback(readTape(writeTape(tape), race))
  const text = '<i>hold</i>'
  view.tape.reasons[0].text = text
  view.picker = { value: 'auto' }
  const doc = {
    createElement() {
      return {
        ownerDocument: doc,
        style: {},
        children: [],
        setAttribute() {},
        set innerHTML(_) {
          assert.fail('markup parsed')
        },
        append(el) {
          this.children.push(el)
        },
        remove() {
          this.removed = true
        },
      }
    },
  }
  const root = doc.createElement()
  const panel = replayThoughts(root, view)
  const [box] = root.children
  const [, button, card] = box.children
  const world = {
    raceObjects: new Group(),
    get race() {
      assert.fail('live race read')
    },
    get engine() {
      assert.fail('Relate read')
    },
  }
  function draw(t) {
    view.position = t
    view.state = view.tape.sample(t)
    panel.draw(world)
  }
  draw(2)
  assert.ok(card.hidden)
  button.onclick()
  draw(4.75)
  const [title, , caption] = card.children
  assert.equal(caption.textContent, text)
  assert.equal(caption.style.opacity, 0.5)
  const [mesh] = world.raceObjects.children
  assert.equal(mesh.count, 1)
  draw(5)
  assert.ok(card.hidden)
  assert.equal(mesh.visible, false)
  draw(2)
  assert.equal(title.textContent, 'Bo · block')
  assert.equal(mesh.visible, true)
  view.picker.value = 'b'
  draw(2)
  assert.equal(card.children[1].textContent, reasonText(block))
  view.picker.value = 'a'
  draw(2)
  assert.match(title.textContent, /Ada/)
  assert.equal(mesh.visible, false)
  panel.close()
  assert.equal(world.raceObjects.children.length, 0)
  assert.ok(box.removed)
})

test('seven riders with reasons every two seconds add under 200 KB to a 100 second tape', () => {
  const race = { course, items: [], flybys: [], climbs: [] }
  const riders = Array.from({ length: 7 }, (_, n) => ({ id: 'rider' + n, name: 'Rider ' + n, race }))
  const heat = { clock: 100, riders, events: [], reasons: [] }
  const tape = new ReplayTape(race, heat)
  tape.duration = 100
  for (let tick = 0; tick < 500; tick++) {
    const t = tick / 5
    for (let n = 0; n < 7; n++) {
      const rider = riders[n].id
      tape.intents.push({ tick, t, rider, tactic: 'block', expiry: t + 1 })
      if (tick % 10) continue
      const row = reason(t, rider, tick % 20 ? surprise : block)
      if (row.kind === 'surprise') {
        // Each surprise points to a different spot, revision and crash.
        row.station = tick + 5
        row.lane = n
        row.path = surprise.map((step, i) => ({
          ...step,
          key: i ? String(heat.reasons.length * 3 + i) : `ice@r13:s${row.station}:l${row.lane}`,
        }))
      }
      heat.reasons.push(row)
    }
  }
  const plain = writeTape(tape)
  assert.ok(!new TextDecoder().decode(plain).includes('"reasons"'))
  for (const it of tape.intents) it.because = block
  tape.markHeat()
  const bytes = writeTape(tape).byteLength - plain.byteLength
  assert.ok(bytes > 0 && bytes < 200000, `${bytes} added bytes`)
})
