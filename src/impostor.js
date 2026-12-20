// The far-field skier (#171): a camera-facing card cut from an atlas of poses and headings.
// The atlas is drawn once from the full skier at load, so no picture of the skier is shipped.
// Each rider is one quad and one draw. The vertex shader picks the heading cell from the
// rider's facing and the camera, so a frame costs the CPU only the pose cell and the palette.
import * as T from 'three'
import { SLOTS, slotReference } from './tailoring.js'

export const headings = 32
// Ground poses read at distance: each turn upright and tucked. A rider in the air keeps
// geometry (detailAt in rider.js), so the atlas holds no flight pose.
const turns = [-0.9, -0.45, 0, 0.45, 0.9]
export const poses = [0, 1].flatMap((tuck) => turns.map((turn) => ({ state: { turn, v: turn * 11, tuck } })))
// Each cell frames this square, in metres, about the pivot. It holds every ground pose.
export const span = 2.8
const pivot = 0.89
const cell = 64
// The cards are drawn from a little above, as the chase camera sees a rider ahead.
const elevation = 0.14

export function poseCell(r) {
  const step = Math.round(T.MathUtils.clamp((r.turn ?? 0) / 0.45, -2, 2)) + 2
  return ((r.tuck ?? 0) > 0.5 ? turns.length : 0) + step
}

const riderState = (state) => ({ speed: 24, turn: 0, tuck: 0, v: 0, landing: 0, ...state })

function target() {
  const rt = new T.WebGLRenderTarget(headings * cell, poses.length * cell, {
    samples: 4,
    // Mipmaps are built once, after the last cell, not after each of the hundreds of cells.
    generateMipmaps: false,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
  })
  rt.texture.colorSpace = T.SRGBColorSpace
  return rt
}

// The livery slots the mask atlas holds, one per channel (#164). Trim is left out: its piping
// and logos are under a pixel on a card, which keeps its painted pigment.
export const cardSlots = ['jacket', 'trousers', 'headwear', 'skis']
const cardSlotIndex = cardSlots.map((slot) => SLOTS.indexOf(slot))

// Writes the weight of each card slot to one channel, from the slot code in the colour alpha.
function slotMask() {
  const mat = new T.MeshBasicMaterial({ vertexColors: true })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      #ifdef USE_COLOR_ALPHA
      vec4 slot = vec4(${cardSlotIndex.map((i) => i.toFixed(1)).join(', ')});
      gl_FragColor = vec4(lessThan(abs(vColor.a * 8.0 - slot), vec4(0.5)));
      #else
      gl_FragColor = vec4(0.0);
      #endif
      `,
    )
  }
  return mat
}

// Draws the colour and slot-mask atlases from `view`, a full skier from skier() that
// belongs to the atlas alone: the result's dispose() frees its materials and textures too.
// Dispose it with the course.
export function impostorAtlas(renderer, view) {
  const scene = new T.Scene()
  const key = new T.DirectionalLight(0xfff2dd, 2.2)
  key.position.set(2, 4, 2)
  const rim = new T.DirectionalLight(0xc1e2ff, 1.2)
  rim.position.set(-2, 2, -3)
  scene.add(view.root, key, rim, new T.HemisphereLight(0xe6edff, 0xc2dbff, 1.63))
  const half = span / 2
  const camera = new T.OrthographicCamera(-half, half, half, -half, 0.1, 20)
  const colour = target()
  const mask = target()
  const meshes = []
  view.root.traverse((obj) => obj.isMesh && meshes.push(obj))
  const lit = meshes.map((m) => m.material)
  const slots = slotMask()
  const flat = meshes.map(() => slots)
  const previous = {
    target: renderer.getRenderTarget(),
    clear: renderer.getClearColor(new T.Color()),
    alpha: renderer.getClearAlpha(),
    shadows: renderer.shadowMap.enabled,
  }
  renderer.shadowMap.enabled = false
  renderer.setClearColor(0x000000, 0)
  for (const [out, materials] of [
    [colour, lit],
    [mask, flat],
  ]) {
    meshes.forEach((m, i) => (m.material = materials[i]))
    out.scissorTest = true
    poses.forEach(({ state }, p) => {
      view.pose(riderState(state), 1)
      for (let h = 0; h < headings; h++) {
        const a = (h / headings) * Math.PI * 2
        camera.position.set(Math.sin(a) * 8, pivot + Math.sin(elevation) * 8, Math.cos(a) * 8)
        camera.lookAt(0, pivot, 0)
        camera.updateMatrixWorld()
        // The target's viewport applies when it is bound. The automatic clear stays in the cell.
        out.viewport.set(h * cell, p * cell, cell, cell)
        out.scissor.copy(out.viewport)
        out.texture.generateMipmaps = p === poses.length - 1 && h === headings - 1
        renderer.setRenderTarget(out)
        renderer.render(scene, camera)
      }
    })
    out.scissorTest = false
  }
  meshes.forEach((m, i) => (m.material = lit[i]))
  slots.dispose()
  renderer.setRenderTarget(previous.target)
  renderer.setClearColor(previous.clear, previous.alpha)
  renderer.shadowMap.enabled = previous.shadows
  return {
    colour,
    mask,
    dispose() {
      colour.dispose()
      mask.dispose()
      // The skier's materials are its own clones. The textile tiles are shared and stay.
      for (const material of new Set(lit)) material.dispose()
    },
  }
}

// One program for every card: the material differs only in uniforms.
const vertexShader = /* glsl */ `
uniform float pose;
varying vec2 vUv;
#include <fog_pars_vertex>
const float headings = ${headings.toFixed(1)};
const float poses = ${poses.length.toFixed(1)};
void main() {
  vec4 centre = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // The camera's direction in the rider's frame picks the nearest drawn heading.
  vec3 local = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  float a = atan(local.x, local.z);
  float h = mod(floor(a / 6.2831853 * headings + 0.5), headings);
  vUv = vec2((h + uv.x) / headings, (pose + uv.y) / poses);
  vec2 size = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  vec4 mvPosition = centre + vec4(position.xy * size, 0.0, 0.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`
const fragmentShader = /* glsl */ `
#ifndef MIP_GAIN
#define MIP_GAIN 0.3
#endif
uniform sampler2D colour;
uniform sampler2D mask;
uniform vec3 palette[4];
uniform float painted;
const vec4 reference = vec4(${cardSlotIndex.map((i) => slotReference[i].toFixed(5)).join(', ')});
varying vec2 vUv;
#include <fog_pars_fragment>
void main() {
  vec4 c = texture2D(colour, vUv);
  // Averaging alpha into smaller mips thins legs, skis and poles until they vanish. Scale
  // the cut with the mip level so the card keeps the full model's outline at distance.
  vec2 texel = vUv * vec2(textureSize(colour, 0));
  float level = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
  if (c.a * (1.0 + level * MIP_GAIN) < 0.5) discard;
  // The atlas was drawn over clear black, so filtered texels are premultiplied.
  vec3 rgb = c.rgb / c.a;
  // Each slot is repainted at the drawn texel's brightness relative to its pigment, as
  // tailoring.js does on the skier, so the atlas's lighting carries over to the palette.
  vec4 weight = clamp(texture2D(mask, vUv) / c.a, 0.0, 1.0) * painted;
  vec4 shade = min(vec4(dot(rgb, vec3(0.2126, 0.7152, 0.0722))) / reference, vec4(2.0));
  vec3 painting = palette[0] * shade.x * weight.x + palette[1] * shade.y * weight.y +
    palette[2] * shade.z * weight.z + palette[3] * shade.w * weight.w;
  rgb = rgb * (1.0 - min(1.0, dot(weight, vec4(1.0)))) + painting;
  gl_FragColor = vec4(rgb, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

const quad = new T.PlaneGeometry(span, span)

// A rider on the ground drawn as one card. `root` takes the same placement as a skier's
// root, and pose(r) sets the cell. palette, an object with a colour per slot such as a
// persona's, repaints the card slots; without one the card keeps the painted pigments.
export function impostor(atlas, palette = null) {
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    fog: true,
    uniforms: {
      // Only the fog uniforms are cloned: three cannot clone a render target's texture.
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      colour: { value: atlas.colour.texture },
      mask: { value: atlas.mask.texture },
      pose: { value: 0 },
      palette: { value: cardSlots.map((slot) => new T.Color(palette?.[slot] ?? 0xffffff)) },
      painted: { value: palette ? 1 : 0 },
    },
  })
  const card = new T.Mesh(quad, material)
  card.name = 'Impostor'
  card.position.y = pivot
  card.castShadow = card.receiveShadow = false
  const root = new T.Group()
  root.name = 'Distant skier'
  root.add(card)
  return {
    root,
    pose(r) {
      material.uniforms.pose.value = poseCell(r)
    },
  }
}
