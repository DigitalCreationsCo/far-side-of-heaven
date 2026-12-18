import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {alloy,shell,light,rib,glass} from './finishes.js';
import {tau,sides,smooth,delta,clamp} from './rig.js';
const {sin,cos,PI}=Math;
const obsidian=0x172026,steel=0x647884,tray=0x647d7b,bone=0xe3decf,brass=0xb78450,amber=0xfebe72,teal=0x83efeb;

// Rigid parts share a single skinned draw. Vertices remain in the rest
// frame, so dust, machining and handling wear stick to the castings.
function press(material){
  const xyz=[],norm=[],uv=[],tint=[],surface=[],ids=[],weights=[],indices=[],joints=[],origin=new Map();
  const p=new T.Vector3(),color=new T.Color(),q=new T.Quaternion(),e=new T.Euler();
  function pivot(parent,x,y,z){
    const joint=new T.Bone();joint.i=joints.length;joints.push(joint);
    joint.position.set(x,y,z);origin.set(joint,joint.position.clone());
    if(parent){parent.add(joint);joint.position.sub(origin.get(parent));}
    return joint;
  }
  function part(j,geometry,x,y,z,c,kind,rx=0,ry=0,rz=0){
    color.set(c);q.setFromEuler(e.set(rx,ry,rz));
    const base=surface.length,a=geometry.attributes;
    for(let i=0;i<a.position.count;i++){
      p.fromBufferAttribute(a.position,i).applyQuaternion(q);xyz.push(x+p.x,y+p.y,z+p.z);
      p.fromBufferAttribute(a.normal,i).applyQuaternion(q);norm.push(p.x,p.y,p.z);
      const patina=.963+.037*sin(x*17+y*48+z*5);
      tint.push(color.r*patina,color.g*patina,color.b*patina);
      uv.push(a.uv.getX(i),a.uv.getY(i));surface.push(kind);ids.push(j.i,0,0,0);weights.push(1,0,0,0);
    }
    if(geometry.index)for(const i of geometry.index.array)indices.push(i+base);
    else for(let i=0;i<a.position.count;i++)indices.push(base+i);
    geometry.dispose();
  }
  function box(j,x,y,z,w,h,d,rad,c,k=shell,rx=0,ry=0,rz=0){
    part(j,new RoundedBoxGeometry(w,h,d,rad>.035?2:1,rad),x,y,z,c,k,rx,ry,rz);
  }
  function drum(j,x,y,z,r,h,c,k=alloy,axis='x',segments=20){
    part(j,new T.CylinderGeometry(r*.998,r,h,segments),x,y,z,c,k,axis==='z'?PI/2:0,0,axis==='x'?PI/2:0);
  }
  function ring(j,x,y,z,r,t,c,k=light,axis='z'){
    part(j,new T.TorusGeometry(r,t,5,32),x,y,z,c,k,axis==='y'?PI/2:0,axis==='x'?PI/2:0);
  }
  function finish(){
    const geo=new T.BufferGeometry();
    for(const [name,v,n] of [['position',xyz,3],['normal',norm,3],['uv',uv,2],['color',tint,3],['surface',surface,1],['skinWeight',weights,4]]){
      geo.setAttribute(name,new T.Float32BufferAttribute(v,n));
    }
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
    geo.setAttribute('psResident',new T.Uint8BufferAttribute(new Uint8Array(surface.length),1,true));
    geo.setIndex(indices);
    const mesh=new T.SkinnedMesh(geo,material);
    mesh.add(joints[0]);mesh.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton(joints));mesh.castShadow=mesh.receiveShadow=true;
    mesh.userData.shadow='both';mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.53,0),1.6);
    return mesh;
  }
  return {pivot,box,drum,ring,finish};
}
function sensor(p,j,y,z,s=1){
  const {drum,ring}=p;
  drum(j,0,y,z,.087*s,.078*s,steel,alloy,'z',32);
  drum(j,0,y,z+.04*s,.074*s,.018*s,obsidian,glass,'z',32);
  ring(j,0,y,z+.049*s,.062*s,.0034*s,teal);
  drum(j,0,y,z+.052*s,.037*s,.012*s,brass,alloy,'z');
  drum(j,0,y,z+.059*s,.029*s,.012*s,0x112938,glass,'z');
  drum(j,-.008*s,y+.008*s,z+.066*s,.006*s,.002*s,teal,light,'z',12);
}
function service(p){
  const {pivot,box,drum,ring}=p,base=pivot(null,0,0,0),axle=pivot(base,0,.172,.015),eye=pivot(base,0,.848,.044);
  box(base,0,.299,0,.419,.279,.489,.082,obsidian,rib);
  box(base,0,.476,0,.537,.384,.489,.107,bone);
  box(base,0,.648,-.01,.492,.112,.427,.046,tray,alloy);
  box(base,0,.511,.232,.363,.174,.035,.018,obsidian);
  box(base,0,.501,.249,.331,.129,.012,.006,0x607979,alloy);
  box(base,0,.543,.257,.204,.007,.009,.003,teal,light);
  box(base,0,.469,.257,.083,.022,.008,.003,steel);
  for(let i=0;i<8;i++)box(base,0,.335+i*.011,.238,.209,.005,.017,.002,obsidian,rib);
  for(const s of sides){
    drum(axle,s*.237,.172,.015,.172,.103,obsidian,rib,'x',36);
    drum(axle,s*.292,.172,.015,.137,.023,steel,alloy,'x',36);
    drum(axle,s*.306,.172,.015,.099,.025,tray,shell);
    drum(axle,s*.324,.172,.015,.039,.016,brass);
    ring(axle,s*.306,.172,.015,.118,.0046,teal,light,'x');
    for(let i=0;i<8;i++){
      const a=tau*i/8;
      drum(axle,s*.319,.172+.075*sin(a),.015+.075*cos(a),.008,.005,obsidian,alloy,'x',8);
    }
    box(base,s*.249,.506,-.029,.056,.223,.302,.026,tray);
    box(base,s*.279,.526,-.011,.013,.098,.123,.006,bone);
    box(base,s*.269,.391,.168,.013,.076,.016,.004,amber,light);
  }
  drum(base,0,.717,.044,.084,.088,steel,alloy,'y');
  ring(base,0,.734,.044,.083,.005,brass,alloy,'y');
  box(eye,0,.852,.044,.433,.223,.287,.092,bone);
  box(eye,0,.854,.173,.373,.17,.085,.042,obsidian,glass);
  sensor(p,eye,.854,.212,.814);
  for(const s of sides){
    drum(eye,s*.196,.852,.04,.066,.044,tray);
    drum(eye,s*.114,.868,.218,.018,.013,brass,alloy,'z');
    drum(eye,s*.114,.868,.227,.011,.008,teal,light,'z');
  }
  return (t,d)=>{axle.rotation.x=d/.172;eye.rotation.y=.59*sin(t*.74);eye.rotation.x=.114*cos(t*.85);};
}
function carrier(p){
  const {pivot,box,drum,ring}=p,base=pivot(null,0,0,0),legs=[];
  box(base,0,.749,0,.512,.246,1.098,.098,obsidian,rib);
  box(base,0,.843,-.016,.616,.151,1.125,.053,tray);
  box(base,0,.942,-.055,.601,.124,.972,.028,steel,alloy);
  box(base,0,1.098,-.055,.569,.272,.914,.053,0xb07a46);
  box(base,0,1.227,-.055,.576,.038,.919,.017,bone);
  box(base,0,1.251,-.055,.337,.021,.611,.01,0x6c4730,alloy);
  for(const k of sides){
    box(base,0,1.109,k*.3-.055,.601,.321,.054,.021,obsidian);
    for(const s of sides){
      box(base,s*.309,1.089,k*.3-.055,.034,.096,.102,.011,steel,alloy);
      box(base,s*.33,1.095,k*.3-.055,.009,.016,.061,.004,amber,light);
    }
  }
  const head=pivot(base,0,.753,.564);
  box(head,0,.8,.611,.409,.188,.24,.052,bone);
  box(head,0,.785,.727,.359,.125,.046,.021,obsidian,glass);
  sensor(p,head,.793,.741,.68);
  for(const s of sides)for(const k of sides){
    const x=s*.324,z=k*.385,y=.753;
    const hip=pivot(base,x,y,z),knee=pivot(hip,x,y-.416,z),foot=pivot(knee,x,y-.832,z);
    legs.push({hip,knee,foot,s,k});
    drum(base,x*.891,y,z,.113,.16,steel);
    drum(hip,x,y,z,.097,.123,tray,shell);
    drum(hip,x+s*.065,y,z,.076,.013,obsidian,alloy);
    ring(hip,x+s*.072,y,z,.062,.0048,amber,light,'x');
    drum(hip,x+s*.074,y,z,.038,.011,brass);
    box(hip,x,y-.205,z,.13,.357,.158,.038,bone);
    box(hip,x+s*.063,y-.201,z,.023,.207,.075,.011,tray,alloy);
    box(hip,x,y-.231,z-k*.081,.089,.186,.032,.014,0x2b3236,rib);
    drum(knee,x,y-.416,z,.082,.139,obsidian);
    drum(knee,x+s*.072,y-.416,z,.065,.019,steel);
    drum(knee,x+s*.083,y-.416,z,.032,.015,brass);
    box(knee,x,y-.584,z,.097,.318,.105,.024,tray,alloy);
    drum(knee,x,y-.726,z,.033,.176,steel,alloy,'y');
    drum(knee,x,y-.677,z+k*.055,.012,.211,brass,alloy,'y',12);
    drum(foot,x,y-.832,z,.047,.099,steel);
    box(foot,x,y-.855,z,.114,.061,.182,.027,obsidian,rib);
  }
  return (t,d,speed)=>{
    const moving=smooth(speed,0,.62),phase=d/.83;
    const bob=.012*sin(phase*tau*2)*moving;
    base.position.y=bob;head.rotation.y=.242*sin(t*.972);head.rotation.x=.092*sin(t*.66);
    for(const leg of legs){
      const u=(phase+(leg.s===leg.k?.5:0))%1,contact=.64;
      const q=clamp((u-contact)/(1-contact),0,1);
      const z=((u<contact?contact*.5-u:-contact*.5+contact*smooth(q))*.83)*moving;
      const h=.753+bob-.053-.142*sin(PI*q)*moving;
      const theta=Math.acos(clamp(Math.hypot(z,h)/.832,0,.9999));
      leg.hip.rotation.x=-Math.atan2(z,h)-leg.k*theta;
      leg.knee.rotation.x=2*leg.k*theta;
      leg.foot.rotation.x=-leg.knee.rotation.x-leg.hip.rotation.x;
    }
  };
}
export function robotFactory(game,api){
  const list=api.robots=[];
  api.createRobot=(o={})=>{
    const p=press(api.material),type=o.type==='carrier'||o.type==='quadruped'?'carrier':'service';
    const pose=type==='carrier'?carrier(p):service(p),object=p.finish();
    object.name='Meridian '+type;game.scene.add(object);
    if(o.position?.isVector3)object.position.copy(o.position);else if(o.position)object.position.fromArray(o.position);
    const velocity=new T.Vector3();
    let distance=0,clock=(o.seed??1)*.471;
    const bot={object,type,position:object.position,velocity,
      get heading(){return object.rotation.y;},set heading(h){object.rotation.y=h;},
      setMove(dx,dz,speed=0){velocity.set(dx,0,dz).normalize().multiplyScalar(speed);},
      remove(){
        const i=list.indexOf(this);if(i<0)return;
        list.splice(i,1);object.removeFromParent();object.geometry.dispose();object.skeleton.dispose();
      },
      animate(t,d=distance,s=velocity.length()){pose(t,d,s);},
      update(dt){
        clock+=dt;
        if(this.patrol){
          const route=this.patrol;
          route.phase+=dt*.323;
          this.setMove(cos(route.phase),-sin(route.phase),route.radius*.323);
        }
        const speed=velocity.length(),pos=object.position;
        if(speed>.001){
          pos.addScaledVector(velocity,dt);distance+=speed*dt;
          const ground=game.physics.groundAt(pos.x,pos.z,pos.y+.63);
          if(ground)pos.y=ground.y;
          this.heading+=delta(this.heading,Math.atan2(velocity.x,velocity.z))*(1-Math.exp(-dt*9));
        }
        const d=pos.distanceToSquared(game.camera.position);
        object.visible=d<72*72;object.castShadow=d<19*19;
        if(object.visible)pose(clock,distance,speed);
      }
    };
    bot.heading=o.heading||0;list.push(bot);pose(clock,0,0);return bot;
  };
}
