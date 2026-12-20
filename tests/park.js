import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { atlasView, decodePark } from '../src/carto/data.js'

// The park vector pack (#276) as node tests and the Atlas see it.
export const parkBytes = readFileSync(new URL('../src/assets/geo/park.bin', import.meta.url))
export const park = decodePark(gunzipSync(parkBytes))
export const parkView = atlasView(park)
