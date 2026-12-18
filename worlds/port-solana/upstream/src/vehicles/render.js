import * as T from 'three';
import {airframe} from './hulls.js';
import {container} from './lifting.js';
import {Builder} from './geometry.js';
import {skyAtlas} from './markings.js';
import {depthFinish,finishes} from './finish.js';

function model(s,lod,scratch){
  const b=new Builder(lod,scratch[0]),g=lod>1?b:new Builder(lod,scratch[1]);
  if(s.container)container(b);
  else airframe(b,g,s);
  return (b===g?[b]:[b,g]).filter(obj=>obj.count).map(obj=>obj.geometry());
}

export function fleetRenderer(game){
  const mats=finishes(game,skyAtlas()),depth=depthFinish(),levels=new Map(),pools=[],size=224;
  const group=new T.Group();group.name='Traffic';game.scene.add(group);
  const stats={calls:0,triangles:0,visible:0};
  const scratch=[{},{}];
  function batch(s,lod){
    const arrays=['drive','ride','signals','wound','motion'].map(()=>new T.InstancedBufferAttribute(new Float32Array(4*size),4).setUsage(T.DynamicDrawUsage));
    const meshes=model(s,lod,scratch).map((geometry,i)=>{
      for(const [k,name] of ['drive','ride','signals','wound','motion'].entries())geometry.setAttribute(name,arrays[k]);
      const mesh=new T.InstancedMesh(geometry,mats[i],size);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*size),3).setUsage(T.DynamicDrawUsage);
      mesh.visible=false;mesh.frustumCulled=false;mesh.castShadow=i===0&&lod<=1;mesh.receiveShadow=true;
      if(mesh.castShadow)mesh.customDepthMaterial=depth;
      mesh.name=s.name+' '+lod+(i?' glass':'');group.add(mesh);return mesh;
    });
    // Share the instance streams between shell and glazing. Keep persistent
    // upload ranges so traffic updates only transfer the occupied prefix.
    const base=meshes[0];
    for(const mesh of meshes){mesh.instanceMatrix=base.instanceMatrix;mesh.instanceColor=base.instanceColor}
    arrays.push(base.instanceMatrix,base.instanceColor);
    const ranges=arrays.map(()=>({start:0,count:0}));
    return {meshes,arrays,ranges,n:0,triangles:meshes.reduce((sum,m)=>sum+m.geometry.index.count/3,0),
      shadow:base.castShadow?base.geometry.index.count/3:0,cost:0};
  }
  function prepare(s){
    if(levels.has(s))return;
    // Colour, wear, rim finish and fittings vary per instance, so the four
    // immutable meshes can serve every seed of this class.
    const group=[];
    for(let i=0;i<4;i++){
      const entry=batch(s,i);group.push(entry);pools.push(entry);
    }
    levels.set(s,group);
  }
  const podBatch=batch({container:true,name:'Freight pod'},1);
  pools.push(podBatch);
  function submit(car,p,fade){
    const {spec:s,object,lights,doors}=car;
    if(p.n>=size)return;
    const index=p.n++,a=p.arrays;
    p.meshes[0].setMatrixAt(index,object.matrix);p.meshes[0].setColorAt(index,car.color);
    a[0].setXYZW(index,s.type==='skimmer'?car.roll:car.steering,car.phase,doors[0],doors[1]);
    const f=car.flight;
    if(f)a[1].setXYZW(index,f.gear,f.thrust,f.nozzle,f.transition);
    else a[1].setXYZW(index,1,1,0,car.railEnd||0);
    const bits=+!!lights.head+2*!!lights.brake+4*!!lights.reverse+8*!!lights.indicatorL+16*!!lights.indicatorR+32*!!lights.siren+64*car.brokenWindows+2048*!!car.engineRunning+(s.rail?(car.railDirection<0?8192:4096):0);
    const wear=(s.type==='hauler'||s.type==='air_taxi')?.56+.43*car.variation:car.variation;
    const phase=(car.id*17%100)*.001;
    a[2].setXYZW(index,bits+phase,wear,car.charred?-1:car.health*.001,car.speed);
    a[3].setXYZW(index,car.dent.x,car.dent.y,car.dent.z,car.crush);
    a[4].setXYZW(index,fade,s.type==='skimmer'?car.controls.steer:s.tilt,+!!car.cargoAttached,doors[2]||0);
  }
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),ball=new T.Sphere();
  const sorted=[],distant=[];
  // Sort only the part of the list for which distance affects geometry.
  // Stable, reusable bins avoid allocating a sort buffer for every traffic
  // submission and keep distant lights in their original order.
  const bins=Array.from({length:73},()=>[]);
  function collect(){
    for(const bin of bins){
      for(let i=1;i<bin.length&&bin!==bins[72];i++){
        const v=bin[i];let j=i;
        while(j>0&&bin[j-1].viewDistance>v.viewDistance){bin[j]=bin[j-1];j--}
        bin[j]=v;
      }
      for(let j=0;j<bin.length;j++)sorted.push(bin[j]);
      bin.length=0;
    }
  }
  function draw(list,pods){
    const cam=game.camera;
    const quality=game.render.quality,scale=quality==='low'?1.54:quality==='medium'?1.23:quality==='ultra' ? .84:1;
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    stats.calls=stats.triangles=stats.visible=0;
    // Allow the full set of shadow redraws for each opaque caster, even
    // when the engine can cull it from several cascades. Leave 33k for FX.
    const budget=937000;
    const sun=game.render.sun,passes=game.renderer?.shadowMap?.enabled&&sun?.castShadow?(sun.shadow?.depths?.length||1):0;
    for(const p of pools){p.n=0;p.cost=p.triangles+p.shadow*passes}
    sorted.length=distant.length=0;
    const daylight=game.uniforms.uNight.value<.77;
    for(const car of list){
      const {spec:s,position}=car;
      if(car.viewFade===1)continue;
      const dist2=cam.position.distanceToSquared(position);
      if(dist2>(s.rail?2100:1340)**2){
        if(daylight&&dist2<3200**2&&!s.rail&&!s.drone&&car.engineRunning&&car.speed>3&&frustum.containsPoint(position))distant.push(car);
        continue;
      }
      ball.center.copy(position);ball.center.y+=s.height*.5;ball.radius=s.l+s.w*.48+.34;
      if(!frustum.intersectsSphere(ball))continue;
      car.viewDistance=Math.sqrt(dist2)*scale*(s.bus||s.rail ? .52:s.drone?1.69:1);
      bins[Math.min(72,Math.floor(car.viewDistance*.5))].push(car);
    }
    // In very dense queues restrict the projected detail bands while always keeping
    // nearby vehicles at full fidelity. Smooth thresholds avoid flicker at rank changes.
    collect();
    const near=Math.min(15,sorted[5]?.viewDistance??15);
    const medium=Math.min(46,sorted[34]?.viewDistance??46);
    const far=Math.min(142,sorted[172]?.viewDistance??142);
    const range0=Math.max(near,.01),range1=Math.max(range0+.01,medium),range2=Math.max(range1+.01,far);
    let submitted=0;
    for(const car of sorted){
      const {object,spec:s,viewDistance:d}=car;
      object.updateMatrix();
      // Extrapolate between reduced-rate distant physics steps.
      if(car.accum>0){
        const e=object.matrix.elements;
        e[12]+=car.velocity.x*car.accum;e[13]+=car.velocity.y*car.accum;e[14]+=car.velocity.z*car.accum;
      }
      let lod=d<range0?0:d<range1?1:d<range2?2:3;
      let fade=lod===0?(range0-d)*.36:lod===1?(range1-d)*.12:lod===2?(range2-d)*.052:1;
      const remaining=sorted.length-stats.visible-1;
      const parts=levels.get(s);
      let cost=parts[lod].cost;
      if(fade<1)cost+=parts[lod+1].cost;
      while(lod<3&&submitted+cost+remaining*174>budget){
        lod++;fade=1;cost=parts[lod].cost;
      }
      submitted+=cost;
      // Do not let a second LOD fill the gaps in the screen-door mask.
      if(car.viewFade>0)submit(car,parts[lod],1-car.viewFade);
      else{
        submit(car,parts[lod],Math.min(1,fade));
        if(fade<1)submit(car,parts[lod+1],-fade);
      }
      stats.visible++;
    }
    for(const pod of pods){
      if(cam.position.distanceToSquared(pod.position)>364**2)continue;
      ball.center.copy(pod.position);ball.radius=4.871;
      if(!frustum.intersectsSphere(ball)||submitted+podBatch.cost>budget)continue;
      submitted+=podBatch.cost;
      submit(pod,podBatch,1);
    }
    stats.cascadeBudgetUsed=submitted;
    for(const p of pools){
      for(const mesh of p.meshes){
        mesh.count=p.n;mesh.visible=!!p.n;
        if(!p.n)continue;
        stats.calls++;
      }
      if(!p.n)continue;
      for(let j=0;j<p.arrays.length;j++){
        const attr=p.arrays[j],range=p.ranges[j];
        range.count=p.n*attr.itemSize;
        attr.updateRanges[0]=range;
        attr.needsUpdate=true;
      }
      stats.triangles+=p.n*p.triangles;
    }
  }
  return {draw,stats,prepare,sorted,distant,frustum,finishBaking(){scratch.length=0}};
}
