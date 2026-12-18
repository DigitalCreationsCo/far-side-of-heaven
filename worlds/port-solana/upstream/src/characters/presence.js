import {skyScattering,radiantSources} from './radiance.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {tau} from './rig.js';
import {apparition} from './apparition.js';
const {sin,cos,PI}=Math;
function merge(parts){
  const joined=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  return joined;
}
function emitter(game,color,opacity,order){
  return game.render.holo(new T.MeshBasicMaterial({color:new T.Color(...color),opacity}),{intensity:1,softness:.21,haze:.94,rim:.61,order});
}
function ground(game,x,z){
  return game.physics.groundAt(x,z,9)?.y??game.city?.groundHeight?.(x,z)??0;
}
// The first HDR bind also builds the driver layout. Exercise the opaque
// ceramic and all the holographic shell materials with the live shadows.
// The engine's holo pass creates its depth backing and copies the scene
// depth on the first transparent draw. No separate transmission map exists.
function primeAperture(game,place,plinth){
  if(!game.onBeforeRender)return;
  const meshes=[];
  place.traverse(o=>{
    if(o.isMesh)meshes.push({mesh:o,culled:o.frustumCulled,after:o.onAfterRender});
  });
  const range={...plinth.geometry.drawRange};
  function prepare(){
    // Prevent the loader from deferring any distant aperture geometry.
    for(const {mesh} of meshes)mesh.frustumCulled=false;
    const off=game.onBeforeRender(()=>{
      off();
      const hidden=!place.visible;
      const saved=place.position.clone();
      if(hidden){
        // Move the entire group behind the eye without activating the lamp.
        // Do not change the draw ranges shared with the sky projection.
        game.camera.getWorldDirection(place.position).multiplyScalar(-128).add(game.camera.position);
        place.parent.worldToLocal(place.position);
        place.visible=true;
        plinth.geometry.setDrawRange(0,3);
      }
      let pending=meshes.length;
      for(const {mesh,culled,after} of meshes){
        mesh.onAfterRender=function(renderer,scene,camera){
          if(scene===game.scene&&camera===game.camera){
            mesh.frustumCulled=culled;
            mesh.onAfterRender=after;
            if(--pending===0&&hidden){
              place.visible=false;
              place.position.copy(saved);
              plinth.geometry.setDrawRange(range.start,range.count);
            }
          }
          after.apply(this,arguments);
        };
      }
    });
  }
  prepare();
  for(const {mesh} of meshes)game.render.uploads?.mesh(mesh);
  game.render.onRestore?.(()=>{
    for(const {mesh} of meshes)game.renderer.initGeometry?.(mesh);
  });
  game.events.on('render:restored',prepare);
}

export function projection(game,api){
  const place=new T.Group(),field=new T.Group();
  place.name='Meridian / plaza aperture';place.visible=false;
  game.scene.add(place);place.add(field);
  const aqua=emitter(game,[1.56,4.6,4.33],.58,3);
  const fog=emitter(game,[.77,3.41,3.2],.022,1);
  const add=(parent,geo,mat)=>{
    const mesh=new T.Mesh(geo,mat);parent.add(mesh);mesh.renderOrder=0;
    mesh.name='Meridian / light field';return mesh;
  };
  const ceramic=game.render.prepareMaterial(new T.MeshStandardMaterial({color:0x3c4a4f,metalness:.58,roughness:.36}));
  const plinth=[];
  for(const [y,r,h] of [[.052,2.24,.114],[.131,1.96,.071],[.219,.93,.12],[.302,.694,.053]]){
    plinth.push(new T.CylinderGeometry(r-.056,r,h,80).translate(0,y,0));
  }
  for(let i=0;i<24;i++){
    const a=i*tau/24;
    plinth.push(new T.BoxGeometry(.069,.073,.396).translate(0,.194,1.557).rotateY(a));
  }
  const base=add(place,merge(plinth),ceramic);
  base.receiveShadow=true;
  const gates=[];
  for(const [r,h] of [[.537,.339],[.824,.285],[1.07,.179],[1.887,.177],[2.063,.121]]){
    gates.push(new T.TorusGeometry(r,.012,5,88).rotateX(PI/2).translate(0,h,0));
  }
  add(place,merge(gates),aqua);
  const rays=new T.CylinderGeometry(1.7,.55,1.98,48,1,true).translate(0,1.26,0);
  add(place,rays,fog);
  const form=apparition(game);field.add(form.root);
  primeAperture(game,place,base);
  const sky=new T.Group(),celestial=form.root.clone();
  sky.name='Meridian / proclamation';sky.add(celestial);sky.scale.setScalar(519);
  sky.position.set(108,4070,583);sky.visible=false;game.scene.add(sky);
  const skyLight=new T.Vector4(108,4070,583,0);
  skyScattering(game,sky,skyLight);
  api.lighting=radiantSources(game);
  const corner=new T.Vector3(108,0,682),at=new T.Vector3(),home=new T.Vector3();
  let expires=0,clock=0,local=false,skyTime=0,maximum=false,lamp=null;
  function illumination(){
    const enabled=place.visible&&game.camera.position.distanceToSquared(place.position)<125**2;
    if(!enabled){lamp?.release();lamp=null;return;}
    lamp??=game.render.lights?.acquireDynamic(()=>7,'point');
    if(!lamp)return;
    const light=lamp.light,breath=.925+.075*sin(clock*.92);
    light.position.copy(place.position);light.position.y+=4.32*place.scale.x;
    light.color.setRGB(.247,.837,1);light.distance=39*place.scale.x;
    light.intensity=236*breath*place.scale.x*place.scale.x;
  }
  function setSize(big){
    field.scale.setScalar(big?10.28:9.55);
    place.scale.setScalar(big?1:.284);
  }
  api.avatar={
    object:place,sky,skyLight,
    show(where,seconds=12){
      if(where?.isVector3)place.position.copy(where);else place.position.fromArray(where);
      setSize(place.position.distanceToSquared(corner)<14**2);
      place.visible=true;expires=seconds;local=false;this.animate(clock);return this;
    },
    proclaim(seconds=14){skyTime=seconds;sky.visible=seconds>0||maximum;this.animate(clock);},
    hide(){place.visible=false;expires=0;local=false;illumination();},
    animate(t){
      field.position.y=12.16+.217*sin(t*.89);
      form.animate(t);
      if(sky.visible){
        celestial.rotation.y=form.root.rotation.y;celestial.scale.copy(form.root.scale);
        celestial.children.at(-1).rotation.y=form.root.children.at(-1).rotation.y;
        sky.position.y=4070+22*sin(t*.58);
        skyLight.set(108,sky.position.y,583,.92+.08*sin(t*.893));
      }
      illumination();
    },
    update(dt){
      clock+=dt;
      if(expires>0&&(expires-=dt)<=0)this.hide();
      skyTime=Math.max(0,skyTime-dt);sky.visible=maximum||skyTime>0;
      if(expires<=0){
        const p=game.camera.position;
        if(p.distanceToSquared(corner)<168**2){
          if(!local){
            place.position.copy(corner);place.position.y=ground(game,corner.x,corner.z);local=true;setSize(true);
          }
          place.visible=true;
        }else if(local)this.hide();
      }
      if(place.visible||sky.visible)this.animate(clock);
      if(!sky.visible)skyLight.w=0;
    }
  };
  game.events.on('meridian:announce',e=>{
    if(e?.text||e?.proclamation)api.avatar.proclaim(14);
  });
  game.events.on('compliance:changed',e=>{
    maximum=e?.level>=5;
    if(maximum)sky.visible=true;
    if(!e?.level||e.level<=(e.previous??0)||!game.player||game.player.vehicle)return;
    const p=game.player.position,yaw=game.player.heading;
    at.set(p.x+7*sin(yaw),0,p.z+7*cos(yaw));at.y=ground(game,at.x,at.z);
    if(Math.abs(at.y-p.y)<2)api.avatar.show(at,7);
  });
  const hologram=merge([new T.TorusGeometry(.067,.0019,5,42),new T.TorusGeometry(.049,.0012,5,42).rotateX(.64),new T.TorusGeometry(.057,.0013,5,42).rotateY(.78)]);
  // One turned cup and its dark liquid surface, shared across all tables.
  const cupParts=[],cupMaterial=game.render.prepareMaterial(new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.12}));
  function band(geo,color){
    const c=new T.Color(color),n=geo.attributes.position.count,attr=new T.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)attr.setXYZ(i,c.r,c.g,c.b);
    geo.setAttribute('color',attr);cupParts.push(geo);
  }
  const profile=[[0,-.05],[.032,-.05],[.036,-.047],[.045,.044],[.044,.049],[.042,.049],[.041,.046],[.039,.041],[0,.041]];
  band(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),24),0xd1c1a2);
  band(new T.CylinderGeometry(.042,.04,.023,24,1,true).translate(0,.001,0),0x284548);
  band(new T.CylinderGeometry(.04,.04,.002,24).translate(0,.042,0),0x341b10);
  const cupGeometry=merge(cupParts);
  // Prime both handheld variants during the engine's normal scene walk.
  // Sharing these buffers avoids a first-use upload at the nearest table.
  const props=new T.Group();props.name='Resident / shared props';props.visible=false;
  props.add(new T.Mesh(cupGeometry,cupMaterial),new T.Mesh(hologram,aqua));place.add(props);
  api.serveCup=(c,fade,d2)=>{
    const visible=c.social?.kind==='cafe'&&c.action==='sit'&&d2<13**2&&fade<.5;
    if(visible&&!c.cup)c.cup=add(c.object,cupGeometry,cupMaterial);
    if(c.cup)c.cup.visible=!!visible;
  };
  api.callDisplay=(c,fade,d2)=>{
    const swipe=c.action==='arSwipe'||c.social?.swipe;
    if(fade>.48||d2>18**2||c.action!=='holoCall'&&!swipe){
      if(c.display)c.display.visible=false;
      return;
    }
    if(!c.display)c.display=add(c.object,hologram,aqua);
    c.display.visible=true;
    const time=c.social?.swipe||c.timer;
    const trace=swipe?T.MathUtils.smoothstep(time,.29,.97):0;
    const flare=swipe?sin(PI*T.MathUtils.clamp(time/1.42,0,1)):1;
    c.display.scale.setScalar(Math.max(.001,flare*(swipe?1.49+.34*sin(trace*PI):1)));
    home.set(swipe?-.083+.197*trace:-.084,swipe?1.436:1.39,.424);
    c.display.position.copy(home);c.display.rotation.z=c.clock*.84;c.display.rotation.y=.44*sin(c.clock*2);
  };
}
export function futureShots(game,{x,y,z}){
  const api=game.characters;
  function lens(fov){game.camera.fov=fov;game.camera.updateProjectionMatrix();}
  function hideHero(){game.player.character.object.visible=false;}
  function add(name,pos,target,time,setup){game.debug.addShot(name,{pos,target,time,setup});}
  add('citizen_closeup',[x+.38,y+1.566,z+1.004],[x,y+1.544,z+.04],17.8,()=>{
    lens(25);game.player.character.setLook(new T.Vector3(x+.25,y+1.581,z+1));
  });
  add('beard_day',[x+.527,y+1.686,z+1.468],[x,y+1.665,z+.069],8.64,()=>{
    hideHero();lens(16.2);
    const c=api.create({role:'ped',seed:5348,sex:'male',age:46,height:1.829,weight:.43,hair:'short',
      beard:'full',cut:1,idlePose:'relaxed',position:[x,y,z],heading:-.38});
    c.portrait=true;
    c.setLook([x-.336,y+1.623,z+1.5]);
  });
  for(const [name,seed,height,age,hair,sex,beard,cut] of [
    ['portrait_woman',6443,1.708,32,'bun','female',null,5],
    ['portrait_elder',2578,1.825,76,'receding','male','trim',13]
  ]){
    const head=y+height*.912;
    add(name,[x+.527,head+.021,z+1.468],[x,head,z+.069],8.64,()=>{
      hideHero();lens(16.2);
      const c=api.create({role:'ped',seed,sex,age,height,weight:.44,hair,beard,cut,
        idlePose:'relaxed',lod:1,position:[x,y,z],heading:age>65?-.087:-.303});
      c.portrait=true;c.setLook([x-.27,head-.034,z+1.5]);
    });
  }
  add('warden_plate',[x+.3285,y+1.807,z+.589],[x+.082,y+1.746,z+.159],8.48,()=>{
    hideHero();lens(37);
    api.create({role:'warden',seed:820,position:[x,y,z],heading:.038,lod:0}).play('wardenStance');
  });
  add('android_closeup',[x-.324,y+1.74,z+.976],[x,y+1.643,z+.034],17.8,()=>{
    hideHero();lens(27);
    const bystander=api.create({seed:1673241568,role:'ped',sex:'male',age:42,beard:'trim',
      hair:'fade',cut:13,dye:7,weight:.52,height:1.836,idlePose:'relaxed',lod:1,
      position:[x-.24,y,z-.593],heading:-.15});
    bystander.reviewGuest=bystander.portrait=true;bystander.setLook([x+.38,y+1.61,z+1]);
    // Reproduce the original blue pedestrian, including its streamed options.
    const walker=api.create({seed:1322981974,role:'ped',age:38,outfit:'polo',lod:1,
      position:[x+.974,y,z-4.862],heading:.17,idlePose:'relaxed'});
    walker.portrait=true;walker.setLook([x-.8,y+1.55,z+.86]);
    const c=api.create({role:'android',variant:'service',sex:'female',seed:731,position:[x,y,z],heading:.05,lod:0});
    c.portrait=true;c.setLook([x-.11,y+1.687,z+1]);
  });
  add('warden_head',[x+.34,y+2.194,z+.993],[x,y+2.101,z+.02],17.8,()=>{
    hideHero();lens(28);
    api.create({role:'warden',seed:820,position:[x,y,z],heading:-.113,lod:0}).play('wardenStance');
  });
  add('android_macro',[x+.134,y+1.721,z+.357],[x,y+1.692,z+.081],17.8,()=>{
    hideHero();lens(24);
    const c=api.create({role:'android',variant:'service',sex:'female',seed:731,position:[x,y,z],heading:-.046,lod:0});
    c.portrait=true;c.setLook([x,y+1.688,z+1]);
  });
  add('warden_night',[x+1.25,y+.929,z+3.71],[x,y+1.131,z],21.53,()=>{
    hideHero();lens(38.6);
    api.create({role:'warden',seed:820,position:[x,y,z],heading:-.174,lod:0}).play('wardenStance');
  });
  add('warden_full',[x+.894,y+1.095,z+3.857],[x,y+1.135,z],8.48,()=>{
    hideHero();lens(39);
    api.create({role:'warden',sex:'male',seed:820,position:[x,y,z],heading:-.14,lod:0}).play('wardenStance');
  });
  add('robot_pair',[x+1.737,y+1.089,z+2.975],[x,y+.601,z+.031],16.9,()=>{
    hideHero();lens(29);
    api.createRobot({type:'service',position:[x-.659,y,z+.343],heading:.31});
    const courier=api.createRobot({type:'carrier',position:[x+.48,y,z-.165],heading:-.364});
    courier.animate(1.1,.21,1);
  });
  const h=ground(game,108,682);
  add('citizens_20m',[108,h+2.47,705.34],[108,h+1.074,685.34],16.97,()=>{
    lens(16.6);
    for(let i=0;i<12;i++){
      const X=108+(i-5.5)*.798,Z=685.34+.33*sin(i*2.39);
      const person=api.create({seed:6029+i*977,role:'ped',position:[X,ground(game,X,Z),Z],
        heading:.29*cos(i*2.63),lod:1});
      person.clock=.63+i*2.14;
    }
  });
  // Harbour Street, looking along the public pavement in the Spires.
  const harbour=x=>-284+(x-213)*6/104+6.73;
  add('spires_street',[239,3.241,harbour(239)],[255,3.154,harbour(255)-.58],16.35,()=>{
    lens(52);hideHero();
    for(let i=0;i<15;i++){
      const X=242.038+1.329*i+.329*sin(i*4.8),Z=harbour(X)+[1.68,-1.514,-.957,1.294][i%4];
      const c=api.create({role:'ped',seed:316+457*i,position:[X,ground(game,X,Z),Z],heading:(i%4===1?1.53:-1.65)+.36*cos(i),cut:(8*i+3)%15});
      c.clock=i*1.354;
      if(i%4!==3)c.setMove(Math.sin(c.heading),Math.cos(c.heading),1.107+.191*sin(i));
      if(i%4===3)c.play(i%3===0?'arSwipe':'holoCall');
    }
  });
  // Use an actual terrace, including the orientation of its chairs. Each
  // table is registered as three adjacent café seats by Buildings.
  const street=[x+2,y+1.42,z],focus=[x-2,y+1.13,z];
  add('cafe_life',street,focus,9.61,()=>{
    hideHero();lens(44.8);
    const seats=game.buildings?.cafeSeats||[];
    let nearest=Infinity,index=-1;
    for(let i=0;i+2<seats.length;i+=3){
      // The first south-facing table beside the hotel entrance has open
      // pavement. The exhibit plinth occupies the terrace on the other side.
      const s=seats[i],d=(s.x-x)**2+(s.z-z-7.55)**2;
      if(d<nearest&&game.city.districtAt(s.x,s.z)==='heritage'){nearest=d;index=i;}
    }
    if(index<0)return;
    const first=seats[index],h=first.heading+PI-.72;
    const X=first.x+.84*sin(first.heading),Y=first.y,Z=first.z+.84*cos(first.heading);
    const p=(u,v,e=0)=>[X+cos(h)*u+sin(h)*v,Y+e,Z-sin(h)*u+cos(h)*v];
    street.splice(0,3,...p(.61,5.04,1.378));focus.splice(0,3,...p(.546,1.06,1.119));
    for(let j=0;j<3;j++){
      const s=seats[index+j],resident=api.peds.find(c=>c.action==='sit'&&
        (c.position.x-s.x)**2+(c.position.z-s.z)**2<.155);
      if(!resident&&j!==0&&!game.gameplay?.peds){
        const c=api.create({role:'ped',seed:8132+j,sex:j===1?'male':'female',position:[s.x,s.y,s.z],
          heading:s.heading,height:1.746,cut:j===1?2:10,dye:j===1?7:1});
        c.play('sit');
      }
    }
    const guests=[
      [-1.627,1.34,.54,5,3,1.743,'female','ar'],
      [1.37,1.32,1.07,1,0,1.854,'male'],
      [2.067,.689,-.238,13,2,1.691,'female'],
      [2.771,1.394,-1.26,7,7,1.733,'male']
    ];
    for(const [i,[u,v,yaw,cut,dye,height,sex,activity]] of guests.entries()){
      const pos=p(u,v);
      const floor=ground(game,pos[0],pos[2]);
      if(Math.abs(floor-Y)<.45)pos[1]=floor;
      api.create({role:'ped',position:pos,heading:h+yaw,sex,height,seed:7092+i*71,
        weight:.29+.129*i,idlePose:'relaxed',cut,dye,activity});
    }
  });
  // Lumen Bay sight lines clear of the upper transit deck.
  for(const [name,pos,aim,hours,fov] of [
    ['meridian_sky',[747,188,-851],3684,19.33,28],
    ['meridian_skyline',[750,432,-1181],2945,19.54,45],
    ['meridian_waterline',[763,26,1350],1055,19.49,91]
  ])add(name,pos,[108,aim,583],hours,()=>{
    lens(fov);api.avatar.proclaim(Infinity);
  });
  add('meridian_avatar',[91.3,h+3.18,699.91],[108,h+10.78,682],21.54,()=>{
    lens(55);api.avatar.show([108,h,682],Infinity);
    const c=api.create({role:'warden',seed:74,position:[104.7,h,681.91],heading:.53,lod:1});
    c.play('wardenStance');
    const witness=api.create({role:'ped',seed:323,position:[110.86,h,684.16],heading:-2.05,lod:1});
    witness.setLook([108,h+11.3,682]);
  });
}
