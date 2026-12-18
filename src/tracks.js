// Snow marks remain in the crossing's stationary frame. Only the latest
// contacts are retained. The footprint and particle pools are reused.
import * as T from 'three'
import { animals } from './wildlife.js'
import { clamp } from './terrain.js'

export function tracks(scene, animal, canvasMap, spot) {
  const { model, g, p } = animal
  let item = animal.item
  const origin = new T.Group()
  scene.add(origin)
  origin.position.set(p.x, p.y, p.z)
  origin.rotation.y = p.yaw
  const scale = model.root.scale.x
  const toes = animals[item.species].toes
  const size =
    item.species === 'Gray wolf' || item.species === 'Mountain lion'
      ? 1.03
      : toes
        ? toes === 4
          ? 0.87
          : 0.74
        : scale
  const map = canvasMap(128, 96, (c) => {
    function imprint(x, y, rx, ry, angle) {
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      c.beginPath()
      c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
      const gradient = c.createLinearGradient(0, -ry, 0, ry)
      gradient.addColorStop(0, '#ffffff')
      gradient.addColorStop(0.26, '#6984a1')
      gradient.addColorStop(1, '#a4bfde')
      c.fillStyle = gradient
      c.shadowBlur = 7
      c.shadowColor = '#92aac1'
      c.fill()
      c.restore()
    }
    if (toes) {
      imprint(49, 48, 19, 23, 0)
      for (let i = 0; i < toes; i++) {
        const a = (i / (toes - 1) - 0.5) * 1.98
        imprint(47 + 39 * Math.cos(a), 48 + 36 * Math.sin(a), 10, 6.6, a * 0.7)
      }
    } else for (const side of [-1, 1]) imprint(64, 48 + side * 14, 36, 13, -side * 0.15)
  })
  const marks = new T.InstancedMesh(
    new T.PlaneGeometry(0.232 * size, 0.171 * size).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map, opacity: 0.69 }),
    64,
  )
  marks.count = 0
  marks.frustumCulled = false
  origin.add(marks)
  const pad = new T.Mesh(
    new T.PlaneGeometry(1.91 * size, 0.92 * size).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: spot,
      transparent: true,
      depthWrite: false,
      opacity: 0.21,
      color: 0x1a3657,
    }),
  )
  origin.add(pad)

  const count = 120
  const points = new T.BufferGeometry()
  const data = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  const specs = new T.BufferAttribute(new Float32Array(count * 2), 2).setUsage(T.DynamicDrawUsage)
  points.setAttribute('position', data)
  points.setAttribute('puff', specs)
  const clouds = new T.Points(
    points,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { height: { value: 600 } },
      vertexShader: `
      attribute vec2 puff;
      uniform float height;
      varying float opacity;
      void main(){
        vec4 pos=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*pos;
        gl_PointSize=clamp(puff.x*height*projectionMatrix[1][1]/max(.5,-pos.z),1.,144.);
        opacity=puff.y;
      }`,
      fragmentShader: `
      varying float opacity;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float f=max(0.,1.-dot(uv,uv));
        gl_FragColor=vec4(.81,.9,1.,opacity*f*f);
        #include <colorspace_fragment>
      }`,
    }),
  )
  clouds.frustumCulled = false
  origin.add(clouds)
  const pool = Array.from({ length: count }, () => ({
    life: 0,
    start: 0,
    pos: new T.Vector3(),
    v: new T.Vector3(),
  }))
  let cursor = 0,
    mark = 0,
    last = 0,
    breathing = 0,
    carry = 0
  const muzzle = new T.Vector3(),
    forward = new T.Vector3(),
    stamp = new T.Object3D()
  const normal = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  const random = Math.random
  function burst(point, breath, velocity) {
    const a = pool[cursor++ % count]
    a.start = item.clock
    a.pos.copy(point)
    a.breath = breath
    a.life = breath ? 0.29 + random() * 0.23 : 0.21 + random() * 0.22
    if (breath) {
      a.v.copy(velocity).multiplyScalar(0.6 + 0.54 * random())
      a.v.x += item.velocity * item.side * 0.66
      a.v.y += 0.35 * (random() - 0.44)
      a.v.z += 0.36 * (random() - 0.5)
    } else {
      a.v.set(-item.side * (0.39 + random() * 1.14), 0.52 + random() * 1.16, random() - 0.5)
    }
  }

  return (renderer, normalWorld, current = animal.item, reset) => {
    origin.visible = g.visible
    if (!origin.visible) return
    item = current
    if (reset || item.clock < last || item.clock - last > 0.25) {
      marks.count = mark = carry = 0
      for (const a of pool) a.life = 0
      for (const leg of model.legs) leg.print = null
    }
    origin.updateMatrixWorld()
    g.updateMatrixWorld()
    normal.copy(normalWorld).applyAxisAngle(up, -p.yaw)
    pad.position.set(item.x, g.position.y - p.y + 0.012, 0)
    pad.quaternion.setFromUnitVectors(up, normal)
    stamp.quaternion.copy(pad.quaternion)
    if (item.side < 0) stamp.rotateY(Math.PI)
    for (const leg of model.legs) {
      const c = leg.contact
      if (c.planted && c.step !== leg.print) {
        leg.print = c.step
        stamp.position.set(
          item.x + c.x * item.side * scale,
          g.position.y - p.y + c.y * scale + 0.017 * scale,
          c.z * item.side * scale,
        )
        stamp.updateMatrix()
        marks.setMatrixAt(mark++ % 64, stamp.matrix)
        marks.count = Math.min(mark, 64)
        marks.instanceMatrix.needsUpdate = true
        if (item.flight > 0.12) for (let k = 0; k < 4 + item.flight * 13; k++) burst(stamp.position, false)
      }
    }
    const dt = clamp(item.clock - last, 0, 0.08)
    last = item.clock
    breathing += (0.56 + item.flight * 0.47) * dt
    if (breathing % 1 < 0.24 && dt > 0) {
      model.muzzle.getWorldPosition(muzzle)
      origin.worldToLocal(muzzle)
      forward
        .setFromMatrixColumn(model.muzzle.matrixWorld, 0)
        .normalize()
        .applyAxisAngle(up, -(p.heading ?? p.yaw))
      carry += 42 * dt
      while (carry >= 1) {
        burst(muzzle, true, forward)
        carry--
      }
    }
    clouds.material.uniforms.height.value = renderer.domElement.height * 0.5
    for (let i = 0; i < pool.length; i++) {
      const a = pool[i],
        t = item.clock - a.start
      if (t < 0 || t >= a.life) {
        specs.setXY(i, 0, 0)
        continue
      }
      const f = t / a.life
      const y = a.pos.y + t * a.v.y + (a.breath ? 0.12 : -4.91) * t * t
      data.setXYZ(i, a.pos.x + t * a.v.x, y, a.pos.z + t * a.v.z)
      if (a.breath) specs.setXY(i, (0.062 + f * 0.32) * scale, 0.056 * Math.sin(Math.PI * f))
      else specs.setXY(i, 0.043 + 0.093 * f, 0.79 * (1 - f))
    }
    specs.needsUpdate = data.needsUpdate = true
  }
}
