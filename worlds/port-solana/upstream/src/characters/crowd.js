import {dyeShader} from './streetwear.js';
import * as T from 'three';
import {rig,tailor,sides,smooth} from './rig.js';
import {person} from './body.js';
import {appearances,detailLevel} from './appearance.js';
import {animate} from './motion.js';
import {strideFor} from './gait.js';

// Each figure has three clips at twenty poses apiece. The two rows per pose
// hold object-space position and normal, indexed by gl_VertexID. Only phase,
// palette and transform change at runtime, including for stationary residents.
const capacity=448,frames=20,white=0xffffff;
const defaultOptions=new Set(['position','heading','speed','seed','role']);
const coiffure={bald:0,buzz:1,fade:2,short:3,curly:4,bun:5,ponytail:6,braids:7,long:8,hood:9,receding:10,ceramic:11};
export const nearStart=23, nearEnd=29;
function bake(f,profile) {
  const body={f,hip:f?.094:.09,arm:f?.18:.21,mass:.44,age:34,seed:profile,cut:[2,6,3,4][profile]},sk=rig(body),g=tailor(sk,0);
  const {loft}=g;
  const hipWidth=f?.191:.179, chest=f?.171:.199;
  loft([[.875,hipWidth,.124],[.995,hipWidth-.011,.11],[1.114,f?.13:.163,.105],[1.27,chest,f?.147:.116],
    [1.401,body.arm+.036,.104],[1.46,body.arm-.014,.083],[1.5,.052,.052]],8,white,'hips',1,p=>{
    p[5]='chest';p[6]=smooth(p[1],1,1.38);
  });
  loft([[1.45,.042,.05],[1.547,.045,.046],[1.55,.033,.058,0,.033,.67],
    [1.582,.055,.071,0,.026,.84],[1.624,.064,.096,0,.001],[1.661,.069,.1,0,-.005],[1.729,.072,.094]],8,white,'head',0);
  loft([[1.66,.073,.098,0,-.007],[1.729,.077,.099,0,-.004],[1.779,.047,.058],[1.791,0,0]],8,white,'head',3,
    (p,t,j)=>{if(!j)p[1]+=.064*Math.cos(t);});
  // Fold the rear section into a tie or leave it over the shoulders.
  loft([[1.449,.043,.021,0,-.13],[1.567,.073,.032,0,-.118],[1.697,.076,.05,0,-.081],[1.753,.036,.04,0,-.057]],6,white,'head',6);
  for(const s of sides) {
    const x=s*body.hip,ax=s*body.arm;
    loft([[.097,.042,.044,x],[.32,.059,.069,x,-.018],[.514,.054,.06,x],[.741,.082,.093,x],[.865,.095,.119,x],[.95,.089,.12,x]],6,white,'thigh'+s,2,p=>{
      p[5]='calf'+s;p[6]=1-smooth(p[1],.4,.6);
    });
    loft([[.005,.053,.145,x,.072],[.053,.056,.148,x,.07],[.133,.046,.069,x]],6,white,'foot'+s,4);
    loft([[.723,.01,.03,ax],[.809,.02,.043,ax],[.912,.03,.032,ax],[1.07,.043,.05,ax],
      [1.15,.04,.043,ax],[1.32,.051,.055,ax]],5,white,'arm'+s,0,p=>{
      p[5]='fore'+s;p[6]=1-smooth(p[1],1.07,1.23);
    });
    loft([[1.234,.057,.064,ax],[1.391,.061,.068,ax],[1.443,.05,.054,ax],[1.465,.002,.005,ax-s*.027]],6,white,'arm'+s,1);
  }
  if(profile){
    const cape=profile===2, skirt=profile===3;
    const start=cape?1.429:1.059, length=cape?.941:skirt?.506:.773;
    g.patch(9,4,(u,v)=>{
      const t=(u-.5)*(cape?3.67:skirt?6.283185:5.384)+Math.PI,s=Math.sin(t),c=Math.cos(t);
      const w=cape?.244+.121*v:.162+.064*smooth(v,0,.29)+(skirt?.114:.045)*v;
      const z=(.13+.145*v)*c-(cape?.121:.027)*v;
      const y=start-v*(length+.093*Math.sin(t+1.27));
      const joint=cape?'hips':s<0?'thigh-1':'thigh1';
      return [w*s,y,z,white,cape?'chest':'hips',joint,cape?smooth(v,.1,.75):.52*v,5,.94+.06*c];
    },false,true);
  }
  const geometry=g.finish(),mesh=new T.SkinnedMesh(geometry);
  mesh.add(sk.map.hips);mesh.bind(sk.skeleton,new T.Matrix4());
  const c={body,rig:sk,scale:1,timer:0,speed:0,velocity:new T.Vector3(),position:new T.Vector3(),land:0,heading:0,grounded:true,action:'idle',alive:true};
  const {position,normal,skinIndex,skinWeight}=geometry.attributes;
  const count=position.count,data=new Float32Array(count*frames*6*4),a=new T.Vector3(),b=new T.Vector3();
  const A=new T.Matrix4(),B=new T.Matrix4();
  for(let frame=0;frame<frames*3;frame++){
    const clip=Math.floor(frame/frames);
    c.clock=c.phase=frame%frames/frames;c.walk=+(clip>0);c.run=+(clip===2);c.stride=clip===2?2.15:1.43;
    animate(c,null,false);mesh.updateMatrixWorld(true);sk.skeleton.update();
    if(!sk.skeleton.boneMatrices.every(Number.isFinite))throw Error('Invalid crowd pose '+profile+'/'+frame);
    for(let i=0;i<count;i++){
      const p=4*(frame*count*2+i),w=skinWeight.getY(i);
      A.fromArray(sk.skeleton.boneMatrices,16*skinIndex.getX(i));
      B.fromArray(sk.skeleton.boneMatrices,16*skinIndex.getY(i));
      a.fromBufferAttribute(position,i).applyMatrix4(A).lerp(b.fromBufferAttribute(position,i).applyMatrix4(B),w).toArray(data,p);
      a.fromBufferAttribute(normal,i).transformDirection(A).lerp(b.fromBufferAttribute(normal,i).transformDirection(B),w).toArray(data,p+count*4);
    }
  }
  sk.skeleton.dispose();mesh.material.dispose();
  geometry.deleteAttribute('skinWeight');geometry.deleteAttribute('skinIndex');
  const atlas=new T.DataTexture(data,count,frames*6,T.RGBAFormat,T.FloatType);
  atlas.needsUpdate=true;
  return {geometry,atlas};
}

function batch(game,f,profile) {
  const {geometry,atlas}=bake(f,profile);
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide});
  game.render.prepareMaterial(material,{wetness:false,key:'ps-vat',onBeforeCompile(sh){
    sh.uniforms.psSteps={value:atlas};
    sh.vertexShader=dyeShader+`
      attribute vec4 psClip;
      attribute vec4 psCoat,psLegs,psSkin,psHair,psLayer;
      attribute float surface;
      uniform highp sampler2D psSteps;
      varying float psCoverage;
    `+sh.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      float cut=psClip.w,style=psHair.w;
      bool bare=cut==2.||cut==4.||cut==5.||cut==13.;
      bool bell=cut==6.||cut==10.||cut==14.;
      bool yoke=cut==0.||cut==1.||cut==3.||cut==5.||cut==6.||cut==8.||cut==11.||cut==12.||cut==13.||cut==14.;
      bool arm=abs(position.x)>.125&&surface==0.;
      vec3 tint=psSkin.rgb;
      if(surface==1.){
        tint=position.y<1.076?psLegs.rgb:psCoat.rgb;
        if(yoke&&position.y>1.213+.23*position.x)tint=psLayer.rgb;
      }
      if(arm&&!bare&&position.y>.88)tint=cut==6.||cut==1.?psLayer.rgb:psCoat.rgb;
      if(surface==2.)tint=psLegs.rgb;
      if(surface==3.||surface==6.)tint=style==0.||style==11.?psSkin.rgb:style==9.?psLayer.rgb:psHair.rgb;
      if(surface==4.)tint=position.y<.04?vec3(.011,.016,.021):psCoat.rgb;
      if(surface==5.)tint=cut==14.||cut==8.?psCoat.rgb:psLayer.rgb;
      if(surface==0.&&!arm&&position.y>1.54){
        if(psCoat.w<0.&&position.y<1.59)tint=mix(psHair.rgb,tint,.21);
        if(position.y>1.65&&position.y<1.68&&position.z>0.)tint*=style==11.?.031:.51;
        tint*=.73+.27*smoothstep(1.55,1.58,position.y);
      }
      if(surface==1.||surface==2.||surface==5.||arm&&!bare)tint*=psDistrict(instanceMatrix[3].xz);
      vColor.rgb*=tint;
      psCoverage=psClip.z;
      int f=int(floor(psClip.x)),start=int(psClip.y)*${frames};
      int p=2*(start+f),q=2*(start+(f+1)%${frames});
      float w=fract(psClip.x);
    `).replace('#include <beginnormal_vertex>',`
      vec3 objectNormal=mix(texelFetch(psSteps,ivec2(gl_VertexID,p+1),0).xyz,
                            texelFetch(psSteps,ivec2(gl_VertexID,q+1),0).xyz,w);
    `).replace('#include <begin_vertex>',`
      vec3 transformed=mix(texelFetch(psSteps,ivec2(gl_VertexID,p),0).xyz,
                           texelFetch(psSteps,ivec2(gl_VertexID,q),0).xyz,w);
      if(surface==5.){
        float hem=smoothstep(.0,.61,1.09-position.y);
        float drop=cut==6.?-.084:cut==14.?-.068:cut==8.?.169:cut==5.?-.041:cut==4.?-.058:0.;
        if(cut==3.||cut==11.||cut==12.)hem=clamp((1.429-position.y)/.941,0.,1.);
        if(cut==11.)drop=-.207;
        if(cut==12.)drop=.22;
        transformed.y+=drop*hem;
        transformed.x*=1.+(cut==14.?.267:cut==4.?.11:cut==6.?.17:.04)*hem;
      }
      float stretch=length(instanceMatrix[0].xyz)/max(.01,length(instanceMatrix[1].xyz));
      if(arm||surface==1.&&abs(position.x)>.134&&position.y>1.234){
        float delta=psLayer.w/stretch-${f?'.18':'.21'};
        transformed.x+=sign(position.x)*delta;
        if(arm&&bell){
          float cuff=smoothstep(.89,.975,position.y)*(1.-smoothstep(1.,1.26,position.y));
          transformed.x+=sign(position.x)*(.017+.037*cuff);
        }
      }
      if(surface==1.&&yoke)transformed.x*=1.+(cut==13.||cut==3.||cut==11.||cut==12.?.25:.094)*smoothstep(1.137,1.337,position.y);
      if(surface==2.||surface==4.)transformed.x+=sign(position.x)*(psLegs.w/stretch-${f?'.094':'.09'});
      if(surface==3.||surface==0.&&!arm&&position.y>1.54){
        float jaw=1.-smoothstep(1.582,1.645,position.y);
        transformed.x*=mix(psSkin.w,abs(psCoat.w),jaw)/stretch;
        if(surface==3.){
          if(style==4.||style==9.){transformed.x*=1.28;transformed.y+=.017;}
          if(style==10.&&position.z>0.){transformed.y+=.026;vColor.rgb=mix(vColor.rgb,psSkin.rgb,.46);}
        }
      }
      if(surface==6.){
        if(style==5.){
          transformed.x*=.754;transformed.y+=.112-.64*(position.y-1.62);transformed.z-=.017;
        }else if(style==6.)transformed.x*=.43;
        else if(style!=7.&&style!=8.){transformed.y+=1.674-position.y;transformed.x*=.03;transformed.z-=position.z;}
      }
      
    `);
    sh.fragmentShader='varying float psCoverage;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=psCoverage) discard;
    `);
  }});
  const attrs=['psClip','psCoat','psLegs','psSkin','psHair','psLayer'].map(name=>{
    const size=4;
    const a=new T.InstancedBufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name,a);return a;
  });
  const mesh=new T.InstancedMesh(geometry,material,capacity);
  mesh.name='Promenade';mesh.frustumCulled=false;mesh.count=0;mesh.receiveShadow=true;
  mesh.userData.shadow='receive';mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);game.scene.add(mesh);
  return {mesh,attrs};
}
// Gameplay normally promotes walkers tens of metres before the camera
// arrives. If the camera jumps, or every gameplay slot is occupied, use
// a temporary skinned visual. Do not create an AI or physics actor here.
function closeVisual(c,game,looks){
  const visual=looks.visual(c),object=new T.Group();
  object.name='Promenade / near';object.add(visual.rig.mesh);
  object.scale.setScalar(c.scale);game.scene.add(object);
  return {...visual,object,position:object.position,action:'idle',
    velocity:new T.Vector3(),clock:c.clock??0,land:0,grounded:true,alive:true,heading:0,timer:0};
}
function retire(c,looks){
  if(!c.visual)return;
  c.clock=c.visual.clock;
  c.visual.object.removeFromParent();looks.release(c);c.visual=null;
}
function poseNear(c,game,dt,heading,coverage,looks,d2,sample){
  const refresh=sample||!c.visual?.object.visible;
  const v=c.visual??=closeVisual(c,game,looks);
  v.object.visible=coverage<1;if(coverage>=1)return;
  v.position.copy(c.position);v.object.rotation.y=v.heading=heading;
  v.phase=c.phase;v.clock+=dt;v.speed=c.speed;v.stride=c.stride;
  v.walk=smooth(c.speed,0,1.03);v.run=smooth(c.speed,1.65,3.45);
  v.velocity.set(Math.sin(heading)*c.speed,0,Math.cos(heading)*c.speed);
  detailLevel(v,d2,coverage);
  if(refresh)animate(v,game,false);
}
export function createCrowd(game) {
  const list=[],batches=[],looks=appearances(game),mat=new T.Matrix4(),colors=new Map();
  let tick=0;
  function rgb(x){if(!colors.has(x))colors.set(x,new T.Color(x));return colors.get(x);}
  function draw(c,coverage=1,heading=c.heading) {
    const b=c.body,index=b.farCut??0;
    const {mesh,attrs}=batches[index];
    if(mesh.count===capacity)return;
    const n=mesh.count++,s=c.scale,h=heading;
    const w=(.865+.27*b.mass)*s;
    mat.makeRotationY(h);
    mat.elements[0]*=w;mat.elements[2]*=w;mat.elements[5]=s;mat.elements[8]*=w;mat.elements[10]*=w;
    mat.setPosition(c.position);mesh.setMatrixAt(n,mat);
    attrs[0].setXYZW(n,(c.phase%1)*frames,c.speed<.12?0:c.speed>2.5?2:1,coverage,b.cut??0);
    const top=rgb(b.top),legs=rgb(b.pants),skin=rgb(b.skin),hair=rgb(b.hair);
    const jaw=(b.landmarks?.goR?.[0]??55)/55;
    attrs[1].setXYZW(n,top.r,top.g,top.b,b.beard&&b.beard!=='stubble'?-jaw:jaw);
    attrs[2].setXYZW(n,legs.r,legs.g,legs.b,b.hip);
    attrs[3].setXYZW(n,skin.r,skin.g,skin.b,b.shape.zy/68.4);
    attrs[4].setXYZW(n,hair.r,hair.g,hair.b,coiffure[b.style]??3);
    const outer=rgb(b.mantle??b.top);attrs[5].setXYZW(n,outer.r,outer.g,outer.b,b.arm);
  }
  return {list,batches,draw,
    async init(){
      for(let i=0;i<4;i++){
        batches.push(batch(game,i%2===1,i));
        game.loading.progress('characters',.35+.13*i,'Rehearsing the promenade');
        await game.yieldFrame();
      }
    },
    create(o={}){
      const body=person(game,o),position=new T.Vector3();
      if(o.position?.isVector3)position.copy(o.position);
      else if(o.position)position.fromArray(o.position);
      const plain=(!o.role||o.role==='ped')&&Object.keys(o).every(k=>defaultOptions.has(k));
      const c={body,options:{...o},plain,position,scale:body.height/1.797,heading:o.heading||0,speed:o.speed||0,phase:body.random(),
        remove(){retire(c,looks);const i=list.indexOf(c);if(i>=0)list.splice(i,1);}};
      list.push(c);return c;
    },
    begin(dt){
      tick++;looks.sync();
      const corridor=game.characters?.corridor;
      for(const b of batches)b.mesh.count=0;
      for(let i=0;i<list.length;i++){
        const c=list[i],p=c.position,s=c.speed;
        if(c.plain){
          if(!c.look)looks.prepare(c);
          c.plain=false;
        }
        const vx=s*Math.sin(c.heading),vz=s*Math.cos(c.heading);
        const avoid=corridor?.steer(c,vx,vz);
        p.x+=dt*(avoid?avoid.x:vx);p.z+=dt*(avoid?avoid.z:vz);
        if(((i+tick)&15)===0) p.y=game.physics.groundAt(p.x,p.z,p.y+.86)?.y??p.y;
        const pace=c.visual?.social.pace??1;
        c.stride=strideFor(s)*(pace+(1-pace)*smooth(s,1.65,3.45));
        c.phase=(c.phase+dt*(s<.12?.33:s/(c.stride*c.scale)))%1;
        const fade=c.viewFade=corridor?.fade(c)??0;
        const camera=game.camera.position,dx=camera.x-p.x,dz=camera.z-p.z;
        const dy=Math.max(0,p.y-camera.y,camera.y-p.y-c.body.height);
        const d2=dx*dx+dz*dz+dy*dy;
        const heading=avoid?Math.atan2(avoid.x,avoid.z):c.heading;
        const pooled=c.look&&!c.privateLook&&game.gameplay?.stream;
        const start=pooled?(game.characters.range??nearStart):15,end=start+(pooled?nearEnd-nearStart:4);
        if(d2<end**2){
          const atlas=smooth(Math.sqrt(d2),start,end)*(1-fade);
          // Advance the root and gait phase each frame. Match the regular
          // rig's pose sampling frequency for less prominent walkers.
          const sample=d2<10**2||((tick+i)&(d2>16**2?3:1))===0;
          if(fade<1||c.visual)poseNear(c,game,dt,heading,atlas+fade,looks,d2,sample);
          if(atlas>0)draw(c,atlas,heading);
        }else{
          if(c.visual){
            c.visual.object.visible=false;
            if(d2>(end+1)**2)retire(c,looks);
          }
          if(fade<1)draw(c,1-fade,heading);
        }
      }
    },
    finish(){
      for(const {mesh,attrs} of batches){
        mesh.visible=mesh.count>0;
        if(!mesh.visible)continue;
        mesh.instanceMatrix.needsUpdate=true;
        for(const attr of attrs)attr.needsUpdate=true;
      }
    }
  };
}
