import * as T from 'three';

// Analytic short-range occlusion for the space between asphalt and the chassis.
// The wheel contacts follow the surveyed surfaces independently on ramps.
export function createContacts(g){
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI*.5);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`
      varying vec2 q;varying vec3 data;
      void main(){
        q=uv*2.-1.;data=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 q;varying vec3 data;
      void main(){
        vec2 d=abs(q);
        float edge=mix(length(d),length(max(d-vec2(.34,.49),0.)*vec2(1.51,1.96)),data.g);
        float density=1.-smoothstep(.0,1.,edge);
        gl_FragColor=vec4(.001,.0015,.002,density*data.x);
      }`
  });
  const capacity=1500;
  const mesh=new T.InstancedMesh(geometry,material,capacity);
  mesh.frustumCulled=false;mesh.renderOrder=-300;mesh.name='Ground contacts';
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  mesh.count=0;
  g.scene.add(mesh);
  const proxy=new T.Object3D(),eye=g.camera.position;
  const add=(x,y,z,sx,sz,angle,intensity,chassis=0,pitch=0,roll=0)=>{
    if(mesh.count>=capacity)return;
    proxy.position.set(x,y+.009,z);proxy.scale.set(sx,1,sz);proxy.rotation.set(pitch,angle,roll,'YXZ');
    proxy.updateMatrix();mesh.setMatrixAt(mesh.count,proxy.matrix);
    mesh.instanceColor.setXYZ(mesh.count++,intensity,chassis,0)
  };
  return ()=>{
    mesh.count=0;
    if(g.params.contacts==='0')return;
    if(g.vehicles)for(const v of g.vehicles.list){
      const p=v.position,wheels=v.wheels,d=eye.distanceToSquared(p);
      if(!wheels?.length||d>220**2||v.submerged)continue;
      let floor=0;
      for(const w of wheels)floor+=w.contactPoint.y;
      floor/=wheels.length;
      const strength=.735*(1-T.MathUtils.smoothstep(d,145**2,220**2))*(1-T.MathUtils.smoothstep(p.y-floor,.12,1.5));
      add(p.x,floor,p.z,v.width*1.53,v.length*1.28,v.heading,strength,1,v.groundPitch,v.groundRoll);
      if(d<72**2)for(const w of wheels)if(w.grounded){
        const q=w.contactPoint;
        add(q.x,q.y,q.z,.83,1.12,v.heading,.92,0,v.groundPitch,v.groundRoll)
      }
    }
    if(g.characters)for(const c of g.characters.peds){
      if(c.vehicle||!c.object.visible||c.grounded===false||eye.distanceToSquared(c.position)>84**2)continue;
      const {x,y,z}=c.position;
      add(x,y,z,.96,.76,c.heading,.66)
    }
    mesh.visible=mesh.count>0;
    if(mesh.visible){
      for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
        a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true
      }
    }
  }
}
