import * as THREE from 'three';
import {evaluate} from '../film/flight.js';

// The film exposes at discrete instants. Integrate very small glints along the
// projected velocity within each tap so an unresolved source leaves one line.
// The independent camera gets no synthetic camera motion.
export function makeShutter(){
  const eye=new THREE.PerspectiveCamera();
  const step={value:0}, future={value:new THREE.Matrix4()};
  const uniforms={tapStep:step,tapView:future};
  function set(t,camera,delta){
    step.value=0;
    future.value.identity();
    if(!camera || !delta)return;
    const pose=evaluate(t).camera;
    if(pose.pos.distanceToSquared(camera.position)>.0025 || Math.abs(pose.fov-camera.fov)>.06)return;
    const next=evaluate(t+delta).camera;
    eye.position.copy(next.pos);eye.up.copy(next.up);eye.lookAt(next.target);
    eye.fov=next.fov;eye.aspect=camera.aspect;
    eye.updateMatrixWorld();eye.updateProjectionMatrix();
    future.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    step.value=delta;
  }
  return {uniforms,set};
}
export const velocityGLSL=`
  uniform float tapStep;
  uniform mat4 tapView;
  vec2 displacement(vec3 world,vec3 velocity,vec3 view){
    if(tapStep==0.||view.z>-.05)return vec2(0.);
    vec4 sampleAt=tapView*vec4(world+tapStep*velocity,1.);
    if(sampleAt.w<=.02)return vec2(0.);
    vec2 focal=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    return sampleAt.xy*(-view.z/sampleAt.w)/focal-view.xy;
  }
  vec2 integrateSpot(vec2 pt,float radius,vec2 delta,out float gain){
    float len=length(delta);
    float extension=length(vec2(radius,len*1.32));
    gain=radius/extension;
    vec2 unit=len>.00001?delta/len:vec2(1,0);
    return unit*pt.x*extension+vec2(-unit.y,unit.x)*pt.y*radius;
  }
`;
