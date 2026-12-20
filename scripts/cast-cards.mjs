// Rider portraits (#169): renders src/assets/cast/<rider id>.webp from the skier model and the
// cast. Starts the dev server and draws in headless Chromium on software WebGL, so a second run
// on the same machine writes the same bytes. Rerun after changing a rider note (pnpm cast) or
// the skier model.
//
//   pnpm cast:cards            write every portrait
//   pnpm cast:cards --check    fail if any committed portrait differs from a fresh render
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    check: { type: 'boolean', default: false },
    port: { type: 'string', default: '4199' },
  },
})
const dir = new URL('../src/assets/cast/', import.meta.url)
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
  // Software WebGL draws the same pixels on any run; a GPU need not.
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  const page = await browser.newPage()
  await page.goto(origin + 'scripts/cast-cards.js')
  const shots = await page.evaluate(async () => (await import('/scripts/cast-cards.js')).render())
  await browser.close()
  mkdirSync(dir, { recursive: true })
  const stale = []
  let total = 0
  for (const { id, url } of shots) {
    const [head, data] = url.split(',')
    if (head !== 'data:image/webp;base64') throw new Error(`${id}: the browser did not encode WebP`)
    const bytes = Buffer.from(data, 'base64')
    total += bytes.length
    const file = new URL(id + '.webp', dir)
    if (values.check) {
      if (!existsSync(file) || !readFileSync(file).equals(bytes)) stale.push(id)
    } else writeFileSync(file, bytes)
    console.log(`${id}.webp ${(bytes.length / 1024).toFixed(1)} KB`)
  }
  console.log(`${shots.length} portraits, ${(total / 1024).toFixed(1)} KB`)
  if (stale.length) {
    console.error(`Stale portraits: ${stale.join(', ')}. Run pnpm cast:cards.`)
    process.exitCode = 1
  }
} finally {
  server.kill()
}
