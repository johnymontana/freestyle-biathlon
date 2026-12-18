import * as T from 'three'
import { field, mapSize, span, transmission } from './weather.js'
import { sunshine } from './surface-regions.js'

export const sunVector = new T.Vector3(...sunshine).normalize()
const deck = new T.DataTexture(field, mapSize, mapSize, T.RGFormat)
deck.wrapS = deck.wrapT = T.RepeatWrapping
deck.magFilter = deck.minFilter = T.LinearFilter
deck.needsUpdate = true

// Uniforms are shared by the sky, snow, rocks and mountains, including
// the cut through the DEM where the bank becomes the natural hillside.
export function airUniforms(course, survey = false) {
  return {
    skyMap: { value: deck },
    solar: { value: sunVector },
    advection: { value: new T.Vector2() },
    weatherTime: { value: 0 },
    cloudBase: { value: survey ? 10000 : course.start + 510 },
    vapor: { value: 0.64 },
    overcast: { value: 0.19 },
    beam: { value: 1 },
    vaporColor: { value: new T.Color(0.61, 0.76, 0.91) },
    fogBank: { value: new T.Vector4(course.finish + 70, 0, 0, 0) },
    breezeLevel: { value: 0 },
  }
}

export const airGLSL = `
  uniform sampler2D skyMap;
  uniform vec3 solar,vaporColor;
  uniform vec2 advection;
  uniform float weatherTime,cloudBase,vapor,overcast,beam,breezeLevel;
  // Inversion height, bank opacity, local density and snowfall.
  uniform vec4 fogBank;
  vec2 weatherMap(vec2 p){
    return texture2D(skyMap,p/${span}.+.5/${mapSize}.).rg;
  }
  float cloudSun(vec3 site){
    vec2 dir=solar.xz/solar.y;
    vec2 p=site.xz-advection+dir*(cloudBase-site.y);
    float moisture=.26*weatherMap(p+dir*90.).r+.5*weatherMap(p+dir*223.).r+.24*weatherMap(p+dir*350.).r;
    return 1.-smoothstep(vapor-.132,vapor+.11,moisture);
  }
  float sqAir(float a){return a*a;}
  vec3 aerial(vec3 color,vec3 site){
    vec3 sight=site-cameraPosition;
    float dist=max(1.,length(sight));
    float forward=pow(max(0.,dot(sight/dist,solar)),5.);
    float density=exp(-max(site.y-1480.,0.)*.00068);
    float haze=1.-exp(-dist*(.000021+density*.000034+forward*.000031)-sqAir(dist)*.0000000025);
    vec3 farTint=mix(vec3(.315,.553,.85),vec3(.96,.912,.81),forward*.68);
    color=mix(color,farTint,haze);

    // A low, broken inversion follows the valley floor. Sample the path
    // through it, so the ridges can be clear above a submerged lake.
    vec2 flow=site.xz-advection*.36;
    vec2 eddy=weatherMap(flow*1.38);
    float top=fogBank.x+(eddy.r-.5)*211.+(eddy.g-.5)*97.;
    float under=1.-smoothstep(top-156.,top+95.,site.y);
    float bank=under*(.13+fogBank.y*.72)*smoothstep(150.,1750.,dist);
    float pathFog=1.-exp(-sqAir(min(dist,840.)*fogBank.z));
    float cloudBreak=(eddy.r-.5)*.181+(eddy.g-.5)*.071;
    float fog=pathFog*clamp(.838+.18*fogBank.y+cloudBreak,.72,.995);
    float cover=1.-(1.-bank)*(1.-fog);
    // Diffuse shafts in suspended ice under gaps in the cloud.
    vec3 ray=normalize(sight)*min(dist,720.);
    float shafts=.55*cloudSun(cameraPosition+.36*ray)+.45*cloudSun(cameraPosition+.77*ray);
    vec3 inScatter=vaporColor*(.868+.19*shafts)+vec3(.22,.181,.117)*forward*(.34+.66*shafts);
    // Some light always penetrates the top of the bank.
    float high= smoothstep(fogBank.x+98.,fogBank.x+540.,site.y);
    cover*=1.-high*.24*(1.-fogBank.y);
    // Veil the part of a peak that rises into the passing cloud base.
    float deckHeight=cloudBase-site.y;
    if(deckHeight<80. && cameraPosition.y<cloudBase){
      float enter=clamp((cloudBase-cameraPosition.y)/max(1.,sight.y),0.,1.);
      vec2 base=mix(cameraPosition.xz,site.xz,enter);
      vec2 water=weatherMap(base-advection);
      float w=smoothstep(vapor-.03,vapor+.21,water.r+.21*(water.g-.5));
      float veil=w*(1.-smoothstep(-125.,80.,deckHeight));
      color=mix(color,mix(vaporColor,vec3(.884,.918,.951),shafts*.65),veil*.93);
    }
    return mix(color,inScatter,cover);
  }
`

export function applyWeather(uniforms, state, point, sun, fill, rim, fog, seconds) {
  const beam = transmission(state, point)
  const { cloud, threshold, height, ceiling, density, snowfall, gusts, flowX, flowZ } = state
  const storm = state.fog
  uniforms.advection.value.set(flowX, flowZ)
  uniforms.weatherTime.value = seconds
  uniforms.cloudBase.value = height
  uniforms.vapor.value = threshold
  uniforms.overcast.value = cloud
  uniforms.beam.value = beam
  uniforms.fogBank.value.set(ceiling, storm, density, snowfall)
  uniforms.breezeLevel.value = gusts
  fog.density = density
  fog.color.setRGB(
    0.53 + 0.118 * beam - 0.135 * cloud,
    0.687 + 0.086 * beam - 0.128 * cloud,
    0.868 + 0.047 * beam - 0.111 * cloud,
  )
  uniforms.vaporColor.value.copy(fog.color)
  // Warmer light at the trailing edge of a snow shower.
  const glow = beam * storm
  sun.color.setRGB(1, 0.89 + 0.062 * cloud - 0.106 * glow, 0.738 + 0.185 * cloud - 0.28 * glow)
  sun.intensity = (0.16 + 2.17 * beam) * (1 - 0.33 * storm)
  fill.color.setRGB(0.65 + 0.11 * cloud, 0.78 + 0.064 * cloud, 1)
  fill.intensity = 1.56 + 0.31 * (1 - beam) - 0.41 * cloud
  rim.intensity = 0.24 + beam * 0.39
  return beam
}
