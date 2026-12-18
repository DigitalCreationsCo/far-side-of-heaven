import {Vector3} from 'three';
import {samplePath} from './flight.js';
import {clamp} from './geometry.js';

const dir=new Vector3(),a=new Vector3(),b=new Vector3();
export function trains(game,spawn){
  const fleet=[];
  for(const line of game.city?.maglev||[]){
    if(!line.lengths||line.length<55)continue;
    const n=Math.min(5,Math.floor(line.length/43)),spacing=18.38;
    const cars=Array.from({length:n},()=>spawn('maglev',{parked:false}));
    const bound=10+spacing*(n-1)/2;
    const train={line,cars,position:cars[0].position,heading:0,distance:line.length*.53,speed:line.speed||73,
      direction:1,target:null,wait:0,
      stop(d){this.target=clamp(d,bound,line.length-bound);this.wait=0},
      resume(){this.target=null;this.wait=0},
      seatPosition(i=0){return cars[Math.floor(i/22)%n].seatPosition(i%22)},
      update(dt){
        const at=this.target??(this.direction>0?line.length-bound:bound);
        const remaining=at-this.distance,dist=Math.abs(remaining);
        if(dist<.04){
          this.distance=at;this.speed=0;
          if(this.target===null&&(this.wait+=dt)>3){this.direction*=-1;this.wait=0}
        }else{
          const sign=Math.sign(remaining);
          if(this.speed<.08)this.direction=sign;
          const desired=this.direction!==sign?0:Math.min(line.speed||73,Math.sqrt(dist*9.4));
          this.speed+=clamp(desired-this.speed,-dt*6,dt*4.5);
          this.distance+=Math.min(dist,this.speed*dt)*this.direction;
        }
        for(let i=0;i<n;i++){
          const v=cars[i],d=this.distance+((n-1)*.5-i)*spacing;
          samplePath(line,d-6,a,dir);samplePath(line,d+6,b,dir);
          dir.subVectors(b,a).normalize();
          const offset=line.trackOffsets?.[line.id%2]??0;
          v.position.lerpVectors(a,b,.5);v.position.x+=dir.z*offset;v.position.z-=dir.x*offset;
          v.heading=Math.atan2(dir.x,dir.z);v.pitch=-Math.asin(dir.y);
          v.object.rotation.set(v.pitch,v.heading,0,'YXZ');v.speed=this.speed;
          v.velocity.copy(dir).multiplyScalar(this.speed*this.direction);v.forwardSpeed=this.speed*this.direction;
          v.lights.head=true;v.railEnd=i===0?1:i===n-1?-1:0;v.railDirection=this.direction;
        }
        this.heading=cars[0].heading;
      }
    };
    train.update(0);fleet.push(train);
  }
  return fleet;
}
