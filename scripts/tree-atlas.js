// Development-only orthographic bake. Run bakeTrees() in the Vite page,
// then encode its PNG canvas with cwebp -q 91 -alpha_q 95.
import * as T from 'three'
import { forestTypes } from '../src/botany.js'
import { plantLibrary } from '../src/flora.js'
import { natureLoader } from '../src/nature.js'
import forestUrl from '../src/assets/models/forest.glb?url'
import { branches } from '../src/woodland-material.js'
import boughs from '../src/assets/art/boughs.webp'

export async function bakeTrees() {
  const plantGeometry = plantLibrary((await natureLoader().loadAsync(forestUrl)).scene)
  const texture = await new T.TextureLoader().loadAsync(boughs)
  texture.colorSpace = T.SRGBColorSpace
  const { material } = branches(texture, { value: 0 })
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  const w = 512,
    h = 768
  renderer.setSize(w * 4, h * 2)
  renderer.setScissorTest(true)
  const scene = new T.Scene()
  const sun = new T.DirectionalLight(0xfff2da, 2.06)
  sun.position.set(-0.59, 0.57, 0.65)
  const rim = new T.DirectionalLight(0xc0deff, 0.64)
  rim.position.set(-10, 5, 7)
  scene.add(new T.HemisphereLight(0xd6e6ff, 0xb4d7ff, 1.66), sun, rim)
  const camera = new T.OrthographicCamera(-0.4, 0.4, 1.14, -0.06, 0.01, 20)
  camera.position.z = 4
  for (const [index, type] of forestTypes.entries()) {
    const mesh = new T.InstancedMesh(plantGeometry(type), material, 1)
    const size = type === 'krummholz' ? 0.38 : 1
    mesh.setMatrixAt(0, new T.Matrix4().makeScale(size, size, size))
    mesh.setColorAt(0, new T.Color(1, 0, 0))
    scene.add(mesh)
    renderer.setViewport((index % 4) * w, (1 - (index >> 2)) * h, w, h)
    renderer.setScissor((index % 4) * w, (1 - (index >> 2)) * h, w, h)
    renderer.render(scene, camera)
    mesh.removeFromParent()
    mesh.geometry.dispose()
    mesh.dispose()
  }
  const image = renderer.domElement.toDataURL()
  texture.dispose()
  material.dispose()
  renderer.dispose()
  return image
}
