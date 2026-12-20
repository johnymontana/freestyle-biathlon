import * as T from 'three'
import { randomFrom } from './botany.js'

// A periodic volume around the camera. Positions wrap in world space,
// fading before crossing the boundary. Looking around doesn't drag the
// flakes with the lens. The exposed length is a short arc of relative motion.
function flurries(scene, uniforms, random) {
  const count = 27500
  const seeds = new Float32Array(count * 3)
  const sizes = new Float32Array(count * 3)
  for (let k = 0; k < count; k++) {
    seeds.set([random() * 48, random() * 48, random() * 48], 3 * k)
    sizes.set([random(), random(), random()], 3 * k)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(seeds, 3))
  geometry.setAttribute('sizeSeed', new T.BufferAttribute(sizes, 3))
  const particles = new T.Points(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
      uniform float weatherTime,driftDistance,breezeLevel,screenHeight,beam,rangeBand;
      uniform bool ranging;
      uniform vec3 travel;
      uniform vec4 fogBank;
      attribute vec3 sizeSeed;
      varying vec4 streak;
      varying float energy,opacity;
      void main(){
        float size=sizeSeed.x;
        float phase=weatherTime*(1.9+size)+position.z;
        float wobble=phase+sin(position.y+weatherTime);
        float speed=.69+.6*sizeSeed.z;
        float fall=1.11+.9*size;
        vec3 path=vec3(.857,-.06,.515)*speed*driftDistance;
        path+=vec3(.29*sin(phase),-weatherTime*fall+.26*sin(wobble),.36*cos(wobble));
        vec3 rel=mod(position+path-mod(cameraPosition,48.)+24.,48.)-24.;
        vec3 eye=mat3(viewMatrix)*rel;
        gl_Position=projectionMatrix*vec4(eye,1.);
        float depth=max(1.,-eye.z);
        float pixels=screenHeight*.5*projectionMatrix[1][1]/depth;
        float radius=clamp((.004+.018*size*size)*pixels,.68,5.);
        vec3 velocity=(2.+breezeLevel*9.)*speed*vec3(.857,-.06,.515);
        velocity+=vec3(.7*cos(phase),-fall,-1.1*sin(wobble));
        vec3 dv=mat3(viewMatrix)*(velocity-travel);
        vec2 blur=(dv.xy+eye.xy*dv.z/depth)*pixels*.0033;
        float l=min(length(blur),radius*4.6+1.4);
        float extent=radius*1.45+l;
        gl_PointSize=2.*extent;
        streak=vec4(normalize(blur+vec2(.0001)),l/extent,radius/extent);
        float focus=smoothstep(1.1,3.2,depth)*(1.-smoothstep(14.,23.8,length(rel)));
        float rain=smoothstep(sizeSeed.y-.017,sizeSeed.y+.017,fogBank.w);
        opacity=focus*rain*(.52+.31*size)*(.94+.06*sin(phase*4.));
        // Leave the entire 2 m target bank at 10 m clear on any aspect ratio; the graded range's
        // narrow sight picture clears a band as tall as its plate 50 m out (#318).
        if(ranging)opacity*=.12*smoothstep(rangeBand,rangeBand*1.5,abs(eye.y)/depth);
        energy=.88+beam*.4+.12*sin(wobble);
      }`,
      fragmentShader: `
      varying vec4 streak;
      varying float energy,opacity;
      void main(){
        vec2 offset=(gl_PointCoord*2.-1.)*vec2(1.,-1.);
        offset-=streak.xy*clamp(dot(streak.xy,offset),-streak.z,streak.z);
        float r=length(offset)/streak.w;
        float a=opacity*(1.-smoothstep(.04,1.4,r));
        gl_FragColor=vec4(vec3(.883,.959,1.09)*energy,a);
        #include <colorspace_fragment>
      }`,
    }),
  )
  particles.frustumCulled = false
  particles.renderOrder = 10
  scene.add(particles)
  return particles
}

// Low, translucent wisps of powder lift from the actual bank triangles.
// Orient their velocity along the local tangent so they can skim a steep
// glade without drifting uphill through a snowbank.
function streamers(scene, course, ground, uniforms, random) {
  const geometry = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(1, 1)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  const origins = [],
    seeds = []
  for (let start = -80; start <= course.length; start += 100) {
    for (let j = 0; j < 97; j++) {
      const d = start + random() * 100
      const x = (random() - 0.5) * (j % 3 ? 39 : 94)
      const root = ground({ start, d, x })
      const slope = course.at(d)
      const tangent = -(slope.dx * 0.857 + slope.dz * 0.515) * slope.grade
      const cross = ground({ start, d, x: x + 1 }).y - root.y
      origins.push(root.x, root.y, root.z)
      seeds.push(random() * 19, random(), tangent + cross * (slope.dx * 0.515 - slope.dz * 0.857))
    }
  }
  geometry.setAttribute('foot', new T.InstancedBufferAttribute(new Float32Array(origins), 3))
  geometry.setAttribute('gustSeed', new T.InstancedBufferAttribute(new Float32Array(seeds), 3))
  geometry.instanceCount = origins.length / 3
  const streamers = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
      uniform float weatherTime,breezeLevel;
      attribute vec3 foot,gustSeed;
      varying vec2 part;
      varying float weight,phase;
      void main(){
        float n=gustSeed.y;
        float age=fract(weatherTime*(.32+.34*n)+gustSeed.x);
        vec3 wind=vec3(.857,clamp(gustSeed.z,-.84,.84),.515);
        vec3 start=foot+wind*(age-.5)*(9.+7.*n);
        start.y+=.23+(.23+.64*n)*age;
        vec3 across=vec3(-.515,0.,.857);
        vec3 toEye=normalize(cameraPosition-start);
        float lean=dot(toEye,across);
        float forward=dot(toEye.xz,wind.xz);
        vec3 p=start+position.x*(wind*(5.+5.*n)*lean-across*forward*3.4);
        p.y+=position.y*(.82+1.77*n);
        float wave=sin(.108*dot(foot.xz,wind.xz)-weatherTime*1.27+.62*sin(.164*dot(foot,across)-weatherTime*.41));
        float strength=smoothstep(.27,.9,breezeLevel)*(.24+.76*smoothstep(-.4,.84,wave));
        float dist=distance(foot,cameraPosition);
        weight=.52*strength*sin(age*3.14159)*smoothstep(3.,12.,dist)*(1.-smoothstep(46.,91.,dist));
        part=position.xy;
        phase=gustSeed.x+weatherTime*.36;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        if(weight<.003)gl_Position=vec4(2.,2.,2.,1.);
      }`,
      fragmentShader: `
      uniform sampler2D skyMap;
      uniform float beam;
      varying vec2 part;
      varying float weight,phase;
      void main(){
        vec2 uv=part*vec2(.105,.056)+vec2(phase*.016,phase*.035);
        float roll=texture2D(skyMap,uv).g;
        float veil=texture2D(skyMap,uv*2.64+roll*.026).g;
        vec2 p=part*2.;
        p.y+=(roll-.5)*.39;
        float shape=max(0.,1.-dot(p,p));
        float a=shape*shape*weight*smoothstep(.24,.76,veil*.32+roll*.68);
        gl_FragColor=vec4(vec3(.85,.934,1.05)+beam*.24,a);
        #include <colorspace_fragment>
      }`,
    }),
  )
  streamers.frustumCulled = false
  streamers.renderOrder = 9
  scene.add(streamers)
  return streamers
}

export function spindrift(scene, course, ground, air) {
  const random = randomFrom(347 + course.seed)
  const uniforms = {
    ...air,
    travel: { value: new T.Vector3() },
    driftDistance: { value: 0 },
    ranging: { value: false },
    rangeBand: { value: 0.12 },
    screenHeight: { value: 1 },
  }
  const flakes = flurries(scene, uniforms, random)
  const wisps = streamers(scene, course, ground, uniforms, random)
  let drift = 0
  // band: under the graded range, the half-height of the band kept clear, as a slope (#318).
  return (renderer, dt, p, speed, range, recordedDrift, density = 1, band = 0.12) => {
    uniforms.rangeBand.value = band
    flakes.geometry.setDrawRange(0, Math.round(flakes.geometry.attributes.position.count * density))
    drift += dt * (2 + air.breezeLevel.value * 9)
    uniforms.driftDistance.value = recordedDrift ?? drift
    uniforms.screenHeight.value = renderer.domElement.height
    uniforms.travel.value.set(p.dx, -p.grade, p.dz).multiplyScalar(speed)
    uniforms.ranging.value = range
    flakes.visible = air.fogBank.value.w > 0.001
    wisps.visible = !range && air.breezeLevel.value > 0.27
    return drift
  }
}
