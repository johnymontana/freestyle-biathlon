// The course map's readouts for the park overlays (#295): the life zone under
// the pointer and under the profile's cursor. Loaded with the map dialog.
import { ZONE_NAMES, zoneAt } from './carto/zones.js'

// The zone at a point, for the side of the Divide the map draws there.
const zoneName = (atlas, x, z) => ZONE_NAMES[zoneAt(atlas.line.grid, x, z, atlas.westOf(x, z))]

// The readout's land cover with the life zone: "Subalpine forest" on forest,
// "Rock · Alpine" elsewhere, the cover alone on water and ice. A narrow map
// keeps to the zone on open ground, so the line fits beside the tools.
export function zoneLine(atlas, kind, x, z, narrow = false) {
  const zone = zoneName(atlas, x, z)
  if (zone === ZONE_NAMES.ice) return kind
  return kind === 'Forest' || (narrow && kind === 'Open') ? zone : kind + ' · ' + zone
}

// The profile cursor's zone, after its readout.
export function lifeZone(atlas, line, d) {
  const p = line.at(Math.min(d, line.length))
  return ' · ' + zoneName(atlas, p.x, p.z)
}
