// The course map in a browser (#300, #301), on the built game: every control has a name, the
// map works from the keyboard alone, and units and reduced motion reach it.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'

const port = 4187
const origin = `http://127.0.0.1:${port}/`
const offline = new URL('../../Glacier-Rush.html', import.meta.url).href
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const WAIT = 180_000
const shots = new URL('../../test-results/e2e/', import.meta.url)
mkdirSync(shots, { recursive: true })

let server, browser

before(async () => {
  server = spawn(
    process.execPath,
    [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: 'ignore' },
  )
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin)).ok) break
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  browser = await chromium.launch({ args })
})
after(async () => {
  await browser?.close()
  server?.kill()
})

// The course map open on `run`, with the player's `options` and `bests` by record stored.
async function openMap({
  url = origin,
  run = 13,
  query = '',
  options = {},
  bests = null,
  context: more = {},
  block = false,
} = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...more })
  // Software drawing can leave the page without a frame for over 30 s, Playwright's own limit for a
  // step, so steps wait as long as the explicit waits do.
  context.setDefaultTimeout(WAIT)
  await context.addInitScript((o) => localStorage.setItem('glacier.controls.v2', JSON.stringify(o)), {
    version: 2,
    quality: 0,
    adaptive: false,
    ...options,
  })
  if (bests)
    await context.addInitScript((all) => {
      for (const id in all) localStorage.setItem('rush.best.' + id, String(all[id]))
    }, bests)
  if (block) await context.route(/^https?:/, (route) => route.abort())
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.goto(url + '?run=' + run + query)
  await page.waitForFunction(() => document.getElementById('courseCount').textContent.includes('/'), null, {
    timeout: WAIT,
  })
  await page.locator('#course').click()
  await page.locator('#atlas').waitFor({ state: 'visible', timeout: WAIT })
  return { page, errors, close: () => context.close() }
}

// Roles that need a name for a screen reader.
const NAMED = new Set(
  'application button checkbox combobox dialog img Canvas link listbox radio searchbox slider spinbutton switch tab textbox'.split(
    ' ',
  ),
)

test('the map dialog has no control, image or canvas without a name', async () => {
  const { page, errors, close } = await openMap()
  try {
    // With its key and layer menu open.
    await page.locator('#keyToggle').click()
    await page.locator('#layers').click()
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Accessibility.enable')
    const { nodes } = await cdp.send('Accessibility.getFullAXTree')
    const byId = new Map(nodes.map((n) => [n.nodeId, n]))
    const root = nodes.find((n) => n.role?.value === 'dialog' && /course map/i.test(n.name?.value ?? ''))
    assert.ok(root, 'the map is a named dialog')
    const inside = []
    const walk = (n) => {
      if (!n) return
      if (!n.ignored) inside.push(n)
      for (const id of n.childIds ?? []) walk(byId.get(id))
    }
    walk(root)
    const need = inside.filter((n) => NAMED.has(n.role?.value))
    assert.ok(need.length > 25, 'the dialog has its controls: ' + need.length)
    assert.deepEqual(
      need.filter((n) => !n.name?.value?.trim()).map((n) => n.role.value + ' ' + n.backendDOMNodeId),
      [],
    )
    // The course's features are there to read.
    assert.ok((await page.locator('#courseFeatures li').count()) > 5)
    // Nothing on the map dialog is set under 11 px.
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('#atlas *')]
        .filter(
          (e) =>
            [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && e.getClientRects().length,
        )
        .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 11)
        .map((e) => (e.id || e.className || e.tagName) + ' ' + getComputedStyle(e).fontSize),
    )
    assert.deepEqual(small, [])
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

test('the map works from the keyboard alone', async () => {
  const { page, errors, close } = await openMap()
  try {
    await page.locator('#explore').selectOption('line')
    const topo = page.locator('#topo')
    const label = () => topo.getAttribute('aria-label')
    const status = () => page.locator('#mapStatus').textContent()
    await topo.focus()
    assert.match(await label(), /^Course map, Rising Wolf, Two Medicine\. Scale bar 200 m/)
    const before = await label()
    await page.keyboard.press('ArrowDown')
    assert.notEqual(await label(), before, 'an arrow pans')
    await page.keyboard.press('+')
    await page.keyboard.press('+')
    assert.match(await label(), /Scale bar 100 m/)
    await page.keyboard.press('0')
    assert.match(await label(), /Scale bar 200 m/)
    await page.keyboard.press('Tab')
    assert.match(await status(), /^Start, 2,\d{3} m$/)
    await page.keyboard.press('Tab')
    assert.match(await status(), /^Jump, \d+ m$/)
    await page.keyboard.press('Shift+Tab')
    assert.match(await status(), /^Start/)
    // Back past the first feature Tab leaves the map.
    await page.keyboard.press('Shift+Tab')
    assert.notEqual(await page.evaluate(() => document.activeElement.id), 'topo')
    await topo.focus()
    await page.keyboard.press('l')
    assert.equal(await page.locator('#layerMenu').isVisible(), true, 'L opens the layers')
    await page.keyboard.press('Escape')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

test('touch targets on the phone map are 44 px', async () => {
  const { page, close } = await openMap({
    context: { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true },
  })
  try {
    await page.locator('#keyToggle').tap()
    // A pressed button shrinks to 96%: measure once the tap has let go and any easing has ended.
    await page.waitForFunction(() => {
      const key = document.getElementById('keyToggle')
      return !key.matches(':active') && !key.getAnimations().length
    })
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('#atlas button, #atlas select')]
        .filter((e) => e.getClientRects().length)
        .map((e) => [e.id || e.textContent.slice(0, 20), e.getBoundingClientRect()])
        .filter(([, r]) => r.width < 43.5 || r.height < 43.5)
        .map(([id, r]) => id + ' ' + r.width.toFixed(0) + 'x' + r.height.toFixed(0)),
    )
    assert.deepEqual(small, [])
  } finally {
    await close()
  }
})

// Shares of a map's pixels, sampled on a grid over the canvas: the acid of the race line and its
// labels, the relief's light snow, green forest, blue water and shade, and how many colours.
const look = (page) =>
  page.evaluate(() => {
    const canvas = document.getElementById('topo')
    const { width: w, height: h } = canvas
    const { data } = canvas.getContext('2d').getImageData(0, 0, w, h)
    const n = { acid: 0, light: 0, green: 0, water: 0 },
      colours = new Set()
    let all = 0
    for (let i = 0; i < data.length; i += 4 * 7) {
      const [r, g, b] = data.subarray(i, i + 3)
      all++
      colours.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4))
      if (r > 200 && g > 235 && b < 90) n.acid++
      else if (r > 205 && g > 210 && b > 210) n.light++
      else if (g > r + 6 && g >= b) n.green++
      else if (b > r + 18 && b > 190) n.water++
    }
    return { ...Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v / all])), colours: colours.size }
  })
// Waits until the map's tiles have settled: two looks half a second apart agree.
async function settled(page) {
  let last = ''
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(500)
    const now = JSON.stringify(await look(page))
    if (now === last) return JSON.parse(now)
    last = now
  }
  throw new Error('the map never settled')
}
const shot = (page, name) =>
  page.locator('#topo').screenshot({ path: new URL(name + '.png', shots).pathname })

test('the course map and the park view draw the ground, water and the race line', async () => {
  const { page, errors, close } = await openMap()
  try {
    await page.locator('#explore').selectOption('area')
    const park = await settled(page)
    await shot(page, 'map-park')
    assert.ok(park.colours > 150, 'park colours ' + park.colours)
    assert.ok(park.green > 0.08, 'park forest ' + park.green)
    assert.ok(park.light > 0.08, 'park snow ' + park.light)
    await page.locator('#explore').selectOption('line')
    const course = await settled(page)
    await shot(page, 'map-course')
    assert.ok(course.acid > 0.002 && course.acid < 0.05, 'race line ' + course.acid)
    assert.ok(course.green > 0.05, 'course forest ' + course.green)
    assert.ok(course.water > 0.02, 'Two Medicine Lake ' + course.water)
    assert.ok(course.colours > 150, 'course colours ' + course.colours)
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// The key lists what the map in view draws, so it names the tick only when a pin has one.
test('a course ticks on the park map after a race against rivals or a run alone', async () => {
  for (const [record, ticks] of [
    [null, 0],
    ['.rules3', 1],
    ['.rules1b', 1],
  ]) {
    const { page, errors, close } = await openMap({
      run: 1,
      bests: record && { ['logan-pass' + record]: 9350 },
    })
    try {
      await page.locator('#explore').selectOption('district:divide')
      await settled(page)
      await page.locator('#keyToggle').click()
      const done = page.locator('#mapKeyBody').getByText('Course completed', { exact: true })
      assert.equal(await done.count(), ticks, record ?? 'no best')
      if (ticks) await shot(page, 'map-tick' + record)
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  }
})

test('the offline file draws every layer of the map without a network', async () => {
  const { page, errors, close } = await openMap({ url: offline, block: true })
  try {
    await page.locator('#explore').selectOption('line')
    await page.locator('#layers').click()
    const boxes = await page
      .locator('#layerMenu input[type=checkbox]')
      .evaluateAll((all) => all.map((e) => e.id))
    assert.ok(boxes.length >= 7, boxes.join())
    for (const id of boxes) await page.locator('#' + id).uncheck()
    let before = await settled(page)
    for (const id of boxes) {
      // Sightings has nothing to draw before a run.
      if (id === 'layerSightings') continue
      await page.locator('#' + id).check()
      const after = await settled(page)
      assert.notDeepEqual(after, before, id + ' draws nothing')
      before = after
    }
    await shot(page, 'map-offline-layers')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

test('the performance monitor gives the maps their own time', async () => {
  const { page, errors, close } = await openMap({ query: '&perf=1' })
  try {
    await page.locator('#closeMap').click()
    await page.locator('#start').click()
    await page.locator('#panel > .primary').click()
    await page.locator('#hud').waitFor({ state: 'visible', timeout: WAIT })
    await page.waitForFunction(
      () => {
        const row = document.querySelector('[data-cost="map"]')
        return !row.hidden && +row.querySelector('b').textContent > 0
      },
      null,
      { timeout: WAIT },
    )
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})
