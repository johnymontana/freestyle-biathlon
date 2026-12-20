import * as T from 'three'
import { airGLSL } from './atmosphere.js'

// Spindrift plumes blowing off crests downwind under flight rules 2 (#343), so the lee's sink
// shows before the aircraft meets it. One instanced draw of at most COUNT ribbons within RANGE
// metres. Crests are found on a world grid, so plumes stay put as the aircraft moves.
const COUNT = 64,
  RANGE = 2500,
  SPACING = 100,
  REACH = 60,
  REFRESH = 4,
  MOVE = 300

const vertexShader = `
uniform float time;
attribute vec4 spot;
attribute vec2 flow;
varying vec2 vUv;
varying float vStrength,vShift;
varying vec3 vWorld;
void main(){
  float speed=max(length(flow),.001);
  vec3 along=vec3(flow.x,0.,flow.y)/speed;
  // Across the wind, square to the eye, so the ribbon faces the camera.
  vec3 across=normalize(cross(along,cameraPosition-spot.xyz));
  float reach=50.+10.*speed;
  vec3 p=spot.xyz+along*uv.x*reach+across*(uv.y-.5)*(12.+36.*spot.w)*(.3+uv.x)+vec3(0.,6.*uv.x,0.);
  vUv=uv;
  vWorld=p;
  vShift=time*speed*.06;
  vStrength=spot.w*(1.-smoothstep(${RANGE - 700}.,${RANGE}.,distance(cameraPosition.xz,spot.xz)));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`

const fragmentShader = `
varying vec2 vUv;
varying float vStrength,vShift;
varying vec3 vWorld;
${airGLSL}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f*=f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
  float streak=.6*noise(vec2(vUv.x*5.-vShift,vUv.y*4.))+.4*noise(vec2(vUv.x*13.-2.5*vShift,vUv.y*9.));
  float shape=smoothstep(0.,.1,vUv.x)*(1.-vUv.x)*(1.-vUv.x)*sin(3.14159*vUv.y);
  float a=.6*vStrength*shape*smoothstep(.3,.8,streak);
  if(a<.004)discard;
  gl_FragColor=vec4(aerial(vec3(.94,.97,1.),vWorld),a);
}`

// `uniforms` are the scene's air uniforms (airUniforms), so the plumes take its haze and fog.
export function createPlumes(scene, ground, air, uniforms) {
  const plane = new T.PlaneGeometry(1, 1).translate(0.5, 0.5, 0)
  const geometry = new T.InstancedBufferGeometry().copy(plane)
  plane.dispose()
  const spot = new T.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4)
  const flow = new T.InstancedBufferAttribute(new Float32Array(COUNT * 2), 2)
  geometry.setAttribute('spot', spot)
  geometry.setAttribute('flow', flow)
  geometry.instanceCount = 0
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { ...uniforms, time: { value: 0 } },
    vertexShader,
    fragmentShader,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.name = 'plumes'
  scene.add(mesh)
  let lastX = Infinity,
    lastZ = Infinity,
    age = Infinity

  // Grid points that stand above the ground REACH metres up- and downwind, the windward slope
  // and the local wind setting the strength.
  function find(x, z, t, objective) {
    const here = air.sample(x, ground.height(x, z) + 300, z, t, objective)
    let count = 0
    if (here.speed >= 4) {
      const ux = here.wx / here.speed,
        uz = here.wz / here.speed
      const cx = Math.round(x / SPACING) * SPACING,
        cz = Math.round(z / SPACING) * SPACING
      const found = []
      for (let a = -RANGE; a <= RANGE; a += SPACING)
        for (let b = -RANGE; b <= RANGE; b += SPACING) {
          if (a * a + b * b > RANGE * RANGE) continue
          const px = cx + a,
            pz = cz + b
          const h = ground.height(px, pz)
          const up = h - ground.height(px - ux * REACH, pz - uz * REACH)
          const down = h - ground.height(px + ux * REACH, pz + uz * REACH)
          if (up > 4 && down > 4) found.push([up, px, h, pz])
        }
      found.sort((p, q) => q[0] - p[0])
      for (const [up, px, h, pz] of found) {
        if (count === COUNT) break
        const w = air.sample(px, h + 15, pz, t, objective)
        const strength = Math.min(1, (w.speed * up) / REACH / 4) * Math.min(1, Math.max(0, (w.speed - 4) / 6))
        if (strength < 0.05) continue
        spot.setXYZW(count, px, h + 2, pz, strength)
        flow.setXY(count++, w.wx, w.wz)
      }
    }
    geometry.instanceCount = count
    spot.needsUpdate = flow.needsUpdate = true
  }

  return {
    mesh,
    update(flight, dt) {
      material.uniforms.time.value = flight.clock
      age += dt
      // Fast cruise passes over plumes in seconds, so it refreshes only by the clock.
      const moved = !flight.cruising && Math.hypot(flight.x - lastX, flight.z - lastZ) >= MOVE
      if (age < REFRESH && !moved) return
      age = 0
      lastX = flight.x
      lastZ = flight.z
      find(flight.x, flight.z, flight.clock, flight.objective)
    },
    dispose() {
      mesh.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}
