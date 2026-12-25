// Frame bench (#173). Opens ?bench=<course>&rivals=N&seed=S in headless Chromium at a fixed
// viewport, once per CPU slowdown, and prints each page's JSON report as a table. Run after
// `pnpm build`; it serves dist/ with vite preview unless --url names a running server.
//
//   node scripts/bench.mjs                                   Logan Pass and Rising Wolf, 0 and 7 rivals, 1× and 4×
//   node scripts/bench.mjs --courses 13 --rivals 7 --rates 4 --runs 2
//   node scripts/bench.mjs --gpu software --seconds 2     software WebGL, as CI runs it; about 0.7 s a frame
//   node scripts/bench.mjs --url http://127.0.0.1:5173/      against pnpm dev
//   node scripts/bench.mjs --gate             the CI gate (#174): software WebGL at 640×360, seven rivals
//   node scripts/bench.mjs --gate --update    rewrite scripts/frame-baseline.json from this machine
//   node scripts/bench.mjs --gate --update --from frame-reports.json   from a CI run's reports instead
import { spawn } from 'node:child_process'
import { cpus } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { guardSeed } from './relate/held-out.mjs'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { baselineFrom, checkGateReports, compare, gateTable, REMEDY } from './frame-gate.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'logan-pass,rising-wolf' },
    rivals: { type: 'string', default: '0,7' },
    rates: { type: 'string', default: '1,4' },
    seed: { type: 'string', default: '1' },
    seconds: { type: 'string', default: '20' },
    quality: { type: 'string', default: '1' },
    runs: { type: 'string', default: '1' },
    size: { type: 'string', default: '960x540' },
    gpu: { type: 'string', default: 'hardware' },
    extra: { type: 'string', default: '' },
    url: { type: 'string' },
    out: { type: 'string' },
    from: { type: 'string' },
    port: { type: 'string', default: '4181' },
    warmup: { type: 'string', default: '30' },
    gate: { type: 'boolean', default: false },
    update: { type: 'boolean', default: false },
  },
})
// The gate's fixed run: deterministic counts on software WebGL, short because SwiftShader
// takes most of a second a frame with seven rivals.
if (values.gate)
  Object.assign(values, {
    courses: 'logan-pass,rising-wolf',
    rivals: '7',
    rates: '1',
    seed: '1',
    seconds: '1',
    warmup: '5',
    quality: '1',
    runs: '1',
    size: '640x360',
    gpu: 'software',
    extra: '',
  })
guardSeed(values.seed, 'the frame bench')
if (values.update && !values.gate) throw new Error('--update rewrites the gate baseline: use it with --gate')
if (values.from && !values.gate) throw new Error('--from reads gate reports: use it with --gate')
const baselineUrl = new URL('frame-baseline.json', import.meta.url)
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
const list = (s) => s.split(',').filter(Boolean)
const [width, height] = values.size.split('x').map(Number)
// Software WebGL gives the same counts on any machine and runs where there is no GPU.
const flags = {
  software: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  hardware: ['--enable-gpu', '--ignore-gpu-blocklist'],
}[values.gpu]?.concat('--js-flags=--expose-gc', '--enable-precise-memory-info')
if (!flags) throw new Error('--gpu is software or hardware')
// The longest a bench page may take, at 4× slowdown on software WebGL.
const TIMEOUT = 15 * 60_000

async function serve() {
  if (values.url) return { origin: values.url, stop() {} }
  const origin = `http://127.0.0.1:${values.port}/`
  // Spawn vite itself, not a pnpm wrapper, so stop() ends the server that holds the port.
  const server = spawn(
    process.execPath,
    [vite, 'preview', '--host', '127.0.0.1', '--port', values.port, '--strictPort'],
    { stdio: 'ignore' },
  )
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin)).ok) return { origin, stop: () => server.kill() }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  server.kill()
  throw new Error('vite preview did not start; run pnpm build first')
}

// Opens one bench page at a CPU slowdown and returns its report.
export async function benchPage(browser, origin, query, rate) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  try {
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    // Cross-origin isolation gives the page a 5 µs clock in place of 0.1 ms, which the gated
    // CPU measure needs: a rider's policy takes a few microseconds a call. vite preview sends
    // no such headers, so they are added to the page itself; its assets are same-origin.
    await page.route(
      (url) => url.href.startsWith(origin) && url.pathname === new URL(origin).pathname,
      async (route) => {
        const response = await route.fetch()
        await route.fulfill({
          response,
          headers: {
            ...response.headers(),
            'cross-origin-opener-policy': 'same-origin',
            'cross-origin-embedder-policy': 'require-corp',
          },
        })
      },
    )
    await page.goto(origin + '?' + query)
    await page.waitForFunction(() => window.benchReport, null, { timeout: TIMEOUT, polling: 500 })
    const report = await page.evaluate(() => window.benchReport)
    if (report.error || errors.length) throw new Error(report.error ?? errors.join('\n'))
    // The host's processor, as the CPU ratios depend on it (CONTRIBUTING.md).
    return { ...report, rate, query, host: cpus()[0]?.model ?? null }
  } finally {
    await context.close()
  }
}

const ms = (x) => x.toFixed(2)
export function table(reports) {
  return [
    '| Course | Rivals | CPU | Frame median / p95 ms | Work median ms | Simulate | Minds | Pose | Placement | Render (mean ms) | Calls | Triangles | Programs | Textures | Geometries |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...reports.map((r) => {
      const c = r.counts.median
      const p = (name) => ms(r.phases[name].mean)
      return `| ${r.course} | ${r.rivals} | ${r.rate}× | ${ms(r.frame.median)} / ${ms(r.frame.p95)} | ${ms(r.work.median)} | ${p('simulate')} | ${p('minds')} | ${p('pose')} | ${p('placement')} | ${p('render')} | ${c.calls} | ${c.triangles} | ${c.programs} | ${c.textures} | ${c.geometries} |`
    }),
    '',
  ].join('\n')
}

export async function run({ queries, rates, runs }) {
  const server = await serve()
  const browser = await chromium.launch({ args: flags })
  const reports = []
  try {
    for (const query of queries)
      for (const rate of rates)
        for (let n = 0; n < runs; n++) {
          const report = await benchPage(browser, server.origin, query, rate)
          console.error(
            `${query} at ${rate}×: work ${ms(report.work.median)} ms, frame ${ms(report.frame.median)} ms`,
          )
          reports.push(report)
        }
  } finally {
    await browser.close()
    server.stop()
  }
  return reports
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const queries = list(values.courses).flatMap((course) =>
    list(values.rivals).map(
      (rivals) =>
        `bench=${course}&rivals=${rivals}&seed=${values.seed}&seconds=${values.seconds}&warmup=${values.warmup}&quality=${values.quality}` +
        (values.extra ? '&' + values.extra : ''),
    ),
  )
  // --from reads the reports a CI run uploaded (the frame-reports artifact) in place of a run,
  // so the baseline's CPU ratios can come from the runner that holds the gate.
  const reports = values.from
    ? JSON.parse(readFileSync(values.from, 'utf8'))
    : await run({ queries, rates: list(values.rates).map(Number), runs: Number(values.runs) })
  // Written first, so a gate that stops on a missing baseline still leaves the reports to make one.
  if (values.out && !values.from) writeFileSync(values.out, JSON.stringify(reports, null, 2) + '\n')
  const text = table(reports)
  console.log(text)
  if (values.gate) {
    if (values.update) {
      // A run on this machine keeps the runner's CPU ratios; --from a CI run replaces them.
      if (values.from) checkGateReports(reports)
      const keep =
        values.from || !existsSync(baselineUrl) ? {} : JSON.parse(readFileSync(baselineUrl, 'utf8'))
      writeFileSync(baselineUrl, JSON.stringify(baselineFrom(reports, keep), null, 2) + '\n')
      console.log('Wrote', baselineUrl.pathname)
    } else {
      const rows = compare(reports, JSON.parse(readFileSync(baselineUrl, 'utf8')))
      const gate = gateTable(rows)
      console.log(gate)
      if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Frame gate (software WebGL, 640×360)\n\n' + gate)
      if (rows.some((r) => !r.ok)) {
        console.error('A frame measure is over its limit. If the cost is intended, ' + REMEDY + '.')
        process.exitCode = 1
      }
    }
  }
  if (Number(values.runs) > 1) {
    // Spread between repeated runs of the same page, the repeatability check in #173.
    const groups = Map.groupBy(reports, (r) => r.query + '@' + r.rate)
    for (const [key, group] of groups) {
      const spread = (pick) => {
        const xs = group.map(pick)
        return (100 * (Math.max(...xs) - Math.min(...xs))) / Math.min(...xs)
      }
      console.log(
        `${key}: work median differs by ${spread((r) => r.work.median).toFixed(1)}%, frame median by ${spread((r) => r.frame.median).toFixed(1)}%`,
      )
    }
  }
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Frame bench\n\n' + text)
}
