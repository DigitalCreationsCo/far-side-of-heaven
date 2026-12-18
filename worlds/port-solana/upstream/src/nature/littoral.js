import * as T from 'three';
import { Form, V, C, TAU, dir } from './mesh.js';
import { surface } from './grove.js';
import { sandHeight } from './strand.js';

// Surface skimmers lift litter with a collector head between the two skids.
// Four counter-rotating ducted fans support the ceramic flotation shell.
function skimmer() {
  const f=new Form(),shell=0xe3e4d6,dark=0x1c2a37,rubber=0x253538,metal=0x718988;
  f.ball(V(0,-.042,0),.224,.117,.374,dark,0,22,9);
  f.ball(V(0,.033,-.018),.236,.129,.38,shell,0,22,9);
  f.ball(V(0,.02,.285),.169,.101,.103,dark,0,18,8);
  f.ball(V(0,.065,-.23),.186,.110,.19,0xe5ab54,0,16,8);
  f.box(V(0,.149,-.07),.18,.019,.151,metal);
  for(let i=0;i<6;i++)f.box(V(0,.161,-.123+i*.021),.144,.004,.009,dark);
  for(const side of [-1,1]){
    const x=side*.153;
    f.tube(V(x,-.253,-.237),V(x,-.253,.17),.018,.018,rubber,0,7,true);
    f.tube(V(x,-.253,.17),V(x,-.216,.26),.018,.015,rubber,0,7,true);
    f.tube(V(x,-.253,-.162),V(x*.7,-.077,-.101),.021,.024,metal);
    f.tube(V(x,-.237,.173),V(x*.7,-.077,.111),.021,.024,metal);
    f.tube(V(x,-.212,.236),V(x,-.388,.381),.021,.018,metal);
    f.ball(V(side*.077,.038,.366),.035,.037,.028,metal);
    f.lamp(V(side*.077,.038,.393),.041,.018,.013,0x97fff7,2.6);
    for(const end of [-1,1]){
      const p=V(side*.41,.004,end*.235);
      f.tube(V(side*.098,0,end*.135),p,.036,.029,metal,0,8);
      f.tube(p.clone().add(V(0,-.049,0)),p.clone().add(V(0,.046,0)),.043,.032,dark,0,10,true);
      for(let j=0;j<22;j++){
        const a=TAU*j/22,b=TAU*(j+1)/22;
        const point=(a,d,h)=>p.clone().add(dir(a,d,h));
        f.quad(point(a,.181,.047),point(b,.181,.047),point(b,.174,-.05),point(a,.174,-.05),
          j%11===0?0xe3a134:shell);
        f.quad(point(a,.163,.047),point(a,.157,-.05),point(b,.157,-.05),point(b,.163,.047),rubber);
        f.quad(point(a,.163,.047),point(b,.163,.047),point(b,.181,.047),point(a,.181,.047),metal);
        f.quad(point(a,.157,-.05),point(a,.174,-.05),point(b,.174,-.05),point(b,.157,-.05),dark);
      }
      const k=f.flex.length;
      for(let i=0;i<6;i++){
        const a=i*TAU/6;
        f.quad(p.clone().add(dir(a,.027)),p.clone().add(dir(a+.36,.151,.014)),
          p.clone().add(dir(a+.55,.151,-.007)),p.clone().add(dir(a+.6,.027)),dark);
      }
      f.flex.fill(1,k);
      f.lamp(p.clone().add(V(side*.177,0,0)),.016,.012,.101,end>0?0x66f2cb:0xe89b40,1.8);
    }
  }
  f.box(V(0,-.382,.371),.389,.063,.089,0xe9bb6a);
  for(let i=-13;i<=13;i++)f.box(V(.013*i,-.431,.38),.009,.052,.028,0x373f42,0,0,-.2);
  const geo=f.geometry();
  geo.setAttribute('fade',new T.InstancedBufferAttribute(new Float32Array(32).fill(1),1));
  return geo;
}

export function sweepers(game,root){
  const city=game.city;
  const agents=[];
  if(!city)return {agents,update(){}};
  const material=surface(game,null,'cleaner',0);
  material.metalness=.29;material.roughness=.41;
  const mesh=new T.InstancedMesh(skimmer(),material,32);
  mesh.name='Strand maintenance • collection flight';
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.userData.shadow='both';
  root.add(mesh);
  for(let i=-14;i<=14;i++){
    agents.push({id:i+14,position:V(),heading:0,controlled:false,
      center:i*100-49,phase:i*7.19+Math.PI*.5});
  }
  // The survey is static. Interpolate exact samples of the flight path
  // instead of re-querying the sand triangles and shoreline for every bot.
  // 384 chords limit the centre-line error to <2 mm at maximum curvature.
  const segments=384,stride=5,tracks=new Float32Array(agents.length*(segments+1)*stride);
  for(let i=0;i<agents.length;i++)for(let j=0;j<=segments;j++){
    const phase=TAU*j/segments,k=(i*(segments+1)+j)*stride;
    const z=agents[i].center+44*Math.sin(phase),x=city.shoreX(z)-7.16-2.75*Math.sin(phase*2);
    const slope=.5*(city.shoreX(z+1)-city.shoreX(z-1));
    tracks[k]=x;tracks[k+1]=sandHeight(city,x,z)+.596;tracks[k+2]=z;
    tracks[k+3]=slope*Math.cos(phase)-.125*Math.cos(phase*2);tracks[k+4]=Math.cos(phase);
  }
  const body=new T.Object3D();
  function update(){
    const t=game.uniforms.uTime.value,camera=game.camera.position;
    let n=0;
    for(let i=0;i<agents.length;i++) {
      const bot=agents[i],p=bot.position;
      if(!bot.controlled){
        const f=(bot.phase+t*.022)/TAU,u=segments*(f-Math.floor(f)),j=Math.floor(u);
        const k=(i*(segments+1)+j)*stride,b=k+stride,v=u-j,w=1-v;
        p.x=w*tracks[k]+v*tracks[b];
        p.y=w*tracks[k+1]+v*tracks[b+1]+.034*Math.cos(t*2.27+bot.id);
        p.z=w*tracks[k+2]+v*tracks[b+2];
        bot.heading=Math.atan2(w*tracks[k+3]+v*tracks[b+3],w*tracks[k+4]+v*tracks[b+4]);
      }
      if(p.distanceToSquared(camera)>128*128)continue;
      body.position.copy(p);
      body.rotation.set(.019*Math.sin(t*.77+bot.phase),bot.heading,.038*Math.cos(t+bot.phase),'YXZ');
      body.updateMatrix();mesh.setMatrixAt(n++,body.matrix);
    }
    mesh.visible=n>0;mesh.count=n;
    if(n)mesh.instanceMatrix.needsUpdate=true;
  }
  const x=city.shoreX(-5)-7.16;
  game.debug.addShot('cleaner_detail',{pos:[x+2.01,1.51,-4.28],target:[x+.26,.89,-5.25],time:16.8});
  return {agents,update};
}


// Saltwater gardens form discontinuous arcs. The submerged lower blades
// emerge into broad wrinkled ribbons, with gas bladders along the midribs.
function matOfKelp(r,lod){
  const f=new Form();
  for(let j=0;j<(lod===2?6:lod?11:27);j++){
    const grass=j%3!==0,a=j*2.4,d=.15+r()*.67;
    const width=(grass?.017:.086)*(lod===2?3.46:lod?1.54:1);
    const span=grass?.12+r()*.27:.26+r()*.61;
    const base=dir(a,d,-.12),h=(grass?.25:.06)+r()*(grass?.43:.14);
    const shade=C([0x79772e,0x497648,0x518864,0x75683b,0x418572,0x507f50][j%6],.77+.43*r());
    const steps=lod===2?2:lod?3:8;
    for(let i=0;i<=steps;i++){
      const t=i/steps,wave=Math.sin(t*11.6+j*12.);
      const p=base.clone().add(dir(a,span*t*t,h*Math.sin(t*2.19)+.06*t));
      const w=dir(a+1.57+wave*.5,width*(1-.88*t**4),.011*wave*t);
      const c=shade.clone().multiplyScalar(.53+.83*t);
      const k=f.point(p.clone().sub(w),c,5,.11,t,t*.35);
      f.point(p.clone().add(w),c,5,.87,t,t*.35);
      if(i)f.face(k-2,k-1,k+1,k);
      if(i===steps&&!grass&&!lod){
        const start=f.flex.length;
        f.ball(p,.033,.059,.037,0xecc477,5,5,3);
        f.flex.fill(t*.35,start);f.glow(start,.25,.11);
      }
    }
  }
  return f.geometry();
}
export function marineGardens(game,grove,mat,stats) {
  const city=game.city,piers=city?.platforms||[];
  if(!piers.length)return;
  const model=i=>matOfKelp(game.rng('lumen:kelp:'+i),i);
  grove.species('kelp',[[model(0),mat,31,false,120],[model(1),mat,94,false,750],[model(2),mat,280,false,2000]]);
  const r=game.rng('lumen:mariculture');
  for(const pier of piers){
    const {x,z,radius}=pier;
    const count=Math.ceil((radius+3)*TAU/1.54);
    for(let i=0;i<count;i++){
      const a=TAU*i/count;
      const group=Math.cos(4*a+.83*pier.id)+.28*Math.sin(a*11);
      if(group<-.35)continue;
      for(let j=0;j<1+Math.floor((group+.35)*2.44);j++){
        const d=radius+1.44+j*1.11+.88*r()+1.22*Math.cos(a*7.3);
        const X=x+d*Math.cos(a),Z=z+d*Math.sin(a);
        if(!city.isWater(X,Z))continue;
        grove.add('kelp',X,-.061,Z,r()*TAU,.85+r()*.44,.62+.81*r());
        stats.kelp++;
      }
    }
  }
  const p=piers[0];
  game.debug.addShot('kelp_garden',{pos:[p.x+p.radius+7,1.83,p.z-4],target:[p.x+p.radius-3,1.06,p.z+6],time:16.98});
}
