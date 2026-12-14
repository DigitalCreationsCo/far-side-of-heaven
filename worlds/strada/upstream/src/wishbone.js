const kingpin=.098
const maxSwing=Math.asin(.025/kingpin)

// The carrier sits between the suspension arms and the spinning wheel.
// Store the permanent alignment separately so a collision or repair in a
// brake dive never bakes that frame's suspension travel into the hardpoint.
export function setupArm(wheel){
  wheel.rotation.order='YZX'
  const {x,z}=wheel.position
  wheel.userData.arm={side:Math.sign(x),x,z,camber:0,stroke:0,swing:0,dx:0,dz:0,tilt:0}
}

export function alignHub(wheel,x,z,camber){
  const arm=wheel.userData.arm
  if(arm){
    arm.x=x
    arm.z=z
    arm.camber=camber
    x+=arm.dx
    z+=arm.dz
    camber+=arm.tilt
  }
  wheel.position.x=x
  wheel.position.z=z
  wheel.rotation.z=camber
}

export function moveArm(wheel,pitch,roll,heave,contact){
  const {arm,rideOffset}=wheel.userData
  // Relative rise of the spindle into the arch. Ignore the first 3 mm
  // of compliance and stop at 66 mm of bump travel. At droop the wheel
  // relaxes back to its authored alignment.
  // Use the physical contact centres, which are 34 mm outboard of the
  // mesh pivots. A static load-only sample has no measured contact.
  const measured=Number.isFinite(contact?.z)&&Number.isFinite(contact.x)
  const up=measured?rideOffset-heave+pitch*contact.z-roll*contact.x:0
  const stroke=Math.min(.066,Math.max(0,up-.003))
  // The kingpin sits inboard of the wheel. Limit fore/aft spindle travel to
  // 25 mm at parking lock, leaving the full rack angle intact.
  const swing=measured&&contact.z<0?Math.max(-maxSwing,Math.min(maxSwing,wheel.rotation.y)):0
  if(arm.stroke===stroke&&arm.swing===swing)return
  arm.stroke=stroke
  arm.swing=swing
  const {side}=arm
  // Second-order arc of a 280 mm lower link inclined about 8 degrees.
  // A shorter upper link inclines the tyre into the arch at full bump.
  arm.dx=-side*(stroke*(.14+stroke*1.785)+kingpin*(1-Math.cos(swing)))
  arm.dz=-side*kingpin*Math.sin(swing)
  arm.tilt=side*Math.min(.052,stroke*1.35)
  alignHub(wheel,arm.x,arm.z,arm.camber)
}
