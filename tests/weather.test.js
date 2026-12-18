import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Color, Vector3 } from 'three'
import { unpack } from '../src/terrain.js'
import { makeCourse, lines } from '../src/geo.js'
import { conditions, transmission, water, span, forecasts } from '../src/weather.js'
import { applyWeather, airUniforms } from '../src/atmosphere.js'

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
const courses = lines.toSorted((a, b) => a.run - b.run).map(({ id }) => makeCourse(grid, id))

test('wind carries a continuous cloud field across tile boundaries and the light follows it', () => {
  for (const x of [-3.35, -0.0001, 0, 789.1, 56932.4]) {
    for (const z of [-23.4, 0, 8000, 124150]) {
      assert.ok(Math.abs(water(x, z) - water(x + span, z - span)) < 1e-10)
      assert.ok(Math.abs(water(x, z) - water(x + 0.001, z)) < 0.0001)
    }
  }
  const c = courses[0]
  const point = c.at(0)
  const a = conditions(c, 0, 0, point.y)
  const b = conditions(c, 0, 6, point.y)
  const downwind = { x: point.x + b.flowX - a.flowX, y: point.y, z: point.z + b.flowZ - a.flowZ }
  for (let i = 0; i < 40; i++) {
    point.x += 18
    downwind.x += 18
    assert.ok(
      Math.abs(transmission(a, point) - transmission({ ...b, threshold: a.threshold }, downwind)) < 1e-9,
    )
  }
})

test('every run passes from sun to shadow and through snow and mist', () => {
  for (const course of courses) {
    const levels = []
    const fog = []
    const snow = []
    for (let d = 0; d < course.length; d += 5) {
      const p = course.at(d)
      const sky = conditions(course, d, 3 + d / 25, p.y)
      const lighting = transmission(sky, p)
      assert.ok(sky.height > p.y + 100)
      assert.ok(lighting >= 0 && lighting <= 1)
      assert.ok(sky.gusts >= 0 && sky.gusts <= 1)
      levels.push(lighting)
      fog.push(sky.fog)
      snow.push(sky.snowfall)
    }
    assert.ok(Math.min(...levels) < 0.08 && Math.max(...levels) > 0.9, course.name)
    assert.ok(Math.min(...fog) < 0.1 && Math.max(...fog) > 0.6, course.name)
    assert.ok(Math.min(...snow) < 0.05 && Math.max(...snow) > 0.64, course.name)
  }
})

test('weather presets keep the approach and five targets visible and give lower slopes denser valley mist', () => {
  for (const c of courses) {
    const start = c.at(0),
      end = c.at(c.length)
    for (const t of [0, 7, 15, 45, 90, 500]) {
      assert.equal(conditions(c, 0, t, start.y, 1).snowfall, 0)
      assert.ok(conditions(c, 0, t, start.y, 2).snowfall > 0.8)
      assert.ok(conditions(c, c.length, t, end.y, 3).fog > conditions(c, 0, t, start.y, 3).fog)
      for (let i = 0; i < forecasts.length; i++) {
        for (const range of c.ranges) {
          const sky = conditions(c, range, t, c.at(range).y, i)
          const through = (distance) => Math.exp(-((distance * sky.density) ** 2))
          assert.ok(through(10) > 0.99 && through(55) > 0.85)
        }
      }
    }
  }
})

test('the renderer and lighting use the same moving field even while stopped', () => {
  const course = courses[1]
  const p = new Vector3().copy(course.at(course.ranges[0]))
  const uniforms = airUniforms(course)
  const sun = { color: new Color() },
    fill = { color: new Color() },
    rim = {},
    fog = { color: new Color() }
  const history = []
  for (let t = 0; t < 60; t += 0.5) {
    const sky = conditions(course, course.ranges[0], t, p.y)
    applyWeather(uniforms, sky, p, sun, fill, rim, fog, t)
    assert.equal(uniforms.beam.value, transmission(sky, p))
    assert.equal(uniforms.fogBank.value.z, fog.density)
    assert.equal(uniforms.weatherTime.value, t)
    assert.deepEqual(uniforms.advection.value.toArray(), [sky.flowX, sky.flowZ])
    assert.ok(fill.intensity > 1 && rim.intensity > 0 && sun.intensity > 0)
    history.push(sun.intensity)
  }
  assert.ok(Math.max(...history) - Math.min(...history) > 0.6)
})
