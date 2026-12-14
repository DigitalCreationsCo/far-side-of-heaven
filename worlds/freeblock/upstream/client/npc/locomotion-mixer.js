import {Object3D, AnimationClip, AnimationMixer, Euler, LoopOnce, MathUtils, Matrix4, Quaternion,
  QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

import {CORE_MOTION_IDS} from './core-motions.js';

const libraryCache=new Map();
export function loadStreetMocap(url='/foundry-assets/animations/street-mocap.glb') {
  if(!libraryCache.has(url)){
    const pending=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then(gltf=>{
      const nodes=new Map();gltf.scene.updateMatrixWorld(true);gltf.scene.traverse(o=>nodes.set(o.name,o));
      const extras=new Map(gltf.parser.json.animations.map(a=>[a.name,a.extras||{}]));
      return {nodes,entries:new Map(gltf.animations.filter(clip=>extras.get(clip.name)?.sourceHipsRestHeight > 0).map(clip=>[clip.name,{clip,meta:extras.get(clip.name)}]))};
    }).catch(err=>{libraryCache.delete(url);throw err;});
    libraryCache.set(url,pending);
  }
  return libraryCache.get(url);
}

function relativeMotion(entry,source,target,upper) {
  const tracks=[],quat=new Quaternion(),sample=new Quaternion();
  const sourceHeight=entry.meta.sourceHipsRestHeight;
  if(!(sourceHeight>0))throw Error('Missing source hips calibration for '+entry.clip.name);
  const ratio=target.hipsHeight/sourceHeight;
  for(const track of entry.clip.tracks){
    const split=track.name.lastIndexOf('.'),name=track.name.slice(0,split),property=track.name.slice(split+1);
    const bone=target.rest.get(name),original=source.get(name);if(!bone||!original)continue;
    if(upper && (name==='hips'||/UpperLeg|LowerLeg|Foot|Toes|Thigh/.test(name)))continue;
    if(property==='quaternion'){
      quat.copy(original.quaternion).invert();
      quat.premultiply(bone.quaternion);
      const values=new Float32Array(track.values.length);
      for(let i=0;i<values.length;i+=4)sample.fromArray(track.values,i).premultiply(quat).normalize().toArray(values,i);
      tracks.push(new QuaternionKeyframeTrack(track.name,track.times,values,track.getInterpolation()));
    }else if(name==='hips' && property==='position' && !upper){
      const values=new Float32Array(track.values.length);
      const src=original.position.toArray(),dst=bone.position.toArray();
      for(let i=0;i<values.length;i++)values[i]=dst[i%3]+(track.values[i]-src[i%3])*ratio;
      tracks.push(new VectorKeyframeTrack(track.name,track.times,values,track.getInterpolation()));
    }
  }
  if(!tracks.length)throw Error('No usable tracks in '+entry.clip.name);
  const clip=new AnimationClip(entry.clip.name+(upper?'_upper':''),entry.clip.duration,tracks);
  return clip;
}

const worldPos=(joint)=>joint.getWorldPosition(new Vector3());
function localRotationToward(joint,child,target) {
  const origin=worldPos(joint),before=worldPos(child).sub(origin),after=target.clone().sub(origin);
  if(before.lengthSq()<1e-10 || after.lengthSq()<1e-10)return;
  const delta=new Quaternion().setFromUnitVectors(before.normalize(),after.normalize());
  const parent=joint.parent.getWorldQuaternion(new Quaternion());
  joint.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent));
  joint.updateWorldMatrix(false,true);
}

function solveLeg(leg,offset) {
  const hip=worldPos(leg.upper),knee=worldPos(leg.lower),foot=worldPos(leg.foot);
  const goal=foot.clone();goal.y+=offset;
  const axis=goal.clone().sub(hip);
  const a=hip.distanceTo(knee),b=knee.distanceTo(foot);
  const distance=Math.max(Math.abs(a-b)+1e-6,Math.min(axis.length(),a+b-1e-6));
  axis.normalize();
  const pole=knee.clone().sub(hip);pole.addScaledVector(axis,-pole.dot(axis));
  if(pole.lengthSq()<1e-8){pole.set(0,0,1);pole.addScaledVector(axis,-pole.dot(axis));}
  pole.normalize();
  const along=(a*a-b*b+distance*distance)/(2*distance);
  const wanted=hip.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
  const orientation=leg.foot.getWorldQuaternion(new Quaternion());
  localRotationToward(leg.upper,leg.lower,wanted);
  localRotationToward(leg.lower,leg.foot,goal);
  leg.foot.quaternion.copy(leg.foot.parent.getWorldQuaternion(new Quaternion()).invert().multiply(orientation));
  leg.foot.updateWorldMatrix(false,true);
}

function localYShift(joint,y) {
  const inv=new Matrix4().copy(joint.parent.matrixWorld).invert();
  const origin=worldPos(joint),desired=origin.clone();desired.y+=y;
  joint.position.add(desired.applyMatrix4(inv).sub(origin.applyMatrix4(inv)));
  joint.updateWorldMatrix(false,true);
}

// Retain the extremal sole vertices for each tilt so foot contact follows the shoe itself.
export function soleSupports(scene) {
  scene.updateMatrixWorld(true);
  const candidates={left:[],right:[]}, p=new Vector3();
  const feet=[],bodies=[],allMeshes=[];
  scene.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    allMeshes.push(mesh);
    if(mesh.userData.foundrySlot==='shoes' || /shoe|sneaker|boot|footwear/i.test(mesh.name+' '+mesh.geometry.name))feet.push(mesh);
    else if(mesh.geometry.attributes._bodyregion)bodies.push(mesh);
  });
  for(const mesh of feet.length?feet:bodies.length?bodies:allMeshes){
    const indices=mesh.geometry.attributes.skinIndex,weights=mesh.geometry.attributes.skinWeight;
    const visible=mesh.geometry.index ? new Set(mesh.geometry.index.array) : null;
    for(let i=0;i<indices.count;i++){
      if(visible && !visible.has(i))continue;
      let dominant=0;for(let k=1;k<4;k++)if(weights.getComponent(i,k)>weights.getComponent(i,dominant))dominant=k;
      const bone=mesh.skeleton.bones[indices.getComponent(i,dominant)];
      if(!feet.length && !/Foot|Toes/.test(bone?.name||''))continue;
      const side=bone?.name.startsWith('left')?'left':bone?.name.startsWith('right')?'right':null;
      if(!side)continue;
      mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
      candidates[side].push({mesh,i,position:p.clone()});
    }
  }
  const supports={};
  for(const side of ['left','right']){
    const all=candidates[side],points=new Set();
    for(const x of [-1,-.4,0,.4,1])for(const z of [-2,-1,-.4,0,.4,1,2]){
      let best=null,min=Infinity;
      for(const v of all){const score=v.position.y+x*v.position.x+z*v.position.z;if(score<min){min=score;best=v;}}
      if(best)points.add(best);
    }
    // A bent toe can become the contact point between the sampled rest-pose directions.
    const lowest=all.reduce((y,v)=>Math.min(y,v.position.y),Infinity);
    for(const v of all)if(v.position.y<=lowest+.025)points.add(v);
    supports[side]=[...points];
  }
  return supports;
}
export function soleFloor(points) {
  const v=new Vector3();let y=Infinity;
  for(const {mesh,i} of points)y=Math.min(y,mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).y);
  return y;
}

function maskWeight(mask,name) {
  if (mask && typeof mask === 'object') return Math.max(0,Math.min(1,mask[name] ?? 0));
  if (mask === 'headOnly') return ({upperChest:.15,neck:.85,head:1})[name] ?? 0;
  if (/^(left|right)(Shoulder|UpperArm|LowerArm|Hand|ArmTwist|Thumb|Index|Middle|Ring|Little)/.test(name)) return 1;
  return ({spine:.25,chest:.55,upperChest:.85,neck:.75,head:.80})[name] ?? 0;
}

const scratchEuler = new Euler(0, 0, 0, 'YXZ');
const scratchSceneWorld = new Quaternion();
const scratchSceneWorldInv = new Quaternion();
const scratchParentWorld = new Quaternion();
const scratchDelta = new Quaternion();
const scratchLocal = new Quaternion();
const scratchTarget = new Quaternion();
const scratchOrigin = new Vector3();
const scratchBefore = new Vector3();
const scratchAfter = new Vector3();
const scratchShiftA = new Vector3();
const scratchShiftB = new Vector3();
const scratchInvMat = new Matrix4();

const MOOD_POSTURES = {
  calm:   { spineX: 0,    chestX: 0,     upperX: 0,     neckX: 0,     shoulderZ: 0,     sway: 0,    tremor: 0 },
  happy:  { spineX: -.03, chestX: -.05,  upperX: -.035, neckX: .04,   shoulderZ: -.04,  sway: .022, tremor: 0 },
  alert:  { spineX: .035, chestX: .055,  upperX: .04,   neckX: -.09,  shoulderZ: .05,   sway: 0,    tremor: 0 },
  angry:  { spineX: .06,  chestX: .095,  upperX: .065,  neckX: -.16,  shoulderZ: .08,   sway: .008, tremor: 0 },
  scared: { spineX: .075, chestX: .115,  upperX: .085,  neckX: -.18,  shoulderZ: .13,   sway: 0,    tremor: .012 },
};

export class LocomotionMixer {
  constructor(gltf,library,{groundY=0}={}) {
    this.scene=gltf.scene;this.library=library;this.scene.updateMatrixWorld(true);
    this.bones=new Map();this.rest=new Map();
    this.scene.traverse(n=>{if(n.isBone && !this.bones.has(n.name)){this.bones.set(n.name,n);this.rest.set(n.name,{quaternion:n.quaternion.clone(),position:n.position.clone()});}});
    this.hips=this.bones.get('hips');if(!this.hips)throw Error('Missing hips');
    this.hipsHeight=worldPos(this.hips).y-groundY;
    this.mixer=new AnimationMixer(this.scene);this.actions=new Map();this.groundY=groundY;
    this.upperRig=new Object3D();
    this.upperMixer=new AnimationMixer(this.upperRig);
    this.layer=[];
    for(const [name,bone] of this.bones){
      const proxy=new Object3D();
      proxy.name=name;
      proxy.quaternion.copy(bone.quaternion);
      // Only local quaternions are sampled, so the proxy needs no world transforms.
      this.upperRig.add(proxy);
      this.layer.push({bone,proxy,base:new Quaternion(),pose:proxy.quaternion.clone(),
        startPose:new Quaternion(),weight:0,start:0,target:0,applied:false});
    }
    this.upperWeight=0;
    this.layerElapsed=0;
    this.layerDuration=0;
    this.springs=gltf.userData.vrm?.springBoneManager;this.speed=null;
    this.legs=['left','right'].map(side=>({side,upper:this.bones.get(side+'UpperLeg'),lower:this.bones.get(side+'LowerLeg'),foot:this.bones.get(side+'Foot')}));
    this.points=soleSupports(this.scene);this.corrections=[];this.savedBones=new Set();
    this.savedPool=new Map();
    for(const [,bone] of this.bones)this.savedPool.set(bone,{rot:new Quaternion(),pos:new Vector3()});
    this.postureState={spineX:0,chestX:0,upperX:0,neckX:0,shoulderZ:0,sway:0,tremor:0,clock:0};
    this.play('idle_neutral',0);
  }
  recordCorrection(bone) {
    if (!bone || this.savedBones.has(bone)) return;
    this.savedBones.add(bone);
    const slot = this.savedPool.get(bone);
    if (slot) {
      slot.rot.copy(bone.quaternion);
      slot.pos.copy(bone.position);
      this.corrections.push(bone);
    }
  }
  applyCharacterEuler(name, rx, ry, rz, sceneWorld, sceneWorldInv, syncSubtree = false) {
    const bone = this.bones.get(name);
    if (!bone?.parent || (!rx && !ry && !rz)) return;
    this.recordCorrection(bone);
    bone.parent.getWorldQuaternion(scratchParentWorld);
    scratchDelta.setFromEuler(scratchEuler.set(rx, ry, rz, 'YXZ'));
    scratchDelta.premultiply(sceneWorld).multiply(sceneWorldInv);
    scratchLocal.copy(scratchParentWorld).invert().multiply(scratchDelta).multiply(scratchParentWorld);
    bone.quaternion.premultiply(scratchLocal);
    if (syncSubtree) bone.updateWorldMatrix(false, true);
    else {
      bone.updateMatrix();
      bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
    }
  }
  aimBoneInCharacterFrame(jointName, childName, dx, dy, dz, weight, sceneWorld) {
    if (!(weight > .001)) return;
    const joint = this.bones.get(jointName), child = this.bones.get(childName);
    if (!joint?.parent || !child) return;
    this.recordCorrection(joint);
    joint.getWorldPosition(scratchOrigin);
    child.getWorldPosition(scratchBefore).sub(scratchOrigin);
    if (scratchBefore.lengthSq() < 1e-10) return;
    scratchAfter.set(dx, dy, dz).normalize().applyQuaternion(sceneWorld);
    scratchDelta.setFromUnitVectors(scratchBefore.normalize(), scratchAfter);
    joint.parent.getWorldQuaternion(scratchParentWorld);
    scratchLocal.copy(scratchParentWorld).invert().multiply(scratchDelta).multiply(scratchParentWorld);
    scratchTarget.copy(scratchLocal).multiply(joint.quaternion);
    joint.quaternion.slerp(scratchTarget, MathUtils.clamp(weight, 0, 1));
    joint.updateWorldMatrix(false, true);
  }
  shiftBoneInCharacterFrame(name, sx, sy, sz, sceneWorld) {
    const bone = this.bones.get(name);
    if (!bone?.parent || (!sx && !sy && !sz)) return;
    this.recordCorrection(bone);
    scratchInvMat.copy(bone.parent.matrixWorld).invert();
    bone.getWorldPosition(scratchShiftA);
    scratchShiftB.set(sx, sy, sz).applyQuaternion(sceneWorld).add(scratchShiftA);
    bone.position.add(scratchShiftB.applyMatrix4(scratchInvMat).sub(scratchShiftA.applyMatrix4(scratchInvMat)));
    bone.updateWorldMatrix(false, true);
  }
  applyPosture(dt, posture) {
    if (!posture) return;
    const state = this.postureState;
    state.clock += dt;
    const target = MOOD_POSTURES[posture.mood] || MOOD_POSTURES.calm;
    const blend = 1 - Math.exp(-7 * dt);
    const moodScale = posture.seated ? .45 : posture.moving ? .5 : 1;
    state.spineX = MathUtils.lerp(state.spineX, target.spineX * moodScale, blend);
    state.chestX = MathUtils.lerp(state.chestX, target.chestX * moodScale, blend);
    state.upperX = MathUtils.lerp(state.upperX, target.upperX * moodScale, blend);
    state.neckX = MathUtils.lerp(state.neckX, target.neckX * moodScale, blend);
    state.shoulderZ = MathUtils.lerp(state.shoulderZ, target.shoulderZ * moodScale, blend);
    state.sway = MathUtils.lerp(state.sway, target.sway * moodScale, blend);
    state.tremor = MathUtils.lerp(state.tremor, target.tremor * moodScale, blend);

    this.scene.getWorldQuaternion(scratchSceneWorld);
    scratchSceneWorldInv.copy(scratchSceneWorld).invert();

    const swayAngle = state.sway ? Math.sin(state.clock * 2.4) * state.sway : 0;
    const tremorAngle = state.tremor ? Math.sin(state.clock * 23) * state.tremor : 0;
    const poseName = posture.gesturePose;
    const dampMood = poseName && poseName !== 'idle_chat' ? .35 : 1;
    this.applyCharacterEuler('spine', state.spineX * dampMood, 0, swayAngle * dampMood, scratchSceneWorld, scratchSceneWorldInv);
    this.applyCharacterEuler('chest', state.chestX * dampMood, tremorAngle * dampMood, -swayAngle * .5 * dampMood, scratchSceneWorld, scratchSceneWorldInv);
    this.applyCharacterEuler('upperChest', state.upperX * dampMood, 0, tremorAngle * dampMood, scratchSceneWorld, scratchSceneWorldInv);
    this.applyCharacterEuler('neck', state.neckX * dampMood, 0, 0, scratchSceneWorld, scratchSceneWorldInv);
    if (Math.abs(state.shoulderZ) > .002 && dampMood > .5) {
      this.applyCharacterEuler('leftShoulder', 0, 0, -state.shoulderZ, scratchSceneWorld, scratchSceneWorldInv);
      this.applyCharacterEuler('rightShoulder', 0, 0, state.shoulderZ, scratchSceneWorld, scratchSceneWorldInv);
    }

    if (!poseName) return;
    this.hips.updateWorldMatrix(false, true);
    const elapsed = posture.gestureElapsed || 0;
    const duration = Math.max(.25, posture.gestureDuration || 1);
    if (poseName === 'shove_stagger') {
      const w = MathUtils.smoothstep(elapsed, 0, .10) * MathUtils.smoothstep(duration - elapsed, 0, .22);
      if (w > .001) {
        const jolt = Math.sin(Math.min(1, elapsed / duration) * Math.PI);
        if (!posture.seated) {
          this.shiftBoneInCharacterFrame('hips', .02 * w, -.045 * w, -.085 * w, scratchSceneWorld);
          this.applyCharacterEuler('leftUpperLeg', -.16 * w, 0, .06 * w, scratchSceneWorld, scratchSceneWorldInv);
          this.applyCharacterEuler('leftLowerLeg', .24 * w, 0, 0, scratchSceneWorld, scratchSceneWorldInv);
          this.applyCharacterEuler('rightUpperLeg', -.22 * w, 0, -.05 * w, scratchSceneWorld, scratchSceneWorldInv);
          this.applyCharacterEuler('rightLowerLeg', .30 * w, 0, 0, scratchSceneWorld, scratchSceneWorldInv);
        }
        this.applyCharacterEuler('spine', -.18 * w, -.18 * w, .07 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('chest', -.20 * w, -.14 * w, .05 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('upperChest', -.12 * w, -.08 * w, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('rightShoulder', -.06 * w, .14 * w, .12 * w, scratchSceneWorld, scratchSceneWorldInv);
        // Right hand clutches the left shoulder/chest impact point while left arm swings out slightly lower for balance.
        this.aimBoneInCharacterFrame('rightUpperArm', 'rightLowerArm', -.10, -.32 + .06 * jolt, .94, w * .92, scratchSceneWorld);
        this.aimBoneInCharacterFrame('rightLowerArm', 'rightHand', .78, .54, .32, w * .95, scratchSceneWorld);
        this.aimBoneInCharacterFrame('leftUpperArm', 'leftLowerArm', .74, -.42 + .10 * jolt, .52, w * .88, scratchSceneWorld);
        this.aimBoneInCharacterFrame('leftLowerArm', 'leftHand', .54, .22, .80, w * .85, scratchSceneWorld);
      }
    } else if (poseName === 'glare_turn') {
      const w = MathUtils.smoothstep(elapsed, 0, .14) * MathUtils.smoothstep(duration - elapsed, 0, .18);
      if (w > .001) {
        this.applyCharacterEuler('spine', .07 * w, .08 * w, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('chest', .09 * w, .06 * w, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('upperChest', .06 * w, .04 * w, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('neck', -.15 * w, 0, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('leftShoulder', 0, 0, -.08 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('rightShoulder', 0, 0, .08 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.aimBoneInCharacterFrame('rightUpperArm', 'rightLowerArm', -.34, -.68, .64, w * .72, scratchSceneWorld);
        this.aimBoneInCharacterFrame('rightLowerArm', 'rightHand', -.08, .22, .96, w * .75, scratchSceneWorld);
        this.aimBoneInCharacterFrame('leftUpperArm', 'leftLowerArm', .40, -.76, .50, w * .68, scratchSceneWorld);
        this.aimBoneInCharacterFrame('leftLowerArm', 'leftHand', .18, -.10, .96, w * .68, scratchSceneWorld);
      }
    } else if (poseName === 'idle_chat') {
      const w = MathUtils.smoothstep(elapsed, 0, .22) * MathUtils.smoothstep(duration - elapsed, 0, .25);
      if (w > .001) {
        const beat = Math.sin(elapsed * 3.1);
        const nod = Math.sin(elapsed * 4.4) * .055;
        this.applyCharacterEuler('spine', -.025 * w, .04 * beat * w, .02 * beat * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('chest', -.02 * w, .05 * beat * w, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('neck', nod * w, .04 * Math.cos(elapsed * 2.2) * w, 0, scratchSceneWorld, scratchSceneWorldInv);
      }
    } else if (poseName === 'hands_up_cower') {
      const w = MathUtils.smoothstep(elapsed, 0, .18) * MathUtils.smoothstep(duration - elapsed, 0, .26);
      if (w > .001) {
        const shiver = Math.sin(elapsed * 22) * .018 * w;
        if (!posture.seated) {
          this.shiftBoneInCharacterFrame('hips', 0, -.13 * w, -.04 * w, scratchSceneWorld);
          this.applyCharacterEuler('leftUpperLeg', -.40 * w, 0, .05 * w, scratchSceneWorld, scratchSceneWorldInv);
          this.applyCharacterEuler('leftLowerLeg', .72 * w, 0, 0, scratchSceneWorld, scratchSceneWorldInv);
          this.applyCharacterEuler('rightUpperLeg', -.40 * w, 0, -.05 * w, scratchSceneWorld, scratchSceneWorldInv);
          this.applyCharacterEuler('rightLowerLeg', .72 * w, 0, 0, scratchSceneWorld, scratchSceneWorldInv);
        }
        this.applyCharacterEuler('spine', .18 * w, shiver, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('chest', .22 * w, -shiver, shiver, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('upperChest', .16 * w, shiver, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('neck', .18 * w, 0, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('leftShoulder', .12 * w, 0, -.14 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('rightShoulder', .12 * w, 0, .14 * w, scratchSceneWorld, scratchSceneWorldInv);
        // Raise both arms and fold forearms tightly inward to shield the head and temples.
        this.aimBoneInCharacterFrame('rightUpperArm', 'rightLowerArm', -.58, .44, .68, w * .95, scratchSceneWorld);
        this.aimBoneInCharacterFrame('rightLowerArm', 'rightHand', .86, .34, .22, w * .96, scratchSceneWorld);
        this.aimBoneInCharacterFrame('leftUpperArm', 'leftLowerArm', .58, .44, .68, w * .95, scratchSceneWorld);
        this.aimBoneInCharacterFrame('leftLowerArm', 'leftHand', -.86, .34, .22, w * .96, scratchSceneWorld);
      }
    } else if (poseName === 'alarm_look') {
      // Natural startled double-take: recoil slightly, tense shoulders, and scan left-right-up at the flashing alarm lights.
      const w = MathUtils.smoothstep(elapsed, 0, .12) * MathUtils.smoothstep(duration - elapsed, 0, .20);
      if (w > .001) {
        const scanYaw = Math.sin(elapsed * 4.4) * 0.42;
        const lookUp = -0.18 - 0.08 * Math.abs(Math.sin(elapsed * 2.2));
        this.applyCharacterEuler('spine', -.06 * w, scanYaw * .22 * w, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('chest', -.05 * w, scanYaw * .32 * w, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('neck', lookUp * w, scanYaw * .68 * w, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('head', lookUp * .45 * w, scanYaw * .45 * w, 0, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('leftShoulder', 0, 0, -.09 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('rightShoulder', 0, 0, .09 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.aimBoneInCharacterFrame('rightUpperArm', 'rightLowerArm', -.34, -.64, .70, w * .42, scratchSceneWorld);
        this.aimBoneInCharacterFrame('rightLowerArm', 'rightHand', .08, .48, .86, w * .44, scratchSceneWorld);
        this.aimBoneInCharacterFrame('leftUpperArm', 'leftLowerArm', .34, -.64, .70, w * .42, scratchSceneWorld);
        this.aimBoneInCharacterFrame('leftLowerArm', 'leftHand', -.08, .48, .86, w * .44, scratchSceneWorld);
      }
    } else if (poseName === 'groove_music') {
      // Natural rhythmic 108 BPM jazz-hop head bob, shoulder groove, and relaxed sway while enjoying the jukebox.
      const w = MathUtils.smoothstep(elapsed, 0, .22) * MathUtils.smoothstep(duration - elapsed, 0, .25);
      if (w > .001) {
        const beatPhase = elapsed * (108 / 60) * Math.PI * 2;
        const nod = (0.5 - 0.5 * Math.cos(beatPhase)) * 0.14;
        const sway = Math.sin(beatPhase * 0.5) * 0.065;
        this.applyCharacterEuler('spine', -.02 * w, sway * .7 * w, sway * .55 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('chest', -.025 * w, sway * .85 * w, -sway * .35 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('neck', nod * .75 * w, -sway * .5 * w, sway * .35 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('head', nod * .55 * w, 0, sway * .25 * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('leftShoulder', 0, 0, (-0.04 + sway * 0.45) * w, scratchSceneWorld, scratchSceneWorldInv);
        this.applyCharacterEuler('rightShoulder', 0, 0, (0.04 + sway * 0.45) * w, scratchSceneWorld, scratchSceneWorldInv);
      }
    }
  }
  play(name,fade=.18,upper=false) {
    const current=upper?'upper':'base';
    if(upper && !name){
      if(this.upper && !this.closing) this.transitionUpper(null,null,fade);
      return;
    }
    const key=(upper?'upper:':'base:')+name;
    if(!this.actions.has(key)){
      const entry=this.library.entries.get(name);if(!entry)throw Error('Missing motion '+name);
      const clip=relativeMotion(entry,this.library.nodes,this,upper);
      const action=(upper?this.upperMixer:this.mixer).clipAction(clip);
      if(entry.meta.loop===false){action.setLoop(LoopOnce,1);action.clampWhenFinished=true;}
      this.actions.set(key,action);
    }
    const next=this.actions.get(key);
    if(this[current]===next && !(upper && this.closing))return;
    if(upper){
      const mask=this.library.entries.get(name).meta.upperMask ?? (['nod_agree','head_shake'].includes(name)?'headOnly':'upperBody');
      this.transitionUpper(next,mask,fade);
      return;
    }
    const old=this[current];next.reset().setEffectiveWeight(1).play();
    if(old && fade>0){old.fadeOut(fade);next.fadeIn(fade);}else if(old)old.stop();
    this[current]=next;if(!upper)this.baseName=name;
  }
  transitionUpper(action,mask,fade) {
    this.layerElapsed=0;
    this.layerDuration=Math.max(0,fade);
    this.closing=!action;
    for(const joint of this.layer){
      joint.start=joint.weight;
      joint.startPose.copy(joint.pose);
      joint.target=action?maskWeight(mask,joint.bone.name):0;
    }
    if(action){
      this.upper?.stop();
      this.upper=action.reset().setEffectiveWeight(1).play();
    }
  }
  blendUpper(dt) {
    if(!this.upper)return;
    this.layerElapsed+=dt;
    const t=this.layerDuration?Math.min(1,this.layerElapsed/this.layerDuration):1;
    this.upperMixer.update(dt);
    this.upperWeight=0;
    for(const joint of this.layer){
      joint.weight=joint.start+(joint.target-joint.start)*t;
      this.upperWeight=Math.max(this.upperWeight,joint.weight);
      if(joint.weight<=0)continue;
      joint.base.copy(joint.bone.quaternion);
      if(!this.closing){
        joint.pose.copy(joint.proxy.quaternion);
        if(joint.start && t<1)joint.pose.slerp(joint.startPose,1-t);
      }else joint.pose.copy(joint.startPose).slerp(joint.proxy.quaternion,t);
      joint.bone.quaternion.slerp(joint.pose,joint.weight);
      joint.applied=true;
    }
    if(this.closing && t===1){this.upper.stop();this.upper=null;this.closing=false;}
  }
  update(dt,face,{automatic=true,micro=true,springs=true,audio={},ik=true,posture=null}={}) {
    dt=Math.max(0,Math.min(.1,dt));
    for(const bone of this.corrections){
      const slot=this.savedPool.get(bone);
      if(slot){bone.quaternion.copy(slot.rot);bone.position.copy(slot.pos);}
    }
    this.corrections.length=0;
    this.savedBones.clear();
    for(const joint of this.layer)if(joint.applied){
      joint.bone.quaternion.copy(joint.base);
      joint.applied=false;
    }
    const meta=this.library.entries.get(this.baseName)?.meta;
    const speed=meta?.clipNominalWalkSpeed;
    const travel=meta?.travel ?? (speed>0);
    if(this.base)this.base.timeScale=!travel||this.speed==null||!(speed>0)?1:this.speed===0?0:Math.max(.45,Math.min(2,this.speed/speed));
    this.mixer.update(dt);this.blendUpper(dt);this.scene.updateMatrixWorld(true);
    if(posture)this.applyPosture(dt,posture);
    if(ik)this.groundFeet();
    if(face)face.tick(dt,{automatic,micro,audio});
    this.scene.updateMatrixWorld(true);
    // three-vrm v3 names its final spring-bone pass update().
    if(springs)this.springs?.update(dt);
  }
  groundFeet() {
    const levels=this.legs.map(l=>soleFloor(this.points[l.side]));
    const min=Math.min(...levels);if(!Number.isFinite(min))return;
    for(const bone of [this.hips,...this.legs.flatMap(l=>[l.upper,l.lower,l.foot])])
      this.recordCorrection(bone);
    const pelvis=Math.max(-.045,Math.min(.015,this.groundY-min));
    localYShift(this.hips,pelvis);
    this.legs.forEach((leg,i)=>{
      const gap=levels[i]-min;
      if(gap>.022 && levels[i]+pelvis>=this.groundY)return;
      solveLeg(leg,this.groundY-soleFloor(this.points[leg.side]));
    });
    const remainder=this.groundY-Math.min(...this.legs.map(l=>soleFloor(this.points[l.side])));
    if(Math.abs(remainder)>.0001)localYShift(this.hips,remainder);
  }
  dispose(){
    this.upperMixer.stopAllAction();this.upperMixer.uncacheRoot(this.upperRig);
    this.mixer.stopAllAction();this.mixer.uncacheRoot(this.scene);
    this.upperRig.clear();this.layer.length=0;this.actions.clear();
  }
}
