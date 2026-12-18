import * as T from 'three';

// Decals use the existing relief and afterglow programs. Each sign in
// "fade" selects one of the last two rows of the print atlas. The remaining
// value carries pressure. Nothing is drawn when the beach has been idle.
export function footfalls(game,root,sand,uniforms,relief,glow) {
  const limit=44, life=36;
  const foot=new T.PlaneGeometry(.68,.59).rotateX(-Math.PI/2);
  const marks=Array.from({length:limit},()=>({born:-Infinity,pose:new T.Matrix4()}));
  function batch(mat,order) {
    const shape=foot.clone();
    const fade=new T.InstancedBufferAttribute(new Float32Array(limit),1);
    shape.setAttribute('fade',fade.setUsage(T.DynamicDrawUsage));
    const mesh=new T.InstancedMesh(shape,mat,limit);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name=order===9?'Phosphorescent footfalls':'Fresh sole impressions';
    mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
    mesh.userData.shadow='none';mesh.renderOrder=order;
    root.add(mesh);
    return mesh;
  }
  const tracks=batch(relief,1),light=batch(glow,9);
  let head=0,last=-Infinity,prior=-1;
  function stamp(c,side,phase,t) {
    const p=c.position,scale=c.scale||1,run=c.run||0,a=c.heading;
    // The animation phase records successive heel strikes at 0 and 0.5.
    // Project the flat of the supporting sole a little ahead of the ankle.
    const stride=c.stride||1.4;
    const reach=((.258*stride)*(1-run)+.274*run-stride*phase+.062)*scale;
    const offset=side*((c.body?.hip||.105)-.027-.012*run)*scale;
    const x=p.x+Math.sin(a)*reach+Math.cos(a)*offset;
    const z=p.z+Math.cos(a)*reach-Math.sin(a)*offset;
    const shore=x-game.city.shoreX(z);
    if(shore< -54||shore>5)return;
    const y=sand(x,z);
    if(!Number.isFinite(x+y+z)||Math.abs(y-p.y)>.14)return;
    const mark=marks[head];head=(head+1)%limit;
    mark.born=last=t;mark.side=side;
    mark.wet=T.MathUtils.smoothstep(shore,-7.5,-2.4);
    mark.life=shore>-.7?2.7:life-24*mark.wet;
    mark.impact=T.MathUtils.smoothstep(shore,-4.3,-.78)*(.79+.65*run);
    const sx=sand(x+.25,z)-sand(x-.25,z),sz=sand(x,z+.25)-sand(x,z-.25);
    const angle=a+side*.052,cos=Math.cos(angle)*scale,sin=Math.sin(angle)*scale;
    mark.pose.set(cos,0,sin,x, 2*(sx*cos-sz*sin),1,2*(sx*sin+sz*cos),y+.011,
                  -sin,0,cos,z, 0,0,0,1);
  }
  function pack(mesh,m,pressure) {
    const n=mesh.count++;
    mesh.setMatrixAt(n,m.pose);
    mesh.geometry.attributes.fade.array[n]=m.side*(2+pressure);
  }
  function upload(mesh) {
    mesh.visible=mesh.count>0;
    if(!mesh.visible)return;
    mesh.instanceMatrix.needsUpdate=true;
    mesh.geometry.attributes.fade.needsUpdate=true;
  }
  return function update(){
    const t=game.uniforms.uTime.value,c=game.player?.character;
    if(c?.position?.x>1100&&Math.abs(c.position.z)<1495&&c.grounded&&c.alive&&
       !c.transition&&!c.rag&&!game.player.vehicle&&Number.isFinite(c.phase)){
      const step=(c.phase+.94)%1;
      if(prior>=0&&c.speed>.16&&Math.floor(2*step)!==Math.floor(2*prior))
        stamp(c,step<.5?1:-1,step%.5+.06,t);
      prior=step;
    }else prior=-1;
    if(t-last>life&&!tracks.visible&&!light.visible&&!uniforms.pulseCount.value)return;
    const eye=game.camera.position,night=game.uniforms.uNight.value;
    tracks.count=light.count=0;
    let count=0;
    for(let k=0;k<limit;k++){
      const m=marks[(head-1-k+limit)%limit],age=t-m.born;
      if(age<0||age>=m.life)continue;
      const e=m.pose.elements,x=e[12],z=e[14];
      if((x-eye.x)**2+(z-eye.z)**2>40*40)continue;
      if(age<1.25&&m.impact>0&&count<4)
        uniforms.pulses.value[count++].set(x,z,age,m.impact);
      pack(tracks,m,1-T.MathUtils.smoothstep(age,m.life*.59,m.life));
      if(m.wet>0&&age<6&&night>.045)pack(light,m,m.wet*(1-T.MathUtils.smoothstep(age,.31,6)));
    }
    uniforms.pulseCount.value=count;
    upload(tracks);upload(light);
  };
}
