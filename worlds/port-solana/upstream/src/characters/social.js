import {smooth,delta,clamp} from './rig.js';

const {sin,cos,abs,hypot,atan2}=Math;
const free=c=>c.alive&&!c.vehicle&&!c.transition&&!c.rag&&!c.aim&&!c.held&&!c.body.hero&&!c.portrait;
const canTalk=c=>c.action==='sit'||(c.action==='idle'||c.action==='wave')&&c.speed<.23&&c.move.lengthSq()<.05;
const distance=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
const hash=seed=>((Math.imul(seed,2654435761)>>>0)/4294967296);

export function socialState(body,activity){
  const n=hash(body.seed);
  return {activity,n,kind:'',party:null,slot:0,talk:0,listen:0,swipe:0,sip:0,yaw:0,dx:0,dz:0,
    pace:body.synthetic||body.hero?1:1.044-.061*body.mass-.073*smooth(body.age,46,79)+.055*(n-.5),
    carriage:body.synthetic||body.hero?1:.96+.23*n-.14*body.mass-.18*smooth(body.age,55,80)};
}

// Discover plausible conversations locally. AI owns goals and actions. This
// layer only directs attention, hand performance and short-range avoidance.
export function streetLife(game,api){
  const neighbors=[],patrols=[],parties=[];
  let sample=0,time=0;
  function gather(){
    neighbors.length=0;
    for(const c of api.peds){
      const p=c.social;
      if(!p)continue;
      p.party=null;
      if(!free(c)||c.body.warden||!canTalk(c)||p.activity==='ar'||!c.object.visible||
         c.position.distanceToSquared(game.camera.position)>16**2)continue;
      neighbors.push(c);
    }
    let count=0;
    for(let i=0;i<neighbors.length;i++){
      const a=neighbors[i];if(a.social.party)continue;
      const group=parties[count]??=[];
      group.length=1;group[0]=a;
      for(let j=i+1;j<neighbors.length&&group.length<3;j++){
        const b=neighbors[j];
        if(b.social.party||abs(a.position.y-b.position.y)>.5||(b.action==='sit')!==(a.action==='sit'))continue;
        const d=distance(a.position,b.position);
        if(d<.46||d>5.32||group.length===2&&distance(group[1].position,b.position)>5.61)continue;
        const yaw=atan2(b.position.x-a.position.x,b.position.z-a.position.z);
        if(abs(delta(a.heading,yaw))>1.27||abs(delta(b.heading,yaw+Math.PI))>1.27)continue;
        group.push(b);
      }
      if(group.length<2)continue;
      for(let j=0;j<group.length;j++){
        const p=group[j].social;p.party=group;p.slot=j;
      }
      count++;
    }
    // Do not keep retired residents alive through an old conversation.
    for(let i=count;i<parties.length;i++)parties[i].length=0;
  }
  function yieldToPatrol(c,p){
    let best=0;
    for(const w of patrols){
      const x=c.position.x-w.position.x,z=c.position.z-w.position.z;
      if(x*x+z*z>16||abs(c.position.y-w.position.y)>.86)continue;
      const ux=sin(w.heading),uz=cos(w.heading);
      const along=x*ux+z*uz,side=x*uz-z*ux;
      if(along<-.34||along>3.64||abs(side)>1.31)continue;
      const predicted=side+clamp(along*.4,0,.53)*(c.move.x*uz-c.move.z*ux);
      const clearance=Math.min(abs(side),abs(predicted));
      const strength=1.24*(1-smooth(clearance,.78,1.25))*(1-smooth(along,1.6,3.64));
      if(strength<=best)continue;
      best=strength;
      const sign=abs(side)>.095?Math.sign(side):p.n>.5?1:-1;
      p.dx=uz*sign*strength;p.dz=-ux*sign*strength;
    }
  }
  return function update(dt){
    time+=dt;sample-=dt;
    if(sample<=0){gather();sample=.31;}
    patrols.length=0;
    for(const w of api.peds)if(w.body.warden&&w.alive&&!w.vehicle&&(w.speed>.28||w.move.lengthSq()>.1))patrols.push(w);
    const wave=game.uniforms?.uMeridianPulse?.value;
    const rate=1-Math.exp(-9*dt);
    for(const c of api.peds){
      const p=c.social;if(!p)continue;
      p.dx=p.dz=p.swipe=p.sip=0;
      p.kind='';c.pulseLook=0;
      if(!free(c)||c.body.warden||!c.object.visible||c.position.distanceToSquared(game.camera.position)>25**2||
         (c.action!=='idle'&&c.action!=='sit'&&c.action!=='wave')){
        p.talk=p.listen=p.yaw=0;continue;
      }
      if(patrols.length&&c.action==='idle'&&c.speed<2.75)yieldToPatrol(c,p);
      if(wave){
        // Same eight-second, 4 km wave as the city. Residents do not all
        // react on the very same frame as the light passes underfoot.
        const since=(wave.w*8-hypot(c.position.x-wave.x,c.position.z-wave.z)/500-.27*p.n+16)%8;
        c.pulseLook=smooth(since,0,.29)*(1-smooth(since,.86,1.67));
      }
      const seated=c.action==='sit',atRest=canTalk(c);
      let speaking=0,listening=0,yaw=0;
      if(atRest&&p.party&&p.party.includes(c)&&!p.dx&&!p.dz){
        const party=p.party,beat=time*.415+party[0].social.n*3,turn=Math.floor(beat)%party.length;
        const partner=party[turn===p.slot?(turn+1)%party.length:turn];
        if(partner&&partner!==c&&partner.object.parent&&free(partner)&&distance(c.position,partner.position)<6.1){
          const t=beat%1;
          p.kind='conversation';
          speaking=turn===p.slot?smooth(t,0,.13)*(1-smooth(t,.69,.98)):0;
          listening=turn===p.slot?0:1;
          yaw=clamp(delta(c.heading,atan2(partner.position.x-c.position.x,partner.position.z-c.position.z)),-.93,.93);
        }
      }
      const ar=p.activity==='ar';
      if(seated){
        p.kind='cafe';
        const phase=(time+p.n*8.47)%8.47;
        p.sip=smooth(phase,.1,1.01)*(1-smooth(phase,1.73,2.64));
        if(!listening&&!speaking)yaw=.47*sin(time*.83+p.n*19);
        yaw*=1-p.sip*.85;
      }else if(!p.kind&&c.action==='idle'&&!p.dx&&!p.dz&&c.speed<1.77&&
        (ar||p.n<.19||atRest&&(p.n<.37||c.idlePose==='phone'))){
        const phase=(time+p.n*5.96)%(ar?3.33:atRest?7.92:10.11);
        if(phase<1.42){p.swipe=phase;p.kind='ar';}
      }
      p.talk+=(speaking-p.talk)*rate;p.listen+=(listening-p.listen)*rate;
      p.yaw+=(yaw-p.yaw)*rate;
    }
  };
}
