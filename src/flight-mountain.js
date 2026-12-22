import { Vector2, Vector4 } from 'three'
import { randomFrom } from './botany.js'
import { lines } from './geo.js'
import { clamp, mix } from './terrain.js'

// The mountain as flight rules 2 sees it from the air (#361): the snow shaded by sun and slope in
// place of the speckle that suits a skier's eye, wind-packed ridges close by, dark flat lakes, more
// air over the far ranges, and a forest that does not stand in rows. It patches the flight's own
// copy of the terrain shader and hands the scenery its trees. The race, the replay and rules 1
// keep theirs, and the obstacle envelope of src/flight-ground.js is never exceeded.
const NEAR = 150, // metres from the camera where the ridges have faded out
  HOLD = [900, 1400] // metres from a site where its ridges fade, and where another's may start

// Each is [text, replacement] and must be found once. The build drops comment lines from the
// shader, so none may match one.
export const PATCHES = [
  // Snow and rock part by slope from the air. Close to, the broken edge stays.
  [
    'float dry=1.-smoothstep(.44,.66,level+.26*pockets);',
    `float far=smoothstep(50.,300.,dist);
    pockets*=1.-.8*far;
    float dry=1.-smoothstep(.44,.66,level+.26*pockets);`,
  ],
  [
    'vec3 color=mix(powder,crag,bare);',
    `// The sun's side warm and white, the lee blue, and one more sample for the ridges.
    float sunny=smoothstep(.08,.62,direct)*cloud;
    powder*=mix(vec3(.8,.92,1.1),vec3(1.05,1.005,.94),mix(.5,sunny,.35+.65*far));
    float close=ridges.w*(1.-smoothstep(45.,${NEAR}.,dist))*smoothstep(.8,.95,n.y);
    vec2 site=pos.xz-ridges.xy;
    vec2 lie=vec2(sin(ridges.z),-cos(ridges.z));
    vec2 rows=vec2(dot(site,lie)*.6,dot(site,vec2(-lie.y,lie.x))*1.7);
    float ridge=valueNoise(rows)-.5;
    powder*=1.+.3*close*ridge*smoothstep(.4,.62,broad)*(.35+.65*sunny);
    vec3 color=mix(powder,crag,bare);
    vec3 open=color;`,
  ],
  // The painted crowns are the size of trees rather than of groves, with less snow between them.
  ['float tuft=valueNoise(uv*2430.);', 'float tuft=valueNoise(uv*5600.);'],
  ['return mix(gap,mix(fir,gap,.81*snow),density);', 'return mix(gap,mix(fir,gap,.08+.5*snow),density);'],
  // Under the standing trees the floor is shaded snow; the painted crowns take over beyond them.
  [
    'vec3 glacier=powder*mix(',
    `float shaded=smoothstep(0.,.4,trees)*(1.-smoothstep(.5,.95,dist/reach));
    color=mix(color,open*vec3(.46,.55,.66),.88*shaded);
    vec3 glacier=powder*mix(`,
  ],
  // Lakes lie flat and dark, with only a dusting where the wind has left it.
  [
    'float rim=(1.-smoothstep(0.,18.,abs(shore)))*coast;',
    `ice=mix(vec3(.022,.075,.125),ice,.3)*(.8+.5*fresnel);
    frost*=.3;
    float rim=(1.-smoothstep(0.,18.,abs(shore)))*coast;`,
  ],
  // More air between 5 and 40 km, so each range stands off from the next.
  ['+sqAir(dist)*.0000000055;', '+sqAir(dist)*.0000000055+.16*smoothstep(3500.,12000.,dist);'],
]

const warned = new Set()

export function paint(material) {
  // The site the ridges lie round, their bearing and how far they show, and how far trees stand.
  const ridges = { value: new Vector4() },
    reach = { value: 360 }
  let shader = material.fragmentShader
  // Tests dress the pads with a plain material.
  if (!shader) return { ridges, reach }
  // The changes lean on one another, so a shader that has lost a line keeps its own look, and says so.
  const missed = PATCHES.filter(([text]) => !shader.includes(text))
  for (const [text] of missed) {
    if (warned.has(text)) continue
    warned.add(text)
    console.warn('Flight rules 2 left the mountain unpainted: the terrain shader has no ' + text)
  }
  if (missed.length) return { ridges, reach }
  Object.assign(material.uniforms, { ridges, reach })
  for (const [text, now] of PATCHES) shader = shader.replace(text, now)
  material.fragmentShader = 'uniform vec4 ridges;\nuniform float reach;\n' + shader
  return { ridges, reach }
}

// Turns the ridges along the nearest site's prevailing wind. A site keeps them until they have
// faded, so they never swing in view.
export function windRidges(ridges, ground, air) {
  let site = null
  const at = new Vector2()
  return ({ x, z }) => {
    const away = (s) => Math.hypot(s.x - x, s.z - z)
    if (!site || away(site) >= HOLD[1]) {
      site = ground.sites.reduce((a, b) => (away(b) < away(a) ? b : a))
      at.set(site.x, site.z)
      ridges.value.set(at.x, at.y, air.surface(site, 0).from, 0)
    }
    ridges.value.w = 1 - clamp((away(site) - HOLD[0]) / (HOLD[1] - HOLD[0]), 0, 1)
  }
}

// The tree of a 10 m forest cell, the same on every flight and at every distance, or null for a
// gap. It strays from the middle only where the cells all round are forest too, and `ceiling` is
// the lowest obstacle under its crown, which it stays below.
const CELL = 10,
  STRAY = 7.4, // metres across the middle of a cell that a trunk may stand
  CROWN = 3.9,
  KEPT = 6000, // cells to a generation: over the 4,100 of the widest view
  COARSE = 500 // metres of mountain that share a treeline
const KINDS = ['lodgepole', 'spruce']
// Trees thin out lower on the dry side of the Divide, as in botany.js: by the run nearest.
function treeLine(ground, x, z) {
  const site = ground.sites.reduce((a, b) =>
    Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a,
  )
  const id = site.pickup ?? site.courses[0]
  return lines.find((line) => line.id === id)?.west === false ? 1830 : 2090
}

export function grow(ground) {
  const dry = new Map()
  // By the coarse cell's middle, so it is the same from wherever it is first asked.
  function line(x, z) {
    const a = Math.floor(x / COARSE),
      b = Math.floor(z / COARSE)
    const key = a * 1e6 + b
    if (!dry.has(key)) dry.set(key, treeLine(ground, (a + 0.5) * COARSE, (b + 0.5) * COARSE))
    return dry.get(key)
  }
  const wooded = (a, b) => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        if (ground.land(a + i * CELL, b + j * CELL) !== 1 || ground.clear(a + i * CELL, b + j * CELL))
          return false
    return true
  }
  function plant(a, b) {
    const rand = randomFrom(Math.imul(a, 19349663) ^ Math.imul(b, 83492791))
    // The first numbers of neighbouring cells are alike.
    rand()
    rand()
    const [dx, dz, size, kind, tone, turn, gap] = Array.from({ length: 7 }, rand)
    const y = ground.height(a, b)
    const high = clamp((y - line(a, b) + 420) / 420, 0, 1)
    if (gap < 0.06 + 0.6 * high * high) return null
    const stray = wooded(a, b) ? STRAY : 1.6
    const x = a + stray * (dx - 0.5),
      z = b + stray * (dz - 0.5)
    let ceiling = ground.obstacle(x, z)
    for (const [i, j] of [
      [CROWN, 0],
      [-CROWN, 0],
      [0, CROWN],
      [0, -CROWN],
    ])
      ceiling = Math.min(ceiling, ground.obstacle(x + i, z + j))
    // Spruce takes over uphill, in stands rather than tree by tree.
    const stand = randomFrom(Math.imul(Math.floor(a / 70), 7349) ^ Math.imul(Math.floor(b / 70), 9151))
    stand()
    const share = 0.15 + 0.6 * clamp((y - 1200) / 600, 0, 1)
    const type = KINDS[Number(0.55 * kind + 0.45 * stand() < share)]
    return {
      x,
      z,
      ceiling,
      type,
      tall: 17 * (0.7 + 0.6 * size) * (1 - 0.3 * high),
      wide: mix(0.84, 1.08, size),
      tone: 0.98 + 0.16 * (tone - 0.5),
      turn: 2 * Math.PI * turn,
    }
  }
  // Each step of the aircraft asks again for thousands of cells, nearly all of them unchanged. What
  // it asked for lately is in `young`, and the generation before is dropped whole. A view fits in
  // one, so no tree in sight is ever planted twice.
  let young = new Map(),
    old = new Map()
  return (a, b) => {
    const key = a * 1e6 + b
    let tree = young.get(key)
    if (tree !== undefined) return tree
    tree = old.get(key)
    if (tree === undefined) tree = plant(a, b)
    if (young.size >= KEPT) {
      old = young
      young = new Map()
    }
    young.set(key, tree)
    return tree
  }
}
