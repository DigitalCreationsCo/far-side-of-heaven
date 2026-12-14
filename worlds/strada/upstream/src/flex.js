import {roadPoint} from './route.js'

// The STR1 wheel radius is the loaded rolling radius. The two dimensions
// below are the lip of the forging in coachwork.py and the free tread above
// that rolling radius at one quarter weight. The taller Strale sidewall
// yields more than the Falco's. Parked axle shares match chassis.setup.
const casings=[
  {lip:.268,stroke:.0076,front:.421},
  {lip:.279,stroke:.0068,front:.438},
  {lip:.227,stroke:.0089,front:.484}
]

const casingShader=/*glsl*/`
uniform vec4 tyrePatch,tyreSpindle,tyreGround;
uniform vec3 tyreUp,tyreProfile;
void flexCasing(inout vec3 p,inout vec3 n){
  // Rubber plus the raised tread sipes and sidewall type. Neither a body
  // insert nor a caliper shares the translated origin of a wheel mesh.
  if(finish.x!=6. && finish.x!=3.)return;
  float radius=tyreProfile.x,lip=tyreProfile.y;
  float rr=dot(p.yz,p.yz);
  if(rr<=lip*lip || rr>radius*radius+.0002 || abs(p.x)>.17)return;
  vec3 hub=modelMatrix[3].xyz-playerPos;
  float side=dot(hub,vec3(-playerDir.z,0.,playerDir.x));
  if(abs(side)<.55)return;
  bool front=dot(hub,playerDir)>0.;
  int i=(front?0:2)+(side>0.?1:0);
  // Use the final wheel matrix. A collision can bend the upright after
  // the suspension pose, but before this frame is drawn. Divide through
  // by radial scale to work in the canonical rear-wheel coordinates.
  float invScale=front?tyreProfile.z:1.;
  vec3 down=-(tyreUp*mat3(modelMatrix))*invScale;
  float stroke=tyrePatch[i];
  float invR=inversesqrt(rr);
  vec3 radial=vec3(0.,p.yz*invR);
  float slope=dot(radial,down);
  if(slope<=.54 || stroke<=0.)return;

  // Work in the wheel's rotating frame. The lower sector expands to the
  // free radius and then flattens against the road with a rounded edge.
  // All tread channels receive the same shift, preserving their depth.
  float r=rr*invR;
  float u=clamp((slope-.54)*2.5,0.,1.);
  float sector=u*u*(3.-2.*u);
  float ds=15.*u*(1.-u);
  float rise=abs(down.x)>.0001?max(0.,dot(hub,tyreUp)-tyreSpindle[i])*invScale:0.;
  float sag=radius*(1.-slope)-down.x*p.x+rise;
  float t=clamp(.5+(sag-stroke)*1.25/stroke,0.,1.);
  float base=tyreGround[i]*invScale*smoothstep(0.,.0016,stroke);
  float drop=base+mix(sag,stroke,t)-.4*stroke*t*(1.-t);
  float span=radius-.010-lip;
  float wall=min(1.,(r-lip)/span);
  float dw=wall>=1.?0.:1./span;

  // The bulge peaks between the shoulder and bead. Keep that band flat
  // across the moulded letters, fading to zero at both rigid boundaries.
  float a=(r-lip)/.021,b=(radius-.010-r)/.026;
  float w=clamp(min(a,b),0.,1.);
  float bell=w*w*(3.-2.*w);
  float db=6.*w*(1.-w)*(a<b?1./.021:-1./.026);
  float amp=sign(p.x)*.67*stroke;
  vec3 lift=vec3(0.,down.yz/dot(down.yz,down.yz));
  p.x+=amp*bell*sector*sector;
  p+=lift*(drop*wall*sector);

  // Analytic inverse transpose of the two displacements (axial bulge
  // and vertical contact). The tread normal follows the road even when
  // the suspension is bent. Leave the original grain coordinates alone.
  vec3 gradSlope=vec3(0.,(down.yz-slope*radial.yz)*invR);
  vec3 gx=amp*sector*(sector*db*radial+2.*bell*ds*gradSlope);
  vec3 gy=drop*(sector*dw*radial+wall*ds*gradSlope)
          -(1.-t)*wall*sector*(vec3(down.x,0.,0.)+radius*gradSlope);
  float j=dot(gx,lift),k=gy.x,l=1.+dot(gy,lift),h=dot(n,lift);
  vec3 corrected=(l-j*k)*n-gx*(l*n.x-k*h)-gy*(h-j*n.x);
  // motor.js uses the model matrix for normals. Compensate its unequal
  // front wheel scales smoothly as the contact patch forms.
  corrected.x*=mix(1.,1./(invScale*invScale),wall*sector);
  n=corrected*inversesqrt(dot(corrected,corrected))*length(n);
}
`

function wheelShader(source){
  // Insert after the undeformed texture coordinates and before the existing
  // wing hook, world coordinates and clip projection. Keep one shared draw
  // material and the original indexed geometry for all four wheels.
  const face=/vFace\s*=\s*normal\s*;/.exec(source)
  if(!face)return
  const start=face.index+face[0].length
  const head=source.slice(0,start).replace(/void\s+main\s*\(\s*\)\s*\{/,m=>casingShader+m)
  const tail=source.slice(start).replace(/\bposition\b/g,'tyrePoint').replace(/\bnormal\b/g,'tyreNormal')
  return head+`
  vec3 tyrePoint=position,tyreNormal=normal;
  flexCasing(tyrePoint,tyreNormal);`+tail
}

// road.js linearly interpolates the crown between the four lateral cuts
// on each side. The deck can be a centimetre higher under an inside tyre
// than the outside one, even when the chassis is banked with the road.
// The nominal 9 mm gap is the placement offset in renderer.updateCar.
function floorAt(w,origin,up,travel,point){
  if(!w||!Number.isFinite(w.d)||!Number.isFinite(w.l))return .009
  const x=Math.min(Math.abs(w.l),4.585)
  const a=x<2.36?0:x<3.96?2.36:3.96
  const b=x<2.36?2.36:x<3.96?3.96:4.585
  roadPoint(w.d,w.l,-.00117*(x*(a+b)-a*b),point).sub(origin)
  // Ignore contact data from before a teleport. Limit casing travel
  // when a projecting verge or a sideways slide puts a wheel off deck.
  if(point.lengthSq()>9)return .009
  const h=travel-(point.x*up[0]+point.y*up[1]+point.z*up[2])
  return Math.max(-.003,Math.min(.018,h))
}

export function attachFlex(car){
  const {data,material,rims}=car
  if(data.lite||!casings[data.id])return
  if(car.updateFlex)return car.updateFlex
  const source=wheelShader(material.vertexShader)
  if(!source)return
  const {lip,stroke,front}=casings[data.id]
  const point=car.position.clone(),ground=new Float32Array(4)
  const patch=new Float32Array(4),spindle=new Float32Array(4),up=new Float32Array(3)
  material.vertexShader=source
  material.uniforms.tyreProfile={value:new Float32Array([data.radius,lip,data.radius/data.frontRadius])}
  material.uniforms.tyrePatch={value:patch}
  material.uniforms.tyreSpindle={value:spindle}
  material.uniforms.tyreGround={value:ground}
  material.uniforms.tyreUp={value:up}
  function updateFlex(ride){
    const wheels=ride?.wheels
    // The chassis follows the road grade and bank. Its local Y axis is
    // independent of the damped pitch, roll and heave of the body.
    const q=car.quaternion
    up[0]=2*(q.x*q.y-q.w*q.z)
    up[1]=1-2*(q.x*q.x+q.z*q.z)
    up[2]=2*(q.y*q.z+q.w*q.x)
    // Reset and garage views have no load measurements yet.
    const active=wheels?.length===4&&wheels[0].load+wheels[1].load+wheels[2].load+wheels[3].load>0
    for(let i=0;i<4;i++){
      const {userData}=rims[(i+2)%4]
      const load=active?Math.max(0,Math.min(.65,wheels[i].load)):(i<2?front:1-front)*.5
      // The pneumatic spring stiffens as the contact area increases.
      // wheel.load is a fraction of the total normal force.
      patch[i]=stroke*6*load/(1+2*load)
      spindle[i]=userData.radius+userData.rideOffset
      // Include a quarter millimetre for the crown on the tread lands.
      ground[i]=floorAt(active&&wheels[i],car.position,up,userData.rideOffset,point)+.00025
    }
  }
  updateFlex()
  return updateFlex
}
