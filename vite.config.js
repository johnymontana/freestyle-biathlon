import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { downloadsMeta, relateDownloads, workerSource } from './scripts/release.mjs'
import { stripShaderComments } from './scripts/shader-comments.mjs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative, sep } from 'node:path'
import { defineConfig, normalizePath } from 'vite'

const projectRoot = normalizePath(fileURLToPath(new URL('.', import.meta.url))).replace(/\/$/, '')

// The Relate bench page ships only in preview deployments or when RELATE_BENCH=1.
const bench = process.env.RELATE_BENCH === '1' || process.env.VERCEL_ENV === 'preview'
const input = ['index.html', ...(bench ? ['scripts/relate/bench.html'] : [])].map((f) =>
  fileURLToPath(new URL(f, import.meta.url)),
)

// Page views are counted only on Vercel, which serves the script (ADR 0067). WEB_ANALYTICS=1 or 0 decides
// it for a test. The dev server never counts any.
const analytics = (process.env.WEB_ANALYTICS || process.env.VERCEL) === '1'

// Relate and bench modules and the course packs emit under assets/relate/, the one prefix
// lazyAsset leaves out of the precache.
const relateModule = (id) => /\/(?:src|scripts)\/relate\/|@relate\/|\/assets\/packs\//.test(id)
const relateDir = (lazy, file) => 'assets/' + (lazy ? 'relate/' : '') + file
const entryFileNames = ({ facadeModuleId }) =>
  relateDir(relateModule(facadeModuleId ?? ''), '[name]-[hash].js')
// A chunk loaded through a Relate module, such as the rider minds (#59), is Relate's even when it
// bundles a module from elsewhere that only it uses. A lazy chunk shared by Relate modules (the
// statement helper) is named for what it holds, so the only index chunk is the entry.
const chunkFileNames = ({ facadeModuleId, name, moduleIds }) => {
  // The entry statically imports the gateway even with Relate disabled.
  // Keep its shared chunks in the service worker's startup cache.
  const startup = moduleIds.some((id) => /\/src\/relate\/(engine|execute)\.js$/.test(id))
  const lazy = !startup && (relateModule(facadeModuleId ?? '') || moduleIds.every(relateModule))
  return relateDir(lazy, (lazy && name === 'index' ? 'statements' : '[name]') + '-[hash].js')
}
const assetFileNames = ({ names }) =>
  relateDir(
    names.some((name) => name.startsWith('relate_bg') || name.endsWith('.rl.gz')),
    '[name]-[hash][extname]',
  )
const lazyNames = { entryFileNames, chunkFileNames, assetFileNames }

export default defineConfig({
  base: './',
  define: { __RELATE__: 'true', __ANALYTICS__: String(analytics) },
  plugins: [
    {
      // Drops comment lines from the shaders' template strings, which the minifier keeps.
      name: 'shader-comments',
      apply: 'build',
      transform(code, id) {
        const stripped = stripShaderComments(code, id, projectRoot)
        // Lines are blanked, not removed, so positions stay near enough without a map.
        return stripped && { code: stripped, map: null }
      },
    },
    {
      // Emit the two module workers in this Rollup build. Vite's separate
      // worker builds duplicate the WASM loader and the statement catalogs.
      // The dev server still sees ordinary new Worker(new URL(...)) calls.
      name: 'relate-module-workers',
      apply: 'build',
      enforce: 'pre',
      transform(code, id) {
        if (!/\/src\/relate\/(race-client|career)\.js$/.test(id)) return
        const worker = /new Worker\(new URL\('\.\/((?:race|career)-worker\.js)', import\.meta\.url\)/
        return code.replace(worker, (_, file) => {
          const ref = this.emitFile({ type: 'chunk', id: join(dirname(id), file) })
          return 'new Worker(import.meta.ROLLUP_FILE_URL_' + ref
        })
      },
    },
    {
      // The game page names the Relate files it fetches from the title. The page is never cached for
      // long, and the names are final only once the whole build is.
      name: 'relate-downloads',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler: (html, { path, bundle }) =>
          path === '/index.html' ? [downloadsMeta(relateDownloads(bundle))] : [],
      },
    },
    {
      name: 'glacier-offline',
      apply: 'build',
      transformIndexHtml() {
        return [
          { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' } },
          { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './glacier-180.png' } },
          { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } },
          {
            tag: 'meta',
            attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
          },
        ]
      },
      writeBundle({ dir }) {
        const files = readdirSync(dir, { recursive: true, withFileTypes: true })
          .filter((f) => f.isFile() && f.name !== 'sw.js')
          .map((f) => relative(dir, join(f.parentPath, f.name)).split(sep).join('/'))
        writeFileSync(join(dir, 'sw.js'), workerSource(dir, files))
      },
    },
    {
      // The package's licence asks for its notice in every copy. Only its lazy chunk holds one.
      name: 'analytics-license',
      apply: 'build',
      generateBundle(_, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (!chunk.moduleIds?.some((id) => id.includes('/@vercel/analytics/'))) continue
          const url = new URL('./node_modules/@vercel/analytics/LICENSE', import.meta.url)
          chunk.code = '/*! @vercel/analytics\n' + readFileSync(url, 'utf8') + '*/\n' + chunk.code
        }
      },
    },
    {
      name: 'include-license',
      apply: 'build',
      generateBundle() {
        const source = readFileSync(new URL('./LICENSE', import.meta.url), 'utf8')
        this.emitFile({ type: 'asset', fileName: 'LICENSE', source })
      },
    },
  ],
  worker: {
    format: 'es',
    rollupOptions: { output: lazyNames },
  },
  build: {
    modulePreload: {
      // Debug catalogs are dynamic imports in both workers. Vite's browser
      // preload links require document, which a worker does not have.
      resolveDependencies(url, deps, { hostId }) {
        return /\/(race|career)-worker-/.test(hostId) ? [] : deps
      },
    },
    rollupOptions: {
      input,
      output: {
        ...lazyNames,
        manualChunks(id) {
          if (id.includes('/three/')) return 'three'
        },
      },
    },
  },
})
