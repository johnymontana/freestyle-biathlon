// Frame tests (#174): a soak of ten bench heats in one page on the web build and the offline
// file, a forced WebGL context loss, and the ?perf=1 readings. Run after `pnpm build` and
// `pnpm offline`.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'

const port = 4183
const origin = `http://127.0.0.1:${port}/`
const offline = new URL('../../Glacier-Rush.html', import.meta.url).href
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
// Software WebGL for CI. gc() and precise heap sizes let the soak compare memory.
const args = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--js-flags=--expose-gc',
  '--enable-precise-memory-info',
]
const STORAGE = 'glacier.controls.v1'
const WAIT = 600_000
// Ten course loads on software WebGL took 400 s on one CI runner and over 600 s on a slower one.
const SOAK_WAIT = 900_000
// Ten heats of two rivals, a quarter-second each after one warm-up frame: software WebGL
// takes most of a second a frame, and every heat loads the course again.
const SOAK = '?bench=logan-pass&rivals=2&heats=10&seconds=0.25&warmup=1&quality=0'
// The heap late in the soak, heats 7–10, may sit this much above its level early in it,
// heats 2–5. After a collection it still swings by about 15% between heats, the same way
// every run, so the lowest and highest levels are compared.
const DRIFT = 0.05

let server, browser

before(async () => {
  server = spawn(
    process.execPath,
    [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      stdio: 'ignore',
    },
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

async function open(url, { blockNetwork = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 480, height: 270 } })
  await context.addInitScript(
    ([key]) => localStorage.setItem(key, JSON.stringify({ quality: 0, adaptive: false })),
    [STORAGE],
  )
  if (blockNetwork) await context.route(/^https?:/, (route) => route.abort())
  const page = await context.newPage()
  const errors = []
  const requests = []
  page.on('request', (request) => requests.push(request.url()))
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.goto(url)
  return { page, errors, requests, close: () => context.close() }
}

async function soak(url, options) {
  const { page, errors, requests, close } = await open(url, options)
  try {
    await page.waitForFunction(() => window.benchReport, null, { timeout: SOAK_WAIT, polling: 1000 })
    const report = await page.evaluate(() => window.benchReport)
    assert.equal(report.error, undefined, report.error)
    assert.equal(report.soak.length, 10)
    // Every heat loads the course again, but the skier and wildlife are parsed once a page.
    if (url.startsWith('http'))
      for (const model of ['skier', 'wildlife'])
        assert.equal(requests.filter((u) => new RegExp(`/${model}-[\\w-]+\\.glb$`).test(u)).length, 1, model)
    const series = (key) => report.soak.map((s) => s[key])
    // Geometries and textures repeat exactly from heat to heat: none may be left over.
    for (const key of ['geometries', 'textures']) {
      const values = series(key)
      assert.ok(values[1] > 0, `${key} after the second heat: ${values[1]}`)
      assert.ok(
        Math.max(...values.slice(6)) <= Math.max(...values.slice(1, 5)),
        `${key} grew: ${values.join(', ')}`,
      )
    }
    // A leak raises both the lowest and the highest heap level.
    const heap = series('heap')
    for (const level of [Math.min, Math.max]) {
      const early = level(...heap.slice(1, 5))
      const late = level(...heap.slice(6))
      assert.ok(
        late <= early * (1 + DRIFT),
        `${level.name} heap over heats 7–10 is ${late}, ${((100 * (late - early)) / early).toFixed(1)}% above ${early} over heats 2–5: ${heap.join(', ')}`,
      )
    }
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
}

test('ten heats in one page leave heap, geometries and textures where the second left them', () =>
  soak(origin + SOAK))

test('the offline file passes the same soak with the network blocked', () =>
  soak(offline + SOAK, { blockNetwork: true }))

// Starts a Quick Run alone (?rivals=0) and holds tuck until the skier moves.
async function ski(page) {
  await page.locator('#start').click()
  // The rider select (#185): ride in your own kit.
  await page.locator('#panel > .primary').click()
  await page.waitForFunction(() => document.getElementById('count').textContent === '', null, {
    timeout: WAIT,
  })
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(() => Number(document.getElementById('speed').textContent) > 0, null, {
    timeout: WAIT,
  })
}

test('?perf=1 exposes draw counts and phase times to tests', async () => {
  const { page, errors, close } = await open(origin + '?run=1&rivals=0&perf=1')
  try {
    await ski(page)
    await page.waitForFunction(() => window.glacierPerf?.counts.calls > 0, null, { timeout: WAIT })
    const { counts, phases } = await page.evaluate(() => window.glacierPerf)
    for (const key of ['calls', 'triangles', 'programs', 'textures', 'geometries'])
      assert.ok(counts[key] > 0, key)
    assert.deepEqual(Object.keys(phases), ['simulate', 'minds', 'pose', 'placement', 'render'])
    assert.ok(await page.locator('#performance').isVisible())
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

test('a lost WebGL context pauses the run, and the run resumes once it is restored', async () => {
  const { page, errors, close } = await open(origin + '?run=1&rivals=0')
  try {
    await ski(page)
    await page.evaluate(() => {
      window.lose = document
        .querySelector('#view canvas')
        .getContext('webgl2')
        .getExtension('WEBGL_lose_context')
      window.lose.loseContext()
    })
    await page.locator('#contextNotice').waitFor({ state: 'visible', timeout: WAIT })
    const frozen = await page.locator('#timer').textContent()
    await page.waitForTimeout(1500)
    assert.equal(
      await page.locator('#timer').textContent(),
      frozen,
      'the race clock stops while the context is lost',
    )
    // Resume waits for the context: Escape leaves the run paused.
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    assert.equal(await page.locator('#timer').textContent(), frozen, 'Escape does not resume a lost context')
    assert.ok(await page.getByRole('button', { name: 'Resume' }).isVisible())
    await page.evaluate(() => window.lose.restoreContext())
    await page.locator('#contextNotice').waitFor({ state: 'detached', timeout: WAIT })
    await page.getByRole('button', { name: 'Resume' }).click()
    await page.waitForFunction((t) => document.getElementById('timer').textContent !== t, frozen, {
      timeout: WAIT,
    })
    // three logs the loss and the restore; nothing else may error.
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

test('a context that never returns leaves the page usable through the main menu', async () => {
  const { page, close } = await open(origin + '?run=1&rivals=0')
  try {
    await ski(page)
    await page.evaluate(() =>
      document
        .querySelector('#view canvas')
        .getContext('webgl2')
        .getExtension('WEBGL_lose_context')
        .loseContext(),
    )
    await page.locator('#contextNotice').waitFor({ state: 'visible', timeout: WAIT })
    await page.getByRole('button', { name: 'Main menu' }).click()
    await page.locator('#titleScene').waitFor({ state: 'visible', timeout: WAIT })
    assert.ok(await page.locator('#start').isVisible())
  } finally {
    await close()
  }
})
