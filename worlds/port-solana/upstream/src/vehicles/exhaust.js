import * as T from 'three';
import {clamp} from './geometry.js';

// All jets, including the canted steering motors, share one tapered volume.
// The separate annular wash uses world-space noise advected along each radius.
const noise=`
float hash(vec2 p){p=fract(p*vec2(.1031,.11369));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
float value(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;
function layer(game,name,geo,size,vertex,fragment,additive=true){
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:additive?T.AdditiveBlending:T.NormalBlending,
    uniforms:{clock:game.uniforms.uTime,night:game.uniforms.uNight},
    vertexShader:'uniform float clock;varying vec3 param;varying vec2 st;varying float density;void main(){param=instanceColor;st=uv;density=1.;'+vertex+'}',
    fragmentShader:'uniform float clock,night;varying vec3 param;varying vec2 st;varying float density;\n'+fragment});
  mat.forceSinglePass=true;
  const mesh=new T.InstancedMesh(geo,mat,size);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;mesh.renderOrder=4;mesh.name=name;mesh.visible=false;
  game.scene.add(mesh);
  return mesh;
}
const mixed=`
  vec3 p=position;
  vec3 n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*vec3(position.x,0.,position.z));
  density=pow(max(.0,dot(n,normalize(-(modelViewMatrix*instanceMatrix*vec4(p,1.)).xyz))),1.5);
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
`;
export function exhaust(game){
  game.render.lights?.reserve?.(true,1);
  game.render.lights?.reserve?.(false,1);
  const jet=layer(game,'Ion exhaust',new T.CylinderGeometry(.01,1,1,16,5,true).translate(0,.5,0),64,mixed,`
    void main(){
      float v=st.y;
      float ring=.84+.16*cos(34.*v-17.*clock+13.*param.y);
      float hot=pow(1.-v,6.)*ring*(.8+.2*sin(6.2832*st.x));
      vec3 c=mix(vec3(.18,.48,.92),vec3(.45,.88,1.),hot);
      gl_FragColor=vec4(c*param.x*(.42+hot*3.7)*ring,density*pow(1.-v,2.03)*.264);
    }`);
  const wash=layer(game,'Rotor downwash',new T.PlaneGeometry(2,2,26,26).rotateX(-Math.PI/2),10,`
    vec3 p=position;
    float r=length(p.xz);
    float lift=max(0.,1.-abs(.65-r)*3.);
    p.y=lift*lift*param.x*(.43+.32*sin(35.*r-clock*8.+p.x*13.)+.22*cos(16.*p.z+clock*3.));
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);`,noise+`
    void main(){
      vec2 p=st*2.-1.;
      float radius=length(p);if(radius>1.)discard;
      vec2 d=p/(radius+.001);
      float r=radius-.23*clock+.086*value(p*8.+clock*.521);
      vec2 a=d*11.;
      float f=value(a+15.*r)+.5*value(a*4.+31.*r)+.25*value(a*11.+87.*r);
      float wave=.5+.5*sin(49.*r+f*3.);
      float mist=smoothstep(.28,.63,radius)*(1.-smoothstep(.64,1.,radius));
      float turb=value(3.*d+vec2(r,2.*r)+param.z*4.)*.7+value(a+2.5*r)*.3;
      float body=smoothstep(.079,.472,radius)*(1.-smoothstep(.429,.982,radius));
      float dust=body*(.098+.497*turb)*(.58+.639*f);
      float density=mix(dust,(.18+.49*wave+.54*smoothstep(.66,1.48,f))*mist,param.y);
      float foam=pow(wave,5.)*smoothstep(.3,.89,f)*smoothstep(.11,.42,radius)*(1.-smoothstep(.58,.996,radius));
      vec3 c=mix(vec3(.59,.49,.39),vec3(.63,.814,.831),param.y);
      gl_FragColor=vec4(c*(1.-.85*night),clamp(param.x*(.39*density+.57*foam*param.y),0.,.82));
    }`,false);
  // Airborne droplets and grit leave the contact ring ballistically. Seed
  // attributes are immutable and the same wash transforms drive both passes.
  const sprayGeo=new T.BufferGeometry(),corners=[],seeds=[],faces=[];
  for(let i=0;i<194;i++){
    const n=i*4,az=(i*.618033989)%1,seed=(i*.3327631)%1;
    for(const k of [-1,1])for(const j of [-1,1]){
      corners.push(k,j,(i*.753772)%1);seeds.push(az,seed);
    }
    faces.push(n,n+2,n+1,n+1,n+2,n+3);
  }
  sprayGeo.setAttribute('position',new T.Float32BufferAttribute(corners,3));
  sprayGeo.setAttribute('uv',new T.Float32BufferAttribute(seeds,2));sprayGeo.setIndex(faces);
  const spray=layer(game,'Entrained spray',sprayGeo,10,`
    float age=fract(position.z+clock*(.863+uv.y*.33)+param.z);
    float angle=uv.x*6.283+param.z*4.1+.235*age;
    float r=.36+.5*age+.17*uv.y;
    float h=(.94+1.53*uv.y)*4.*age*(1.-age)*param.x;
    vec4 p=modelViewMatrix*instanceMatrix*vec4(cos(angle)*r,h,sin(angle)*r,1.);
    float radius=(.009+.029*age)*mix(4.67,.74,param.y)*(.74+uv.y*.52);
    p.xy+=position.xy*vec2(radius,radius*(1.+.66*uv.y));
    st=position.xy;param.z=sin(age*3.14159);
    gl_Position=projectionMatrix*p;`,`
    void main(){
      float alpha=param.z*param.x*mix(.043,.34,param.y)*(1.-smoothstep(.01,1.,dot(st,st)));
      gl_FragColor=vec4(mix(vec3(.7,.55,.394),vec3(.85,.948,1.),param.y)*(1.-night*.8),alpha);
    }`,false);
  spray.instanceMatrix=wash.instanceMatrix;spray.instanceColor=wash.instanceColor;
  const contact=layer(game,'Deck contact',new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),12,`
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);`,`
    void main(){
      vec2 d=st*2.-1.;
      float r=dot(d,d);
      float falloff=exp(-r*4.9)*(1.-smoothstep(.63,1.,r));
      gl_FragColor=vec4(.009,.012,.021,param.x*falloff);
    }`,false);
  const markers=layer(game,'Distant flight lights',new T.PlaneGeometry(2,2),950,`
    vec4 p=modelViewMatrix*instanceMatrix[3];
    density=instanceMatrix[1][1]<0.?1.:0.;
    p.xy+=position.xy*instanceMatrix[0][0]*vec2(1.+1.39*density,1.);
    gl_Position=projectionMatrix*p;`,`
    void main(){
      vec2 p=st*2.-1.;float r=dot(p,p);if(r>1.)discard;
      float halo=exp(-r*13.)+.066*exp(-r*3.6);
      if(density>.5){
        float peak=exp(-dot(p*p,vec2(59.,13.)));
        float streak=exp(-dot(p*p,vec2(5.7,83.)));
        halo=peak+.084*streak+.047*exp(-r*6.2);
      }
      gl_FragColor=vec4(param,halo);
    }`);
  const up=new T.Vector3(0,1,0),position=new T.Vector3(),direction=new T.Vector3(),scale=new T.Vector3();
  const heat={position,direction,radius:0,length:0,strength:0};
  const q=new T.Quaternion(),m=new T.Matrix4();
  const layers=[jet,wash,markers,contact];
  const ranges=layers.map(()=>[{start:0,count:0},{start:0,count:0}]);
  function place(mesh,x,y,z){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    mesh.instanceColor.setXYZ(mesh.count,x,y,z);mesh.setMatrixAt(mesh.count++,m);
  }
  function plume(r,l,strength,power,seed){
    heat.radius=r;heat.length=l;heat.strength=strength;
    game.render.heat?.emit(heat);
    m.compose(position,q.setFromUnitVectors(up,direction),scale.set(r*.768,l*.778,r*.768));
    place(jet,power,seed,0);
  }
  let projector=null,beacon=null;
  const rayOpts={ignore:null};
  function light(v,alert,night){
    if(!v){projector?.release();projector=null}
    else if(game.render.lights&&(projector??=game.render.lights.acquireDynamic(()=>6,'spot'))){
      const lamp=projector.light;
      lamp.position.set(0,v.spec.hip*.72,v.spec.l+.11).applyQuaternion(v.quaternion).add(v.position);
      // A low-speed street pod dips its road projector on approach to a
      // pedestrian. Keep the position lamps lit and leave flight optics alone.
      const pedestrian=v.spec.groundPod&&!game.player?.vehicle&&game.player?.position;
      let dip=0;
      if(pedestrian){
        const d=v.position.distanceTo(pedestrian);
        const forward=(pedestrian.x-v.position.x)*Math.sin(v.heading)+(pedestrian.z-v.position.z)*Math.cos(v.heading);
        const ramp=clamp((19-d)/9)*clamp(forward/Math.max(1,d)*1.6);
        dip=ramp*ramp*(3-2*ramp);
      }
      direction.set(0,-.142-.244*dip,1).normalize().applyQuaternion(v.quaternion);
      lamp.target.position.copy(lamp.position).addScaledVector(direction,15);lamp.target.updateMatrixWorld();
      rayOpts.ignore=v;
      const block=game.physics?.raycast?.(lamp.position,direction,36,rayOpts);
      lamp.distance=block?block.distance+.15:36;
      const rain=game.uniforms.uRain?.value??0;
      const power=268-(250+14*rain)*dip;
      lamp.intensity=night*night*power;
      lamp.angle=.39+.086*dip;lamp.penumbra=.78+.21*dip;lamp.color.setRGB(1,.88,.749);
    }
    if(!alert){beacon?.release();beacon=null}
    else if(game.render.lights&&(beacon??=game.render.lights.acquireDynamic(()=>2,'point'))){
      const lamp=beacon.light;
      lamp.position.set(0,alert.spec.height+.32,0).applyQuaternion(alert.quaternion).add(alert.position);
      lamp.distance=12;lamp.intensity=(game.uniforms.uTime.value*2.45+alert.id*.17)%1<.37?67:5;
      lamp.color.setRGB(1,.451,.117);
    }
  }
  // A distant canopy occupies a fraction of a pixel. Preserve its glint
  // energy with a depth-tested point spread, reusing the running-light batch.
  // Cull proxies against the same frustum, without touching their simulation.
  let focal,sky,clock,sun,glints;
  function glint(p,id,speed,heading,height,dist2){
    if(dist2<510**2||dist2>3200**2||speed<3)return;
    const camera=game.camera.position,d=Math.sqrt(dist2),az=(camera.x-p.x)/d;
    const amount=clamp((d-510)*.00214)*clamp((3200-d)*.00167);
    const phase=clock*(.88+(id%11)*.013)+id*.618034;
    const strobe=phase%1;
    const flash=strobe<.037||strobe>.104&&strobe<.131;
    const facing=sun?sun.x*az+sun.z*(camera.z-p.z)/d:0;
    const glint=Math.max(0,Math.sin(id*7.533+heading*3.4+clock*(.82+speed*.012)+1.93*facing));
    const w=glint*glint,g=w*w*w;
    const spec=sky*amount*(.876+7.23*g*g);
    const pulse=flash?amount*13.1:0;
    // Offset just in front of the windscreen, keeping world depth for
    // intervening spires. Radius is angular so telephoto cuts stay sharp.
    const r=d*focal*(1+.19*g+(flash?.32:0));
    position.lerpVectors(p,camera,3.74/d);position.y+=height;
    m.makeScale(r,-r,r).setPosition(position);
    place(markers,spec+.76*pulse,.941*spec+.873*pulse,.812*spec+pulse);
    glints++;
  }
  return function draw(list,stats,distant,frustum){
    jet.count=wash.count=markers.count=contact.count=0;
    const night=game.uniforms.uNight.value,cam=game.camera.position;
    glints=0;
    const day=night<.77;
    if(day){
      sky=clamp(1-night*1.46)*(1-.71*(game.uniforms.uRain?.value??0));
      sun=game.uniforms.uSunDir?.value;clock=game.uniforms.uTime.value;
      focal=.00815/game.camera.projectionMatrix.elements[5];
    }
    let nearest=null,alert=null;
    for(const v of list){
      const {spec:s,flight:f,viewDistance:d,position:p,quaternion:rot}=v;
      const visibility=1-v.viewFade;
      if(f&&!f.water&&f.agl<4.37&&d<28&&contact.count<12&&Math.abs(f.floor-p.y)<4.4){
        // Grounding is strongest under the cabin. Soften and widen with height.
        const h=f.agl*.279;
        position.set(p.x,f.floor+.026,p.z);
        m.compose(position,q.setFromAxisAngle(up,v.heading),scale.set(s.B*1.865+h,1,s.l*1.303+h));
        place(contact,.642*visibility*clamp(1-f.agl*.228),0,0);
      }
      if(!v.engineRunning||v.destroyed)continue;
      if(day&&d>197&&!s.rail&&!s.drone)glint(p,v.id,v.speed,v.heading,s.hip,cam.distanceToSquared(p));
      if(d<51&&night>.12&&v.lights.head&&!s.drone&&!nearest)nearest=v;
      if(d<61&&v.lights.siren&&s.type==='interceptor'&&!alert)alert=v;
      if(night>.061&&d>13){
        const dot=(cam.z-p.z)*Math.cos(v.heading)+(cam.x-p.x)*Math.sin(v.heading);
        const sign=dot>0?1:-1;
        const atten=night*visibility*(1-clamp((d-330)/1090));
        for(let k=-1;k<=1;k+=2){
          position.set(k*s.B*(sign>0?.312:.354),s.hip*.756,s.l*sign).applyQuaternion(rot).add(p);
          const r=Math.max(.152,d*.00403);
          m.makeScale(r,r,r).setPosition(position);
          place(markers,11*atten,(sign>0?10.21:.186)*atten,(sign>0?9.76:.074)*atten);
        }
        if((game.uniforms.uTime.value*.916+v.id*.17)%1<.051){
          position.set(0,s.height+.056,-s.l*.21).applyQuaternion(rot).add(p);
          const radius=Math.max(.217,d*.00524);
          m.makeScale(radius,radius,radius).setPosition(position);
          place(markers,16*atten,19*atten,22*atten);
        }
      }
      if(!f||d>81||jet.count>56||f.thrust<.08)continue;
      const tilt=f.nozzle,attenuation=visibility*(1-.8*clamp((d-8)/19));
      for(const [x,y,z,r] of s.engines){
        direction.set(0,-Math.sin(tilt),-Math.cos(tilt)).applyQuaternion(rot);
        position.set(x,y,z).applyQuaternion(rot).add(p).addScaledVector(direction,s.l*.117);
        plume(r*.841,.644+f.thrust*1.831,.443*attenuation,.553+1.811*f.thrust,v.variation);
      }
      if(s.type==='interceptor'&&f.transition>.95)continue;
      const axis=s.tilt*f.transition;
      direction.set(0,-Math.cos(axis),-Math.sin(axis)).applyQuaternion(rot);
      for(const [x,y,z,r] of s.fx){
        const field=s.type==='cruiser';
        position.set(field?x*1.32:x,field?.52:y+(1-Math.cos(axis))*.243*r,z-.243*r*Math.sin(axis)).applyQuaternion(rot).add(p);
        plume(r*.83,Math.max(.09,Math.min(1.79,position.y-f.floor+.08)),(field?.381:.183)*attenuation,f.thrust*(field?.279:s.fans.length?.043:.248),v.variation);
        if(d>49||wash.count>=10||f.agl>4.5||s.groundPod)continue;
        const strength=visibility*clamp(1-f.agl/4.5)*clamp(f.thrust*2)*(f.water?1:f.surface==='pad'?.87:.67);
        const span=r*2.23+f.agl*.55;
        position.addScaledVector(direction,Math.min(5,(position.y-f.floor)/Math.max(.34,Math.cos(axis))));
        position.y=f.floor+(f.water?.112:.042);
        m.makeScale(span,span*.226,span).setPosition(position);
        place(wash,strength,f.water?1:0,v.variation);
      }
    }
    if(day){
      for(let i=0;i<distant.length;i++){
        const v=distant[i];
        glint(v.position,v.id,v.speed,v.heading,v.spec.hip,cam.distanceToSquared(v.position));
      }
      const agents=game.gameplay?.air?.agents;
      if(agents)for(let i=0;i<agents.length;i++){
        const a=agents[i];
        if(a.vehicle||a.disabled||a.state==='landed')continue;
        const d2=cam.distanceToSquared(a.position);
        if(d2<510**2||d2>3200**2||!frustum.containsPoint(a.position))continue;
        glint(a.position,a.id,a.speed,a.heading,a.scale*.848,d2);
      }
    }
    stats.dayGlints=glints;
    light(nearest,alert,night);
    spray.count=wash.count;spray.visible=!!spray.count;
    if(spray.visible){stats.calls++;stats.triangles+=sprayGeo.index.count/3*spray.count}
    for(let i=0;i<layers.length;i++){
      const mesh=layers[i];
      mesh.visible=mesh.count>0;if(!mesh.visible)continue;
      stats.calls++;stats.triangles+=mesh.geometry.index.count/3*mesh.count;
      const a=mesh.instanceMatrix,c=mesh.instanceColor,range=ranges[i];
      range[0].count=mesh.count*16;range[1].count=mesh.count*3;
      a.updateRanges[0]=range[0];c.updateRanges[0]=range[1];a.needsUpdate=c.needsUpdate=true;
    }
  };
}
