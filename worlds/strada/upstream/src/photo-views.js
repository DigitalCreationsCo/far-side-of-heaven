import {clamp} from './route.js'

// Coordinates in the sprung cabin's frame. Measures are metres. The three
// steering columns and instrument cowls don't share a height or inclination.
const wheel=[
  [-.339,1.076,.177,.331,.017,36.8],
  [-.339,1.053,.195,.352,.018,36],
  [-.342,1.051,.15,.332,.018,34]
]
const exterior=[
  {azimuth:0,pitch:.286,height:.81,radius:5.7,fov:38},
  {azimuth:-.687,pitch:.209,height:.61,radius:6.14,fov:31},
  {azimuth:2.566,pitch:.175,height:.618,radius:6.293,fov:29}
]
export const interiorFirst=exterior.length
export const photoLabels=['Chase','Three-quarter','Nose','Driver','Passenger','Steering wheel','Centre console']
export const photoCount=photoLabels.length

// Keep optical settings between positions but rebuild the pose so the
// interior near plane, drag limits and eye never leak onto an outside shot.
export function photoView(index,model,from){
  const optics={aperture:from?.aperture||0,focus:from?.focus||0}
  if(index<interiorFirst)return {...exterior[index],...optics,focus:optics.focus>1?0:optics.focus}
  const seat=index-interiorFirst
  const [x,y,z,pitch,azimuth,fov]=seat===0?[-.336,1.105,.219,.146,.094,57.4]:
    seat===1?[.292,1.099,.267,.394,-.602,61]:
    seat===3?[-.274,1.012,.284,.584,.469,43.5]:wheel[model]||wheel[0]
  if(seat===3&&optics.focus===0)optics.focus=3
  return {...optics,seat:seat+1,x,y,z,pitch,azimuth,fov}
}

// The lens may pan across the windscreen, side mirrors and both doors.
// Stay inside the modelled headliner and above the footwell.
export function limitView(orbit){
  if(!orbit.seat)return
  if(orbit.seat===4){
    orbit.azimuth=clamp(orbit.azimuth,.143,1.044)
    orbit.pitch=clamp(orbit.pitch,.182,.797)
    return
  }
  const side=orbit.seat===2
  orbit.azimuth=clamp(orbit.azimuth,side?-1.137:-.855,side?.863:1.168)
  orbit.pitch=clamp(orbit.pitch,-.079,.535)
}

export function seatCamera(cam,root,orbit){
  cam.near=.038
  cam.fov=clamp(orbit.fov*Math.min(1.43,Math.max(1,1.327/cam.aspect)),18,77)
  cam.position.set(orbit.x,orbit.y,orbit.z).applyQuaternion(root.quaternion).add(root.position)
  cam.rotation.set(-orbit.pitch,-orbit.azimuth,0,'YXZ')
  cam.quaternion.premultiply(root.quaternion)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}
