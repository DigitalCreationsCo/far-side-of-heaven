import * as T from 'three';

// Broad spill and rear marker reflections remain instanced when the two closest
// pairs of working projectors move on to other traffic.
export function roadLights(game){
  // Keep the standalone siren on a pre-reserved light too. Changing light
  // counts during a chase can force every lit material to relink.
  game.render.lights.reserve?.(false,1);
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`
      varying vec3 beam;
      varying vec2 local;
      void main(){
        beam=instanceColor;
        local=vec2(uv.x*2.-1., 1.-uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 beam;
      varying vec2 local;
      void main(){
        float y=local.y;
        bool front=beam.g>beam.r*.1;
        float width=mix(.43,1.,smoothstep(0.,.68,y));
        float x=local.x/width;
        float nearField=exp(-3.1*x*x);
        float lobe=abs(x)-.34*(1.-y);
        float focus=exp(-8.*lobe*lobe-13.*(y-.443)*(y-.443));
        float strength=front?.36*nearField+.64*focus:nearField;
        strength*=smoothstep(0.,front?.21:.13,y)*(1.-smoothstep(.366,1.011,y));
        strength*=1.-smoothstep(.54,1.,abs(x));
        // Projected low-beam horizon, with a small lift on the kerb side.
        if(front)strength*=1.-smoothstep(.827,.845,y+.071*x);
        gl_FragColor=vec4(beam,strength);
      }`
  });
  const spill=new T.InstancedMesh(geometry,material,448);
  spill.instanceColor=new T.InstancedBufferAttribute(new Float32Array(448*3),3);
  spill.instanceMatrix.setUsage(T.DynamicDrawUsage);spill.instanceColor.setUsage(T.DynamicDrawUsage);
  spill.name='Road light spill';spill.count=0;spill.frustumCulled=false;spill.renderOrder=-289;
  game.scene.add(spill);
  const proxy=new T.Object3D(),slots=[],tmp=new T.Vector3();
  const cameraDir=new T.Vector3(),offset=new T.Vector3(),center=new T.Vector3(),half=new T.Vector3();
  const cam=game.camera.position;
  function facing(v){return v.playerControlled||offset.copy(v.position).sub(cam).dot(cameraDir)>-v.spec.l}
  const rayDir=new T.Vector3(),origin=new T.Vector3();
  const rayOpts={ignore:null,surfaces:false};
  // The ground overlay is only an approximation for a clear, nearly planar
  // stretch of road. Suppress it entirely across barriers, traffic and crests.
  function clearPatch(v,length,width,sign){
    const {physics}=game,s=v.spec;
    if(!physics?.collideOBB||!physics.queryDynamic)return false;
    const c=Math.cos(v.heading),a=Math.sin(v.heading);
    const z=(s.l+length*.5)*sign;
    center.set(a*z,.29-Math.sin(v.groundPitch)*z,c*z).add(v.position);
    half.set(width*.5,.29+Math.abs(Math.sin(v.groundPitch))*length*.5,length*.5);
    const obstacles=physics.queryDynamic(center.x,center.z,Math.hypot(half.x,half.z));
    for(const q of obstacles){
      if(q===v||q.vehicle===v||!q.position)continue;
      const p=q.position,dx=p.x-center.x,dz=p.z-center.z;
      if(p.y>center.y+half.y||p.y+(q.height||1.9)<center.y-half.y)continue;
      const angle=(q.heading||0)-v.heading,cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle));
      const w=q.spec?.w??.29,l=q.spec?.l??.29;
      if(Math.abs(dx*c-dz*a)<half.x+cos*w+sin*l&&Math.abs(dx*a+dz*c)<half.z+cos*l+sin*w)return false;
    }
    if(physics.collideOBB(center,half,v.heading).length)return false;
    for(let i=0;i<2;i++){
      const k=i?1:.45;
      const d=(s.l+length*k)*sign,y=v.position.y-Math.sin(v.groundPitch)*d;
      const road=physics.groundAt(v.position.x+a*d,v.position.z+c*d,y+.38);
      if(!road||Math.abs(road.y-y)>.049)return false;
    }
    return true;
  }
  function pool(v,forward,power){
    const s=v.spec,length=forward?25.7:2.48,width=Math.max(1.69,s.width)*(forward?3.49:1.64);
    if(!clearPatch(v,length,width,forward?1:-1))return;
    const z=(s.l+length*.5)*(forward?1:-1);
    proxy.rotation.set(v.groundPitch,v.heading+(forward?0:Math.PI),v.groundRoll,'YXZ');
    proxy.position.set(Math.sin(v.heading)*z,.022-Math.sin(v.groundPitch)*z,Math.cos(v.heading)*z).add(v.position);
    proxy.scale.set(width,1,length);proxy.updateMatrix();
    const i=spill.count++;spill.setMatrixAt(i,proxy.matrix);
    if(forward){
      const {halogen}=s;
      spill.instanceColor.setXYZ(i,power,power*(halogen ? .61:.81),power*(halogen ? .31:.613));
    }
    else spill.instanceColor.setXYZ(i,power,power*.009,power*.002);
  }
  function projector(index,v,k,power){
    if(!slots[index]){
      const h=game.render.lights.acquireDynamic(()=>9-index,'spot');
      if(!h)return;
      slots[index]=h;
    }
    const {light}=slots[index],s=v.spec;
    const {halogen}=s;
    light.color.setHex(halogen?0xffca91:0xffebce);
    light.angle=.231;light.penumbra=.908;light.decay=2;
    light.intensity=power*(halogen?134:169);
    const lateral=s.bike?0:s.w*.66*k,height=s.bike ? .923:s.hip*.695;
    origin.set(lateral,height,s.bike ? .75:s.l+.139).applyQuaternion(v.quaternion).add(v.position);
    light.position.copy(origin);
    tmp.set(lateral*1.92,height-.709,s.l+19.5);
    light.target.position.copy(tmp.applyQuaternion(v.quaternion).add(v.position));
    // The shared projectors are shadowless. Shorten the throw to the
    // nearest vehicle or roadside object in each lamp's path.
    rayDir.copy(light.target.position).sub(origin).normalize();
    rayOpts.ignore=v;
    const block=game.physics?.raycast?.(origin,rayDir,30,rayOpts);
    light.distance=block?Math.max(.2,block.distance+.36):30;
    light.target.updateMatrixWorld();
  }
  // Gameplay drives emergency spill and sprites during play. Standalone
  // vehicle scenes have the same alternating local light when it is absent.
  let beacon=null;
  function emergency(list,cam){
    let car=null;
    for(const v of list){
      if(v.type==='police'&&v.lights.siren&&!v.destroyed&&cam.distanceToSquared(v.position)<55**2){car=v;break}
    }
    if(!car){beacon?.release();beacon=null;return}
    beacon??=game.render.lights.acquireDynamic(()=>1,'point');
    if(!beacon)return;
    const phase=(game.uniforms.uTime.value*2.45+car.id*.17)%1;
    const sign=phase<.5?-1:1;
    const l=beacon.light;
    l.position.set(.43*sign,car.height+.19,0).applyQuaternion(car.quaternion).add(car.position);
    l.distance=8;l.intensity=phase%.25<.16?48:11;
    l.color.setRGB(sign<0?1:.018,sign<0 ? .012:.095,sign<0 ? .015:1);
  }
  return function update(list){
    const night=game.uniforms.uNight.value,wet=game.uniforms.uWetness.value;
    if(!game.gameplay?.vfx)emergency(list,cam);
    game.camera.getWorldDirection(cameraDir);
    const sky=game.uniforms.uSkyAmbient.value;
    const ambient=sky.g??sky.y??.1;
    const darkness=night*night/(1+11*Math.max(0,ambient-.035));
    const strength=Math.min(1,darkness+.043*wet);
    let nearest=null,second=null,d1=60**2,d2=d1;
    spill.count=0;
    if(night>.065||wet>.32)for(const v of list){
      if(v.spec.air||v.spec.boat||v.destroyed||v.submerged||!v.lights.head||!facing(v))continue;
      const d=v.playerControlled?-1:cam.distanceToSquared(v.position);
      if(d<d1){second=nearest;d2=d1;nearest=v;d1=d}
      else if(d<d2){second=v;d2=d}
    }
    let index=0;
    if(night>.065||wet>.32)for(const v of [nearest,second])if(v){
      for(const k of [-1,1]){
        if(v.spec.bike&&k>0)continue;
        if(v.crush>.092&&v.dent.z>v.spec.front&&k*v.dent.x>.163)continue;
        projector(index++,v,k,strength);
      }
    }
    while(slots.length>index)slots.pop()?.release();
    // The renderer supplies the frustum-visible fleet, nearest first. Bound
    // blocker tests even when an entire parking deck fits into the frame.
    let checked=0;
    if(night>.05||wet>.31)for(const v of list){
      if(v.spec.air||v.spec.boat||v.destroyed||v.submerged||!facing(v)||(!v.lights.head&&!v.lights.brake))continue;
      if(++checked>9)break;
      const distance=cam.distanceToSquared(v.position);
      if(distance>103**2)continue;
      const power=strength*(.143+.071*wet);
      if(v.lights.head&&!(v.crush>.09&&v.dent.z>v.spec.front))pool(v,true,power*((v===nearest||v===second) ? .68 : 1));
      if(distance<51**2&&(v.lights.brake||v.lights.head))pool(v,false,power*(v.lights.brake ? .88:.16));
    }
    spill.visible=!!spill.count;
    if(spill.visible)for(const attr of [spill.instanceMatrix,spill.instanceColor]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,spill.count*attr.itemSize);attr.needsUpdate=true;
    }
  };
}
