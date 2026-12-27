// Relate as every visitor gets it (ADR 0062), on the built game: the riders' minds with nothing in
// the address, a start on a slow or silent connection, files that are blocked, missing or cut short,
// play with no network, and the career's delete button. Run after `pnpm build`. The files come from a
// server of this test's own, which can slow down or fail those of Relate.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import { makeCourse } from '../../src/geo.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { QUICK_MS } from '../../src/relate/quick.js'
import { cast } from '../../src/rivals/personas.js'
import { grid } from '../grid.js'

const dist = fileURLToPath(new URL('../../dist/', import.meta.url))
// Software WebGL so the test runs on CI machines with no GPU.
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const STORAGE = 'glacier.controls.v1'
const WAIT = 180_000
// A plain Quick Run on Rising Wolf (ADR 0063), against the rivals of the field size in visitor().
const RIVALS = 3
const HEAT = '?run=13&e2e'
// Whether this machine is quick enough for minds must not decide a test (src/relate/quick.js). QUICK takes
// it for a quick one once the practice is over, and goes by the rider select. An address that asks for
// Relate has minds on any device, practice or not.
const QUICK = HEAT + '&prerace&device=quick'
const ASKED = HEAT + '&relate=1'
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// A file as the site sends it: Brotli for what compresses, so that sizes and the browser's cache are
// as players have them. Kept for the next request, from any test.
const files = new Map()
const quick = { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }
function load(path) {
  if (!files.has(path)) {
    const packed = /\.(?:html|js|css|wasm|json)$/.test(path)
    const body = readFile(join(dist, normalize('/' + path)))
    files.set(
      path,
      body
        .then((raw) => (packed ? promisify(brotliCompress)(raw, quick) : raw))
        .then((body) => ({ body, packed }))
        .catch(() => null),
    )
  }
  return files.get(path)
}

let browser
before(async () => {
  browser = await chromium.launch({ args })
})
after(() => browser?.close())

// Serves dist/ on a port of its own, as the deployed site does: hashed files are cached for good.
// relate(path) says what happens to a file under assets/relate/: null for nothing, 'silent' for no
// answer at all, 'drop' for a cut connection, 'missing' for a 404, 'cut' for a connection that ends
// halfway through the file, and 'short' for an answer that ends well with half of it. The server waits if
// it says so later. lines() says it of the baked lines of Rising Wolf. slow(rate) sets what all answers together may send, in bytes a second.
async function site({ relate = () => null, lines = () => null } = {}) {
  const asked = []
  let rate = Infinity
  let free = 0
  async function send(res, body) {
    const step = Number.isFinite(rate) ? 16_384 : body.length
    for (let at = 0; at < body.length && !res.destroyed; at += step) {
      const part = body.subarray(at, at + step)
      // Each part takes its turn on the one line that all answers share.
      free = Math.max(free, Date.now()) + (part.length / rate) * 1000
      if (free > Date.now()) await pause(free - Date.now())
      if (!res.destroyed) res.write(part)
    }
    res.end()
  }
  const server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://site').pathname).slice(1)
    if (path === '') path = 'index.html'
    if (path.startsWith('assets/relate/')) asked.push(path)
    const fault = path.startsWith('assets/relate/')
      ? await relate(path)
      : /^assets\/rising-wolf-[\w-]+\.js$/.test(path) && (await lines())
    if (fault === 'silent') return
    if (fault === 'drop') return req.socket.destroy()
    const file = fault === 'missing' ? null : await load(path)
    if (!file) return res.writeHead(404).end()
    let { body: whole, packed } = file
    if (fault === 'short') {
      whole = await readFile(join(dist, path))
      whole = whole.subarray(0, whole.length >> 1)
      packed = false
    }
    res.writeHead(200, {
      'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
      'content-length': whole.length,
      ...(packed && { 'content-encoding': 'br' }),
      'cache-control': path.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    })
    if (fault !== 'cut') return send(res, whole)
    res.write(whole.subarray(0, whole.length >> 1), () => req.socket.destroy())
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    origin: `http://127.0.0.1:${server.address().port}/`,
    // Every request for a file of Relate, in order.
    asked,
    slow: (next) => (rate = next),
    close: () => {
      server.closeAllConnections()
      return new Promise((resolve) => server.close(resolve))
    },
  }
}

// drawn: false leaves the scene black, for tests that wait many frames: software drawing is slow.
async function visitor({ saveData = false, alone = false, drawn = true, difficulty = 'standard' } = {}) {
  const context = await browser.newContext({ viewport: { width: 480, height: 270 } })
  if (!drawn)
    await context.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype
      for (const draw of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'])
        gl[draw] = () => {}
    })
  await context.addInitScript(
    ([key, saving, alone, difficulty]) => {
      localStorage.setItem(key, JSON.stringify({ quality: 0, adaptive: false, field: '4', difficulty }))
      if (alone) localStorage.setItem('glacier.alone.v1', '1')
      if (saving) Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
    },
    [STORAGE, saveData, alone, difficulty],
  )
  return context
}

// Opens the page. `errors` are what the game itself throws or logs as an error: a file that does not
// load leaves a line of the browser's own in the console, which no player sees. `requests` are those
// for files of Relate. The server can see more, since the browser itself repeats a request when a
// connection that it kept open closes without an answer.
async function visit(context, url) {
  const page = await context.newPage()
  page.setDefaultTimeout(WAIT)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.stack || error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !/^Failed to load resource/.test(message.text()))
      errors.push(message.text())
  })
  const requests = []
  const relate = (request) => new URL(request.url()).pathname.slice(1)
  page.on('request', (request) => {
    if (relate(request).startsWith('assets/relate/')) requests.push(relate(request))
  })
  // Those that the page gave up.
  const stopped = []
  page.on('requestfailed', (request) => {
    if (relate(request).startsWith('assets/relate/')) stopped.push(relate(request))
  })
  await page.goto(url)
  await page.locator('#start').waitFor({ state: 'visible' })
  return { page, errors, requests, stopped }
}

// Waits until the page has fetched all that a heat needs of Relate.
const fetched = (page) => page.waitForFunction(() => window.__rush?.fetched(), null, { polling: 100 })

// Waits until the page knows whether its heats get minds, and resolves to that.
const known = async (page) => (
  await page.waitForFunction(() => [window.__rush.quick()].find((it) => it !== null) !== undefined, null, {
    polling: 50,
  }),
  page.evaluate(() => window.__rush.quick())
)

// What a start may spend on Relate, by the page's own count (src/relate/start.js). Every start in this
// file is held to it by itself.
const LIMIT_MS = 1000
// A course takes about a minute at 400 KB/s, the slowest connection here.
const START_MS = 150_000
// Clicks Start and waits for the countdown. Resolves to the milliseconds until then, by the page's own
// clock, and to those of them that went to Relate.
async function start(page) {
  const ms = await page.evaluate(
    (limit) =>
      new Promise((resolve, reject) => {
        const from = performance.now()
        const look = () => {
          const spent = performance.now() - from
          if (window.__rush.state()?.phase === 'count') resolve(spent)
          else if (spent > limit) reject(new Error('the heat does not start'))
          else setTimeout(look, 10)
        }
        document.getElementById('start').click()
        look()
      }),
    START_MS,
  )
  const { waited } = await state(page)
  assert.ok(waited <= LIMIT_MS, `the start waits ${waited.toFixed(0)} ms for Relate`)
  return { ms, waited }
}
const state = (page) => page.evaluate(() => window.__rush.state())
const advance = (page, seconds) => page.evaluate((s) => window.__rush.advance(s), seconds)

// Waits until every rival has its mind. The race stands still at the countdown meanwhile, as ?e2e has it
// do until advance().
const minded = (page) =>
  page.waitForFunction((n) => window.__rush.state().minds === n, RIVALS, { polling: 50 })

// The heat goes on past its start, with nothing on the screen but the race.
async function races(page) {
  let s
  for (let i = 0; i < 20 && (s = await advance(page, 0.5)).phase === 'count'; i++);
  assert.equal(s.phase, 'ski', 'the countdown ends')
  s = await advance(page, 5)
  assert.ok(s.d > 0, 'the player skis')
  assert.equal(await page.locator('#overlay').isVisible(), false)
  return s
}

// A Quick Run's line-up card (#185) holds the countdown until the player presses Start. Nothing waits for
// Relate: minds may come in behind the card and while the race counts down.
async function toCard(page) {
  await page.locator('#start').click()
  await page.locator('#panel > .riderCard').first().waitFor()
  await page.keyboard.press('Enter')
  await page.locator('#panel .lineupCard').waitFor()
}
// Presses Start on the card. Resolves once the countdown has the screen.
async function fromCard(page) {
  await page.keyboard.press('Enter')
  await page.locator('#overlay').waitFor({ state: 'hidden' })
  const { waited } = await state(page)
  assert.ok(waited <= LIMIT_MS, `the countdown waits ${waited.toFixed(0)} ms for Relate`)
}
async function toTitle(page) {
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Main menu' }).click()
}
// Skis on to the results, which a race shows as a table of its riders.
async function toResults(page, results = '#standings') {
  let s
  for (let i = 0; i < 200 && s?.phase !== 'done'; i++)
    s = await page.evaluate(() => window.__rush.advance(2, { pilot: true }))
  assert.equal(s.phase, 'done')
  await page.locator(results).waitFor({ state: 'visible' })
  return s
}
// The workers that run, by address: the race worker, and after a visit's first results the career's.
const workers = (page) => page.workers().map((worker) => worker.url())
const raceWorkers = (page) => workers(page).filter((url) => /race-worker/.test(url))
// How many race workers the page has made (raceLine).
const made = (page) => page.evaluate(() => window.__race.workers)
const makes = (page, n) =>
  page.waitForFunction((n) => window.__race.workers === n, n, { polling: 50, timeout: 30_000 })
// Waits until the last worker is gone, which takes a moment to show.
async function noWorkers(page, why) {
  for (const end = Date.now() + 10_000; page.workers().length && Date.now() < end;) await pause(50)
  assert.deepEqual(workers(page), [], why)
}
const hide = (page, hidden) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)

// What the rivals told the player (#455), as the page shows it in `box`, held against the graph's own
// rows. Each line is "Ice in the Spruce Hollow shortcut at 220 m: Ilse, Noor and 3 others", or with "on
// the left", "in the middle" or "on the right" for a place on the piste.
const LINE =
  /^(Ice|Tree wells?) (?:in the (.+) shortcut|(on the left|in the middle|on the right)) at ([\d.]+)\u00a0(k?m): (.+)$/
async function toldRight(page, box) {
  const lines = await box.locator('li').allTextContents()
  assert.ok(lines.length >= 1 && lines.length <= 3, `${lines.length} lines`)
  const rows = await page.evaluate(() => window.__rush.tips())
  const { course: id } = await state(page)
  const course = makeCourse(grid, id)
  const snow = new Map(courseLattice(course).cells.map((c) => [c.key, c]))
  for (const text of lines) {
    const parts = text.match(LINE)
    assert.ok(parts, text)
    const [, what, shortcut, side, number, unit, who] = parts
    const fork = course.glades.findIndex((g) => g.type === 'shortcut' && g.name === shortcut)
    assert.ok(side || fork >= 0, text)
    const d = Math.round(number * (unit === 'km' ? 1000 : 1))
    const here = rows.filter((row) => row.station * 10 === d && snow.get(row.spot).line === fork)
    assert.ok(here.length, `${text}: the graph has ${JSON.stringify(rows)}`)
    // No rival of a Quick Run lies to the player, so the snow is there too.
    for (const { spot, kind } of here) {
      assert.equal(kind, what === 'Ice' ? 'ice' : 'well')
      assert.ok(kind === 'ice' ? snow.get(spot).ice > 0.3 : snow.get(spot).well > 0.2, text)
    }
    const tellers = new Set(rows.flatMap((row) => row.tellers))
    const named = who.replace(/ and \d+ others$/, '').split(/, | and /)
    for (const name of named) assert.ok(tellers.has(cast.find((p) => p.short === name)?.id), text)
  }
  return lines
}

// Who has it in for the player (#457), by the rows of the line-up card.
const grudges = (page) =>
  page
    .locator('#panel .lineupCard li')
    .evaluateAll((all) =>
      all
        .filter((li) => li.querySelector('.stance'))
        .map((li) => li.querySelector('strong').textContent + ': ' + li.querySelector('.stance').textContent),
    )

// The countdown a little at a time, as frames would: the riders' answers come in between.
async function countdown(page, until) {
  for (let i = 0; i < 150 && !(await until()); i++) {
    assert.equal((await advance(page, 1 / 120)).phase, 'count')
    await pause(10)
  }
}

test('on a quick device a plain race gives every rival a mind and the player their word, with nothing about either in the address', async () => {
  const from = await site()
  const context = await visitor({ drawn: false })
  await context.addInitScript(raceLine, false)
  // Enough medals for the Circuit's course with ice.
  await context.addInitScript(() => {
    const medals = { 'logan-pass': 'gold', 'bowman-lake': 'gold' }
    localStorage.setItem('glacier.profile.v1', JSON.stringify({ version: 2, medals }))
  })
  const painted = (page) => page.evaluate(() => window.__race.painted.splice(0))
  try {
    const { page, errors } = await visit(context, from.origin + QUICK)
    // The engine is used once on the title, and leaves nothing behind.
    assert.equal(await known(page), true)
    assert.equal(page.workers().length, 1)
    const { created, freed, pending } = await page.evaluate(() => ({
      ...window.__race,
      pending: window.__race.pending(),
    }))
    assert.deepEqual([created, freed, pending], [3, 3, 0])
    // No answer comes before the card is measured as it is without the rivals' word.
    await page.evaluate(() => (window.__race.held = true))
    await toCard(page)
    // A button under the pointer is raised, and takes a moment to sink back.
    await page.mouse.move(0, 0)
    await page.setViewportSize({ width: 1280, height: 720 })
    const button = page.locator('#panel > .primary')
    await button.evaluate((el) => Promise.allSettled(el.getAnimations().map((it) => it.finished)))
    const height = () => page.locator('#panel').evaluate((panel) => panel.offsetHeight)
    const [before, at] = [await height(), await button.boundingBox()]
    await page.evaluate(() => window.__race.release())
    await minded(page)
    // An engine that has opened no field yet would hold the card up, so it is asked once that is on the screen.
    const first = await painted(page)
    assert.ok(first.length >= RIVALS && first.every(Boolean), first.join())
    // What the rivals told the player at the start comes on the card, and Start stays where it is.
    const card = page.locator('#panel > .gateTips')
    await card.locator('li').first().waitFor()
    const lines = await toldRight(page, card)
    // One of the three starts with a grudge (#457). They told the player nothing, and the card says so.
    assert.deepEqual(await grudges(page), ['Bram Kettle: Has it in for you and will tell you nothing.'])
    assert.doesNotMatch(lines.join(), /Bram/)
    assert.ok((await height()) > before)
    // Unrounded, for a position may lie beside a half. The browser itself lays out in 64ths of a pixel.
    const now = await button.boundingBox()
    const moved = Math.max(Math.abs(now.x - at.x), Math.abs(now.y - at.y))
    assert.ok(moved < 0.1, `Start moves by ${moved} px, from ${JSON.stringify(at)}`)
    assert.ok(await button.evaluate((el) => el === document.activeElement), 'Start keeps the focus')
    assert.equal(await card.getAttribute('role'), 'status')
    await page.setViewportSize({ width: 480, height: 270 })
    await fromCard(page)
    // The countdown repeats it without having it read out again, and it leaves with the player.
    const over = page.locator('#hud > .gateTips')
    await over.locator('li').first().waitFor()
    assert.deepEqual(await over.locator('li').allTextContents(), lines)
    assert.equal(await over.getAttribute('role'), null)
    assert.equal((await races(page)).minds, RIVALS)
    await over.waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
    // The page and its worker read what the title fetched, so nothing is sent twice.
    const engine = () => from.asked.filter((path) => path.endsWith('.wasm')).length
    assert.equal(engine(), 1, from.asked.join('\n'))

    // The engine has opened a field by now, so the next heat asks for its minds before the course.
    await toTitle(page)
    await toCard(page)
    assert.ok((await state(page)).waited > 0)
    await minded(page)
    const second = await painted(page)
    assert.ok(second.filter((it) => !it).length >= RIVALS, second.join())
    await fromCard(page)
    assert.equal((await races(page)).minds, RIVALS)
    assert.equal(page.workers().length, 1)
    assert.deepEqual(errors, [])

    // A Circuit heat has shown its line-up before the course loads, so no card holds its countdown.
    await toTitle(page)
    await page.locator('#circuit').click()
    await page.locator('[data-course="iceberg-lake"]').click()
    await page.getByRole('button', { name: /^Race / }).click()
    await page.waitForFunction(
      (n) => window.__rush.state()?.course === 'iceberg-lake' && window.__rush.state().minds === n,
      RIVALS,
      { polling: 100 },
    )
    assert.equal(await page.locator('#overlay').isVisible(), false)
    // Until the rivals have spoken the page has an empty box, which draws nothing, for a screen reader to
    // notice the first text in it.
    assert.equal(await over.textContent(), '')
    assert.equal(await over.isVisible(), false)
    assert.notEqual(await over.evaluate((el) => getComputedStyle(el).display), 'none')
    await countdown(page, () => over.isVisible())
    await toldRight(page, over)
    assert.equal(await over.getAttribute('role'), 'status')
    // Lines that come this late are still there after Go. On an upright phone the player's place, which comes
    // with Go, has room beside their heading, and they do not move for it.
    await page.setViewportSize({ width: 375, height: 553 })
    const still = await over.boundingBox()
    while ((await advance(page, 0.25)).phase === 'count');
    // The page shows the place when it next draws.
    const number = page.locator('#placeNum')
    await number.waitFor()
    const seat = await number.boundingBox()
    assert.deepEqual(await over.boundingBox(), still)
    const said = await over.locator('ul').boundingBox()
    assert.ok(seat.y >= still.y && seat.y + seat.height <= said.y, JSON.stringify([seat, said]))
    const [front, behind] = await page.evaluate(() =>
      ['#hud > .score', '#hud > .gateTips'].map((s) =>
        Number(getComputedStyle(document.querySelector(s)).zIndex),
      ),
    )
    assert.ok(front > behind, `${front} over ${behind}`)
    // Whoever leaves the heat then leaves the lines too.
    await toTitle(page)
    await over.waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
    await page.close()

    // Whoever comes back has them too, with nothing sent again. Start on the card at once waits for no mind,
    // and the rivals then all have theirs or none.
    const back = await visit(context, from.origin + QUICK)
    assert.equal(await known(back.page), true)
    await toCard(back.page)
    await fromCard(back.page)
    const { minds } = await races(back.page)
    assert.ok(minds === 0 || minds === RIVALS, `${minds} minds`)
    await pause(3000)
    assert.equal((await advance(back.page, 5)).minds, minds)
    assert.equal(engine(), 1)
    assert.deepEqual(back.errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

// The lines take room above Start: tips, the lines under the names of those with a grudge, or both. The last
// screens have too little for all of it.
test('Start stays exactly in place as the rivals’ lines come, on a course with ice or without', async () => {
  const wide = [1280, 720]
  const from = await site()
  try {
    // All three with a grudge are in each field.
    for (const { query, tips, sizes } of [
      { query: '?run=1&seed=1&rivals=5', tips: false, sizes: [wide, [390, 844], [360, 640]] },
      { query: '?run=13&seed=11&rivals=3', tips: false, sizes: [wide] },
      { query: '?run=13&seed=11&rivals=5', tips: true, sizes: [wide, [390, 664], [360, 560]] },
    ]) {
      const context = await visitor({ drawn: false })
      await context.addInitScript(raceLine, false)
      try {
        const { page, errors } = await visit(context, from.origin + query + '&e2e&prerace&relate=1')
        await fetched(page)
        for (const [width, height] of sizes) {
          const at = `${query} at ${width} by ${height}`
          await page.setViewportSize({ width, height })
          await page.evaluate(() => (window.__race.held = true))
          await toCard(page)
          await page.mouse.move(0, 0)
          const button = page.locator('#panel > .primary')
          await button.evaluate((el) => Promise.allSettled(el.getAnimations().map((it) => it.finished)))
          const before = await button.boundingBox()
          assert.deepEqual(await grudges(page), [], at)
          await page.evaluate(() => window.__race.release())
          await page.locator('#panel .stance').first().waitFor()
          const now = await button.boundingBox()
          const moved = Math.max(...['x', 'y', 'width', 'height'].map((k) => Math.abs(now[k] - before[k])))
          assert.ok(moved < 0.1, `Start moves by ${moved} px: ${at}`)
          assert.equal((await grudges(page)).length, 3, at)
          assert.equal((await page.locator('#panel > .gateTips li').count()) > 0, tips, at)
          const { y, height: tall } = await page.locator('#panel').boundingBox()
          assert.ok(y >= 0 && y + tall <= height, `the card is on the screen: ${at}`)
          // Whoever scrolls sees the last rider whole, above Start.
          const last = page.locator('#panel .lineupCard li').last()
          await last.scrollIntoViewIfNeeded()
          const row = await last.boundingBox()
          assert.ok(row.y >= y && row.y + row.height <= now.y + 0.5, `the last rider can be seen: ${at}`)
          await fromCard(page)
          await toTitle(page)
        }
        assert.deepEqual(errors, [])
      } finally {
        await context.close()
      }
    }
  } finally {
    await from.close()
  }
})

test('no rival has it in for the player at Relaxed, nor without minds', async () => {
  for (const { difficulty, query, minds } of [
    { difficulty: 'relaxed', query: '&device=quick', minds: true },
    { query: '&device=slow', minds: false },
    { query: '&relate=0' },
  ]) {
    const from = await site()
    const context = await visitor({ drawn: false, difficulty })
    try {
      const { page, errors } = await visit(context, from.origin + HEAT + '&prerace' + query)
      if (minds !== undefined) assert.equal(await known(page), minds)
      await toCard(page)
      if (minds) {
        await minded(page)
        await page.locator('#panel > .gateTips li').first().waitFor()
        await toldRight(page, page.locator('#panel > .gateTips'))
      } else await pause(3000)
      assert.match(await page.locator('#panel .lineupCard').textContent(), /Bram/)
      assert.deepEqual(await grudges(page), [])
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
      await from.close()
    }
  }
})

// Opening the minds takes a slow device seconds of its start (ADR 0062), so it gets none in the whole visit.
// A quick one may have been busy with something else, so there is a second trial at the first results.
test('a slow device practises once more at the results, and nothing else of Relate runs', async () => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript(raceLine, false)
  try {
    const { page, errors } = await visit(context, from.origin + HEAT + '&prerace&device=slow')
    assert.equal(await known(page), false)
    await makes(page, 1)
    for (let heat = 0; heat < 2; heat++) {
      await toCard(page)
      await fromCard(page)
      assert.equal((await races(page)).minds, 0)
      assert.deepEqual(raceWorkers(page), [])
      assert.equal(await made(page), heat + 1)
      await toResults(page)
      await makes(page, 2)
      assert.equal(await known(page), false)
      await pause(1000)
      assert.deepEqual(raceWorkers(page), [])
      await page.getByRole('button', { name: 'Main menu' }).click()
    }
    await pause(1000)
    assert.equal(await made(page), 2)
    const { created, minds } = await page.evaluate(() => window.__race)
    assert.ok(created <= 2, `${created} graphs`)
    assert.equal(minds.asked, 0)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

test('a player who goes on before the device has shown itself quick has minds in the next heat', async () => {
  const from = await site()
  const context = await visitor()
  // No answer comes, so the practice lasts for as long as the test wants.
  await context.addInitScript(raceLine, true)
  try {
    const { page, errors } = await visit(context, from.origin + QUICK)
    await page.waitForFunction(() => window.__race.pending() > 0, null, { polling: 50 })
    assert.equal(await page.evaluate(() => window.__rush.quick()), null)
    await toCard(page)
    // The worker is gone before the course is drawn, and none comes until the heat is over.
    assert.equal(await page.evaluate(() => window.__race.ended), true)
    await page.evaluate(() => window.__race.release())
    await fromCard(page)
    assert.equal((await races(page)).minds, 0)
    assert.equal(await made(page), 1)
    assert.deepEqual(workers(page), [])
    await toResults(page)
    assert.equal(await page.locator('#heatStory').textContent(), '')
    // It practises behind the results.
    assert.equal(await known(page), true)
    assert.equal(await made(page), 2)
    await page.getByRole('button', { name: 'Main menu' }).click()
    await toCard(page)
    await minded(page)
    await fromCard(page)
    assert.equal((await races(page)).minds, RIVALS)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

test('a page that is hidden in the middle of the practice begins it again', async () => {
  const from = await site()
  const context = await visitor()
  // No answer comes, so the practice lasts for as long as the test wants.
  await context.addInitScript(raceLine, true)
  try {
    const { page, errors } = await visit(context, from.origin + HEAT + '&prerace')
    await page.waitForFunction(() => window.__race.pending() > 0, null, { polling: 50 })
    await hide(page, true)
    // Longer than the practice may take.
    await pause(4000)
    assert.deepEqual(workers(page), [])
    assert.equal(await page.evaluate(() => window.__rush.quick()), null)
    const back = page.waitForEvent('worker')
    await hide(page, false)
    await back
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

test('a page that comes back in the middle of a race waits with the practice for the title', async () => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript(raceLine, true)
  try {
    const { page, errors } = await visit(context, from.origin + QUICK)
    await makes(page, 1)
    await toCard(page)
    await fromCard(page)
    await races(page)
    // The race pauses for a hidden page.
    await hide(page, true)
    await hide(page, false)
    await pause(1000)
    assert.equal(await made(page), 1)
    assert.deepEqual(workers(page), [])
    await page.getByRole('button', { name: 'Main menu' }).click()
    await makes(page, 2)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

// Ride alone on the rider select (ADR 0063) needs no engine.
test('a player who rides alone gets no race worker, and has the practice with the rivals', async () => {
  let arrive
  const gate = new Promise((resolve) => (arrive = () => resolve(null)))
  const from = await site({ relate: () => gate })
  const context = await visitor({ alone: true })
  await context.addInitScript(raceLine, true)
  const choose = (page, alone) => page.locator(`.company [data-alone="${alone}"]`).click()
  try {
    const { page, errors } = await visit(context, from.origin + QUICK)
    await page.locator('#start').click()
    // A player who thinks better of the rivals before their files are in.
    await choose(page, false)
    await choose(page, true)
    arrive()
    await fetched(page)
    await pause(1000)
    assert.equal(await made(page), 0)
    // Nor does the title start one.
    await page.reload()
    await fetched(page)
    await pause(1000)
    await page.locator('#start').click()
    await page.locator('.company').waitFor()
    await pause(500)
    assert.equal(await made(page), 0)
    // The rivals start the practice, and riding alone ends it in the middle.
    await choose(page, false)
    await makes(page, 1)
    await choose(page, true)
    await page.waitForFunction(() => window.__race.ended, null, { polling: 50 })
    await pause(1000)
    assert.equal(await made(page), 1)
    await page.evaluate(() => window.__race.release())
    // The rivals begin it anew. Riding alone frees the worker after the practice too, as often as the player
    // changes their mind.
    for (const worker of [2, 3]) {
      await choose(page, false)
      assert.equal(await known(page), true)
      assert.equal(await made(page), worker)
      await choose(page, true)
      await noWorkers(page, 'riding alone frees it')
    }
    await page.locator('#panel > .primary').click()
    await page.waitForFunction(() => window.__rush.state()?.phase === 'count')
    const s = await races(page)
    assert.deepEqual([s.rivals, s.minds, s.waited], [0, 0, 0])
    const { created, freed, minds } = await page.evaluate(() => window.__race)
    assert.deepEqual([created, freed, minds.asked], [6, 6, 0])
    assert.equal(await page.locator('.gateTips').count(), 0)
    // After the run alone, a race with rivals has its minds.
    await toTitle(page)
    await page.locator('#start').click()
    await choose(page, false)
    assert.equal(await known(page), true)
    assert.equal(await made(page), 4)
    await page.locator('#panel > .primary').click()
    await page.locator('#panel .lineupCard').waitFor()
    await minded(page)
    await fromCard(page)
    assert.equal((await races(page)).minds, RIVALS)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

test('the results of a Time Challenge start no race worker', async () => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript(raceLine, false)
  try {
    const { page, errors } = await visit(context, from.origin + '?run=13&format=time&e2e&device=quick')
    await fetched(page)
    await start(page)
    // It has no table: one line says the time against par.
    await toResults(page, '#panel .outcome')
    await pause(1000)
    assert.equal(await made(page), 0)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

test('a slow or missing file with the lines of the course is no trial of the device', async () => {
  let arrive
  const gate = new Promise((resolve) => (arrive = () => resolve(null)))
  for (const [name, lines] of [
    ['slow', () => gate],
    ['missing', () => 'missing'],
  ]) {
    const from = await site({ lines })
    const context = await visitor()
    await context.addInitScript(raceLine, false)
    try {
      const { page, errors } = await visit(context, from.origin + QUICK)
      await fetched(page)
      await pause(1000)
      assert.deepEqual([await made(page), await page.evaluate(() => window.__rush.quick())], [0, null], name)
      arrive()
      if (name === 'slow') assert.equal(await known(page), true)
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
      await from.close()
    }
  }
})

// No other test here has the real limit. A slower engine would go over it on every device, and nobody would
// have minds. One run of GitHub's machines can take twice as long as the next for the same start, so a
// practice over the limit is only printed, and three times the limit fails.
test('the practice does not take far longer than a device has for it', async (t) => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript(raceLine, false)
  try {
    const { page } = await visit(context, from.origin + QUICK)
    assert.equal(await known(page), true)
    const ms = await page.evaluate(() => performance.now() - window.__race.since)
    t.diagnostic(`the practice took ${ms.toFixed(0)} ms, and a device has ${QUICK_MS}`)
    assert.ok(ms < 3 * QUICK_MS, `the practice took ${ms.toFixed(0)} ms`)
  } finally {
    await context.close()
    await from.close()
  }
})

// The practice takes about two seconds, which a quick player does not spend at the riders. A player who
// only flies or races alone gets no worker.
test('the race worker practises on the title when rivals are to come, and the tour ends it', async () => {
  const from = await site()
  const context = await visitor()
  const worker = async (page) => {
    if (!page.workers().length) await page.waitForEvent('worker')
    const [worker, ...others] = page.workers()
    assert.match(worker.url(), /race-worker/)
    assert.deepEqual(others, [])
  }
  const fly = async (page) => {
    await page.locator('#tour').click()
    await page.getByRole('button', { name: 'New tour' }).click()
    // The first tour offers flight school, and a later one takes the place of the last.
    const go = page.getByRole('button', { name: /^(Skip|Replace tour)$/ })
    if (await go.isVisible()) await go.click()
  }
  const title = async (query) => {
    const { page, errors } = await visit(context, from.origin + query)
    await (query.includes('relate=0') ? pause(1000) : fetched(page))
    return { page, errors }
  }
  try {
    for (const query of ['?run=13&e2e&prerace', '?run=13&format=pursuit&e2e&prerace']) {
      const { page, errors } = await title(query)
      await worker(page)
      await fly(page)
      await noWorkers(page, 'the tour frees it')
      assert.deepEqual(errors, [])
      await page.close()
    }
    // Nor does it start in the air, when the files come in there.
    {
      let arrive
      const gate = new Promise((resolve) => (arrive = () => resolve(null)))
      const late = await site({ relate: () => gate })
      const { page, errors } = await visit(context, late.origin + '?run=13&e2e&prerace')
      await fly(page)
      await page.locator('#flight').waitFor({ state: 'visible' })
      arrive()
      await fetched(page)
      await pause(1000)
      assert.deepEqual(workers(page), [])
      assert.deepEqual(errors, [])
      await page.close()
      await late.close()
    }
    // The Circuit's page starts it for a player who rides alone, and an event under way does on the title.
    const alone = await visitor({ alone: true })
    const { page, errors } = await visit(alone, from.origin + '?run=13&e2e&prerace')
    await fetched(page)
    await pause(1000)
    assert.deepEqual(workers(page), [])
    await page.locator('#circuit').click()
    await worker(page)
    await page.locator('#panel [data-course]').first().click()
    await page.reload()
    await fetched(page)
    await worker(page)
    assert.deepEqual(errors, [])
    await alone.close()
    for (const [query, button] of [
      ['?run=13&format=time&e2e&prerace', '#start'],
      ['?run=13&relate=0', '#start'],
      ['?run=13&relate=0', '#circuit'],
    ]) {
      // A browser that has no event under way.
      const other = await visitor()
      const { page } = await visit(other, from.origin + query)
      await pause(3000)
      await page.locator(button).click()
      await pause(500)
      assert.deepEqual(workers(page), [], query)
      await other.close()
    }
  } finally {
    await context.close()
    await from.close()
  }
})

test('a browser that asks to save data fetches nothing of Relate', async () => {
  const from = await site()
  const context = await visitor({ saveData: true })
  try {
    const { page, errors } = await visit(context, from.origin + HEAT)
    await start(page)
    assert.equal((await races(page)).minds, 0)
    assert.deepEqual(from.asked, [])
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

// start() holds each of these to its limit. How long whole starts take, with and without Relate, is only
// printed: drawing the course takes most of it and varies by a second or more on a busy machine.
for (const [name, options] of [
  ['400 KB/s', { rate: 400_000 }],
  ['Relate files that never answer', { fault: 'silent' }],
])
  test(`with ${name} a heat starts within a second, without Relate`, async (t) => {
    const slow = () => from.slow(options.rate ?? Infinity)
    // The line is slow from the moment the title asks for Relate.
    const from = await site({ relate: () => (slow(), options.fault ?? null) })
    try {
      for (const side of ['with', 'without']) {
        const context = await visitor()
        const { page, errors, stopped } = await visit(
          context,
          from.origin + HEAT + (side === 'without' ? '&relate=0' : ''),
        )
        slow()
        // Now the title is idle and, with Relate on, its download is under way.
        await pause(2000)
        const { ms, waited } = await start(page)
        t.diagnostic(`${side} Relate: ${ms.toFixed(0)} ms, ${waited.toFixed(0)} of them for Relate`)
        assert.equal(waited, 0, 'files that are not in are not waited for')
        // The course has the line to itself: the page gave the title's download up as the scene began.
        assert.equal(stopped.length > 0, side === 'with')
        assert.equal((await races(page)).minds, 0, 'its rivals race without minds')
        assert.deepEqual(errors, [])
        await context.close()
        from.slow(Infinity)
      }
    } finally {
      await from.close()
    }
  })

// A heat does not wait for a download, so on a slow line the first one of a visit has nothing of Relate.
// What it leaves out is the minds and the results story. Its result and its place in the career stay.
test('a heat that starts before its files are in goes without Relate, and the next one has it', async () => {
  const from = await site({ relate: () => (from.slow(400_000), null) })
  const context = await visitor()
  const pack = (requests) => requests.filter((path) => /\/rising-wolf\.rl-[\w-]+\.gz$/.test(path))
  try {
    const { page, errors, requests } = await visit(context, from.origin + HEAT + '&device=quick')
    await start(page)
    from.slow(Infinity)
    assert.equal((await races(page)).minds, 0)
    assert.deepEqual(pack(requests), [], 'a heat without the engine asks for no course pack')
    // The download goes on beside the race.
    await fetched(page)
    const s = await toResults(page)
    assert.equal(s.minds, 0, 'minds never join a heat that has begun')
    assert.equal(await page.locator('#heatStory').textContent(), '')

    assert.equal(await known(page), true)
    await page.getByRole('button', { name: 'Main menu' }).click()
    await start(page)
    await minded(page)
    assert.equal((await races(page)).minds, RIVALS)
    assert.equal(pack(requests).length, 1)

    // The heat without minds is in the career.
    await page.reload()
    await page.locator('#settings').click()
    await page.locator('[data-page="install"]').click()
    await page.locator('#deleteCareer').click()
    const question = page.locator('#setup p', { hasText: 'Delete the career history' })
    await question.waitFor({ state: 'visible' })
    assert.match(await question.textContent(), /\(1 heat and 4 riders\)/)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

// Stands between the page and the race worker: `window.__race` says what the page opened there and has
// not freed, by the request that opened it, and with `held` no answer comes through until release(). A
// heat's graphs are seeded as a whole: `mind` is a rider's and `seed` another of the heat's. Those made
// with `create` are the practice minds'.
const raceLine = (held) => {
  const waiting = []
  const race = (window.__race = {
    open: new Map(),
    created: 0,
    freed: 0,
    // The riders' minds of heats: those asked for, those the worker made, and those of them freed.
    minds: { asked: 0, made: 0, freed: 0 },
    // Called once a rider's mind has been asked for.
    asking: null,
    // The requests without an answer yet.
    pending: () => ops.size,
    // Whether the browser had painted the line-up card, or the race, when each heat's graph was asked for.
    painted: [],
    // How many race workers were made, when the last one was, and whether one was ended.
    workers: 0,
    since: 0,
    ended: false,
    held,
    release() {
      race.held = false
      for (const answer of waiting.splice(0)) answer()
    },
  })
  const ops = new Map()
  const up = () =>
    !!document.querySelector('#panel .lineupCard') || document.getElementById('hud')?.hidden === false
  // The first frame with either on it comes half a second late, as on a slow device, so that what is asked
  // for ahead of it shows.
  let shown = false
  let since = null
  const next = window.requestAnimationFrame.bind(window)
  const frame = (now) => {
    if (!up()) shown = !!(since = null)
    else if (now - (since ??= now) > 500) setTimeout(() => (shown = true))
    next(frame)
  }
  next(frame)
  window.requestAnimationFrame = (draw) =>
    next(function late(now) {
      if (up() && !shown) next(late)
      else draw(now)
    })
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options)
      this.race = String(url).includes('race-worker')
      if (!this.race) return
      race.workers++
      race.since = performance.now()
    }
    set onmessage(hear) {
      super.onmessage = (event) => {
        const answer = () => {
          const { id, result } = event.data
          const op = ops.get(id)
          ops.delete(id)
          if (['seed', 'mind', 'create'].includes(op) && result != null) {
            race.open.set(JSON.stringify(result), op)
            if (op === 'mind') race.minds.made++
          }
          if (op === 'create') race.created++
          hear(event)
        }
        if (this.race && race.held) waiting.push(answer)
        else answer()
      }
    }
    postMessage(message, ...rest) {
      if (!this.race) return super.postMessage(message, ...rest)
      const mind = message.op === 'seed' && message.steps.some(([name]) => name === 'mind.createSelf')
      ops.set(message.id, mind ? 'mind' : message.op)
      if (message.op === 'seed') race.painted.push(shown && up())
      if (message.op === 'free') {
        const handle = JSON.stringify(message.handle)
        if (race.open.get(handle) === 'mind') race.minds.freed++
        if (race.open.delete(handle)) race.freed++
      }
      super.postMessage(message, ...rest)
      if (!mind) return
      race.minds.asked++
      race.asking?.()
    }
    terminate() {
      if (this.race) race.ended = true
      super.terminate()
    }
  }
}

// A visit's first heat asks for its minds in tasks, so its first rider can leave the start between two.
const leavesAfter = {
  // As on a slow device: the page takes a whole task for the first mind, and the next task is the start.
  'one mind': (page) =>
    page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          window.__race.asking = () => {
            window.__race.asking = null
            const begin = async () => {
              for (let i = 0; i < 20; i++) if ((await window.__rush.advance(0.5)).phase !== 'count') return
              throw new Error('the countdown does not end')
            }
            setTimeout(() => begin().then(resolve, reject))
            for (const from = performance.now(); performance.now() - from < 60;);
          }
          document.getElementById('start').click()
        }),
    ),
  'every mind': async (page) => {
    await start(page)
    await page.waitForFunction((n) => window.__race.minds.asked === n, RIVALS, { polling: 50 })
  },
}
for (const [when, leaves] of Object.entries(leavesAfter))
  test(`an engine that never answers holds up no start, and frees what opens late, ${when} asked for`, async () => {
    const from = await site()
    const context = await visitor()
    await context.addInitScript(raceLine, true)
    const minds = (page) => page.evaluate(() => window.__race.minds)
    try {
      const { page, errors } = await visit(context, from.origin + ASKED)
      await fetched(page)
      await leaves(page)
      // The page ends a worker after 30 seconds of silence. The start did not wait for that.
      assert.equal(await page.evaluate(() => window.__race.ended), false)
      assert.equal((await races(page)).minds, 0)
      const { asked, made } = await minds(page)
      assert.deepEqual([asked, made], [when === 'one mind' ? 1 : RIVALS, 0])
      // Now the answers come. The heat has begun, so each mind that was asked for is closed again.
      await page.evaluate(() => window.__race.release())
      await page.waitForFunction((n) => window.__race.minds.freed === n, asked, {
        polling: 100,
        timeout: 30_000,
      })
      assert.equal((await advance(page, 5)).minds, 0)
      assert.deepEqual(await minds(page), { asked, made: asked, freed: asked })
      assert.equal(await page.evaluate(() => [...window.__race.open.values()].includes('mind')), false)
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
      await from.close()
    }
  })

test('a browser that cannot start the race worker races without minds, with no engine on the page', async () => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(url, options) {
        if (String(url).includes('race-worker')) throw new Error('no workers')
        super(url, options)
      }
    }
    // The page also compiles the small decoder of the models. The engine is 17 MB.
    for (const name of ['instantiate', 'instantiateStreaming', 'compile', 'compileStreaming']) {
      const real = WebAssembly[name]
      WebAssembly[name] = (source, ...rest) => {
        Promise.resolve(source).then((from) => {
          if (from?.url?.includes('/relate/') || from?.byteLength > 1e6) window.engineOnPage = true
        })
        return real.call(WebAssembly, source, ...rest)
      }
    }
  })
  try {
    const { page, errors } = await visit(context, from.origin + HEAT + '&device=quick')
    assert.equal(await known(page), false)
    await start(page)
    assert.equal((await races(page)).minds, 0)
    assert.equal(await page.evaluate(() => window.engineOnPage), undefined)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

const engineOnly = (fault) => (path) => (path.endsWith('.wasm') ? fault : null)
for (const [name, relate, heat = HEAT + '&device=quick'] of [
  ['blocked', () => 'drop'],
  ['missing', () => 'missing'],
  ['cut off halfway', engineOnly('cut')],
  ['damaged', engineOnly('short')],
  ['damaged and asked for', engineOnly('short'), ASKED],
])
  test(`with its engine ${name} a heat races as before, and says nothing`, async () => {
    const from = await site({ relate })
    const context = await visitor()
    await context.addInitScript(raceLine, false)
    try {
      const { page, errors, requests } = await visit(context, from.origin + heat)
      if (heat === ASKED) await fetched(page)
      await pause(3000)
      await start(page)
      // An address that asks for minds has no practice on the title: the race worker asks for the engine only
      // once the course is drawn, and ends without it. A slow machine may take seconds over that.
      if (heat === ASKED) await page.waitForFunction(() => window.__race.ended, null, { polling: 50 })
      const s = await races(page)
      assert.deepEqual([s.minds, s.rivals], [0, RIVALS])
      assert.deepEqual(errors, [])
      // The title asks once, the start once more, and what uses a file once. After that the heat leaves
      // the network alone.
      const times = Object.groupBy(requests, (path) => path)
      for (const [path, all] of Object.entries(times)) assert.ok(all.length <= 3, `${path}: ${all.length}`)
      const before = from.asked.length
      const workers = await made(page)
      await advance(page, 10)
      await pause(1000)
      assert.deepEqual(from.asked.slice(before), [])
      assert.equal(await made(page), workers)
      // The course's pack is for an engine that has started.
      const packs = from.asked.filter((path) => path.includes('.rl-'))
      assert.deepEqual(packs, [])
    } finally {
      await context.close()
      await from.close()
    }
  })

// Saves the game for offline play from the settings, and waits until it says that it is ready.
async function install(page) {
  await page.evaluate(() => document.getElementById('download').click())
  await page.waitForFunction(() =>
    /^(Ready offline|Could not save)/.test(document.getElementById('offlineStatus').textContent),
  )
  assert.match(await page.locator('#offlineStatus').textContent(), /^Ready offline/)
}
// The files of Relate that the service worker has saved.
const saved = (page) =>
  page.evaluate(async () => {
    const name = (await caches.keys()).find((key) => key.endsWith('relate'))
    if (!name) return []
    return (await (await caches.open(name)).keys()).map(({ url }) => url.replace(location.origin + '/', ''))
  })
const forget = async (context, page) => (await context.newCDPSession(page)).send('Network.clearBrowserCache')

test('installed and online once, the rivals have their minds with no network', async () => {
  const from = await site()
  const context = await visitor()
  try {
    const first = await visit(context, from.origin + '?e2e')
    await fetched(first.page)
    await install(first.page)
    // All but the debug tools: what the page fetches, and each course's pack and its loader.
    const wanted = await first.page.evaluate(
      () => document.querySelector('meta[name="relate"]').content.split(' ').length + 2 * 14,
    )
    for (const end = Date.now() + WAIT; Date.now() < end; await pause(200))
      if ((await saved(first.page)).length === wanted) break
    assert.equal((await saved(first.page)).length, wanted)
    // Only the service worker's copies are left.
    await forget(context, first.page)
    await first.page.close()
    await from.close()
    await context.setOffline(true)
    const { page, errors } = await visit(context, from.origin + HEAT + '&device=quick')
    assert.equal(await known(page), true)
    await start(page)
    await minded(page)
    assert.equal((await races(page)).minds, RIVALS)
    assert.deepEqual([...first.errors, ...errors], [])
  } finally {
    await context.close()
    await from.close()
  }
})

test('an install succeeds without the engine, and the heat then races without minds', async () => {
  const from = await site({ relate: engineOnly('missing') })
  const context = await visitor()
  try {
    const first = await visit(context, from.origin)
    await pause(3000)
    await install(first.page)
    await forget(context, first.page)
    await first.page.close()
    await from.close()
    await context.setOffline(true)
    const { page, errors } = await visit(context, from.origin + HEAT)
    await start(page)
    const s = await races(page)
    assert.deepEqual([s.minds, s.rivals], [0, RIVALS])
    assert.deepEqual([...first.errors, ...errors], [])
  } finally {
    await context.close()
    await from.close()
  }
})

// A career of one heat, as Back up career writes it.
const BACKUP = {
  format: 'glacier-rush-career',
  schema: 2,
  engine: 'test',
  nodes: [
    { id: 1, label: 'Meta', props: { schema: 2, engine: 'test' } },
    { id: 2, label: 'Rider', props: { id: 'player', name: 'You', kind: 'player' } },
    { id: 3, label: 'Rider', props: { id: 'rider-01', name: 'Rider One', kind: 'ai' } },
    {
      id: 4,
      label: 'Heat',
      props: { n: 1, run: 13, course: 'rising-wolf', at: 1_700_000_000_000, seed: 7 },
    },
  ],
  rels: [
    { a: 2, b: 4, type: 'RODE', props: { pos: 1, time: 91.5, score: 2000 } },
    { a: 3, b: 4, type: 'RODE', props: { pos: 2, time: 93.5, score: 1800 } },
    { a: 2, b: 3, type: 'BEAT', props: { n: 1 } },
  ],
}
// What else the game keeps in the browser.
const KEPT = { 'rush.best.rising-wolf': '{"score":2000}', 'rush.landing.basin': 'A' }

test('Delete history empties the career for good and leaves the rest', async () => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript((kept) => {
    for (const [key, value] of Object.entries(kept)) localStorage.setItem(key, value)
  }, KEPT)
  const settings = async (page) => {
    await page.locator('#settings').click()
    await page.locator('[data-page="install"]').click()
    await page.locator('#deleteCareer').waitFor({ state: 'visible' })
  }
  const says = (page, text) =>
    page.waitForFunction((t) => document.getElementById('careerStatus').textContent.startsWith(t), text)
  const question = (page) => page.locator('#setup p', { hasText: 'Delete the career history' })
  try {
    const { page, errors } = await visit(context, from.origin)
    await settings(page)
    await page.locator('#careerFile').setInputFiles({
      name: 'glacier-rush-career.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(BACKUP)),
    })
    await page.locator('#careerYes').click()
    await says(page, 'Career restored: 1 heat and 2 riders.')
    // The first answer keeps it.
    await page.locator('#deleteCareer').click()
    await question(page).waitFor({ state: 'visible' })
    assert.match(await question(page).textContent(), /1 heat and 2 riders/)
    await page.locator('#careerNo').click()
    await says(page, 'Career kept.')

    // Another tab cannot delete what this one holds.
    const other = await visit(context, from.origin)
    await settings(other.page)
    await other.page.locator('#deleteCareer').click()
    await says(other.page, 'Another tab holds the career.')
    await other.page.close()

    const profile = () =>
      page.evaluate(() => {
        const all = JSON.parse(localStorage.getItem('glacier.profile.v1') ?? '{}')
        return { ...all, onboarding: null }
      })
    const before = await profile()
    await page.locator('#deleteCareer').click()
    await page.locator('#careerYes').click()
    await says(page, 'Career history deleted.')

    await page.reload()
    await settings(page)
    await page.locator('#deleteCareer').click()
    await says(page, 'There is no career history to delete.')
    assert.equal(await question(page).isVisible(), false)
    assert.deepEqual(await profile(), before)
    for (const [key, value] of Object.entries(KEPT))
      assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), value)
    assert.deepEqual([...errors, ...other.errors], [])
  } finally {
    await context.close()
    await from.close()
  }
})
