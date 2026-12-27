// Browser smoke test: loads the built game in headless Chromium, starts a Quick Run, skis until
// the skier is moving and fails on any page error. Run after `pnpm build` and `pnpm offline`.
// The field tests (#198) race a seeded heat of five rivals to the finish on both builds, with
// Relate on and off, check the standings and the replay, and race once more by touch on a phone.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const port = 4179
const origin = `http://127.0.0.1:${port}/`
const offline = new URL('../../Glacier-Rush.html', import.meta.url).href
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
// Software WebGL so the test runs on CI machines with no GPU.
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
// The older settings key, which src/controls.js migrates to glacier.controls.v2.
const STORAGE = 'glacier.controls.v1'
// Longest wait for any one game state on a slow runner.
const WAIT = 180_000
const frames = []
// Screenshots CI keeps as an artifact (.github/workflows/ci.yml).
const shots = new URL('../../test-results/e2e/', import.meta.url)
mkdirSync(shots, { recursive: true })
const snap = (page, name) => page.screenshot({ path: new URL(name + '.png', shots).pathname })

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
async function open(url, { blockNetwork = false, phone = false, tour } = {}) {
  const context = await browser.newContext(
    phone
      ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }
      : { viewport: { width: 480, height: 270 } },
  )
  // Lowest graphics preset with adaptive quality off, so software WebGL keeps up.
  await context.addInitScript(
    ([key]) => localStorage.setItem(key, JSON.stringify({ quality: 0, adaptive: false })),
    [STORAGE],
  )
  // A saved tour to continue.
  if (tour) await context.addInitScript((t) => localStorage.setItem('rush.tour', t), JSON.stringify(tour))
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

// Starts a Quick Run alone, waits out the countdown, then holds tuck until the skier is moving
// and the game has drawn ten more frames. Waits are on game state, not wall time: the
// race clock advances at most 0.12 s per drawn frame, and software WebGL on a CI runner
// can draw as slowly as one frame a second.
async function ski(page) {
  await page.locator('#start').click()
  // The rider select (#185): ride in your own kit.
  await page.locator('#panel > .primary').click()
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

// The one test of the real frame loop, which the field tests below step past: they cover Rising
// Wolf and the offline file, and tests/e2e/quick-run.e2e.js covers a race with rivals.
for (const [name, query] of [['Logan Pass', '?run=1&rivals=0']]) {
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

// Playtest log (#196): with ?playtest the run is logged on the device and exported as a file.
// No request may carry the log: every request's address and body are checked for its session id.
test('the playtest log is exported as a file and never leaves the page', async () => {
  const { page, errors, requests, close } = await open(origin + '?run=1&rivals=0&playtest=E2E')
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

// Flight rules 2 is the tour's default and ?flight=1 keeps rules 1 (ADR 0049). The web build fetches
// the rules 2 chunk only for a rules 2 flight; the offline file carries it inline.
for (const [name, url, rules, options] of [
  ['web build', origin, '2'],
  ['web build with ?flight=1', origin + '?flight=1', '1'],
  ['web build with ?flight=2', origin + '?flight=2', '2'],
  ['offline file', offline, '2', { blockNetwork: true }],
])
  test(`a new tour on the ${name} flies flight rules ${rules} without page errors`, async () => {
    const { page, errors, requests, close } = await open(url, options)
    try {
      await page.locator('#tour').click()
      await page.getByRole('button', { name: 'New tour' }).click()
      // The first tour offers flight school (#354).
      if (rules === '2') await page.getByRole('button', { name: 'Skip' }).click()
      await page.waitForFunction(() => document.getElementById('flight').dataset.rules, null, {
        timeout: WAIT,
      })
      assert.equal(await page.evaluate(() => document.getElementById('flight').dataset.rules), rules)
      if (!options) {
        const fetched = requests.some((r) => /\/assets\/flight-rules2-[\w-]{8}\.js$/.test(r.url))
        assert.equal(fetched, rules === '2', 'the rules 2 chunk loads only for rules 2')
      }
      // A run picked on the map from the pause menu goes back there, unless rules 2 has a card for it.
      if (rules === '2') await page.getByRole('button', { name: 'Ready' }).click({ timeout: WAIT })
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Flight map', exact: true }).click()
      await page.locator('#lineList button', { hasText: 'Many Glacier' }).click()
      await page.locator('#select').click()
      const title = rules === '2' ? 'Leg to 04 Many Glacier' : 'Paused'
      await page.getByRole('heading', { name: title }).waitFor({ timeout: WAIT })
      await snap(page, `tour-flight-rules-${rules}-${name.replace(/\W+/g, '-')}`)
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  })

// A lift-off from Mount Brown, where the rotor wash, the flat light and the landing stake (#349) all
// draw, in each of the three views. The screenshots are for a person to look at.
test('a take-off from Mount Brown draws the whiteout, flat light and stake in every view', async () => {
  const tour = {
    site: 'drop-mount-brown',
    role: 'drop',
    objective: 'mount-brown',
    choices: ['mount-brown'],
    landing: { points: 80, grade: 'A' },
    completed: {},
  }
  const { page, errors, close } = await open(origin, { tour })
  try {
    await page.locator('#tour').click()
    await page.getByRole('button', { name: 'Continue tour' }).click()
    await page.getByRole('button', { name: 'Take off' }).click({ timeout: WAIT })
    await page.keyboard.down('w')
    for (const view of ['chase', 'cockpit', 'downward']) {
      await page.waitForTimeout(1500)
      await snap(page, 'tour-mount-brown-' + view)
      await page.keyboard.press('KeyC')
    }
    assert.equal(await page.evaluate(() => document.getElementById('flight').dataset.rules), '2')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// The field (#198). With ?e2e the page steps the race only through window.__rush (src/e2e.js), in
// fixed slices, so a seeded heat finishes the same way on any machine and at any frame rate.
const RIVALS = 5
const SEED = 7
const field = (course, extra = '') => `?run=${course}&rivals=${RIVALS}&e2e&seed=${SEED}${extra}`
const advance = (page, seconds, pilot = false) =>
  page.evaluate(([s, p]) => window.__rush.advance(s, { pilot: p }), [seconds, pilot])
// Waits until the page has drawn `n` more frames, so the HUD and the scene show the last step.
const drawn = (page, n = 3) =>
  page.evaluate(
    (count) =>
      new Promise((resolve) => {
        const step = () => (--count > 0 ? requestAnimationFrame(step) : resolve())
        requestAnimationFrame(step)
      }),
    n,
  )

// Starts the heat by click or tap and waits for the race to exist. With `minds` it first lets the title
// fetch Relate, as it has for a player who takes a moment, and then waits until every rival has its mind:
// a heat waits for neither. With `card` it goes by the rider select and the line-up card, and the minds
// open behind that.
async function startField(page, { tap = false, minds = false, card = false } = {}) {
  const minded = () =>
    page.waitForFunction(
      () => {
        const { minds, rivals } = window.__rush.state()
        return minds === rivals
      },
      null,
      { polling: 50, timeout: WAIT },
    )
  if (minds) await page.waitForFunction(() => window.__rush?.fetched(), null, { polling: 200, timeout: WAIT })
  const start = page.locator('#start')
  if (tap) await start.tap()
  else await start.click()
  if (card) {
    await page.locator('#panel > .primary').click()
    await page.locator('#panel .lineupCard').waitFor({ timeout: WAIT })
    await minded()
    await page.locator('#panel > .primary').click()
    await page.locator('#overlay').waitFor({ state: 'hidden', timeout: WAIT })
  }
  await page.locator('#hud').waitFor({ state: 'visible', timeout: WAIT })
  await page.waitForFunction(() => window.__rush?.state()?.phase === 'count', null, { timeout: WAIT })
  if (minds) await minded()
}

// Runs the countdown, then `hold` holds tuck from the gun for three seconds of race time.
async function scriptedStart(page, hold) {
  let s = await advance(page, 0)
  for (let i = 0; i < 20 && s.phase === 'count'; i++) s = await advance(page, 0.5)
  assert.equal(s.phase, 'ski', 'the countdown ends')
  assert.equal(s.rivals, RIVALS, 'the heat has its rivals')
  await hold(true)
  s = await advance(page, 3)
  await hold(false)
  assert.ok(s.speed > 0, `skier should be moving, speed ${s.speed}`)
  assert.ok(s.tuck > 0.5, `the held tuck reaches the race, tuck ${s.tuck}`)
  // The HUD shows the player's place among six once it has drawn.
  await drawn(page)
  assert.match(
    await page.locator('#placeNum').textContent(),
    new RegExp(`^[1-${RIVALS + 1}] / ${RIVALS + 1}$`),
  )
  return s
}

// The pilot races the player to the finish in two-second slices, noting each phase it passes.
async function pilotToFinish(page) {
  const phases = new Set()
  let s
  for (let i = 0; i < 400; i++) {
    s = await advance(page, 2, true)
    phases.add(s.phase)
    if (s.phase === 'done') break
  }
  assert.equal(
    s.phase,
    'done',
    `the player finishes; reached ${Math.round(s.d)} of ${Math.round(s.length)} m`,
  )
  assert.ok(phases.has('range'), 'the player passes through a range')
  assert.ok(s.hits > 0, 'the player hits targets at the range')
  assert.ok((s.events.overtake ?? 0) > 0, `someone passes someone: ${JSON.stringify(s.events)}`)
  assert.ok(s.settled, 'the rest of the field is run out')
  return s
}

// The finishing order, as the results panel shows it and as the heat ranks it.
async function standings(page, s) {
  const rows = s.standings
  assert.equal(rows.length, RIVALS + 1)
  assert.deepEqual(
    rows.map((r) => r.place),
    rows.map((_, i) => i + 1),
  )
  assert.equal(rows.filter((r) => r.player).length, 1)
  assert.ok(
    rows.every((r) => r.finished),
    'every rider finishes',
  )
  const table = page.locator('#standings tbody tr')
  await table.nth(RIVALS).waitFor({ timeout: WAIT })
  // The field came home between two frames: the panel shows it as final from the next one on.
  await page.waitForFunction(
    () => !document.getElementById('standings').textContent.includes('Racing'),
    null,
    { timeout: WAIT },
  )
  assert.equal(await table.count(), RIVALS + 1)
  const shown = await table.allTextContents()
  rows.forEach((r, i) => assert.ok(shown[i].includes(r.name), `row ${i + 1} is ${r.name}: ${shown[i]}`))
  return rows.map((r) => [r.place, r.id, r.time.toFixed(3), r.score])
}

// Each course's standings by seed. Without minds the same seed gives the same heat from every build and
// input, to the last digit, and so does a heat with minds in which no decision (an intent) has taken effect.
// Decisions change it. Their answers come in real time, so in play two live heats of a seed can differ.
// Here an answer can only arrive between two slices of advance(), and the heat came out the same in seven
// runs, three of them on a busy machine, though the number of turns varied. So it runs twice and must repeat,
// once without the line-up card and once with the minds there while it is up.
const results = new Map()
function same(course, label, s, order, minds) {
  assert.equal(s.minds, minds, `${label}: rivals with a mind`)
  assert.equal(s.turns > 0, minds > 0, `${label}: ${s.turns} turns of minds`)
  const times = order.map(([, , time]) => Number(time))
  assert.deepEqual(
    times,
    times.toSorted((a, b) => a - b),
    `${label}: places by time`,
  )
  if (s.intents) {
    assert.ok(minds, `${label}: ${s.intents} decisions without a mind`)
    console.log(`${course}, ${label}: ${s.intents} decisions in ${s.turns} turns`)
  }
  const heat = course + (s.intents ? ', with decisions' : '')
  if (!results.has(heat)) results.set(heat, { label, order })
  const first = results.get(heat)
  assert.deepEqual(order, first.order, `${label} gives the standings ${first.label} gave`)
}

// Replay: a moment near the start, where rivals ski beside the player, then seek forward and back
// to it again. Every skier drawn there must take the same pose, in full or as a stand-in. A rival
// out of view is hidden, so at least one is drawn.
async function replayPoses(page) {
  await page.getByRole('button', { name: 'Watch replay' }).click()
  await page.locator('#replay').waitFor({ state: 'visible', timeout: WAIT })
  const end = Number(await page.locator('#replaySeek').getAttribute('max'))
  const seek = async (t) => {
    await page.locator('#replaySeek').evaluate((el, v) => {
      el.value = v
      el.dispatchEvent(new Event('input'))
    }, t)
    await drawn(page)
    return page.evaluate(() => window.__rush.poseHashes())
  }
  const start = await seek(4)
  assert.equal(start.length, RIVALS + 1, 'the replay holds the player and every rival')
  assert.ok(
    start.slice(1).some((h) => h !== 'hidden'),
    `a rival is drawn: ${start}`,
  )
  await snap(page, 'replay')
  const later = await seek(end / 2)
  assert.notDeepEqual(later, start, 'the poses change along the run')
  assert.deepEqual(await seek(4), start, 'seeking back gives the same poses')
}

for (const [course, query] of [
  ['Logan Pass', 'logan-pass'],
  ['Rising Wolf', 'rising-wolf'],
]) {
  for (const [label, url, options, minds] of [
    ['web build without Relate', origin + field(query, '&relate=0'), {}, 0],
    ['offline file', offline + field(query), { blockNetwork: true }, 0],
    // The address asks for minds, so that how quick the machine is does not decide it.
    ['web build', origin + field(query, '&relate=1'), {}, RIVALS],
    ...(course === 'Rising Wolf'
      ? [
          [
            'web build, by the line-up card',
            origin + field(query, '&relate=1&prerace'),
            { card: true },
            RIVALS,
          ],
        ]
      : []),
  ]) {
    test(`${course}, ${label}: a seeded heat of ${RIVALS} rivals races to the finish`, async () => {
      const { page, errors, close } = await open(url, options)
      try {
        await startField(page, { minds: minds > 0, card: options.card })
        await scriptedStart(page, (on) => (on ? page.keyboard.down('ArrowUp') : page.keyboard.up('ArrowUp')))
        const s = await pilotToFinish(page)
        same(course, label, s, await standings(page, s), minds)
        await snap(page, `${query}-${label.replaceAll(' ', '-')}`)
        if (course === 'Logan Pass' && label === 'web build') await replayPoses(page)
        assert.deepEqual(errors, [])
      } catch (error) {
        await snap(page, `failed-${query}-${label.replaceAll(' ', '-')}`).catch(() => {})
        throw error
      } finally {
        await close()
      }
    })
  }
}

// With ?relate=0 nothing of Relate loads (ADR 0062): no run may fetch a file under assets/relate/,
// where vite.config.js puts every lazy Relate chunk, course pack and the WebAssembly. Each page is
// followed to its countdown, past the loading screen that opens the course's world, then into the
// race. The page that asks for Relate shows that the check can see those files.
const RELATE_FILES = [/\/pack-[\w-]+\.js$/, /\/rising-wolf\.rl-[\w-]+\.gz$/, /\.wasm$/]
for (const [name, query, wanted] of [
  ['a run alone with ?relate=0', '?run=1&rivals=0&relate=0&e2e', []],
  ['a heat on Logan Pass with ?relate=0', '?run=1&rivals=3&relate=0&e2e', []],
  ['a heat on Rising Wolf with ?relate=0', '?run=13&rivals=3&relate=0&e2e', []],
  ['a Pursuit with ?relate=0', '?run=1&format=pursuit&relate=0&e2e', []],
  ['a heat with ?relate=1', '?run=13&rivals=3&relate=1&e2e', RELATE_FILES],
])
  test(`${name} requests ${wanted.length ? 'its Relate files' : 'no Relate file'}`, async () => {
    const { page, errors, requests, close } = await open(origin + query)
    try {
      // A heat that starts before the title has fetched the engine goes without it and asks for no
      // course pack (tests/e2e/relate.e2e.js).
      await startField(page, { minds: wanted.length > 0 })
      let s
      for (let i = 0; i < 20 && (s = await advance(page, 0.5)).phase === 'count'; i++);
      assert.equal(s.phase, 'ski', 'the countdown ends')
      await advance(page, 3)
      const files = () => requests.map((r) => r.url).filter((url) => /\/assets\/relate\/|\.wasm$/.test(url))
      // Time for a request the last steps might have queued, and for a slow runner to ask for each
      // wanted file.
      await page.waitForTimeout(500)
      const missing = () => wanted.filter((file) => !files().some((url) => file.test(url)))
      for (const end = Date.now() + WAIT; missing().length && Date.now() < end;)
        await page.waitForTimeout(100)
      assert.deepEqual(missing(), [])
      if (!wanted.length) assert.deepEqual(files(), [])
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  })

// The pre-race flow (#185) with ?prerace: the rider select, then the line-up card holding the start.
const prerace = (course) => field(course, '&prerace')
const lineupRows = (page) => page.locator('#panel .lineupCard li').allTextContents()

test('the pre-race flow by keyboard: three inputs from the title to the start', async () => {
  const { page, errors, close } = await open(origin + prerace('logan-pass'))
  try {
    await page.locator('#start').waitFor({ state: 'visible', timeout: WAIT })
    // 1: Enter on the title opens Quick Run's rider select, focus on riding in your own kit.
    await page.keyboard.press('Enter')
    await page.locator('#panel > .riderCard').first().waitFor({ timeout: WAIT })
    assert.equal(await page.locator('#panel > .riderCard').count(), 13, 'your own kit and the cast of 12')
    // 2: Enter rides; the course loads under the line-up card.
    await page.keyboard.press('Enter')
    await page.locator('#panel .lineupCard').waitFor({ timeout: WAIT })
    const rows = await lineupRows(page)
    assert.equal(rows.length, RIVALS + 1)
    assert.match(rows[0], /^You/)
    assert.match(await page.locator('#panel .courseCard').textContent(), /Logan Pass/)
    // The par is the field's under rules 3, which the heat races (#328).
    const { rulesPar } = JSON.parse(
      await readFile(new URL('../../src/assets/lines/logan-pass.json', import.meta.url), 'utf8'),
    )
    const shown = await page.locator('#panel .courseCard div', { hasText: 'Par' }).locator('b').textContent()
    const [minutes, seconds] = shown.split(':').map(Number)
    assert.ok(Math.abs(minutes * 60 + seconds - rulesPar['3'].field.at(-1)) < 0.1, shown)
    // The countdown waits for the card.
    await drawn(page, 10)
    assert.equal(await page.locator('#count').textContent(), '3')
    // 3: Enter starts.
    await page.keyboard.press('Enter')
    await page.locator('#overlay').waitFor({ state: 'hidden', timeout: WAIT })
    assert.equal((await advance(page, 0)).phase, 'count')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

test('the pre-race flow by touch: ride as a cast rider, who leaves the field', async () => {
  const { page, errors, close } = await open(origin + prerace('logan-pass'), { phone: true })
  try {
    await page.locator('#start').tap()
    const juno = page.locator('#panel > .riderCard[data-rider="rider-11"]')
    await juno.tap()
    await page.locator('#panel .lineupCard').waitFor({ timeout: WAIT })
    const rows = await lineupRows(page)
    assert.match(rows[0], /^You · Juno/)
    assert.ok(!rows.slice(1).some((r) => r.includes('Juno Kask')), `Juno races only as you: ${rows}`)
    await page.locator('#panel > .primary').tap()
    await page.locator('#overlay').waitFor({ state: 'hidden', timeout: WAIT })
    // The choice is kept for the next visit.
    assert.equal(await page.evaluate(() => localStorage.getItem('glacier.rider.v1')), 'rider-11')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

for (const [label, extra, minds] of [
  [' without Relate', '&relate=0', 0],
  ['', '&relate=1', RIVALS],
])
  test(`Logan Pass on a 375 by 812 phone${label}: tap to start, tuck by touch, race to the finish`, async () => {
    const { page, errors, close } = await open(origin + field('logan-pass', extra), { phone: true })
    try {
      await startField(page, { tap: true, minds: minds > 0 })
      const cdp = await page.context().newCDPSession(page)
      const pad = await page.locator('#carve').boundingBox()
      const x = pad.x + pad.width / 2
      const y = pad.y + pad.height / 2
      const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
      await scriptedStart(page, async (on) => {
        if (!on) return touch('touchEnd', [])
        await touch('touchStart', [{ x, y }])
        await touch('touchMove', [{ x, y: y - pad.height }])
      })
      const s = await pilotToFinish(page)
      // Touch holds the same tuck for the same race time as the keyboard did.
      same('Logan Pass', 'the phone' + label, s, await standings(page, s), minds)
      const table = page.locator('#standings')
      const hidden = await table.evaluate((el) => el.scrollWidth - el.clientWidth)
      assert.equal(hidden, 0, 'the whole width of the results table is on the screen')
      await snap(page, 'logan-pass-phone' + label.replaceAll(' ', '-'))
      assert.deepEqual(errors, [])
    } catch (error) {
      await snap(page, 'failed-logan-pass-phone' + label.replaceAll(' ', '-')).catch(() => {})
      throw error
    } finally {
      await close()
    }
  })

// The graded range's panel (#319): by default (ADR 0050) Bowman Lake (grade 6) shows the wind
// arrow and the sight's clicks; Logan Pass under ?range=1, the old range, keeps the old panel, with
// no arrow or clicks.
for (const [query, graded] of [
  ['?run=6&rivals=0', true],
  ['?range=1&run=1&rivals=0', false],
]) {
  test(`the range panel on ${query} ${graded ? 'shows' : 'has no'} wind arrow and clicks`, async () => {
    const { page, errors, close } = await open(origin + query + '&e2e')
    try {
      await page.locator('#start').click()
      await page.waitForFunction(() => ['count', 'ski'].includes(window.__rush?.state()?.phase), null, {
        timeout: WAIT,
      })
      await page.keyboard.down('ArrowUp')
      let s
      for (let i = 0; i < 400 && s?.phase !== 'range'; i++) s = await advance(page, 1)
      await page.keyboard.up('ArrowUp')
      assert.equal(s.phase, 'range', 'the player reaches the first range')
      await advance(page, 0.5)
      await drawn(page)
      const arrow = page.locator('#gArrow')
      const clicks = page.locator('#gClicks')
      if (graded) {
        assert.ok(await arrow.isVisible(), 'the wind arrow shows')
        assert.ok(await clicks.isVisible(), 'the click count shows')
        assert.match(await clicks.textContent(), /^(0|[◄►] \d)$/)
        assert.notEqual(await arrow.locator('path').getAttribute('d'), '')
      } else {
        assert.equal(await arrow.isVisible(), false, 'no wind arrow under range 1')
        assert.equal(await clicks.isVisible(), false, 'no click count under range 1')
        assert.ok(await page.locator('.ammo').isVisible(), 'range 1 keeps its panel')
      }
      await snap(page, graded ? 'range-graded-panel' : 'range-1-panel')
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  })
}

// The practice range (#325): opened from the title screen, it shoots five times at the graded
// range with no ski leg, then the main menu returns to the title with the profile, bests and tour
// as they were.
test('range practice from the title fires five shots and leaves the profile unchanged', async () => {
  const { page, errors, close } = await open(origin + '?e2e')
  const saved = () =>
    page.evaluate(() =>
      JSON.stringify(
        Object.entries(localStorage)
          .filter(([key]) => key.startsWith('glacier.profile') || key.startsWith('rush.'))
          .sort(),
      ),
    )
  try {
    await page.locator('#practiceRange').waitFor({ state: 'visible', timeout: WAIT })
    const before = await saved()
    await page.locator('#practiceRange').click()
    await page.locator('#practiceGrade').waitFor({ timeout: WAIT })
    await page.locator('#panel > .primary').click()
    await page.waitForFunction(() => window.__rush?.state()?.phase === 'range', null, { timeout: WAIT })
    let fired = 0
    for (let tries = 0; fired < 5 && tries < 200; tries++) {
      const s = await advance(page, 0.1)
      if (!s.range.canFire) continue
      await drawn(page)
      const sight = await page.evaluate(() => window.__rush.sight())
      const next = [0, 1, 2, 3, 4].find((n) => !s.range.impacts[n]) ?? -1
      const target = sight.targets[next < 0 ? 2 : next]
      await page.mouse.click(target.x, target.y)
      await advance(page, 0.05)
      fired = (await page.evaluate(() => window.__rush.state().range.fired)) ?? fired
    }
    assert.equal(fired, 5, 'five shots fired')
    await drawn(page)
    assert.match(await page.locator('#gPractice').textContent(), /^Practice · Prone · set \d+ · \d\/5 hits/)
    await snap(page, 'range-practice')
    await page.keyboard.press('Escape')
    await page.locator('#panel button', { hasText: 'Main menu' }).click()
    await page.locator('#practiceRange').waitFor({ state: 'visible', timeout: WAIT })
    assert.equal(await saved(), before, 'the profile, bests and tour are unchanged')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// A range card (#325) nobody dismisses must not leave the run paused for good.
test('a range card dismisses itself', async () => {
  const { page, errors, close } = await open(origin + '?e2e&cards&rivals=1')
  const card = page.locator('#rangeCard')
  try {
    await page.locator('#start').click()
    await page.waitForFunction(() => window.__rush?.state(), null, { timeout: WAIT })
    for (let tries = 0; tries < 60 && !(await card.isVisible()); tries++)
      await advance(page, 5, { pilot: true })
    assert.ok(await card.isVisible(), 'the card shows at the first range')
    await card.waitFor({ state: 'hidden', timeout: WAIT })
    assert.equal(await page.locator('#overlay').isVisible(), false, 'the run goes on with no panel')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// A range card (#325) lies over the whole game, so a pause and replay must dismiss it.
test('a pause and replay dismiss the range card', async () => {
  const { page, errors, close } = await open(origin + '?e2e&cards&rivals=1')
  const card = page.locator('#rangeCard')
  try {
    for (const leave of ['Escape', 'KeyI']) {
      // Each round is a first visit: the card shows once per profile.
      await page.evaluate(() =>
        Object.keys(localStorage).forEach((k) => /profile/.test(k) && localStorage.removeItem(k)),
      )
      await page.reload()
      await page.locator('#start').click()
      await page.waitForFunction(() => window.__rush?.state(), null, { timeout: WAIT })
      for (let tries = 0; tries < 60 && !(await card.isVisible()); tries++)
        await advance(page, 5, { pilot: true })
      assert.ok(await card.isVisible(), 'the card shows at the first range')
      await page.keyboard.press(leave)
      await page.locator(leave === 'Escape' ? '#overlay' : '#replayExit').waitFor({ timeout: WAIT })
      assert.equal(await card.isVisible(), false, leave + ' dismisses the card')
    }
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})
