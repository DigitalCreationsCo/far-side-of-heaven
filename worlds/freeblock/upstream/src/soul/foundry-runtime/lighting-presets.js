import {ACESFilmicToneMapping, AgXToneMapping, Color, DirectionalLight, Fog, HemisphereLight, Mesh,
  CanvasTexture, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PMREMGenerator, Group} from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';

export const lights = {
  night:{bg:0x101c2b,sky:0xbbd9ff,ground:0x533849,key:0xffe8d6,fill:0x55c6f2,rim:0xe56b9b,power:[2.05,1.25,3.15],env:.32,roughness:.19},
  day:{bg:0xb5c7ce,sky:0xe8f2ff,ground:0x8e7965,key:0xffead0,fill:0xc0d9ff,rim:0xfff4d8,power:[2.6,1,.9],env:.75,roughness:.78},
  studio:{bg:0xe4e4e4,sky:0xffffff,ground:0xcccccc,key:0xfffbf7,fill:0xf4f7ff,rim:0xfff5e8,power:[2,.85,1.6],env:.63,roughness:.77}
};
export async function makeStudio(scene,renderer) {
  const group=new Group(), floor=new Mesh(new PlaneGeometry(150,150),new MeshStandardMaterial({color:0x434951}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-.002;floor.receiveShadow=true;
  scene.add(floor,group);
  const shadowImage=document.createElement('canvas');
  shadowImage.width=shadowImage.height=128;
  const ctx=shadowImage.getContext('2d');
  const gradient=ctx.createRadialGradient(64,64,1,64,64,63);
  gradient.addColorStop(0,'rgba(0,0,0,.34)');gradient.addColorStop(.45,'rgba(0,0,0,.14)');
  gradient.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const shadowMap=new CanvasTexture(shadowImage);
  const contact=new Mesh(new PlaneGeometry(.79,.49),new MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));
  contact.rotation.x=-Math.PI/2;contact.position.y=-.001;scene.add(contact);
  const gen=new PMREMGenerator(renderer), source=await new HDRLoader().loadAsync('./soul/environment/studio.hdr');
  const environment=gen.fromEquirectangular(source);source.dispose();gen.dispose();
  scene.environment=environment.texture;
  function select(preset='studio',tone='aces') {
    const p=lights[preset];
    for (const light of [...group.children]) { group.remove(light);light.dispose?.(); }
    group.add(new HemisphereLight(p.sky,p.ground,.62));
    for (const [i,[x,y,z]] of [[2.2,3.1,3.5],[-2.8,2,1.1],[1,2,-2.8]].entries()) {
      const light=new DirectionalLight([p.key,p.fill,p.rim][i],p.power[i]);
      light.position.set(x,y,z);group.add(light);
    }
    scene.background=new Color(p.bg);
    scene.fog=new Fog(p.bg,preset==='night'?4:6,preset==='night'?13:18);
    floor.material.color.setHex(preset==='night'?0x18232c:preset==='day'?0x747c78:0xb8b8b8);
    scene.environmentIntensity=p.env;floor.material.roughness=p.roughness;
    renderer.toneMapping=tone==='aces'?ACESFilmicToneMapping:AgXToneMapping;
    renderer.toneMappingExposure=1;
  }
  select();
  return {select,contact,dispose(){scene.environment=null;scene.remove(floor,contact,group);for(const light of group.children)light.dispose?.();environment.dispose();floor.geometry.dispose();floor.material.dispose();contact.geometry.dispose();contact.material.dispose();shadowMap.dispose();group.clear();}};
}
