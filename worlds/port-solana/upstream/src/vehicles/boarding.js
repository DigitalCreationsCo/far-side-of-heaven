import {Vector3} from 'three';

const smooth=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
const walls={static:true,surfaces:true,dynamic:false};

// The character root travels down into the seat, while the vehicle camera
// follows a point above the roof. Move between those two camera rigs without
// following the skeleton through the shell. Only active on animated handoffs.
export function boardingView(game){
  const foot=new Vector3(),seat=new Vector3(),back=new Vector3(),right=new Vector3();
  const lastEye=new Vector3(),lastTarget=new Vector3(),ray=new Vector3(),sample=new Vector3();
  const shelterHalf=new Vector3(3.6,1.3,3.6);
  let transition=null,zoom=1,elapsed=0,reach=0;
  function reset(){transition=null;reach=0}
  function subject(){
    const p=game.player,tr=p?.character?.transition;
    if(tr)return tr.v?.flight?tr.v:null;
    // Retain the last framing while the character rig's own arm damps to
    // its new length. Respawns, cancelled boarding and instant exits bypass it.
    if(!transition||!p?.character?.alive)return null;
    const {v,enter}=transition;
    if(v.destroyed||(enter?p.vehicle!==v:p.vehicle||p.position.distanceToSquared(foot)>36))return null;
    return v;
  }
  function clear(target,eye,weight){
    ray.subVectors(eye,target);
    const len=ray.length();
    if(len<.001)return len;
    ray.divideScalar(len);
    let limit=len;
    const clearance=.23+.05*weight;
    // The centre ray misses a wall on the edge of the near plane. Test
    // both corners as well, including during the blend back to walking.
    for(let i=-1;i<=1;i++){
      sample.copy(target).addScaledVector(right,i*.24*weight);
      const hit=game.physics.raycast(sample,ray,limit+clearance,walls);
      if(hit)limit=Math.min(limit,Math.max(.15,hit.distance-clearance));
    }
    return limit;
  }
  // Storefront shades extend past the wall collider. Keep the crane below
  // their valance and feather the height change across the last 1.6 metres.
  function shelter(eye,y){
    if(!game.physics.collideOBB)return 0;
    sample.set(eye.x,y+.75,eye.z);
    let cover=0;
    for(const hit of game.physics.collideOBB(sample,shelterHalf)){
      if(hit.tag!=='building')continue;
      const n=hit.normal,dist=3.6*(Math.abs(n.x)+Math.abs(n.z))-hit.depth;
      cover=Math.max(cover,smooth((3.6-dist)/1.6));
    }
    return cover;
  }
  function move(v,target,dt){
    const camera=game.camera,eye=camera.position,rig=game.characters.camera;
    const {yaw,pitch}=rig,s=Math.sin(yaw),c=Math.cos(yaw);
    back.set(-s*Math.cos(pitch),Math.sin(pitch),-c*Math.cos(pitch));
    right.set(-c,0,s);
    const tr=game.player.character.transition;
    const up=Math.max(1.17,v.height*.79),far=Math.max(5.15,v.length*.8+2)+Math.min(v.speed*.055,2.4);
    seat.copy(v.position);seat.y+=up;
    let mix=1,arc=0;
    if(tr){
      if(transition!==tr){
        transition=tr;elapsed=0;reach=0;
        foot.copy(tr.enter?game.player.character.position:v.doorPosition('left'));
        if(!tr.enter)foot.y=game.physics.groundAt(foot.x,foot.z,foot.y+1.2)?.y??foot.y;
        foot.y+=1.24;
        const ratio=sample.subVectors(eye,tr.enter?foot:seat).dot(back)/(tr.enter?3.32:far);
        zoom=ratio>1.2?1.38:ratio>.69&&ratio<.81?.75:1;
      }
      const u=tr.enter?tr.t:1-tr.t,pan=smooth((u-.14)/.81);
      target.copy(foot).addScaledVector(right,.31).lerp(seat,pan);
      // Extend and crane up before swinging over the wing. This also clears
      // curb furniture that has no static collider. Mirror the arc on exit.
      const boom=(3.32+(far-3.32)*smooth(u/.71))*zoom;
      eye.copy(target).addScaledVector(back,boom);
      arc=Math.sin(Math.PI*u)**2;
      eye.y+=arc*Math.min(2.5,far*.315);
    }else{
      elapsed+=dt;
      mix=1-smooth(elapsed/.44);
      if(!mix){reset();return 0}
      ray.set(0,0,-1).applyQuaternion(camera.quaternion);
      target.copy(eye).addScaledVector(ray,Math.max(.3,sample.subVectors(transition.enter?seat:foot,eye).dot(ray)));
      target.lerp(lastTarget,mix);
      eye.lerp(lastEye,mix);
    }
    let limit=clear(target,eye,mix);
    // Slide upwards at close walls. Recast that new ray so awnings and
    // low ceilings still bound the camera. Allow immediate contraction.
    const lift=Math.min(2.2,Math.max(0,Math.min(5,v.spec.l+1.25)-limit));
    if(arc){
      eye.copy(target).addScaledVector(ray,limit);
      const cover=shelter(eye,target.y),raised=eye.y+lift*Math.min(1,arc*2);
      const low=Math.max(eye.y-arc*2.5,Math.min(eye.y,target.y+.85));
      const height=raised+(low-raised)*cover;
      if(Math.abs(height-eye.y)>.001){
        eye.y=height;
        limit=clear(target,eye,mix);
      }
    }
    reach=reach&&limit>reach?limit+(reach-limit)*Math.exp(-dt*13):limit;
    eye.copy(target).addScaledVector(ray,reach);
    const floor=game.physics.groundAt(eye.x,eye.z,target.y+.25);
    if(floor)eye.y=Math.max(eye.y,floor.y+.21);
    camera.lookAt(target);
    if(tr){lastTarget.copy(target);lastEye.copy(eye)}
    return mix;
  }
  return {subject,move,reset};
}
