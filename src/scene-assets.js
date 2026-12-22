import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import skierUrl from './assets/models/skier.glb?url'
import wildlifeUrl from './assets/models/wildlife.glb?url'
import forestUrl from './assets/models/forest.glb?url'
import helicopterUrl from './assets/models/helicopter.glb?url'
import boughs from './assets/art/boughs.webp'
import standsAtlas from './assets/art/stands.webp'
import { regionImages, surfaceScans } from './materials.js'
import { natureLoader, wildlifeLibrary } from './nature.js'
import { plantLibrary } from './flora.js'

export async function artTexture(url) {
  const map = await new T.TextureLoader().loadAsync(url)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Share the atlas pair and decoded meshes between trips. Each scene owns
// its own batches and materials and releases their GPU buffers on exit.
let trees
export function forestAssets() {
  trees ??= Promise.all([artTexture(boughs), artTexture(standsAtlas), natureLoader().loadAsync(forestUrl)])
    .then(([needles, stands, model]) => ({ needles, stands, plantGeometry: plantLibrary(model.scene) }))
    .catch((error) => {
      trees = null
      throw error
    })
  return trees
}

// Parse the skier and the wildlife once per page. Each course draws its own copy of the
// skier, and the wildlife library copies every animal it places.
let figures, skier
function skierModel() {
  skier ??= natureLoader()
    .loadAsync(skierUrl)
    .then((model) => model.scene)
    .catch((error) => {
      skier = null
      throw error
    })
  return skier
}
export function figureAssets() {
  figures ??= Promise.all([skierModel(), natureLoader().loadAsync(wildlifeUrl)])
    .then(([skier, wildlife]) => ({ skier, wildlife: wildlifeLibrary(wildlife.scene) }))
    .catch((error) => {
      figures = null
      throw error
    })
  return figures
}

// A skier of its own: its bones, and materials that rider.js may patch. The geometry stays
// shared with the parsed model. SkeletonUtils gives every skinned mesh a skeleton of its own;
// meshes that share one in the model share one again, so the bones update once a frame.
export function skierCopy(template) {
  const scene = clone(template)
  const source = []
  template.traverse((obj) => source.push(obj))
  const copies = new Map()
  const skeletons = new Map()
  let i = 0
  scene.traverse((obj) => {
    const original = source[i++]
    if (!obj.isMesh) return
    if (!copies.has(obj.material)) copies.set(obj.material, obj.material.clone())
    obj.material = copies.get(obj.material)
    if (!obj.isSkinnedMesh) return
    if (skeletons.has(original.skeleton)) obj.bind(skeletons.get(original.skeleton), obj.bindMatrix)
    else skeletons.set(original.skeleton, obj.skeleton)
  })
  return scene
}

// `group` also loads the skier for the group aboard (#352). A flight goes on without one that
// cannot load.
export async function flightAssets(group = false) {
  const [scans, forest, helicopter, model] = await Promise.all([
    surfaceScans(),
    forestAssets(),
    natureLoader().loadAsync(helicopterUrl),
    group && skierModel().catch(() => null),
  ])
  const figure = model && (() => skierCopy(model))
  return { ...scans, ...forest, loadRegion: regionImages, helicopter: helicopter.scene, figure }
}
