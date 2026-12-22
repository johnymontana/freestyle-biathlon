import * as T from 'three'
import { mistTransmission, sunVector } from './atmosphere.js'
import { createFigures } from './flight-figures.js'
import { createMarkers } from './flight-markers.js'
import { windRidges } from './flight-mountain.js'
import { createPlumes } from './flight-plumes.js'
import { stakeOpacity, stakeSpot, staked } from './flight-whiteout.js'

// Draws flight rules 2's whiteout, flat light and landing stake (#349) from the numbers that
// flight-whiteout.js steps, with the spindrift plumes of #343. Four draw calls at most, the blown
// snow, the veil, the stake and its shadow, and one more for the fade of a strike (#351). Nothing here feeds back into the flight.
export const SPRITES = 220
const STAKE_RANGE = 1500, // metres
  VEIL_ORDER = 900, // after everything transparent, and the stake after that
  CABIN = 2.6 // metres from the pilot's eye that the veil stays beyond, so the panel reads clearly

// Puffs roll outward and up from under the disc and drift downwind. `phase` is the flight clock.
const snowVertex = `
attribute vec4 seed;
uniform float phase,cloud;
uniform vec3 centre;
uniform vec2 drift,slope;
varying vec2 vUv;
varying float vAlpha;
void main(){
  float age=fract(seed.x+phase*(.3+.16*seed.y));
  float angle=6.28318*seed.z+age*.5;
  float r=1.8+age*(6.+6.*seed.w);
  vec2 out2=r*vec2(cos(angle),sin(angle))+drift*age*.8;
  float roll=(.35+3.8*seed.y*cloud)*age*(1.6-.6*age);
  vec3 p=centre+vec3(out2.x,roll+dot(out2,slope)+.15,out2.y);
  float size=(1.8+3.8*age)*(.75+.5*seed.w)*(.6+.4*cloud);
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  p+=(right*(uv.x-.5)*1.5+up*(uv.y-.5))*size;
  vUv=uv*2.-1.;
  vec4 view=viewMatrix*vec4(p,1.);
  // A puff thins as it nears the eye, so none fills the screen.
  vAlpha=cloud*sin(3.14159*min(1.,age*1.04))*smoothstep(1.5,6.,-view.z);
  gl_Position=projectionMatrix*view;
}`
const snowFragment = `
uniform float flatLight;
varying vec2 vUv;
varying float vAlpha;
void main(){
  float a=1.-dot(vUv,vUv);
  if(a<=0.)discard;
  a*=a*.5*vAlpha;
  if(a<.003)discard;
  gl_FragColor=vec4(mix(vec3(.86,.93,1.),vec3(.84,.86,.88),flatLight),a);
  #include <colorspace_fragment>
}`

function snow() {
  const plane = new T.PlaneGeometry(1, 1)
  const geometry = new T.InstancedBufferGeometry().copy(plane)
  plane.dispose()
  const seed = new Float32Array(SPRITES * 4)
  // Low-discrepancy, so the puffs are even and the same every flight.
  for (let i = 0; i < SPRITES; i++)
    for (let k = 0; k < 4; k++) seed[4 * i + k] = ((i + 1) * [0.618034, 0.754878, 0.569841, 0.819173][k]) % 1
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4))
  geometry.instanceCount = SPRITES
  const uniforms = {
    phase: { value: 0 },
    cloud: { value: 0 },
    flatLight: { value: 0 },
    centre: { value: new T.Vector3() },
    drift: { value: new T.Vector2() },
    slope: { value: new T.Vector2() },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: snowVertex,
    fragmentShader: snowFragment,
    transparent: true,
    depthWrite: false,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'RotorSnow'
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  return mesh
}

// A full-screen white at one depth: just past the cabin in the cockpit, or over everything.
function veil(order = VEIL_ORDER, name = 'WhiteoutVeil') {
  const uniforms = {
    opacity: { value: 0 },
    depth: { value: -1 },
    tint: { value: new T.Color(0.86, 0.9, 0.94) },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `uniform float depth;
void main(){gl_Position=vec4(position.xy,depth,1.);}`,
    fragmentShader: `uniform vec3 tint;
uniform float opacity;
void main(){
  gl_FragColor=vec4(tint,opacity);
  #include <colorspace_fragment>
}`,
    transparent: true,
    depthWrite: false,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.renderOrder = order
  mesh.userData.near = 0
  const point = new T.Vector4()
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const { near } = mesh.userData
    if (near) point.set(0, 0, -near, 1).applyMatrix4(camera.projectionMatrix)
    uniforms.depth.value = near ? point.z / point.w : -1
  }
  return mesh
}

// A 2 m orange pole, its pennant and a collar on the snow that reads from straight above. One
// geometry, so one draw, over the veil that hides the rest of the pad's markers (#359).
function stake() {
  const position = [],
    color = [],
    index = []
  function add(geometry, tint) {
    const from = position.length / 3
    const flat = geometry.index ? geometry : geometry.setIndex([...geometry.attributes.position.array.keys()])
    position.push(...flat.attributes.position.array)
    for (let i = 0; i < flat.attributes.position.count; i++) color.push(...tint)
    index.push(...[...flat.index.array].map((i) => i + from))
    geometry.dispose()
  }
  const orange = [1, 0.17, 0.01],
    band = [0.02, 0.05, 0.12]
  add(new T.CylinderGeometry(0.08, 0.09, 2, 8).translate(0, 1, 0), orange)
  add(new T.CylinderGeometry(0.1, 0.1, 0.2, 8).translate(0, 1.15, 0), band)
  add(new T.CylinderGeometry(0.6, 0.7, 0.07, 16).translate(0, 0.06, 0), orange)
  // The pennant streams along +x and droops, so it also shows from above.
  const flag = new T.BufferGeometry()
  const points = [0, 1.98, 0, 0, 1.2, 0.05, 1.5, 1.5, 0.55]
  flag.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  add(flag, orange)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    fog: false,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'LandingStake'
  mesh.renderOrder = VEIL_ORDER + 2
  return mesh
}

// The stake's crisp shadow, draped down the sun's direction.
const PIECES = 12
function stakeShadow() {
  const geometry = new T.PlaneGeometry(1, 1, 1, PIECES)
  const material = new T.MeshBasicMaterial({
    color: 0x16293f,
    transparent: true,
    opacity: 0.55,
    side: T.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'StakeShadow'
  mesh.renderOrder = VEIL_ORDER + 1
  return mesh
}

function drape(mesh, spot, height) {
  const flat = Math.hypot(sunVector.x, sunVector.z)
  const ux = -sunVector.x / flat,
    uz = -sunVector.z / flat
  const reach = (2 * flat) / sunVector.y
  const y = height(spot.x, spot.z)
  const at = mesh.geometry.attributes.position
  for (let i = 0; i < at.count; i++) {
    const side = i % 2 ? 0.09 : -0.09,
      along = (Math.floor(i / 2) / PIECES) * reach
    const x = ux * along - uz * side,
      z = uz * along + ux * side
    at.setXYZ(i, x, height(spot.x + x, spot.z + z) - y + 0.05, z)
  }
  at.needsUpdate = true
  mesh.geometry.computeBoundingSphere()
  mesh.position.set(spot.x, y, spot.z)
}

// Flat light (#349) patches only the flight's own terrain, and only under rules 2: the bright
// snow loses its colour and most of its shading, and dark trees and rock keep theirs. Returns
// the uniform that sets it.
const SURFACE = 'gl_FragColor=vec4(aerial(color,pos),1.);'
export function flatten(material) {
  const flatLight = { value: 0 }
  // Only in a flight's terrain: tests dress the pads with a plain material.
  if (!material.fragmentShader?.includes(SURFACE)) return flatLight
  material.uniforms.flatLight = flatLight
  material.fragmentShader = material.fragmentShader
    .replace('void main(){', 'uniform float flatLight;\nvoid main(){')
    .replace(
      SURFACE,
      `float grey=dot(color,vec3(.25,.6,.15));
      float white=flatLight*smoothstep(.12,.34,grey);
      color=mix(color,vec3(.58,.6,.62)+.16*(vec3(grey)-.5),.9*white);
      ${SURFACE}`,
    )
  return flatLight
}

// Under flat light the sun goes, the overcast closes and mist takes the view at about 3 km.
const DENSITY = 0.00062
function overcast(park, flatLight) {
  const sun = park.sky?.parent?.children.find((o) => o.isDirectionalLight)
  const { air } = park
  const clear = sun && {
    sun: sun.intensity,
    vapor: air.vapor.value,
    overcast: air.overcast.value,
    ceiling: air.fogBank.value.x,
    tint: air.vaporColor.value.clone(),
  }
  const grey = new T.Color(0.7, 0.74, 0.79)
  let last = 0
  return (flat) => {
    if (!clear || flat === last) return
    last = flatLight.value = flat
    const mix = T.MathUtils.lerp
    sun.intensity = mix(clear.sun, 0.55, flat)
    air.vapor.value = mix(clear.vapor, 0.1, flat)
    air.overcast.value = mix(clear.overcast, 0.8, flat)
    // Mist fills the valley to well over the pads.
    air.fogBank.value.x = mix(clear.ceiling, 4200, Math.sqrt(flat))
    air.fogBank.value.z = DENSITY * flat
    // mistTransmission caps the mist at the reach of a ski run's flurries; from the air it goes on.
    air.mistLimit.value = 1 - mistTransmission(DENSITY * flat * 3)
    air.vaporColor.value.copy(clear.tint).lerp(grey, flat)
  }
}

// Everything flight rules 2 adds to the scene. `views.view` picks the veil: chase and cockpit
// have it, and the downward view looks through the blown snow alone. `figure`, where the skier model
// loaded, makes a skier scene for the group (#352).
export function createScenery(scene, ground, air, park, views, figure) {
  const figures = figure && createFigures(scene, ground, park, views, figure(), VEIL_ORDER + 2)
  const plumes = createPlumes(scene, ground, air, park.air)
  const markers = createMarkers(scene, ground, air, park)
  const lie = ground.ridges && windRidges(ground.ridges, ground, air)
  const puffs = snow(),
    white = veil(),
    // A strike's fade (#351), over the cabin and the stake too.
    fade = veil(VEIL_ORDER + 10, 'StrikeFade'),
    pole = stake(),
    shadow = stakeShadow()
  fade.visible = false
  const bright = fade.material.uniforms.tint.value.clone(),
    dim = new T.Color(0.2, 0.27, 0.36)
  scene.add(puffs, white, pole, shadow, fade)
  const light = overcast(park, ground.flatLight ?? { value: 0 })
  const stakes = ground.sites.filter(staked)
  let at = null,
    revision,
    phase = 0,
    clock = null

  function plant(flight) {
    const near = stakes.find((s) => Math.hypot(s.x - flight.x, s.z - flight.z) < STAKE_RANGE)
    pole.visible = shadow.visible = !!near
    if (!near) return
    if (at !== near || revision !== park.revision) {
      at = near
      revision = park.revision
      drape(shadow, stakeSpot(near), park.height)
      pole.position.copy(shadow.position)
    }
    pole.material.opacity = stakeOpacity(flight.cloud)
    // The pennant streams downwind.
    const wind = air.surface(near, flight.clock)
    if (wind.speed > 0.5) pole.rotation.y = Math.atan2(-wind.wz, wind.wx)
    // The wash flutters it (#352).
    const wash = flight.power * Math.max(0, 1 - Math.hypot(near.x - flight.x, near.z - flight.z) / 40)
    if (!flight.reduceMotion) pole.rotation.y += 0.2 * wash * Math.sin(flight.clock * 19)
  }

  function blowing(flight) {
    // Reduced motion holds the puffs where they are; the cloud and its veil stay.
    if (clock !== null && !flight.reduceMotion) phase += Math.max(0, flight.clock - clock)
    clock = flight.clock
    // A hard landing or a strike throws up snow where it touched (#351).
    const { burst = 0 } = flight
    const cloud = Math.max(flight.cloud, burst)
    const { x, z } = burst > flight.cloud ? flight.burstAt : flight
    puffs.visible = cloud > 0.01
    if (!puffs.visible) return
    const u = puffs.material.uniforms
    u.phase.value = phase
    u.cloud.value = cloud
    u.flatLight.value = flight.flat ?? 0
    const y = park.height(x, z)
    u.centre.value.set(x, y, z)
    u.slope.value.set((park.height(x + 4, z) - y) / 4, (park.height(x, z + 4) - y) / 4)
    u.drift.value.set(flight.wind?.wx ?? 0, flight.wind?.wz ?? 0)
  }

  return {
    update(flight, dt) {
      plumes.update(flight, dt)
      light(flight.flat ?? 0)
      blowing(flight)
      plant(flight)
      markers.update(flight)
      lie?.(flight)
      figures?.update(flight)
      const { view } = views
      white.material.uniforms.opacity.value = view === 'downward' ? 0 : flight.veil
      white.userData.near = view === 'cockpit' ? CABIN : 0
      fade.visible = flight.fade > 0.004
      fade.material.uniforms.opacity.value = flight.fade
      fade.material.uniforms.tint.value.copy(flight.reduceMotion ? dim : bright)
      white.visible = white.material.uniforms.opacity.value > 0.004
    },
    dispose() {
      plumes.dispose()
      markers.dispose()
      figures?.dispose()
      for (const mesh of [puffs, white, pole, shadow, fade]) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    },
  }
}
