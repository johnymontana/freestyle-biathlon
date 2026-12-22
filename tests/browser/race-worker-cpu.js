import assert from 'node:assert/strict'

// Check that CDP actually slows the execution context running the database.
// Use the lower quartile to limit noise from other jobs and browser startup.
function calibrate() {
  const samples = []
  let check = 0
  for (let i = 0; i < 9; i++) {
    let x = i
    const start = performance.now()
    for (let k = 0; k < 5_000_000; k++) x = Math.imul(x ^ k, 131)
    samples.push(performance.now() - start)
    check += x
  }
  return { ms: samples.sort((a, b) => a - b)[2], check }
}

// Chromium rejects Emulation.setCPUThrottlingRate on dedicated workers. For a
// second measurement, run the same release module in a separate renderer with
// its own CPU throttle. A MessagePort keeps structured cloning and asynchronous
// round trips. The module, its WASM clock and all the deadlines are unchanged.
async function raceFrame(page, rate) {
  const url = new URL('/race-worker-frame.html', page.url())
  url.hostname = 'localhost' // A different site from 127.0.0.1 on the same preview server.
  await page.route(
    url.href,
    (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    {
      times: 1,
    },
  )
  await page.evaluate(
    (src) =>
      new Promise((resolve) => {
        const frame = document.createElement('iframe')
        frame.name = 'race-worker'
        frame.style.cssText = 'position:fixed;width:1px;height:1px;border:0;opacity:0;pointer-events:none'
        frame.src = src
        frame.onload = () => resolve()
        document.body.append(frame)
      }),
    url.href,
  )
  const frame = page.frame({ name: 'race-worker' })
  const session = await page.context().newCDPSession(frame)
  const before = await frame.evaluate(calibrate)
  await session.send('Emulation.setCPUThrottlingRate', { rate })
  const after = await frame.evaluate(calibrate)
  const factor = after.ms / before.ms
  console.log('Race renderer CPU calibration', { rate, before: before.ms, after: after.ms, factor })
  assert.equal(after.check, before.check)
  assert.ok(before.ms > 0 && (rate === 1 || factor > rate / 2), 'race renderer slowdown unconfirmed')
  await frame.evaluate((game) => {
    window.onmessage = async ({ source, origin, data, ports: [port] }) => {
      if (source !== parent || origin !== game || !port) return
      window.onmessage = null
      self.postMessage = port.postMessage.bind(port)
      try {
        await import(data)
        port.onmessage = self.onmessage
        window.onmessage = null
      } catch (error) {
        port.postMessage({ failed: true })
        throw error
      }
    }
  }, new URL(page.url()).origin)
  return url.origin
}

export async function watchRaceWorker(page, rate, slow) {
  const renderer = slow ? await raceFrame(page, rate) : null
  await page.evaluate((renderer) => {
    const probe = (window.glacierRaceProbe = { starts: 0, timeouts: {}, messages: [] })
    // Observe the same deltas charged to spent(). A second message listener
    // reading event.data first could deserialize the reply outside the timer.
    probe.sample = (direction, name, ms, error) => {
      const frame = window.glacierRelate.length
      if (ms && frame) probe.messages.push([frame, direction, name, ms])
      const failed = error?.match(/^([^:]+): query timed out after /)?.[1]
      if (failed) probe.timeouts[failed] = (probe.timeouts[failed] ?? 0) + 1
    }
    window.Worker = new Proxy(Worker, {
      construct(Worker, args) {
        const { pathname } = new URL(args[0], location.href)
        if (!/^\/assets\/relate\/race-worker-[\w-]+\.js$/.test(pathname)) return new Worker(...args)
        probe.starts++
        let worker
        if (renderer) {
          const { port1, port2 } = new MessageChannel()
          window.frames['race-worker'].postMessage(pathname, renderer, [port2])
          port1.terminate = () => port1.close()
          worker = port1
        } else worker = new Worker(...args)
        return worker
      },
    })
  }, renderer)
}
