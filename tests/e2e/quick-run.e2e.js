// A plain Quick Run on the built game (ADR 0063): it races rivals with nothing in the address, the
// rider select has the choice to ride alone, by keys, controller or touch, and a player who does so
// keeps the best they had. Run after `pnpm build` and `pnpm offline`.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const port = 4191
const origin = `http://127.0.0.1:${port}/`
const offline = new URL('../../Glacier-Rush.html', import.meta.url).href
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
// Longest wait for any one step on a slow runner.
const WAIT = 180_000
const shots = new URL('../../test-results/e2e/', import.meta.url)
mkdirSync(shots, { recursive: true })

// The best a player had on Logan Pass before a plain race brought rivals.
const BEST = { 'rush.best.logan-pass.rules1b': '9350' }
// The player's choice to ride alone, as an earlier visit left it.
const ALONE = { 'glacier.alone.v1': '1' }
const small = { viewport: { width: 480, height: 270 } }
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }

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

// Opens the page at the title. `options` are the player's settings and `stored` what else their
// browser holds. `pad` gives the page a controller, which `press` below works.
async function open(url, { device = {}, options = {}, stored = {}, pad = false, block = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...device })
  context.setDefaultTimeout(WAIT)
  await context.addInitScript(
    ([settings, all, pad]) => {
      localStorage.setItem('glacier.controls.v2', JSON.stringify(settings))
      for (const key in all) localStorage.setItem(key, all[key])
      if (!pad) return
      const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
      window.pad = { id: 'pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons }
      navigator.getGamepads = () => [window.pad]
    },
    [{ version: 2, quality: 0, adaptive: false, ...options }, stored, pad],
  )
  if (block) await context.route(/^https?:/, (route) => route.abort())
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.goto(url)
  await page.locator('#start').waitFor({ state: 'visible' })
  return { page, errors, close: () => context.close() }
}

// Waits until the title has fetched what the riders' minds need, as it has for a player who takes a
// moment: a heat does not wait for a download. `minded` then waits until every rival has its mind, with
// the race at its countdown, which ?e2e holds there.
const fetched = (page) =>
  page.waitForFunction(
    () => {
      const files = document.querySelector('meta[name="relate"]').content.split(' ')
      const urls = performance.getEntriesByType('resource').map((entry) => entry.name)
      return files.every((file) => urls.some((url) => url.endsWith(file)))
    },
    null,
    { polling: 200 },
  )
const minded = (page) =>
  page.waitForFunction(() => window.__rush.state().minds === window.__rush.state().rivals, null, {
    polling: 50,
  })
// The race once it stands at its start.
async function started(page) {
  await page.waitForFunction(() => ['count', 'ski'].includes(window.__rush?.state()?.phase))
  return page.evaluate(() => window.__rush.state())
}
// Waits for two frames, so that a new size is laid out.
const drawn = (page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
const best = (page) => page.locator('#best').textContent()
const alone = (page) => page.locator('.company [data-alone="true"]')
const rivals = (page) => page.locator('.company [data-alone="false"]')
const pressed = (choice) => choice.getAttribute('aria-pressed')
const focused = (page) => page.evaluate(() => document.activeElement.textContent)
// The whole of an element is on the screen.
async function inView(page, locator) {
  const box = await locator.boundingBox()
  const { width, height } = page.viewportSize()
  const { x, y } = box
  assert.ok(
    x >= 0 && y >= 0 && x + box.width <= width && y + box.height <= height,
    `${await locator.textContent()} at ${JSON.stringify(box)} on ${width}x${height}`,
  )
}

for (const [name, url, { minds = true, ...options }, field] of [
  ['the web game', origin, {}, 5],
  ['the web game on a phone', origin, { device: phone }, 3],
  ['the web game with a field of 2', origin, { options: { field: '2' } }, 1],
  ['the web game with a field of 4', origin, { options: { field: '4' } }, 3],
  ['the web game with ?rivals=2', origin + '?rivals=2', { options: { field: '4' } }, 2],
  ['the offline file', offline, { minds: false, block: true }, 5],
])
  test(`a Race on ${name} brings ${field} rival${field > 1 ? 's' : ''}`, async () => {
    const { page, errors, close } = await open(url + (url.includes('?') ? '&e2e' : '?e2e'), options)
    try {
      if (minds) await fetched(page)
      await page.locator('#start').click()
      assert.equal((await started(page)).rivals, field)
      if (minds) await minded(page)
      const s = await page.evaluate(() => window.__rush.advance(5))
      assert.equal(s.phase, 'ski')
      assert.equal(s.minds, minds ? field : 0, 'rivals with a mind')
      assert.match(await best(page), /^Best vs rivals 0$/)
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  })

// The one test here of the real frame loop, with nothing in the address at all.
test('a first visit goes from the title through the rider select and the line-up to a race', async () => {
  const { page, errors, close } = await open(origin, { device: small })
  try {
    await page.locator('#start').click()
    assert.deepEqual(await page.locator('.company button').allTextContents(), ['Race 5 rivals', 'Ride alone'])
    await page.locator('#panel > .primary').click()
    await page.locator('#panel .lineupCard').waitFor()
    assert.equal(await page.locator('#panel .lineupCard li').count(), 6, 'you and five rivals')
    assert.equal(await page.locator('.bestNote').count(), 0, 'nothing earned yet, so nothing to say of it')
    await page.locator('#panel > .primary').click()
    await page.locator('#overlay').waitFor({ state: 'hidden' })
    await page.keyboard.down('ArrowUp')
    await page.waitForFunction(() => Number(document.getElementById('speed').textContent) > 0)
    await page.keyboard.up('ArrowUp')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

test('?rivals=0 rides alone, against the best that the player had', async () => {
  const { page, errors, close } = await open(origin + '?run=1&rivals=0&e2e', { stored: BEST })
  try {
    await page.locator('#start').click()
    const s = await started(page)
    assert.equal(s.rivals, 0)
    assert.equal(s.minds, 0)
    assert.equal(await best(page), 'Best 9,350')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// Rides alone from the title, comes back to find it remembered, then takes the rivals again. `use` is
// how the player works the menus: go(page, choice) chooses, ride(page) takes the first action.
const byKeys = {
  async go(page, choice) {
    // Up from the first action goes to the switch above it, Left and Right to its halves, Down back.
    await page.keyboard.press('ArrowUp')
    if (choice !== 'Ride alone') await page.keyboard.press('ArrowLeft')
    assert.equal(await focused(page), choice)
    await page.keyboard.press('Enter')
    if (choice !== 'Ride alone') await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowDown')
  },
  ride: (page) => page.keyboard.press('Enter'),
}
const press = async (page, button) => {
  for (const down of [true, false])
    await page.evaluate(
      ([i, down]) =>
        new Promise((resolve) => {
          Object.assign(window.pad.buttons[i], { pressed: down, value: Number(down) })
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        }),
      [button, down],
    )
}
const [A, UP, DOWN, LEFT, RIGHT] = [0, 12, 13, 14, 15]
const byPad = {
  async go(page, choice) {
    await press(page, UP)
    if (choice !== 'Ride alone') await press(page, LEFT)
    assert.equal(await focused(page), choice)
    await press(page, A)
    if (choice !== 'Ride alone') await press(page, RIGHT)
    await press(page, DOWN)
  },
  ride: (page) => press(page, A),
}
const byTouch = {
  go: (page, choice) => (choice === 'Ride alone' ? alone(page) : rivals(page)).tap(),
  ride: (page) => page.locator('#panel > .primary').tap(),
}
for (const [name, use, options, field] of [
  ['the keyboard', byKeys, {}, 5],
  ['a controller', byPad, { pad: true }, 5],
  ['touch', byTouch, { device: phone }, 3],
  [
    'touch on a phone held sideways',
    byTouch,
    { device: { ...phone, viewport: { width: 812, height: 375 } } },
    3,
  ],
])
  test(`with ${name} a player rides alone, finds it remembered and takes the rivals back`, async () => {
    const url = origin + '?run=1&e2e&prerace'
    const { page, errors, close } = await open(url, { ...options, stored: BEST })
    const label = name.replaceAll(' ', '-')
    // From the title to the rider select, with the choice and the first action both on the screen.
    const select = async () => {
      await page.locator('#start').click()
      await page.locator('.company').waitFor()
      for (const part of [rivals(page), alone(page), page.locator('#panel > .primary')])
        await inView(page, part)
    }
    try {
      await select()
      assert.equal(await rivals(page).textContent(), `Race ${field} rivals`)
      assert.equal(await pressed(rivals(page)), 'true', 'rivals to begin with')
      await use.go(page, 'Ride alone')
      assert.equal(await pressed(alone(page)), 'true')
      assert.equal(await pressed(rivals(page)), 'false')
      // What a screen reader says of the two: their words and which is pressed, without the tick.
      for (const [name, pressed] of [
        [`Race ${field} rivals`, false],
        ['Ride alone', true],
      ])
        assert.equal(await page.getByRole('button', { name, pressed, exact: true }).count(), 1, name)
      await page.screenshot({ path: new URL(`quick-run-alone-${label}.png`, shots).pathname })
      await use.ride(page)
      assert.equal((await started(page)).rivals, 0)
      assert.equal(await best(page), 'Best 9,350', 'the best from before, to beat')

      await page.reload()
      await select()
      assert.equal(await pressed(alone(page)), 'true', 'remembered')
      await use.go(page, `Race ${field} rivals`)
      assert.equal(await pressed(rivals(page)), 'true')
      await use.ride(page)
      await page.locator('#panel .lineupCard').waitFor()
      assert.match(await page.locator('.bestNote').textContent(), /9,350, is safe/)
      await inView(page, page.locator('#panel > .primary'))
      await page.screenshot({ path: new URL(`quick-run-line-up-${label}.png`, shots).pathname })
      await use.ride(page)
      await page.locator('#overlay').waitFor({ state: 'hidden' })
      assert.equal((await started(page)).rivals, field)
      assert.equal(await best(page), 'Best vs rivals 0')
      assert.equal(await page.evaluate(() => localStorage.getItem('rush.best.logan-pass.rules1b')), '9350')

      await page.reload()
      await select()
      assert.equal(await pressed(rivals(page)), 'true', 'the rivals are remembered too')
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  })

// Nothing but the game's own mark in the browser's storage means alone.
test('the address decides for a visit, whatever the player chose before', async () => {
  for (const [query, saved, field] of [
    ['&rivals=3', '1', 3],
    ['&rivals=0', null, 0],
    ['', '0', 5],
  ]) {
    const stored = saved && { 'glacier.alone.v1': saved }
    const { page, errors, close } = await open(origin + '?run=1&e2e&prerace' + query, {
      stored,
      device: small,
    })
    try {
      await page.locator('#start').click()
      await page.locator('.company').waitFor()
      assert.equal(await pressed(alone(page)), String(!field), query)
      await page.locator('#panel > .primary').click()
      if (field) await page.locator('#panel .lineupCard').waitFor()
      assert.equal((await started(page)).rivals, field, query)
      assert.equal(await page.evaluate(() => localStorage.getItem('glacier.alone.v1')), saved, 'kept')
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  }
})

test('a tour leg is ridden alone whatever the address says', async () => {
  const tour = {
    site: 'drop-mount-brown',
    role: 'drop',
    objective: 'mount-brown',
    choices: ['mount-brown'],
    landing: { points: 80, grade: 'A' },
    completed: {},
  }
  const stored = { 'rush.tour': JSON.stringify(tour) }
  const { page, errors, close } = await open(origin + '?rivals=3&e2e', { stored, device: small })
  try {
    await page.locator('#tour').click()
    await page.getByRole('button', { name: 'Continue tour' }).click()
    await page.getByRole('button', { name: /^Ski 12 Mount Brown/ }).click()
    const s = await started(page)
    assert.equal(s.course, 'mount-brown')
    assert.equal(s.rivals, 0)
    assert.equal(await best(page), 'Best 0')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// The card names the best that this run would be compared with alone: of a Race, and of an assisted
// run where the player has the sight zeroed for them on a course that asks for it.
test('the line-up card names a best alone only while it has no equal against rivals', async () => {
  const solo = { 'rush.best.bowman-lake.rules1b': '9350' }
  const zeroed = { 'rush.best.bowman-lake.rules1b.zeroed': '8200' }
  for (const [name, stored, options, query, note] of [
    ['no race against rivals yet', { ...solo, ...zeroed }, {}, '', /9,350, is safe/],
    ['the first best against rivals', { ...solo, 'rush.best.bowman-lake.rules3': '4000' }, {}, '', null],
    ['an assisted run', { ...solo, ...zeroed }, { autoZero: true }, '', /8,200, is safe/],
    ['another format', solo, {}, '&format=pursuit', null],
  ]) {
    const url = origin + '?run=6&e2e&prerace' + query
    const { page, errors, close } = await open(url, { stored, options, device: small })
    try {
      await page.locator('#start').click()
      await page.locator('#panel > .primary').click()
      await page.locator('#panel .lineupCard').waitFor()
      if (note) assert.match(await page.locator('.bestNote').textContent(), note, name)
      else assert.equal(await page.locator('.bestNote').count(), 0, name)
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  }
})

// Eight riders and the note are more than these screens hold.
test('Start stays in view on a line-up card that is taller than the screen', async () => {
  const url = origin + '?run=1&rivals=7&e2e&prerace'
  const { page, errors, close } = await open(url, { device: phone, stored: BEST })
  try {
    await page.locator('#start').tap()
    await page.locator('#panel > .primary').tap()
    await page.locator('#panel .lineupCard').waitFor()
    for (const [width, height] of [
      [360, 560],
      [568, 320],
    ]) {
      await page.setViewportSize({ width, height })
      await drawn(page)
      const more = await page.locator('#panel').evaluate((panel) => panel.scrollHeight - panel.clientHeight)
      assert.ok(more > 20, `the card scrolls by ${more} px at ${width}x${height}`)
      await inView(page, page.locator('#panel > .primary'))
    }
    await page.locator('#panel > .primary').tap()
    await page.locator('#overlay').waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// The race worker compiles the engine while the player looks at the riders (ADR 0062), so only for a race
// that will have rivals.
test('the race worker starts with the rivals, not for a player who rides alone', async () => {
  const { page, errors, close } = await open(origin, { stored: ALONE })
  try {
    await fetched(page)
    await page.locator('#start').click()
    await alone(page).waitFor()
    await page.waitForTimeout(500)
    assert.deepEqual(page.workers(), [])
    await Promise.all([page.waitForEvent('worker'), rivals(page).click()])
    assert.match(page.workers()[0].url(), /race-worker/)
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// The choice is a Race's own. A Time Challenge is alone and a Pursuit has a field, whatever it says.
test('riding alone changes no other format', async () => {
  for (const [format, field] of [
    ['time', 0],
    ['pursuit', 5],
  ]) {
    const { page, errors, close } = await open(origin + `?run=1&format=${format}&e2e&prerace`, {
      stored: ALONE,
    })
    try {
      await page.locator('#start').click()
      await page.locator('#panel > .riderCard').first().waitFor()
      assert.equal(await page.locator('.company').count(), 0)
      await page.locator('#panel > .primary').click()
      if (field) {
        await page.locator('#panel .lineupCard').waitFor()
        await page.locator('#panel > .primary').click()
      }
      assert.equal((await started(page)).rivals, field, format)
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  }
})
