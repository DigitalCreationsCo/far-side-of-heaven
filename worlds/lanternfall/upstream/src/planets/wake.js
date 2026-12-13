import { random } from './layout.js';

// The inclined outskirts contain streamers of tiny, unresolved, drifting ice.
// They bridge the last individually lit mesh and the radial optical-depth field.
export function makeWake({THREE:T,quality,seed,sun}){
  const rand=random(seed^0x9f3cc6);
  const n=quality==='final'?148000:74000;
  const pos=new Float32Array(3*n), ice=new Float32Array(3*n);
  let i=0;
  while (i<n){
    const a=rand()*Math.PI*2;
    const range=3100*Math.pow(53,rand());
    const x=range*Math.cos(a), z=range*Math.sin(a);
    const band=.44*x+.89*z;
    const wake=Math.sin(.00131*band)+.74*Math.sin(.000923*band);
    if(.48+.22*wake+.21*Math.cos(.00653*band)<rand())continue;
    const w=(rand()+rand()+rand()+rand()-2);
    const flare=T.MathUtils.smoothstep(range,2600,55000);
    const y=.36*x-.09*z+range*flare*(.049+.044*Math.sin(a*3.71)+.011*wake)
                +w*(64+range*(.019+flare*rand()*.082));
    pos[3*i]=x;pos[3*i+1]=y;pos[3*i+2]=z;
    ice[3*i]=1.3+rand()**2*7.2;
    ice[3*i+1]=rand();
    ice[3*i+2]=w;
    ++i;
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('ice',new T.BufferAttribute(ice,3));
  const material=new T.ShaderMaterial({
    uniforms:{height:{value:1350},sun:{value:sun},t:{value:0}},
    transparent:true,depthWrite:false,
    vertexShader:/*glsl*/`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float height,t;
      uniform vec3 sun;
      attribute vec3 ice;
      varying vec3 light;
      varying float vis;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        float rad=ice.x*projectionMatrix[1][1]*height/max(1.,-mv.z);
        float mu=max(0.,dot(normalize(position-cameraPosition),sun));
        float refracted=pow(max(0.,sin(ice.z*35.+t*.73)),16.);
        vec3 tint=mix(vec3(.055,.149,.22),vec3(.69,.785,.82),ice.y);
        light=tint*(.61+.5*mu+.89*refracted);
        vis=clamp(rad*.75,.0,.78)*(1.-smoothstep(68000.,172000.,-mv.z));
        gl_PointSize=clamp(rad*1.22+.58,1.13,5.1);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:/*glsl*/`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying float vis;
      varying vec3 light;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 q=gl_PointCoord*2.-1.;
        float r=dot(q,q);
        gl_FragColor=vec4(light*(.78+.49*q.x-.25*q.y),vis*(1.-smoothstep(.23,1.,r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const object=new T.Points(geo,material);
  object.name='Fine ring ice';
  const dims=new T.Vector2();
  object.onBeforeRender=renderer=>{material.uniforms.height.value=renderer.getDrawingBufferSize(dims).y;};
  // The wake lies behind all of the chase effects.
  object.renderOrder=-9;
  return {object,update(t){material.uniforms.t.value=t>=41?t-48:t;}};
}
