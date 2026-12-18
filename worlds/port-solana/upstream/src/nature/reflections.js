import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Save a half-size HDR image with linear depth in A after temporal resolve.
// Sampling the live scene's depth while drawing the ocean is a feedback loop.
export function reflections(game) {
  const history={value:null},prevVP={value:new T.Matrix4()},useTrace={value:0};
  const values={history,prevVP,useTrace};
  if(!game.render.composer?.addPass||game.params.reflections==='0')return values;
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  target.texture.generateMipmaps=true;
  target.texture.minFilter=T.LinearMipMapLinearFilter;
  const material=new T.ShaderMaterial({
    uniforms:{colorTex:{value:null},zTex:{value:null},planes:{value:new T.Vector2()}},
    depthTest:false,depthWrite:false,toneMapped:false,blending:T.NoBlending,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st;
      uniform sampler2D colorTex,zTex;
      uniform vec2 planes;
      void main() {
        float d=texture2D(zTex,st).x;
        float z=planes.x*planes.y/(planes.y-d*(planes.y-planes.x));
        gl_FragColor=vec4(texture2D(colorTex,st).rgb,z);
      }`,
  });
  const quad=new FullScreenQuad(material);
  const last=new T.Vector3(Infinity,0,0);
  game.render.onRestore?.(()=>{
    history.value=null;useTrace.value=0;last.set(Infinity,0,0);
  });
  game.render.composer.addPass(({renderer,input,depth})=>{
    const camera=game.camera,p=camera.position;
    useTrace.value=0;
    if(!depth||game.render.quality==='low'||p.y>230||p.x>1350)return;
    target.setSize(Math.ceil(input.width*.5),Math.ceil(input.height*.5));
    material.uniforms.colorTex.value=input.texture;
    material.uniforms.zTex.value=depth;
    material.uniforms.planes.value.set(camera.near,camera.far);
    renderer.setRenderTarget(target);quad.render(renderer);
    prevVP.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    history.value=target.texture;
    useTrace.value=last.distanceToSquared(p)<900?1:0;
    last.copy(p);
  });
  return values;
}

export const trace=`
uniform sampler2D history;
uniform mat4 prevVP;
uniform float useTrace;
// Reflected ray in homogeneous clip space. Logarithmic march then bisection
// near a crossing. Reject depths in front of the origin or off the viewport.
// Integrate reflected radiance over the wavelet footprint. Depth stays at
// level zero for ray traversal. Reject samples crossing a gap to another
// surface so a narrow hull stripe cannot turn into isolated bright pixels.
vec3 reflectedFootprint(vec2 uv,vec4 center,float radius) {
  vec2 stepUv=vec2(.78,1.22)*radius/vec2(textureSize(history,0));
  float tolerance=.63+.031*center.a;
  float mip=clamp(log2(radius)-.45,0.,2.4);
  vec3 rgb=mix(center.rgb,textureLod(history,uv,mip).rgb,.82);
  float total=1.;
  for(int i=0;i<6;i++) {
    float a=float(i)*2.399963;
    vec2 delta=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/6.);
    vec4 shell=textureLod(history,uv+stepUv*delta,mip);
    float weight=1.-smoothstep(.3*tolerance,tolerance,abs(shell.a-center.a));
    rgb+=shell.rgb*weight;total+=weight;
  }
  return rgb/total;
}
vec3 harbor(vec3 from,vec3 R,vec3 env,float dist,float rough) {
  vec4 start=prevVP*vec4(from+vec3(0.,.057,0.),1.);
  vec4 along=prevVP*vec4(R,0.);
  float stepM=clamp(.027*dist,.31,8.);
  float t=stepM;
  float last=0.;
  for(int i=0;i<14;i++) {
    vec4 clip=start+along*t;
    vec2 uv=clip.xy/max(.01,clip.w)*.5+.5;
    if(clip.w<.05||any(greaterThan(abs(uv-.5),vec2(.499))))break;
    float z=textureLod(history,uv,0.).a;
    if(z<clip.w && z>start.w-.14) {
      for(int j=0;j<4;j++){
        float m=(last+t)*.5;
        vec4 mid=start+along*m;
        vec2 v=mid.xy/mid.w*.5+.5;
        if(textureLod(history,v,0.).a<mid.w)t=m;else last=m;
      }
      clip=start+along*t;
      uv=clip.xy/clip.w*.5+.5;
      vec4 tap=textureLod(history,uv,0.);
      float confidence=(1.-smoothstep(.42,.5,max(abs(uv.x-.5),abs(uv.y-.5))))*
        (1.-smoothstep(1.5,4.+.2*t,abs(tap.a-clip.w)));
      confidence*=smoothstep(.04,.34,t*R.y);
      float footprint=clamp(.71+rough*(2.1+.167*t+.064*dist),.71,7.8);
      vec3 filtered=reflectedFootprint(uv,tap,footprint);
      float worldY=mix(cameraPosition.y,from.y+R.y*t,tap.a/clip.w);
      confidence*=smoothstep(.027,.31,worldY-from.y);
      return mix(env,filtered*.86,confidence);
    }
    last=t;t=t*1.59+stepM;
    if(t>900.)break;
  }
  return env;
}`;
