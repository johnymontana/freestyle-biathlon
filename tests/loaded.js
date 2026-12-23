// Every file that some modules load, by import or by a URL beside them, however far down.
import { readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../', import.meta.url))

// Paths from the root of the repository, in and out.
export function loaded(entries) {
  const found = new Set()
  const next = entries.map((path) => resolve(root, path))
  while (next.length) {
    const file = next.pop()
    if (found.has(file) || statSync(file).isDirectory()) continue
    found.add(file)
    if (!/\.m?js$/.test(file)) continue
    const text = readFileSync(file, 'utf8')
    const beside = /(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]|new URL\(\s*['"](\.[^'"]*)['"]/g
    for (const [, module, url] of text.matchAll(beside))
      next.push(resolve(dirname(file), (module ?? url).split('?')[0]))
  }
  return [...found].map((file) => relative(root, file))
}
