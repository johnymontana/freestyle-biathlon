// Vercel caches everything under /assets for a year. Mutable files belong outside it.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkFlightCues, gameAssets, lazyAsset, relateAssets, workerSource } from './release.mjs'

const hash = /-[\w-]{8}(?=\.[a-z0-9]+$)/i

export function checkDist(dir) {
  const read = (file) => readFileSync(join(dir, file), 'utf8')
  const assets = readdirSync(join(dir, 'assets'), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => relative(join(dir, 'assets'), join(f.parentPath, f.name)).split(sep).join('/'))
  for (const name of assets) assert.match(name, hash, 'Expected a content hash in assets/' + name)

  const html = read('index.html')
  assert.match(html, /<script type="module"[^>]* src="\.\/assets\//)
  for (const [, url] of html.matchAll(/<(?:script|link|img) [^>]*?(?:href|src)="(?!data:)([^"]+)"/g)) {
    assert.match(url, /^\.\//, 'Expected a relative entry URL: ' + url)
    if (url.startsWith('./assets/')) assert.ok(assets.includes(url.slice(9)), 'Missing entry asset: ' + url)
  }

  // The Relate files that the page fetches from the title (relateDownloads in ./release.mjs).
  const downloads = html.match(/<meta name="relate" content="([^"]+)"/)?.[1].split(' ') ?? []
  for (const name of ['boot.js', 'race-worker.js', 'minds.js', 'relate_bg.wasm'])
    assert.ok(
      downloads.some((file) => file.replace(hash, '') === 'assets/relate/' + name),
      'The page does not fetch ' + name,
    )
  for (const file of downloads) assert.ok(assets.includes(file.slice(7)), 'Missing Relate file: ' + file)

  // Small layers can live inside their lazy URL modules. Larger layers
  // must have both a relative module reference and the original gzip bytes.
  for (const file of gameAssets) {
    const source = readFileSync('src/assets/' + file)
    const names = assets.filter((name) => name.replace(hash, '') === basename(file))
    const found = names.find((name) => readFileSync(join(dir, 'assets', name)).equals(source))
    if (file.startsWith('scenery/')) {
      const module = assets.find((name) => name.replace(hash, '') === basename(file, '.bin') + '.js')
      assert.ok(module, 'Missing scenery module: ' + file)
      const code = read('assets/' + module)
      if (!found && code.includes(';base64,' + source.toString('base64'))) continue
      assert.ok(found && code.includes('"' + found + '"'), 'Missing relative scenery URL: ' + file)
    }
    assert.ok(found, 'Missing or changed game data: ' + file)
  }

  // park.bin (#276) replaced the plain trails.json.
  assert.ok(
    !assets.some((name) => name.replace(hash, '') === 'trails.json'),
    'Stale trails.json in the build',
  )

  for (const file of relateAssets) {
    const source = readFileSync('src/assets/' + file)
    const found = assets.find(
      (name) =>
        name.replace(hash, '') === 'relate/' + basename(file) &&
        readFileSync(join(dir, 'assets', name)).equals(source),
    )
    assert.ok(found, 'Missing or changed course pack: ' + file)
  }

  checkFlightCues(
    assets
      .filter((name) => name.endsWith('.js'))
      .map((name) => read('assets/' + name))
      .join('\n'),
  )
  const manifest = JSON.parse(read('manifest.webmanifest'))
  assert.equal(manifest.start_url, './')
  assert.equal(manifest.scope, './')
  assert.match(html, /rel="manifest" href="\.\/manifest.webmanifest"/)
  for (const icon of manifest.icons) assert.match(icon.src, /^\.\//)
  const files = [
    ...assets.map((name) => 'assets/' + name),
    'index.html',
    'manifest.webmanifest',
    'glacier-180.png',
    'credits.txt',
    'LICENSE',
    ...manifest.icons.map((icon) => icon.src.slice(2)),
  ]
    .filter((file) => !lazyAsset(file))
    .sort()
  assert.ok(read('sw.js') === workerSource(dir, files), 'Incomplete worker manifest or stale release hash')
  assert.equal(read('LICENSE'), readFileSync('LICENSE', 'utf8'))
  assert.equal(read('credits.txt'), readFileSync('public/credits.txt', 'utf8'))
  return assets.length
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('Verified ' + checkDist('dist') + ' versioned assets and complete offline release.')
}
