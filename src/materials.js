import * as T from 'three'
import { airGLSL } from './atmosphere.js'
import { regions } from './surface-regions.js'
import { loadLayers, releaseLayers } from './scenery-data.js'
import { winterGLSL, rockGLSL } from './winter-shader.js'
import { unpackCrests } from './crests.js'

// URL imports also let the standalone build embed all of the materials.
// The served version fetches only the current region's data.
const urls = import.meta.glob('./assets/surfaces/*.webp', { eager: true, query: '?url', import: 'default' })
const ridges = import.meta.glob('./assets/geo/crests/*.bin', {
  eager: true,
  query: '?url',
  import: 'default',
})
async function loadCrests(id, compact, signal) {
  const url = ridges['./assets/geo/crests/' + id + '.bin']
  if (!url) return null
  try {
    const response = await fetch(url, { signal })
    const body = response.body.pipeThrough(new DecompressionStream('gzip'))
    return unpackCrests(await new Response(body).arrayBuffer(), compact)
  } catch (error) {
    if (!signal?.aborted) console.warn('Using the base mountain grid', error)
    return null
  }
}
const loader = new T.TextureLoader()
async function texture(name, tile = false) {
  const map = await loader.loadAsync(urls['./assets/surfaces/' + name + '.webp'])
  map.colorSpace = T.NoColorSpace
  if (tile) map.wrapS = map.wrapT = T.RepeatWrapping
  else map.flipY = false
  map.anisotropy = name === 'snow' ? 4 : name === 'drift' ? 2 : 1
  return map
}
let scans
export async function surfaceScans() {
  scans ??= Promise.all(['snow', 'drift', 'cliff', 'slate'].map((k) => texture(k, true))).catch((e) => {
    scans = null
    throw e
  })
  const [snow, drift, cliff, slate] = await scans
  return { snow, drift, cliff, slate }
}

export async function regionImages(name) {
  const [photo, light] = await Promise.allSettled([texture(name), texture(name + '-light')])
  function release() {
    photo.value?.dispose()
    light.value?.dispose()
  }
  if (photo.status === 'rejected' || light.status === 'rejected') {
    release()
    throw photo.reason ?? light.reason
  }
  const [u, v] = regions[name]
  return { photo: photo.value, light: light.value, origin: new T.Vector2(u - 5120, v - 5120), release }
}

export async function materials(course, profile, signal) {
  signal?.throwIfAborted()
  const fine = profile.scenery === 2
  const [shared, images, crests, layers] = await Promise.allSettled([
    surfaceScans(),
    regionImages(course.region),
    loadCrests(course.id, !fine, signal),
    loadLayers(course.region, profile, signal),
  ])
  const failed = [shared, images, crests, layers].find((r) => r.status === 'rejected')
  if (failed) {
    images.value?.release()
    if (layers.value) releaseLayers(layers.value)
    throw failed.reason
  }
  let released = false
  return {
    ...shared.value,
    ...images.value,
    crests: crests.value,
    profile,
    layers: layers.value,
    fine,
    releaseLayers: () => releaseLayers(layers.value),
    release() {
      if (released) return
      released = true
      releaseLayers(layers.value)
      images.value.release()
    },
  }
}

// A metre of track per row. This single-channel mask anchors trees and
// stones to the ground even beyond the moving high-resolution shadow map.
export function contactMap(length) {
  const rows = Math.ceil(length + 384)
  const pixels = new Uint8Array(256 * rows)
  const map = new T.DataTexture(pixels, 256, rows, T.RedFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  function footprint(x, d, radius, strength) {
    const col = (x + 64) * 2 - 0.5,
      row = d + 128 - 0.5
    const r = Math.max(0.97, radius)
    for (let y = Math.max(0, Math.ceil(row - r)); y <= Math.min(rows - 1, row + r); y++) {
      for (let i = Math.max(0, Math.ceil(col - r * 2)); i <= Math.min(255, col + r * 2); i++) {
        const w = 1 - ((i - col) ** 2 * 0.25 + (y - row) ** 2) / (r * r)
        if (w <= 0) continue
        const j = y * 256 + i
        pixels[j] = Math.max(pixels[j], Math.round(255 * strength * w * w))
      }
    }
  }
  return { map, footprint }
}

// Work in metres along the actual route. The standard shader still supplies
// the moving shadow map, sky light and specular response.
export function snowMaterial(assets, paint = null, contact = null) {
  const material = new T.MeshStandardMaterial({
    map: paint,
    fog: false,
    vertexColors: !paint,
    roughness: 0.79,
    normalMap: assets.snow,
    side: paint ? T.DoubleSide : T.FrontSide,
  })
  if (!paint && assets.fine) material.defines.FINE_SCENERY = 1
  if (contact) material.addEventListener('dispose', () => contact.map.dispose())
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, assets.terrain)
    shader.uniforms.groundAO = { value: contact?.map }
    shader.vertexShader =
      `
     uniform vec2 origin;
     uniform sampler2D irradiance,ortho;
     #ifndef USE_MAP
       attribute float canopy;
       attribute vec4 snowState;
       varying vec2 forest;
       varying vec4 snowField;
     #endif
     varying vec3 groundLight,skySite;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      skySite=(modelMatrix*vec4(position,1.)).xyz;
      vec2 mapping=(skySite.xz-origin)/10240.;
      groundLight=texture2D(irradiance,mapping).rgb;
      #ifndef USE_MAP
        snowField=snowState;
        forest=vec2(canopy,texture2D(ortho,mapping).g);
      #endif
    `,
      )
    shader.fragmentShader =
      `
      uniform sampler2D groundAO;
      #ifndef USE_MAP
        varying vec2 forest;
       varying vec4 snowField;
      #endif
      varying vec3 groundLight,skySite;
      ${airGLSL}
      #ifdef USE_MAP
        uniform sampler2D driftMap;
      #else
        ${winterGLSL}
      #endif
    ` + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      #ifdef USE_MAP
        vec2 piste=(vNormalMapUv-vec2(.5,0.))*vec2(13.,18.);
      #else
        vec2 piste=vNormalMapUv;
      #endif
      vec3 bank=texture2D(driftMap,piste*.021).rgb;
      vec2 wind=mat2(.8,.6,-.6,.8)*piste;
      vec3 crust=texture2D(driftMap,wind*.109+bank.rb*.087).rgb;
      vec3 crystals=texture2D(normalMap,piste*.304+crust.rb*.032).rgb;
      vec3 grain=texture2D(normalMap,wind*.776).rgb;
      float windrow=bank.g-.53;
      float loose=smoothstep(7.6,10.65,abs(piste.x)+windrow*4.+(crust.g-.53)*1.1);
      vec4 coverState=vec4(0.);
      #ifndef USE_MAP
        coverState=snowField;
      #endif
      float soft=clamp(coverState.x*1.5,0.,1.);
      float wild=smoothstep(.01,.68,coverState.w);
      float glaze=smoothstep(.15,.85,coverState.y+.38*windrow+.24*(grain.g-.5));
      loose=mix(loose,1.,max(wild,soft));
      float packedSnow=(1.-loose)*smoothstep(.14,.61,.68+.86*windrow+crust.g-.53);
      // Parallel machine ridges wear away under old pairs of ski tracks.
      // Fade the fine cuts as their spacing approaches a screen pixel.
      float y=piste.y;
      float x=piste.x;
      float a=abs(abs(x-2.7*sin(.089*y)-1.22*cos(.18*y))-.165);
      float b=abs(abs(x+3.51*cos(.134*y)+1.7*sin(.063*y)-1.9)-.185);
      float c=abs(abs(x-1.97*sin(.152*y)+3.2)-.158);
      float cut=min(a,min(b,c));
      float width=clamp(fwidth(cut),.003,.24);
      float track=(1.-smoothstep(.022,.051+width,cut))*(1.-smoothstep(.036,.19,width));
      float lip=1.-smoothstep(.007,.022+width,abs(cut-.058));
      track*=1.-wild;
      lip*=1.-wild;
      float rib=(x+.004*sin(y*.61)+.005*crust.g+.002*grain.g)*97.4;
      float groom=packedSnow*(1.-smoothstep(1.1,3.6,fwidth(rib)))*(1.-track);
      float groove=cos(rib)*groom;
      float grit=.42*(crystals.g-.53)+.37*(grain.g-.53);
      float swell=.43*windrow+.52*(crust.g-.53);
      float brightness=.987+grit+swell*(.41+.64*loose)+groove*.071;
      brightness+=.082*lip*(1.-smoothstep(.018,.09,width))-.143*track;
      vec3 shade=mix(vec3(.51,.7,.94),vec3(1.),clamp(brightness*1.53-.53,0.,1.));
      diffuseColor.rgb*=max(.32,brightness)*shade;
      vec2 bump=(crystals.rb-.502)*.66+(grain.rb-.502)*.46;
      bump+=(crust.rb-.502)*(.36+loose*.89)+(bank.rb-.502)*(.16+loose*.58);
      bump.x+=.18*sin(rib)*groom;
      bump*=1.-track*.57;
      // Polish follows the fall line. Stretched scratches catch the sun
      // through translucent blue ice. Sheltered snow retains its fine grain.
      float scratches=texture2D(normalMap,piste*vec2(.91,.037)+.08*crust.rb).g;
      bump=mix(bump,vec2(scratches-.5,crust.g-.51)*.29,glaze);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.46,.71,.91)*(.82+.39*scratches),glaze);
      diffuseColor.rgb*=1.-vec3(.61,.46,.29)*coverState.z;
      float sunlight=smoothstep(.0,.51,groundLight.g);
      float light=.47*groundLight.r+.53*sunlight;
      // Keep the groomed lane legible in deep bowls.
      diffuseColor.rgb*=mix(vec3(.68,.78,.95),vec3(1.02),light);
      #ifndef USE_MAP
        vec2 shadowUV=vec2((x+64.)/128.,(y+128.)/float(textureSize(groundAO,0).y));
        float occlusion=texture2D(groundAO,shadowUV).r*(1.-smoothstep(60.,64.,abs(x)));
        diffuseColor.rgb*=1.-vec3(.68,.55,.42)*occlusion;
      #endif
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor+.09*soft,.18+.19*abs(scratches-.5),glaze);
        `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      normal=normalize(tbn*vec3(bump,1.));
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      float depth=length(vViewPosition);
      // Direct light already includes the shade on the skier. Correct
      // for the part of the piste that lies across a moving cloud edge.
      float localSun=cloudSun(skySite);
      outgoingLight*=clamp((.69+.45*localSun)/(.69+.45*beam),.59,1.57);
      // A few ice facets catch the sun at the angle of reflection.
      // Fade sub-pixel crystals before they start to shimmer in motion.
      vec3 sight=normalize(cameraPosition-skySite);
      vec3 halfAngle=normalize(solar+sight);
      float flake=smoothstep(.737,.865,grain.g+crystals.b*.22);
      float sparkle=pow(max(.0,dot(normalize(halfAngle),vec3(0.,1.,0.))),6.);
      outgoingLight+=vec3(.59,.54,.46)*flake*sparkle*localSun*sunlight*(1.-smoothstep(5.,13.,depth));
      vec3 surfaceNormal=inverseTransformDirection(normal,viewMatrix);
      float fresnel=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.);
      outgoingLight=mix(outgoingLight,vec3(.46,.694,.97)*(.57+.43*light),.38*fresnel*glaze);
      outgoingLight+=vec3(1.,.947,.86)*pow(max(0.,dot(surfaceNormal,halfAngle)),74.)*glaze*sunlight*localSun*.68*(1.-smoothstep(12.,55.,depth));
      #ifndef USE_MAP
        // Preserve the lane, glade gaps and race paint. Outside the trees
        // join the bank to the same surface as the adjacent mountain.
        vec2 uv=(skySite.xz-origin)/10240.;
        float canopyWeight=min(forest.x,texture2D(classes,uv).r)*smoothstep(153.,402.,depth);
        if(canopyWeight>0.){
          outgoingLight=crowns(outgoingLight,uv,canopyWeight,forest.y,groundLight.r,groundLight.g*localSun);
        }
        float verge=smoothstep(43.,76.,abs(x));
        if(verge>0.){
          vec3 bankNormal=inverseTransformDirection(normalize(vNormal),viewMatrix);
          vec3 flank=naturalSurface(skySite,bankNormal,vec4(0.,0.,0.,1.),vec2(0.),localSun);
          outgoingLight=mix(outgoingLight,flank,verge);
        }
      #endif
      outgoingLight=aerial(outgoingLight,skySite);
      #include <opaque_fragment>
    `,
      )
  }
  return material
}

// True world-space projections avoid stretched stone on steep boulder sides.
// The normal controls which shelves collect the windblown layer of snow.
export function stoneMaterial({ slate, cliff, drift, terrain }) {
  const mat = new T.MeshStandardMaterial({ roughness: 0.87 })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      families: terrain.families,
      origin: terrain.origin,
      bedding: terrain.bedding,
      slateMap: { value: slate },
      cliffMap: { value: cliff },
      windMap: { value: drift },
    })
    const vars = 'varying vec3 stonePoint, stoneNormal;\n'
    shader.vertexShader =
      vars +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        stonePoint=(instanceMatrix*vec4(position,1.)).xyz;
      #else
        stonePoint=position;
      #endif
      stonePoint=(modelMatrix*vec4(stonePoint,1.)).xyz;
      stoneNormal=inverseTransformDirection(transformedNormal,viewMatrix);
    `,
      )
    shader.fragmentShader =
      vars + rockGLSL + 'uniform sampler2D slateMap,cliffMap,windMap;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      vec3 N=normalize(stoneNormal);
      vec3 p=stonePoint;
      p.y+=dot(p.xz,bedding);
      vec3 weight=pow(abs(N),vec3(4.));
      weight/=dot(weight,vec3(1.));
      vec3 west=texture2D(slateMap,p.zy*vec2(.36,.69)).rgb;
      vec3 front=texture2D(slateMap,p.xy*vec2(.36,.69)).rgb;
      vec3 top=texture2D(slateMap,p.xz*.27).rgb;
      vec3 slate=west*weight.x+top*weight.y+front*weight.z;
      vec3 bands=texture2D(cliffMap,vec2((p.x+p.z)*.21,p.y*.39)).rgb;
      vec3 cap=texture2D(windMap,p.xz*.136+p.y*.04).rgb;
      float pores=slate.g*.74+bands.g*.26;
      float frost=smoothstep(.49,.77,N.y+.68*(pores-.5)+.65*(cap.g-.5)+.38*(bands.b-.5));
      vec3 tint=mix(vec3(.085,.099,.133),vec3(.39,.28,.2),smoothstep(.36,.84,bands.g));
      vec3 surface=formation((p.xz-origin)/10240.,tint)*max(.1,.06+3.54*pores*pores);
      diffuseColor.rgb*=mix(surface,vec3(.77,.871,1.)*(.65+cap.g*.62),frost);
    `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      vec3 relief=vec3(front.r,slate.b,west.r)-.502;
      relief=mix(relief,vec3(cap.r-.502,0.,cap.b-.502)*.19,frost);
      normal=normalize(normal+mat3(viewMatrix)*relief*.96);
    `,
      )
  }
  return mat
}
