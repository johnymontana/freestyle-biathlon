import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { lazyAsset, workerSource } from './scripts/release.mjs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative, sep } from 'node:path'
import { defineConfig } from 'vite'

// The Relate bench page ships only in preview deployments or when RELATE_BENCH=1.
const bench = process.env.RELATE_BENCH === '1' || process.env.VERCEL_ENV === 'preview'
const input = ['index.html', ...(bench ? ['scripts/relate/bench.html'] : [])].map((f) =>
  fileURLToPath(new URL(f, import.meta.url)),
)

// Relate and bench modules and the course packs emit under assets/relate/, the one prefix
// lazyAsset leaves out of the precache.
const relateModule = (id) =>
  // Minds and the rivalry page share the intent contract and payoff logic.
  /\/src\/rivals\/(intent|learn)\.js$/.test(id) ||
  /\/src\/replay\/thoughts\.js$/.test(id) ||
  /\/(?:src|scripts)\/relate\/|@relate\/|\/assets\/packs\//.test(id)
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
  define: { __RELATE__: 'true' },
  plugins: [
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
          .filter((file) => !lazyAsset(file))
          .sort()
        writeFileSync(join(dir, 'sw.js'), workerSource(dir, files))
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
          if (/\/src\/relate\/(engine|execute)\.js$/.test(id)) return 'engine'
          if (/\/src\/relate\/(career-shape|rows)\.js$/.test(id)) return 'rows'
          // The race worker always imports these catalogs together. Keep the
          // statement helper separate so the career worker can use it alone.
          if (id.endsWith('/src/relate/statements/index.js')) return 'statements'
          // The two debug catalogs share the same lazy worker import. Keep
          // the UI and both workers' startup paths independent of this code.
          if (/\/src\/relate\/statements\/(graph-view|inspect)\.js$/.test(id)) return 'debug-reads'
          if (/\/src\/relate\/(seed|statements\/(?!career|graph-view|inspect)[^/]+)\.js$/.test(id))
            return 'race-statements'
        },
      },
    },
  },
})
