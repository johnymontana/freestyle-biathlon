// The career store in real browsers (#70, ADR 0047): the worker, the durable store, the lock and
// the fallbacks, in Chromium, WebKit and Firefox. Runs the Vite dev server and the harness page
// beside this file. Run with `pnpm test:browser`; set BROWSERS=chromium to run one engine.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import * as playwright from 'playwright'

// Clear of the ports the e2e and frame specs use.
const port = 4191
const origin = `http://127.0.0.1:${port}/`
const harness = origin + 'tests/browser/career.html'
const engines = (process.env.BROWSERS ?? 'chromium,webkit,firefox').split(',')
// The first open compiles Relate in the worker; a busy machine may need more than a player's wait.
const OPEN_MS = 60_000

let server

before(async () => {
  server = spawn('pnpm', ['exec', 'vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    stdio: 'ignore',
    detached: true,
  })
  for (let i = 0; i < 300; i++) {
    try {
      // The harness answers only from this checkout's dev server, not another one on the port.
      if ((await fetch(harness)).ok) break
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
})

// The whole process group, so pnpm's vite child goes too.
after(() => server && process.kill(-server.pid))

// A page on the harness with its errors collected.
async function open(context) {
  const page = await context.newPage()
  // The dev server's first transform of the game's modules is slow on a busy machine.
  page.setDefaultTimeout(OPEN_MS * 2)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(harness)
  await page.waitForFunction(() => document.title === 'ready')
  return { page, errors }
}

// Clears what an earlier run left: WebKit keeps the private file system outside the profile folder.
async function wipe(page) {
  await page.evaluate(() => window.harness.wipe())
}

const call = (page, name, ...args) => page.evaluate(([n, a]) => window.harness[n](...a), [name, args])
const openCareer = (page, kind = 'real', options = {}) =>
  page.evaluate(([k, o]) => window.harness.open(k, o), [kind, { openMs: OPEN_MS, ...options }])

for (const name of engines) {
  describe(name, () => {
    let browser
    before(async () => {
      browser = await playwright[name].launch()
    })
    after(() => browser?.close())
    // A context with a profile on disk. Playwright's default WebKit context is ephemeral, like a
    // private window, and has no origin private file system; the last test here covers that case.
    async function durable() {
      if (name !== 'webkit') return browser.newContext()
      const dir = mkdtempSync(join(tmpdir(), 'career-webkit-'))
      const context = await playwright.webkit.launchPersistentContext(dir)
      const close = context.close.bind(context)
      context.close = async () => {
        await close()
        rmSync(dir, { recursive: true, force: true })
      }
      return context
    }

    test('data written in one page load is read in the next, one commit per heat', async (t) => {
      const context = await durable()
      t.after(() => context.close().catch(() => {}))
      const { page, errors } = await open(context)
      await wipe(page)
      const opened = await openCareer(page)
      assert.equal(opened.status, 'durable')
      assert.equal(opened.line, 'Career saved on this device.')
      // Opening runs in the worker, so the page's own thread does not stall: 7 or 8 ms in Chromium and
      // Firefox. The limit leaves room for WebKit on a shared CI runner, which has measured 244 ms.
      assert.ok(opened.gap < 500, `main thread stalled ${opened.gap.toFixed(0)} ms`)
      console.log(
        `# ${name}: career opened in ${opened.ms.toFixed(0)} ms, longest stall ${opened.gap.toFixed(0)} ms`,
      )
      for (let heat = 0; heat < 5; heat++) assert.deepEqual(await call(page, 'write', 8), [])
      assert.equal(await call(page, 'failedWrite'), null)
      const stats = await call(page, 'stats')
      assert.deepEqual([stats.commits, stats.rollbacks], [5, 1])
      await page.reload()
      await page.waitForFunction(() => document.title === 'ready')
      assert.equal((await openCareer(page)).status, 'durable')
      const riders = await call(page, 'read')
      assert.equal(riders.length, 8)
      assert.ok(!riders.some((r) => r.id === 'ghost'), 'a failed write leaves nothing behind')
      assert.deepEqual(errors, [])
    })

    test('a backup made in one browser profile restores in another with the same head-to-head', async (t) => {
      const pairs = [
        ['player', 'kai'],
        ['kai', 'mira'],
        ['mira', 'oslo'],
        ['oslo', 'player'],
      ]
      const home = await durable()
      t.after(() => home.close().catch(() => {}))
      const a = await open(home)
      await wipe(a.page)
      assert.equal((await openCareer(a.page)).status, 'durable')
      await call(a.page, 'heats', 12)
      const text = await call(a.page, 'backup')
      const expected = await call(a.page, 'headToHead', pairs)
      assert.ok(expected.some((row) => row.wins > 0))
      const away = await durable()
      t.after(() => away.close().catch(() => {}))
      const b = await open(away)
      await wipe(b.page)
      assert.equal((await openCareer(b.page)).status, 'durable')
      const restored = await call(b.page, 'restore', text)
      assert.equal(restored.counts?.heats, 12, restored.error)
      assert.deepEqual(await call(b.page, 'headToHead', pairs), expected)
      // The restore is durable: a reload reads it back.
      await b.page.reload()
      await b.page.waitForFunction(() => document.title === 'ready')
      assert.equal((await openCareer(b.page)).status, 'durable')
      assert.deepEqual(await call(b.page, 'headToHead', pairs), expected)
      assert.deepEqual([...a.errors, ...b.errors], [])
    })

    for (const kind of ['real', 'no-opfs'])
      test(`a deleted career leaves nothing in the ${kind === 'real' ? 'durable' : 'in-memory'} store`, async (t) => {
        const context = kind === 'real' ? await durable() : await browser.newContext()
        t.after(() => context.close().catch(() => {}))
        const { page, errors } = await open(context)
        await wipe(page)
        const { status } = await openCareer(page, kind)
        await call(page, 'heats', 3)
        await call(page, 'close')
        assert.notDeepEqual(await call(page, 'traces', 'oslo'), [], 'the heats are on the device')
        assert.equal((await openCareer(page, kind)).status, status)
        assert.deepEqual(await call(page, 'clear'), { left: false })
        assert.deepEqual(await call(page, 'read'), [])
        await call(page, 'close')
        assert.deepEqual(await call(page, 'traces', 'oslo'), [])
        await page.reload()
        await page.waitForFunction(() => document.title === 'ready')
        assert.equal((await openCareer(page, kind)).status, status)
        assert.deepEqual(await call(page, 'read'), [])
        // The career goes on from there.
        await call(page, 'heats', 1)
        assert.equal((await call(page, 'read')).length, 4)
        assert.deepEqual(errors, [])
      })

    test('a second tab gets none while the first holds the career', async (t) => {
      const context = await durable()
      t.after(() => context.close().catch(() => {}))
      const first = await open(context)
      await wipe(first.page)
      const second = await open(context)
      assert.equal((await openCareer(first.page)).status, 'durable')
      const other = await openCareer(second.page)
      assert.deepEqual([other.status, other.reason], ['none', 'locked'])
      assert.equal(other.line, 'Another tab holds the career.')
      assert.equal(await call(second.page, 'read'), null)
      assert.equal(await call(second.page, 'write', 2), null)
      assert.equal((await call(first.page, 'read')).length, 0)
      assert.deepEqual([...first.errors, ...second.errors], [])
    })

    test('without the file system the career lives in memory and survives a reload', async (t) => {
      const context = await browser.newContext()
      t.after(() => context.close().catch(() => {}))
      const { page, errors } = await open(context)
      await wipe(page)
      const opened = await openCareer(page, 'no-opfs')
      assert.equal(opened.status, 'memory')
      assert.equal(opened.line, 'Career saved in this browser.')
      await call(page, 'write', 3)
      await page.reload()
      await page.waitForFunction(() => document.title === 'ready')
      assert.equal((await openCareer(page, 'no-opfs')).status, 'memory')
      assert.equal((await call(page, 'read')).length, 3)
      assert.deepEqual(errors, [])
    })

    test('with all storage blocked the career is none and the heat write resolves', async (t) => {
      const context = await browser.newContext()
      t.after(() => context.close().catch(() => {}))
      const { page, errors } = await open(context)
      await wipe(page)
      const opened = await openCareer(page, 'no-storage')
      assert.deepEqual([opened.status, opened.reason], ['none', 'storage'])
      assert.equal(opened.line, 'Career unavailable.')
      assert.equal(await call(page, 'write', 8), null)
      assert.equal(await call(page, 'read'), null)
      assert.deepEqual(errors, [])
    })

    if (name === 'webkit')
      test('an ephemeral WebKit context has no file system: memory, kept through a reload', async (t) => {
        const context = await browser.newContext()
        t.after(() => context.close().catch(() => {}))
        const { page, errors } = await open(context)
        await wipe(page)
        await wipe(page)
        assert.equal((await openCareer(page)).status, 'memory')
        await call(page, 'write', 4)
        await page.reload()
        await page.waitForFunction(() => document.title === 'ready')
        assert.equal((await openCareer(page)).status, 'memory')
        assert.equal((await call(page, 'read')).length, 4)
        assert.deepEqual(errors, [])
      })

    // A preview origin holds both: the bench page must remove its own stores and keep the career.
    test("the bench page's wipes remove only the bench's stores, never the career", async (t) => {
      const context = await durable()
      t.after(() => context.close().catch(() => {}))
      const { page, errors } = await open(context)
      await wipe(page)
      assert.equal((await openCareer(page)).status, 'durable')
      assert.deepEqual(await call(page, 'write', 8), [])
      await call(page, 'close')
      const left = await page.evaluate(async () => {
        const relate = await (await navigator.storage.getDirectory()).getDirectoryHandle('relate')
        // Each with a file in it, as a real store has, so only a recursive removal takes it.
        for (const store of ['bench', 'many-1', 'many-2', 'bench-career'])
          await (
            await relate.getDirectoryHandle(store, { create: true })
          ).getFileHandle('catalog', { create: true })
        for (const path of ['/scripts/relate/bench/worker.js', '/scripts/relate/bench/career-worker.js']) {
          const worker = new Worker(path, { type: 'module' })
          await new Promise((resolve, reject) => {
            // A worker that fails to load fails the test now, not at the page timeout.
            worker.onerror = (e) => reject(new Error(`${path}: ${e.message || 'failed to load'}`))
            worker.onmessage = ({ data }) => data.ready && resolve()
          })
          const reply = await new Promise((resolve, reject) => {
            worker.onerror = (e) => reject(new Error(`${path}: ${e.message || 'error'}`))
            worker.onmessage = ({ data }) => resolve(data)
            worker.postMessage({ id: 1, op: 'wipe' })
          })
          worker.terminate()
          if (reply.error) throw new Error(reply.error)
        }
        const names = []
        for await (const name of relate.keys()) names.push(name)
        return names
      })
      assert.deepEqual(left, ['career'])
      assert.equal((await openCareer(page)).status, 'durable')
      assert.equal((await call(page, 'read')).length, 8)
      assert.deepEqual(errors, [])
    })

    test('killing the worker mid-session makes later calls resolve to null', async (t) => {
      const context = await durable()
      t.after(() => context.close().catch(() => {}))
      const { page, errors } = await open(context)
      await wipe(page)
      assert.equal((await openCareer(page, 'real', { callMs: 1_000 })).status, 'durable')
      const [worker] = page.workers()
      assert.ok(worker, 'the career runs in a worker')
      await worker.evaluate(() => self.close()).catch(() => {})
      assert.equal(await call(page, 'read'), null)
      assert.equal((await call(page, 'state')).status, 'none')
      assert.equal(await call(page, 'write', 1), null)
      assert.deepEqual(errors, [])
    })
  })
}

test(
  'a fresh visit to the game creates no career worker',
  { skip: !engines.includes('chromium') },
  async () => {
    const browser = await playwright.chromium.launch()
    const context = await browser.newContext({ viewport: { width: 480, height: 270 } })
    const page = await context.newPage()
    const workers = []
    page.on('worker', (w) => workers.push(w.url()))
    page.setDefaultTimeout(OPEN_MS * 2)
    await page.goto(origin + '?run=13')
    await page.waitForSelector('#game', { state: 'attached' })
    await page.waitForTimeout(3_000)
    assert.deepEqual(
      workers.filter((url) => url.includes('career')),
      [],
    )
    const stored = await page.evaluate(async () => {
      const names = []
      for await (const key of (await navigator.storage.getDirectory()).keys()) names.push(key)
      return names
    })
    assert.deepEqual(stored, [])
    await browser.close()
  },
)
