// What the rivals told the player at the start gate, in words (#455): src/relate/tips.js.
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { setUnits } from '../src/carto/units.js'
import { makeCourse } from '../src/geo.js'
import { MOST, tipLines } from '../src/relate/tips.js'
import { cast } from '../src/rivals/personas.js'
import { grid } from './grid.js'

const course = makeCourse(grid, 'rising-wolf')
const riders = [
  { id: 'player', name: 'You' },
  ...cast.slice(0, 7).map((persona) => ({ id: persona.id, name: persona.name, persona })),
]
const ids = cast.slice(0, 7).map((p) => p.id)
const names = cast.slice(0, 7).map((p) => p.short)
const row = (station, lane, tellers, kind = 'ice') => ({
  kind,
  spot: 'r13:s' + station + ':l' + lane,
  station,
  lane,
  tellers: tellers.map((i) => ids[i]),
})
const lines = (...rows) => tipLines(rows, { course, riders })
const texts = (...rows) => lines(...rows).map((l) => l.text)
// The first lattice lane of a fork: nine on the piste, then five for each fork.
const fork = (type) => 9 + 5 * course.glades.findIndex((g) => g.type === type)

afterEach(() => setUnits('metric'))

test('a line says what is where on the piste and who told it', () => {
  assert.deepEqual(lines(row(50, 0, [0])), [
    {
      text: `Ice on the left at 500 m: ${names[0]}`,
      kind: 'ice',
      fork: null,
      d: 500,
      spots: ['r13:s50:l0'],
      tellers: [ids[0]],
    },
  ])
  assert.deepEqual(texts(row(50, 4, [0])), [`Ice in the middle at 500 m: ${names[0]}`])
  assert.deepEqual(texts(row(50, 8, [0])), [`Ice on the right at 500 m: ${names[0]}`])
  assert.deepEqual(texts(row(50, 8, [0], 'well')), [`Tree well on the right at 500 m: ${names[0]}`])
  assert.deepEqual(texts(row(50, 7, [0], 'well'), row(51, 8, [1], 'well')), [
    `Tree wells on the right at 500 m: ${names[0]} and ${names[1]}`,
  ])
})

test('a line for a shortcut names it', () => {
  const lane = fork('shortcut')
  const { name } = course.glades.find((g) => g.type === 'shortcut')
  assert.deepEqual(texts(row(22, lane + 1, [0])), [`Ice in the ${name} shortcut at 220 m: ${names[0]}`])
})

test('three tellers are named, and more are two and a count, in the order of the line-up', () => {
  const who = (...tellers) => texts(row(50, 4, tellers))[0].split(': ')[1]
  assert.equal(who(1, 0), `${names[0]} and ${names[1]}`)
  assert.equal(who(2, 0, 1), `${names[0]}, ${names[1]} and ${names[2]}`)
  assert.equal(who(3, 2, 1, 0), `${names[0]}, ${names[1]} and 2 others`)
  assert.equal(who(0, 1, 2, 3, 4, 5, 6), `${names[0]}, ${names[1]} and 5 others`)
})

test('spots that are one place to the player are one line, from its start, with each teller once', () => {
  const lane = fork('shortcut')
  const [line, ...more] = lines(row(22, lane, [0, 1]), row(24, lane + 3, [1, 2]), row(26, lane + 1, [0]))
  assert.deepEqual(more, [])
  assert.equal(line.d, 220)
  assert.deepEqual(line.tellers, ids.slice(0, 3))
  assert.equal(line.spots.length, 3)
  // The middle place joins two that are far apart, whatever the order.
  assert.equal(lines(row(22, lane, [0]), row(26, lane, [1]), row(24, lane, [2])).length, 1)
  assert.equal(lines(row(50, 4, [0]), row(54, 4, [1]), row(52, 4, [2])).length, 1)
  // Too far along, too far across the piste, another kind, and a shortcut beside the piste.
  assert.equal(lines(row(22, lane, [0]), row(26, lane, [1])).length, 2)
  assert.equal(lines(row(50, 4, [0]), row(53, 4, [1])).length, 2)
  assert.equal(lines(row(50, 1, [0]), row(50, 4, [1])).length, 2)
  assert.equal(lines(row(50, 1, [0]), row(50, 1, [1], 'well')).length, 2)
  assert.equal(lines(row(22, 8, [0]), row(22, 9, [1])).length, 2)
})

test('nobody is quoted for a side of the piste that they did not name', () => {
  // Numa Woods with a liar: three say the middle, and one of the same ice that it is on the right.
  assert.deepEqual(texts(row(102, 7, [1]), row(102, 5, [0]), row(103, 5, [2]), row(104, 4, [3])), [
    `Ice in the middle at 1.02 km: ${names[0]}, ${names[2]} and ${names[3]}`,
    `Ice on the right at 1.02 km: ${names[1]}`,
  ])
  // A row of spots, each beside the next, from the left to the right.
  const row9 = lines(...Array.from({ length: 9 }, (_, lane) => row(50 + (lane % 2), lane, [lane % 7])))
  assert.deepEqual(
    row9.map((l) => [l.text.split(' at ')[0], l.spots.length]),
    [
      ['Ice on the left', 3],
      ['Ice in the middle', 3],
      ['Ice on the right', 3],
    ],
  )
})

test('at most three lines: most tellers first, then the nearest', () => {
  assert.equal(MOST, 3)
  const got = lines(row(90, 4, [0]), row(70, 4, [1, 2]), row(50, 4, [3]), row(80, 4, [4, 5]))
  assert.deepEqual(
    got.map((l) => l.d),
    [700, 800, 500],
  )
  assert.deepEqual(lines(), [])
})

test('distances are in the units of the player', () => {
  assert.match(texts(row(122, 4, [0]))[0], /at 1\.22 km:/)
  assert.match(texts(row(100, 4, [0]))[0], /at 1\.00 km:/)
  setUnits('us')
  assert.match(texts(row(22, 4, [0]))[0], /at 720 ft:/)
  assert.match(texts(row(122, 4, [0]))[0], /at 0\.76 mi:/)
})
