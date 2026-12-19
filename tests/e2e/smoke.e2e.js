// Browser smoke test: loads the built game in headless Chromium, starts a Quick Run on
// two courses, skis until the skier is moving and fails on any page error. Also opens the offline
// file with every network request blocked. Run after `pnpm build` and `pnpm offline`.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'

const port = 4179
const origin = `http://127.0.0.1:${port}/`
const offline = new URL('../../Glacier-Rush.html', import.meta.url).href
// Software WebGL so the test runs on CI machines with no GPU.
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
// The older settings key, which src/controls.js migrates to glacier.controls.v2.
const STORAGE = 'glacier.controls.v1'
// Longest wait for any one game state on a slow runner.
const WAIT = 180_000
const frames = []

let server, browser

before(async () => {
  server = spawn(
    'pnpm',
    ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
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
  const summary = process.env.GITHUB_STEP_SUMMARY
  if (summary && frames.length) {
    const rows = frames.map((f) => `| ${f.name} | ${f.frames} | ${f.mean.toFixed(1)} | ${f.p95.toFixed(1)} |`)
    appendFileSync(
      summary,
      [
        '### Browser smoke (software WebGL, report only)',
        '',
        '| Run | Frames | Mean ms | p95 ms |',
        '|---|---|---|---|',
        ...rows,
        '',
      ].join('\n'),
    )
  }
})

// Opens the page, collects page errors and console errors, and returns a handle.
async function open(url, { blockNetwork = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 480, height: 270 } })
  // Lowest graphics preset with adaptive quality off, so software WebGL keeps up.
  await context.addInitScript(
    ([key]) => localStorage.setItem(key, JSON.stringify({ quality: 0, adaptive: false })),
    [STORAGE],
  )
  if (blockNetwork) await context.route(/^https?:/, (route) => route.abort())
  // Every request from the first, with its body, for the playtest log check.
  const requests = []
  context.on('request', (r) => requests.push({ url: r.url(), body: r.postData() ?? '' }))
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.goto(url)
  return { page, errors, requests, close: () => context.close() }
}

// Starts a Quick Run, waits out the countdown, then holds tuck until the skier is moving
// and the game has drawn ten more frames. Waits are on game state, not wall time: the
// race clock advances at most 0.12 s per drawn frame, and software WebGL on a CI runner
// can draw as slowly as one frame a second.
async function ski(page) {
  await page.locator('#start').click()
  await page.locator('#hud').waitFor({ state: 'visible', timeout: WAIT })
  await page.waitForFunction(() => document.getElementById('count').textContent === '', null, {
    timeout: WAIT,
  })
  await page.evaluate(() => {
    window.__frames = []
    const step = (ts) => {
      window.__frames.push(ts)
      if (window.__frames.length < 100_000) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(
    () => Number(document.getElementById('speed').textContent) > 0 && window.__frames.length > 10,
    null,
    { timeout: WAIT },
  )
  await page.keyboard.up('ArrowUp')
  return page.evaluate(() => {
    const ts = window.__frames
    const gaps = ts
      .slice(1)
      .map((t, i) => t - ts[i])
      .sort((a, b) => a - b)
    return {
      speed: Number(document.getElementById('speed').textContent),
      timer: document.getElementById('timer').textContent,
      frames: gaps.length,
      mean: gaps.reduce((s, g) => s + g, 0) / Math.max(1, gaps.length),
      p95: gaps[Math.floor(gaps.length * 0.95)] ?? 0,
    }
  })
}

for (const [name, query] of [
  ['Logan Pass', '?run=1'],
  ['Rising Wolf', '?run=rising-wolf'],
]) {
  test(`${name} starts a Quick Run and skis without page errors`, async () => {
    const { page, errors, close } = await open(origin + query)
    try {
      const run = await ski(page)
      frames.push({ name, ...run })
      assert.ok(run.speed > 0, `skier should be moving, speed ${run.speed}`)
      assert.notEqual(run.timer, '0:00.0', 'race clock should advance')
      assert.ok(run.frames >= 10, `expected the game to keep drawing, got ${run.frames} frames`)
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  })
}

test('the offline file starts a Quick Run with the network blocked', async () => {
  const { page, errors, close } = await open(offline + '?run=1', { blockNetwork: true })
  try {
    const run = await ski(page)
    assert.ok(run.speed > 0, `skier should be moving, speed ${run.speed}`)
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// Playtest log (#196): with ?playtest the run is logged on the device and exported as a file.
// No request may carry the log: every request's address and body are checked for its session id.
test('the playtest log is exported as a file and never leaves the page', async () => {
  const { page, errors, requests, close } = await open(origin + '?run=1&playtest=E2E')
  try {
    const run = await ski(page)
    assert.ok(run.speed > 0, `skier should be moving, speed ${run.speed}`)
    await page.locator('#pause').click()
    await page.getByRole('button', { name: 'Playtest log' }).click()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export file' }).click(),
    ])
    assert.match(download.suggestedFilename(), /^glacier-rush-playtest-E2E-\d{4}-\d{2}-\d{2}\.json$/)
    const exported = JSON.parse(await readFile(await download.path(), 'utf8'))
    assert.equal(exported.player, 'E2E')
    const session = exported.sessions.at(-1)
    assert.equal(session.runs[0].course, 'logan-pass')
    const stored = await page.evaluate(() => localStorage.getItem('rush.playtest'))
    assert.ok(stored.includes(session.id), 'the log is kept in this browser')
    // Wait for any request a click might have queued, then check them all.
    await page.waitForTimeout(500)
    const leaks = requests.filter(
      (r) =>
        r.url.includes(session.id) || r.body.includes(session.id) || r.body.includes('glacier-rush-playtest'),
    )
    assert.deepEqual(leaks, [])
    assert.ok(requests.length > 0, 'the check saw the page load its assets')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})
