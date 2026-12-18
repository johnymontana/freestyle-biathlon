import { createHash } from 'node:crypto'

// Sort object keys so the hash does not depend on construction order.
const canonical = (value) =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v,
  )

export const latticeHash = (lattice) => createHash('sha256').update(canonical(lattice)).digest('hex')
