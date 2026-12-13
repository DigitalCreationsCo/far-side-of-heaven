import * as THREE from 'three';
import { randomStream } from '../procedural.js';
import { pathX, terrainY, trailWidth } from './trail.js';

// The adults stay near damp understory and stream margins. Each has its own
// flight path and flash interval, anchored in the forest as the observer walks.
export function buildFireflies(scene) {
  const random=randomStream(302887),positions=[],rhythms=[];
  for(const [s,side] of [[3,-1],[9,1],[19,-1],[31,1],[43,-1],[55,1],[66,-1],[77,1],[88,-1],[94,1]]){
    const population=4+Math.floor(random()*5);
    for(let i=0;i<population;i++){
      const along=s+(random()-.5)*5.1;
      const x=pathX(along)+side*(trailWidth(along)-.24+random()*2.1),z=-along;
      positions.push(x,terrainY(x,z)+.50+1.25*random(),z);
      rhythms.push(random()*6.283,2.85+3.05*random(),random(),.66+.34*random());
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('rhythm',new THREE.Float32BufferAttribute(rhythms,4));
  geometry.computeBoundingSphere();geometry.boundingSphere.radius+=1;
  const uniforms={seconds:{value:0},night:{value:0},heightPx:{value:640}};
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthTest:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 rhythm;
      uniform float seconds,night,heightPx;
      varying float strength,warmth;
      void main(){
        float t=seconds*(.64+.28*rhythm.z)+rhythm.x;
        vec3 flight=vec3(.39*sin(t*.81)+.16*sin(t*1.91),.20*sin(t*1.22)+.09*cos(t*2.1),
                         .41*cos(t*.66)+.12*cos(t*1.75));
        vec4 eye=modelViewMatrix*vec4(position+flight,1.);
        gl_Position=projectionMatrix*eye;
        float phase=fract(seconds/rhythm.y+rhythm.z+.019*sin(t*.49));
        float flash=smoothstep(.014,.046,phase)*(1.-smoothstep(.053,.17,phase));
        float second=smoothstep(.205,.230,phase)*(1.-smoothstep(.236,.296,phase));
        strength=(flash+.45*second*step(.56,rhythm.z))*rhythm.w*night
          *(1.-smoothstep(5.,18.,-eye.z))*smoothstep(.08,.4,-eye.z);
        gl_PointSize=clamp(1.85+heightPx*.020/max(.42,-eye.z),2.,12.);
        warmth=rhythm.z;
      }`,
    fragmentShader:`
      varying float strength,warmth;
      void main(){
        vec2 p=gl_PointCoord-.5;float r2=dot(p,p);
        float glow=(exp(-r2*66.)+.052*exp(-r2*13.))*strength;
        if(glow<.002)discard;
        gl_FragColor=vec4(mix(vec3(.69,.90,.13),vec3(1.18,.89,.16),warmth),glow);
      }`,
  });
  const insects=new THREE.Points(geometry,material);
  insects.name='Fireflies along the damp banks';insects.renderOrder=3;insects.visible=false;scene.add(insects);
  return (seconds,night,height)=>{
    insects.visible=night>.20;
    uniforms.night.value=THREE.MathUtils.smoothstep(night,.20,.94);
    uniforms.seconds.value=seconds;uniforms.heightPx.value=height;
  };
}
