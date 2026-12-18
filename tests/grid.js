import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../src/terrain.js'

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
export const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
