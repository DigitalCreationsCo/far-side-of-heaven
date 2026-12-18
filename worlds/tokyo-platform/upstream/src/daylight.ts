import * as T from 'three'
import { asin, atan, clamp, float, renderGroup, smoothstep, texture, uniform, vec2 } from 'three/tsl'

export const sunDir = new T.Vector3(.55,.245,-.8).normalize()
export const solarPower = new T.Color(15.8,9.18,4.77)
// The summer sun sits high behind the viewer's right shoulder. Keep its
// direction identical in the HDR sky, probe bake, shadows and water.
export const summerSun = new T.Vector3(.729,1,.534).normalize()
export const summerPower = new T.Color(9.6,9.26,8.12)
export const cells = new T.Vector3(32,12,224)
export const origin = new T.Vector3(-7.75,-.75,-55.75)
export const pitch = .5
export const trainLength = 240
export const trainSpeed = 14.85
export const nose = uniform(-180).setGroup(renderGroup)

// Align the solar disc with the key light, preserving the panorama's horizon.
export const skyGLSL=/*glsl*/`
  uniform sampler2D panorama;
  uniform vec3 sunDir;
  vec3 skyRadiance(vec3 ray) {
    float elev = asin(clamp(ray.y,-1.,1.));
    float azi = atan(ray.z,ray.x)-atan(sunDir.z,sunDir.x);
    #ifdef SUMMER
    return textureLod(panorama,vec2(.595+azi*.15915494,.5+elev*.31830989),0.).rgb;
    #else
    float sunHeight = asin(sunDir.y);
    float tilt = (sunHeight-.0399)*(1.-smoothstep(sunHeight,1.55,elev));
    vec2 uv = vec2(.60034+azi*.15915494,.5+(elev-tilt)*.31830989);
    return textureLod(panorama,uv,0.).rgb;
    #endif
  }
`

export function skyRadianceTSL(panorama:T.Texture, sun:T.Vector3, ray:any, summer:boolean) {
  const elev=asin(clamp(ray.y,-1,1))
  const azi=atan(ray.z,ray.x).sub(Math.atan2(sun.z,sun.x))
  const lod0=float(0)
  if(summer) {
    const uv=vec2(azi.mul(.15915494).add(.595),elev.mul(.31830989).add(.5))
    return texture(panorama,uv).level(lod0).rgb
  }
  const sunHeight=Math.asin(sun.y)
  const tilt=float(sunHeight-.0399).mul(smoothstep(sunHeight,1.55,elev).oneMinus())
  const uv=vec2(azi.mul(.15915494).add(.60034),elev.sub(tilt).mul(.31830989).add(.5))
  return texture(panorama,uv).level(lod0).rgb
}
