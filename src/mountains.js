import { airGLSL, airUniforms, sunVector } from './atmosphere.js'
import { skyDome } from './sky.js'
import * as T from 'three'
import { elevation, cover, clamp } from './terrain.js'
import { mountainHeight, mountainPatches, crestKey } from './crests.js'
import { courseSurface, cornices } from './scenery-geometry.js'
import { sceneryMaps } from './scenery-materials.js'
import { winterGLSL } from './winter-shader.js'

export function terrainMaterial(assets, course) {
  const maps = sceneryMaps(course?.grid, assets)
  assets.terrain = {
    ...assets.air,
    ...maps,
    fineDetail: { value: !!assets.fine },
    coverage: { value: assets.photo ? 1 : 0 },
    origin: { value: assets.origin ?? new T.Vector2() },
    ortho: { value: assets.photo ?? null },
    irradiance: { value: assets.light ?? null },
    cliffMap: { value: assets.cliff },
    slateMap: { value: assets.slate },
    driftMap: { value: assets.drift },
    treeLine: { value: course?.west === false ? 1830 : 2090 },
  }
  const material = new T.ShaderMaterial({
    uniforms: assets.terrain,
    defines: assets.fine ? { FINE_SCENERY: 1 } : {},
    // Into view space first: far from the origin, one combined matrix loses the depth precision that
    // keeps the pad paint over the snow.
    vertexShader: `
    attribute vec4 biome;
    attribute vec2 ledge;
    varying vec3 pos, norm;
    varying vec4 land;
    varying vec2 shelf;
    void main(){
      pos=position;norm=normal;land=biome;shelf=ledge;
      gl_Position=projectionMatrix*(viewMatrix*vec4(position,1.));
    }`,
    fragmentShader: `
    varying vec3 pos, norm;
    varying vec4 land;
    varying vec2 shelf;
    ${airGLSL}
    ${winterGLSL}
    void main(){
      vec3 color=naturalSurface(pos,normalize(norm),land,shelf,cloudSun(pos));
      gl_FragColor=vec4(aerial(color,pos),1.);
      #include <colorspace_fragment>
    }`,
  })
  material.defaultAttributeValues.ledge = [0, 0]
  material.addEventListener('dispose', () => {
    for (const { value } of Object.values(maps)) if (value?.isTexture) value.dispose()
  })
  return material
}

// Keep the packed 10 m crest addresses. Sub-cell vertices need their own
// namespace because the binary crest keys assume both axes are multiples of 10.
const vertexKey = (x, z) => (x % 10 || z % 10 ? -(x + 131072 * z) : crestKey(x, z))

export function landscape(scene, course, assets, survey = false) {
  assets.air = airUniforms(course, survey)
  const sky = skyDome(assets.air)
  scene.add(sky)
  const mat = terrainMaterial(assets, course)
  mat.addEventListener('dispose', () => assets.release())
  const surface = courseSurface(course, assets.layers, survey, assets.profile?.scenery < 2),
    grid = course.grid
  const patches = mountainPatches(course)
  const { cells, vertices, heights } = assets.crests ?? {
    cells: new Map(),
    vertices: new Set(),
    heights: new Map(),
  }
  assets.crests = null
  // Every incident face must include the same dyadic edge samples, even
  // where an unrefined patch borders a finer patch or a single crest cell.
  const splits = new Set(vertices)
  for (const { x, z, step, n } of patches) {
    const span = n * step
    if (assets.layers && step <= 20)
      for (let a = x; a < x + span; a += step)
        for (let b = z; b < z + span; b += step) {
          const size = surface.spacing(a + step / 2, b + step / 2, step)
          if (size === step) continue
          cells.set(crestKey(a, b), size)
          splits.add(vertexKey(a + size, b))
          splits.add(vertexKey(a + size, b + step))
          splits.add(vertexKey(a, b + size))
          splits.add(vertexKey(a + step, b + size))
        }
    for (let i = 0; i <= span; i += step) {
      splits.add(crestKey(x + i, z))
      splits.add(crestKey(x + i, z + span))
      splits.add(crestKey(x, z + i))
      splits.add(crestKey(x + span, z + i))
    }
  }
  const normals = new Map(),
    seams = []
  for (const patch of patches) {
    const { x, z, step, dist, n } = patch
    const { origin } = assets
    const local =
      dist < 440 ||
      (assets.layers &&
        x <= origin.x + 10240 &&
        x + n * step >= origin.x &&
        z <= origin.y + 10240 &&
        z + n * step >= origin.y)
    const pts = [],
      indices = [],
      attr = [],
      ledge = []
    const extras = new Map()
    const stride = n + 1
    function add(a, b) {
      const id = pts.length / 3
      const h = heights.get(vertexKey(a, b)) ?? elevation(grid, a, b)
      const { height, kind, prepared } = local
        ? surface.sample(a, b, h)
        : { height: h, kind: cover(grid, a, b) }
      pts.push(a, height - 0.45, b)
      if (step <= 20) ledge.push(0, prepared ?? 0)
      // A coarse sun visibility test brings out shaded bowls on the DEM.
      let sun = 1
      for (const len of [90, 310, 840]) {
        const block = elevation(grid, a + sunVector.x * len, b + sunVector.z * len) - h - sunVector.y * len
        if (block > 0) sun = Math.min(sun, clamp(1 - block / (len * 0.26), 0, 1))
      }
      attr.push(Number(kind === 1), Number(kind === 3), Number(kind === 4), sun)
      return id
    }
    for (let row = 0; row <= n; row++) for (let col = 0; col <= n; col++) add(x + col * step, z + row * step)
    function vertex(a, b) {
      if (!(a % step || b % step)) return ((b - z) / step) * stride + (a - x) / step
      const key = vertexKey(a, b)
      if (!extras.has(key)) extras.set(key, add(a, b))
      return extras.get(key)
    }
    const smallest = assets.layers && step <= 40 ? 5 : 10
    function midpoint(i, j) {
      const a = pts[i * 3],
        b = pts[i * 3 + 2],
        c = pts[j * 3],
        d = pts[j * 3 + 2]
      if (a !== c && b !== d) return -1
      if (Math.abs(a - c) + Math.abs(b - d) <= smallest) return -1
      const u = (a + c) / 2,
        v = (b + d) / 2
      return splits.has(vertexKey(u, v)) ? vertex(u, v) : -1
    }
    // Only the first two legs can lie on a cell boundary. The NW-SE
    // diagonal and the new interior fan edges never need a split.
    function triangle(a, b, c) {
      const left = midpoint(a, b)
      if (left >= 0) {
        triangle(a, left, c)
        triangle(left, b, c)
        return
      }
      const right = midpoint(b, c)
      if (right >= 0) {
        triangle(a, b, right)
        triangle(a, right, c)
        return
      }
      indices.push(a, b, c)
    }
    const offsets = new Uint32Array(n * n + 1)
    for (let row = 0; row < n; row++)
      for (let col = 0; col < n; col++) {
        const a = x + col * step,
          b = z + row * step,
          size = cells.get(crestKey(a, b)) ?? step
        offsets[row * n + col] = indices.length
        for (let u = a; u < a + step; u += size)
          for (let v = b; v < b + step; v += size) {
            const nw = vertex(u, v),
              se = vertex(u + size, v + size)
            triangle(nw, vertex(u, v + size), se)
            triangle(se, vertex(u + size, v), nw)
          }
      }
    offsets[n * n] = indices.length
    const top = pts.length / 3
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const normal = Array.from(geo.attributes.normal.array)
    // Match both lighting and skirts at the shared top vertices. Exclude
    // skirts from the normal calculation and all ground and summit probes.
    const span = n * step
    for (const [a, b, dx, dz] of [
      [x, z, smallest, 0],
      [x + span, z, 0, smallest],
      [x + span, z + span, -smallest, 0],
      [x, z + span, 0, -smallest],
    ]) {
      let previous
      for (let i = 0; i <= span / smallest; i++) {
        const u = a + i * dx,
          v = b + i * dz,
          key = vertexKey(u, v)
        if (!splits.has(key)) continue
        const j = vertex(u, v),
          k = pts.length / 3
        if (!normals.has(key)) normals.set(key, new T.Vector3())
        const sum = normals.get(key)
        if (i) sum.add(new T.Vector3().fromArray(normal, j * 3))
        seams.push({ sum, geo, j, k })
        pts.push(u, pts[j * 3 + 1] - step * 1.9, v)
        normal.push(0, 0, 0)
        if (ledge.length) ledge.push(0, ledge[j * 2 + 1])
        attr.push(...attr.slice(j * 4, j * 4 + 4))
        if (i) indices.push(previous, j, k, k, k - 1, previous)
        previous = j
      }
    }
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
    if (ledge.length) geo.setAttribute('ledge', new T.Float32BufferAttribute(ledge, 2))
    geo.setAttribute('biome', new T.Float32BufferAttribute(attr, 4))
    geo.setIndex(indices)
    const part = new T.Mesh(geo, mat)
    part.userData.dem = { x, z, step, n, top, offsets }
    part.renderOrder = 3
    scene.add(part)
  }
  for (const normal of normals.values()) normal.normalize()
  for (const { sum, geo, j, k } of seams) {
    sum.toArray(geo.attributes.normal.array, j * 3)
    sum.toArray(geo.attributes.normal.array, k * 3)
  }
  const height = mountainHeight(scene, grid)
  if (surface.breaks.length) cornices(scene, mat, height, surface.breaks)
  return { sky, height }
}
