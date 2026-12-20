// Outline check for the skier's lower levels and impostor (#171). Starts the dev server,
// measures in headless Chromium and prints, for each level and distance, the worst sample's
// largest, 99th and 95th percentile outline gap in 1080p pixels.
//
//   node scripts/skier-outline.mjs            the switch distances in src/rider.js and just short of them
//   node scripts/skier-outline.mjs --check    fail unless p99 ≤ 2 px at the level 1 and 2 switches
//   node scripts/skier-outline.mjs --plan '{"2":[48,64,80]}'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { switchDistances } from '../src/rider.js'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    plan: { type: 'string' },
    check: { type: 'boolean', default: false },
    port: { type: 'string', default: '4198' },
  },
})
const keys = ['1', '2', 'impostor']
const plan = values.plan
  ? JSON.parse(values.plan)
  : Object.fromEntries(
      keys.map((k, i) => [
        k,
        values.check ? [switchDistances[i]] : [switchDistances[i] * 0.75, switchDistances[i]],
      ]),
    )
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
const origin = `http://127.0.0.1:${values.port}/`
const server = spawn(process.execPath, [vite, '--host', '127.0.0.1', '--port', values.port, '--strictPort'], {
  stdio: 'ignore',
})
try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(origin)).ok) break
    } catch {}
    if (i > 300) throw new Error(`the dev server did not start on ${origin}`)
    await new Promise((r) => setTimeout(r, 100))
  }
  const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage()
  await page.goto(origin + 'scripts/skier.html')
  const rows = await page.evaluate(
    async (plan) => (await import('/scripts/skier-outline.js')).measure(plan),
    plan,
  )
  await browser.close()
  console.table(rows)
  // The impostor's distance is provisional (src/rider.js): reported, not held to 2 px.
  const over = rows.filter((r) => r.level !== 'impostor' && r.p99 > 2)
  if (values.check && over.length) {
    console.error(
      `Outline gap over 2 px at ${over.map((r) => `level ${r.level} at ${r.distance} m`).join(', ')}`,
    )
    process.exitCode = 1
  }
} finally {
  server.kill()
}
