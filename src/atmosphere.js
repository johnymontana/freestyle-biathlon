import * as T from 'three'
import { field, mapSize, span, transmission } from './weather.js'
import { sunshine } from './surface-regions.js'

export const sunVector = new T.Vector3(...sunshine).normalize()
const deck = new T.DataTexture(field, mapSize, mapSize, T.RGFormat)
deck.wrapS = deck.wrapT = T.RepeatWrapping
deck.magFilter = deck.minFilter = T.LinearFilter
deck.needsUpdate = true

// Local flurries have a finite reach. Use the same maximum veil on the sky
// and the terrain, with distance-dependent mountain haze beyond it.
const mistReach = 840
export function mistTransmission(density, distance = mistReach) {
  return Math.exp(-((Math.min(distance, mistReach) * density) ** 2))
}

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
    mistLimit: { value: 0 },
    vaporColor: { value: new T.Color(0.61, 0.76, 0.91) },
    fogBank: { value: new T.Vector4(course.finish + 70, 0, 0, 0) },
    breezeLevel: { value: 0 },
  }
}

export const airGLSL = `
  uniform sampler2D skyMap;
  uniform vec3 solar,vaporColor;
  uniform vec2 advection;
  uniform float weatherTime,cloudBase,vapor,overcast,beam,breezeLevel,mistLimit;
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
  vec3 horizonLight(float forward){
    return mix(vec3(.626,.812,.977),vec3(.912,.907,.886),forward);
  }

  // Mean of .5*(1+h/sqrt(h*h+90*90)) along a straight ray, with h
  // measured down from the fog top. Rationalizing the integral keeps it
  // continuous even for a level sightline exactly in the inversion.
  float bankFraction(float top,float height){
    vec2 h=top-vec2(cameraPosition.y,height);
    vec2 r=sqrt(h*h+8100.);
    return .5+.5*(h.x+h.y)/(r.x+r.y);
  }
  float mistWeight(float under){
    return min(.99,.14+.84*under+.76*fogBank.w);
  }
  vec3 aerial(vec3 color,vec3 site){
    vec3 sight=site-cameraPosition;
    float dist=length(sight);
    vec3 dir=sight/max(.001,dist);
    float forward=pow(clamp(dot(dir,solar),0.,1.),5.);
    float altitude=.5*(site.y+cameraPosition.y);
    float density=exp(-max(altitude-1450.,0.)*.00086);
    // Clear alpine paths retain blue shadows. Successive ranges soften
    // toward the same sunlit horizon as the sky.
    float depth=dist*(.000016+.00005*density+.000027*forward+.00005*fogBank.w)+sqAir(dist)*.0000000055;
    vec3 tint=mix(vec3(.146,.307,.588),vec3(.831,.754,.623),forward);
    vec3 haze=mix(tint,horizonLight(forward),smoothstep(2000.,16000.,dist));
    color=mix(color,haze,1.-exp(-depth));

    vec2 eddy=weatherMap((site.xz-advection*.36)*1.38);
    float top=fogBank.x+(eddy.r-.5)*211.+(eddy.g-.5)*97.;
    float under=bankFraction(top,site.y);
    float bankDepth=dist*under*(.000045+.00054*fogBank.y);
    float localFog=min(mistLimit,1.-exp(-sqAir(dist*fogBank.z)));
    float fog=localFog*mistWeight(under);
    float cover=1.-(1.-fog)*exp(-bankDepth);
    // Diffuse shafts in suspended ice under gaps in the cloud.
    vec3 ray=dir*min(dist,720.);
    float shafts=.55*cloudSun(cameraPosition+.36*ray)+.45*cloudSun(cameraPosition+.77*ray);
    vec3 inScatter=vaporColor*(.868+.19*shafts)+vec3(.22,.181,.117)*forward*(.34+.66*shafts);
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
  uniforms.mistLimit.value = 1 - mistTransmission(density)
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
