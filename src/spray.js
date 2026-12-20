import * as T from 'three'
import { canvasMap, snowPoint } from './canvas-map.js'
import { clamp } from './terrain.js'

// Snow spray, ski tracks, contact patches, a boost trail and a contact puff for every rider in
// view (#167). One particle pool, one track ribbon for the player, one shared ribbon for rivals and
// one instanced set of contact patches, so a full field draws in the same four calls as the
// player alone. Every effect is a function of a rider's race state and pose frame, live or from
// the replay tape, and of a random stream seeded by the rider and the frame time, so a replay
// regenerates the same spray.
//
// Snow ejected from a loaded edge keeps some downhill momentum. Integrate in world space so old
// spray stays behind when the skier changes direction.

// Rivals within EFFECTS_WITHIN metres of the camera throw snow and leave tracks.
export const EFFECTS_WITHIN = 60
// The pool is allocated once for the largest profile; each profile's `spray` caps the specks in
// use. Battery saver keeps the 1,400 the player alone had before #167.
export const POOL = 3600
// Track rows: the player's ribbon is long, a rival's short.
const PLAYER_ROWS = 84
const RIVAL_ROWS = 36
// Rival ribbons and patch pairs held at once; the profiles pose at most seven rivals.
export const RIVAL_SLOTS = 7
// Free slots a rival's speck may look through before it is dropped: rivals never overwrite live
// spray, so nearer riders keep theirs when the pool is full.
const PROBE = 6

const up = new T.Vector3(0, 1, 0)
const vec = () => new T.Vector3()
const mix = (a, b, f) => a + (b - a) * f

// A small seeded stream (mulberry32), reseeded per rider and frame.
function stream() {
  let s = 0
  const next = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  next.seed = (v) => (s = v | 0)
  return next
}
const hash = (key) => {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  return h >>> 0
}

function trackTexture() {
  return canvasMap(64, 128, (c, w, h) => {
    const cut = c.createLinearGradient(0, 0, w, 0)
    for (const [u, a] of [
      [0, '#ffffff00'],
      [0.18, '#ffffffca'],
      [0.29, '#7299c0ca'],
      [0.49, '#6f96b597'],
      [0.72, '#7b9cc4ba'],
      [0.82, '#f9fdffab'],
      [1, '#ffffff00'],
    ])
      cut.addColorStop(u, a)
    c.fillStyle = cut
    c.fillRect(0, 0, w, h)
    const fade = c.createLinearGradient(0, 0, 0, h)
    fade.addColorStop(0, '#fff')
    fade.addColorStop(1, '#ffffff00')
    c.globalCompositeOperation = 'destination-in'
    c.fillStyle = fade
    c.fillRect(0, 0, w, h)
  })
}

// `strips` ribbons of `rows` rows each in one mesh. Each row is four points across two skis.
function ribbon(scene, strips, rows, material) {
  const geo = new T.BufferGeometry()
  const trace = new T.BufferAttribute(new Float32Array(strips * rows * 12), 3).setUsage(T.DynamicDrawUsage)
  const idx = [],
    uv = []
  for (let k = 0; k < strips; k++)
    for (let j = 0; j < rows; j++)
      for (let s = 0; s < 2; s++) {
        const i = (k * rows + j) * 4 + s * 2
        uv.push(0, j / (rows - 1), 1, j / (rows - 1))
        if (j) idx.push(i - 4, i - 3, i, i, i - 3, i + 1)
      }
  geo.setIndex(idx)
  geo.setAttribute('position', trace)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const mesh = new T.Mesh(geo, material)
  mesh.frustumCulled = mesh.castShadow = mesh.receiveShadow = false
  scene.add(mesh)
  return { mesh, trace, rows, stride: rows * 12 }
}

// A rider's state between frames, kept by key.
function emitter() {
  return {
    carry: 0,
    prev: -1,
    previousTime: -1,
    // The age of the landing seen last frame: a landing whose age falls is a new one. Tape
    // impacts are rebuilt every frame, so their identity cannot say so.
    lastLanding: null,
    lastBump: null,
    slot: -1,
    contacts: [0, 1].map(() => ({ center: vec(), side: vec(), along: vec() })),
    seen: 0,
  }
}

// scene: the parent for the meshes. Returns { update, dispose }.
export function riderEffects(scene) {
  const geo = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(POOL * 3), 3).setUsage(T.DynamicDrawUsage)
  const state = new T.BufferAttribute(new Float32Array(POOL * 3), 3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', positions)
  geo.setAttribute('flake', state)
  const flakes = new T.Points(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { size: { value: 1 } },
      vertexShader: `
      uniform float size;
      attribute vec3 flake;
      varying vec2 dust;
      void main(){
        dust=flake.yz;
        vec4 pt=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*pt;
        gl_PointSize=clamp(flake.x*size*projectionMatrix[1][1]/max(.5,-pt.z),1.,186.);
      }`,
      fragmentShader: `
      varying vec2 dust;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        if(r>1.||dust.x<.001)discard;
        float density=(1.-r)*(1.-r);
        gl_FragColor=vec4(mix(vec3(.405,.62,.87),vec3(1.18),dust.y),density*dust.x);
        #include <colorspace_fragment>
      }`,
    }),
  )
  flakes.frustumCulled = false
  flakes.visible = false
  scene.add(flakes)
  const pool = Array.from({ length: POOL }, () => ({ p: vec(), v: vec(), age: 1, life: 0 }))
  // The player overwrites the oldest of its own ring; rivals look for free specks from theirs.
  let cursor = 0,
    probe = 0,
    live = 0,
    cap = 0,
    frame = 0,
    time = -1

  const trackMaterial = new T.MeshBasicMaterial({
    map: trackTexture(),
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  })
  const playerTrail = ribbon(scene, 1, PLAYER_ROWS, trackMaterial)
  const rivalTrail = ribbon(scene, RIVAL_SLOTS, RIVAL_ROWS, trackMaterial)
  playerTrail.mesh.visible = rivalTrail.mesh.visible = false
  const slots = new Array(RIVAL_SLOTS).fill(null)

  const shade = new T.MeshBasicMaterial({
    map: snowPoint(),
    color: 0x1a3a62,
    transparent: true,
    depthWrite: false,
    opacity: 0.48,
  })
  const patchCount = 2 * (1 + RIVAL_SLOTS)
  const patches = new T.InstancedMesh(
    new T.PlaneGeometry(0.27, 1.96).rotateX(-Math.PI / 2),
    shade,
    patchCount,
  )
  patches.instanceMatrix.setUsage(T.DynamicDrawUsage)
  patches.frustumCulled = patches.castShadow = patches.receiveShadow = false
  scene.add(patches)
  const hidden = new T.Matrix4().makeScale(0, 0, 0)
  const basis = new T.Matrix4()
  for (let i = 0; i < patchCount; i++) patches.setMatrixAt(i, hidden)

  const emitters = new Map()
  const random = stream()
  const normal = vec(),
    sample = vec(),
    velocity = vec()

  // A free speck, or for the player the oldest; null when a rival finds none.
  function claim(overwrite) {
    for (let k = 0; k < (overwrite ? 1 : PROBE); k++) {
      const i = overwrite ? cursor++ % cap : probe++ % cap
      const speck = pool[i]
      if (overwrite || speck.age >= speck.life) {
        if (speck.age < speck.life) live--
        return speck
      }
    }
    return null
  }
  function spawn(overwrite, life, size, opacity, light) {
    const speck = claim(overwrite)
    if (!speck) return null
    speck.age = 0
    speck.life = life
    speck.size = size
    speck.opacity = opacity
    speck.light = light
    live++
    return speck
  }

  function collapse(trail, slot) {
    trail.trace.array.fill(0, slot * trail.stride, (slot + 1) * trail.stride)
    trail.trace.needsUpdate = true
  }

  // One rider's frame. e: its emitter; patch: index of its first contact patch; trail and slot:
  // where its track rows live.
  function ride(rider, e, patch, trail, slot, t, skip) {
    const { race, pose, root, sides } = rider
    const dt = skip ? 1 / 60 : clamp(t - e.previousTime, 0, 0.08)
    e.previousTime = t
    if (skip) {
      e.carry = 0
      e.lastLanding = null
      // A seek or cut never replays an old bump.
      e.lastBump = rider.bump?.t ?? null
    }
    random.seed(hash(rider.key) ^ Math.round(t * 240))
    const snow = !race.air && root.visible
    // Only the feet are read here; the renderer updates the rest of the skeleton.
    for (const side of sides) side.foot.updateWorldMatrix(true, false)
    normal.copy(up).applyQuaternion(root.quaternion)
    const cutting = Math.abs(pose.carve)
    const { powder: depth = 0, ice = 0, sink = 0 } = race.contact ?? {}
    const spray = (1 + depth * 1.2) * (1 - 0.82 * ice)
    for (let i = 0; i < 2; i++) {
      const { center, side, along } = e.contacts[i]
      if (!snow) {
        patches.setMatrixAt(patch + i, hidden)
        continue
      }
      const m = sides[i].foot.matrixWorld
      along.setFromMatrixColumn(m, 2).projectOnPlane(normal).normalize()
      side.crossVectors(normal, along)
      center.setFromMatrixPosition(m).addScaledVector(side, 0.043 * pose.carve)
      center.addScaledVector(normal, 0.008 + sink - sample.subVectors(center, root.position).dot(normal))
      basis.makeBasis(side, normal, along).setPosition(center)
      patches.setMatrixAt(patch + i, basis)
    }
    const d = race.d
    const was = e.prev
    if (!snow || race.ramp || skip) e.prev = -1
    const trace = trail.trace
    const base = slot * trail.stride
    if (snow && !race.ramp && (e.prev < 0 || d - e.prev > 0.115)) {
      trace.array.copyWithin(base + 12, base, base + trail.stride - 12)
      for (let j = 0; j < 4; j++) {
        const { center, along, side } = e.contacts[j >> 1]
        sample
          .copy(center)
          .addScaledVector(along, 0.39)
          .addScaledVector(side, (j % 2 ? 1 : -1) * (0.066 + 0.019 * cutting + 0.064 * depth))
          .addScaledVector(normal, 0.005)
        trace.setXYZ(base / 3 + j, sample.x, sample.y, sample.z)
      }
      if (e.prev < 0 || d - e.prev > 4)
        for (let k = base + 12; k < base + trail.stride; k += 12) trace.array.copyWithin(k, base, base + 12)
      e.prev = d
      trace.needsUpdate = true
    } else if (e.prev < 0 && was >= 0 && trail === rivalTrail) collapse(trail, slot)
    const overwrite = rider.player
    const landing = race.impact
    // A stomped landing throws more snow, a sketchy one a little more than clean (#160).
    const graded = landing?.grade === 'stomp' ? 1.35 : landing?.grade === 'sketchy' ? 1.15 : 1
    const burst = landing ? clamp(landing.speed / 17, 0.34, 1.2) * graded : 0
    const braking = race.braking ?? 0
    const speed = race.speed ?? 0
    const power = clamp(speed / 22, 0, 1.5)
    const yaw = root.quaternion
    if (snow && speed > 2) {
      e.carry +=
        dt *
        power *
        spray *
        pose.pressure *
        (155 + 610 * depth + 1450 * cutting + 730 * braking + 1470 * Math.max(0, pose.kneeFlex))
      if (landing && landing.t < 0.125 && !(landing.t >= e.lastLanding)) e.carry += 185 * burst * spray
      const total = Math.floor(e.carry)
      e.carry -= total
      for (let i = 0; i < total; i++) {
        const sideIndex = random() < mix(0.5, pose.limbs[0].load, 0.72) ? 0 : 1
        const sign = sideIndex ? 1 : -1
        const { center, along, side } = e.contacts[sideIndex]
        const kick = landing && landing.t < 0.135 ? burst : 0
        const push =
          power * (0.13 + 1.13 * depth + 1.6 * cutting * pose.limbs[sideIndex].load + 0.97 * braking) +
          kick * 1.9
        const mist = random() < 0.38
        const speck = spawn(
          overwrite,
          0.18 + random() * 0.26 + push * 0.061,
          mist ? 0.13 + random() * 0.29 : 0.017 + random() * 0.062,
          mist ? 0.19 + 0.114 * push : 0.54 + random() * 0.46,
          0.48 + random() * 0.52,
        )
        if (!speck) break
        speck.p
          .copy(center)
          .addScaledVector(along, 0.08 + random() * 0.58)
          .addScaledVector(side, sign * 0.046)
        velocity.set(
          (race.v ?? 0) * 0.61 + sign * (0.25 + random() * push * 2.52) - pose.carve * push * 0.86,
          0.51 + random() * (0.48 + push * 2.79),
          -speed * (0.37 + 0.39 * random()),
        )
        speck.v.copy(velocity).applyQuaternion(yaw)
      }
    }
    e.lastLanding = landing?.t ?? null
    // Boost: a bright plume left hanging behind the ski tails while the rider boosts.
    const boost = snow ? (race.boostFlash ?? 0) : 0
    if (boost > 0.05 && speed > 2) {
      const n = Math.floor(dt * 260 * boost + random())
      for (let i = 0; i < n; i++) {
        const { center, along } = e.contacts[i & 1]
        const speck = spawn(overwrite, 0.45 + random() * 0.35, 0.09 + random() * 0.16, 0.42 * boost, 1)
        if (!speck) break
        speck.p.copy(center).addScaledVector(along, 0.85 + random() * 0.2)
        velocity.set((random() - 0.5) * 0.6, 0.25 + random() * 0.5, -speed * 0.12)
        speck.v.copy(velocity).applyQuaternion(yaw)
      }
    }
    // Contact: a puff of snow at the moment of a bump (#145), once per bump. A rider's bump is
    // { t } from the heat; the tape does not record bumps, so replay shows none.
    const bump = rider.bump
    if (snow && bump && e.lastBump !== bump.t) {
      const sign = random() < 0.5 ? -1 : 1
      for (let i = 0; i < 36; i++) {
        const { center, side } = e.contacts[sign < 0 ? 0 : 1]
        const speck = spawn(
          overwrite,
          0.3 + random() * 0.3,
          0.12 + random() * 0.24,
          0.35,
          0.7 + random() * 0.3,
        )
        if (!speck) break
        speck.p
          .copy(center)
          .addScaledVector(side, sign * 0.25)
          .addScaledVector(normal, 0.4 + random() * 0.6)
        velocity.set(sign * (0.8 + random() * 1.6), 0.6 + random() * 1.2, -speed * 0.3)
        speck.v.copy(velocity).applyQuaternion(yaw)
      }
    }
    e.lastBump = bump?.t ?? null
  }

  return {
    // riders: { key, player, race, pose, root, sides, distance, bump } with the player first, and
    // rivals already posed this frame; rivals past EFFECTS_WITHIN are ignored. limit: the
    // profile's spray cap. reset: a cut or seek.
    update(riders, t, renderer, limit, reset) {
      frame++
      if (limit !== cap) {
        for (let i = limit; i < cap; i++)
          if (pool[i].age < pool[i].life) {
            pool[i].life = 0
            state.setXYZ(i, 0, 0, 0)
            live--
          }
        cap = limit
        cursor %= cap
        probe %= cap
        // Battery saver draws no more points than its cap.
        geo.setDrawRange(0, cap)
        state.needsUpdate = true
      }
      const near = riders
        .filter((r) => r.player || r.distance <= EFFECTS_WITHIN)
        .sort((a, b) => (b.player ? 1 : 0) - (a.player ? 1 : 0) || a.distance - b.distance)
      // Rivals keep their ribbon slot while they stay near; a freed slot is cleared.
      for (let s = 0; s < RIVAL_SLOTS; s++)
        if (slots[s] && !near.some((r) => r.key === slots[s])) {
          emitters.get(slots[s]).slot = -1
          slots[s] = null
          collapse(rivalTrail, s)
          patches.setMatrixAt(2 * (1 + s), hidden)
          patches.setMatrixAt(2 * (1 + s) + 1, hidden)
        }
      let rivals = 0
      // A cut for the player (a seek, a stall or time running back) clears old spray before
      // anyone throws more, so a moment looks the same however it is reached.
      const lead = near[0]?.player ? emitters.get(near[0].key) : null
      const cut =
        reset || (!!lead && (lead.previousTime < 0 || t < lead.previousTime || t - lead.previousTime > 0.24))
      if (cut && live) {
        for (let i = 0; i < cap; i++)
          if (pool[i].age < pool[i].life) {
            pool[i].life = 0
            state.setXYZ(i, 0, 0, 0)
          }
        live = 0
        state.needsUpdate = true
      }
      if (cut) cursor = probe = 0
      for (const rider of near) {
        let e = emitters.get(rider.key)
        if (!e) {
          emitters.set(rider.key, (e = emitter()))
          e.lastBump = rider.bump?.t ?? null
        }
        e.seen = frame
        const skip = reset || e.previousTime < 0 || t < e.previousTime || t - e.previousTime > 0.24
        if (rider.player) {
          ride(rider, e, 0, playerTrail, 0, t, skip)
          playerTrail.mesh.visible = e.prev >= 0
          continue
        }
        if (e.slot < 0) {
          const free = slots.indexOf(null)
          if (free < 0) continue
          slots[free] = rider.key
          e.slot = free
          e.prev = -1
        }
        rivals++
        ride(rider, e, 2 * (1 + e.slot), rivalTrail, e.slot, t, skip)
      }
      rivalTrail.mesh.visible = rivals > 0
      if (!near.some((r) => r.player)) {
        playerTrail.mesh.visible = false
        patches.setMatrixAt(0, hidden)
        patches.setMatrixAt(1, hidden)
      }
      patches.instanceMatrix.needsUpdate = true
      for (const [key, e] of emitters) if (e.seen !== frame && e.slot < 0) emitters.delete(key)

      // Skip the particle loop when nothing is live.
      flakes.visible = live > 0
      if (!live) {
        time = t
        return
      }
      const dt = cut || time < 0 ? 1 / 60 : clamp(t - time, 0, 0.08)
      time = t
      for (let i = 0; i < cap; i++) {
        const p = pool[i]
        if (p.age >= p.life) continue
        p.age += dt
        if (p.age >= p.life) {
          p.life = 0
          state.setXYZ(i, 0, 0, 0)
          live--
          continue
        }
        const age = p.age / p.life
        p.v.y -= 9.81 * dt
        p.p.addScaledVector(p.v, dt)
        positions.setXYZ(i, p.p.x, p.p.y, p.p.z)
        state.setXYZ(i, p.size * (1 + age * 1.5), p.opacity * (1 - age) ** 1.57, p.light)
      }
      flakes.visible = live > 0
      flakes.material.uniforms.size.value = renderer.domElement.height * 0.5
      state.needsUpdate = positions.needsUpdate = true
    },
    get live() {
      return live
    },
    dispose() {
      for (const m of [flakes, playerTrail.mesh, rivalTrail.mesh, patches]) {
        m.removeFromParent()
        m.geometry.dispose()
      }
      flakes.material.dispose()
      trackMaterial.map.dispose()
      trackMaterial.dispose()
      shade.dispose()
    },
  }
}
