// The far-field skier (#171): a camera-facing card cut from an atlas of poses and headings.
// The atlas is drawn once from the full skier at load, so no picture of the skier is shipped.
// Each rider is one quad and one draw. The vertex shader picks the heading cell from the
// rider's facing and the camera, so a frame costs the CPU only the pose cell and the tint.
import * as T from 'three'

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

// Draws the colour and jacket-mask atlases from `view`, a full skier from skier() that
// belongs to the atlas alone: the result's dispose() frees its materials and textures too.
// Call redraw() when a lost WebGL context is restored.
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
  const white = new T.MeshBasicMaterial({ color: 0xffffff })
  const black = new T.MeshBasicMaterial({ color: 0x000000 })
  const flat = meshes.map((m) => (m.material.name === 'Shell' ? white : black))
  // Draws every cell. Called again after a lost WebGL context returns, which empties targets.
  function draw() {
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
    renderer.setRenderTarget(previous.target)
    renderer.setClearColor(previous.clear, previous.alpha)
    renderer.shadowMap.enabled = previous.shadows
    // Drawing into a target compiles linear-output variants that only the atlas uses: release
    // them and the textile textures now. A redraw compiles and uploads them again.
    for (const material of new Set([...lit, white, black])) material.dispose()
  }
  draw()
  return {
    colour,
    mask,
    redraw: draw,
    dispose() {
      colour.dispose()
      mask.dispose()
      white.dispose()
      black.dispose()
      // The skier's materials are its own clones; disposing one frees its textile texture.
      for (const material of new Set(lit)) material.dispose()
      // Its skeleton is never in a drawn scene, so nothing else frees its bone texture.
      for (const m of meshes) m.skeleton?.dispose()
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
uniform vec3 tint;
uniform float tinted;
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
  float jacket = texture2D(mask, vUv).r / c.a * tinted;
  float light = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  rgb = mix(rgb, tint * light * 3.2, clamp(jacket, 0.0, 1.0));
  gl_FragColor = vec4(rgb, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

const quad = new T.PlaneGeometry(span, span)

// A rider on the ground drawn as one card. `root` takes the same placement as a skier's
// root, and pose(r) sets the cell. tint, a colour, recolours the jacket.
export function impostor(atlas, tint = null) {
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
      tint: { value: new T.Color(tint ?? 0xffffff) },
      tinted: { value: tint == null ? 0 : 1 },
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
