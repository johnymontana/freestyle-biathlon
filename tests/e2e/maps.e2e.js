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

// The course map open on `run`, with the player's `options` stored.
async function openMap({ url = origin, run = 13, options = {}, context: more = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...more })
  await context.addInitScript((o) => localStorage.setItem('glacier.controls.v2', JSON.stringify(o)), {
    version: 2,
    quality: 0,
    adaptive: false,
    ...options,
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.goto(url + '?run=' + run)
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
