import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { lazyAsset, workerSource } from './scripts/release.mjs'
import { fileURLToPath } from 'node:url'
import { join, relative, sep } from 'node:path'
import { defineConfig } from 'vite'

// The Relate bench page ships only in preview deployments or when RELATE_BENCH=1.
const bench = process.env.RELATE_BENCH === '1' || process.env.VERCEL_ENV === 'preview'
const input = ['index.html', ...(bench ? ['scripts/relate/bench.html'] : [])].map((f) =>
  fileURLToPath(new URL(f, import.meta.url)),
)

export default defineConfig({
  base: './',
  define: { __RELATE__: 'true' },
  plugins: [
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
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      input,
      output: {
        manualChunks(id) {
          if (id.includes('/three/')) return 'three'
        },
      },
    },
  },
})
