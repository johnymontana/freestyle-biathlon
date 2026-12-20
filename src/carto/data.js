// Park vector pack (#276): trails, the park boundary and a classed, ranked gazetteer in
// local metres (east +x, south +z, see terrain.js). docs/assets.md#park-vector-pack holds the
// format; scripts/park-vectors.mjs writes src/assets/geo/park.bin. No DOM or three here, so
// node tests and tools decode the same bytes as the browser.

export const MAGIC = 0x50524b31 // 'PRK1'
export const VERSION = 1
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
  if (header.version !== VERSION) throw new Error('Unsupported park pack version ' + header.version)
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
  if (p !== bytes.length) throw new Error('Inconsistent park pack length')
  return {
    version: header.version,
    extent: header.extent,
    bands: header.bands,
    sources: header.sources,
    boundary,
    trails,
    gazetteer: header.gazetteer,
  }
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
  }
}

/** Fetch and decode the gzip pack in the browser. */
export async function loadPark(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error('Park pack ' + r.status)
  const raw = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return decodePark(new Uint8Array(raw))
}
