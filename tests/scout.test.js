// The 3D views and the map (#294): gazetteer names by class for the scout, the
// race skyline and the flight tags; the scout's compass, scale bar, opening
// view and map drape; and skyline labels that depend on the frame alone.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PerspectiveCamera, Vector3 } from 'three'
import { park } from './park.js'
import { grid } from './grid.js'
import * as geo from '../src/geo.js'
import {
  SCENE_CLASSES,
  SKYLINE_WEIGHT,
  heightLabel,
  onSkyline,
  sceneNames,
} from '../src/carto/scene-names.js'
import { presets } from '../src/carto/compose.js'
import { sites } from '../src/flight-sites.js'
import {
  SCALE,
  TILT,
  lineSeen,
  northBearing,
  northOnScreen,
  openingBearing,
  orbitCentre,
  orbitEye,
  orbitRadius,
  scaleBarEnds,
} from '../src/scout.js'
import { EYE_CELL, Skyline } from '../src/skyline.js'

const { lines, makeCourse, elevation } = geo
const height = (x, z) => elevation(grid, x, z)
const viewpoints = sites.filter((s) => s.role === 'drop' && !s.name.endsWith(' start'))
const places = sceneNames(park.gazetteer, viewpoints)

test('the 3D views name places from the gazetteer by class, not a hand list', () => {
  assert.equal(geo.places, undefined)
  const atlas = readFileSync(new URL('../src/atlas.js', import.meta.url), 'utf8')
  assert.match(atlas, /this\.places = sceneNames\(trails\.gazetteer, viewpoints\)/)
  const types = new Set(places.map((p) => p.type))
  for (const t of ['peak', 'water', 'pass', 'glacier', 'creek', 'point']) assert.ok(types.has(t), t)
  for (const p of places) {
    if (p.type === 'point') continue
    assert.equal(SCENE_CLASSES[p.class].type, p.type)
    assert.ok(p.rank <= SCENE_CLASSES[p.class].rank, p.name)
    assert.ok(p.xy.every(Number.isFinite), p.name)
  }
  // Peaks first, highest first, then lakes, passes, glaciers, viewpoints and creeks.
  const order = places.map((p) => p.type).filter((t, i, a) => t !== a[i - 1])
  assert.deepEqual(order, ['peak', 'water', 'pass', 'glacier', 'point', 'creek'])
  const peaks = places.filter((p) => p.type === 'peak')
  assert.ok(peaks.every((p) => p.elev != null && p.feet === Math.round(p.elev / 0.3048)))
  const byName = (n) => places.find((p) => p.name === n)
  assert.equal(byName('Logan Pass').type, 'pass')
  assert.equal(byName('Hidden Lake').type, 'water')
  assert.equal(byName('Sperry Glacier').type, 'glacier')
  assert.equal(byName('Clements Mountain').type, 'peak')
  // The helicopter viewpoint the gazetteer lacks.
  assert.equal(byName('Hidden Lake Overlook').type, 'point')
  // A creek stands at the middle of its line.
  const creek = places.find((p) => p.type === 'creek' && p.extent)
  assert.deepEqual(creek.xy, creek.extent[Math.floor(creek.extent.length / 2)])
  assert.equal(heightLabel(2493.3), '2,493 m')
})

test('the skyline and flight tags weigh lakes, passes and glaciers below peaks', () => {
  for (const t of ['water', 'pass', 'glacier']) assert.ok(SKYLINE_WEIGHT[t] > SKYLINE_WEIGHT.peak)
  assert.ok(!onSkyline({ type: 'creek' }))
  const flight = readFileSync(new URL('../src/flight-guidance.js', import.meta.url), 'utf8')
  assert.match(flight, /if \(place\.type === 'creek'\) continue/)
})

test('skyline labels depend on the eye cell alone, so replay frames match', () => {
  const sky = Object.assign(Object.create(Skyline.prototype), { nodes: [] })
  const point = (x, z, type = 'peak') => ({ type, point: new Vector3(x, 2000, z) })
  sky.peaks = [point(0, -3000), point(2500, 0, 'water'), point(-1800, 400), point(0, 1900, 'pass')]
  sky.peaks.forEach((p, i) => ((p.index = i), (p.name = 'p' + i)))
  sky.eye = new Vector3()
  sky.cell = null
  const names = () => sky.peaks.map((p) => p.name).join()
  const eye = new Vector3(10, 1499, 10)
  assert.ok(sky.rank(eye, false))
  const first = names()
  const firstEye = sky.eye.clone()
  // Elsewhere, then back to another eye in the same cell: the same order and sight line eye.
  sky.rank(new Vector3(900, 1500, -400), false)
  sky.hide()
  assert.ok(sky.rank(new Vector3(10 + EYE_CELL * 0.2, 1499.5, 10), false))
  assert.equal(names(), first)
  assert.ok(sky.eye.equals(firstEye))
  assert.ok(sky.eye.y >= 1499.5)
  // Unchanged within the cell, and the weights keep the nearer lake behind the peaks.
  assert.equal(sky.rank(new Vector3(10.4, 1499.2, 10.4), false), false)
  assert.ok(first.indexOf('p1') > first.indexOf('p2'))
})

test('the scout compass points to grid north at any orbit angle', () => {
  const course = makeCourse(grid, 'logan-pass')
  const centre = orbitCentre(course)
  const camera = new PerspectiveCamera(46, 1.4, 2, 35000)
  for (let k = 0; k < 16; k++) {
    const bearing = -Math.PI + (k * Math.PI) / 8 + 0.1
    for (const tilt of [0.3, TILT, 1.2]) {
      const eye = orbitEye(centre, bearing, tilt, orbitRadius(course, camera.aspect), () => -1e4)
      camera.position.set(eye.x, eye.y, eye.z)
      camera.lookAt(centre.x, centre.y, centre.z)
      camera.updateMatrixWorld()
      const project = (x, y, z) => {
        const v = new Vector3(x, y, z).project(camera)
        return [((1 + v.x) * 700) / 2, ((1 - v.y) * 500) / 2]
      }
      const angle = northOnScreen(project, centre, 1)
      // North on the ground at the centre, seen from the orbit: across by sin,
      // up the screen by cos foreshortened by the tilt.
      const expected = Math.atan2(Math.sin(bearing), Math.cos(bearing) * Math.sin(tilt))
      const d = Math.atan2(Math.sin(angle - expected), Math.cos(angle - expected))
      assert.ok(Math.abs(d) < 0.02, bearing.toFixed(2) + ' ' + tilt + ': ' + angle + ' vs ' + expected)
    }
  }
  // A tap turns to the nearest bearing facing north.
  assert.equal(northBearing(0.4), 0)
  assert.equal(northBearing(5.9), 2 * Math.PI)
  assert.equal(northBearing(-3.5), -2 * Math.PI)
})

test('the scale bar lies 500 m long beside the course on the camera side', () => {
  for (const { id } of lines) {
    const course = makeCourse(grid, id)
    const bearing = openingBearing(course)
    const ends = scaleBarEnds(course, bearing)
    assert.equal(ends.length, SCALE.blocks + 1)
    const [x0, z0] = ends[0],
      [x1, z1] = ends.at(-1)
    assert.ok(Math.abs(Math.hypot(x1 - x0, z1 - z0) - SCALE.length) < 1e-6, id)
    // Reads left to right from the opening view.
    assert.ok((x1 - x0) * Math.cos(bearing) - (z1 - z0) * Math.sin(bearing) >= 0, id)
    const c = orbitCentre(course)
    const [mx, mz] = ends[Math.floor(ends.length / 2)]
    assert.ok((mx - c.x) * Math.sin(bearing) + (mz - c.z) * Math.cos(bearing) > 0, id)
  }
})

test('every opening view looks up the fall line and sees the whole course', () => {
  for (const { id } of lines) {
    const course = makeCourse(grid, id)
    const bearing = openingBearing(course)
    const a = course.at(0),
      b = course.at(course.length)
    // The camera stands below the finish side, turned to one side.
    const toward = Math.cos(bearing - Math.atan2(b.x - a.x, b.z - a.z))
    assert.ok(toward > 0.5 && toward < 0.95, id + ' ' + toward)
    for (const aspect of [1.6, 0.5]) {
      const eye = orbitEye(orbitCentre(course), bearing, TILT, orbitRadius(course, aspect), height)
      const seen = lineSeen(course, height, eye)
      assert.ok(seen >= 0.95, id + ' sees ' + seen.toFixed(2))
    }
  }
})

test('the map drape lays the course map contours and slope classes', () => {
  assert.deepEqual(
    presets.scoutDrape.layers.map((l) => l.name),
    ['contours', 'slope'],
  )
})
