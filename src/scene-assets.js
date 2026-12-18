import * as T from 'three'
import forestUrl from './assets/models/forest.glb?url'
import helicopterUrl from './assets/models/helicopter.glb?url'
import boughs from './assets/art/boughs.webp'
import standsAtlas from './assets/art/stands.webp'
import { regionImages, surfaceScans } from './materials.js'
import { natureLoader } from './nature.js'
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

export async function flightAssets() {
  const [scans, forest, helicopter] = await Promise.all([
    surfaceScans(),
    forestAssets(),
    natureLoader().loadAsync(helicopterUrl),
  ])
  return { ...scans, ...forest, loadRegion: regionImages, helicopter: helicopter.scene }
}
