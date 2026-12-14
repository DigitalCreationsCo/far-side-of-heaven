import { Vector3 } from 'three';
import catalog from './catalog.json';
import { createAssetLoader } from './foundry-runtime/asset-loader.js';
import { applyCharacterMaterials } from './foundry-runtime/character-materials.js';
import { ModularAssembler, applyCustomization } from './foundry-runtime/modular-assembler.js';
import { applyFoundrySurface, fitFoundryLayers, foundryValues } from './foundry-look.js';
import { keepApronCuffSkin } from './workbench-stage.js';
import { disposeAvatar } from './foundry-runtime/dispose-avatar.js';

async function assemble(renderer, body) {
  const loader = createAssetLoader(renderer);
  let gltf, assembler;
  try {
    gltf = await loader.load(body.modelUrl);
    const options = {msaa:renderer.getContext().getContextAttributes().antialias};
    applyCharacterMaterials(gltf.scene,options);
    assembler = new ModularAssembler(gltf,catalog,body.gender,loader,options);
    const {appearance,height,gender} = body;
    const ids = [...Object.values(appearance.items),...appearance.accessories];
    const results = await Promise.allSettled(ids.map(id => assembler.equip(id)));
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    const base = catalog.bodies[gender].height;
    applyCustomization(gltf,foundryValues(appearance,height),base);
    keepApronCuffSkin({assembler});
    fitFoundryLayers(assembler);
    applyFoundrySurface(assembler,appearance,base);
    return gltf.scene;
  } catch (error) {
    assembler?.dispose();
    if (gltf) disposeAvatar(gltf);
    throw error;
  } finally { loader.dispose(); }
}

export function createVisit(renderer,params,hud,getWorld,position,notify,tr,currentHash) {
  if (params.get('soul') !== 'town') return;
  const data = JSON.parse(sessionStorage.getItem('freeblock.visit') || 'null');
  function edit() {
    if (data) sessionStorage.setItem('freeblock.return-soul',data.key);
    params.set('soul','1');
    location.assign('?'+params+(currentHash() || location.hash));
  }
  if (!data) { edit(); return; }
  const body = Object.hasOwn(catalog.roster,data.id) ? catalog.roster[data.id] : catalog.roster.creator;
  const soul = { name:data.name, traits:data.traits, gender:body.gender, createAvatar:()=>assemble(renderer,body) };
  const bar = document.createElement('section');
  bar.id = 'soul-visit';
  bar.hidden = true;
  const reason = document.createElement('div');
  bar.append(reason);
  function button(id,en,zh,action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.id = id;
    element.textContent = tr(en,zh);
    element.onclick = action;
    bar.append(element);
    return element;
  }
  let following = true;
  const wave = () => {
    if (!getWorld()?.ambient.wave(position)) notify(tr('Walk closer and wave again','走近一点再挥手'));
  };
  button('wave','Wave · Q','挥手 · Q',wave);
  const toggle = button('follow','Walk','步行',()=>setFollow(!following));
  function setFollow(value) {
    following = value;
    toggle.textContent = following ? tr('Walk','步行') : tr('Follow','跟拍');
  }
  button('replay','Replay','重放',()=>{
    window.history.replaceState(null,'','?'+params+(currentHash() || location.hash));
    location.reload();
  });
  button('return-soul','Edit character','改人设',edit);
  hud.append(bar);
  const aim = new Vector3(), delta = new Vector3(), probe = new Vector3();
  let angle = .38;
  function update(camera,lang,play) {
    const world = getWorld();
    const verticalFov = play && following && camera.aspect < .85 ? 72 : 54;
    if (camera.fov !== verticalFov) { camera.fov = verticalFov; camera.updateProjectionMatrix(); }
    bar.hidden = !play;
    if (!play) return;
    const state = world.ambient.soulState(lang);
    if (!state) { reason.textContent = tr('Could not load character','角色加载失败'); return; }
    const text = data.name + ' · ' + state.reason;
    if (reason.textContent !== text) reason.textContent = text;
    if (!following || world.vehicle.driving) return;
    aim.copy(state.position);
    aim.y += state.sitting ? .83 : 1.06;
    // Keep a stable viewing direction until a wall or fixture cuts across the shot.
    let best = 0, next = angle;
    for (const turn of [0,.8,-.8,1.6,-1.6,2.4,-2.4,Math.PI]) {
      const yaw = angle+turn;
      delta.set(Math.sin(yaw),.22,Math.cos(yaw));
      let length = .4;
      for (; length < 3.35; length += .2) {
        probe.copy(aim).addScaledVector(delta,length);
        if (world.walking.blocks(probe,.14,.32)) break;
      }
      if (length > best) { best = length; next = yaw; }
      if (best >= 2.9) break;
    }
    angle = next;
    camera.position.copy(aim).addScaledVector(delta.set(Math.sin(angle),.22,Math.cos(angle)),Math.max(1,best-.2));
    if (camera.aspect < .85 && state.target?.kind === 'operate' && ['operate','finish'].includes(state.state)) {
      aim.x += Math.sin(state.yaw)*.48;
      aim.z += Math.cos(state.yaw)*.48;
    }
    camera.lookAt(aim);
  }
  return {soul,update,wave,setFollow,get following(){return following;}};
}
