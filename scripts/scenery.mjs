// Development comparison only, from the repo root. Use the same machine for both runs.
// npm install --prefix .cache/browser playwright@1.64.1
// .cache/browser/node_modules/.bin/playwright install chromium
// NODE_PATH=.cache/browser/node_modules node scripts/scenery.mjs before
// Repeat with "after" on the candidate. Append e.g. "1 13" to limit courses.
// Compare the camera poses in test-results/scenery/{before,after}/report.json
// before comparing the corresponding PNGs. All captures omit UI and summit labels.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus, platform, release } from 'node:os'
import { build, preview } from 'vite'

const { chromium } = createRequire(import.meta.url)('playwright')
const [label = 'current', ...runs] = process.argv.slice(2)
if (!/^[a-zA-Z0-9_-]+$/.test(label)) throw Error('Use a simple capture name')
const out = 'test-results/scenery/' + label
const viewport = { width: 1280, height: 720 }
const seed = 4869,
  seconds = 12
// Metres from the start. Logan Pass and Rising Wolf additionally measure a moving descent.
const stations = { 1: 0, 2: 0, 3: 480, 4: 0, 6: 0, 11: 0, 13: 0 }

// Instrument a separate production build in the ignored cache. Keep the shipped
// entry point intact. Stop the live loop after loading so no device clock or
// adaptive step can move the rider or advance the weather between captures.
const config = { build: { outDir: '.cache/scenery' }, logLevel: 'error' }
await build({
  ...config,
  plugins: [
    {
      name: 'comparison',
      transform(code, id) {
        if (!id.endsWith('/src/main.js')) return
        return `${code}
      import { randomFrom } from './botany.js'
      window.startComparison = async seed => {
        // Dynamic module initialization can consume random numbers.
        await Promise.all([ready, worldModule])
        Math.random = randomFrom(seed)
        options.quality = 2
        options.adaptive = false
        await start()
        paused = true
        return { world, race, atlas, tape }
      }
    `
      },
    },
  ],
})

async function measure({ seed, station, seconds, benchmark }) {
  const frame = () => new Promise(requestAnimationFrame)
  const { world, race, atlas, tape } = await window.startComparison(seed)
  const { renderer } = world
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  // Navigation to the loaded first countdown frame, before the three-second countdown.
  await frame()
  await frame()
  const firstPlayMs = Math.round(performance.now())
  // Music streams asynchronously. Report its contribution separately.
  const entries = performance.getEntriesByType('navigation').concat(performance.getEntriesByType('resource'))
  const bytes = (entries) => entries.reduce((sum, entry) => sum + entry.transferSize, 0)
  const result = {
    course: race.course.id,
    station,
    profile: world.quality.name,
    gpu: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
    firstPlayMs,
    transferredBytes: bytes(entries),
    musicBytes: bytes(entries.filter((e) => e.initiatorType === 'audio')),
    views: {},
    images: {},
  }

  function capture(mode, view = world) {
    const { camera, renderer } = view
    const { render, memory, programs } = renderer.info
    result.views[mode] = {
      pose: camera.matrixWorld.toArray(),
      fov: camera.fov,
      weather: mode === 'scout' ? 'Survey' : 'Bluebird',
      seconds: view.sky.material.uniforms.weatherTime.value,
      draws: render.calls,
      triangles: render.triangles,
      ...memory,
      programs: programs.length,
    }
    result.images[mode] = renderer.domElement.toDataURL('image/png').split(',')[1]
  }
  Object.assign(race, {
    phase: 'ski',
    d: station,
    speed: 20,
    elapsed: station / 20,
    grade: race.course.at(station).grade,
  })
  Object.assign(world, { mode: 1, seconds, lastTime: seconds })
  world.render(seconds)
  capture('race')
  world.showWeather(seconds, { angle: 0, pitch: 0.04 })
  capture('panorama')
  tape.record(race, 0, world)
  world.render(seconds, {
    state: tape.sample(0),
    angle: 1.41,
    pitch: 0.18,
    distance: 4.45,
    zoom: 1,
    top: 0,
    bottom: 0,
  })
  capture('replay')

  if (benchmark) {
    // Two fixed simulation ticks per draw, 24 warm-up draws and 120 measured
    // RAF intervals. Exclude all PNG readback and survey work from the timing.
    const intervals = [],
      keys = new Set()
    let previous = await frame()
    for (let i = 1; i <= 144; i++) {
      for (let j = 0; j < 2; j++) {
        race.update(1 / 120, keys)
        tape.record(race, 1 / 120, world)
      }
      world.render(seconds + i / 60)
      const now = await frame()
      if (i > 24) intervals.push(now - previous)
      previous = now
    }
    intervals.sort((a, b) => a - b)
    result.medianMs = (intervals[59] + intervals[60]) / 2
    result.p95Ms = intervals[113]
  }

  // Use the real scout loader and orbit camera. Expand its canvas to match
  // the other images, keeping the default fixed survey atmosphere.
  atlas.open(station)
  document.getElementById('survey').style.cssText = 'width:100vw;height:100vh'
  document.getElementById('orbit').click()
  const deadline = performance.now() + 30000
  while (!atlas.survey?.scene) {
    if (!atlas.is3D || performance.now() > deadline) throw Error('Scout load failed')
    await frame()
  }
  const { x, y, z } = race.course.at(station)
  atlas.survey.center.set(x, y, z)
  atlas.survey.scale = 0.65
  atlas.survey.draw()
  capture('scout', atlas.survey)
  return result
}

mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium' })
const server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } })
try {
  const report = {
    browser: 'Chromium ' + browser.version(),
    device: [cpus()[0].model, platform(), release()],
    simulatedViewport: viewport,
    dpr: 1,
    seed,
    runs: {},
  }
  for (const run of runs.length ? runs : Object.keys(stations)) {
    if (!Object.hasOwn(stations, run)) throw Error('Unknown comparison run ' + run)
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    await page.goto(server.resolvedUrls.local[0] + '?run=' + run)
    const { images, ...stats } = await page.evaluate(measure, {
      seed,
      station: stations[run],
      seconds,
      benchmark: ['1', '13'].includes(run),
    })
    if (errors.length) throw Error(errors.join('\n'))
    for (const [mode, png] of Object.entries(images)) {
      writeFileSync(out + '/' + stats.course + '-' + mode + '.png', Buffer.from(png, 'base64'))
    }
    report.runs[run] = stats
    console.log(stats.course, stats.firstPlayMs + ' ms to first frame', stats.transferredBytes + ' bytes')
    if (stats.medianMs)
      console.log('Median ' + stats.medianMs.toFixed(2) + ' ms, P95 ' + stats.p95Ms.toFixed(2) + ' ms')
    await page.close()
  }
  writeFileSync(out + '/report.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await browser.close()
  await server.close()
}
