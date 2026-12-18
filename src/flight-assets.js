import * as T from 'three'
import forestUrl from './assets/models/forest.glb?url'
import boughs from './assets/art/boughs.webp'
import standsAtlas from './assets/art/stands.webp'
import { regionImages, surfaceScans } from './materials.js'
import { natureLoader } from './nature.js'
import { plantLibrary } from './flora.js'

// Common rock/snow scans survive the handoff. The flight scene owns its
// tree geometry and atlas. Regional pairs are requested only in range.
export async function flightMaterials() {
  const loader = new T.TextureLoader()
  const [scans, forest, needles, stands] = await Promise.allSettled([
    surfaceScans(),
    natureLoader().loadAsync(forestUrl),
    loader.loadAsync(boughs),
    loader.loadAsync(standsAtlas),
  ])
  function release() {
    needles.value?.dispose()
    stands.value?.dispose()
  }
  const failure = [scans, forest, needles, stands].find((r) => r.status === 'rejected')
  if (failure) {
    release()
    throw failure.reason
  }
  needles.value.colorSpace = stands.value.colorSpace = T.SRGBColorSpace
  return {
    ...scans.value,
    loadRegion: regionImages,
    needles: needles.value,
    stands: stands.value,
    lodgepole: plantLibrary(forest.value.scene)('lodgepole', 0, false),
    release,
  }
}
