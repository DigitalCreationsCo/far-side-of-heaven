import { abs, clamp, dot, exp, float, fract, max, mix, pow, smoothstep, sqrt, step, uv, vec3 } from 'three/tsl'

// Relative optical thickness of the plant tissue. The four squares in the
// grass atlas hold ivy, broad leaves, ferns and clumps of individual blades.
export function leafThicknessTSL(finish:string, sampledDiffuseColor:any){
  switch(finish){
    case 'groundcover':{
      const mapUv=uv()
      const local=fract(mapUv.mul(2))
      const rib=smoothstep(.005,.026,abs(local.x.sub(.5))).oneMinus()
      const grass=step(.5,mapUv.x).mul(step(mapUv.y,.5))
      const tip=smoothstep(.04,.93,local.y)
      const veins=smoothstep(.66,.93,sampledDiffuseColor.r)
      const blade=mix(float(1.28),float(.32),tip)
      const leaf=float(.98).sub(tip.mul(.34)).sub(abs(local.x.sub(.5)).mul(.35)).add(rib.mul(.64)).add(veins.mul(.34))
      return mix(leaf,blade,grass)
    }
    case 'crown':{
      // Stems painted into the branch textures absorb the transmitted light.
      const twig=smoothstep(-.005,.04,sampledDiffuseColor.g.sub(sampledDiffuseColor.r)).oneMinus()
      return float(1.04).sub(smoothstep(.04,.45,sampledDiffuseColor.g).mul(.51)).add(twig.mul(4))
    }
    case 'riverGrass':return mix(float(1.48),float(.49),uv().y)
    case 'pond':return uv().x
    case 'windfall':return float(.86)
    default:return null
  }
}

export function leafOpticalTSL(diffuseRGB:any, thickness:any){
  const pigment=clamp(diffuseRGB,0,1)
  const scatter=mix(pigment,sqrt(pigment),.54)
  const opticalDepth=vec3(.82,.73,1.95).mul(thickness)
  const transmission=scatter.mul(exp(opticalDepth.negate()))
  return {opticalDepth,transmission}
}

export function leafDirectScatterTSL(normalView:any, viewDir:any, lightDirection:any, lightColor:any, transmission:any, opticalDepth:any){
  const back=dot(normalView,lightDirection).negate()
  const wrap=max(0,back.add(.24).div(1.24))
  const alignment=dot(viewDir,lightDirection).negate()
  // Henyey-Greenstein forward scattering mixed with diffuse transport.
  const g=.52
  const phase=float(1-g*g).mul(pow(max(.01,float(1+g*g).sub(alignment.mul(2*g))),-1.5))
  const path=float(.42).mul(float(1).sub(abs(back)))
  const filtered=transmission.mul(exp(opticalDepth.mul(path).negate()))
  return lightColor.mul(1/Math.PI).mul(filtered).mul(wrap).mul(float(.63).add(phase.mul(.33)))
}
