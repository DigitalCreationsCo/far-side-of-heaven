import * as T from 'three';
import {prepare,primeComposite} from './common.js';

const tau=2*Math.PI;
// The projected perimeter is a district warning. Flight navigation and
// violations use only the individual closed edges and their luminous gates.
export function districtField(game,centre,time,walls){
  const amount={value:0},rise={value:0};
  const sheet=prepare(game,new T.ShaderMaterial({
    uniforms:{time,rise},side:T.DoubleSide,forceSinglePass:true,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float time,rise;
      varying vec2 st;
      float rail(float x,float n){return exp(-abs(x)*n);}
      void main(){
        float u=st.x*32.,v=st.y;
        float d=abs(fract(u+.5)-.5);
        float rim=rail(v-.98,190.)+.77*rail(v-.923,470.)+rail(v-.035,113.);
        float gradient=.61*pow(v,4.)+.22*pow(1.-v,6.);
        float flow=fract(v*.85-time*.17+.089*sin(6.283*u));
        float shaft=rail(d,72.)*(.53+.88*flow);
        float scans=.5+.5*cos(v*398.-time*14.+u*.392699);
        float ripple=rail(fract(v*3.8-time*.39+floor(u)*.125)-.5,12.);
        float wave=.81+.19*sin(u*1.570796-time*2.);
        float trace=rail(d-.078,196.)*step(.37,v);
        float pilot=rail(v-.964,72.)*step(fract(u*8.),.54);
        float field=(.058+gradient*.376+scans*.039+ripple*.069+.07*rail(d,6.))*wave;
        vec3 c=vec3(1.42,.38,.027)*field+vec3(6.31,1.64,.067)*(rim+.42*pilot+.81*shaft+.14*trace);
        gl_FragColor=vec4(c,rise);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  const close=new T.CylinderGeometry(1,1,1,96,1,true),far=new T.CylinderGeometry(1,1,1,32,1,true);
  const ring=new T.Mesh(close,sheet);
  ring.name='Meridian perimeter curtain';ring.visible=false;game.scene.add(ring);
  // Emitters at each junction stay screen-legible as their physical
  // lamphouses get smaller than a pixel. A smooth halo surrounds the die.
  const geometry=new T.BufferGeometry(),data=new T.BufferAttribute(new Float32Array(241*3),3);
  data.setUsage(T.DynamicDrawUsage);geometry.setAttribute('position',data);
  const lamps=new T.Points(geometry,prepare(game,new T.ShaderMaterial({
    uniforms:{time,rise},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float time,rise;varying float intensity;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        intensity=rise*(.68+.32*cos(time*3.56+position.y*.29+position.x*.048));
        gl_PointSize=clamp(5100./max(1.,-p.z),6.,37.);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying float intensity;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float g=exp(-7.*r*r);
        vec3 v=vec3(15.,6.7,1.18)*exp(-73.*r*r)+vec3(1.43,.342,.021)*g;
        gl_FragColor=vec4(v,intensity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })));
  lamps.frustumCulled=false;lamps.visible=false;lamps.name='Observer navigation beacons';
  game.scene.add(lamps);
  const mast=new T.InstancedMesh(new T.BoxGeometry(1,1,1),
    new T.MeshBasicMaterial({color:new T.Color(6.7,1.74,.084)}),32);
  mast.frustumCulled=false;mast.visible=false;mast.name='Projected Meridian pylons';game.scene.add(mast);
  const matrix=new T.Matrix4();

  // Reconstruct the lit point from the standard-depth buffer. Project amber
  // spill onto actual streets, façades and hulls without another light slot.
  const composer=game.render?.composer;
  if(composer?.depthTexture&&composer.addPass){
    const u={surface:{value:null},centre:{value:centre},time,amount,
      originA:{value:walls[0].position},originB:{value:walls[1].position},
      eye:{value:game.camera.matrixWorld},lens:{value:new T.Vector4()}};
    const shader=new T.ShaderMaterial({
      uniforms:u,transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false,
      vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`
        uniform sampler2D surface;
        uniform float amount,time;uniform vec3 centre,originA,originB;
        uniform vec4 lens;uniform mat4 eye;varying vec2 st;
        void main(){
          float raw=texture2D(surface,st).x;
          float range=lens.z*lens.w/(lens.w-raw*(lens.w-lens.z));
          vec3 p=(eye*vec4((st*2.-1.)*range*lens.xy,-range,1.)).xyz;
          vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(1e-7));
          vec3 local=p-centre;
          float r=length(local.xz);
          if(r>178.||abs(local.y)>184.||raw>.999999)discard;
          float distanceToField=length(vec2(r-117.,max(0.,local.y-92.)));
          float toSlab=min(distance(p,originA+vec3(0.,5.3,0.)),distance(p,originB+vec3(0.,5.3,0.)));
          float wave=.82+.18*sin(time*3.29-.26*r);
          float spill=wave*(.41/(1.+toSlab*toSlab*.012)+.21/(1.+distanceToField*distanceToField*.003));
          float edge=abs(dot(n,normalize(vec3(local.x,.01,local.z))));
          float wash=.048*(1.-smoothstep(84.,159.,r))*(1.-smoothstep(85.,180.,local.y));
          gl_FragColor=vec4(vec3(1.,.285,.046)*(wash+spill*(.46+edge*.54)),amount);
        }`
    });
    const scene=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2),shader);
    quad.frustumCulled=false;scene.add(quad);
    quad.name='District amber spill';primeComposite(game,quad);
    composer.addPass(({renderer,input,depth})=>{
      if(amount.value<=.001||game.camera.position.distanceToSquared(centre)>720**2)return;
      const eye=game.camera,proj=eye.projectionMatrix.elements;
      u.lens.value.set(1/proj[0],1/proj[5],eye.near,eye.far);
      u.surface.value=depth;
      const clear=renderer.autoClear,prev=renderer.getRenderTarget();
      try{
        renderer.autoClear=false;renderer.setRenderTarget(input);renderer.render(scene,eye);
      }finally{renderer.setRenderTarget(prev);renderer.autoClear=clear}
    });
  }
  function update(k,w,y){
    ring.visible=mast.visible=lamps.visible=k>0;
    amount.value=k;rise.value=Math.min(1,k*2.1);
    if(k<=0)return;
    const distance=game.camera.position.distanceToSquared(centre);
    ring.geometry=distance>542**2?far:close;
    const h=y-centre.y;
    ring.position.copy(centre);ring.position.y+=h*.5;ring.scale.set(w,h,w);
    // The long-range field shader already draws the projected pylon strips.
    if(distance>683**2){mast.visible=false;data.needsUpdate=true;return}
    for(let i=0;i<32;i++){
      const a=i*tau/32;
      matrix.makeScale(.274,h*1.061,.274);
      matrix.setPosition(centre.x+Math.cos(a)*w,centre.y+h*.526,centre.z+Math.sin(a)*w);
      mast.setMatrixAt(i,matrix);
    }
    mast.instanceMatrix.needsUpdate=true;data.needsUpdate=true;
  }
  return {data,update,ring,lamps};
}
