// The same inclined planes run through a cliff, its adjoining bank and
// nearby boulders. Each color is linear. The residual is unclassified rock.
export const rockGLSL = `
  uniform sampler2D families;
  uniform vec2 origin, bedding;
  float regionWeight(vec2 uv){
    vec2 edge=abs(uv-.5);
    return 1.-smoothstep(.394,.499,max(edge.x,edge.y));
  }
  vec3 formation(vec2 uv,vec3 base){
    vec4 units=texture2D(families,uv)*regionWeight(uv);
    return base*max(0.,1.-dot(units,vec4(1.)))
      +units.r*vec3(.354,.181,.146)+units.g*vec3(.143,.216,.197)
      +units.b*vec3(.404,.396,.357)+units.a*vec3(.132,.142,.165);
  }
`

// Shared by the scout, the race terrain and the outside of the ski banks.
// Returns linear light before aerial perspective and display conversion.
export const winterGLSL = `
  ${rockGLSL}
  uniform sampler2D classes,ortho,irradiance,cliffMap,driftMap,slateMap,seasons,shores;
  uniform highp sampler2DArray reliefMap;
  uniform vec4 reliefFrame;
  uniform float treeLine,coverage;
  float valueNoise(vec2 p){
    return texture2D(seasons,p/512.).r;
  }
  float fbm(vec2 p){
    return .53*valueNoise(p)+.27*valueNoise(p*2.11)+.14*valueNoise(p*4.39)+.06*valueNoise(p*8.17);
  }

  // Weighted normal and incident light, in order of increasing resolution.
  // The 32 m taper is baked into coverage, including around interior holes.
  void sampleRelief(highp sampler2DArray field,vec4 frame,vec2 site,inout vec4 normalSum,inout vec3 lightSum){
    vec2 uv=(site-frame.xy)*frame.zw;
    vec4 n=texture(field,vec3(uv,0.));
    vec3 l=texture(field,vec3(uv,1.)).rgb;
    float inside=1.-smoothstep(.496,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
    n*=inside;
    normalSum=normalSum*(1.-n.w)+n;
    lightSum=lightSum*(1.-n.w)+l*inside;
  }
  #ifdef FINE_SCENERY
    uniform bool fineDetail;
    uniform highp sampler2DArray closeTexture,closeLight;
    uniform vec4 closeFrames[2],closeFrame;
    vec2 fineContrast(vec2 prior,vec2 site,vec4 frame,float layer){
      vec2 uv=(site-frame.xy)*frame.zw;
      vec2 edge=abs(uv-.5);
      vec3 detail=texture(closeTexture,vec3(uv,layer)).rgb;
      float fade=1.-smoothstep(.44,.5,max(edge.x,edge.y));
      return prior*(1.-detail.b*fade)+detail.rg*fade;
    }
  #endif

  // R and B are the signed tangent components from the scans. Convert
  // them to world space in each vertical projection before mixing.
  float bedrock(sampler2D rock,vec3 p,float blend,out vec3 bump){
    vec3 front=texture2D(rock,p.xy).rgb;
    vec3 side=texture2D(rock,p.zy).rgb;
    bump=mix(vec3(front.r-.502,front.b-.502,0.),vec3(0.,side.b-.502,side.r-.502),blend);
    bump.xz+=bedding*bump.y;
    return mix(front.g,side.g,blend);
  }

  // The lee of each stand lies opposite the same fixed sun as the DEM.
  vec3 crowns(vec3 powder,vec2 uv,float forest,float photo,float sky,float sunlit){
    float shade=coverage*texture2D(classes,uv+solar.xz*12./10240.).r*regionWeight(uv);
    float tuft=valueNoise(uv*2430.);
    float snow=smoothstep(.28,.79,photo+.52*(tuft-.5));
    vec3 fir=vec3(.036,.083,.089)*(.49*sky+sunlit*1.45)*(.48+.94*photo);
    float density=smoothstep(.0,.51,forest*(1.+.72*(tuft-.5)));
    vec3 gap=powder*(1.-shade*(.12+.36*sunlit)*density);
    return mix(gap,mix(fir,gap,.81*snow),density);
  }

  vec3 naturalSurface(vec3 pos,vec3 norm,vec4 land,vec2 ledge,float illumination){
    vec2 uv=(pos.xz-origin)/10240.;
    float local=coverage*regionWeight(uv);
    float natural=(1.-ledge.y)*(1.-abs(ledge.x));
    vec3 sight=cameraPosition-pos;
    float dist=length(sight);
    vec3 view=sight/max(.001,dist);
    vec4 nSum=vec4(0.);
    vec3 lSum=vec3(0.);
    sampleRelief(reliefMap,reliefFrame,pos.xz,nSum,lSum);
    vec4 region=texture2D(classes,uv);
    vec2 contrast=region.ba;
    #ifdef FINE_SCENERY
      if(fineDetail){
        sampleRelief(closeLight,closeFrame,pos.xz,nSum,lSum);
        vec2 detail=fineContrast(contrast,pos.xz,closeFrames[0],0.);
        detail=fineContrast(detail,pos.xz,closeFrames[1],1.);
        contrast=mix(contrast,detail,1.-smoothstep(450.,1600.,dist));
      }
    #endif
    float w=nSum.w*local*natural;
    float divisor=max(nSum.w,.001);
    vec3 baked=vec3(2.*nSum.r-nSum.w,nSum.g,2.*nSum.b-nSum.w)/divisor;
    vec3 light=lSum/divisor;
    vec3 n=normalize(mix(norm,baked,w));
    vec3 relief=texture2D(irradiance,uv).rgb;
    float sky=mix(mix(.8,relief.r,local),light.r,w);
    float level=mix(mix(clamp(norm.y,0.,1.),relief.b,local*.83),baked.y,w);
    // The 10 m bake includes the cosine already. New bakes only record
    // visibility, before incidence. Apply cloud transmission once below.
    float prior=mix(max(dot(norm,solar),0.)*land.w,relief.g,local);
    float direct=mix(prior,light.g*max(dot(n,solar),0.),w);
    float cloud=(.092+.908*illumination)*(1.-.33*fogBank.y);
    float sunlit=direct*cloud;
    vec3 diffuseSky=mix(vec3(.042,.082,.165),vec3(.272,.44,.68),sky*sky);
    diffuseSky*=.99+.13*(1.-illumination)-.21*overcast;
    vec3 sunColor=vec3(1.02,.91,.745);
    vec3 incident=diffuseSky+sunColor*sunlit;
    float photo=texture2D(ortho,uv).g;
    float brightness=mix(.5,photo,local);
    float contours=clamp((photo-texture2D(ortho,uv,3.).g)*local,-.45,.45);
    float rough=contrast.r*(1.-contrast.g)*local;
    vec3 season=texture2D(seasons,uv).gba*local;
    // Blend the 30 m stand estimate with neighbouring cells. Keep
    // aerial openings and individual crown variation at full resolution.
    float stand=mix(region.r,texture2D(classes,uv,1.8).r,.56);
    vec2 biome=mix(land.xy,vec2(stand,region.g),local);

    vec2 top=pos.xz+pos.y*vec2(.33,.27);
    vec2 swell=vec2(valueNoise(top*.0029),valueNoise(top.yx*.0038+9.))-.5;
    float broad=fbm(top*.006+swell);
    float drift=texture2D(driftMap,top*.0024+swell*.56).g;
    vec2 wind=vec2(valueNoise(pos.xz*.0112),valueNoise(pos.zx*.0135))-.5;
    float grain=texture2D(driftMap,(pos.xz-pos.y*.16)*.0121+wind*.51+swell).g;
    vec3 p=pos+vec3(drift*12.,dot(pos.xz,bedding)+broad*5.,broad*14.);
    float wallMix=smoothstep(.06,.94,abs(n.x)/(abs(n.x)+abs(n.z)+.001));
    vec3 wallBump,shelfBump;
    float wall=bedrock(cliffMap,p*vec3(.003,.0046,.003),wallMix,wallBump);
    float shelf=bedrock(slateMap,p*vec3(.0121,.0227,.0121),wallMix,shelfBump);
    float stone=clamp(wall*.58+shelf*.42+.36*contours,.05,.96);
    vec3 bump=(wallBump*.84+shelfBump*.66)*(.92+rough);
    #ifdef FINE_SCENERY
      if(fineDetail){
        vec3 pores;
        float grit=bedrock(slateMap,p*vec3(.19,.31,.19),wallMix,pores);
        float nearRock=(1.-smoothstep(80.,310.,dist))*(.35+.65*rough);
        bump+=pores*nearRock;
        stone+=(grit-.53)*nearRock;
      }
    #endif
    vec3 rockNormal=normalize(n+bump-n*dot(bump,n));
    float vis=mix(mix(land.w,smoothstep(.0,.24,relief.g),local),light.g,w);
    float rockSun=clamp(direct+dot(rockNormal-n,solar)*vis,0.,1.)*cloud;
    vec3 chalk=mix(vec3(.135,.161,.204),vec3(.43,.344,.266),smoothstep(.28,.8,broad));
    vec3 crag=formation(uv,chalk)*(vec3(.13,.225,.37)*sky+sunColor*rockSun);
    crag*=max(.13,.10+2.7*stone*stone+.54*contours);

    // Persistence is premultiplied by confidence. Missing observations
    // contribute zero. Steep ribs still shed snow even after a snowy spring.
    float shelter=(2.*light.b-1.)*w;
    float persistence=season.r-.5*season.g;
    float pockets=(stone-.5)*.52+bump.y*.37+(drift-.5)*.38+.08*(broad-.5);
    float support=level+.22*shelter+.25*persistence-.13*rough+.19*land.z;
    float dry=1.-smoothstep(.44,.66,level+.26*pockets);
    float bare=max(dry,1.-smoothstep(.65,.84,support+.69*pockets));
    bare=bare*natural+max(0.,-ledge.x);
    vec3 powder=incident*(.81+.27*drift+.14*grain+.18*(broad-.5)+.5*contours);
    powder*=.76+.22*brightness;
    vec3 hot=max(powder-.63,vec3(0.));
    powder=min(powder,vec3(.63))+.393*(1.-exp(-hot*2.53));
    vec3 color=mix(powder,crag,bare);
    float alpine=smoothstep(treeLine-110.,treeLine+210.,pos.y);
    float trees=biome.r*(1.-dry)*(1.-alpine)*natural;
    color=crowns(color,uv,trees,mix(.41,photo,local)+.36*contours+.13*(grain-.5),sky,sunlit);

    // Perennial snow/ice on the mountain uses the historical margin,
    // independent of both spring persistence and lake elevation.
    vec3 glacier=powder*mix(vec3(.58,.84,.99),vec3(.96,1.,1.),smoothstep(.27,.71,grain+.42*contours));
    color=mix(color,glacier,season.b*natural);

    // Shore distance is in metres (+ wet) regardless of camera depth,
    // lake level or view angle. Mips average only supported samples.
    vec2 lake=texture2D(shores,uv).rg;
    float shore=(255.*lake.r/max(.001,lake.g)-128.)*.5;
    float wet=smoothstep(-2.,2.,shore);
    float coast=lake.g*local;
    float water=mix(smoothstep(.22,.79,biome.g),wet,coast);
    float fresnel=pow(1.-clamp(view.y,0.,1.),4.);
    float frost=smoothstep(.42,.87,.78*drift+.22*grain+.49*(broad-.5)+.27*swell.x);
    vec3 ice=mix(vec3(.034,.167,.271),vec3(.34,.594,.69),frost+.12*grain);
    ice=mix(ice,vec3(.54,.74,.91),.46*fresnel+.11*grain);
    ice*=.34+.39*sky+.52*sunlit;
    float rim=(1.-smoothstep(0.,18.,abs(shore)))*coast;
    ice=mix(ice,powder,.87*rim+.10*frost);
    color=mix(color,powder,.73*rim*natural);
    return mix(color,ice,water*natural);
  }
`
