import * as T from 'three';
import {inHeritage} from './heritage.js';

// Only the small neighbourhood around the camera has GPU instances. World
// candidates live in 48 m cells. Resolve their exact height and road camber
// once, on first visit, then cache packed transforms in a bounded CPU LRU.
const tileSize=48, halfSpan=2, stride=20;
const key=(i,j)=>i*65536+j;
const tile=v=>Math.floor(v/tileSize);
const tau=Math.PI*2;
const up=new T.Vector3(0,1,0), north=new T.Vector3(0,0,-1);
function point(e,d,s){
  const pts=e.points,len=e.lengths;
  let i=1;
  while(i<pts.length-1&&len[i]<d)i++;
  const a=pts[i-1],b=pts[i],l=len[i]-len[i-1],t=(d-len[i-1])/l;
  const dx=(b[0]-a[0])/l,dz=(b[2]-a[2])/l;
  return {x:a[0]+t*(b[0]-a[0])-s*dz,z:a[2]+t*(b[2]-a[2])+s*dx,
    y:a[1]+t*(b[1]-a[1]),angle:Math.atan2(dx,dz)};
}
function survey(g,bins,counts,art){
  const {city}=g, roads=city.roads;
  const r=g.rng('materials:streets'),pick=a=>a[Math.floor(r()*a.length)];
  const debris=g.rng('materials:litter'),age=g.rng('materials:walls');
  function insert(item){
    const id=key(tile(item.x),tile(item.z)),kind=item.kind;
    let bin=bins.get(id);
    if(!bin){bin=[];bins.set(id,bin);}
    bin.push(item);counts[kind]=(counts[kind]??0)+1;
  }
  function put(kind,x,y,z,w,h,angle,alpha=1,wall=null){
    if(kind!==9&&!inHeritage(g,x,z))return null;
    const item={kind,x,y,z,w,h,angle,alpha,wall};
    insert(item);
    if(wall)art.push(item);
    return item;
  }
  for(const p of city.parkingSpots){
    if(r()>(p.kind==='street'?.58:.41)||p.y>3)continue;
    const f=(r()<.2?-1:1)*(.7+r()*.84);
    const x=p.x+Math.sin(p.heading)*f,z=p.z+Math.cos(p.heading)*f;
    put(pick([0,15]),x,p.y,z,.67+r()*.83,.78+r()*.72,r()*tau,.53+.38*r());
  }
  for(const lane of roads.lanes){
    const e=roads.edges[lane.edge],n=roads.nodes[lane.to];
    if(e.elevated||n.links.length<3||e.kind==='alley'||e.length-e.start-e.end<21)continue;
    const dir=lane.dir;
    const stop=dir===1?e.length-e.end:e.start;
    const d=stop-dir*(6.1+r()*3.4);
    const p=point(e,d,lane.offset);
    if(r()<.83){
      put(pick([0,15]),p.x,p.y,p.z,1.01+.69*r(),1.32+1.37*r(),p.angle+.16*r(),.58+r()*.37);
      if(r()>.41){
        const q=point(e,d-dir*(1+r()),lane.offset+.27*(r()-.5));
        put(0,q.x,q.y,q.z,.49+r()*.56,.6+r()*.72,r()*tau,.62);
      }
    }
    if(r()<(n.signal?.35:.14)){
      const stretch=3.4+r()*6.1;
      const yaw=(r()-.5)*.098;
      for(const side of [-1,1]){
        const q=point(e,d-dir*.39*stretch,lane.offset+side*.79);
        put(3,q.x,q.y,q.z,.22+r()*.09,stretch*(.82+r()*.21),q.angle+yaw,.42+r()*.38);
      }
    }
  }
  for(const e of roads.edges){
    if(e.elevated)continue;
    const half=e.width*.5,lo=e.start+4.6,hi=e.length-e.end-4.6;
    const busy=e.kind==='avenue'||e.kind==='beach_drive'||!e.suburb&&e.kind==='street';
    const minor=e.kind==='alley'||e.kind==='service';
    for(let d=lo+r()*8;d<hi;d+=9+r()*14){
      const side=r()<.5?-1:1;
      const p=point(e,d,side*(half-.53));
      if(r()<.76)put(9,p.x,p.y,p.z,.96+r()*.66,2.2+r()*4.6,p.angle,.74);
      if(r()<.23){
        const dip=point(e,d,side*(e.halfMedian+.71+r()*1.63));
        put(9,dip.x,dip.y,dip.z,1.9+r(),2.4+r()*1.9,dip.angle+.2,.65);
      }
      const access=p.x>1051&&Math.abs(Math.cos(p.angle))<.42;
      if(access||e.kind==='beach_drive'){
        const sandy=point(e,d,(access?side:-1)*(half-.31));
        const sand=put(8,sandy.x,sandy.y,sandy.z,3.4+r()*2.7,1.4+r()*.99,sandy.angle+(access?side:-1)*1.571+(r()-.5)*.134,.82+r()*.17);
        if(sand)sand.route=[(access?side:-1)*(half-.31),d-e.start,sandy.angle];
        const q=point(e,d+1.1,(access?side:-1)*(half+1.04));
        put(8,q.x,q.y,q.z,1.52+r()*1.47,.96+r()*.88,q.angle+(access?-side:1)*1.571+(r()-.5)*.41,.19);
      }
      const lane=point(e,d,side*(e.halfMedian+.95+r()*(minor?.95:2.07)));
      if(debris()<.29){
        const fill=point(e,d+1.5,side*(e.halfMedian+.53+debris()*2.41));
        put(29,fill.x,fill.y,fill.z,1.78+debris(),2.33+debris()*4.19,lane.angle+(debris()-.5)*1.3,.84);
      }
      if(r()<.26){
        put(16,lane.x,lane.y,lane.z,1.08+r()*1.44,1.75+r()*3.2,lane.angle,.64+r()*.27);
      }else if(r()<.71){
        put(pick([1,14]),lane.x,lane.y,lane.z,1.81+r()*2.21,1.35+r()*2.63,r()*tau,.8);
      }
    }
    if(!e.sidewalk.left)continue;
    for(const side of [-1,1]){
      const width=side>0?e.sidewalk.right:e.sidewalk.left;
      for(let d=lo+r()*2;d<hi;d+=(busy?3.35:9.4)+r()*(busy?5:13)){
        const offset=half+.58+r()*Math.max(.03,width-1.);
        const p=point(e,d,side*offset);
        const size=.67+r()*1.2;
        if(r()<.64)put(23,p.x,p.y,p.z,size,size,r()*tau,.6+r()*.35);
        if(r()<.41)put(19,p.x,p.y,p.z,.7+r()*1.54,.81+r()*.72,r()*tau,.58+r()*.28);
        if(r()<.27)put(pick([1,14]),p.x,p.y,p.z,.8+r()*1.39,.99+r()*1.35,p.angle+1.17,.69);
      }
    }
  }
  for(const t of city.treeSlots){
    if(!t.kind?.startsWith('street_')||!Number.isFinite(t.edge))continue;
    const e=roads.edges[t.edge];
    if(!e||e.elevated)continue;
    const side=Math.sign(t.offset);
    for(let k=0;k<(t.kind==='street_palm'?2:3);k++){
      const s=side*(e.width*.5+(k===1?-.29-r()*.61:1.23+r()*.72));
      const p=point(e,t.d+(r()-.5)*3.12,s);
      const size=.59+r()*.46;
      put(7,p.x,p.y,p.z,size,size,r()*tau,.87+r()*.13);
      if(debris()<(k===1?.7:.38)){
        const a=debris(),idx=a<.126?26:a<.42?27:28;
        const q=point(e,t.d+(debris()-.5)*2.7,side*(e.width*.5+(k===1?-.26-debris()*.27:1.91+debris()*.59)));
        const span=idx===26?.163:idx===27?.205:.236;
        put(idx,q.x,q.y,q.z,span,span,debris()*tau,.96);
      }
    }
  }
  // Leaf fall at the three planted islands on each side of a court.
  // Keep the cluster on the paved side of the grass curb. The courtyard
  // supplies its own surface height, independent of the road collider.
  const seed=g.rng('materials:canopy');
  for(const court of [...(city.courtyards??[]),...(city.pocketParks??[])]){
    const {x,y,z,width:w,depth:d,heading}=court;
    const c=Math.cos(heading),s=Math.sin(heading);
    const lawn=Math.min(4.3,w*.21),edge=w*.5-lawn*1.07;
    if(edge<2.4||!Number.isFinite(y))continue;
    for(const side of [-1,1])for(let tree=-1;tree<=1;tree++){
      for(let j=0;j<3;j++){
        const a=side*(edge-.24-seed()*.89);
        const b=d*tree*.331+seed()*3.87-1.94;
        const size=.69+seed()*.31;
        insert({kind:7,x:x+c*a+s*b,y,z:z-s*a+c*b,w:size,h:size,angle:seed()*tau,
          alpha:.78+seed()*.21,paving:true});
      }
    }
  }
  const panelRand=g.rng('materials:service-walls');
  for(const wall of city.dressingWalls??[]){
    const r=panelRand,pick=a=>a[Math.floor(r()*a.length)];
    const {position:[x,y,z],normal:[nx,,nz],width,height}=wall;
    if(width<1.4||height<.72)continue;
    const count=Math.max(1,Math.floor(width/5.6));
    for(let j=0;j<count;j++){
      if(r()<.19)continue;
      const poster=r()<.35, gap=width/count;
      const offset=gap*(j+.5)-width*.5+(r()-.5)*gap*.17;
      const h=poster?Math.min(1.23,height*.8):Math.min(height*.91,2.27);
      const w=Math.min(poster?1.03:4.16,gap*.93);
      const detail={nx,nz,lotId:-1,district:wall.district??'service',side:0};
      const X=x+nx*.008+nz*offset,Z=z+nz*.008-nx*offset;
      put(poster?pick([5,13,17,21]):pick([4,12,18,22]),X,y,Z,w,h,(r()-.5)*.097,.91,detail);
      if(poster&&gap>2.87)put(pick([5,17,21]),X+nz*.63+nx*.002,y-.07,Z-nx*.63+nz*.002,w*.76,h*.8,-.074,.92,detail);
    }
  }
  // The architecture pass uses the same per-parcel decision in urban.js
  // for large commissioned murals. Leave those faces entirely alone.
  // A row of shops can share its lot ID. Match the exact child parcel,
  // including its party walls, instead of borrowing the sibling's mural.
  const reserved=new Map();
  for(const t of g.buildings?.tiles??[])for(const p of t.lots){
    if(p.zone!=='shop')continue;
    const lot=p.lot;
    let mask=0;
    for(const side of [1,3]){
      const setback=side===1?lot.setbacks?.right:lot.setbacks?.left;
      if((lot.use==='shopfront'&&setback<.1)||p.r(58+side)>.21)mask|=1<<side;
    }
    reserved.set(lot.parcelId??lot.id,mask);
  }
  for(const b of g.buildings?.footprints??[]){
    const lot=city.lots[b.lotId];
    if(!lot||!inHeritage(g,b.x,b.z))continue;
    const zone=b.zone??lot.zoning,warehouse=zone==='warehouse';
    if(!warehouse&&zone!=='shop')continue;
    const mask=reserved.get(b.parcelId??b.lotId)??0;
    function wall(side,along,h,w,height,poster,layer=0){
      const a=b.rotY+side*Math.PI*.5,x=Math.sin(a),z=Math.cos(a);
      const depth=(side%2?b.w:b.d)*.5+.007+layer*.002;
      const angle=poster?(r()-.5)*.22:(r()-.5)*.16;
      const kind=poster?pick([5,13,17,21]):pick([4,12,18,22]);
      const opacity=.78+r()*.22;
      if(w<=0||(mask&(1<<side)))return;
      const X=b.x+x*depth+z*along,Y=b.baseY+h,Z=b.z+z*depth-x*along;
      const surface={nx:x,nz:z,lotId:b.lotId,parcelId:b.parcelId,district:lot.district,side};
      if(!poster){
        const spot=(side===3?1:-1);
        if(age()<.43||kind===12)put(24,X-z*spot*.22,Y-.09,Z+x*spot*.22,w*1.29,height*1.09,angle*.14,.32+age()*.23,surface);
        if(age()<.46||kind===12)put(18,X+z*spot*w*.302,Y+.39,Z-x*spot*w*.302,1.31,.79,angle-.22,.32+age()*.18,surface);
      }
      put(kind,X,Y,Z,w,height,angle,opacity,surface);
      if(poster&&layer===0){
        const towardDoor=Math.sign(-along),dx=towardDoor*.42;
        put(25,X+z*dx+x*.002,Y-.22,Z-x*dx+z*.002,.42,.49,angle-.16,.97,surface);
      }
    }
    // The rear service door occupies the middle four metres. Keep posters
    // and lettering away from it and away from shop glazing and murals.
    if(b.w>11){
      const s=r()<.5?-1:1;
      wall(2,s*(b.w*.5-2.32),warehouse?2.26:1.49,3.58,2.1,false);
      wall(2,-s*(b.w*.5-1.36),1.72,1.04,1.28,true);
      wall(2,-s*(b.w*.5-1.95),1.49,.92,1.2,true,1);
    }
    if(warehouse){
      const bays=Math.max(2,Math.floor(b.w/10)),span=b.w/bays;
      for(let j=1;j<bays;j++){
        if(j===1&&lot.district==='midtown')continue;
        const centre=j*span-b.w*.5;
        if(r()<.4)wall(0,centre,2.09,Math.min(3.49,span-6.1),1.79,false);
        else{
          wall(0,centre-.26,1.94,1.16,1.48,true);
          wall(0,centre+.34,2.32,.83,1.02,true,1);
        }
      }
      if(lot.district==='port')for(const side of [1,3]){
        wall(side,b.d*.5-4.51,2.29,4.5,2.16,false);
        wall(side,b.d*.5-1.63,1.82,.9,1.18,true);
      }
    }else{
      for(const side of [1,3]){
        if(b.d<11)continue;
        const s=side===1?-1:1;
        wall(side,s*(b.d*.5-2.54),1.39,3.78,2.18,false);
        wall(side,s*(b.d*.5-4.41),1.67,.9,1.18,true);
      }
    }
  }
  g.materials.runoff?.collect(insert);
}

export function dressing(g,batch){
  const {mesh,kind,route,capacity}=batch;
  const bins=new Map(),packed=new Map(),counts={},art=[];
  const n=new T.Vector3(),x=new T.Vector3(),y=new T.Vector3(),p=new T.Vector3(),m=new T.Matrix4();
  const stats={counts,instances:0,tiles:0,activeTiles:0,refreshes:0,buildMs:0};
  let enabled=g.params.dressing!=='0',lastX=Infinity,lastZ=Infinity,ready=false;
  // The same atlas is shared with player marks. A separate instanced mesh
  // lets us stream world marks without evicting the live gameplay ring.
  mesh.renderOrder=0;
  function pack(id,bin){
    if(packed.has(id)){
      const memo=packed.get(id);packed.delete(id);packed.set(id,memo);
      return memo;
    }
    const data=new Float32Array(bin.length*stride);
    let i=0;
    for(const q of bin){
      if(q.wall){
        n.set(q.wall.nx,0,q.wall.nz);p.set(q.x,q.y,q.z);
      }else if(q.paving){
        n.copy(up);p.set(q.x,q.y+.003,q.z);
      }else{
        const hit=g.physics.groundAt(q.x,q.z,q.y+.22);
        if(!hit||hit.normal.y<.945||Math.abs(hit.y-q.y)>.21||
           ['median','grass','sand','water','roof'].includes(hit.tag))continue;
        n.copy(hit.normal);p.set(q.x,hit.y,q.z).addScaledVector(n,.004);
      }
      x.crossVectors(q.wall?up:north,n).normalize().applyAxisAngle(n,q.angle);
      y.crossVectors(n,x);
      m.makeBasis(x.multiplyScalar(q.w),y.multiplyScalar(q.h),n).setPosition(p);
      m.toArray(data,i);
      data[i+16]=64+q.kind+1-q.alpha;
      if(q.route)data.set(q.route,i+17);
      i+=stride;
    }
    const view=data.subarray(0,i);
    if(packed.size>=112)packed.delete(packed.keys().next().value);
    packed.set(id,view);return view;
  }
  function refresh(){
    if(!ready||!enabled)return;
    const c=g.camera.position;
    const i=tile(c.x),j=tile(c.z);
    if(lastX===i&&lastZ===j)return;
    lastX=i;lastZ=j;
    let count=0,active=0;
    const matrices=mesh.instanceMatrix.array,slots=kind.array;
    for(let z=j-halfSpan;z<=j+halfSpan;z++)for(let x=i-halfSpan;x<=i+halfSpan;x++){
      const id=key(x,z),bin=bins.get(id);
      if(!bin)continue;
      active++;
      const a=pack(id,bin);
      for(let k=0;k<a.length&&count<capacity;k+=stride){
        // Half a cell diagonal of margin keeps the next boundary invisible.
        if(a[k+16]>=94&&((a[k+12]-(i+.5)*tileSize)**2+(a[k+14]-(j+.5)*tileSize)**2>82**2))continue;
        for(let q=0;q<16;q++)matrices[count*16+q]=a[k+q];
        route.setXYZ(count,a[k+17],a[k+18],a[k+19]);
        slots[count++]=a[k+16];
      }
    }
    mesh.count=count;
    if(count){
      for(const attribute of [mesh.instanceMatrix,kind,route]){
        attribute.clearUpdateRanges();attribute.addUpdateRange(0,count*attribute.itemSize);attribute.needsUpdate=true;
      }
    }
    mesh.visible=count>0;
    stats.instances=count;stats.activeTiles=active;stats.refreshes++;
  }
  function setEnabled(value){
    enabled=!!value;
    toggle?.setAttribute('aria-pressed',String(enabled));
    if(!enabled){mesh.visible=false;return;}
    lastX=Infinity;refresh();
  }
  const releaseButton=g.debug.addToggle('Street dressing',()=>setEnabled(!enabled));
  const toggle=g.debug.panel.lastElementChild;
  toggle?.setAttribute('aria-pressed',String(enabled));
  const releaseReady=g.events.on('ready',()=>{
    if(!g.city?.roads){mesh.visible=false;return;}
    const start=performance.now();
    survey(g,bins,counts,art);stats.tiles=bins.size;
    ready=true;setEnabled(enabled);
    stats.buildMs=performance.now()-start;
  });
  return {stats,art,refresh,setEnabled,get enabled(){return enabled;},dispose(){
    releaseReady();releaseButton();bins.clear();packed.clear();art.length=0;
  }};
}