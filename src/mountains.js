import { airGLSL, airUniforms, sunVector } from './atmosphere.js'
import { skyDome } from './sky.js'
import * as T from 'three'
import { elevation, cover, clamp } from './terrain.js'
import { mountainPatches, crestKey } from './crests.js'

// Use the same geographic frame for the skier and everything out to the skyline.
// World space noise adds small-scale texture without displacing measured ridges.
// Mipmaps remove the glitter from rock bands and trees at long range.
const random = new Uint8Array(512 * 512)
let seed = 4869
for (let i = 0; i < random.length; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  random[i] = seed >>> 24
}
function texture(data, size, format) {
  const map = new T.DataTexture(data, size, size, format)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
const pattern = texture(random, 512, T.RedFormat)
pattern.wrapS = pattern.wrapT = T.RepeatWrapping
const noise = `
uniform sampler2D pattern;
float valueNoise(vec2 p){
 return texture2D(pattern,p/512.).r;
}
float fbm(vec2 p){
 return .53*valueNoise(p)+.27*valueNoise(p*2.11)+.14*valueNoise(p*4.39)+.06*valueNoise(p*8.17);
}
`
function terrainMaterial(course, assets) {
  const size = 1024
  const { origin } = assets
  const pixels = new Uint8Array(size * size * 2)
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      const type = cover(course.grid, origin.x + c * 10 + 5, origin.y + r * 10 + 5)
      const i = (r * size + c) * 2
      pixels[i] = type === 1 ? 255 : 0
      pixels[i + 1] = type === 3 ? 255 : 0
    }
  const classes = texture(pixels, size, T.RGFormat)
  const material = new T.ShaderMaterial({
    uniforms: {
      ...assets.air,
      sun: { value: sunVector },
      pattern: { value: pattern },
      classes: { value: classes },
      origin: { value: origin },
      ortho: { value: assets.photo },
      irradiance: { value: assets.light },
      cliffMap: { value: assets.cliff },
      slateMap: { value: assets.slate },
      driftMap: { value: assets.drift },
    },
    vertexShader: `
    attribute vec4 biome;
    varying vec3 pos, norm;
    varying vec4 land;
    void main(){
      pos=position;norm=normal;land=biome;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec3 pos, norm;
    varying vec4 land;
    uniform vec3 sun;
    uniform vec2 origin;
    uniform sampler2D classes, ortho, irradiance, cliffMap, driftMap, slateMap;
    ${noise}
    ${airGLSL}

    // Project strata onto both vertical faces and mix at the ridgelines.
    // Shared vertical coordinates keep shelves level on changes of aspect.
    vec3 bedrock(sampler2D rock,vec3 p,float blend) {
      return mix(texture2D(rock,p.xy).rgb,texture2D(rock,p.zy).rgb,blend);
    }
    void main(){
      vec3 n=normalize(norm);
      vec3 view=cameraPosition-pos;
      float dist=length(view);
      view/=dist;
      vec2 mapping=(pos.xz-origin)/10240.;
      vec2 edge=abs(mapping-.5);
      float local=1.-smoothstep(.394,.499,max(edge.x,edge.y));
      vec3 relief=texture2D(irradiance,mapping).rgb;
      float aspect=clamp(n.y,0.,1.);
      float level=mix(aspect,relief.b,local*.83);
      float sunlit=mix(clamp(dot(n,sun),0.,1.)*land.w,relief.g,local*.92);
      float illumination=cloudSun(pos);
      sunlit*=.092+.908*illumination;
      float sky=mix(.8,relief.r,local);
      float photo=texture2D(ortho,mapping).g;
      float brightness=mix(.5,photo,local);
      float locus=texture2D(ortho,mapping,3.).g;
      float contours=clamp((photo-locus)*local,-.45,.45);
      vec2 region=texture2D(classes,mapping).rg;
      vec2 biome=mix(land.xy,region,local);

      vec2 top=pos.xz+pos.y*vec2(.33,.27);
      // Warp the two snow fields independently to break up visible repetition
      // across open lake ice and distant forest.
      vec2 swell=vec2(valueNoise(top*.0029),valueNoise(top.yx*.0038+9.))-.5;
      float broad=fbm(top*.006+swell);
      float drift=texture2D(driftMap,top*.0024+swell*.56).g;
      vec2 wind=vec2(valueNoise(pos.xz*.0112),valueNoise(pos.zx*.0135))-.5;
      float grain=texture2D(driftMap,(pos.xz-pos.y*.16)*.0121+wind*.51+swell).g;
      vec3 p=pos+vec3(drift*12.,pos.x*.035-pos.z*.071+broad*19.,broad*14.);
      float weight=smoothstep(.06,.94,abs(n.x)/(abs(n.x)+abs(n.z)+.001));
      vec3 wall=bedrock(cliffMap,p*vec3(.003,.0046,.003),weight);
      vec3 shelf=bedrock(slateMap,p*vec3(.0121,.0227,.0121),weight);
      float reliefSun=(wall.b-.5)*.59+(shelf.b-.5)*.41;
      float stone=clamp(wall.g*.58+shelf.g*.42+.44*contours,.05,.96);
      float rugged=(stone-.5)*.63+reliefSun*.52+(drift-.5)*.38+.08*(broad-.5);
      // Steep rock sheds powder. Sunward shelves and lee pockets hold snow.
      float exposed=1.-smoothstep(.655,.82,level+rugged*.76+.19*land.z);
      float dry=1.-smoothstep(.46,.70,level+.28*rugged);
      exposed=max(dry,exposed);
      vec3 diffuseSky=mix(vec3(.042,.082,.165),vec3(.272,.44,.68),sky*sky);
      diffuseSky*=.99+.13*(1.-illumination)-.21*overcast;
      vec3 sunlight=vec3(1.02,.91,.745)*sunlit*(1.-.33*fogBank.y);
      vec3 powder=(diffuseSky+sunlight)*(.81+.27*drift+.14*grain+.18*(broad-.5)+.5*contours);
      powder*=.76+.22*brightness;
      // Roll off bright sun gradually to preserve contours on white slopes.
      vec3 hot=max(powder-.63,vec3(0.));
      powder=min(powder,vec3(.63))+.393*(1.-exp(-hot*2.53));
      vec3 chalk=mix(vec3(.135,.161,.204),vec3(.43,.344,.266),smoothstep(.28,.8,broad));
      vec3 crag=chalk*(vec3(.13,.225,.37)*sky + sunlight*max(.05,1.+reliefSun*2.));
      crag*=max(.13,.10+2.7*stone*stone+.54*contours);
      vec3 color=mix(powder,crag,exposed);

      // Use ortho contrast for individual dark crowns and snow-filled gaps.
      float clearings=mix(.356+(grain-.5)*.51+.26*(broad-.5),photo,local);
      float forest=smoothstep(.04,.92,biome.r+(grain-.5)*.42+(drift-.5)*.39-(clearings-.46)*.6);
      float tips=smoothstep(.31,.75,clearings+.36*contours+.22*(grain-.5));
      vec3 fir=vec3(.036,.083,.089)*(.38*sky+sunlit*1.5)*(.38+.94*clearings);
      color=mix(color,mix(fir,powder*.88,clamp(tips*.71+.045*grain,0.,1.)),forest*(1.-dry));

      float water=smoothstep(.22,.79,biome.g+.11*(drift-.5)+.11*(grain-.5));
      float fresnel=pow(1.-clamp(view.y,0.,1.),4.);
      float frost=smoothstep(.42,.87,.78*drift+.22*grain+.49*(broad-.5)+.27*swell.x);
      vec3 ice=mix(vec3(.013,.132,.227),vec3(.215,.527,.61),frost+.15*grain);
      ice=mix(ice,vec3(.55,.77,.89),.33*fresnel+.11*grain);
      ice*=.47+.32*sky+.49*sunlit;
      color=mix(color,ice,water);

      color=aerial(color,pos);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }
`,
  })
  material.addEventListener('dispose', () => {
    classes.dispose()
    assets.release()
  })
  return material
}

// Carve only a narrow seam under the race mesh. Rendering both unmodified
// surfaces would allow the ungraded hillside to protrude through the course.
function clearance(course) {
  const hash = new Map(),
    cell = 160
  // The last cut has an 80 m radius. Let it close behind the finish arch.
  for (let d = -72; d <= course.length - 26; d += 10) {
    const p = course.at(d)
    const x = Math.floor(p.x / cell),
      z = Math.floor(p.z / cell)
    for (let a = x - 1; a <= x + 1; a++)
      for (let b = z - 1; b <= z + 1; b++) {
        const k = a + b * 1000
        if (!hash.has(k)) hash.set(k, [])
        hash.get(k).push(p)
      }
  }
  return (x, z, y) => {
    const near = hash.get(Math.floor(x / cell) + 1000 * Math.floor(z / cell))
    if (!near) return y
    let best = 80 ** 2,
      level = y
    for (const p of near) {
      const d = (x - p.x) ** 2 + (z - p.z) ** 2
      if (d < best) {
        level = p.y
        best = d
      }
    }
    const f = clamp((80 - Math.sqrt(best)) / 23, 0, 1)
    return y - f * (Math.max(0, y - level) + 39)
  }
}

export function landscape(scene, course, assets, survey = false) {
  assets.air = airUniforms(course, survey)
  const sky = skyDome(assets.air)
  scene.add(sky)
  const mat = terrainMaterial(course, assets),
    carve = clearance(course),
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
    const pts = [],
      indices = [],
      attr = []
    const extras = new Map()
    const stride = n + 1
    function add(a, b) {
      const id = pts.length / 3
      const h = heights.get(crestKey(a, b)) ?? elevation(grid, a, b),
        kind = cover(grid, a, b)
      const depth = !survey && dist < 180 ? carve(a, b, h) : h
      pts.push(a, depth - 0.45, b)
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
      const key = crestKey(a, b)
      if (!extras.has(key)) extras.set(key, add(a, b))
      return extras.get(key)
    }
    function midpoint(i, j) {
      const a = pts[i * 3],
        b = pts[i * 3 + 2],
        c = pts[j * 3],
        d = pts[j * 3 + 2]
      if (a !== c && b !== d) return -1
      if (Math.abs(a - c) + Math.abs(b - d) <= 10) return -1
      const u = (a + c) / 2,
        v = (b + d) / 2
      return splits.has(crestKey(u, v)) ? vertex(u, v) : -1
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
      [x, z, 10, 0],
      [x + span, z, 0, 10],
      [x + span, z + span, -10, 0],
      [x, z + span, 0, -10],
    ]) {
      let previous
      for (let i = 0; i <= span / 10; i++) {
        const u = a + i * dx,
          v = b + i * dz,
          key = crestKey(u, v)
        if (!splits.has(key)) continue
        const j = vertex(u, v),
          k = pts.length / 3
        if (!normals.has(key)) normals.set(key, new T.Vector3())
        const sum = normals.get(key)
        if (i) sum.add(new T.Vector3().fromArray(normal, j * 3))
        seams.push({ sum, geo, j, k })
        pts.push(u, pts[j * 3 + 1] - step * 1.9, v)
        normal.push(0, 0, 0)
        attr.push(...attr.slice(j * 4, j * 4 + 4))
        if (i) indices.push(previous, j, k, k, k - 1, previous)
        previous = j
      }
    }
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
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
  return sky
}
