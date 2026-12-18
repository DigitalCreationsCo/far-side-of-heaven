import * as T from 'three';
import {d2,Grid,path,sample,isLaunchPad} from './common.js';

export function relative(p,x=0,y=0,z=0,out=new T.Vector3()){
  return out.set(p.x+Math.cos(p.h)*x+Math.sin(p.h)*z,p.y+y,p.z-Math.sin(p.h)*x+Math.cos(p.h)*z);
}
export function streetSites(game){
  const city=game.city,sites=new Grid(84),catalog=[],reserved=new Set();
  const add=(kind,x,y,z,h,extra={})=>{
    if(!Number.isFinite(x+y+z+h))return;
    const s={kind,x,y,z,h,...extra};sites.add(s,s);catalog.push(s);return s;
  };
  if(!city?.roads)return {sites,catalog,reserved};
  for(const e of city.roads.edges){
    if(e.elevated||e.length<72||!['avenue','street','beach_drive'].includes(e.kind))continue;
    const line=path(e.points),s=sample(line,line.length*.47);
    const district=city.districtAt?.(s.x,s.z),h=s.h;
    function at(name,d,t,side=1){
      const p=sample(line,line.length*t),offset=(e.width*.5+d)*side;
      return add(name,p.x-Math.cos(p.h)*offset,p.y+.17,p.z+Math.sin(p.h)*offset,p.h+Math.PI*.5*side,{edge:e});
    }
    if(district==='holo_arts'&&e.kind==='avenue'){
      at('performer',2.05,.54);
      at('market',2.19,.34,-1);
    }
    if(district==='terraces'&&e.id%3===0)at('delivery',1.85,.68);
    if(e.kind==='beach_drive'&&e.id%2===0)at('tour',3.6,.51,-1);
  }
  // The seaward rail occupies the northernmost full-size port apron.
  const rail=(city.pads||[]).filter(isLaunchPad).sort((a,b)=>a.z-b.z)[0];
  for(const p of city.pads||[]){
    if(p===rail)add('launch',p.x,p.y,p.z,p.heading,{pad:p});
    if(p.kind==='tower')add('delivery',p.x,p.y,p.z,p.heading,{pad:p});
  }
  for(const p of game.buildings?.privatePads||[]){
    const x=p.position.x??p.position[0],y=p.position.y??p.position[1],z=p.position.z??p.position[2];
    if(y>7&&city.districtAt?.(x,z)==='terraces')add('delivery',x,y,z,p.heading,{terrace:p});
  }
  for(const g of game.buildings?.skyGardens||[]){
    const h=Math.atan2(g.nx,g.nz);
    if(g.width>=6&&g.depth>=2.6&&g.y>48){
      // The garden transform is at soil level. Use the adjoining deck inside the planter.
      add('garden',g.x-g.nx*4.78,g.y-.598,g.z-g.nz*4.78,h+Math.PI,{garden:g});
    }
  }
  // Platform datum comes from the rail contact path. Stops are shared with
  // Vehicles, so passengers and the coach see the same measured distances.
  for(const train of game.vehicles?.trains||[]){
    const line=train.line,d=line.length*.53,off=line.trackOffsets?.[line.id%2]||0;
    let i=1;while(i<line.points.length-1&&line.lengths[i]<d)i++;
    const a=line.points[i-1],b=line.points[i],k=(d-line.lengths[i-1])/(line.lengths[i]-line.lengths[i-1]);
    const h=Math.atan2(b[0]-a[0],b[2]-a[2]),v=new T.Vector3().fromArray(a).lerp(new T.Vector3().fromArray(b),k);
    const dir=off<0?-1:1;v.x+=Math.cos(h)*(off+5.3*dir);v.z-=Math.sin(h)*(off+5.3*dir);
    add('maglev',v.x,v.y+.845,v.z,h+(dir>0?-1:1)*Math.PI*.5,{train,d});
  }
  // Fallback sites support the scene harness with only city and characters.
  if(!catalog.some(s=>s.kind==='garden')){
    for(const p of city.pads||[])if(p.kind==='tower')add('garden',p.x,p.y+.05,p.z,p.heading,{pad:p});
  }
  for(const [kind,eye,aim,time,ref] of [
    ['delivery',[2.99,1.48,3.16],[-.28,.99,0],16.71,[-286,-246]],
    ['performer',[1.25,1.55,4.77],[0,1.21,0],19.23,[-180,445]],
    ['market',[-3.58,1.66,4.47],[0,1.22,0],19.23,[-180,445]],
    ['garden',[2.86,1.28,4.11],[0,.78,0],16.74,[232,-222]],
    ['maglev',[6.53,1.92,-1.92],[0,1.26,1.61],17.83,[-704,12]],
    ['launch',[-70,22,-159],[0,64,0],17.98,[142,-1324]],
    ['tour',[3.53,2.19,4.46],[0,1.18,1.04],17.23,[1099,0]]
  ]){
    const q={x:ref[0],z:ref[1]},s=catalog.filter(s=>s.kind===kind).sort((a,b)=>(+!!b.terrace-!!a.terrace)||d2(a,q)-d2(b,q))[0];
    if(!s)continue;
    const shot={pos:relative(s,...eye).toArray(),target:relative(s,...aim).toArray(),time,
      setup(){
        const life=game.gameplay.life;life.feature=s;
        if(s.train){s.train.distance=s.d;s.train.stop(s.d);s.train.update(0)}
        if(s.kind==='launch')life.launchNow=true;
      }};
    if(kind==='launch'){
      shot.pos=eye.map((v,i)=>v+[s.x,s.y,s.z][i]);shot.target=aim.map((v,i)=>v+[s.x,s.y,s.z][i]);
    }
    game.debug.addShot('life_'+kind,shot);
    if(kind==='launch')game.debug.addShot('orbital_port_launch',shot);
    // Keep the vendor and camera from life_market, but retain the core
    // bookmark's night lighting independently of the dusk vignette.
    if(kind==='market'){
      const night=game.debug.shots?.get('holo_market_night');
      game.debug.addShot('holo_market_night',{...shot,time:night?.time>=21?night.time:21.4,weather:night?.weather||'rain'});
    }
  }
  return {sites,catalog,reserved};
}
