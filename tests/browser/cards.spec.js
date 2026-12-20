// Rider cards (#169) at 360 px in Chromium: every card fits its width, nothing inside overflows
// and every portrait loads. Runs the Vite dev server and scripts/cards.html. Run with
// `pnpm test:browser`.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'

// Clear of the ports the e2e, frame and career specs use.
const port = 4187
const page = `http://127.0.0.1:${port}/scripts/cards.html`
let server

before(async () => {
  server = spawn('pnpm', ['exec', 'vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    stdio: 'ignore',
    detached: true,
  })
  for (let i = 0; i < 300; i++) {
    try {
      // Only this checkout's dev server serves the card page; another server on the port does not.
      if ((await (await fetch(page)).text()).includes('Rider cards')) break
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
})

// The whole process group, so pnpm's vite child goes too.
after(() => {
  try {
    process.kill(-server.pid)
  } catch {}
})

test('every rider card reads at 360 px on a phone', async () => {
  const browser = await chromium.launch()
  try {
    const tab = await browser.newPage({ viewport: { width: 400, height: 820 }, deviceScaleFactor: 2 })
    const errors = []
    tab.on('pageerror', (e) => errors.push(e.message))
    tab.setDefaultTimeout(120_000)
    await tab.goto(page)
    await tab.check('#stance')
    await tab.waitForFunction(() => document.querySelectorAll('.rider-card').length === 12)
    const cards = await tab.evaluate(async () => {
      const all = [...document.querySelectorAll('.rider-card')]
      // Lazy portraits below the fold would never load in a test.
      for (const img of document.querySelectorAll('.rider-card img')) img.loading = 'eager'
      await Promise.all(all.map((c) => c.querySelector('img').decode()))
      await document.fonts.ready
      return all.map((card) => ({
        id: card.dataset.rider,
        width: card.offsetWidth,
        portrait: card.querySelector('img').naturalWidth,
        overflow: [...card.querySelectorAll('*')]
          .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline')
          .map((el) => el.className || el.tagName),
        name: card.querySelector('.rider-card-name').getBoundingClientRect().height,
      }))
    })
    assert.deepEqual(errors, [])
    for (const c of cards) {
      assert.equal(c.width, 360, c.id)
      assert.equal(c.portrait, 512, c.id)
      assert.deepEqual(c.overflow, [], c.id)
      // The name stays on one line: 26 px type.
      assert.ok(c.name < 40, `${c.id} name wraps (${c.name} px)`)
    }
  } finally {
    await browser.close()
  }
})
