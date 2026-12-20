// Rider portraits (#169). Loaded in the page by scripts/cast-cards.mjs from the dev server.
// Each rider in their own livery and outline (#164, #165) and in a pose from their own moves,
// seen three-quarters from the front and a little above at one scale, on a transparent
// background with a soft shadow on the snow. Returns one WebP data URL per rider, in cast order.
import * as T from 'three'
import { natureLoader } from '../src/nature.js'
import { skier } from '../src/rider.js'
import { skierCopy } from '../src/scene-assets.js'
import { dress } from '../src/tailoring.js'
import { riders } from '../src/rivals/cast.js'
import { flight, moves } from '../src/freestyle.js'
import skierUrl from '../src/assets/models/skier.glb?url'
import divide from '../src/assets/art/divide.webp'

// Pixels a side, and the WebP quality.
export const SIZE = 512
export const QUALITY = 0.82
// The poses the rig already plays, as scripts/skier.html drives them: a race state, and how
// high off the snow the rider is.
const still = { speed: 0, turn: 0, tuck: 0, air: null, phase: 'ski', elapsed: 30 }
const carve = (turn) => () => ({ state: { ...still, speed: 30, turn }, lift: 0 })
const trick = (type, f, lift) => () => {
  const air = flight(30, { large: true }, true, 4.5, 180)
  air.rot.push({ type, t: 1, end: 1 + moves[type].duration, side: -1 })
  air.t = 1 + f * moves[type].duration
  return { state: { ...still, speed: 30, air }, lift }
}
const race = (extra) => () => ({ state: { ...still, ...extra }, lift: 0 })

// One pose per rider, chosen from who they are (docs/cast). Every rider is drawn at the same
// scale from the same camera.
export const POSES = {
  'rider-01': {
    pose: 'Carve right',
    why: 'Reads a course once and rides it as if she drew it.',
    make: carve(0.85),
  },
  'rider-02': {
    pose: 'Backflip, tucked',
    why: 'Her signature, taken calmly off a forest kicker.',
    make: trick('flip', 0.2, 0.3),
  },
  'rider-03': {
    pose: 'Daffy',
    why: 'Her signature: fearless, legs split, a little wild.',
    make: trick('daffy', 0.5, 0.3),
  },
  'rider-04': {
    pose: 'Start crouch',
    why: 'The eager academy kid, coiled in the gate.',
    make: race({ phase: 'count', count: 0.5, elapsed: 0 }),
  },
  'rider-05': {
    pose: 'Tail grab',
    why: 'Her signature, held quiet and precise.',
    make: trick('grab', 0.5, 0.3),
  },
  'rider-06': {
    pose: 'Finish celebration',
    why: 'Every crowd is his own.',
    make: race({ phase: 'done', after: 1.2, mood: 1 }),
  },
  'rider-07': {
    pose: 'Front flip',
    why: 'His signature: commits first, finds out later.',
    make: trick('front', 0.2, 0.3),
  },
  'rider-08': {
    pose: 'Look back',
    why: 'Checks who is behind him before he commits to anything.',
    make: race({ speed: 30, glance: { t: 0.9, side: 1 } }),
  },
  'rider-09': {
    pose: 'Stomped landing',
    why: 'Lands what Lio invents.',
    make: race({ speed: 17, impact: { speed: 17, t: 0.15, stomp: true } }),
  },
  'rider-10': { pose: 'Carve left', why: 'Never rushes a turn.', make: carve(-0.85) },
  'rider-11': {
    pose: 'Start push',
    why: 'Still rides every gate like a sprint final.',
    make: race({ speed: 9, elapsed: 0.5 }),
  },
  'rider-12': {
    pose: 'Cork 720',
    why: "Her signature, the trick she wants to ski like Wren's.",
    make: trick('cork', 0.55, 0.3),
  },
}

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
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 30)
  camera.position.set(3.1, 1.55, -4.4)
  camera.lookAt(0.05, 1.02, 0)

  const out = []
  const pixels = new Uint8Array(SIZE * SIZE * 4)
  const gl = renderer.getContext()
  for (const id of ids) {
    const persona = riders.find((r) => r.id === id)
    if (!persona) throw new Error('No rider ' + id)
    const rider = skier(sky, skierCopy(model.scene), 0, persona.silhouette)
    dress(rider.root, persona.palette)
    const { state, lift } = POSES[id].make()
    rider.root.position.y = lift
    rider.pose(state, 1)
    scene.add(rider.root)
    renderer.render(scene, camera)
    // Where the figure's opaque pixels reach, to check nothing leaves the frame.
    gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    const box = [SIZE, SIZE, -1, -1]
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++)
        if (pixels[(y * SIZE + x) * 4 + 3] > 200) {
          box[0] = Math.min(box[0], x)
          box[1] = Math.min(box[1], SIZE - 1 - y)
          box[2] = Math.max(box[2], x)
          box[3] = Math.max(box[3], SIZE - 1 - y)
        }
    out.push({ id, pose: POSES[id].pose, box, url: canvas.toDataURL('image/webp', QUALITY) })
    scene.remove(rider.root)
  }
  renderer.dispose()
  return out
}

// All portraits on one sheet, four across, each with its rider and pose: a PNG data URL.
export async function sheet(portraits) {
  const cell = 320,
    label = 44
  const canvas = document.createElement('canvas')
  canvas.width = cell * 4
  canvas.height = (cell + label) * Math.ceil(portraits.length / 4)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#0b2038'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (const [i, p] of portraits.entries()) {
    const x = (i % 4) * cell,
      y = Math.floor(i / 4) * (cell + label)
    const img = new Image()
    img.src = p.url
    await img.decode()
    ctx.drawImage(img, x, y, cell, cell)
    const r = riders.find((r) => r.id === p.id)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 17px sans-serif'
    ctx.fillText(`${r.name} · ${r.stance}`, x + 10, y + cell + 18)
    ctx.fillStyle = '#ddff31'
    ctx.font = '14px sans-serif'
    ctx.fillText(p.pose, x + 10, y + cell + 37)
  }
  return canvas.toDataURL('image/png')
}
