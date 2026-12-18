import * as T from 'three';
import {colour} from './props.js';
import {clamp} from './common.js';
const up=new T.Vector3(0,1,0),zaxis=new T.Vector3(0,0,1);
export function energy(game,fx){
  const traces=[],marks=[],bolts=[],rng=game.rng('gameplay/ion');
  const transform=new T.Object3D(),c=new T.Color(),tmp=new T.Vector3();
  const material=new T.MeshBasicMaterial({blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false});
  function batch(geo,count){
    const b=new T.InstancedMesh(geo,material,count);b.count=0;b.visible=false;b.frustumCulled=false;
    b.name='Field emission';game.scene.add(b);return b;
  }
  const lines=batch(new T.CylinderGeometry(1,1,1,8,1,true),160);
  const spots=batch(new T.IcosahedronGeometry(1,1),80);
  const after=batch(new T.RingGeometry(.44,1,24),50);
  function write(mesh,col,intensity){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    transform.updateMatrix();mesh.setMatrixAt(mesh.count,transform.matrix);
    mesh.setColorAt(mesh.count++,c.copy(col).multiplyScalar(intensity));
  }
  const palette=Object.fromEntries(Object.entries(colour).map(([id,value])=>[id,new T.Color(value)]));
  function trace(id,from,to,hit){
    const tint=palette[id]||palette.pulse;
    const dir=to.clone().sub(from),d=dir.length();if(d<.001)return;
    dir.divideScalar(d);
    const v={id,from:from.clone(),to:to.clone(),hit,dir,d,t:0,tint,wide:id==='rail'?.029:id==='plasma'?.05:.018,
      duration:id==='rail'?.214:id==='lance'?.19:.157};
    if(id==='plasma')bolts.push(v);
    else {traces.push(v);impact(v)}
    fx.pool.put(2,from,0,0,0,0,0,0,.091,.24,.63,1,0,tint.r*10,tint.g*10,tint.b*10,.75);
    fx.flash?.(from,8,4,.099,tint);
    game.gameplay.activities?.disturb?.(from);
  }
  function impact(v){
    if(!v.hit)return;
    const {to,hit,id}=v,n=hit.normal||up,wide=id==='plasma';
    if(hit.entity?.role||hit.tag==='ped')return;
    fx.spawn('spark',to,{normal:n,scale:wide?1.38:.54,count:wide?39:13});
    if(hit.tag!=='water'&&(!hit.entity||hit.entity.object?.isObject3D)){
      const anchor=hit.entity?.object;
      if(!anchor)fx.decal('scorch',to,n,wide?1.17:.47,rng()*6.28);
      if(marks.length>26)marks.shift();
      const mark={p:to.clone().addScaledVector(n,.021),n:n.clone(),r:wide?.284:.122,t:0};
      if(anchor){
        mark.anchor=anchor;mark.local=anchor.worldToLocal(mark.p.clone());
        mark.axis=mark.n.clone().applyQuaternion(anchor.quaternion.clone().invert());
      }
      marks.push(mark);
    }
    fx.flash?.(to,wide?46:11,wide?8:4,.21,v.tint);
  }
  function beam(a,b,w,tint,glow){
    tmp.subVectors(b,a);const d=tmp.length();if(d<.001)return;
    transform.position.lerpVectors(a,b,.5);transform.quaternion.setFromUnitVectors(up,tmp.divideScalar(d));
    for(const [r,k] of [[.52,18],[1.54,2.1],[3.5,.37],[6,.099]]){
      transform.scale.set(r*w,d,r*w);write(lines,tint,glow*k);
    }
  }
  function update(dt){
    if(!traces.length&&!bolts.length&&!marks.length&&!lines.visible&&!spots.visible&&!after.visible)return;
    lines.count=spots.count=after.count=0;
    for(let i=bolts.length-1;i>=0;i--){
      const v=bolts[i],d=(v.t+=dt)*51;
      if(d>=v.d){impact(v);v.hit?.arrive?.();bolts.splice(i,1);continue}
      const p=transform.position.copy(v.from).addScaledVector(v.dir,d);
      transform.scale.setScalar(.11);write(spots,v.tint,19);
      fx.pool.put(2,p,0,0,0,0,0,0,.159,.63,1.2,.99,0,7,.8,.19,.7);
      const a=v.from.clone().addScaledVector(v.dir,Math.max(0,d-1.9));
      beam(a,p.clone(),v.wide,v.tint,.95);
    }
    for(let i=traces.length-1;i>=0;i--){
      const v=traces[i],life=1-(v.t+=dt)/v.duration;
      if(life<=0){traces.splice(i,1);continue}
      beam(v.from,v.to,v.wide*(2-life),v.tint,life*life);
      if(v.id==='lance'||v.id==='rail'){
        const q=transform.position;
        transform.quaternion.setFromUnitVectors(zaxis,v.dir);
        for(let j=0;j<7;j++){
          q.copy(v.from).addScaledVector(v.dir,v.d*(j+1-life)/7);
          transform.scale.setScalar(.024+.123*(1-life));write(after,v.tint,.56*life);
        }
      }
      if(v.d>1)game.render?.heat?.emit?.({position:v.from,direction:v.dir,radius:.164,length:Math.min(v.d,19),strength:life*.44});
    }
    for(let i=marks.length-1;i>=0;i--){
      const m=marks[i],life=clamp(1-(m.t+=dt)/4.82);
      if(life<=0||m.anchor&&!m.anchor.parent){marks.splice(i,1);continue}
      if(m.anchor){
        m.p.copy(m.local).applyMatrix4(m.anchor.matrixWorld);
        m.n.copy(m.axis).applyQuaternion(m.anchor.quaternion);
      }
      transform.position.copy(m.p);transform.quaternion.setFromUnitVectors(zaxis,m.n);
      transform.scale.set(m.r,m.r,.019);
      c.setRGB(12*life**3,3*life**5,.56*life**8);write(after,c,1);
      transform.scale.set(m.r*.7,m.r*.7,.017);write(spots,c,1.61);
      if(life>.45)game.render?.heat?.emit?.({position:m.p,direction:up,length:.62,radius:.21,strength:life*.64});
    }
    for(const b of [lines,spots,after]){
      b.visible=!!b.count;if(b.visible){b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true}
    }
  }
  return {trace,marks,traces,bolts,update};
}
