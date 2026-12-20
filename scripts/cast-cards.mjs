// Rider portraits (#169): renders src/assets/cast/<rider id>.webp from the skier model and the
// cast. Starts the dev server and draws in headless Chromium on software WebGL, so a second run
// on the same machine writes the same bytes. Rerun after changing a rider note (pnpm cast) or
// the skier model.
//
//   pnpm cast:cards                     write every portrait and src/assets/cast/inputs.json
//   pnpm cast:cards --check             fail if any committed portrait differs from a fresh render
//   pnpm cast:cards --sheet <file.png>  also write a contact sheet of all twelve there
//
// --check compares bytes, which only holds on the machine that rendered them: another OS, CPU or
// Chromium may draw or encode differently. tests/cast-portraits.test.js checks inputs.json instead.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { castInputs } from './cast-inputs.mjs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    check: { type: 'boolean', default: false },
    port: { type: 'string', default: '4199' },
    sheet: { type: 'string' },
  },
})
const dir = new URL('../src/assets/cast/', import.meta.url)
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
const origin = `http://127.0.0.1:${values.port}/`
const server = spawn(process.execPath, [vite, '--host', '127.0.0.1', '--port', values.port, '--strictPort'], {
  stdio: ['ignore', 'ignore', 'inherit'],
})
try {
  for (let i = 0; ; i++) {
    // With the port taken this server exits, and another checkout's could answer instead.
    if (server.exitCode !== null) throw new Error(`the dev server could not start on ${origin}; try --port`)
    try {
      // Only this checkout's dev server serves the renderer; another server on the port does not.
      const res = await fetch(origin + 'scripts/cast-cards.js')
      if (res.ok && (await res.text()).includes('Rider portraits')) break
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
  const sheet =
    values.sheet &&
    (await page.evaluate(async (s) => (await import('/scripts/cast-sheet.js')).sheet(s), shots))
  await browser.close()
  if (sheet) {
    writeFileSync(values.sheet, Buffer.from(sheet.split(',')[1], 'base64'))
    console.log('Contact sheet: ' + values.sheet)
  }
  mkdirSync(dir, { recursive: true })
  const stale = []
  let total = 0
  const clipped = []
  for (const { id, url, pose, box } of shots) {
    // Opaque pixels on the image's edge mean a ski, pole or rifle leaves the frame.
    if (box[0] <= 0 || box[1] <= 0 || box[2] >= 511 || box[3] >= 511) clipped.push(id)
    const [head, data] = url.split(',')
    if (head !== 'data:image/webp;base64') throw new Error(`${id}: the browser did not encode WebP`)
    const bytes = Buffer.from(data, 'base64')
    total += bytes.length
    const file = new URL(id + '.webp', dir)
    if (values.check) {
      if (!existsSync(file) || !readFileSync(file).equals(bytes)) stale.push(id)
    } else writeFileSync(file, bytes)
    console.log(
      `${id}.webp ${(bytes.length / 1024).toFixed(1)} KB  ${pose}, figure x ${box[0]}–${box[2]} y ${box[1]}–${box[3]}`,
    )
  }
  console.log(`${shots.length} portraits, ${(total / 1024).toFixed(1)} KB`)
  if (!values.check && !clipped.length)
    writeFileSync(new URL('inputs.json', dir), JSON.stringify(castInputs(), null, 2) + '\n')
  if (clipped.length) {
    console.error(`Leaves the frame: ${clipped.join(', ')}. Adjust the pose in scripts/cast-cards.js.`)
    process.exitCode = 1
  }
  if (stale.length) {
    console.error(`Stale portraits: ${stale.join(', ')}. Run pnpm cast:cards.`)
    process.exitCode = 1
  }
} finally {
  server.kill()
}
