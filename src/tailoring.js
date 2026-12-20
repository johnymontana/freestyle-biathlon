import * as T from 'three'
import { mix } from './geo.js'

// Livery slots (#164), in the order of PALETTE in src/rivals/personas.js. scripts/skier.py
// writes slot k as k / 8 in the alpha of each face's colour and 1 on faces no livery paints,
// on every level of the GLB. COLOR_0's red, green and blue stay the painted shading.
export const SLOTS = ['jacket', 'trousers', 'trim', 'headwear', 'skis']
// Each slot's first pigment in skier.py. A face is repainted at its own luminance relative to
// this one, so darker panels, contact shading and the weave stay as painted.
export const SLOT_PIGMENTS = [0xf75b1e, 0x25374c, 0xeef6ff, 0x24364b, 0x192a40]
const luminance = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
export const slotReference = SLOT_PIGMENTS.map((hex) => luminance(new T.Color(hex)))
const references = slotReference.map((l) => l.toFixed(5)).join(', ')
// GLSL that repaints diffuseColor by slot. Needs vColor with alpha, a palette and painted.
export const liveryGLSL = /* glsl */ `
  #ifdef USE_COLOR_ALPHA
  {
    const float reference[5] = float[5](${references});
    float code = vColor.a * 8.0;
    if (painted > 0.5 && code < 4.5) {
      int slot = int(code + 0.5);
      float shade = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / reference[slot];
      diffuseColor.rgb = palette[slot] * min(shade, 2.0);
    }
  }
  #endif
`

// Adds the livery to a material's shader: one program for every rider, each rider's colours
// in its own material's uniforms. dress() sets them.
function paintable(mat, key, patch = () => {}) {
  const livery = (mat.userData.livery = {
    palette: { value: SLOTS.map(() => new T.Color()) },
    painted: { value: 0 },
  })
  mat.customProgramCacheKey = () => key
  mat.onBeforeCompile = (shader, renderer) => {
    patch(shader, renderer)
    Object.assign(shader.uniforms, livery)
    shader.fragmentShader =
      'uniform vec3 palette[5];\nuniform float painted;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + liveryGLSL)
  }
}

// Paints a skier's slots in `palette`, an object with a colour per slot such as a persona's,
// or restores the painted pigments when palette is null. Every material in `scene` must be its
// own: skierCopy() gives a skier its own materials.
export function dress(scene, palette) {
  scene.traverse((obj) => {
    const livery = obj.material?.userData?.livery
    // A clone of a patched material carries a JSON copy of this state but no patch: skip it.
    if (!livery?.palette?.value[0]?.isColor) return
    livery.painted.value = palette ? 1 : 0
    if (palette) SLOTS.forEach((slot, i) => livery.palette.value[i].set(palette[slot]))
  })
}

// Patches the skier materials that carry no texture or reflection of their own.
export function plain(mat) {
  paintable(mat, 'skier-plain')
}

// One tile per fabric, measured in garment UV metres. Pack height, roughness
// and dye variation together so the weave filters out at skiing distance.
function textile(canvas) {
  const n = 256
  const data = new Uint8ClampedArray(n * n * 4)
  let seed = canvas ? 8153 : 4529
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 - 0.5
  const noise = Float32Array.from({ length: n * n }, random)
  const at = (x, y) => noise[(x & 255) + (y & 255) * n]
  function octave(x, y, stride) {
    const u = x / stride,
      v = y / stride,
      a = Math.floor(u),
      b = Math.floor(v)
    const band = (i, j) => at(i * stride, j * stride)
    return mix(mix(band(a, b), band(a + 1, b), u - a), mix(band(a, b + 1), band(a + 1, b + 1), u - a), v - b)
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // Dense diagonal twill on the bib, fine ripstop squares on the jacket.
      const rib = (x + y) % 4 < 2 ? 1 : -1
      const grid = x % 16 === 0 || y % 16 === 0 ? 1 : 0
      const weave = canvas ? rib * 19 : grid * 41 + ((x ^ y) & 1 ? 6 : -6)
      const grain = random() * 41 + weave
      const crease = octave(x + y, y, 32) + 0.58 * octave(x, y - x, 16) + 0.36 * octave(x, y, 8)
      const i = 4 * (x + y * n)
      data[i] = 128 + grain + 88 * crease
      data[i + 1] = 219 + grain * 0.57 - 44 * crease
      data[i + 2] = 128 + grain * 1.3 + 54 * crease
      data[i + 3] = 255
    }
  }
  const map = new T.DataTexture(new Uint8Array(data.buffer), n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.setScalar(canvas ? 4 : 5)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// One tile per fabric for the page: every rider's clothing shares them. Disposing a rider frees
// only its materials; three uploads a tile again if a later rider draws it.
const tiles = new Map()
const tile = (canvas) =>
  tiles.has(canvas) ? tiles.get(canvas) : tiles.set(canvas, textile(canvas)).get(canvas)

export function clothing(mat) {
  const canvas = mat.name === 'Canvas'
  const map = tile(canvas)
  mat.bumpMap = mat.roughnessMap = map
  mat.bumpScale = canvas ? 0.96 : 0.72
  paintable(mat, 'skier-textile', (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        diffuseColor.rgb *= 1. + (texelRoughness.b - .5) * .82;
        `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        float grazing = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.);
        outgoingLight += vec3(.073,.095,.125) * grazing * roughnessFactor;
        #include <opaque_fragment>
        `,
      )
  })
}

export function hardware(mat, sky) {
  paintable(mat, 'skier-hardware', (shader) => {
    shader.uniforms.mountains = { value: sky }
    shader.fragmentShader =
      'uniform sampler2D mountains;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye=normalize(vViewPosition);
      vec3 reflectDir=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      vec3 bright=texture2D(mountains,vec2(.5+.42*reflectDir.x,.51+.45*reflectDir.y),2.).rgb;
      float gloss=.035+.24*pow(1.-max(0.,dot(eye,normal)),4.);
      outgoingLight+=bright*gloss*vec3(.69,.83,1.);
      #include <opaque_fragment>
    `,
      )
  })
}

export function goggles(mat, sky) {
  mat.customProgramCacheKey = () => 'goggle-reflection'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.reflection = { value: sky }
    shader.fragmentShader =
      'uniform sampler2D reflection;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     // Keep the mountain horizon level as the skier leans. The lens coating
     // shifts from deep cobalt to cyan at grazing angles.
     vec3 eye = normalize(vViewPosition);
     vec3 ray = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
     vec3 reflected = texture2D(reflection, vec2(.5 + .45*ray.x, .52 + .45*ray.y)).rgb;
     float rim = 1. - saturate(dot(normal, eye));
     vec3 coating = mix(vec3(.075,.31,.77),vec3(.23,.81,.91),smoothstep(.12,.86,rim));
     outgoingLight = .18*outgoingLight + reflected * coating * (.58+.57*smoothstep(-.4,.4,ray.y));
     outgoingLight += vec3(.28,.48,.69)*pow(rim,4.);
     #include <opaque_fragment>`,
      )
  }
}
