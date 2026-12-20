// Park vector pack (#276): trails, the park boundary and a classed, ranked gazetteer in
// local metres (east +x, south +z, see terrain.js), and since version 2 the base map layers:
// streams and lakes (#280), glaciers (#281), roads and borders (#282), the divides and a
// watershed mask (#283). docs/assets.md#park-vector-pack holds the format;
// scripts/park-vectors.mjs writes src/assets/geo/park.bin. No DOM or three here, so node tests
// and tools decode the same bytes as the browser.

export const MAGIC = 0x50524b31 // 'PRK1'
export const VERSION = 2
// Versions the decoder reads. Version 1 packs have no `layers` or `watershed`.
export const VERSIONS = [1, 2]
// Douglas-Peucker tolerances in metres, finest first: detail, valley and park bands.
export const BANDS = [5, 25, 100]
export const CLASSES = [
  'range',
  'peak',
  'pass',
  'valley',
  'lake',
  'stream',
  'glacier',
  'fall',
  'locality',
  'facility',
  'region',
]
// Rank 1 shows at the park band, rank 4 only at the detail band.
export const RANKS = [1, 2, 3, 4]
// Banded vector layers in stream order, each with the geometry keys its features carry.
// A geometry key holds, per part (line or ring), its point count in each band; a count of 0
// means the part is left out at that band (a ring too small to draw at that scale).
export const LAYERS = {
  streams: ['parts'],
  lakes: ['rings'],
  glaciers: ['rings', 'rings1966'],
  roads: ['parts'],
  borders: ['parts'],
  divides: ['parts'],
}
// Watershed mask values: 0 is off the map, then the seas in this order.
export const SEAS = ['pacific', 'hudson', 'gulf']

function zigzag(v) {
  return v < 0 ? -2 * v - 1 : 2 * v
}

/** Encode lines and a header into the uncompressed pack. `lines` is an array of point arrays. */
export function encodePark(header, lines) {
  const json = new TextEncoder().encode(JSON.stringify(header))
  const out = []
  let px = 0,
    pz = 0
  const varint = (v) => {
    while (v >= 128) {
      out.push((v & 127) | 128)
      v = Math.floor(v / 128)
    }
    out.push(v)
  }
  for (const line of lines)
    for (const [x, z] of line) {
      const qx = Math.round(x),
        qz = Math.round(z)
      varint(zigzag(qx - px))
      varint(zigzag(qz - pz))
      px = qx
      pz = qz
    }
  const bytes = new Uint8Array(8 + json.length + out.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, MAGIC)
  view.setUint32(4, json.length, true)
  bytes.set(json, 8)
  bytes.set(out, 8 + json.length)
  return bytes
}

/** Decode the uncompressed pack (after gunzip). */
export function decodePark(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 8 || view.getUint32(0) !== MAGIC) throw new Error('Invalid park pack')
  const size = view.getUint32(4, true)
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + size)))
  if (!VERSIONS.includes(header.version)) throw new Error('Unsupported park pack version ' + header.version)
  let p = 8 + size,
    x = 0,
    z = 0
  const varint = () => {
    let v = 0,
      scale = 1,
      b
    do {
      if (p >= bytes.length) throw new Error('Truncated park pack')
      b = bytes[p++]
      v += (b & 127) * scale
      scale *= 128
    } while (b & 128)
    return v % 2 ? -(v + 1) / 2 : v / 2
  }
  const line = (n) => {
    const pts = new Array(n)
    for (let i = 0; i < n; i++) {
      x += varint()
      z += varint()
      pts[i] = [x, z]
    }
    return pts
  }
  const boundary = {
    full: header.boundary.full.map(line),
    bands: header.boundary.bands.map((rings) => rings.map(line)),
  }
  const trails = header.trails.map(({ id, name }) => ({ id, name, bands: header.bands.map(() => []) }))
  header.bands.forEach((_, b) =>
    header.trails.forEach((t, i) => {
      for (const counts of t.parts) trails[i].bands[b].push(line(counts[b]))
    }),
  )
  // Version 2 layers: band by band, feature by feature, key by key, part by part.
  const layers = {}
  for (const [name, keys] of Object.entries(LAYERS)) {
    const features = header.layers?.[name] ?? []
    layers[name] = features.map((f) => {
      const out = { ...f }
      for (const k of keys) out[k] = header.bands.map(() => [])
      return out
    })
    header.bands.forEach((_, b) =>
      features.forEach((f, i) => {
        for (const k of keys)
          for (const counts of f[k]) {
            const pts = line(counts[b])
            if (counts[b]) layers[name][i][k][b].push(pts)
          }
      }),
    )
  }
  if (p !== bytes.length) throw new Error('Inconsistent park pack length')
  return {
    version: header.version,
    extent: header.extent,
    bands: header.bands,
    sources: header.sources,
    boundary,
    trails,
    gazetteer: header.gazetteer,
    ...layers,
    // Per-layer tolerances where a layer's bands differ from `bands`, as { streams: [10, 25, 100] }.
    tolerances: header.tolerances ?? {},
    watershed: header.watershed ? decodeMask(header.watershed) : null,
  }
}

// The watershed mask is `cell` metre squares, `w` by `h` from the map origin, two bits each,
// four to a byte with the first cell in the high bits, base64 in the header.
function decodeMask({ cell, w, h, mask }) {
  const text = atob(mask)
  const values = new Uint8Array(w * h)
  for (let i = 0; i < values.length; i++) values[i] = (text.charCodeAt(i >> 2) >> (6 - 2 * (i & 3))) & 3
  return { cell, w, h, values }
}

/** Pack the watershed mask for the header: `values` holds 0 to 3 per cell, row by row. */
export function encodeMask(cell, w, h, values) {
  const bytes = new Uint8Array(Math.ceil((w * h) / 4))
  values.forEach((v, i) => (bytes[i >> 2] |= v << (6 - 2 * (i & 3))))
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return { cell, w, h, mask: btoa(text) }
}

/** The index of the coarsest band whose tolerance does not exceed `tolerance` metres. */
export function bandIndex(park, tolerance) {
  let k = 0
  park.bands.forEach((t, i) => {
    if (t <= tolerance) k = i
  })
  return k
}

/** Boundary rings: full 1 m resolution by default, or simplified for a tolerance in metres. */
export function boundaryAt(park, tolerance = 0) {
  return tolerance < park.bands[0] ? park.boundary.full : park.boundary.bands[bandIndex(park, tolerance)]
}

/** Trails as `{ id, name, lines }` simplified for a tolerance in metres. */
export function trailsAt(park, tolerance = 0) {
  const b = bandIndex(park, tolerance)
  return park.trails.map(({ id, name, bands }) => ({ id, name, lines: bands[b] }))
}

// Features of a version 2 layer simplified for a tolerance in metres, each geometry key
// reduced to the band's parts, leaving out features with nothing at that band.
function layerAt(park, name, tolerance) {
  const b = bandIndex(park, tolerance),
    keys = LAYERS[name]
  return (park[name] ?? [])
    .map((f) => {
      const out = { ...f }
      for (const k of keys) out[k] = f[k][b]
      return out
    })
    .filter((f) => f[keys[0]].length > 0)
}

/**
 * Streams as `{ name, class, order, parts }`: `name` is the GNIS name or null, `class` is
 * 'river' or 'creek', `order` the Strahler order computed from the NHD network. Each part runs downstream.
 */
export function streamsAt(park, tolerance = 0) {
  return layerAt(park, 'streams', tolerance)
}

/**
 * Lake polygons as `{ name, rank, hectares, rings }`. The first ring is the shore, any others
 * are islands; fill with the even-odd rule. Lakes too small for a band are left out of it.
 */
export function lakesAt(park, tolerance = 0) {
  return layerAt(park, 'lakes', tolerance)
}

/**
 * Named glaciers as `{ name, area1966, area2015, change, rings, rings1966 }`: areas in square
 * metres and `change` in percent, from the USGS attribute tables; `rings` is the 2015 margin
 * and `rings1966` the 1966 margin, each filled with the even-odd rule.
 */
export function glaciersAt(park, tolerance = 0) {
  return layerAt(park, 'glaciers', tolerance)
}

/**
 * Roads as `{ name, class, ref, winter, parts }`. `class` is 'highway', 'main' or 'minor';
 * `ref` the route number, or null; `winter` is 'closed' on the stretch shut by snow, else null.
 */
export function roadsAt(park, tolerance = 0) {
  return layerAt(park, 'roads', tolerance)
}

/**
 * Borders and neighbouring lands as `{ name, class, label, parts }`: `class` is
 * 'international', 'park', 'reservation' or 'forest'; `parts` are the outline inside the map;
 * `label` is an `[x, z]` anchor inside the land on the map, or null for the boundary line.
 */
export function bordersAt(park, tolerance = 0) {
  return layerAt(park, 'borders', tolerance)
}

/** The Continental and Hudson Bay divides as `{ name, class, parts }`. */
export function dividesAt(park, tolerance = 0) {
  return layerAt(park, 'divides', tolerance)
}

/** Facilities (visitor centres, lodges, chalets, ranger stations) up to a rank. */
export function facilities(park, { rank = 4 } = {}) {
  return namesAt(park, { classes: ['facility'], rank })
}

/** Waterfalls up to a rank. */
export function falls(park, { rank = 4 } = {}) {
  return namesAt(park, { classes: ['fall'], rank })
}

/** The sea a point drains to: 'pacific', 'hudson' or 'gulf', or null off the map or the mask. */
export function watershed(park, x, z) {
  const m = park.watershed
  if (!m) return null
  const i = Math.floor(x / m.cell),
    j = Math.floor(z / m.cell)
  if (i < 0 || j < 0 || i >= m.w || j >= m.h) return null
  return SEAS[m.values[i + j * m.w] - 1] ?? null
}

/** Gazetteer entries of the given classes up to a rank (1 park, 4 detail), in pack order. */
export function namesAt(park, { classes = CLASSES, rank = 4 } = {}) {
  return park.gazetteer.filter((g) => g.rank <= rank && classes.includes(g.class))
}

/**
 * The shape src/atlas.js has used since trails.json: detail-band trails, NPS peaks with
 * heights (feet, highest first), lakes down to rank 3 (largest first) and the boundary,
 * plus the whole gazetteer for the base-map names.
 */
export function atlasView(park) {
  return {
    features: trailsAt(park, 0).map(({ id, name, lines }) => ({ id, NAME: name, lines })),
    peaks: park.gazetteer
      .filter((g) => g.class === 'peak' && g.elev != null)
      .map(({ name, x, z, elev }) => ({ name, x, z, feet: Math.round(elev / 0.3048) }))
      .sort((a, b) => b.feet - a.feet),
    lakes: park.gazetteer
      .filter((g) => g.class === 'lake' && g.rank <= 3)
      .map(({ name, x, z }) => ({ name, x, z })),
    boundary: park.boundary.full,
    gazetteer: park.gazetteer,
    // The whole pack, for the vector base-map layers: water and ice (#280, #281), roads,
    // borders, divides and the watershed mask (#282, #283).
    park,
  }
}

/** Fetch and decode the gzip pack in the browser. */
export async function loadPark(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error('Park pack ' + r.status)
  const raw = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return decodePark(new Uint8Array(raw))
}
