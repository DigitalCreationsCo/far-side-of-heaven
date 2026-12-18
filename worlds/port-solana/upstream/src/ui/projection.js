// Retinal projection. Anchor labels and nav trails to world metres, project
// using the active camera, and reject occluded samples against the physics
// surface hierarchy. No auxiliary render pass or draw calls.
import {panelLayout} from './safe.js';
const opt={static:true,surfaces:true,dynamic:false};
const names={skimmer:'SKIMMER',cruiser:'CRUISER',family_pod:'FAMILY POD',air_taxi:'AIR TAXI',hauler:'FREIGHT',air_bus:'TRANSIT',
  medevac:'MEDEVAC',interceptor:'INTERCEPTOR',hover_pod:'POD',bike:'SKY BIKE',observer:'OBSERVER',courier:'COURIER',heavy_lift:'LIFTER'};
const label=a=>names[a.type]||a.role==='warden'&&'WARDEN'||a.role==='android'&&'ANDROID'||a.role==='service'&&'SERVICE'||(a.spec?'TRANSIT':'CITIZEN');
const maxTags=4;
const sq=x=>x*x;
export function projection(g,root,map,settings){
  const T=g.THREE,cam=g.camera,layer=root.querySelector('.ps-hud');
  const layout=panelLayout(),panels=new Map();
  const lens=document.createElement('div'),trail=document.createElement('canvas');
  lens.className='ma-projection';layer.prepend(lens);lens.append(trail);
  const ctx=trail.getContext('2d'),matrix=new T.Matrix4(),aim=new T.Vector3();
  const tags=Array.from({length:maxTags*2},()=>{
    const el=document.createElement('div');el.className='ma-tag';
    el.innerHTML='<i></i><span></span><b></b>';el.hidden=true;lens.append(el);
    return {el,name:el.children[1],range:el.children[2],anchor:null,alpha:0,selected:false};
  });
  let next=0,cut=0,cache=null,washed=true,watch=0,width=0,height=0;
  const overlay=[],objects=[],ids=new WeakMap(),seen=new Set(),center={};
  let seq=0,scanLeft=0,scanned=null,wasAiming=false;
  g.events.on('ui:scan',e=>{scanLeft=e?.seconds??2.4;scanned=e?.target||null;next=0});
  const dtFade=.2;
  const pixels=innerWidth>2400?.67:1;
  function project(x,y,z,out,dock=false){
    const a=matrix.elements,w=a[3]*x+a[7]*y+a[11]*z+a[15];
    if(w<=.36){
      if(!dock)return false;
      const dx=a[0]*x+a[4]*y+a[8]*z+a[12],dy=a[1]*x+a[5]*y+a[9]*z+a[13];
      const n=Math.hypot(dx,dy);
      out.u=width*(.5+(n?dx/n:0));out.v=height*(.5-(n?dy/n:-1));out.depth=w;
      return true;
    }
    out.u=width*.5*(1+(a[0]*x+a[4]*y+a[8]*z+a[12])/w);
    out.v=height*.5*(1-(a[1]*x+a[5]*y+a[9]*z+a[13])/w);out.depth=w;
    return true;
  }
  function clearLine(x,y,z,margin){
    if(!g.physics?.raycast)return true;
    aim.set(x,y,z).sub(cam.position);const dist=aim.length();
    return dist<margin||!g.physics.raycast(cam.position,aim.multiplyScalar(1/dist),dist-margin,opt);
  }
  function overCockpit(x,y){
    const dx=Math.abs(x-width*.5)/width,dy=y/height;
    return (dy>.415&&dy<.78&&dx<.127)||(dy>.49&&dy<.69&&dx<.229);
  }
  function scan(air,aiming){
    objects.length=0;overlay.length=0;seen.clear();
    for(const tag of tags)tag.selected=false;
    if(settings.arTags===false&&scanLeft<=0)return;
    const c=cam.position,player=g.player,hack=g.meridian?.hack?.target;
    const mission=g.missions?.current?.target,focus=player?.focusTarget||player?.aimTarget;
    const sweep=scanLeft>0;
    function pick(obj,priority=6,description=''){
      if(!obj)return;
      const a=obj.character||obj.officer||obj,v=a.position||a;
      if(Math.abs(v.x-c.x)>250||Math.abs(v.z-c.z)>250||!Number.isFinite(v.x+v.y+v.z)||a===player?.character||a===player?.vehicle||a.vehicle||
        a.disabled||a.alive===false||a.destroyed||seen.has(a))return;
      seen.add(a);
      const d=sq(v.x-c.x)+sq(v.y-c.y)+sq(v.z-c.z);
      const role=a.role||a.outfit?.role;
      const car=!!(a.spec||names[a.type]),flyer=car&&!a.parked&&!a.spec?.groundPod&&a.type!=='hover_pod'&&a.flight?.mode!=='ground';
      const notable=role==='warden'||role==='android',direct=priority<6;
      if(!direct&&!notable&&!flyer&&!aiming&&!sweep)return;
      if(d>sq(direct?250:air?210:flyer?52:34)||d<(direct?1:6))return;
      const lift=a.kind==='observer'||a.kind==='facade'||a===v?1:
        car?(a.height||1.9)+.44:role==='warden'?2.62:2.04;
      const o={a,position:v,lift,d,priority,description};
      if(!project(v.x,v.y+lift,v.z,o,direct))return;
      if(!direct&&(o.u<0||o.u>width||o.v<height*.145||o.v>height*.81))return;
      if(!direct&&(o.u<width*.25&&o.v>height*.6||air&&overCockpit(o.u,o.v-19)))return;
      if(!direct){
        const looked=aiming&&project(v.x,v.y+(car?.41:1.24),v.z,center);
        const radius=Math.max(.017*height,Math.min(.064*height,(car?1.08:.33)*height/Math.max(3,center.depth||0)));
        const off=looked?sq(center.u-width*.5)+sq((center.v-height*.5)*(car?1:.6)):Infinity;
        if(off<radius*radius){o.priority=0;o.reticle=off}
        else if(notable)o.priority=role==='warden'?2:3;
        else if(flyer)o.priority=4;
        else if(sweep&&!scanned&&!car&&d<22*22)o.priority=5;
        else return;
      }
      objects.push(o);
    }
    pick(focus,0);if(sweep)pick(scanned,0);
    pick(mission,1,'OBJECTIVE');pick(hack,1,hack?.kind==='facade'?'SMART FAÇADE':hack?.kind==='observer'?'OBSERVER':'POD LINK');
    for(const w of g.meridian?.wardens||[])pick(w.officer);
    for(const actor of g.characters?.peds||g.gameplay?.peds?.people||[])pick(actor);
    for(const actor of g.vehicles?.list||[])pick(actor);
    for(const agent of g.gameplay?.air?.agents||[])pick(agent);
    objects.sort((a,b)=>a.priority-b.priority||(a.reticle||0)-(b.reticle||0)||a.d-b.d);
    const dx=Math.max(122,width*.086);
    let focused=false,citizens=0;
    for(let j=0;j<Math.min(objects.length,25)&&overlay.length<maxTags;j++){
      const o=objects[j];
      if((!o.priority&&focused)||(o.priority===5&&citizens>=2))continue;
      if(overlay.some(m=>Math.abs(m.u-o.u)<dx&&Math.abs(m.v-o.v)<104))continue;
      if(o.priority>=2&&!clearLine(o.position.x,o.position.y+o.lift,o.position.z,1.4))continue;
      const tag=tags.find(s=>s.anchor?.a===o.a)||tags.find(s=>!s.anchor);
      if(!tag)continue;
      if(!o.priority)focused=true;
      if(o.priority===5)citizens++;
      overlay.push(o);
      tag.anchor=o;tag.selected=true;
      if(!ids.has(o.a))ids.set(o.a,++seq);
      const name=o.description||label(o.a),id=Number(o.a.id)%1000||ids.get(o.a);
      const title=o.description||name+'  '+String(id).padStart(3,'0');
      if(tag.name.textContent!==title){tag.name.textContent=title;layout.dirty(tag.el)}
      tag.el.classList.toggle('ma-watch',/WARDEN|INTERCEPTOR|OBSERVER/.test(name));
      const metres=Math.round(Math.sqrt(o.d))+' m';
      if(tag.range.textContent!==metres)tag.range.textContent=metres;
    }
  }
  function labels(dt,air){
    const aiming=!!g.input?.action?.('aim');
    if(scanLeft>0&&(scanLeft-=dt)<=0){next=0;scanned=null}
    if((next-=dt)<=0||wasAiming!==aiming||settings.arTags===false&&scanLeft<=0&&overlay.length){
      next=aiming?.045:air?.125:.154;wasAiming=aiming;scan(air,aiming);
    }
    // Retain a slot per actor throughout its fade, even when sort order
    // changes. Unselected slots fade at their last valid screen position.
    for(const tag of tags){
      const o=tag.anchor;if(!o)continue;
      const p=o.position,el=tag.el;
      const on=tag.selected&&project(p.x,p.y+o.lift,p.z,o,true)&&
        (!air||o.priority<2||!overCockpit(o.u,o.v-19));
      const a=Math.min(1,Math.max(0,tag.alpha+(on?dt:-dt)/dtFade));
      if(a!==tag.alpha){tag.alpha=a;el.style.opacity=(a*a*(3-2*a)).toFixed(3)}
      if(a>0){
        if(el.hidden){el.hidden=false;layout.dirty(el)}
        layout.place(el,o.u,o.v);
      }
      else if(!tag.selected){el.hidden=true;tag.anchor=null}
    }
  }
  // Subdivide both ground and air segments. Front/rear separation and
  // projected width change continuously with camera depth.
  const points=[];
  function sample(route,air){
    points.length=0;
    const limit=air?460:142,spacing=air?13:5,offset=air?0:.32;
    const p=g.player?.position||cam.position;
    let before={x:p.x,y:p.y,z:p.z},distance=0;
    const targets=route.length?[...route,map.gps.point]:[map.gps.point];
    for(const end of targets){
      const dx=end.x-before.x,dz=end.z-before.z;
      const dy=(end.y??(air?before.y:1.95))-before.y;
      const l=Math.hypot(dx,dy,dz),n=Math.max(1,Math.ceil(l/spacing));
      if(l<.1)continue;
      for(let i=1;i<=n;i++){
        const f=i/n,r={x:before.x+f*dx,y:before.y+f*dy+offset,z:before.z+f*dz,d:distance+l*f};
        if(r.d>limit)return;
        r.show=clearLine(r.x,r.y,r.z,2);
        points.push(r);
      }
      before={x:end.x,y:before.y+dy,z:end.z};distance+=l;
    }
  }
  function ribbon(dt,air){
    if(!map.gps.point&&washed)return;
    ctx.clearRect(0,0,width,height);washed=true;
    if(!map.gps.point){cache=null;return}
    const route=map.gps.path;
    if((cut-=dt)<=0||cache!==route){cut=.27;cache=route;sample(route,air)}
    const light=settings.palette==='safe'?'#7fe5ff':'#91ffec';
    let last=null;
    watch+=dt*(air?43:12);
    ctx.lineCap='round';ctx.lineJoin='round';
    for(const r of points){
      if(!r.show||!project(r.x,r.y,r.z,r)){last=null;continue}
      if(last&&r.d>(air?7:2.5)){
        if(air&&(overCockpit(last.u,last.v)||overCockpit(r.u,r.v))){last=r;continue}
        const thick=Math.max(1.45,Math.min(15,height*(air?1.08:.18)/r.depth));
        const a=Math.min(1,r.d/(air?25:9),Math.max(0,1-r.d/(air?470:150)));
        ctx.beginPath();ctx.moveTo(last.u,last.v);ctx.lineTo(r.u,r.v);
        ctx.globalAlpha=.18*a;ctx.lineWidth=thick*2.6;ctx.strokeStyle=light;ctx.stroke();
        ctx.globalAlpha=.87*a;ctx.lineWidth=thick*.64+1;ctx.stroke();
        if((r.d-watch+4096)%(air?52:16)<(air?14:5)){
          ctx.lineWidth=Math.max(1.4,thick*.28);ctx.strokeStyle='white';ctx.stroke();
        }
        washed=false;
      }
      last=r;
    }
    ctx.globalAlpha=1;
  }
  function draw(dt,air){
    if((width!==innerWidth||height!==innerHeight)){
      width=innerWidth;height=innerHeight;trail.width=width*pixels;trail.height=height*pixels;
      ctx.setTransform(pixels,0,0,pixels,0,0);
      for(const tag of tags)layout.dirty(tag.el);
      for(const el of panels.keys())layout.dirty(el);
    }
    cam.updateMatrixWorld();
    matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    for(const [el,point] of panels){
      if(el.hidden||el.firstElementChild?.hidden){draw.anchor(el,null);continue}
      const p=point.position||point,x=p.x??p[0],y=p.y??p[1],z=p.z??p[2];
      if(!Number.isFinite(x+y+z)){draw.anchor(el,null);continue}
      project(x,y,z,center,true);layout.place(el,center.u,center.v);
    }
    labels(dt,air);ribbon(dt,air);
  }
  draw.anchor=(el,p)=>{
    if(!p&&!panels.has(el))return;
    layout.reset(el);el.classList.toggle('ma-anchored',!!p);
    if(p)panels.set(el,p);else panels.delete(el);
  };
  return draw;
}
