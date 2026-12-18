import {clamp,mix,smooth} from './rig.js';

// Follow camera to player in a horizontal basis. A vertical interval test
// keeps the boom from clearing people on a different deck or the road below.
export function followCorridor(game){
  const result={x:0,z:0};
  let active=false,x=0,y=0,z=0,ux=0,uz=1,length=0,dy=0,limit2=0;
  function begin(){
    const {player,camera,debug,params}=game;
    active=game.state==='playing'&&!!player&&!debug.fixed&&!debug.freecam&&!debug.photo&&!params.cam&&!params.shot;
    if(!active)return;
    const p=player.position,o=camera.position;
    x=o.x;y=o.y;z=o.z;
    const dx=p.x-x,dz=p.z-z;
    length=Math.sqrt(dx*dx+dz*dz);
    ux=length>.001?dx/length:0;uz=length>.001?dz/length:1;
    dy=p.y+(player.vehicle?Math.max(1.17,(player.vehicle.height||1.5)*.79):1.24)-y;
    limit2=(length+3.6)**2;
  }
  function fade(c){
    if(!active||c===game.player.character||c.vehicle&&c.vehicle===game.player.vehicle)return 0;
    const p=c.position,dx=p.x-x,dz=p.z-z,d2=dx*dx+dz*dz;
    if(d2>limit2)return 0;
    const high=p.y+(c.action==='sit'?.77:1)*c.body.height;
    const above=Math.max(p.y-y,0,y-high);
    const near=1-smooth(d2+above*above,1.49**2,1.87**2);
    if(near===1||length<.01)return near;
    const along=dx*ux+dz*uz;
    if(along<=0||along>=length+.05)return near;
    const h=y+dy*along/length;
    const gap=Math.max(p.y-h,0,h-high);
    const side=Math.abs(dx*uz-dz*ux);
    const width=(c.body.arm||.19)+.135+.243*Math.min(1,along/length);
    const line=(1-smooth(side,width,width+.335))*(1-smooth(gap,.04,.29));
    return Math.max(near,line*(1-smooth(along,length-.22,length+.05)));
  }
  // Deflect the requested velocity, never the root transform. Walkers going
  // across the boom route toward its nearer end. Walkers following its axis
  // pass to the side. Physics still resolves walls and other solid obstacles.
  function steer(c,vx,vz){
    if(!active||length<.35||c.body.hero||c.aim||c.transition||c.vehicle||c.action&&c.action!=='idle')return null;
    const p=c.position,dx=p.x-x,dz=p.z-z,speed2=vx*vx+vz*vz;
    if(speed2<.004||speed2>2.7**2||dx*dx+dz*dz>limit2)return null;
    const u=dx*ux+dz*uz,v=dx*uz-dz*ux;
    const h=y+dy*clamp(u/length,0,1);
    if(h<p.y-.17||h>p.y+c.body.height+.28||u< -2.72||u>length+1.94||Math.abs(v)>2.65)return null;
    const speed=Math.sqrt(speed2);
    let a=(vx*ux+vz*uz)/speed,b=(vx*uz-vz*ux)/speed;
    const horizon=Math.min(.99,speed*.54);
    const futureU=u+a*horizon,futureV=v+b*horizon;
    const radius=1.057+.978*(1-smooth(u,-.14,1.73));
    const end=clamp(futureU,0,length);
    const d=Math.hypot(futureU-end,futureV);
    if(d>radius+.34||v*b>.24&&Math.abs(v)>.52)return null;
    const strength=1-smooth(d,radius-.32,radius+.34);
    const crossing=Math.abs(b)>.52&&v*b<-.08;
    if(crossing){
      // Commit to the same side until rounding the end, even if the camera
      // moves slightly or the walking AI updates the desired heading.
      const mid=u-length*.5;
      if(!c.passEnd||Math.abs(mid)>.23)c.passEnd=mid<0?-1:1;
      const toward=c.passEnd;
      const nearEnd=toward<0?-u:u-length;
      const around=smooth(nearEnd,.0,radius);
      a=mix(a,toward*(1-around*.85),strength);
      b=mix(b,Math.sign(v)*(.27-1.21*around),strength);
    }else{
      const side=Math.abs(v)>.077?Math.sign(v):Math.abs(b)>.17?Math.sign(b):c.body.seed%2?1:-1;
      b+=side*strength*(1.27+Math.abs(b));
    }
    const k=speed/Math.max(.25,Math.sqrt(a*a+b*b));
    result.x=(ux*a+uz*b)*k;result.z=(uz*a-ux*b)*k;
    return result;
  }
  return {begin,fade,steer};
}
