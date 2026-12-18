import * as T from 'three'
import { airGLSL } from './atmosphere.js'

// The first two instance colour channels carry the tree's light level and
// wind exposure. Phase lives in park coordinates, so gusts travel through
// neighbouring stands even when a tree changes its level of detail.
const wind = `
  uniform float breeze,windForce;
  attribute vec2 flex;
  varying vec3 localP;
  varying float vFade;
  vec3 windOffset(vec3 pos) {
    vec2 site = instanceMatrix[3].xz;
    float along = dot(site, vec2(.857,.515));
    float crosswind = dot(site, vec2(-.515,.857));
    float seed = sin(dot(mod(site,64.),vec2(2.149,4.821)));
    float wave = sin(.108*along - breeze*1.27 + .62*sin(.164*crosswind - breeze*.41));
    float gust = smoothstep(-.3,1.,wave);
    float pressure = windForce*instanceColor.g*(.47+.9*gust);
    float swing = .015 + .017*sin(.16*along - breeze*1.82 + seed*.69)
                  + .008*sin(breeze*2.97+seed*4.7);
    float lag = .32*pos.y + seed*8.;
    float flutter = sin(6.2*breeze + lag + pos.y*44.) + .33*sin(11.*breeze + pos.z*23.);
    float bend = flex.x*swing + flex.y*.005*flutter;
    return pressure * vec3(.86*bend - .003*flex.x*sin(breeze+seed*4.),
               -.014*flex.y*gust+.004*flex.y*flutter-.22*flex.x*abs(swing),
                .51*bend + .006*flex.x*sin(breeze*2.2+crosswind));
  }
`
const deform = `
  #include <begin_vertex>
  localP = position;
  vFade=instanceColor.b;
  vec3 impulse=windOffset(position);
  // Resolve the same world-space wind direction in each rotated tree.
  vec3 xAxis=instanceMatrix[0].xyz;
  vec3 zAxis=instanceMatrix[2].xyz;
  float h=length(instanceMatrix[1].xyz);
  transformed+=vec3(dot(xAxis,impulse)*h/dot(xAxis,xAxis),impulse.y,dot(zAxis,impulse)*h/dot(zAxis,zAxis));
`

const sampleSpray = `
  // Positive UVs are needle sprays. Solid bark and snow carry negative V.
  vec4 spray=texture2D(map, vMapUv);
  if(vMapUv.y > 0.) diffuseColor *= spray;
`
// Complementary screen-door coverage keeps depth writes and alpha-tested
// needles intact as the next representation of a tree takes over.
function transition(shader) {
  shader.fragmentShader =
    'varying float vFade;\n' +
    shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `
    #include <alphatest_fragment>
    if(vFade!=0.){
      float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(vFade>0.?noise<vFade:noise>=-vFade)discard;
    }
  `,
    )
}

function patch(shader, time, force) {
  shader.uniforms.windForce = force
  transition(shader)
  shader.uniforms.breeze = time
  shader.vertexShader =
    wind +
    shader.vertexShader.replace('#include <begin_vertex>', deform).replace(
      '#include <color_vertex>',
      `
      #ifdef USE_COLOR_ALPHA
        vColor = vec4(color.rgb * instanceColor.rrr, 1.);
      #else
        vColor = color * instanceColor.rrr;
      #endif
    `,
    )
  shader.fragmentShader =
    'varying vec3 localP;\n' + shader.fragmentShader.replace('#include <map_fragment>', sampleSpray)
}

// Use the landscape's optical depth on the trees as well. Standard
// exponential fog alone leaves bright silhouettes in a shaded valley.
function haze(shader, air) {
  if (!air) return
  Object.assign(shader.uniforms, air)
  shader.vertexShader =
    'varying vec3 airSite;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #include <project_vertex>
    airSite=(instanceMatrix*vec4(transformed,1.)).xyz;
  `,
    )
  shader.fragmentShader =
    airGLSL +
    '\nvarying vec3 airSite;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    outgoingLight=aerial(outgoingLight,airSite);
    #include <opaque_fragment>
  `,
    )
}

export function branches(texture, time, force = { value: 1 }, air) {
  const params = { map: texture, side: T.DoubleSide, alphaTest: 0.39 }
  const material = new T.MeshLambertMaterial({ ...params, vertexColors: true, fog: false })
  const depth = new T.MeshDepthMaterial({ ...params, depthPacking: T.RGBADepthPacking })
  depth.onBeforeCompile = (shader) => patch(shader, time, force)
  material.onBeforeCompile = (shader) => {
    haze(shader, air)
    patch(shader, time, force)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        `
        #include <normal_fragment_begin>
        // Soften thin sprays by biasing light toward the sky, leaving a
        // small amount of transmitted light in the underside of the crown.
        vec3 skyDirection = mat3(viewMatrix)*vec3(0.,1.,0.);
        if(vMapUv.y>0.) normal=normalize(.46*normal + .63*skyDirection);
      `,
      )
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        if(vMapUv.y>0.){
          float ice=smoothstep(.12,.62,spray.b);
          diffuseColor.rgb*=mix(vec3(.68,.91,.87),vec3(.98,1.,1.05),ice);
          float elev=fract(vMapUv.y*2.);
          float needles=smoothstep(.019,.24,spray.g+.063*elev);
          float rim=smoothstep(.29,.91,elev+.114*sin(localP.y*145.+localP.z*61.));
          float coat=needles*rim*(vMapUv.y>.5?.57:.31);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.79,.97)*vColor.rgb,coat);
        } else if(vMapUv.y> -1.5) {
          // Fissured bark with long irregular furrows and short scales.
          vec2 p=localP.xz*vec2(937.,1163.)+localP.y*vec2(16.,-21.);
          float ridges=sin(p.x+sin(p.y+localP.y*39.)*2.)*sin(p.y+.51*sin(44.*localP.y));
          diffuseColor.rgb*=1.+.34*ridges+.094*sin(343.*localP.y+p.y);
        } else {
          // Keep small variations in the snow without striping the drifts.
          vec3 grain=localP*vec3(309.,367.,253.);
          diffuseColor.rgb*=.99+.031*sin(grain.x+sin(grain.z))*cos(grain.y-grain.z);
        }
      `,
      )
  }
  material.addEventListener('dispose', () => depth.dispose())
  return { material, depth }
}

// A camera-facing canopy beyond the range of individual branches. The
// atlas is rendered from the same models, in forestTypes order.
export function distant(texture, time, force, air) {
  const material = new T.MeshBasicMaterial({ fog: false, map: texture, side: T.DoubleSide, alphaTest: 0.32 })
  material.onBeforeCompile = (shader) => {
    haze(shader, air)
    transition(shader)
    shader.uniforms.windForce = force
    shader.uniforms.breeze = time
    shader.vertexShader =
      wind +
      shader.vertexShader.replace('#include <color_vertex>', 'vColor=instanceColor.rrr;').replace(
        '#include <begin_vertex>',
        `
        float tile = floor(instanceColor.b);
        vFade=2.*fract(instanceColor.b);
        float scale = tile>5.5 ? .38 : 1.;
        vMapUv = (vec2(mod(tile,4.),1.-floor(tile/4.))+clamp(uv,.003,.997))/vec2(4.,2.);
        vec3 across = normalize(vec3(viewMatrix[0].x,0.,viewMatrix[2].x));
        vec3 transformed = (across*position.x*.8 + vec3(0.,uv.y*1.2-.06,0.))/scale;
        transformed += windOffset(position);
      `,
      )
  }
  return material
}
