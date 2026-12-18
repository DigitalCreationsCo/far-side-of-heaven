import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {prepare} from './common.js';

export function createBeacon(game){
  const group=new T.Group(),phase={value:0};
  group.name='Solana • destination';
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{phase},
    vertexShader:`varying vec2 site;void main(){
      site=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 site;uniform float phase;
      void main(){
        float a=.82+.16*sin(phase*2.6);
        float cap=1.-smoothstep(.0,.96,site.y);
        float band=1.-smoothstep(.02,.044,site.y);
        float tick=1.-smoothstep(.01,.025,abs(fract(site.x*8.+.5)-.5));
        float glow=exp(-site.y*6.);
        gl_FragColor=vec4(3.4,1.84,.38,a*(.15*glow+.65*band+.15*tick*cap*cap));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const rim=new T.Mesh(new T.CylinderGeometry(1,1,1,64,1,true),material);
  rim.position.y=.49;group.add(rim);
  const ring=new T.Mesh(new T.RingGeometry(.91,.98,64),new T.MeshBasicMaterial({
    color:new T.Color(2.5,1.35,.35),side:T.DoubleSide,transparent:true,depthWrite:false,opacity:.72
  }));
  ring.rotation.x=-Math.PI/2;ring.position.y=.025;group.add(ring);
  const pin=new T.Mesh(new T.OctahedronGeometry(.145),new T.MeshBasicMaterial({color:new T.Color(3.4,1.82,.35)}));
  pin.scale.y=1.4;game.scene.add(group,pin);group.visible=pin.visible=false;
  function update(dt,target,radius,show){
    phase.value+=dt;
    group.visible=pin.visible=!!(show&&target);
    if(!group.visible)return;
    group.position.set(target.x,target.y+.016,target.z);
    group.scale.set(radius,1.7,radius);
    pin.position.copy(group.position);pin.position.y+=1.97+.086*Math.sin(phase.value*2.9);
    pin.rotation.y=phase.value;
  }
  return {update,group};
}

export function pickupFactory(game) {
  const cache=new Map();
  const material=prepare(game,new T.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.62}));
  return kind=>{
    if(!cache.has(kind)){
      const parts=[];
      function block(x,y,z,w,h,d,hex){
        const geom=new T.BoxGeometry(w,h,d).translate(x,y,z),color=new T.Color(hex);
        const colors=new Float32Array(geom.attributes.position.count*3);
        for(let i=0;i<colors.length;i+=3)color.toArray(colors,i);
        geom.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(geom);
      }
      const paint={health:0xe6d7b8,armor:0x527787,ammo:0x64725a,money:0x96ac84,package:0xc68446};
      block(0,0,0,.42,.27,.17,paint[kind]||0xb48d5c);
      block(0,.11,0,.43,.032,.18,0x292f2e);
      block(0,.16,0,.14,.042,.05,0x404a4b);
      if(kind==='health'){
        block(0,0,0,.16,.055,.18,0xc54739);block(0,0,0,.055,.16,.182,0xc54739);
      }else{
        for(const sign of [-1,1])block(sign*.13,0,0,.032,.28,.19,0x313d40);
        block(0,0,0,.107,.055,.18,0xdbd1a3);
      }
      const mesh=new T.Mesh(mergeGeometries(parts),material);
      for(const geom of parts)geom.dispose();
      mesh.castShadow=mesh.receiveShadow=true;mesh.name='Solana • '+kind;
      cache.set(kind,mesh);
    }
    return cache.get(kind).clone();
  };
}
