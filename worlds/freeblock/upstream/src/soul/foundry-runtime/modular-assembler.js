import {BufferAttribute, Color, DetachedBindMode, Group, MathUtils} from 'three';
import {bakeWardrobe} from './bake-wardrobe.js';
import {applyCharacterMaterials} from './character-materials.js';
import {disposeAvatar} from './dispose-avatar.js';

export const controls={
  height:'身高',weight:'体型',shoulderWidth:'肩宽',waistRatio:'腰围',faceWidth:'脸宽',jawWidth:'下颌宽',
  chinHeight:'下巴高度',cheekbone:'颧骨',noseWidth:'鼻宽',noseLength:'鼻长',eyeSize:'眼睛大小',
  eyeSpacing:'眼距',eyeTilt:'眼角倾斜',browHeight:'眉高',mouthWidth:'嘴宽',skinTone:'肤色',
  ageDetail:'年龄纹理',facialHairOrMakeup:'胡须与妆感'
};
function facePigment(mesh,amount) {
  if(!mesh.geometry.attributes._bodyregion || mesh.userData.pigmentAmount===amount)return;
  const geometry=mesh.geometry,positions=geometry.attributes.position,dict=mesh.morphTargetDictionary;
  const deltas=geometry.morphAttributes.position;
  if(!deltas || dict?.jawOpen===undefined || dict.mouthPucker===undefined)return;
  mesh.userData.pigmentAmount=amount;
  const colors=geometry.attributes.color||new BufferAttribute(new Float32Array(positions.count*3).fill(1),3);
  const jaw=deltas[dict.jawOpen],lips=deltas[dict.mouthPucker];
  for(let i=0;i<positions.count;i++){
    const magnitude=a=>Math.hypot(a.getX(i),a.getY(i),a.getZ(i));
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const grain=.5+.5*Math.sin(x*10600)*Math.cos(y*8700+z*7700);
    const beard=Math.min(1,magnitude(jaw)/.023)*(.22+.46*grain)*Math.max(0,amount);
    const lip=Math.min(1,magnitude(lips)/.007)*Math.max(0,-amount);
    colors.setXYZ(i,1-beard*.70-lip*.14,1-beard*.74-lip*.67,1-beard*.71-lip*.43);
  }
  colors.needsUpdate=true;geometry.setAttribute('color',colors);
  for(const mat of [mesh.material].flat())if(!mat.vertexColors){mat.vertexColors=true;mat.needsUpdate=true;}
}

export function applyCustomization(gltf,values,baseHeight) {
  const scene=gltf.scene;
  if(Number.isFinite(values.height))scene.scale.setScalar(MathUtils.clamp(values.height,1.55,1.90)/baseHeight);
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(Number.isFinite(values.facialHairOrMakeup))facePigment(mesh,values.facialHairOrMakeup);
    const dict=mesh.morphTargetDictionary||{};
    for(const [key,value] of Object.entries(values)){
      if(key!=='height' && dict[key]!==undefined)mesh.morphTargetInfluences[dict[key]]=MathUtils.clamp(value,-1,1);
    }
    for(const mat of [mesh.material].flat()){
      if(/skin|body/i.test(mat.name)){
        mat.userData.foundryBaseColor??=mat.color.toArray();
        mat.color.fromArray(mat.userData.foundryBaseColor);
        const tone=MathUtils.clamp(values.skinTone||0,-1,1);
        if(tone<0)mat.color.lerp(new Color(.18,.075,.038),-tone*.85);else mat.color.multiplyScalar(1+tone*.19);
        if(Number.isFinite(values.ageDetail))mat.normalScale.setScalar(.25+.16*values.ageDetail);
      } else if(/^facedetails/i.test(mat.name)) {
        mat.userData.foundryBaseColor??=mat.color.toArray();
        mat.color.fromArray(mat.userData.foundryBaseColor).multiplyScalar(1-.53*(values.facialHairOrMakeup||0));
      }
    }
  });
  scene.updateMatrixWorld(true);
}

function hideSet(ranges) {
  if(!ranges?.length)return null;
  const ids=new Set();for(const [a,b] of ranges)for(let i=a;i<=b;i++)ids.add(i);
  return ids;
}
export function maskedIndex(mesh,source,items,regions) {
  const attr=mesh.geometry.attributes;
  const index=attr._bodyindex,region=attr._bodyregion;
  if(!region && !index)throw Error('Body has no masking attributes');
  const masks=items.map(({item,variant})=>({ids:hideSet(variant.hideVertexRanges),regions:new Set(item.hidesRegions||[])}));
  const visible=[];
  for(let i=0;i<source.count;i+=3) {
    const a=source.getX(i),b=source.getX(i+1),c=source.getX(i+2);
    const hide=masks.some(m=>{
      if(m.ids && index)return [a,b,c].every(v=>m.ids.has(Math.round(index.getX(v))));
      return region && [a,b,c].every(v=>m.regions.has(regions[Math.round(region.getX(v))]));
    });
    if(!hide)visible.push(a,b,c);
  }
  return new BufferAttribute(new source.array.constructor(visible),1);
}

function shareSkeleton(mesh,target,anchor) {
  const old=mesh.skeleton,names=new Map(target.bones.map((b,i)=>[b.name,i]));
  const translated=old.bones.map(b=>names.get(b.name));
  const weights=mesh.geometry.attributes.skinWeight, source=mesh.geometry.attributes.skinIndex;
  const result=new Uint16Array(source.count*4);
  for(let i=0;i<source.count;i++)for(let k=0;k<4;k++){
    const original=source.getComponent(i,k),mapped=translated[original];
    if(mapped===undefined && weights.getComponent(i,k)>0)throw Error('Unmapped joint '+old.bones[original]?.name);
    result[i*4+k]=mapped??0;
  }
  mesh.geometry.setAttribute('skinIndex',new BufferAttribute(result,4));
  const bind=mesh.bindMatrix.clone();anchor.attach(mesh);
  mesh.bind(target,bind);mesh.bindMode=DetachedBindMode;
  // Equipment shares pose and locomotion with its owner, including a moving parent.
  const update=mesh.updateMatrixWorld;
  mesh.updateMatrixWorld=function(force){update.call(this,force);this.bindMatrixInverse.copy(this.matrixWorld).invert();};
}

export class ModularAssembler {
  constructor(gltf,catalog,gender,loader,{msaa=false,renderer=null}={}){
    this.gltf=gltf;this.catalog=catalog;this.gender=gender;this.loader=loader;this.msaa=msaa;this.renderer=renderer;this.batch=null;
    this.anchor=new Group();this.anchor.name='Equipment';gltf.scene.add(this.anchor);
    this.parts=new Map();this.intent=new Map();this.body=[];
    this.original=new Map();gltf.scene.traverse(m=>{
      if(m.isSkinnedMesh && m.geometry.attributes._bodyregion){
        this.body.push(m);this.original.set(m,m.geometry.index);this.skeleton??=m.skeleton;
      }
    });
    if(!this.skeleton)throw Error('Missing modular body skeleton');
  }
  unpack(){this.batch?.dispose();this.batch=null;}
  async equip(id){
    this.unpack();
    const item=this.catalog.items.find(x=>x.id===id);if(!item)throw Error('Unknown wardrobe item '+id);
    const variant=item.variants[this.gender];
    if(!variant?.url)throw Error('Missing '+this.gender+' fit for '+id);
    const slot=item.slot,token=Symbol(id);
    this.intent.set(slot,token);
    const raw=await this.loader.load(variant.url);
    if(this.intent.get(slot)!==token){disposeAvatar(raw);return false;}
    const meshes=[],oldSkeletons=new Set();
    raw.scene.updateMatrixWorld(true);raw.scene.traverse(m=>{if(m.isSkinnedMesh){meshes.push(m);oldSkeletons.add(m.skeleton);}});
    if(!meshes.length){disposeAvatar(raw);throw Error('Wardrobe module has no skinned meshes');}
    applyCharacterMaterials(raw.scene,{msaa:this.msaa});
    for(const mesh of meshes) {
      mesh.userData.foundrySlot=slot;mesh.userData.foundryItem=id;
      shareSkeleton(mesh,this.skeleton,this.anchor);
    }
    for(const skel of oldSkeletons)skel.dispose();
    disposeAvatar(raw);
    for(const [otherSlot,part] of this.parts){
      if(otherSlot===slot || (item.excludes||[]).includes(otherSlot) || (part.item.excludes||[]).includes(slot))this.remove(otherSlot);
    }
    this.parts.set(slot,{item,variant,meshes});this.refresh();
    return true;
  }
  remove(slot){
    this.unpack();
    this.intent.delete(slot);const part=this.parts.get(slot);if(!part)return;
    this.parts.delete(slot);
    const materials=new Set(),geometries=new Set(),textures=new Set();
    for(const m of part.meshes){m.removeFromParent();geometries.add(m.geometry);
      for(const mat of [m.material].flat()){materials.add(mat);for(const t of Object.values(mat))if(t?.isTexture)textures.add(t);}
    }
    for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures){t.dispose();t.source?.data?.close?.();}
    this.refresh();
  }
  refresh(){
    for(const mesh of this.body){
      const visible=maskedIndex(mesh,this.original.get(mesh),[...this.parts.values()],this.catalog.regions);
      // Release the previous GPU index before the next wardrobe selection replaces it.
      mesh.geometry.dispose();
      mesh.geometry.setIndex(visible);
    }
  }
  dye(slot,hex){
    this.unpack();
    const part=this.parts.get(slot);if(!part)return;
    for(const m of part.meshes)for(const mat of [m.material].flat())mat.color.set(hex);
  }
  consolidate(){
    this.unpack();if(this.renderer)this.batch=bakeWardrobe(this.renderer,this.parts);
    return this.batch?.sources||0;
  }
  dispose(){this.intent.clear();for(const slot of [...this.parts.keys()])this.remove(slot);for(const m of this.body)m.geometry.setIndex(this.original.get(m));this.anchor.removeFromParent();}
}
