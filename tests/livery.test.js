import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { Triangle, Vector3 } from 'three'
import { natureLoader } from '../src/nature.js'
import { skier } from '../src/rider.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { SLOTS, dress, slotReference } from '../src/tailoring.js'
import { cardSlots, impostor } from '../src/impostor.js'
import { PALETTE, cast } from '../src/rivals/personas.js'

// Liveries from one skier model (#164).
const url = new URL('../src/assets/models/skier.glb', import.meta.url)
async function model() {
  const bytes = await readFile(url)
  const { scene } = await natureLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  return scene
}
// A skier with materials of its own, as skierCopy in src/scene-assets.js makes one. That
// module imports the GLB through Vite, which Node cannot load.
function skierCopy(source) {
  const scene = clone(source)
  const own = new Map()
  scene.traverse((m) => {
    if (!m.isMesh) return
    if (!own.has(m.material)) own.set(m.material, m.material.clone())
    m.material = own.get(m.material)
  })
  return scene
}
const slotOf = (colour, i) => Math.round(colour.getW(i) * 8)

test('the slots are the cast palette slots, in order', () => {
  assert.deepEqual(SLOTS, PALETTE)
  assert.ok(cardSlots.every((slot) => SLOTS.includes(slot)))
})

test('skier.glb grows under 50 KB for the palette mask and under 150 KB for the outlines', async () => {
  // 1,622,168 bytes before #164 and 1,626,184 after it, before #165.
  assert.ok(1626184 - 1622168 < 50 * 1024)
  assert.ok((await stat(url)).size < 1626184 + 150 * 1024)
})

test('every level carries the five slots over the same share of the body', async () => {
  const scene = await model()
  const groups = { full: [], Level1: [], Level2: [] }
  // Each level holds every part (#165), as the full skier does.
  scene.traverse((m) => {
    const level = m.name.split('-')[0]
    if (m.isSkinnedMesh) groups[level in groups ? level : 'full'].push(m)
  })
  const triangle = new Triangle()
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  const shares = {}
  for (const [name, meshes] of Object.entries(groups)) {
    const area = new Map()
    const brightest = SLOTS.map(() => 0)
    for (const mesh of meshes) {
      const { color, position } = mesh.geometry.attributes
      const index = mesh.geometry.index
      assert.equal(color.itemSize, 4, mesh.name)
      for (let i = 0; i < index.count; i += 3) {
        const corners = [0, 1, 2].map((k) => index.getX(i + k))
        const slot = slotOf(color, corners[0])
        // A face carries one slot or none: 0 to 4, or 8 for alpha 1.
        assert.ok(slot <= 4 || slot === 8, `${mesh.name} code ${slot}`)
        assert.ok(
          corners.every((v) => slotOf(color, v) === slot),
          mesh.name,
        )
        triangle.set(...corners.map((v, k) => [a, b, c][k].fromBufferAttribute(position, v)))
        area.set(slot, (area.get(slot) ?? 0) + triangle.getArea())
        if (slot < 5)
          for (const v of corners) {
            const l = 0.2126 * color.getX(v) + 0.7152 * color.getY(v) + 0.0722 * color.getZ(v)
            brightest[slot] = Math.max(brightest[slot], l / slotReference[slot])
          }
      }
    }
    const total = [...area.values()].reduce((s, v) => s + v)
    shares[name] = SLOTS.map((_, k) => (area.get(k) ?? 0) / total)
    assert.ok(
      shares[name].every((share) => share > 0.01),
      name,
    )
    // Each slot holds its reference pigment, and no face so bright that the shader caps it.
    for (const [k, l] of brightest.entries()) assert.ok(l > 0.95 && l < 2, `${name} ${SLOTS[k]} ${l}`)
  }
  for (const level of ['Level1', 'Level2'])
    for (const [k, share] of shares[level].entries())
      assert.ok(Math.abs(share - shares.full[k]) < 0.03, `${level} ${SLOTS[k]}`)
  // The goggles keep their own lens.
  scene.traverse((m) => {
    if (m.name !== 'Goggles') return
    const { color } = m.geometry.attributes
    for (let i = 0; i < color.count; i++) assert.equal(slotOf(color, i), 8)
  })
})

// The shader three would build for a material: its cache key, source and uniforms.
function compiled(mat) {
  const shader = {
    uniforms: {},
    vertexShader: '',
    fragmentShader: '#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <opaque_fragment>',
  }
  mat.onBeforeCompile(shader, null)
  return { key: mat.customProgramCacheKey(), source: shader.fragmentShader, uniforms: shader.uniforms }
}

test('eight riders share one program per material, each in its own palette', async () => {
  const source = await model()
  const riders = cast.slice(0, 8).map((p) => {
    const rider = skier(null, skierCopy(source), 0)
    dress(rider.root, p.palette)
    return { p, rider }
  })
  const byName = new Map()
  for (const { p, rider } of riders)
    rider.root.traverse((m) => {
      if (!m.isMesh || m.material.name === 'Visor') return
      const shader = compiled(m.material)
      assert.equal(shader.uniforms.painted.value, 1)
      SLOTS.forEach((slot, i) =>
        assert.equal(shader.uniforms.palette.value[i].getHexString(), p.palette[slot].slice(1)),
      )
      if (!byName.has(m.material.name)) byName.set(m.material.name, [])
      byName.get(m.material.name).push({ ...shader, material: m.material })
    })
  for (const [name, shaders] of byName) {
    const programs = new Set(shaders.map((s) => s.key + '\n' + s.source))
    assert.equal(programs.size, 1, name)
    assert.equal(new Set(shaders.map((s) => s.material)).size, 8, name)
  }
  assert.deepEqual([...byName.keys()].sort(), ['Canvas', 'Hardware', 'Shell', 'Trim'])
  // Undressed, the rider shows the painted pigments.
  const { rider } = riders[0]
  dress(rider.root, null)
  rider.root.traverse(
    (m) => m.material?.userData.livery && assert.equal(m.material.userData.livery.painted.value, 0),
  )
})

test('the lower levels take the livery too', async () => {
  const source = await model()
  for (const level of [1, 2]) {
    const rider = skier(null, skierCopy(source), level)
    dress(rider.root, cast[5].palette)
    let painted = 0
    rider.root.traverse((m) => m.isMesh && (painted += compiled(m.material).uniforms.painted.value))
    assert.equal(painted, 1, `level ${level}`)
  }
})

test('far cards share one program and take each rider palette', () => {
  const atlas = { colour: { texture: null }, mask: { texture: null } }
  const [a, b, plain] = [impostor(atlas, cast[0].palette), impostor(atlas, cast[6].palette), impostor(atlas)]
  const material = (card) => card.root.children[0].material
  assert.equal(material(a).fragmentShader, material(b).fragmentShader)
  assert.equal(material(a).vertexShader, material(b).vertexShader)
  cardSlots.forEach((slot, i) =>
    assert.equal(material(b).uniforms.palette.value[i].getHexString(), cast[6].palette[slot].slice(1)),
  )
  assert.equal(material(a).uniforms.painted.value, 1)
  assert.equal(material(plain).uniforms.painted.value, 0)
})
