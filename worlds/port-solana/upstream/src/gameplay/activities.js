import * as T from 'three';
import {murmuration} from './murmuration.js';
import {clamp,focus,land} from './common.js';

// One GPU flock traverses the city. Its close work group is pooled separately,
// so hands-on maintenance can follow actual façade and soil coordinates.
export function createActivities(game,api){
  const home=new T.Vector3(108,54,660),target=home.clone(),goal=home.clone(),q=new T.Vector3();
  const flock=game.render?.swarms?.create?.({count:20000,position:home.toArray(),radius:48,speed:15,size:.19,seed:101});
  const current=murmuration(game,flock);
  const crew=api.aviation.batch('courier',10),object=new T.Object3D();
  const tool=new T.Object3D(),delta=new T.Vector3(),up=new T.Vector3(0,1,0),surface=new T.Vector3();
  const ray=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,6,1,true),new T.MeshBasicMaterial({
    color:new T.Color(.65,3.4,4.8),blending:T.AdditiveBlending,transparent:true,opacity:.41,depthWrite:false}),10);
  ray.name='Façade annealing';ray.frustumCulled=false;ray.count=0;ray.visible=false;game.scene.add(ray);
  const work=[{position:home,kind:'repair',nx:0,nz:1,reach:3,width:10}];
  const stats={repair:0,clean:0,water:0,disturbances:0};
  for(const k of game.buildings?.skyGardens||[])if(Number.isFinite(k.y+k.nx+k.nz))
    work.push({position:new T.Vector3(k.x+k.nx*.5,k.y+3.58,k.z+k.nz*.5),kind:'water',nx:k.nx,nz:k.nz,width:k.width});
  for(const b of game.buildings?.footprints||[]){
    const lot=game.city?.lots[b.lotId];
    if(!lot||b.lotId%5||!lot.front?.dir||!(b.w>6&&b.d>2))continue;
    const [dx,dz]=lot.front.dir;
    const center=new T.Vector3(b.x+dx*(b.d*.5+2.73),b.baseY+Math.min(b.height*.53||9,10.4),b.z+dz*(b.d*.5+2.73));
    if(Number.isFinite(center.lengthSq()))work.push({position:center,kind:'repair',nx:dx,nz:dz,reach:2.66,width:b.w});
  }
  for(let z=-1340;z<=1390;z+=64){
    const x=1207+7*Math.sin(z*.026);
    work.push({position:new T.Vector3(x,land(game,x,z)+2.93,z),kind:'clean',nx:1,nz:0,width:23});
  }
  let clock=0,next=0,burst=0,emit=0,site=work[0];
  function disturb(p){
    if(p.distanceToSquared(target)<114**2||flock&&p.distanceToSquared(flock.position)<82**2){
      if(burst<.1)stats.disturbances++;
      burst=1;current?.disturb(p);
    }
  }
  function patch(from,to){
    const distance=delta.subVectors(to,from).length();
    if(distance<.06)return;
    tool.position.lerpVectors(from,to,.5);tool.quaternion.setFromUnitVectors(up,delta.divideScalar(distance));
    tool.scale.set(.008,distance,.008);tool.updateMatrix();ray.setMatrixAt(ray.count++,tool.matrix);
  }
  function update(dt){
    clock+=dt;
    const eye=focus(game),fixed=api.activities.fixed;
    if(!fixed)api.activities.pageant=false;
    if(clock>next&&!fixed){
      next=clock+12;
      let best=Infinity;
      for(const job of work){
        const d=job.position.distanceToSquared(eye)+(job===site?612:0);
        if(d<best){best=d;site=job}
      }
      goal.copy(site.position);
      if(target.distanceToSquared(goal)>670**2&&target.distanceToSquared(eye)>560**2){
        target.copy(goal);if(flock)flock.position.copy(target).y+=39;
      }
    }
    if(fixed){goal.copy(fixed);target.copy(fixed)}
    target.lerp(goal,1-Math.exp(-dt*.49));
    if(flock){
      // At golden hour the service flock gathers in the open air between
      // the bay and the Core. The smaller work crews continue at street level.
      const golden=game.time?.hours>16.8&&game.time.hours<18.86&&game.meridian?.level!==5;
      const wide=fixed?!!api.activities.pageant:golden&&Math.abs(eye.x-398)<800&&Math.abs(eye.z-724)<870;
      current?.tick(dt,wide);
      if(wide){
        // Keep the full span above the arches on the Core waterfront.
        q.set(523+Math.cos(clock*.112)*23,348+Math.sin(clock*.18)*18,921+Math.sin(clock*.112)*27);
      }else if(!fixed&&game.meridian?.level===5){q.set(192,136,553)}
      else{q.copy(target);q.y+=fixed?0:39}
      flock.radius+=( (wide?146:48)-flock.radius)*Math.min(1,dt*.84);
      flock.speed+=( (wide?43:15)-flock.speed)*Math.min(1,dt*.84);
      flock.size+=((wide?.226:.19)-flock.size)*Math.min(1,dt*.84);
      flock.position.lerp(q,Math.min(1,dt*.4));
      flock.target.copy(flock.position);
      flock.target.x+=Math.cos(clock*.28)*12;flock.target.z+=Math.sin(clock*.41)*8;
      flock.target.y+=Math.sin(clock*.35)*3.8;
      // The passing disturbance bends the shared steering target and
      // briefly loosens the neighbourhoods before they pull back together.
      let scatter=burst;
      if(wide){
        const phase=clock*.189%1, pulse=Math.sin(phase*Math.PI)**4;
        flock.target.x+=Math.sin(clock*.77)*27*pulse;
        flock.target.y+=Math.cos(clock*1.32)*19*pulse;
        flock.target.z-=Math.cos(clock*.62)*32*pulse;
        scatter=Math.max(scatter,pulse*.158);
      }
      flock.scatter=scatter;
    }
    burst=clamp(burst-dt*.42);ray.count=0;
    if(eye.distanceToSquared(target)<188**2){
      const pulse=clock>=emit,working=!fixed&&burst<=.13&&target.distanceToSquared(goal)<.58;
      if(pulse)emit=clock+.106;
      const {nx,nz,kind}=site;
      const group=working?Math.min(10,Math.max(2,Math.floor(site.width/2.2))):10;
      for(let i=0;i<group;i++){
        const u=clock*.72+i*2.4,r=2.8+(i%4)*2.3+burst*(8+i);
        const p=object.position.copy(target);
        if(working){
          const along=(i+.5-group*.5)*Math.min(site.width/group,2.5)+.29*Math.sin(u);
          const hover=Math.cos(u*.83)*(kind==='clean'?2.62:.38);
          p.x+=nz*along+nx*hover;p.z+=-nx*along+nz*hover;
          p.y+=Math.sin(u*1.8)*(kind==='repair'?1.78:.38);
          object.rotation.set(.066,Math.atan2(-nx,-nz)+Math.sin(u)*.123,.066*Math.sin(u),'YXZ');
        }else{
          p.x+=Math.cos(u)*r;p.y+=Math.sin(u*1.8)*1.548+burst*12;p.z+=Math.sin(u)*r;
          object.rotation.set(.17,Math.PI*.5-u,.19*Math.sin(u),'YXZ');
        }
        object.updateMatrix();crew.add(object.matrix);
        if(!working)continue;
        if(kind==='repair'&&Math.cos(u*3.7)>.15){
          const reach=site.reach+(p.x-target.x)*nx+(p.z-target.z)*nz;
          surface.set(p.x-nx*reach,p.y-.56+.23*Math.sin(u*3),p.z-nz*reach);
          patch(p,surface);
          if(pulse){api.vfx.spawn('spark',surface,{count:3,scale:.14});stats.repair++}
        }else if(pulse&&kind==='water'){
          for(let j=-2;j<=2;j++)api.vfx.pool.put(3,p,0,-.32,0,.22*j-.63*nx,-2.28,.13*j-.63*nz,.757,.014,.01,7.1,3.2,.36,.87,1.2,.69);
          stats.water++;
        }else if(pulse&&kind==='clean'){
          // Dust and small particles travel up into the collector.
          for(let j=0;j<4;j++){
            const x=Math.sin(u+j)*.55,z=Math.cos(u+j)*.7;
            api.vfx.pool.put(4,p,x,target.y-p.y-2.81,z,-x*1.5,3.52,-z*1.5,.66,.038,.004,1.55,-.36,.78,.634,.41,.87,8);
          }
          stats.clean++;
        }
      }
    }
    crew.finish();ray.visible=ray.count>0;
    if(ray.visible)ray.instanceMatrix.needsUpdate=true;
  }
  return {update,disturb,flock,current,work,goal,stats,fixed:null,get scatter(){return burst},get job(){return site.kind}};
}
