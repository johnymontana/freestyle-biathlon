import test from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { Box3, Group, PerspectiveCamera } from 'three'
import { makeCourse } from '../src/geo.js'
import { descents } from '../src/descents.js'
import { PIECES, SHADOW_WITHIN, placements, venue, venuePieces } from '../src/venue.js'
import {
  BANK_WIDTH,
  LANE_BANK,
  MAX_FIELD,
  POST_X,
  SHELTER_INNER,
  TARGET_RADIUS,
  laneOf,
  laneTargetX,
  rangeLanes,
  shelterWidth,
} from '../src/range-bank.js'
import { lanes as seededLanes } from '../src/heat.js'
import { MAX_RIVALS } from '../src/rivals/field.js'
import { MAX_RIVALS as TRIAL_RIVALS } from '../src/frame-trial-heat.js'
import { grid } from './grid.js'
import { library } from './nature.js'

const GLB = new URL('../src/assets/models/venue.glb', import.meta.url)
const scene = await library('venue')
const pieces = venuePieces(scene)
const courses = descents.map(({ id }) => makeCourse(grid, id))

test('venue.glb carries every piece in one shared material and stays under 600 KB', () => {
  assert.ok(statSync(GLB).size < 600 * 1024)
  const materials = new Set(Object.values(pieces).map((p) => p.material))
  assert.equal(materials.size, 1)
  for (const name of PIECES) {
    const box = new Box3().setFromBufferAttribute(pieces[name].geometry.attributes.position)
    // Every piece but the pictograms, which hang on the fork sign, stands on the snow at its
    // placement point; the finish arch spans the piste and the rest are smaller.
    if (!name.startsWith('Sign')) assert.ok(Math.abs(box.min.y) < 0.05, name)
    assert.ok(box.max.x - box.min.x < 25 && box.max.y < 9, name)
  }
})

test('every course has a start, its ranges, its forks and a finish', () => {
  for (const course of courses) {
    const names = placements(course, 8).map((s) => s.name)
    assert.equal(names[0], 'start')
    assert.equal(names.at(-1), 'finish')
    assert.equal(names.filter((n) => n.startsWith('range')).length, course.ranges.length)
    assert.equal(names.filter((n) => n.startsWith('fork')).length, course.glades.length)
  }
})

test('start gates and range mats follow the field, one per lane', () => {
  const course = courses[0]
  for (const field of [1, 4, 8]) {
    const sites = placements(course, field)
    const count = (site, piece) => site.items.filter((i) => i.piece === piece).length
    assert.equal(count(sites[0], 'StartGate'), field)
    for (const s of sites.filter((s) => s.name.startsWith('range'))) assert.equal(count(s, 'RangeMat'), field)
  }
})

// The issue's start budget: under 40 draw calls at any camera, counting the colour pass for every
// site at once and a shadow pass for every site near enough to the camera to cast.
test('the venue adds under 40 draw calls at any camera on every course', () => {
  for (const course of courses) {
    const parent = new Group()
    const kit = venue(parent, course, () => null, pieces)
    kit.setField(8)
    const meshes = kit.sites.flatMap((s) => s.meshes)
    let worst = 0
    const camera = new PerspectiveCamera()
    for (let d = -20; d <= course.length + 40; d += 5) {
      const p = course.at(Math.min(Math.max(d, 0), course.length))
      camera.position.set(p.x, p.y + 3, p.z)
      kit.update(camera)
      worst = Math.max(worst, meshes.length + meshes.filter((m) => m.castShadow).length)
    }
    assert.ok(worst < 40, `${course.id}: ${worst} draw calls`)
    // Sites far from the camera never cast.
    camera.position.set(1e6, 0, 1e6)
    kit.update(camera)
    assert.ok(meshes.every((m) => !m.castShadow))
    for (const s of kit.sites) assert.ok(s.centre.distanceTo(camera.position) > SHADOW_WITHIN)
    kit.dispose()
    assert.equal(parent.children.length, 0)
  }
})

test('the target shelter reaches the ground under a falling bank', () => {
  for (const course of courses)
    for (const s of placements(course).filter((s) => s.name.startsWith('range'))) {
      const shelter = s.items.find((i) => i.piece === 'TargetShelter')
      assert.ok(shelter.stretch >= 1 && shelter.height <= course.at(s.d).y + 1e-9)
    }
})

test('under lanes each range bank stands on its rider mat, between its neighbours and inside the frame', () => {
  const course = courses[0]
  // The banks are laid out for the largest field a heat can have.
  assert.equal(MAX_FIELD, MAX_RIVALS + 1)
  assert.equal(MAX_FIELD, TRIAL_RIVALS + 1)
  for (let field = 1; field <= MAX_FIELD; field++) {
    const lanes = rangeLanes(field)
    assert.equal(lanes.length, field)
    // Every heat's seeded lanes are the same offsets in another order, so the mats and banks
    // laid out from rangeLanes stand under every rider whatever the seed.
    for (const seed of [0, 1, 2, 7, 13, 99, 2026])
      assert.deepEqual(
        seededLanes(field, seed).toSorted((a, b) => a - b),
        lanes,
        `field ${field} seed ${seed}`,
      )
    for (const laned of [false, true])
      for (const s of placements(course, field, false, false, laned).filter((s) =>
        s.name.startsWith('range'),
      )) {
        const mats = s.items.filter((i) => i.piece === 'RangeMat').map((i) => i.x)
        assert.deepEqual(mats, lanes)
        // Only rules with lanes widen the shelter; a rules 1 heat keeps its one bank's width.
        const shelter = s.items.find((i) => i.piece === 'TargetShelter')
        assert.equal(shelter.across, laned ? shelterWidth(field) : 1, `field ${field} lanes ${laned}`)
      }
    const half = (BANK_WIDTH / 2) * LANE_BANK
    for (let l = 1; l < lanes.length; l++) assert.ok(lanes[l] - half > lanes[l - 1] + half, `field ${field}`)
    for (const x of lanes) {
      // The outermost target stays on its bank, and the bank inside the frame and the shelter's
      // side boards.
      assert.ok(Math.abs(laneTargetX(x, 4) - x) + TARGET_RADIUS * LANE_BANK <= half)
      assert.ok(Math.abs(x) + half < POST_X)
      if (field > 1) assert.ok(Math.abs(x) + half < SHELTER_INNER * shelterWidth(field))
      assert.equal(laneOf(lanes, x + 0.4), x)
    }
  }
  // Alone the shelter keeps its rules 1 width.
  assert.equal(shelterWidth(1), 1)
})
