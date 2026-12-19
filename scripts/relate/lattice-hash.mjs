import { createHash } from 'node:crypto'
import { canonical } from '../../src/lattice.js'

export const latticeHash = (lattice) => createHash('sha256').update(canonical(lattice)).digest('hex')
