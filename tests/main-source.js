import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')

// A top-level function of src/main.js, which needs a browser to load whole, run over `env`: every
// name it uses comes from there, then from the globals. An unknown name throws, so a test shows
// what it stands in for.
export function fromMain(name, env) {
  const start = source.search(new RegExp(`^(?:async )?function ${name}\\(`, 'm'))
  if (start < 0) throw new Error('No function ' + name + ' in src/main.js')
  const text = source.slice(start, source.indexOf('\n}\n', start) + 2)
  const scope = new Proxy(env, {
    has: (_, key) => typeof key === 'string',
    get(target, key) {
      if (key === Symbol.unscopables) return undefined
      if (key in target) return target[key]
      if (key in globalThis) return globalThis[key]
      throw new ReferenceError(name + '() uses ' + String(key))
    },
  })
  return new Function('scope', `with (scope) { return (${text}) }`)(scope)
}
