import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, extname, join, relative, sep } from 'node:path'
import test from 'node:test'
import { build } from 'vite'
import { checkDist } from '../scripts/check-dist.mjs'
import { gameAssets, lazyAsset, relateAssets } from '../scripts/release.mjs'
import config from '../vite.config.js'
import { lines } from '../src/geo.js'
import { nextTitleArt } from '../src/title-art.js'

test('all three title scenes are equally available and returning excludes the current one', () => {
  const scenes = ['bearhat', 'grinnell', 'wild-goose']
  const sample = (previous, fraction) => nextTitleArt(previous, () => fraction)
  assert.deepEqual(
    [0, 1 / 3, 2 / 3].map((n) => sample(undefined, n)),
    scenes,
  )
  for (const current of scenes) {
    const [first, second] = scenes.filter((name) => name !== current)
    assert.deepEqual(
      [0, 0.499, 0.5, 0.999].map((n) => sample(current, n)),
      [first, first, second, second],
    )
    assert.ok(gameAssets.includes('art/' + current + '.webp'))
  }
})

test('the web upload includes the release checks and all 38 playable layers', () => {
  const rules = readFileSync('.vercelignore', 'utf8').split('\n')
  for (const path of ['public', 'src', 'LICENSE', 'scripts/check-dist.mjs', 'scripts/release.mjs']) {
    assert.ok(rules.includes('!' + path), path)
  }
  const layers = gameAssets.filter((file) => file.startsWith('scenery/'))
  assert.equal(layers.length, 38)
  assert.equal(gameAssets.filter((file) => file.startsWith('geo/crests/')).length, 13)
  assert.deepEqual(
    layers.sort(),
    readdirSync('src/assets/scenery')
      .filter((name) => !name.endsWith('-relief-close.bin'))
      .map((name) => 'scenery/' + name)
      .sort(),
  )
})

test('a relative release rejects missing, corrupted, unversioned and uncached assets', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'glacier-release-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { output } = await build({ logLevel: 'error', build: { outDir: dir } })
  const files = readdirSync(join(dir, 'assets'), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => relative(join(dir, 'assets'), join(f.parentPath, f.name)).split(sep).join('/'))
  assert.equal(checkDist(dir), files.length)
  const lazy = files.map((name) => 'assets/' + name).filter(lazyAsset)
  // A race needs the paced decision and reaction writes. Keep standalone
  // simulations out of both the worker and the page fallback.
  const scripts = lazy
    .filter((name) => name.endsWith('.js'))
    .map((name) => readFileSync(join(dir, name), 'utf8'))
    .join('\n')
  assert.match(scripts, /mind\.turn\b/)
  assert.match(scripts, /mind\.react\b/)
  assert.doesNotMatch(scripts, /mind\.(decide|intended|observe|resent|heard)\b/)
  assert.match(scripts, /inspect\.tips\b/)
  assert.match(scripts, /mind\.reviseTold\b/)
  assert.match(scripts, /inspect\.revisions\b/)
  assert.doesNotMatch(scripts, /mind\.(beliefHistory|changedMind)\b/)
  // Each pack and the URL module that names it are lazy.
  assert.deepEqual(
    lazy.map((file) => file.replace(/-[\w-]{8}(?=\.\w+$)/, '')).sort(),
    [
      'assets/relate/boot.js',
      // The rider minds (#59), with the intent and perception modules only they use, and their
      // scheduler.
      'assets/relate/minds.js',
      // Race graphs run in one worker. The page loader remains a fallback.
      'assets/relate/race-client.js',
      'assets/relate/race-worker.js',
      // Fixed reads load on demand in the race and career workers. The
      // inspector, replay and results panels stay lazy.
      'assets/relate/debug.js',
      'assets/relate/paddock.js',
      'assets/relate/rivalry.js',
      'assets/relate/graph-view.js',
      'assets/relate/reasons.js',
      'assets/relate/thoughts.js',
      'assets/relate/snow-markers.js',
      'assets/relate/graph-overlay.js',
      'assets/relate/debug-reads.js',
      'assets/relate/inspect.js',
      'assets/relate/scheduler.js',
      // The lattice, which pack.js and minds.js share.
      'assets/relate/lattice.js',
      // The workers and page share the row validators and race catalogs.
      'assets/relate/rows.js',
      'assets/relate/race-statements.js',
      'assets/relate/career.js',
      'assets/relate/career-worker.js',
      // heat-session.js bundles the heat event graph and the results story (#65, #66).
      'assets/relate/heat-session.js',
      // Both workers use the statement() helper.
      'assets/relate/statements.js',
      // pack.js opens the course graph.
      'assets/relate/pack.js',
      'assets/relate/relate_bg.wasm',
      ...relateAssets.map((file) => 'assets/relate/' + basename(file)),
    ].sort(),
  )
  // The race can still open and rebuild a pack, without shipping the
  // developer queries for preparing new courses or exploring the lattice.
  const debugReads = output.find((item) => item.name === 'debug-reads').code
  assert.match(debugReads, /graph\.world\b/)
  assert.match(debugReads, /inspect\.revisions\b/)
  const raceCatalog = output.find((item) => item.name === 'race-statements').code
  assert.match(raceCatalog, /memory\.seedBeliefs\b/)
  assert.doesNotMatch(raceCatalog, /memory\.load(?:Beliefs|Feelings)\b/)
  for (const name of ['readCourse', 'linkFeatures', 'course.snow'])
    assert.ok(raceCatalog.includes(name), name)
  for (const name of ['bakeLine', 'threeMoveJumps', 'cellNeighbours'])
    assert.ok(!raceCatalog.includes(name), name)
  const packChunk = output.find((item) => item.name === 'pack')
  const urls = lazy.filter((file) => file.endsWith('.gz'))
  assert.equal(urls.length, relateAssets.length)
  for (const file of urls) assert.ok(packChunk.code.includes(basename(file)), file)
  // Replay can show a rider's thoughts without loading the debugger.
  // All three lazy views share one copy of the snow markers.
  const snow = output.find((item) => item.name === 'snow-markers')
  assert.ok(snow.moduleIds.some((id) => id.endsWith('/src/relate/snow-markers.js')))
  for (const name of ['debug', 'inspect', 'thoughts']) {
    const view = output.find((item) => item.name === name)
    assert.ok(view.imports.includes(snow.fileName), name)
  }
  // The service worker must be able to satisfy every static dependency
  // of the game, even when the shared worker code split out of the entry.
  for (const chunk of output) {
    if (chunk.type !== 'chunk' || lazyAsset(chunk.fileName)) continue
    // Check the source modules too. Rollup can move shared rider code to
    // another chunk without changing the names in the inventory above.
    for (const id of Object.keys(chunk.modules)) {
      assert.doesNotMatch(id, /\/src\/(rivals\/learn|relate\/(mind|paddock|shortcut))\.js$/)
    }
    for (const dep of chunk.imports) assert.ok(!lazyAsset(dep), chunk.fileName + ' requires ' + dep)
  }
  // Both worker URLs resolve to module entries in the same dependency graph.
  for (const name of ['career', 'race']) {
    const worker = output.find((item) => item.name === name + '-worker')
    assert.ok(worker?.isEntry, name)
    assert.equal(
      worker.imports.some((file) => file.includes('/race-statements-')),
      name === 'race',
    )
    assert.ok(!worker.imports.some((file) => /\/(inspect|graph-view|debug-reads)-/.test(file)))
    assert.ok(
      output.some((item) => item.referencedFiles?.includes(worker.fileName)),
      name,
    )
  }
  const precached = readFileSync(join(dir, 'sw.js'), 'utf8')
  for (const file of lazy) assert.ok(!precached.includes(file), file)
  for (const file of files) if (!lazy.includes('assets/' + file)) assert.ok(precached.includes(file), file)
  assert.ok(!files.some((name) => name.includes('relief-close')))
  // Flight rules 2 (ADR 0049) is a precached chunk of its own, kept out of the entry.
  const rules2 = files.filter((name) => /^flight-rules2-[\w-]{8}\.js$/.test(name))
  assert.equal(rules2.length, 1, 'one flight-rules2 chunk')
  assert.ok(precached.includes('assets/' + rules2[0]))
  const entry = files.filter((name) => /^index-[\w-]{8}\.js$/.test(name))
  assert.equal(entry.length, 1)
  // Settling (#344) and the spindrift plumes' shader (#343) ride in the same chunk.
  const markers = ['topping', 'leanPitch', 'sinking', 'vShift']
  for (const marker of markers)
    assert.ok(readFileSync(join(dir, 'assets', rules2[0]), 'utf8').includes(marker), marker)
  const entryCode = readFileSync(join(dir, 'assets', entry[0]), 'utf8')
  for (const marker of markers) assert.ok(!entryCode.includes(marker), marker)
  // A course's baked lines ship as a lazy chunk of the same name for rival heats (#53), so prefer
  // the file with the extension the check names.
  const asset = (prefix, ext = '') =>
    join(
      dir,
      'assets',
      files.find((name) => name.startsWith(prefix) && name.endsWith(ext)) ??
        files.find((name) => name.startsWith(prefix)),
    )
  for (const [prefix, message] of [
    ['two-winter-', /two-winter.bin/],
    ['logan-pass-', /logan-pass.bin/],
    ['drift-', /drift.webp/],
    ['skier-', /skier.glb/],
    ['wildlife-', /wildlife.glb/],
    ['forest-', /forest.glb/],
    ['helicopter-', /helicopter.glb/],
    ['bearhat-', /bearhat.webp/],
    ['grinnell-', /grinnell.webp/],
    ['wild-goose-', /wild-goose.webp/],
    ['slope-', /slope.mp3/],
    ['many-stone-', /many-stone.bin/],
  ]) {
    const file = asset(prefix, message.source.slice(message.source.lastIndexOf('.') + 1))
    const bytes = readFileSync(file)
    writeFileSync(file, 'damaged')
    assert.throws(() => checkDist(dir), message)
    writeFileSync(file, bytes)
  }
  const pack = join(
    dir,
    'assets',
    files.find((name) => /^relate\/rising-wolf\.rl-.*\.gz$/.test(name)),
  )
  const packBytes = readFileSync(pack)
  writeFileSync(pack, 'damaged')
  assert.throws(() => checkDist(dir), /course pack: packs\/rising-wolf.rl.gz/)
  writeFileSync(pack, packBytes)
  const layer = asset('divide-texture-reynolds-')
  const hidden = join(dir, 'hidden')
  renameSync(layer, hidden)
  assert.throws(() => checkDist(dir), /divide-texture-reynolds.bin/)
  renameSync(hidden, layer)
  const mutable = join(dir, 'assets/changed.bin')
  renameSync(layer, mutable)
  assert.throws(() => checkDist(dir), /content hash/)
  renameSync(mutable, layer)
  const index = join(dir, 'index.html')
  const html = readFileSync(index, 'utf8')
  writeFileSync(index, html.replace('./assets/', '/assets/'))
  assert.throws(() => checkDist(dir), /relative entry URL/)
  writeFileSync(index, html)
  const sw = join(dir, 'sw.js')
  const worker = readFileSync(sw, 'utf8')
  writeFileSync(sw, worker.replace(/"assets\/bowman-canopy-[^"]+\.bin",/, ''))
  assert.throws(() => checkDist(dir), /worker manifest/)
  writeFileSync(sw, worker)
  writeFileSync(asset('three-'), 'out of date')
  assert.throws(() => checkDist(dir), /release hash/)
})

test('relateAssets lists the 13 course packs, one per course', () => {
  assert.equal(relateAssets.length, 13)
  assert.deepEqual(
    relateAssets,
    lines.map(({ id }) => 'packs/' + id + '.rl.gz'),
  )
  assert.deepEqual(
    readdirSync('src/assets/packs')
      .filter((name) => name.endsWith('.rl.gz'))
      .map((name) => 'packs/' + name)
      .sort(),
    relateAssets.toSorted(),
  )
  for (const file of relateAssets) assert.ok(!gameAssets.includes(file), file)
})

test('only the Relate boot chunk, module and course packs are lazy', () => {
  for (const file of [
    'assets/relate/relate_bg-wOaSh6HY.wasm',
    'assets/relate/boot-C218xKNF.js',
    'assets/relate/rising-wolf.rl-Ca4yVuDX.gz',
  ])
    assert.ok(lazyAsset(file), file)
  for (const file of ['assets/booth-D8f7e5N9.mp3', 'assets/index-Bx1v2c3d.js', 'relate/boot-C218xKNF.js'])
    assert.ok(!lazyAsset(file), file)
})

test('Relate is compiled into the web build and out of the offline file', async () => {
  assert.equal(config.define.__RELATE__, 'true')
  assert.match(readFileSync('scripts/offline.mjs', 'utf8'), /define: \{ __RELATE__: 'false' \}/)
  const { output } = await build({
    configFile: false,
    logLevel: 'error',
    define: { __RELATE__: 'false' },
    build: { write: false, rollupOptions: { output: { inlineDynamicImports: true } } },
  })
  assert.ok(!output.some((o) => o.fileName.endsWith('.wasm')))
  assert.ok(!output.some((o) => o.type === 'chunk' && o.code.includes('RelateDb')))
  // No course pack, nor the module that opens one, reaches the offline file.
  assert.ok(!output.some((o) => o.fileName.endsWith('.rl.gz') || o.fileName.includes('.rl-')))
  assert.ok(!output.some((o) => o.type === 'chunk' && /\.rl\.gz|readCourse/.test(o.code)))
  // Rider maps and learned payoffs share the lazy minds chunk in the web build.
  assert.ok(!output.some((o) => o.type === 'chunk' && /MGLIDE|mind\.rank|mind\.report/.test(o.code)))
  // The public graph, publication and listener also stay in the web build.
  assert.ok(
    !output.some(
      (o) =>
        o.type === 'chunk' &&
        /paddock\.disputed|SHARED_WITH|mind\.publishClaims|mind\.listen|mind\.failedTips/.test(o.code),
    ),
  )
  // Debug modules and their fixed reads must not reach desktop players offline.
  for (const item of output) {
    if (item.type !== 'chunk') continue
    assert.doesNotMatch(
      item.code,
      /graphOverlay|graph\.paddock|mindView|inspect\.ahead|Rider minds|falseTip|rivalReport|replayThoughts/,
    )
    for (const id of Object.keys(item.modules)) {
      assert.doesNotMatch(id, /\/src\/(rivals\/learn|relate\/(mind|paddock|shortcut))\.js$/)
      assert.doesNotMatch(id, /\/relate\/(debug|graph-overlay|graph-view|inspect|snow-markers)\.js$/)
    }
  }
  // Session tendencies, vector recall and durable rival rows are web-only.
  for (const item of output) {
    if (item.type !== 'chunk') continue
    assert.doesNotMatch(item.code, /mind\.recall|ep_v|MindMemory|Forget this rival|Forget everyone/)
    for (const id of Object.keys(item.modules)) {
      assert.doesNotMatch(id, /\/relate\/(episodes|learning-loop|mind-memory|mind-record|shadow)\.js$/)
    }
  }
  // Nor the career store (#70): no worker, client or store name.
  assert.ok(!output.some((o) => /career-worker|career\.js|race-worker|race-client/.test(o.fileName)))
  assert.ok(
    !output.some(
      (o) =>
        o.type === 'chunk' &&
        /opfs:\/\/career|glacier-rush-career|Career saved|Career unavailable|careerStatus/.test(o.code),
    ),
  )
})

test('the game never imports the Relate or flight tooling under scripts/', () => {
  const offenders = readdirSync('src', { recursive: true })
    .filter((file) => /\.(m?js|html)$/.test(file))
    .filter((file) =>
      /(?:import|from)\s*\(?\s*['"][./]*scripts\/(?:relate|flight)\//.test(
        readFileSync(join('src', file), 'utf8'),
      ),
    )
  assert.deepEqual(offenders, [])
})

test('the Relate bench page is built only with RELATE_BENCH=1 or in a Vercel preview', async (t) => {
  const bench = 'scripts/relate/bench.html'
  const inputs = async (env) => {
    const saved = { RELATE_BENCH: process.env.RELATE_BENCH, VERCEL_ENV: process.env.VERCEL_ENV }
    for (const key of Object.keys(saved)) delete process.env[key]
    Object.assign(process.env, env)
    try {
      return (await import('../vite.config.js?' + JSON.stringify(env))).default.build.rollupOptions.input
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
    }
  }
  const names = (list) => list.map((file) => file.replace(/^.*\/(?=index\.html$|scripts\/)/, ''))
  assert.deepEqual(names(await inputs({})), ['index.html'])
  assert.deepEqual(names(await inputs({ VERCEL_ENV: 'production' })), ['index.html'])
  assert.deepEqual(names(await inputs({ VERCEL_ENV: 'preview' })), ['index.html', bench])

  const dir = mkdtempSync(join(tmpdir(), 'glacier-bench-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const rules = readFileSync('.vercelignore', 'utf8').split('\n')
  assert.ok(rules.includes('!' + bench) && rules.includes('!scripts/relate/bench/'))
  const input = await inputs({ RELATE_BENCH: '1' })
  assert.deepEqual(names(input), ['index.html', bench])
  await build({
    ...config,
    logLevel: 'error',
    build: { ...config.build, outDir: dir, rollupOptions: { ...config.build.rollupOptions, input } },
  })
  const files = readdirSync(dir, { recursive: true })
  assert.equal(
    checkDist(dir),
    files.filter((file) => file.startsWith('assets' + sep) && extname(file)).length,
  )
  assert.ok(files.includes(join('scripts', 'relate', 'bench.html')))
  assert.ok(files.some((file) => file.startsWith(join('assets', 'relate', 'worker-'))))
  const precached = readFileSync(join(dir, 'sw.js'), 'utf8')
  assert.ok(!precached.includes('bench') && !precached.includes('worker-'))
  assert.match(readFileSync(join(dir, bench), 'utf8'), /src="\.\.\/\.\.\/assets\/relate\/bench-/)
})
