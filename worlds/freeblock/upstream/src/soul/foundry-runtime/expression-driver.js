import {Euler, Quaternion, MathUtils} from 'three';

const tracking={upperChest:.12,neck:.28,head:.52,leftEye:.28,rightEye:.28};
const scratch=new Euler(0,0,0,'YXZ'), change=new Quaternion(), parentWorld=new Quaternion();
const toRad=MathUtils.degToRad;
const clampWeight = value => MathUtils.clamp(Number.isFinite(value) ? value : 0, 0, 1);
const isMouth = name => /^(mouth|jaw|tongue)/.test(name);
const roundKeys = new Set(['mouthPucker', 'mouthFunnel']);
const wideKeys = new Set(['mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight']);
const lipOpening = new Set(['mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight']);

function mouthWeights(weights, manual, audio, speechMix) {
  const keys = Object.keys(weights).filter(isMouth);
  const read = key => clampWeight(audio[key]);
  const round = Math.max(...[...roundKeys].map(read));
  const wide = Math.max(...[...wideKeys].map(read));
  const pressure = Math.max(read('mouthPressLeft'), read('mouthPressRight'), read('mouthClose'));
  const closing = MathUtils.smoothstep(pressure, .045, .23);
  const opening = MathUtils.smoothstep(read('jawOpen'), .05, .38);
  const lipRound = MathUtils.smoothstep(round, .025, .30);
  const lipWide = MathUtils.smoothstep(wide, .025, .28);

  if (speechMix > 0) for (const key of keys) {
    const supplied = read(key);
    let emotion = clampWeight(manual[key]);
    let ceiling = 1;
    if (key === 'jawOpen') {
      // Keep the authored jaw opening while a phoneme owns articulation.
      weights[key] = MathUtils.lerp(weights[key], Math.min(.50, supplied) * (1 - closing), speechMix);
      continue;
    }
    if (roundKeys.has(key)) {
      emotion *= .24 * (1 - lipWide) * (1 - closing) * (1 - .80 * opening);
      ceiling = .60;
    } else if (wideKeys.has(key)) {
      emotion *= .38 * (1 - lipRound) * (1 - closing);
      ceiling = .51;
    } else if (key === 'mouthClose' || key.startsWith('mouthPress')) {
      // The fitted mouthClose moves 36.5 mm against 39.4 mm of jawOpen.
      // Manual compression yields so it cannot cancel a spoken vowel.
      emotion *= .04 * (1 - opening) * (1 - closing);
      ceiling = key === 'mouthClose' ? .10 : .45;
    } else if (lipOpening.has(key)) {
      emotion *= .16 * (1 - closing) * (1 - .55 * opening);
      ceiling = .29;
    } else {
      emotion *= .12 * (1 - closing) * (1 - .65 * opening) * (1 - .75 * lipRound);
      if (key.startsWith('jaw') || key.startsWith('tongue')) ceiling = .17;
    }
    weights[key] = MathUtils.lerp(weights[key], Math.min(ceiling, supplied + emotion), speechMix);
  }

  if (speechMix > 0) {
    // Speech chooses the direction, while near-neutral emotion can still move the lips.
    const speechStrength = MathUtils.smoothstep(Math.max(round, wide), .025, .14);
    const mixedRound = Math.max(...[...roundKeys].map(key => weights[key] || 0));
    const mixedWide = Math.max(...[...wideKeys].map(key => weights[key] || 0));
    const balance = round - wide + (mixedRound - mixedWide) * (1 - speechStrength);
    const roundKeep = MathUtils.lerp(1, MathUtils.smoothstep(balance, 0, .12), speechMix);
    const wideKeep = MathUtils.lerp(1, MathUtils.smoothstep(-balance, 0, .12), speechMix);
    const funnel = read('mouthFunnel');
    if (Object.hasOwn(weights,'mouthPucker')) weights.mouthPucker *= roundKeep;
    if (Object.hasOwn(weights,'mouthFunnel')) {
      // The modest sibilant funnel is compatible with spread and needs no manual boost.
      const articulation = wide > round && funnel <= .18 ? funnel * speechMix : 0;
      weights.mouthFunnel = Math.max(articulation, weights.mouthFunnel * roundKeep);
    }
    for (const key of wideKeys) if (Object.hasOwn(weights,key)) weights[key] *= wideKeep;
  }

  for (const side of ['Left', 'Right']) {
    const smile = 'mouthSmile' + side, frown = 'mouthFrown' + side;
    const opposition = Math.min(clampWeight(weights[smile]), clampWeight(weights[frown]));
    if (!opposition) continue;
    // A vowel's smile is part of the speech shape. Frown can use the remaining range.
    if (read(smile)) weights[frown] = Math.max(0, weights[frown] - opposition);
    else {
      weights[smile] -= opposition;
      weights[frown] -= opposition;
    }
  }
}

const inverseGaze = new Quaternion();
export class ExpressionDriver {
  constructor(gltf,random=Math.random) {
    this.vrm=gltf.userData.vrm;
    this.manager=this.vrm?.expressionManager;
    this.random=random;
    this.clock=0;this.nextBlink=2+random()*3;this.blinkStart=-1;
    this.nextSaccade=.6;this.saccade=[0,0];this.gaze=[0,0];
    this.manual={};this.speechMix=0;this.active=new Set();this.meshes=[];this.joints=[];
    gltf.scene.traverse(node=>{
      if (node.morphTargetDictionary) this.meshes.push(node);
      if (node.isBone && Object.hasOwn(tracking,node.name)) this.joints.push({node,last:new Quaternion()});
    });
  }
  setGaze(x,y) {
    if (Math.hypot(x-this.gaze[0],y-this.gaze[1])>.6) this.blinkStart=this.clock;
    this.gaze=[x,y];
  }
  clearOffsets() {
    for (const joint of this.joints) {
      joint.node.quaternion.premultiply(joint.last.invert());
      joint.last.identity();
    }
  }
  tick(dt,{automatic=true,micro=true,audio={}}={}) {
    this.clock+=dt;
    if (automatic && this.clock>=this.nextBlink) {
      this.blinkStart=this.clock;this.nextBlink=this.clock+2+this.random()*4;
    }
    if (micro && this.clock>=this.nextSaccade) {
      const angle=this.random()*Math.PI*2, amount=toRad(1+2*this.random());
      this.saccade=[Math.cos(angle)*amount,Math.sin(angle)*amount];this.nextSaccade=this.clock+.45+this.random()*1.3;
    }
    const t=(this.clock-this.blinkStart)/.16;
    const blink=automatic && t>=0 && t<1 ? Math.sin(t*Math.PI) : 0;
    const weights = Object.fromEntries(Object.entries(this.manual).map(([name,value]) => [name,clampWeight(value)]));
    for (const [name,value] of Object.entries(audio)) {
      if (name === 'browInnerUp' && Object.hasOwn(this.manual,name)) continue;
      weights[name] = clampWeight((weights[name] || 0) + clampWeight(value));
    }
    for (const side of ['Left','Right']) weights['eyeBlink'+side]=Math.max(blink,weights['eyeBlink'+side]||0);
    // Couple subtle ARKit eye-look morphs with gaze so eye contact reads clearly in close-ups.
    const gx = MathUtils.clamp(this.gaze[0], -1.2, 1.2);
    const gy = MathUtils.clamp(this.gaze[1], -.8, .8);
    const eyeH = Math.min(.45, Math.abs(gx) * .38);
    const eyeV = Math.min(.38, Math.abs(gy) * .42);
    if (eyeH > .01) {
      if (gx > 0) {
        weights.eyeLookOutLeft = Math.max(weights.eyeLookOutLeft || 0, eyeH);
        weights.eyeLookInRight = Math.max(weights.eyeLookInRight || 0, eyeH);
      } else {
        weights.eyeLookOutRight = Math.max(weights.eyeLookOutRight || 0, eyeH);
        weights.eyeLookInLeft = Math.max(weights.eyeLookInLeft || 0, eyeH);
      }
    }
    if (eyeV > .01) {
      if (gy > 0) {
        weights.eyeLookUpLeft = Math.max(weights.eyeLookUpLeft || 0, eyeV);
        weights.eyeLookUpRight = Math.max(weights.eyeLookUpRight || 0, eyeV);
      } else {
        weights.eyeLookDownLeft = Math.max(weights.eyeLookDownLeft || 0, eyeV);
        weights.eyeLookDownRight = Math.max(weights.eyeLookDownRight || 0, eyeV);
      }
    }
    const speech = Object.entries(audio).some(([name,value]) => isMouth(name) && value > .001);
    this.speechMix = speech ? 1 : Math.max(0,this.speechMix-dt/.12);
    mouthWeights(weights,this.manual,audio,this.speechMix);
    for (const name of new Set([...this.active,...Object.keys(weights)])) {
      const value=MathUtils.clamp(weights[name]||0,0,1);
      if (this.manager?.getExpression(name)) this.manager.setValue(name,value);
      else for (const mesh of this.meshes) {
        const index=mesh.morphTargetDictionary[name]; if (index!==undefined) mesh.morphTargetInfluences[index]=value;
      }
    }
    this.active=new Set(Object.keys(weights));
    this.manager?.update();
    const orientation = this.gazeFrame?.getWorldQuaternion(this.gazeOrientation);
    for (const joint of this.joints) {
      const {node}=joint, eye=node.name.endsWith('Eye'), weight=tracking[node.name];
      const yaw=weight*this.gaze[0]*.62+(eye&&micro?this.saccade[0]:0);
      const pitch=weight*this.gaze[1]*.38+(eye&&micro?this.saccade[1]:0);
      node.parent.getWorldQuaternion(parentWorld);
      change.setFromEuler(scratch.set(-pitch,yaw,0,'YXZ'));
      if (orientation) change.premultiply(orientation).multiply(inverseGaze.copy(orientation).invert());
      joint.last.copy(parentWorld).invert().multiply(change).multiply(parentWorld);
      node.quaternion.premultiply(joint.last);
    }
    return weights;
  }
}
