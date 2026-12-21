// Merge hits by source location. Node numbers branch blocks across an entire
// file, so use their order on each line. FNDA mirrors FN order, even when
// several handlers have the same name. A covered line can have untaken branches.
export function coverageFiles(inputs) {
  const byPath = new Map()
  for (const input of inputs) {
    const records = input.split('end_of_record')
    for (const record of records) {
      const source = record.match(/^SF:(.*)$/m)?.[1]
      if (!source) continue
      const path = source.replace(/^.*\/(?=src\/|scripts\/)/, '')
      if (!byPath.has(path)) byPath.set(path, { lines: new Map(), branches: new Map(), functions: new Map() })
      const file = byPath.get(path)
      const indices = new Map()
      const location = (type, line) => {
        const key = type + line
        const i = indices.get(key) ?? 0
        indices.set(key, i + 1)
        return line + '.' + i
      }
      const hit = (map, key, count) => map.set(key, map.get(key) || Number(count) > 0)
      const declarations = []
      let i = 0
      for (const row of record.split('\n')) {
        const [type, line, count, , taken] = row.split(/[:,]/)
        if (type === 'DA') hit(file.lines, line, count)
        if (type === 'BRDA') hit(file.branches, location(type, line), taken)
        if (type === 'FN') declarations.push(location(type, line))
        if (type === 'FNDA') hit(file.functions, declarations[i++], line)
      }
      if (i !== declarations.length) throw new Error('Unpaired function counts in ' + source)
    }
  }
  const counts = (map) => [[...map.values()].filter(Boolean).length, map.size]
  return [...byPath].map(([path, file]) => ({
    path,
    lines: counts(file.lines),
    branches: counts(file.branches),
    functions: counts(file.functions),
  }))
}
