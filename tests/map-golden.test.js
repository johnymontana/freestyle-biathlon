// Golden map call logs (#275). Each scene draws a map through the Atlas into a
// stub 2D context (tests/map-calls.js) that records every canvas call, rounded
// to 0.01 px, and every style change. The test compares a hash of each log with
// tests/fixtures/map-golden.json, so a change to the map renderer that alters
// what is drawn fails here. The relief painter is stubbed, so pixel data never
// enters the hashes.
//
// When a change is meant to alter a map, run `node tests/map-golden.test.js --write`
// and commit the changed fixture with the change. Say in the pull request which
// scenes changed and why. Without --write a mismatch prints the scene names, and
// MAP_GOLDEN_DUMP=<dir> writes each scene's full log there for a diff.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { decodeLines } from '../src/carto/bedrock-lines.js'
import { parkView } from './park.js'
import { fakeDom, hashLog, stubRelief } from './map-calls.js'
import { lines, makeCourse } from '../src/geo.js'
import { Flight } from '../src/flight-motion.js'
import { dropFor, siteById } from '../src/flight-sites.js'
import { grid } from './grid.js'

const fixture = new URL('./fixtures/map-golden.json', import.meta.url)
const courses = lines.map(({ id }) => makeCourse(grid, id))
const byRun = (run) => courses.find((c) => c.run === run)

async function scenes() {
  const { Atlas } = await import('../src/atlas.js')
  const out = {}
  const desktop = fakeDom(760, 640)
  const phone = fakeDom(360, 560)

  function withDom(dom, fn) {
    dom.install()
    try {
      fn()
    } finally {
      dom.remove()
    }
  }
  const capture = (dom, name, id, fn, text = []) => {
    const log = dom.reset(id)
    fn()
    out[name] = [...log, ...text.map((t) => ['text', t, dom.$(t).textContent])]
  }

  withDom(desktop, () => {
    const { $ } = desktop
    const atlas = new Atlas(courses, parkView, stubRelief, { detail: {} })
    for (const run of [1, 13]) {
      const course = byRun(run)
      capture(desktop, 'card-' + run, 'preview', () => {
        atlas.selected = course
        atlas.preview()
      })
      capture(desktop, 'course-' + run + '-area', 'topo', () => atlas.open({ course }), ['readout'])
      capture(
        desktop,
        'course-' + run + '-fit',
        'topo',
        () => {
          $('explore').value = 'line'
          atlas.explore()
        },
        ['readout'],
      )
      capture(
        desktop,
        'course-' + run + '-close',
        'topo',
        () => {
          atlas.zoom(1.6)
          atlas.zoom(1.6)
          atlas.zoom(1.6)
        },
        ['readout'],
      )
      capture(desktop, 'course-' + run + '-probe', 'topo', () => atlas.inspect(380, 330), ['readout'])
      atlas.close()
      capture(
        desktop,
        'run-' + run,
        'topo',
        () => atlas.open({ course, distance: 250 + run * 10, lateral: 4 }),
        ['readout'],
      )
      atlas.close()
    }
    capture(
      desktop,
      'course-1-trail',
      'topo',
      () => {
        atlas.open({ course: byRun(1) })
        $('explore').value = '427'
        atlas.explore()
        atlas.inspect(300, 300)
      },
      ['readout'],
    )
    atlas.close()
    capture(
      desktop,
      'course-13-trees',
      'topo',
      () => {
        atlas.open({ course: byRun(13) })
        $('explore').value = 'line'
        atlas.explore()
        atlas.zoom(100)
        atlas.inspect(380, 300)
      },
      ['readout'],
    )
    atlas.close()

    const base = siteById('west-glacier')
    const flight = new Flight({}, { ...base, heading: 0, vx: 5, y: 1500 })
    const target = 'logan-pass'
    const site = dropFor(target)
    const path = [
      { x: base.x, z: base.z },
      { x: base.x + 1000, z: base.z - 500 },
      { x: base.x + 3000, z: base.z - 800 },
    ]
    const completed = new Map([['hidden-lake', { points: 90, grade: 'A' }]])
    const open = (extra = {}) => atlas.openFlight({ flight, target, completed, path, ...extra })
    capture(desktop, 'chart-area', 'topo', () => open(), ['readout', 'bearing', 'destination'])
    capture(
      desktop,
      'chart-close',
      'topo',
      () => {
        atlas.x = site.x
        atlas.z = site.z
        atlas.zoom(10000)
      },
      ['readout'],
    )
    capture(
      desktop,
      'chart-line',
      'topo',
      () => {
        $('explore').value = 'line'
        atlas.explore()
      },
      ['readout'],
    )
    capture(
      desktop,
      'chart-place-no-names',
      'topo',
      () => {
        $('mapNames').onclick()
        $('explore').value = 'Hidden Lake'
        atlas.explore()
      },
      ['readout'],
    )
    atlas.close()

    const mini = $('mini')
    mini.width = 360
    mini.height = 240
    capture(desktop, 'flight-mini-far', 'mini', () =>
      atlas.followFlight(mini, flight, target, completed, path),
    )
    const near = new Flight({}, { ...base, x: site.x, z: site.z + 900, heading: 0.4, vx: 0, y: 1500 })
    capture(desktop, 'flight-mini-near', 'mini', () => atlas.followFlight(mini, near, target, completed))
    mini.width = 220
    mini.height = 186
    capture(desktop, 'flight-mini-tall', 'mini', () =>
      atlas.followFlight(mini, near, 'hidden-lake', new Map([[target, {}]])),
    )

    for (const run of [1, 13]) {
      const course = byRun(run)
      const others = [
        { d: 120, lateral: -3, colour: '#ff5533' },
        { d: course.length + 50, lateral: 0, colour: '#33aaff' },
      ]
      capture(
        desktop,
        'ski-mini-' + run,
        'mini',
        () => atlas.follow(course, course.length * 0.4, 2, 0.3, others),
        ['alt'],
      )
    }
  })

  withDom(phone, () => {
    const { $ } = phone
    const atlas = new Atlas(courses, parkView, stubRelief, { detail: {} })
    capture(phone, 'phone-course-13-area', 'topo', () => atlas.open(), ['readout'])
    capture(
      phone,
      'phone-course-13-fit',
      'topo',
      () => {
        $('explore').value = 'line'
        atlas.explore()
      },
      ['readout'],
    )
    atlas.close()
    const base = siteById('west-glacier')
    const flight = new Flight({}, { ...base, heading: 2, vx: -3, y: 1500 })
    capture(phone, 'phone-chart', 'topo', () => atlas.openFlight({ flight, target: 'rising-wolf' }), [
      'readout',
    ])
    atlas.close()
  })

  // The settings (#300) and the overlays: US units, UTM and the colour-safe sets, with every
  // layer on, and the cockpit's moving map.
  withDom(desktop, () => {
    const { $ } = desktop
    const atlas = new Atlas(courses, parkView, stubRelief, { detail: {} })
    const metric = { units: 'metric', coordinates: 'latlon', palette: 'standard', minimap: 'track' }
    const safe = { ...metric, units: 'us', coordinates: 'utm', palette: 'colour-safe' }
    try {
      for (const [name, options] of [
        ['metric', metric],
        ['us-safe', safe],
      ]) {
        atlas.configure(options)
        capture(
          desktop,
          'layers-13-' + name,
          'topo',
          () => {
            atlas.open({ course: byRun(13) })
            for (const id of ['slope', 'snow', 'zones', 'bedrock']) atlas.layers[id] = true
            $('explore').value = 'line'
            atlas.explore()
            atlas.inspect(380, 330)
          },
          ['readout'],
        )
        atlas.close()
        const cockpit = Object.assign(desktop.$('cockpit'), { width: 768, height: 512 })
        const flight = new Flight({}, { ...siteById('west-glacier'), heading: 1, vx: 30, y: 1500 })
        capture(desktop, 'cockpit-' + name, 'cockpit', () =>
          atlas.cockpitMap(cockpit, flight, 'logan-pass', new Map(), null),
        )
      }
      // The overthrust and the sill (#298), which the browser fetches with the bedrock.
      const file = new URL('../src/assets/geo/bedrock-lines.bin', import.meta.url)
      atlas.bedrockLines = decodeLines(JSON.parse(gunzipSync(readFileSync(file))))
      atlas.linesLoad = Promise.resolve()
      for (const [name, options, value] of [
        ['overthrust-park', metric, 'area'],
        ['overthrust-4', metric, 'line'],
        ['overthrust-4-us-safe', safe, 'line'],
      ]) {
        atlas.configure(options)
        capture(
          desktop,
          name,
          'topo',
          () => {
            atlas.open({ course: byRun(4) })
            for (const id of ['slope', 'snow', 'zones']) atlas.layers[id] = false
            atlas.layers.bedrock = true
            $('explore').value = value
            atlas.explore()
            if (value === 'line') atlas.zoom(0.4)
          },
          ['readout'],
        )
        atlas.close()
      }
    } finally {
      atlas.configure(metric)
    }
  })
  return out
}

const write = process.argv.includes('--write')

test('every map scene draws the same canvas calls as the saved golden logs', async () => {
  const logs = await scenes()
  const hashes = Object.fromEntries(Object.entries(logs).map(([name, log]) => [name, hashLog(log)]))
  const dump = process.env.MAP_GOLDEN_DUMP
  if (dump) {
    mkdirSync(dump, { recursive: true })
    for (const [name, log] of Object.entries(logs))
      writeFileSync(dump + '/' + name + '.txt', log.map((e) => JSON.stringify(e)).join('\n') + '\n')
  }
  if (write) {
    writeFileSync(fixture, JSON.stringify(hashes, null, 2) + '\n')
    return
  }
  const saved = JSON.parse(readFileSync(fixture, 'utf8'))
  assert.deepEqual(Object.keys(hashes), Object.keys(saved), 'scene list changed')
  const changed = Object.keys(saved).filter((name) => saved[name] !== hashes[name])
  assert.deepEqual(changed, [], 'map scenes changed; run node tests/map-golden.test.js --write if intended')
  // Every scene must actually draw something.
  for (const [name, log] of Object.entries(logs)) assert.ok(log.length > 20, name)
})
