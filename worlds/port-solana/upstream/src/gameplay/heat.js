import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {clamp} from './common.js';

// Refract only the shimmering air above a live source. The shared depth
// texture keeps cars and pedestrians between the camera and the plume sharp.
export function heatPass(game,fires){
  const composer=game.render?.composer;
  if(!composer?.addPass||!composer.depthTexture||game.render.quality==='low')return;
  const output=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  output.texture.name='Wreck convection';
  const fields=Array.from({length:3},()=>new T.Vector4());
  const u={image:{value:null},depth:{value:null},clock:game.uniforms.uTime,lens:{value:new T.Vector2()},
    aspect:{value:1},count:{value:0},fields:{value:fields}};
  const quad=new FullScreenQuad(new T.ShaderMaterial({
    uniforms:u,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D image,depth;
      uniform float clock,aspect;
      uniform int count;
      uniform vec4 fields[3];
      uniform vec2 lens;
      varying vec2 vUv;
      void main(){
        vec2 uv=vUv;
        for(int i=0;i<3;i++){
          if(i>=count)break;
          vec4 h=fields[i];
          vec2 q=(uv-h.xy)*vec2(aspect,.65)/h.z;
          float r=dot(q,q);
          if(r>=1.)continue;
          float d=texture2D(depth,uv).r;
          float z=lens.x*lens.y/(lens.y-d*(lens.y-lens.x));
          float t=q.y*18.-clock*9.;
          float dr=sin(q.x*26.+sin(t*1.06)*2.+clock*3.);
          vec2 flow=vec2(sin(t+dr*2.6)+sin(t*2.6+q.x*24.)*.38,dr*.5);
          uv+=flow*vec2(1./aspect,1.)*min(.0031,h.z*.017)
            *(1.-smoothstep(.09,1.,r))*smoothstep(-.6,.34,z-h.w);
        }
        gl_FragColor=texture2D(image,uv);
      }`
  }));
  const p=new T.Vector3();
  composer.addPass(({renderer,input,depth})=>{
    if(!fires.length)return;
    const cam=game.camera;
    let n=0;
    for(const f of fires){
      if(!f.heat||!f.source)continue;
      p.copy(f.source);p.y+=1.88*f.scale;p.applyMatrix4(cam.matrixWorldInverse);
      const dist=-p.z;if(dist<.5||dist>63)continue;
      p.applyMatrix4(cam.projectionMatrix);
      if(Math.abs(p.x)>1.56||Math.abs(p.y)>1.8)continue;
      const radius=clamp(.7*cam.projectionMatrix.elements[5]*f.scale/dist,.009,.42);
      fields[n++].set(p.x*.5+.5,p.y*.5+.5,radius*f.heat,dist);
      if(n===3)break;
    }
    if(!n)return;
    u.count.value=n;u.image.value=input.texture;u.depth.value=depth;
    u.lens.value.set(cam.near,cam.far);u.aspect.value=input.width/input.height;
    output.setSize(input.width,input.height);
    const prev=renderer.getRenderTarget();
    try{renderer.setRenderTarget(output);quad.render(renderer)}
    finally{renderer.setRenderTarget(prev)}
    return output;
  });
}
