import { airGLSL, airUniforms, sunVector } from './atmosphere.js'
import { skyDome } from './sky.js'
import * as T from 'three'
import { elevation, cover, clamp, W, H } from './terrain.js'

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
export function classMap(origin, land) {
  const size = 1024
  const pixels = new Uint8Array(size * size * 2)
  let row = 0
  const classes = texture(pixels, size, T.RGFormat)
  function fill(rows = size) {
    const end = Math.min(row + rows, size)
    for (let r = row; r < end; r++)
      for (let c = 0; c < size; c++) {
        const type = land(origin.x + c * 10 + 5, origin.y + r * 10 + 5)
        const i = (r * size + c) * 2
        pixels[i] = type === 1 ? 255 : 0
        pixels[i + 1] = type === 3 ? 255 : 0
      }
    row = end
    return row === size
  }
  return { classes, fill }
}

export function terrainMaterial(assets) {
  return new T.ShaderMaterial({
    uniforms: {
      ...assets.air,
      sun: { value: sunVector },
      pattern: { value: pattern },
      coverage: { value: assets.photo ? 1 : 0 },
      classes: { value: assets.classes ?? null },
      origin: { value: assets.origin ?? new T.Vector2() },
      ortho: { value: assets.photo ?? null },
      irradiance: { value: assets.light ?? null },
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
    uniform float coverage;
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
      float local=coverage*(1.-smoothstep(.394,.499,max(edge.x,edge.y)));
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
  const mask = classMap(assets.origin, (x, z) => cover(course.grid, x, z))
  mask.fill()
  const mat = terrainMaterial({ ...assets, classes: mask.classes })
  mat.addEventListener('dispose', () => {
    mask.classes.dispose()
    assets.release()
  })
  const carve = clearance(course),
    grid = course.grid
  const xs = course.pts.map((p) => p.x),
    zs = course.pts.map((p) => p.z)
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    zmin = Math.min(...zs),
    zmax = Math.max(...zs)
  const N = 32
  function patch(x, z, step) {
    const span = N * step
    if (x >= W || z >= H || x + span <= 0 || z + span <= 0) return
    const dist = Math.hypot(Math.max(0, xmin - x - span, x - xmax), Math.max(0, zmin - z - span, z - zmax))
    if (dist > 21500) return
    if (step > 10 && dist < { 20: 295, 40: 1340, 80: 3490, 160: 8400 }[step]) {
      for (const dx of [0, span / 2]) for (const dz of [0, span / 2]) patch(x + dx, z + dz, step / 2)
      return
    }
    const pts = [],
      indices = [],
      attr = []
    const stride = N + 1
    for (let row = 0; row <= N; row++)
      for (let col = 0; col <= N; col++) {
        const a = x + col * step,
          b = z + row * step,
          h = elevation(grid, a, b),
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
        const i = row * stride + col
        if (row && col) indices.push(i - stride - 1, i - 1, i, i - stride - 1, i, i - stride)
      }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const normals = Array.from(geo.attributes.normal.array)
    // Downward skirts mask T-junctions at level changes without moving the surface.
    for (const [start, inc] of [
      [0, 1],
      [N, stride],
      [stride * stride - 1, -1],
      [N * stride, -stride],
    ]) {
      for (let i = 0; i <= N; i++) {
        const j = start + i * inc,
          k = pts.length / 3
        pts.push(pts[j * 3], pts[j * 3 + 1] - step * 1.9, pts[j * 3 + 2])
        normals.push(...normals.slice(j * 3, j * 3 + 3))
        attr.push(...attr.slice(j * 4, j * 4 + 4))
        if (i) indices.push(j - inc, j, k, k, k - 1, j - inc)
      }
    }
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geo.setAttribute('biome', new T.Float32BufferAttribute(attr, 4))
    geo.setIndex(indices)
    const part = new T.Mesh(geo, mat)
    part.userData.dem = { x, z, step, n: N }
    part.renderOrder = 3
    scene.add(part)
  }
  for (let x = 0; x < W; x += 160 * N) for (let z = 0; z < H; z += 160 * N) patch(x, z, 160)
  return sky
}
