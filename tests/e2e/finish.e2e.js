// The way home in the built game (#454, #440): the riders' minds go on once the player has finished, a
// skip that has to wait says how far the field is and lets the player leave, and the career's delete
// button does what the player answers. Run after `pnpm build`.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'

const port = 4189
const origin = `http://127.0.0.1:${port}/`
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const WAIT = 180_000
const shots = new URL('../../test-results/e2e/', import.meta.url)
mkdirSync(shots, { recursive: true })
const shot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(name, shots)) })
// Races are drawn small: a frame that takes software WebGL a second would pass for a silent engine.
const SMALL = { width: 480, height: 270 }
const DESKTOP = { width: 1280, height: 800 }
const PHONE = { width: 390, height: 844 }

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

async function visit(query, viewport) {
  const context = await browser.newContext({ viewport })
  context.setDefaultTimeout(WAIT)
  await context.addInitScript(() => {
    localStorage.setItem('glacier.controls.v2', JSON.stringify({ version: 2, quality: 0, adaptive: false }))
    // The draws so far.
    window.draws = 0
    const { drawElements } = WebGL2RenderingContext.prototype
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      window.draws++
      return drawElements.apply(this, args)
    }
    // The race worker: what it was asked, and answers that come `answerMs` later, or never to a read of
    // the statements whose name starts with `mute`.
    window.asked = []
    window.answerMs = 0
    window.mute = null
    const muted = new Set()
    window.Worker = new Proxy(Worker, {
      construct(Worker, args) {
        const worker = new Worker(...args)
        if (!/race-worker/.test(args[0])) return worker
        return {
          postMessage(message) {
            window.asked.push(message.op)
            if (window.mute && message.statement?.startsWith(window.mute)) muted.add(message.id)
            worker.postMessage(message)
          },
          terminate: () => worker.terminate(),
          set onmessage(hear) {
            worker.onmessage = ({ data }) => {
              if (muted.has(data.id)) return
              if (window.answerMs) setTimeout(hear, window.answerMs, { data })
              else hear({ data })
            }
          },
        }
      },
    })
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.goto(origin + query)
  await page.locator('#start').waitFor({ state: 'visible' })
  return { page, errors, close: () => context.close() }
}

const state = (page) => page.evaluate(() => window.__rush.state())

// A heat of seven rivals with minds, raced to the moment the player crosses the line. `idle` is how long the
// player stands on their skis and does nothing before they race.
async function atTheLine({ idle = 0, settled = false } = {}) {
  const visited = await visit('?run=13&rivals=7&relate=1&e2e&finale&best&seed=40062', SMALL)
  const { page } = visited
  await page.waitForFunction(
    () => {
      const urls = performance.getEntriesByType('resource').map((entry) => entry.name)
      const files = document.querySelector('meta[name="relate"]').content.split(' ')
      return files.every((file) => urls.some((url) => url.endsWith(file)))
    },
    null,
    { polling: 200 },
  )
  // The countdown stands until advance(), so the minds have the time they need to open.
  await page.evaluate(() => document.getElementById('start').click())
  await page.waitForFunction(() => window.__rush.state()?.minds === 7, null, { polling: 100 })
  assert.equal((await state(page)).phase, 'count')
  if (idle) await page.evaluate((s) => window.__rush.advance(s, { settle: false }), idle)
  await page.evaluate(() => window.__rush.advance(400, { pilot: true, settle: false }))
  await page.locator('.finale').waitFor({ state: 'visible' })
  const line = await state(page)
  assert.equal(line.phase, 'done')
  assert.equal(line.settled, settled, settled ? 'every rival is home' : 'rivals are still on the course')
  return { ...visited, line }
}

test('the riders keep their minds after the player has finished, and a skip waits for them', async () => {
  const { page, errors, line, close } = await atTheLine()
  try {
    await page.keyboard.press('Escape')
    await page.locator('#standings').waitFor({ state: 'visible' })
    const home = await state(page)
    assert.equal(home.settled, true)
    // Seven riders take five turns a second each until they are home.
    assert.ok(home.turns - line.turns > 100, `${home.turns - line.turns} turns after the line`)
    assert.equal(await page.locator('.finale').count(), 0)
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

for (const [name, viewport] of Object.entries({ desktop: DESKTOP, phone: PHONE }))
  test(`a long wait after a skip shows who is home and lets the player leave, ${name}`, async () => {
    const { page, errors, line, close } = await atTheLine()
    try {
      const bar = page.locator('.finale')
      const [skip, leave] = [bar.getByRole('button', { name: 'Skip' }), bar.locator('.leave')]
      assert.deepEqual([await skip.isVisible(), await leave.isVisible()], [true, false])
      await skip.evaluate((button) => {
        window.answerMs = 150
        button.click()
      })
      // A new size clears the canvas, so that one draw is made: a phone that is turned meanwhile shows
      // the course and no blank.
      const drawn = await page.evaluate(() => window.draws)
      await page.setViewportSize(viewport)
      await page.waitForFunction((n) => window.draws > n, drawn)
      await leave.waitFor({ state: 'visible' })
      assert.equal(await skip.isVisible(), false)
      const status = bar.getByRole('status')
      assert.match(await status.textContent(), /^[1-7] of 8 riders home$/)
      // Nothing is drawn meanwhile: that would take most of a slow device's time.
      const draws = () => page.evaluate(() => window.draws)
      const before = await draws()
      assert.ok(before > 0)
      await page.waitForTimeout(500)
      assert.equal(await draws(), before)
      // A player who presses on does not leave by it.
      await page.keyboard.press('Escape')
      await page.keyboard.press('Enter')
      assert.equal(await leave.isVisible(), true)
      const { x, width } = await leave.boundingBox()
      assert.ok(x > 0 && x + width < viewport.width, 'the button is on the screen')
      await leave.click()
      await page.locator('#start').waitFor({ state: 'visible' })
      assert.equal(await bar.count(), 0)
      assert.equal(await state(page), null)
      // The heat was left, and what the player skied in it counts.
      const best = await page.evaluate(() => localStorage.getItem('rush.best.rising-wolf.rules3'))
      assert.ok(line.score > 0)
      assert.equal(best, String(line.score))
      const freed = () => window.asked.filter((op) => op === 'free').length >= 7
      await page.waitForFunction(freed, null, { polling: 100 })
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  })

// The results wait for no engine: the career keeps the story's moments when they come within a second.
test('a results story that never comes keeps the heat out of the career for a second only', async () => {
  const { page, errors, close } = await atTheLine()
  try {
    await page.evaluate(() => (window.mute = 'heatGraph.result'))
    await page.keyboard.press('Escape')
    await page.locator('#standings').waitFor({ state: 'visible' })
    // The page gives a silent worker up after 30 seconds, and the story with it.
    const written = () => JSON.parse(localStorage.getItem('glacier.career.v1') ?? '[]').length > 0
    await page.waitForFunction(written, null, { polling: 100, timeout: 20_000 })
    assert.equal(await page.locator('#heatStory').textContent(), '')
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

test("a player who comes in last ends the heat, and its riders' turns with it", async () => {
  const { page, errors, close } = await atTheLine({ idle: 120, settled: true })
  try {
    const records = () => page.evaluate(() => window.asked.filter((op) => op === 'record').length)
    const before = await records()
    await page.waitForTimeout(2000)
    assert.equal(await records(), before)
    assert.deepEqual(errors, [])
  } finally {
    await close()
  }
})

// A plain race: five rivals who have told the player what they know, raced to the player's finish. With
// ?device=quick how fast this machine is does not decide whether they have minds.
const PLAIN = '&e2e&finale&prerace&seed=1&device='
async function toldAtTheLine(course = 13) {
  const visited = await visit(`?run=${course}${PLAIN}quick`, SMALL)
  const { page } = visited
  await page.waitForFunction(() => window.__rush.quick(), null, { polling: 100 })
  await page.locator('#start').click()
  await page.locator('#panel > .riderCard').first().waitFor()
  await page.keyboard.press('Enter')
  await toTheLine(page)
  return visited
}
// From the line-up on. snow: whether the course has any that the rivals speak of.
async function toTheLine(page, { snow = true } = {}) {
  await page.locator('#panel > .lineupCard').waitFor()
  await page.waitForFunction(() => window.__rush.state()?.minds === 5, null, { polling: 50 })
  await page.waitForFunction(async () => (await window.__rush.tips())?.length >= 0, null, { polling: 50 })
  if (snow) await page.locator('#panel > .gateTips li').first().waitFor()
  await page.keyboard.press('Enter')
  await page.locator('#overlay').waitFor({ state: 'hidden' })
  await page.evaluate(() => window.__rush.advance(400, { pilot: true, settle: false }))
  await page.locator('.finale').waitFor({ state: 'visible' })
}
const results = (page) => page.locator('#standings').waitFor({ state: 'visible' })
const knew = (page) => page.locator('#panel > .gateTips')

test('the results say who knew, the same after the run home is watched as after it is skipped', async () => {
  const skipped = await toldAtTheLine()
  let lines
  try {
    const { page } = skipped
    await page.keyboard.press('Escape')
    await results(page)
    const card = knew(page)
    // It is there with the results, under the table, and leaves the focus where it was.
    assert.ok(await card.isVisible())
    lines = await card.locator('li').allTextContents()
    assert.ok(lines.length > 0 && lines.length <= 3)
    for (const line of lines) assert.match(line, /^(You .+ at |.+ warned you of ).+\.$/)
    // A heading like that of the key moments.
    const looks = (heading) =>
      heading.evaluate((el) => {
        const { fontSize, fontWeight, color, letterSpacing, textTransform } = getComputedStyle(el)
        return [fontSize, fontWeight, color, letterSpacing, textTransform]
      })
    const heading = card.getByRole('heading', { name: 'Who knew?' })
    const moments = page.locator('#heatStory h3').first()
    assert.deepEqual(await looks(heading), await looks(moments))
    assert.ok(await page.locator('#panel > .primary').evaluate((el) => el === document.activeElement))
    assert.equal(await card.getAttribute('role'), 'status')
    await page.waitForFunction(() => !document.querySelector('#panel > .gateTips [aria-hidden]'))
    // It takes none of the key moments' buttons off a phone's screen.
    await page.locator('#heatStory .watch').first().waitFor()
    for (const size of [PHONE, { width: PHONE.height, height: PHONE.width }]) {
      await page.setViewportSize(size)
      const hidden = await page.evaluate(async () => {
        // The new size is laid out by the second frame.
        for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
        const end = document.getElementById('panel').getBoundingClientRect().bottom
        return [...document.querySelectorAll('.watch')].filter((b) => b.getBoundingClientRect().bottom > end)
          .length
      })
      assert.equal(hidden, 0, `${size.width} px wide`)
      assert.ok(await card.isVisible())
    }
    await page.setViewportSize(SMALL)
    // The replay comes back to the same results.
    await page.getByRole('button', { name: 'Watch replay' }).first().click()
    await page.locator('#overlay').waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    await results(page)
    assert.deepEqual(await card.locator('li').allTextContents(), lines)
    assert.deepEqual(skipped.errors, [])
  } finally {
    await skipped.close()
  }

  const watched = await toldAtTheLine()
  try {
    const { page } = watched
    // The run-out plays to its end, and the player goes on from the board and the podium.
    await page.locator('#board').waitFor({ state: 'visible' })
    await page.waitForFunction(() => window.__rush.state().settled, null, { polling: 100 })
    assert.equal(await knew(page).count(), 0, 'the board has its own to say')
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.locator('.finale').waitFor({ state: 'visible' })
    await page.keyboard.press('Enter')
    await results(page)
    assert.deepEqual(await knew(page).locator('li').allTextContents(), lines)
    assert.deepEqual(watched.errors, [])
  } finally {
    await watched.close()
  }
})

test('each heat has its own card of who knew, and one past neither ice nor wells has none', async () => {
  // Iceberg Lake, and after it Logan Pass.
  const { page, errors, close } = await toldAtTheLine(14)
  try {
    await page.keyboard.press('Escape')
    await results(page)
    assert.ok(await knew(page).isVisible())
    await page.getByRole('button', { name: 'Next course' }).click()
    await toTheLine(page, { snow: false })
    assert.equal((await state(page)).course, 'logan-pass')
    await page.keyboard.press('Escape')
    await results(page)
    assert.deepEqual(await page.evaluate(() => window.__rush.knew()), [])
    assert.equal(await knew(page).count(), 0)
    assert.deepEqual(errors, [])
  } finally {
    await close()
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
    {
      id: 3,
      label: 'Heat',
      props: { n: 1, run: 13, course: 'rising-wolf', at: 1_700_000_000_000, seed: 7 },
    },
  ],
  rels: [{ a: 2, b: 3, type: 'RODE', props: { pos: 1, time: 91.5, score: 2000 } }],
}

test('there is no card of who knew alone, in a Time Challenge or on a slow device', async () => {
  for (const [query, rivals, pilot] of [
    ['slow', 5, true],
    // There is no pilot without a heat, and whoever does nothing slides to the finish.
    ['quick&rivals=0', 0, false],
    ['quick&format=time', 0, true],
  ]) {
    // The same course and seed as the heat with a card above.
    const { page, errors, close } = await visit(`?run=13${PLAIN}${query}`, SMALL)
    try {
      if (rivals) await page.waitForFunction(() => window.__rush.quick() === false, null, { polling: 100 })
      await page.locator('#start').click()
      await page.locator('#panel > .riderCard').first().waitFor()
      await page.keyboard.press('Enter')
      if (rivals) {
        await page.locator('#panel > .lineupCard').waitFor()
        await page.keyboard.press('Enter')
      }
      await page.waitForFunction(() => window.__rush.state()?.phase === 'count', null, { polling: 50 })
      const { minds, rivals: field } = await state(page)
      assert.deepEqual([field, minds], [rivals, 0], query)
      await page.evaluate((pilot) => window.__rush.advance(400, { pilot, settle: false }), pilot)
      if (rivals) {
        await page.locator('.finale').waitFor({ state: 'visible' })
        await page.keyboard.press('Escape')
      }
      await page.locator('#panel .result').waitFor({ state: 'visible' })
      // Longer than a late card would be waited for.
      await page.waitForTimeout(500)
      assert.equal(await page.evaluate(() => window.__rush.knew()), null, query)
      assert.equal(await knew(page).count(), 0, query)
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  }
})

for (const [name, viewport] of Object.entries({ desktop: DESKTOP, phone: PHONE }))
  test(`the question about the career's deletion takes Escape for no and never stays open, ${name}`, async () => {
    const { page, errors, close } = await visit('', viewport)
    const says = (text) =>
      page.waitForFunction((t) => document.getElementById('careerStatus').textContent.startsWith(t), text)
    const erase = page.locator('#deleteCareer')
    const dialog = page.locator('#setup')
    const question = dialog.locator('p', { hasText: 'Delete the career history' })
    const settings = async () => {
      await page.locator('#settings').click()
      await page.locator('[data-page="install"]').click()
      await erase.waitFor({ state: 'visible' })
    }
    const focused = () => page.evaluate(() => document.activeElement.id)
    try {
      await settings()
      // The first press of a visit opens the career, which takes a moment.
      const working = page.evaluate(() => {
        document.getElementById('deleteCareer').click()
        return document.getElementById('careerStatus').textContent
      })
      assert.equal(await working, 'Opening career history…')
      await says('There is no career history to delete.')
      assert.equal(await question.isVisible(), false)
      await shot(page, `no-history-${name}.png`)

      await page.locator('#careerFile').setInputFiles({
        name: 'glacier-rush-career.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(BACKUP)),
      })
      await page.locator('#careerYes').click()
      await says('Career restored: 1 heat and 1 rider.')

      await erase.click()
      await question.waitFor({ state: 'visible' })
      assert.equal(await focused(), 'careerNo')
      await shot(page, `delete-history-${name}.png`)
      await page.keyboard.press('Escape')
      await says('Career kept.')
      assert.deepEqual([await question.isVisible(), await dialog.isVisible()], [false, true])
      assert.equal(await focused(), 'deleteCareer')
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })

      await settings()
      await erase.click()
      await question.waitFor({ state: 'visible' })
      await page.locator('#setupClose').click()
      await settings()
      assert.equal(await question.isVisible(), false, 'the question went with the panel')

      // The page goes as soon as the player has answered. Whether the deletion was done by then or not,
      // the browser is not blamed for it.
      await erase.click()
      await question.waitFor({ state: 'visible' })
      await page.evaluate(() => {
        document.getElementById('careerYes').click()
        location.reload()
      })
      await page.waitForFunction(() => document.getElementById('careerStatus')?.textContent === '')
      await page.locator('#start').waitFor({ state: 'visible' })
      await settings()
      await erase.click()
      await page.waitForFunction(() => !document.getElementById('deleteCareer').disabled)
      assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /cleared by the browser/)
      if (await question.isVisible()) {
        await page.locator('#careerYes').click()
        await says('Career history deleted.')
        await erase.click()
      }
      await says('There is no career history to delete.')
      assert.deepEqual(errors, [])
    } finally {
      await close()
    }
  })
