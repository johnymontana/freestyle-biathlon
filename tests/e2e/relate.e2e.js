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
import { cast } from '../../src/rivals/personas.js'
import { grid } from '../grid.js'

const dist = fileURLToPath(new URL('../../dist/', import.meta.url))
// Software WebGL so the test runs on CI machines with no GPU.
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const STORAGE = 'glacier.controls.v1'
const WAIT = 180_000
const RIVALS = 3
const HEAT = `?run=13&rivals=${RIVALS}&e2e`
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
// it says so later. slow(rate) sets what all answers together may send, in bytes a second.
async function site({ relate = () => null } = {}) {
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
    const fault = path.startsWith('assets/relate/') ? await relate(path) : null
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
async function visitor({ saveData = false, drawn = true, difficulty = 'standard' } = {}) {
  const context = await browser.newContext({ viewport: { width: 480, height: 270 } })
  if (!drawn)
    await context.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype
      for (const draw of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'])
        gl[draw] = () => {}
    })
  await context.addInitScript(
    ([key, saving, difficulty]) => {
      localStorage.setItem(key, JSON.stringify({ quality: 0, adaptive: false, difficulty }))
      if (saving) Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
    },
    [STORAGE, saveData, difficulty],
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

test('a heat gives every rival a mind with nothing about Relate in the address', async () => {
  const from = await site()
  const context = await visitor()
  try {
    const { page, errors } = await visit(context, from.origin + HEAT)
    await fetched(page)
    // A mind is worth fetching before it is worth starting: the title only downloads.
    assert.deepEqual(page.workers(), [])
    await start(page)
    await minded(page)
    assert.equal((await races(page)).minds, RIVALS)
    assert.deepEqual(errors, [])
    // The page and its worker read what the title fetched, so nothing is sent twice.
    const engine = () => from.asked.filter((path) => path.endsWith('.wasm')).length
    assert.equal(engine(), 1, from.asked.join('\n'))

    // The engine has opened a field by now, so the next heat asks for its minds before the course.
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Main menu' }).click()
    const { waited } = await start(page)
    assert.ok(waited > 0)
    await minded(page)
    assert.equal((await races(page)).minds, RIVALS)
    assert.deepEqual(errors, [])
    await page.close()

    // Whoever comes back and starts at once has them too, with nothing sent again.
    const back = await visit(context, from.origin + HEAT)
    await start(back.page)
    await minded(back.page)
    assert.equal((await races(back.page)).minds, RIVALS)
    assert.equal(engine(), 1)
    assert.deepEqual(back.errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

// Compiling the engine takes a slow phone longer than a start may wait, so the worker does it while
// the player still chooses. A player who only flies or races alone gets no worker.
test('the race worker has its engine before the player has picked a rider or an event', async () => {
  const from = await site()
  const context = await visitor()
  const ready = async (page) => {
    if (!page.workers().length) await page.waitForEvent('worker')
    const [worker] = page.workers()
    assert.match(worker.url(), /race-worker/)
    // The engine is asked for once and answered before any heat.
    await page.waitForFunction(() => window.raceStarted)
    assert.equal(page.workers().length, 1)
  }
  try {
    await context.addInitScript(() => {
      window.Worker = new Proxy(Worker, {
        construct(Worker, args) {
          const worker = new Worker(...args)
          worker.addEventListener('message', ({ data }) => (window.raceStarted ||= data.result === true))
          return worker
        },
      })
    })
    const title = async (query) => {
      const { page, errors } = await visit(context, from.origin + query)
      await fetched(page)
      return { page, errors }
    }
    for (const [query, button] of [
      ['?run=13&rivals=3&e2e&prerace', '#start'],
      ['?run=13&format=pursuit&e2e&prerace', '#start'],
      ['?run=13&e2e&prerace', '#circuit'],
    ]) {
      const { page, errors } = await title(query)
      await page.locator('#tour').click()
      await pause(300)
      assert.deepEqual(page.workers(), [], 'the tour starts no worker')
      await page.keyboard.press('Escape')
      await page.locator(button).click()
      await ready(page)
      assert.deepEqual(errors, [])
      await page.close()
    }
    for (const [query, button] of [
      ['?run=13&format=time&e2e&prerace', '#start'],
      ['?run=13&rivals=3&relate=0', '#start'],
      ['?run=13&relate=0', '#circuit'],
    ]) {
      const { page } = await (query.includes('relate=0') ? visit(context, from.origin + query) : title(query))
      await page.locator(button).click()
      await pause(500)
      assert.deepEqual(page.workers(), [], query)
      await page.close()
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
    const { page, errors, requests } = await visit(context, from.origin + HEAT)
    await start(page)
    from.slow(Infinity)
    assert.equal((await races(page)).minds, 0)
    assert.deepEqual(pack(requests), [], 'a heat without the engine asks for no course pack')
    // The download goes on beside the race.
    await fetched(page)
    let s
    for (let i = 0; i < 200 && s?.phase !== 'done'; i++)
      s = await page.evaluate(() => window.__rush.advance(2, { pilot: true }))
    assert.equal(s.phase, 'done')
    assert.equal(s.minds, 0, 'minds never join a heat that has begun')
    await page.locator('#standings').waitFor({ state: 'visible' })
    assert.equal(await page.locator('#heatStory').textContent(), '')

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
// heat's graphs are seeded as a whole. Those made with `create` are the practice minds'.
const raceLine = (held) => {
  const waiting = []
  const race = (window.__race = {
    open: new Map(),
    created: 0,
    freed: 0,
    ended: false,
    held,
    release() {
      race.held = false
      for (const answer of waiting.splice(0)) answer()
    },
  })
  const ops = new Map()
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options)
      this.race = String(url).includes('race-worker')
    }
    set onmessage(hear) {
      super.onmessage = (event) => {
        const answer = () => {
          const { id, result } = event.data
          const op = ops.get(id)
          if ((op === 'seed' || op === 'create') && result != null) race.open.set(JSON.stringify(result), op)
          if (op === 'create') race.created++
          hear(event)
        }
        if (this.race && race.held) waiting.push(answer)
        else answer()
      }
    }
    postMessage(message, ...rest) {
      if (this.race) ops.set(message.id, message.op)
      if (this.race && message.op === 'free' && race.open.delete(JSON.stringify(message.handle))) race.freed++
      super.postMessage(message, ...rest)
    }
    terminate() {
      if (this.race) race.ended = true
      super.terminate()
    }
  }
}

test('an engine that never answers holds up no start, and minds that open late are freed', async () => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript(raceLine, true)
  try {
    const { page, errors } = await visit(context, from.origin + HEAT)
    await fetched(page)
    await start(page)
    // The page ends a worker after 30 seconds of silence. The start did not wait for that.
    assert.equal(await page.evaluate(() => window.__race.ended), false)
    assert.equal((await races(page)).minds, 0)
    // Now the answers come. The heat has begun, so its minds are closed again.
    await page.evaluate(() => window.__race.release())
    await page.waitForFunction((n) => window.__race.freed >= n, RIVALS, { polling: 100, timeout: 30_000 })
    assert.equal((await advance(page, 5)).minds, 0)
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
    const { page, errors } = await visit(context, from.origin + HEAT)
    await fetched(page)
    await start(page)
    assert.equal((await races(page)).minds, 0)
    assert.equal(await page.evaluate(() => window.engineOnPage), undefined)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

// A Quick Run's line-up card (#185) holds the countdown until the player presses Start. Nothing waits for
// Relate: files and minds may come in behind the card and while the race counts down.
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
// Once the first rider has left the start they stay out.
for (const [name, goes, minds] of [
  ['behind the line-up card', async () => {}, RIVALS],
  ['during the countdown', fromCard, RIVALS],
  ['after the start of the race', async (page) => (await fromCard(page), await races(page)), 0],
])
  test(`files that come in ${name} give its rivals ${minds ? 'their' : 'no'} minds`, async () => {
    let arrive
    const gate = new Promise((resolve) => (arrive = () => resolve(null)))
    const from = await site({ relate: () => gate })
    const context = await visitor()
    try {
      const { page, errors } = await visit(context, from.origin + HEAT + '&prerace')
      await toCard(page)
      await goes(page)
      assert.equal((await state(page)).minds, 0)
      arrive()
      await fetched(page)
      if (minds) await minded(page)
      if (await page.locator('#panel .lineupCard').isVisible()) await fromCard(page)
      // The race worker has compiled the engine long before this is over.
      assert.equal((await advance(page, 5)).minds, minds)
      await pause(3000)
      assert.equal((await advance(page, 5)).minds, minds)
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
      await from.close()
    }
  })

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

test('no rival has it in for the player at Relaxed, nor without minds', async () => {
  for (const { difficulty, query } of [{ difficulty: 'relaxed' }, { query: '&relate=0' }]) {
    const from = await site()
    const context = await visitor({ drawn: false, difficulty })
    try {
      const { page, errors } = await visit(context, from.origin + HEAT + '&prerace' + (query ?? ''))
      if (!query) await fetched(page)
      await toCard(page)
      if (query) await pause(3000)
      else {
        await minded(page)
        await toldRight(page, page.locator('#panel > .gateTips'))
      }
      assert.match(await page.locator('#panel .lineupCard').textContent(), /Bram/)
      assert.deepEqual(await grudges(page), [])
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
      await from.close()
    }
  }
})

test('the line-up card shows what the rivals told the player, and Start stays where it is', async () => {
  let arrive
  const gate = new Promise((resolve) => (arrive = () => resolve(null)))
  const from = await site({ relate: () => gate })
  const context = await visitor({ drawn: false })
  try {
    const { page, errors } = await visit(context, from.origin + HEAT + '&prerace')
    const button = page.locator('#panel > .primary')
    const place = async () => {
      const { x, y } = await button.boundingBox()
      return [Math.round(x), Math.round(y)]
    }
    await page.setViewportSize({ width: 1280, height: 720 })
    await toCard(page)
    // The card as it is without them: the same height with no line and no heading.
    const height = () => page.locator('#panel').evaluate((panel) => panel.offsetHeight)
    const [before, at] = [await height(), await place()]
    arrive()
    await fetched(page)
    await minded(page)
    const card = page.locator('#panel > .gateTips')
    await card.locator('li').first().waitFor()
    const lines = await toldRight(page, card)
    // One of the three starts with a grudge (#457). They told the player nothing, and the card says so.
    assert.deepEqual(await grudges(page), ['Bram Kettle: Has it in for you and will tell you nothing.'])
    assert.doesNotMatch(lines.join(), /Bram/)
    assert.ok((await height()) > before)
    assert.deepEqual(await place(), at)
    assert.ok(await button.evaluate((el) => el === document.activeElement), 'Start keeps the focus')
    assert.equal(await card.getAttribute('role'), 'status')
    // Start does not wait, and the countdown repeats the lines without reading them out again.
    await fromCard(page)
    const over = page.locator('#hud > .gateTips')
    await over.locator('li').first().waitFor()
    assert.deepEqual(await over.locator('li').allTextContents(), lines)
    assert.equal(await over.getAttribute('role'), null)
    // They leave with the player.
    await races(page)
    await over.waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

// A Circuit heat has shown its line-up before the course loads, so no card holds its countdown.
test('a Circuit heat shows it over the countdown, and a course with neither ice nor wells nothing', async () => {
  const from = await site()
  const context = await visitor({ drawn: false })
  await context.addInitScript(() => {
    const medals = { 'logan-pass': 'gold', 'bowman-lake': 'gold' }
    localStorage.setItem('glacier.profile.v1', JSON.stringify({ version: 2, medals }))
  })
  try {
    // The countdown a little at a time, as frames would: the riders' answers come in between.
    const count = async (page, until) => {
      for (let i = 0; i < 150 && !(await until()); i++) {
        assert.equal((await advance(page, 1 / 120)).phase, 'count')
        await pause(10)
      }
    }
    const { page, errors } = await visit(context, from.origin + '?e2e')
    await fetched(page)
    await page.locator('#circuit').click()
    await page.locator('[data-course="iceberg-lake"]').click()
    await page.getByRole('button', { name: /^Race / }).click()
    await page.waitForFunction(
      () => {
        const s = window.__rush.state()
        return s?.phase === 'count' && s.rivals > 0 && s.minds === s.rivals
      },
      null,
      { polling: 100 },
    )
    assert.equal(await page.locator('#overlay').isVisible(), false)
    const over = page.locator('#hud > .gateTips')
    await count(page, () => over.isVisible())
    await toldRight(page, over)
    assert.equal(await over.getAttribute('role'), 'status')
    // Whoever leaves the heat then leaves the lines too.
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Main menu' }).click()
    await over.waitFor({ state: 'detached' })
    await page.close()

    const plain = await visit(context, from.origin + HEAT.replace('run=13', 'run=1'))
    await fetched(plain.page)
    await start(plain.page)
    await minded(plain.page)
    await count(plain.page, async () => false)
    // The rivals told the player of other things, which the read leaves out.
    assert.deepEqual(await plain.page.evaluate(() => window.__rush.tips()), [])
    const box = plain.page.locator('#hud > .gateTips')
    assert.equal(await box.textContent(), '')
    assert.equal(await box.isVisible(), false)
    // But the page has the region all along, for a screen reader to notice the first text in it.
    assert.notEqual(await box.evaluate((el) => getComputedStyle(el).display), 'none')
    assert.deepEqual([...errors, ...plain.errors], [])
  } finally {
    await context.close()
    await from.close()
  }
})

// The engine is used once, and leaves nothing behind, while the player looks at the riders. Whoever then
// presses Start on the card at once gets the countdown at once, and rivals that all have minds or none.
test('Start pressed on the card at once waits for no mind', async () => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript(raceLine, false)
  try {
    const { page, errors } = await visit(context, from.origin + HEAT + '&prerace')
    await fetched(page)
    await page.locator('#start').click()
    await page.locator('#panel > .riderCard').first().waitFor()
    await page.waitForFunction(() => window.__race.freed === 3, null, { polling: 50 })
    assert.equal(await page.evaluate(() => window.__race.open.size), 0)
    await page.keyboard.press('Enter')
    await page.locator('#panel .lineupCard').waitFor()
    await fromCard(page)
    const { minds } = await races(page)
    assert.ok(minds === 0 || minds === RIVALS, `${minds} minds`)
    await pause(3000)
    assert.equal((await advance(page, 5)).minds, minds)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

test('a player who goes on in the middle of the practice ends it and has it freed', async () => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript(raceLine, false)
  try {
    const { page, errors } = await visit(context, from.origin + HEAT + '&prerace')
    await fetched(page)
    await page.locator('#start').click()
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          const look = () => {
            if (!window.__race.open.size) return setTimeout(look, 1)
            document.querySelector('#panel > .primary').click()
            resolve()
          }
          look()
        }),
    )
    await page.locator('#panel .lineupCard').waitFor()
    await minded(page)
    const race = () => page.evaluate(() => ({ ...window.__race, open: [...window.__race.open.values()] }))
    const { created, freed, open } = await race()
    assert.deepEqual([created, freed], [1, 1])
    assert.ok(open.length >= RIVALS && !open.includes('create'), open.join())
    await fromCard(page)
    assert.equal((await races(page)).minds, RIVALS)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

// Ride alone on the rider select (ADR 0063) needs no engine, and a player who changes their mind back has
// the practice from its start.
test('a player who chooses to ride alone in the middle of the practice ends it, and may take it up again', async () => {
  const from = await site()
  const context = await visitor()
  await context.addInitScript(raceLine, false)
  try {
    const { page, errors } = await visit(context, from.origin + '?run=13&e2e&prerace')
    await fetched(page)
    await page.locator('#start').click()
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          const look = () => {
            if (!window.__race.open.size) return setTimeout(look, 1)
            document.querySelector('.company [data-alone="true"]').click()
            resolve()
          }
          look()
        }),
    )
    const freed = (n) => page.waitForFunction((n) => window.__race.freed === n, n, { polling: 50 })
    const race = () => page.evaluate(() => [window.__race.created, window.__race.freed])
    await freed(1)
    await pause(1000)
    assert.deepEqual(await race(), [1, 1])
    await page.locator('.company [data-alone="false"]').click()
    await freed(4)
    await page.locator('.company [data-alone="true"]').click()
    await page.locator('#panel > .primary').click()
    await page.waitForFunction(() => window.__rush.state()?.phase === 'count')
    const s = await races(page)
    assert.deepEqual([s.rivals, s.minds, s.waited], [0, 0, 0])
    assert.deepEqual(await race(), [4, 4])
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    await from.close()
  }
})

const engineOnly = (fault) => (path) => (path.endsWith('.wasm') ? fault : null)
for (const [name, relate] of [
  ['blocked', () => 'drop'],
  ['missing', () => 'missing'],
  ['cut off halfway', engineOnly('cut')],
  ['damaged', engineOnly('short')],
])
  test(`with its engine ${name} a heat races as before, and says nothing`, async () => {
    const from = await site({ relate })
    const context = await visitor()
    try {
      const { page, errors, requests } = await visit(context, from.origin + HEAT)
      await pause(3000)
      await start(page)
      const s = await races(page)
      assert.deepEqual([s.minds, s.rivals], [0, RIVALS])
      assert.deepEqual(errors, [])
      // The title asks once, the start once more, and what uses a file once. After that the heat leaves
      // the network alone.
      const times = Object.groupBy(requests, (path) => path)
      for (const [path, all] of Object.entries(times)) assert.ok(all.length <= 3, `${path}: ${all.length}`)
      const before = from.asked.length
      await advance(page, 10)
      await pause(1000)
      assert.equal(from.asked.length, before)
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
    const { page, errors } = await visit(context, from.origin + HEAT)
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
