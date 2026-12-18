import * as T from 'three';
import {cloudSampling} from '../env/clouds.js';

// Sample the atmospheric renderer's live transmittance in exactly the same
// direction as the light. No second cloud simulation or depth attachment.
export function skyScattering(g,sky,source){
  const atlas=g.scene.children.find(m=>m.material?.uniforms?.cloudField)?.material.uniforms.cloudField;
  const uniforms={star:{value:source}};
  if(atlas)uniforms.cloudField=atlas;
  const scattering=new T.ShaderMaterial({uniforms,
    vertexShader:`varying vec3 ray;
      void main(){
        vec4 pos=modelMatrix*vec4(position,1.);
        ray=pos.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*pos;
      }`,
    fragmentShader:(atlas?cloudSampling:'')+`
      varying vec3 ray; uniform vec4 star;
      void main(){
        if(!gl_FrontFacing)discard;
        vec3 d=normalize(ray);
        vec3 target=star.xyz-cameraPosition;
        float radius=length(cross(d,target))*.001;
        float halo=(.091*exp(-radius*radius*1.71)+.23*exp(-radius*radius*5.7));
        float cloud=`+(atlas?'1.-cloudAt(d).a':'0.')+`;
        vec3 col=vec3(.26,.69,1.34)*halo*(.27+3.31*cloud);
        gl_FragColor=vec4(col,star.w*(1.-smoothstep(1.18,1.67,radius)));
      }`});
  const envelope=new T.Mesh(new T.SphereGeometry(3.26,39,23),g.render.holo(scattering,{intensity:3,haze:.076,rim:.04,order:2}));
  envelope.name='Meridian / cloud scattering';sky.add(envelope);
  sky.userData.sharedClouds=!!atlas;
}
export function radiantSources(g){
  // WebGL keys every lit shader by point-light count, including inactive
  // slots. Allocate during engine warm-up so the first ground seal cannot
  // trigger a scene-wide recompile. Up to four concurrent character lights
  // (two heels, a local projection and the sky), a vehicle beacon and VFX.
  g.render.lights?.reserve?.(false,6);
  const heelLights=[null,null];
  let tower=null;
  return function updateSources(api){
    if(!g.render.lights?.acquireDynamic)return;
    const sky=api.avatar.sky;
    if(sky.visible){
      tower??=g.render.lights.acquireDynamic(()=>4,'point');
      if(tower){
        const light=tower.light;
        light.position.copy(sky.position);
        light.position.x+=123;light.position.y-=369;light.position.z-=112;
        light.intensity=5.38e6*api.avatar.skyLight.w;
        light.color.setRGB(.231,.617,1);light.distance=2980;
      }
    }else if(tower){tower.release();tower=null;}
    let pick=null,best=11**2;
    for(const c of api.peds){
      if(!c.body.warden||!c.object.visible||!c.rig.mesh.parent||c.vehicle||!c.alive)continue;
      const d=c.position.distanceToSquared(g.camera.position);
      if(d<best){best=d;pick=c;}
    }
    for(let i=0;i<2;i++){
      if(!pick){heelLights[i]?.release();heelLights[i]=null;continue;}
      const lease=heelLights[i]??=g.render.lights.acquireDynamic(()=>2,'point');
      if(!lease)continue;
      const light=lease.light,foot=pick.rig.map[i?'foot1':'foot-1'];
      light.position.set(0,-.045,-.071);foot.localToWorld(light.position);
      light.position.y=Math.max(pick.position.y+.088,light.position.y);
      light.color.setRGB(1,.516,.162);
      light.intensity=(.171+.016*Math.cos(5*pick.clock))*(1-pick.viewFade)*(1-T.MathUtils.smoothstep(best,7**2,11**2));
      light.distance=.846;
    }
  };
}
