// Draw times of the flight maps, in the dev build only, for window.__flightMaps.
export function timing(name, ms) {
  if (!import.meta.env?.DEV) return
  const all = (globalThis.__flightMaps ??= {})
  const t = (all[name] ??= { n: 0, total: 0, max: 0, samples: [] })
  t.n++
  t.total += ms
  t.max = Math.max(t.max, ms)
  if (t.samples.length < 2000) t.samples.push(ms)
}

// Dev-build handles for the map benchmarks (window.__flight), compiled out of releases.
export function devHook(name, value) {
  if (!import.meta.env?.DEV) return
  ;(globalThis.__flight ??= {})[name] = value
}
