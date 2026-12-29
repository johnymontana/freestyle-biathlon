// Page views (ADR 0067) are compiled into builds on Vercel only.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { build } from 'vite'
import { checkDist } from '../scripts/check-dist.mjs'

// The Vite config as a build with only these variables set would read it.
async function configFor(env) {
  const keys = ['VERCEL', 'WEB_ANALYTICS']
  const saved = keys.map((key) => [key, process.env[key]])
  for (const key of keys) delete process.env[key]
  Object.assign(process.env, env)
  try {
    return (await import('../vite.config.js?analytics=' + JSON.stringify(env))).default
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}
const marks = /_vercel\/insights|vercel-scripts|Vercel Web Analytics|@vercel\/analytics|countVisit/
const holds = (item) =>
  marks.test(item.fileName + (item.type === 'chunk' ? item.code : item.source)) ||
  !!item.moduleIds?.some((id) => /\/@vercel\/analytics\/|\/src\/analytics\.js$/.test(id))

test('only a build on Vercel, or one that asks for it, counts page views', async () => {
  const flag = async (env) => (await configFor(env)).define.__ANALYTICS__
  assert.equal(await flag({}), 'false')
  assert.equal(await flag({ VERCEL: '1' }), 'true')
  assert.equal(await flag({ WEB_ANALYTICS: '1' }), 'true')
  assert.equal(await flag({ VERCEL: '1', WEB_ANALYTICS: '0' }), 'false')
})

test('neither the default build nor the offline file holds any of it', async () => {
  const web = await configFor({})
  const { output } = await build({
    ...web,
    configFile: false,
    logLevel: 'error',
    build: { ...web.build, write: false },
  })
  assert.deepEqual(output.filter(holds), [])

  // The defines of scripts/offline.mjs itself, which writes Glacier-Rush.html.
  const defines = readFileSync('scripts/offline.mjs', 'utf8').match(/define: \{ (.*) \}/)[1]
  const define = Object.fromEntries([...defines.matchAll(/(\w+): '(\w+)'/g)].map(([, k, v]) => [k, v]))
  assert.equal(define.__ANALYTICS__, 'false')
  const single = await build({
    configFile: false,
    logLevel: 'error',
    define,
    build: { write: false, rollupOptions: { output: { inlineDynamicImports: true } } },
  })
  assert.deepEqual(single.output.filter(holds), [])
})

test('a build for Vercel loads it from one lazy chunk outside the precache', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'glacier-analytics-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const web = await configFor({ VERCEL: '1' })
  const { output } = await build({
    ...web,
    configFile: false,
    logLevel: 'error',
    build: { ...web.build, outDir: dir },
  })
  const chunks = output.filter((item) => item.moduleIds?.some((id) => id.includes('/@vercel/analytics/')))
  assert.equal(chunks.length, 1)
  const [chunk] = chunks
  assert.match(chunk.fileName, /^assets\/analytics-[\w-]{8}\.js$/)
  assert.ok(chunk.isDynamicEntry && !chunk.isEntry)
  assert.match(chunk.code, /_vercel\/insights\/script\.js/)
  assert.match(chunk.code, /Copyright \(c\) \d+ Vercel/)
  // Nothing imports it up front, and the page does not name it.
  assert.ok(!output.some((item) => item.imports?.includes(chunk.fileName)))
  assert.ok(!readFileSync(join(dir, 'index.html'), 'utf8').includes('analytics-'))
  assert.ok(!readFileSync(join(dir, 'sw.js'), 'utf8').includes('analytics-'))
  checkDist(dir)
})
