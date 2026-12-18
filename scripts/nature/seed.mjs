// Build editing stock from the original Glacier Rush profiles. Only the
// Blender exports are consumed by the browser. See docs/blender.md.
import { mkdirSync, writeFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { species as trees } from '../../src/botany.js'
import { species, raptors } from '../../src/wildlife.js'
import { animate } from '../../src/models.js'
import { limbSkin } from '../../src/gait.js'
import { plantGeometry } from './flora.js'
import { wildlife } from './models.js'

const out = new URL('../../.cache-assets/nature/', import.meta.url)
mkdirSync(out, { recursive: true })
// The Three.js binary exporter uses the browser FileReader interface.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
async function save(name, scene) {
  const data = await new GLTFExporter().parseAsync(scene, { binary: true })
  writeFileSync(new URL(name + '.glb', out), new Uint8Array(data))
  console.log(name, data.byteLength)
}

function vegetation() {
  const scene = new T.Scene()
  const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.95 })
  mat.name = 'Winter'
  for (const [i, type] of Object.keys(trees).entries()) {
    for (const variant of [0, 1])
      for (const near of [true, false]) {
        const geo = plantGeometry(type, variant, near)
        geo.setAttribute('uv1', geo.attributes.flex)
        geo.deleteAttribute('flex')
        const tree = new T.Mesh(geo, mat)
        tree.name = [type, variant, near ? 'near' : 'middle'].join('_')
        tree.position.set(i * 1.75, 0, variant * 4 + (near ? 0 : 2))
        scene.add(tree)
      }
  }
  return scene
}

// Keep ring and column coordinates through vertex reordering by the exporter.
function grid(obj, n) {
  const geo = obj.geometry
  const coords = []
  for (let i = 0; i < geo.attributes.position.count; i++) coords.push(i % (n + 1), Math.floor(i / (n + 1)))
  geo.setAttribute('uv1', new T.Float32BufferAttribute(coords, 2))
  obj.userData.segments = n
  return geo
}

function animal(name, variant) {
  const rig = wildlife(name, variant)
  const { root, leg, flank, eyes, ears, wings, fans } = rig
  root.name = name.replaceAll(' ', '') + (variant || '')
  root.userData = { species: name, variant }
  function mark(obj, key) {
    if (!obj) return
    obj.userData.part = key
    obj.name = root.name + '_' + key
  }
  for (const key of ['body', 'neck', 'skull', 'jaw', 'beard', 'bell', 'muzzle', 'tail', 'brush', 'flank'])
    mark(rig[key], key)
  for (const [i, s] of ['L', 'R'].entries()) {
    mark(eyes[i], 'eye' + s)
    mark(ears?.[i], 'ear' + s)
    mark(wings?.[i].arm, 'wing' + s)
    mark(wings?.[i].hand, 'wrist' + s)
    mark(fans?.[i], 'fan' + s)
  }
  if (flank) {
    rig.flank = grid(flank, flank.userData.segments)
    rig.flank.segments = flank.userData.segments
  }
  rig.leg = (front, side) => {
    const pair = leg(front, side)
    const label = (front ? 'Front' : 'Back') + (side < 0 ? 'L' : 'R')
    mark(pair.foot, 'foot' + label)
    mark(pair.sleeve, 'leg' + label)
    return pair
  }
  rig.fur = () => () => {}
  rig.bend = (mesh, n, sub, rows) => {
    grid(mesh, n)
    // The loft's Y values only space the profile rings for UVs. The
    // standing pose supplies their axial positions along the limb.
    const { position } = mesh.geometry.attributes
    for (let i = 0; i < position.count; i++) position.setY(i, 0)
    const bend = limbSkin(mesh, n, sub, rows)
    return (knots) => {
      mesh.userData.bind = knots.flatMap((v) => v.toArray())
      bend(knots)
    }
  }
  const actor = animate(rig, name)
  if (leg) actor.pose({ clock: 0, cycle: 0, travel: 0, rest: true, flight: 0, alert: 0, gaze: 0 })
  let index = 0
  root.traverse((obj) => {
    if (!obj.isMesh) return
    const mat = obj.material
    if (!mat.name) mat.name = 'Detail' + Math.round(mat.roughness * 100)
    if (!obj.name) obj.name = obj.parent.name + '_' + mat.name + ++index
  })
  return root
}
function animals() {
  const scene = new T.Scene()
  for (const [i, name] of [...species, 'Mountain goat', ...raptors].entries()) {
    for (let j = 0; j < (name === 'Gray wolf' ? 4 : 1); j++) {
      const root = animal(name, j)
      root.position.set(i * 4, 0, j * 2.4)
      scene.add(root)
    }
  }
  return scene
}

await save('forest', vegetation())
await save('wildlife', animals())
