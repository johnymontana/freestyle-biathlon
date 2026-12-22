// The course map's readouts for the park overlays (#295, #298): the life zone
// under the pointer and under the profile's cursor, the generalised bedrock
// over rock, and the bedrock layer's data and toggle. Loaded with the map dialog.
import { FAMILIES, bare, bedrockShown, familyAt } from './carto/bedrock.js'
import { LINE_NAMES, decodeLines, lineAt } from './carto/bedrock-lines.js'
import { ZONE_NAMES, zoneAt } from './carto/zones.js'
import { readLayer } from './scenery-data.js'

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

// The five regions' stone layers (about 1 KB each), fetched once when the map
// first paints; the map paints again when they arrive. Node has no Vite glob.
const files = import.meta.env
  ? import.meta.glob('./assets/scenery/*-stone.bin', { query: '?url', import: 'default' })
  : {}
export async function loadStone(sources = files, request = fetch) {
  const tiles = await Promise.all(
    Object.entries(sources).map(async ([path, url]) => {
      const region = path.split('/').at(-1).replace('-stone.bin', '')
      try {
        return await readLayer(await request(await url()), region, 'stone')
      } catch {
        // A missing region leaves its bedrock off the map.
        return null
      }
    }),
  )
  return tiles.filter(Boolean)
}
export function stoneFor(atlas) {
  if (!atlas.stoneLoad) {
    atlas.stone = []
    atlas.stoneLoad = loadStone().then((tiles) => {
      atlas.stone = tiles
      if (tiles.length && atlas.layers?.bedrock) atlas.repaint()
    })
  }
  return atlas.stone
}

// The overthrust and sill lines (7 KB), fetched the first time the bedrock is shown.
const lineFiles = import.meta.env
  ? import.meta.glob('./assets/geo/bedrock-lines.bin', { query: '?url', import: 'default' })
  : {}
export async function loadLines(sources = lineFiles, request = fetch) {
  const [url] = Object.values(sources)
  if (!url) return null
  try {
    const r = await request(await url())
    if (!r.ok) return null
    return decodeLines(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json())
  } catch {
    // Without them the bedrock keeps its tints.
    return null
  }
}
export function linesFor(atlas) {
  if (atlas.layers?.bedrock && !atlas.linesLoad)
    atlas.linesLoad = loadLines().then((lines) => {
      atlas.bedrockLines = lines
      if (lines) atlas.repaint()
    })
  return atlas.bedrockLines
}

// The overthrust or sill under the pointer, within 8 px, while the bedrock is shown.
const ABOUT = { lewis: 'older rock pushed over younger', sill: 'dark diorite' }
export function structureLine(atlas, x, z, k) {
  const id = atlas.layers.bedrock && lineAt(atlas.bedrockLines, x, z, 8 / k)
  return id ? LINE_NAMES[id] + ' · ' + ABOUT[id] + '\n' : ''
}

// The family over bare ground, as a feature line for the readout.
export function bedrockLine(atlas, x, z) {
  const family = FAMILIES[familyAt(atlas.stone, x, z) - 1]
  if (!family || !bare(atlas.line.grid, x, z, atlas.westOf(x, z))) return ''
  return family.name + ' · ' + family.rock + '\n'
}

// The layer menu's bedrock box: off with a short reason outside the five regions.
export function bedrockToggle(atlas, view) {
  const box = document.getElementById('layerBedrock'),
    note = document.getElementById('bedrockNote')
  const shown = !atlas.air && bedrockShown(view)
  if (box.disabled === !shown) return
  box.disabled = !shown
  if (note) note.textContent = shown ? '5 districts' : atlas.air ? 'course map only' : 'not mapped here'
}
