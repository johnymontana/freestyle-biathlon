import * as T from 'three'
import { airGLSL } from './atmosphere.js'
import { mix } from './terrain.js'

// Periodic volume noise for erosion at the boundary of the cloud. Two
// octaves of smooth noise and a sharper one cost one trilinear lookup.
function volume() {
  const n = 64
  const field = new Uint8Array(n * n * n)
  let seed = 48153
  function lattice(w) {
    const data = new Float32Array(w * w * w)
    for (let j = 0; j < data.length; j++) {
      seed = (1664525 * seed + 1013904223) >>> 0
      data[j] = seed / 4294967296
    }
    const mask = w - 1
    const at = (x, y, z) => data[(x & mask) + w * ((y & mask) + w * (z & mask))]
    const fade = (f) => f * f * (3 - 2 * f)
    return (x, y, z) => {
      const i = Math.floor(x),
        j = Math.floor(y),
        k = Math.floor(z)
      const a = fade(x - i),
        b = fade(y - j),
        c = fade(z - k)
      return mix(
        mix(mix(at(i, j, k), at(i + 1, j, k), a), mix(at(i, j + 1, k), at(i + 1, j + 1, k), a), b),
        mix(
          mix(at(i, j, k + 1), at(i + 1, j, k + 1), a),
          mix(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), a),
          b,
        ),
        c,
      )
    }
  }
  const low = lattice(8),
    mid = lattice(16),
    high = lattice(32)
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const value =
          0.52 * low(x / 8, y / 8, z / 8) + 0.31 * mid(x / 4, y / 4, z / 4) + 0.17 * high(x / 2, y / 2, z / 2)
        field[x + n * (y + n * z)] = Math.round(255 * value)
      }
  const map = new T.Data3DTexture(field, n, n, n)
  map.format = T.RedFormat
  map.magFilter = map.minFilter = T.LinearFilter
  map.wrapS = map.wrapT = map.wrapR = T.RepeatWrapping
  map.needsUpdate = true
  return map
}
let erosion
export function skyDome(air) {
  erosion ??= volume()
  const material = new T.ShaderMaterial({
    depthWrite: false,
    side: T.BackSide,
    uniforms: { ...air, cloudSteps: { value: 28 }, erosion: { value: erosion } },
    vertexShader: `varying vec3 vDir;
    void main(){
      vDir=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    precision highp sampler3D;
    uniform sampler3D erosion;
 uniform int cloudSteps;
    varying vec3 vDir;
    ${airGLSL}
    float turbulent(vec3 p){
      return textureLod(erosion,p,0.).r-.5;
    }

    // The cloud base is relatively level. Buoyant towers reach higher
    // above patches of the map with a high water content.
    float waterContent(vec3 p){
      float h=(p.y-cloudBase)/560.;
      vec2 local=p.xz-advection;
      vec2 moisture=weatherMap(local);
      float w=moisture.r-vapor+.17*(moisture.g-.5);
      float tufts=turbulent(vec3(local.x,p.y-weatherTime*1.35,local.y)/975.);
      float fringe=turbulent(vec3(local.y,p.y,local.x)*.0033+vec3(0.,.003*weatherTime,0.));
      float profile=.21*pow(abs(h-.39)*1.55,2.)+.19*(1.-smoothstep(-.016,.154,h));
      float density=w+.27*tufts+.155*fringe-profile;
      return smoothstep(-.053,.185,density)*smoothstep(-.05,.084,h)*(1.-smoothstep(.76,1.,h));
    }

    vec3 cloudLayer(vec3 d,vec3 sky,float facing){
      if(d.y<.005||cameraPosition.y>=cloudBase)return sky;
      float distanceToBase=(cloudBase-cameraPosition.y)/d.y;
      if(distanceToBase>=20500.)return sky;
      float stepSize=560./(float(cloudSteps)*d.y);
      float jitter=.07+.86*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      vec3 p=cameraPosition+d*(distanceToBase+stepSize*jitter);
      vec3 scatter=vec3(0.);
      float through=1.;
      float phase=.28+.43*pow(facing,4.)+.85*pow(facing,23.);
      for(int i=0;i<28;i++){
 if(i>=cloudSteps)break;
        float a=waterContent(p);
        if(a>.002){
          float sunPath=waterContent(p+solar*58.)+.77*waterContent(p+solar*147.)+.5*waterContent(p+solar*295.);
          float daylight=exp(-sunPath*1.24);
          float top=clamp((p.y-cloudBase)/560.,0.,1.);
          float optical=1.-exp(-a*stepSize*.0104);
          vec3 base=mix(vec3(.205,.278,.396),vec3(.58,.702,.82),top);
          base+=vec3(.19,.196,.2)*(1.-overcast);
          vec3 white=vec3(1.,.955,.863)*(.32+phase)*daylight;
          vec3 glow=white*(.58+.56*(1.-a));
          scatter+=through*optical*(base+glow);
          through*=1.-optical;
          if(through<.012)break;
        }
        p+=d*stepSize;
      }
      float fade=exp(-distanceToBase*.000137)*smoothstep(.019,.15,d.y);
      return mix(sky,scatter+sky*through,fade);
    }

    void main(){
      vec3 d=normalize(vDir);
      float height=max(0.,d.y);
      float mu=clamp(dot(d,solar),0.,1.);
      float angle=acos(mu);
      // Wavelength-dependent extinction along a longer horizon path.
      float path=1./max(.045,height+.024);
      vec3 rayleigh=vec3(.038,.090,.168);
      vec3 air=1.-exp(-rayleigh*path);
      vec3 sky=air*vec3(.49,.835,1.36)*(.79+.30*mu*mu);
      vec3 horizon=mix(vec3(.626,.812,.977),vec3(.912,.907,.886),pow(mu,5.));
      sky=mix(horizon,sky,smoothstep(-.02,.305,height));
      sky=mix(sky,vec3(.008,.060,.204),.41*smoothstep(.38,1.,height));
      float g=.79;
      float mie=(1.-g*g)/pow(max(.001,1.+g*g-2.*g*mu),1.5);
      vec3 radiance=vec3(1.,.882,.693);
      sky+=radiance*(mie*.0121+.122*pow(mu,7.));

      // High ice filaments shear across the slower, lower water cloud.
      vec2 q=cameraPosition.xz+d.xz*(7200.-cameraPosition.y)/max(.065,height)-advection*1.73;
      vec2 curl=weatherMap(q*.42)-.5;
      vec2 high=vec2(q.x*.23+q.y*.11,q.y*.83-q.x*.28)+330.*curl;
      float cirrus=smoothstep(.49,.83,weatherMap(high).r*.70+weatherMap(high*2.67).g*.3);
      sky=mix(sky,vec3(.988,.985,1.),cirrus*.43*smoothstep(.117,.355,height));
      float halo=exp(-sqAir((angle-.384)/.021))*.039*cirrus;
      float disc=1.-smoothstep(.0043,.0054,angle);
      sky+=radiance*(disc*5.+.58*exp(-angle*47.)+halo);
      sky=cloudLayer(d,sky,mu);
      float storm=smoothstep(.42,.96,overcast);
      sky=mix(sky,vaporColor,(storm*.28+fogBank.y*.27)*(1.-height*.63));
      float bank=1.-exp(-sqAir(795.*fogBank.z));
      sky=mix(sky,vaporColor*(.88+.15*beam),bank*(1.-smoothstep(0.,.35+fogBank.y*.5,height)));
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`,
  })
  const dome = new T.Mesh(new T.SphereGeometry(31000, 32, 16), material)
  dome.frustumCulled = false
  dome.renderOrder = 6
  return dome
}
