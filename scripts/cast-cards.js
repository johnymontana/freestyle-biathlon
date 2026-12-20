// Rider portraits (#169). Loaded in the page by scripts/cast-cards.mjs from the dev server.
// Each rider stands in their own livery and outline (#164, #165), seen three-quarters from the
// front and a little above, on a transparent background with a soft shadow at the boots.
// Returns one WebP data URL per rider, in cast order.
import * as T from 'three'
import { natureLoader } from '../src/nature.js'
import { skier } from '../src/rider.js'
import { skierCopy } from '../src/scene-assets.js'
import { dress } from '../src/tailoring.js'
import { riders } from '../src/rivals/cast.js'
import skierUrl from '../src/assets/models/skier.glb?url'
import divide from '../src/assets/art/divide.webp'

// Pixels a side, and the WebP quality.
export const SIZE = 512
export const QUALITY = 0.82
// The pose: standing still on the snow, between runs.
const STANDING = { speed: 0, turn: 0, tuck: 0, air: null, phase: 'ski', elapsed: 30 }

export async function render(ids = riders.map((r) => r.id)) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(SIZE, SIZE, false)
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true

  const [sky, model] = await Promise.all([
    new T.TextureLoader().loadAsync(divide),
    natureLoader().loadAsync(skierUrl),
  ])
  sky.colorSpace = T.SRGBColorSpace

  const scene = new T.Scene()
  // The skier studio's light (scripts/skier.html): a warm key, a cool rim and the sky.
  const key = new T.DirectionalLight(0xfff2dd, 2.2)
  key.position.set(2, 4, -2)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.1, far: 10 })
  key.shadow.normalBias = 0.006
  const rim = new T.DirectionalLight(0xc1e2ff, 1.75)
  rim.position.set(-2, 2, 3)
  const floor = new T.Mesh(new T.PlaneGeometry(6, 6), new T.ShadowMaterial({ color: 0x3d5470, opacity: 0.3 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.014
  floor.receiveShadow = true
  scene.add(key, rim, new T.HemisphereLight(0xe6edff, 0xc2dbff, 1.63), floor)

  // Three-quarters from the front and right, the whole rider and skis in frame.
  const camera = new T.PerspectiveCamera(23.5, 1, 0.1, 30)
  camera.position.set(3.1, 1.55, -4.4)
  camera.lookAt(0.05, 0.92, 0)

  const out = []
  for (const id of ids) {
    const persona = riders.find((r) => r.id === id)
    if (!persona) throw new Error('No rider ' + id)
    const rider = skier(sky, skierCopy(model.scene), 0, persona.silhouette)
    dress(rider.root, persona.palette)
    rider.pose(STANDING, 1)
    scene.add(rider.root)
    renderer.render(scene, camera)
    out.push({ id, url: canvas.toDataURL('image/webp', QUALITY) })
    scene.remove(rider.root)
  }
  renderer.dispose()
  return out
}
