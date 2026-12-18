import * as T from 'three';
import {rig,smooth,shadowLOD} from './rig.js';
import {model,person} from './body.js';
import {socialState} from './social.js';

// One prewarmed wardrobe entry owns the appearance, independent of which
// gameplay slot currently simulates the walker. No search for a lookalike.
const templates=new WeakSet();
export function isTemplate(g){return templates.has(g);}
function snapshot(c){
  return {body:c.body,street:c.streetGeometry,fine:c.fineGeometry,material:c.rig.mesh.material,
    idle:c.idlePose,role:c.role};
}
export function maskGeometry(g){
  // Two inclusive/exclusive dither thresholds packed into one scalar.
  const mask=new T.Uint16BufferAttribute(new Uint16Array(g.attributes.position.count),1);
  mask.setUsage(T.DynamicDrawUsage);
  return g.setAttribute('psResident',mask);
}
function mask(g,low,high=1){
  const value=Math.floor(low*255)+256*(255-Math.floor(high*255));
  const a=g.attributes.psResident;
  if(a.array[0]===value)return;
  a.array.fill(value);a.needsUpdate=true;
}
function duplicate(g){
  // Only the per-draw coverage changes. The generated indices and the
  // substantial static vertex data live once per wardrobe entry.
  const copy=new T.BufferGeometry();
  copy.index=g.index;
  copy.userData.shadowCount=g.userData.shadowCount;
  copy.setDrawRange(g.drawRange.start,g.drawRange.count);
  for(const name in g.attributes)if(name!=='psResident')copy.setAttribute(name,g.attributes[name]);
  for(const a of g.groups)copy.addGroup(a.start,a.count,a.materialIndex);
  copy.boundingSphere=g.boundingSphere;
  return maskGeometry(copy);
}
function instance(look){
  const body=look.body,sk=rig(body);
  const streetGeometry=duplicate(look.street),fineGeometry=duplicate(look.fine);
  sk.mesh=new T.SkinnedMesh(streetGeometry,look.material);
  shadowLOD(sk.mesh);
  sk.mesh.add(sk.map.hips);sk.mesh.bind(sk.skeleton,new T.Matrix4());
  sk.mesh.receiveShadow=sk.mesh.castShadow=true;sk.mesh.userData.shadow='both';
  sk.mesh.boundingSphere=streetGeometry.boundingSphere.clone();
  return {body,age:body.age,rig:sk,phone:sk.map.handset,scale:body.height/1.797,streetGeometry,fineGeometry,
    idlePose:look.idle,nearPortrait:!body.synthetic,blend:null,social:socialState(body)};
}
function freeInstance(v){
  v.rig.skeleton.dispose();
  for(const geo of [v.fineGeometry,v.streetGeometry]){
    // Shared attributes are owned by the template. Dispose only the private
    // mask and VAO so a retiring walker cannot invalidate a second one.
    geo.index=null;
    geo.attributes={psResident:geo.attributes.psResident};geo.dispose();
  }
}
function attach(c,v){
  c.blend?.removeFromParent();c.rig.mesh.removeFromParent();
  Object.assign(c,v);
  c.object.scale.setScalar(c.scale);
  c.object.add(c.rig.mesh);
  c.rig.map['hand-1'].add(c.grip);
  c.coverage=undefined;
}
function useLook(c,look){
  if(c.body===look.body)return;
  const v=instance(look),home={};
  for(const k in v)home[k]=c[k];
  attach(c,v);
  // stream.release detaches the root before returning this slot to its
  // free list. A new resident gets a clean rig, including the original grip.
  function restore(){
    c.object.removeEventListener('removed',restore);
    attach(c,home);freeInstance(v);
  }
  c.object.addEventListener('removed',restore);
}

export function appearances(game){
  const assigned=new WeakMap(),distant=new WeakMap(),roster=[],bySeed=new Map();
  let source;
  function collect(stream){
    source=stream;roster.length=0;bySeed.clear();
    for(const list of [stream?.rigs||[],game.characters.peds])for(const c of list){
      if(!c.fineGeometry||!['ped','android'].includes(c.role)||c.portrait)continue;
      const a=snapshot(c);
      templates.add(a.fine);templates.add(a.street);
      roster.push(a);bySeed.set(c.body.seed,a);
    }
    roster.sort((a,b)=>a.body.seed-b.body.seed);
  }
  function choose(c){
    const seed=c.body.seed,role=c.body.synthetic?'android':'ped';
    const exact=bySeed.get(seed);
    if(exact?.role===role)return exact;
    // New background spawns receive a deterministic wardrobe index before
    // the first frame. The index never depends on free-list order.
    const start=(Math.imul(seed,2654435761)>>>0)%roster.length;
    let fallback;
    for(let i=0;i<roster.length;i++){
      const look=roster[(start+i)%roster.length];
      if(look.role!==role)continue;
      const b=look.body;
      fallback??=look;
      if(b.f===c.body.f&&b.outfit===c.body.outfit)return look;
    }
    return fallback;
  }
  function seeded(c){
    const template=choose(c),seed=c.body.seed;
    if(!template||template.body.seed===seed)return template;
    // Identity and the prebuilt geometry index are separate. Keep the
    // caller's seed for animation, AI, and subsequent promotions.
    return {...template,body:{...template.body,seed,template:template.body.seed}};
  }
  function sync(){
    const {stream,peds}=game.gameplay||{};
    if(!stream?.rigs||!peds?.far||!peds.people)return;
    if(source!==stream)collect(stream);
    // The gameplay record survives both transfers. Never key this map by
    // the pooled actor, world coordinates, array index or a nearest seed.
    for(const a of peds.far){
      const c=a.character;
      if(c.look)continue;
      distant.set(a,c);
      const look=assigned.get(a)||seeded(c);
      if(!look)continue;
      assigned.set(a,look);
      c.look=look;c.body=look.body;c.scale=look.body.height/1.797;
    }
    for(const a of peds.people){
      const c=a.character;
      if(!c.fineGeometry)continue;
      const look=assigned.get(a),previous=distant.get(a);
      if(!look)assigned.set(a,snapshot(c));
      else if(previous||c.body!==look.body){
        distant.delete(a);useLook(c,look);
        // The incoming mesh must be posed on its first visible frame,
        // even when its 15 Hz animation slot is still three frames away.
        c.poseDirty=true;
        if(previous?.clock!==undefined)c.clock=previous.clock;
        const speed=a.wait?0:previous?.speed??a.speed??0;
        c.speed=speed;c.walk=smooth(speed,0,1.03);c.run=smooth(speed,1.65,3.45);
        c.velocity.set(Math.sin(c.heading)*speed,0,Math.cos(c.heading)*speed);
      }
    }
  }
  return {sync,
    prepare(c){
      // A standalone crowd has no gameplay pool. Use the prepared cast
      // for uncustomized extras before drawing their first atlas sample.
      // Explicit outfits, facial controls and other authored options still
      // use their exact procedural geometry.
      if(game.gameplay?.stream||game.characters.peds.length<24)return;
      if(!roster.length)collect(null);
      const look=seeded(c);
      if(!look)return;
      c.look=look;c.body=look.body;c.scale=look.body.height/1.797;
    },
    visual(c){
      if(!c.look){
        // Direct crowd API, including authored faces outside gameplay.
        // Build from the original inputs. Never borrow a different seed.
        const body=person(game,c.options),mat=game.characters.material;
        const near=model(body,mat,1),street=model(person(game,c.options),mat,0);
        c.look={body,fine:near.mesh.geometry,street:street.mesh.geometry,material:near.mesh.material,idle:'relaxed'};
        c.privateLook=true;
        near.skeleton.dispose();street.skeleton.dispose();
      }
      return instance(c.look);
    },
    release(c){
      freeInstance(c.visual);
      if(c.privateLook){
        c.look.street.dispose();c.look.fine.dispose();c.look=null;c.privateLook=false;
      }
    }
  };
}

// Both meshes use the same pose and bone texture. Give them complementary
// screen samples through the narrow transition instead of switching abruptly.
export function detailLevel(c,d2,coverage){
  const {fineGeometry:fine,streetGeometry:street}=c,mesh=c.rig.mesh;
  if(!fine){mask(mesh.geometry,coverage);return;}
  const synthetic=c.body.synthetic,high=mesh.geometry===fine;
  const near=synthetic?4.82:5.05,far=synthetic?5.28:5.55;
  const close=high?d2<far*far:d2<=near*near;
  if(close!==high)mesh.geometry=close?fine:street;
  if(c.blend)c.blend.visible=false;
  if(d2<=near*near||d2>=far*far||coverage>0){
    mask(mesh.geometry,coverage);return;
  }
  if(!c.blend){
    const other=new T.SkinnedMesh(street,mesh.material);
    other.bind(c.rig.skeleton,new T.Matrix4());
    other.name='Wardrobe transition';other.receiveShadow=true;
    other.userData.shadow='receive';other.boundingSphere=street.boundingSphere.clone();
    c.blend=other;
  }
  const other=c.blend;
  if(!other.parent)c.object.add(other);
  other.geometry=close?street:fine;
  other.visible=true;
  const split=smooth(Math.sqrt(d2),near,far);
  mask(street,0,split);mask(fine,split);
}
