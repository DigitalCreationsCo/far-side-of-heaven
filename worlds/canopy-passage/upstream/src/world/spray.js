import * as THREE from 'three';
import { randomStream } from '../procedural.js';
import { pathDistance, terrainY } from './trail.js';
import { plungePulseGLSL, samplePlungeWell } from './waterfall.js';

const tau=2*Math.PI;

function impactDroplets(scene,impact,openLight) {
  const rand=randomStream(99039),origin=[],velocity=[],seeds=[],pressure=[];
  for(let i=0;i<2200;i++) {
    const well=samplePlungeWell(rand());
    const bearing=well.heading+(rand()-.5)*(rand()<.76?2.83:tau);
    const spread=.50+.75*rand()**.8, speed=(.35+rand()**1.5*2.64)*(.57+.46*well.strength);
    const power=(.81+rand()**1.42*4.71)*(.66+.36*well.strength);
    const dx=Math.sin(bearing),dz=Math.cos(bearing);
    origin.push(impact.x+well.x+dx*well.rx*spread,impact.y+.047+rand()*.16,
      impact.z+well.z+dz*well.rz*spread);
    velocity.push(dx*speed,power,dz*speed+.20);
    pressure.push(well.phase,well.rate,well.strength);
    seeds.push(rand(),.0025+rand()**1.9*.018,rand(),rand());
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(origin,3));
  g.setAttribute('jet',new THREE.Float32BufferAttribute(velocity,3));
  g.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,4));
  g.setAttribute('pressure',new THREE.Float32BufferAttribute(pressure,3));
  const u={clock:{value:0},heightPx:{value:640},openLight};
  const m=new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,depthTest:true,
    vertexShader:plungePulseGLSL+`
      attribute vec3 jet,pressure;attribute vec4 seed;uniform float clock,heightPx;
      varying float opacity;varying vec2 travelDir;varying float aspect;
      void main(){
        float interval=jet.y*(2./9.81)*(1.28+.80*seed.z);
        float time=fract(clock/interval+seed.x)*interval;
        float surge=plungePulse(clock-time,pressure.x,pressure.y);
        vec3 impulse=jet;impulse.y*=.78+.36*surge;
        float duration=impulse.y*(2./9.81);
        vec3 p=position+impulse*time;
        p.y-=4.905*time*time;
        vec3 velocity=impulse-vec3(0.,9.81*time,0.);
        vec4 eye=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float magnify=heightPx*projectionMatrix[1][1]/max(.2,-2.*eye.z);
        float streak=clamp(length(velocity)*magnify*.005,.41,3.9);
        gl_PointSize=clamp(2.*seed.y*magnify+streak,.84,6.);
        travelDir=normalize((mat3(viewMatrix)*velocity).xy+vec2(.0001));travelDir.y*=-1.;
        aspect=clamp((.45+seed.y*magnify)/gl_PointSize,.22,1.);
        opacity=time<duration?(.14+.50*seed.w)*smoothstep(0.,.07,time)
          *(.17+.83*surge)*(.60+.40*pressure.z):0.;
      }
    `,fragmentShader:`
      uniform vec3 openLight;varying float opacity,aspect;varying vec2 travelDir;
      void main(){
        vec2 d=gl_PointCoord-.5;
        vec2 shape=vec2(dot(d,travelDir),dot(d,vec2(-travelDir.y,travelDir.x))/aspect);
        float strength=(1.-smoothstep(.11,.50,length(shape)))*opacity;
        if(strength<.008)discard;
        gl_FragColor=vec4(vec3(.82,.91,.91)*openLight,strength);
      }`});
  const points=new THREE.Points(g,m);points.name='Droplets thrown from the plunge';points.renderOrder=7;
  g.computeBoundingSphere();g.boundingSphere.radius+=4;scene.add(points);
  return {points,u};
}

function reboundingSpray(scene,impact,openLight) {
  const rand=randomStream(7131),p=[],corner=[],traits=[],drift=[],idx=[];
  for(let i=0;i<112;i++){
    const well=samplePlungeWell(rand());
    const angle=well.heading+(rand()-.5)*4.12, reach=.18+1.04*rand()**.91;
    const dx=Math.sin(angle),dz=Math.cos(angle),wide=i%3===0;
    const x=impact.x+well.x+dx*well.rx*reach,z=impact.z+well.z+dz*well.rz*reach;
    const size=(wide?.82+rand()*.90:.27+rand()*.57)*(.67+.42*well.strength);
    const h=size*(wide?.43+.32*rand():.71+.68*rand());
    const seed=rand(),density=(wide?.30:.44)+rand()*.36;
    const y=impact.y+.055+rand()*.13;
    const o=p.length/3;
    for(const [cx,cy] of [[-1,-.38],[1,-.38],[-1,1],[1,1]]){
      p.push(x,y,z);corner.push(cx,cy);traits.push(size,h,seed,density);
      drift.push(dx*(wide?.71:.42),dz*(wide?.62:.37)+.19,well.phase,well.rate);
    }
    idx.push(o,o+1,o+2,o+2,o+1,o+3);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('corner',new THREE.Float32BufferAttribute(corner,2));
  g.setAttribute('plume',new THREE.Float32BufferAttribute(traits,4));g.setIndex(idx);
  g.setAttribute('wind',new THREE.Float32BufferAttribute(drift,4));
  g.computeBoundingSphere();g.boundingSphere.radius+=2;
  const u={clock:{value:0},openLight};
  const material=new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:plungePulseGLSL+`
      attribute vec2 corner;attribute vec4 plume,wind;uniform float clock;varying vec2 face;varying vec3 vapor;
      void main(){
        float rate=.36+.38*plume.z,age=fract(plume.z+clock*rate);
        float force=plungePulse(clock-age/rate,wind.z,wind.w);
        float lift=smoothstep(0.,.17,age)*(1.-smoothstep(.37,.97,age));
        vec3 p=position;p.xz+=age*wind.xy*(.50+.59*force);
        p.y+=age*(.34+.69*force)+.09*sin(age*3.14159+plume.z);
        vec4 eye=viewMatrix*vec4(p,1.);
        eye.xy+=vec2(corner.x*plume.x*(.53+.69*age),corner.y*plume.y*(.59+.68*age));
        face=corner;vapor=vec3(plume.z,age,plume.w*lift*(.26+.74*force));
        gl_Position=projectionMatrix*eye;
      }`,fragmentShader:`
      varying vec2 face;varying vec3 vapor;uniform float clock;uniform vec3 openLight;
      float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        vec2 q=face*vec2(1.,1.29)-vec2(.04,.19),seed=vec2(vapor.x*31.,vapor.x*57.-clock*.32);
        vec2 curl=vec2(n(q*2.34+seed),n(q*2.02-seed.yx));
        q+=(curl-.5)*vec2(.38,.28);
        float body=exp(-dot(q,q)*3.23);
        float fold=n(q*3.7+seed)+.51*n(q*8.8+seed*1.8+curl)+.23*n(q*21.+seed*3.1);
        float extinction=smoothstep(.15,.83,body*(.20+fold*.79))*vapor.z*.47;
        if(extinction<.006)discard;
        vec3 light=mix(vec3(.33,.41,.39),vec3(.91,.99,.95),clamp(.23+fold*.5+face.y*.15,0.,1.));
        gl_FragColor=vec4(light*openLight,extinction);
      }`});
  const cloud=new THREE.Mesh(g,material);cloud.name='Air entrained above the plunge pool';cloud.renderOrder=6;
  scene.add(cloud);return {cloud,u};
}

function wetLeaves(scene,understory,daylight) {
  const rand=randomStream(6734),beads=[],tips=[],occupied=new Set(),axis=new THREE.Vector3(0,1,0);
  const p=new THREE.Vector3(),n=new THREE.Vector3(),q=new THREE.Quaternion(),scale=new THREE.Vector3(),matrix=new THREE.Matrix4();
  for(const sector of understory.group.children){
    const g=sector.geometry,positions=g.attributes.position,uvs=g.attributes.uv,normals=g.attributes.normal,flex=g.attributes.leafFlex;
    let count=0,tipCount=0;
    for(let a=0;a<1100 && count<27;a++){
      const i=Math.floor(rand()*positions.count);
      p.fromBufferAttribute(positions,i);n.fromBufferAttribute(normals,i);
      const u=uvs.getX(i)*4,w=(1-uvs.getY(i))*4,tile=Math.floor(u)+4*Math.floor(w),t=1-(w-Math.floor(w));
      if(tile>7 || t<.36 || p.y-terrainY(p.x,p.z)<.35 || pathDistance(p.x,p.z)>5.8 || Math.abs(n.y)<.22)continue;
      const key=Math.floor(p.x*2.8)+','+Math.floor(p.y*4)+','+Math.floor(p.z*3.3);
      if(occupied.has(key))continue;occupied.add(key);
      if(n.y<0)n.negate();n.normalize();
      const radius=.0012+.0037*rand()**1.65;
      q.setFromUnitVectors(axis,n);scale.set(radius*(1+.45*rand()),radius*.57,radius);
      matrix.compose(p.clone().addScaledVector(n,radius*.36),q,scale);
      beads.push({matrix:matrix.clone(),flex:flex.getX(i)});
      if(t>.88&&tipCount<2){tips.push({p:p.clone(),floor:terrainY(p.x,p.z),delay:7+rand()*13,seed:rand()});tipCount++;}
      count++;
    }
  }
  const geo=new THREE.SphereGeometry(1,8,5);
  const uniforms={sky:{value:daylight.skyTexture},nightSky:{value:daylight.nightSkyTexture},sunDir:{value:daylight.sunDirection},
    nightAmount:daylight.nightAmount,openLight:daylight.openLight,clock:{value:0}};
  const mat=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:true,
    vertexShader:`
      attribute float leafFlex;uniform float clock;varying vec3 wN,wP;
      void main(){
        vec3 center=instanceMatrix[3].xyz;
        vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
        float phase=center.x*.79+center.z*.33;
        float breeze=sin(clock*1.17+phase)*.012+sin(clock*2.31+center.z*1.47)*.006;
        float gust=.70+.30*sin(clock*.41+center.z*.084);
        p+=leafFlex*vec3(breeze*gust,breeze*.23,.005*sin(phase*.81+clock*1.62));
        mat3 basis=mat3(instanceMatrix);
        vec3 scale2=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
        wP=p;wN=normalize(basis*(normal/scale2));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,fragmentShader:`
      uniform sampler2D sky,nightSky;uniform vec3 sunDir,openLight;uniform float nightAmount;varying vec3 wN,wP;
      void main(){
        vec3 n=normalize(wN),eye=normalize(cameraPosition-wP),r=reflect(-eye,n);
        vec2 uv=vec2(atan(r.z,r.x)*.159155+.5,asin(clamp(r.y,-1.,1.))*.31831+.5);
        vec3 reflected=mix(texture2D(sky,uv).rgb,texture2D(nightSky,uv).rgb,nightAmount);
        float f=.023+.977*pow(1.-max(0.,dot(eye,n)),5.);
        float sun=pow(max(0.,dot(r,sunDir)),160.);
        vec3 c=mix(vec3(.037,.076,.035)*openLight,reflected*.55,f+.095)+vec3(1.,.91,.73)*openLight*sun*.65;
        gl_FragColor=vec4(c,.19+f*.51+sun*.24);
      }`});
  const dewSections=new Map();
  for(const b of beads){
    const key=Math.floor(b.matrix.elements[14]/8);
    if(!dewSections.has(key))dewSections.set(key,[]);
    dewSections.get(key).push(b);
  }
  for(const section of dewSections.values()){
    const g=geo.clone();
    g.setAttribute('leafFlex',new THREE.InstancedBufferAttribute(Float32Array.from(section,b=>b.flex),1));
    const sheet=new THREE.InstancedMesh(g,mat,section.length);
    section.forEach((b,i)=>sheet.setMatrixAt(i,b.matrix));sheet.instanceMatrix.needsUpdate=true;sheet.computeBoundingSphere();
    sheet.name='Beaded rainwater on living leaves';sheet.renderOrder=4;scene.add(sheet);
  }
  geo.dispose();
  const pos=[],params=[];
  for(const tip of tips){pos.push(tip.p.x,tip.p.y-.006,tip.p.z);params.push(tip.floor,tip.delay,tip.seed);}
  const dripGeo=new THREE.BufferGeometry();
  dripGeo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));dripGeo.setAttribute('release',new THREE.Float32BufferAttribute(params,3));
  const du={clock:{value:0},heightPx:{value:640},openLight:daylight.openLight};
  const dripMat=new THREE.ShaderMaterial({uniforms:du,transparent:true,depthWrite:false,
    vertexShader:`attribute vec3 release;uniform float clock,heightPx;varying float strength;
      void main(){
        float age=mod(clock+release.z*release.y,release.y),fall=sqrt(max(.001,(position.y-release.x)/4.905));
        float drop=max(0.,age-.64);vec3 p=position;p.y-=drop*drop*4.905;
        vec4 eye=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((.004+drop*.010)*heightPx/max(.20,-eye.z),.8,3.5);
        strength=drop<fall?smoothstep(0.,.55,age)*(1.-smoothstep(6.,15.,-eye.z)):0.;
      }`,fragmentShader:`varying float strength;uniform vec3 openLight;
      void main(){vec2 a=(gl_PointCoord-.5)*vec2(1.65,1.);
        float p=(1.-smoothstep(.11,.48,length(a)))*strength*.52;if(p<.002)discard;gl_FragColor=vec4(vec3(.46,.57,.53)*openLight,p);}`});
  const drips=new THREE.Points(dripGeo,dripMat);drips.name='Occasional canopy drips';drips.renderOrder=6;scene.add(drips);
  return {uniforms,du};
}

export function buildSpray(scene,impact,understory,daylight) {
  const jets=impactDroplets(scene,impact,daylight.openLight),dew=wetLeaves(scene,understory,daylight);
  const rebounding=reboundingSpray(scene,impact,daylight.openLight);
  return {update(t,camera,height){
    jets.points.visible=rebounding.cloud.visible=camera.position.z<-59;
    rebounding.u.clock.value=t;
    jets.u.clock.value=t;jets.u.heightPx.value=height;
    dew.uniforms.clock.value=dew.du.clock.value=t;dew.du.heightPx.value=height;
  }};
}
