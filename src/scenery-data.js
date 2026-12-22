// SCN1 layers decorate the GLA1 surface. Missing cells have no effect on it.
import { regions } from './surface-regions.js'
import { west, north } from './terrain.js'

// SHA-256 of the compressed base archive. Checked against the file at preparation and in tests.
export const sceneryBase = 'f7e987923e3dab139b3a0b7220b4f8e94bbe28dcae8e827d830e6ec12b6e8a7b'
// The archive before the Iceberg inset was appended. It holds the same insets and park grid for
// these regions, so layers prepared on it still align (see tests/scenery-parity.test.js).
const earlierBase = '8982f3bcf8b724d4db2609ab1879c426fdaf69c14819d223df5b8993a71b9ac8'
const earlierRegions = ['divide', 'many', 'two', 'bowman', 'mcdonald']
export const alignedBase = (base, region) =>
  base === sceneryBase || (base === earlierBase && earlierRegions.includes(region))
export const local = (e, n) => [e - west, north - n]
export const utm = (x, z) => [west + x, north - z]
export const centre = ({ x, z, step }, column, row) => [x + (column + 0.5) * step, z + (row + 0.5) * step]

export function bounds({ x, z, w, h, step }) {
  return [...utm(x, z + h * step), ...utm(x + w * step, z)]
}

// Nearest sample, including discrete classes. Zero can be an observed value.
export function cellIndex(tile, x, z) {
  if (!tile?.valid) return -1
  const i = Math.floor((x - tile.x) / tile.step)
  const j = Math.floor((z - tile.z) / tile.step)
  const k = i + j * tile.w
  return i >= 0 && j >= 0 && i < tile.w && j < tile.h && tile.valid[k] ? k : -1
}

export const channelTypes = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array }
// The shader packs square maps by index. Relief extents vary with the course
// corridors, but all windows snap to the regional grid's northwest corner.
const texture = { roughness: 'u8', vegetation: 'u8' }
const fineTexture = { step: 2, size: 300, channels: texture }
const light = { nx: 'i8', nz: 'i8', slope: 'u8', curvature: 'i8', sky: 'u8', direct: 'u8' }
const layouts = {
  canopy: {
    step: 8,
    size: 1280,
    channels: { heightQ: 'u8', occupancy: 'u8', community: 'u8', openings: 'u8' },
  },
  lakes: { step: 5, size: 2048, channels: { shore: 'i8', level: 'u16' } },
  stone: { step: 160, size: 64, channels: { family: 'u8', east: 'i16', south: 'i16' } },
  winter: {
    step: 20,
    size: 512,
    channels: { count: 'u8', retention: 'u8', confidence: 'u8', glacier: 'u8' },
  },
  texture: { step: 10, size: 1024, channels: texture },
  'texture-fine': fineTexture,
  'texture-reynolds': fineTexture,
  relief: { step: 4, channels: { deltaDm: 'i16', ...light } },
  'relief-light': { step: 1, channels: light },
}
const key = /^[a-z][a-z0-9-]*$/
export function validateLayer(header, region, layer) {
  const { x, z, w, h, step, channels } = header
  if (
    !alignedBase(header.base, region) ||
    header.region !== region ||
    header.layer !== layer ||
    !Object.hasOwn(regions, region) ||
    typeof layer !== 'string' ||
    !key.test(layer)
  )
    throw Error('Wrong scenery base, region or layer')
  const [u, v] = regions[region]
  if (
    ![x, z, step].every(Number.isFinite) ||
    step <= 0 ||
    ![w, h].every(Number.isSafeInteger) ||
    w <= 0 ||
    h <= 0 ||
    x < u - 5120 ||
    z < v - 5120 ||
    x + w * step > u + 5120 ||
    z + h * step > v + 5120 ||
    header.bounds?.length !== 4 ||
    !bounds(header).every((b, i) => header.bounds[i] === b)
  )
    throw Error('Invalid scenery footprint')
  if (
    !channels ||
    Object.keys(channels).length === 0 ||
    Object.entries(channels).some(
      ([name, type]) =>
        !/^[a-z][a-zA-Z0-9]*$/.test(name) || typeof type !== 'string' || !Object.hasOwn(channelTypes, type),
    )
  )
    throw Error('Invalid scenery channels')

  // Preparation samples use the generic SCN1 checks above.
  if (!Object.hasOwn(layouts, layer)) return
  const layout = layouts[layer]
  if (
    step !== layout.step ||
    (layout.size && (w !== layout.size || h !== layout.size)) ||
    (x - u + 5120) % step !== 0 ||
    (z - v + 5120) % step !== 0
  )
    throw Error('Incompatible scenery grid')
  if (Object.entries(layout.channels).some(([name, type]) => channels[name] !== type))
    throw Error('Incompatible scenery channels')
}

// Gzip wraps magic, LE header length, UTF-8 JSON and planar little-endian
// integer channels on 2-byte boundaries, followed by one validity byte per cell.
export function decodeLayer(buffer, region, layer) {
  const view = new DataView(buffer)
  if (view.getUint32(0) !== 0x53434e31) throw Error('Invalid scenery version')
  const size = view.getUint32(4, true)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size)))
  validateLayer(header, region, layer)
  const n = header.w * header.h
  const bands = {}
  let offset = 8 + size
  for (const [name, type] of Object.entries(header.channels)) {
    offset += offset % 2
    const band = new channelTypes[type](buffer, offset, n)
    bands[name] = band
    offset += band.byteLength
  }
  if (offset + n !== buffer.byteLength) throw Error('Inconsistent scenery length')
  return { ...header, bands, valid: new Uint8Array(buffer, offset, n) }
}

export async function readLayer(response, region, layer) {
  if (!response.ok) throw Error('Missing scenery layer')
  const raw = response.body.pipeThrough(new DecompressionStream('gzip'))
  return decodeLayer(await new Response(raw).arrayBuffer(), region, layer)
}

// Delay even the URL module until its region is selected. Small files can be
// inlined by Vite and the standalone build embeds all regions.
const assets = import.meta.env
  ? import.meta.glob(['./assets/scenery/*.bin', '!./assets/scenery/*-relief-close.bin'], {
      query: '?url',
      import: 'default',
    })
  : {}

export async function loadLayers(region, profile, signal, files = assets, request = fetch) {
  const layers = {}
  const prefix = './assets/scenery/' + region + '-'
  await Promise.all(
    Object.entries(files).map(async ([path, url]) => {
      if (!path.startsWith(prefix)) return
      const layer = path.slice(prefix.length, -4)
      if (layer === 'texture' && profile?.scenery === 0) return
      if (profile?.scenery < 2 && (layer === 'relief-light' || layer.startsWith('texture-'))) return
      try {
        const href = await url()
        if (signal?.aborted) return
        const response = await request(href, { signal })
        if (signal?.aborted) return
        const tile = await readLayer(response, region, layer)
        if (!signal?.aborted) layers[layer] = tile
      } catch {
        // Each detail layer is optional. Other layers and GLA1 still work.
      }
    }),
  )
  return layers
}

export function releaseLayers(layers) {
  for (const tile of Object.values(layers)) tile.bands = tile.valid = null
}
