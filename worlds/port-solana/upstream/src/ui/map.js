import {district,player} from './atlas.js';
import {logo} from './graphics.js';
export const lengthText=n=>n<1000?Math.round(n)+' m':(n/1000).toFixed(2)+' km';
const bound=n=>Math.max(-1600,Math.min(1600,n));
export function cityMap(root,game,map,back) {
  const panel=document.createElement('section');
  panel.className='ps-screen ps-map';panel.hidden=true;
  panel.innerHTML=`<div class="ps-chart"><canvas aria-label="Map of Port Solana"></canvas>
    <i class="ps-centerpin"></i><div class="ps-north">N<i></i></div>
    <div class="ps-scale"></div>
    <div class="ps-zoom"><button aria-label="Zoom in">+</button><button aria-label="Zoom out">−</button></div>
  </div>
  <aside>
    <div class="ps-brand">${logo}</div>
    <h1>City map</h1>
    <div class="ps-place"></div>
    <div class="ps-key">
      <div><i class="ps-dot-player"></i>You</div><div><i class="ps-dot-gps"></i>Waypoint</div>
      <div><i class="ps-dot-job"></i>Mission</div><div><i class="ps-dot-poi"></i>Landmark</div>
      <div><i class="ps-dot-shop"></i>Shop</div><div><i class="ps-dot-cop"></i>Wardens</div>
    </div>
    <label class="ps-caption">Landmarks<select aria-label="Landmarks"><option value="">Choose a destination</option></select></label>
    <button class="ps-job" hidden></button>
    <button class="ps-clear" hidden>Clear waypoint</button>
    <div class="ps-mapfoot"><p>Click to set a waypoint<br>Drag to pan · Scroll to zoom</p>
    <button class="ps-back"><kbd>M</kbd> Back</button><button class="ps-focus"><kbd>C</kbd> Locate</button></div>
  </aside>`;
  root.append(panel);
  const canvas=panel.querySelector('canvas'),c=canvas.getContext('2d',{alpha:false}),select=panel.querySelector('select');
  const scale=panel.querySelector('.ps-scale'),place=panel.querySelector('.ps-place'),clear=panel.querySelector('.ps-clear');
  const {gps}=map,job=panel.querySelector('.ps-job');
  const landmarks=game.city?.landmarks||[];
  for(const a of landmarks)select.add(new Option(a.name,a.id));
  let w,h,x=0,z=0,fit,zoom=1,drag=null,dirty=false;
  function draw(){
    dirty=false;
    if(panel.hidden)return;
    const s=zoom*fit;
    map.draw(c,w,h,x,z,s,0,true);
    const metres=[10,25,50,100,200,400,800].find(n=>n*s>=68)||800;
    scale.textContent=metres+' m';scale.style.width=metres*s+'px';
    const name=district(game,gps.point||player(game));
    place.textContent=gps.point?name+' · '+lengthText(gps.length):name;
    clear.hidden=!gps.point;
  }
  function redraw(){if(!dirty){dirty=true;requestAnimationFrame(draw)}}
  function resize(){
    if(panel.hidden)return;
    w=canvas.clientWidth;h=canvas.clientHeight;
    const dpr=Math.min(1.5,devicePixelRatio);
    canvas.width=w*dpr;canvas.height=h*dpr;c.setTransform(dpr,0,0,dpr,0,0);
    fit=Math.min(w/3360,h/3370);draw();
  }
  const project=(u,v)=>({x:bound(x+(u-w/2)/(fit*zoom)),z:bound(z+(v-h/2)/(fit*zoom))});
  function enlarge(f,u=w/2,v=h/2) {
    const a=project(u,v);
    zoom=Math.max(1,Math.min(10,zoom*f));
    const b=project(u,v);
    x=zoom===1?0:bound(x+a.x-b.x);z=zoom===1?0:bound(z+a.z-b.z);redraw();
  }
  function locate(){
    const p=player(game);x=p.x;z=p.z;zoom=3;redraw();
  }
  function pin(p) {
    gps.set(player(game),p);game.audio?.play('ui');redraw();
    if (!p)select.value='';
  }
  select.onchange=()=>{
    const a=landmarks.find(a=>a.id===select.value);
    if(a){pin(a);x=z=0;zoom=1}
  };
  const [plus,minus]=panel.querySelectorAll('.ps-zoom button');
  plus.onclick=()=>enlarge(1.42);minus.onclick=()=>enlarge(1/1.42);
  panel.querySelector('.ps-focus').onclick=locate;panel.querySelector('.ps-back').onclick=back;
  clear.onclick=()=>pin(null);
  canvas.onwheel=e=>{e.preventDefault();enlarge(Math.exp(-e.deltaY*.0017),e.offsetX,e.offsetY)};
  canvas.oncontextmenu=e=>{e.preventDefault();pin(null)};
  canvas.onpointerdown=e=>{
    if(e.button)return;
    canvas.setPointerCapture(e.pointerId);
    drag={u:e.offsetX,v:e.offsetY,x,z,moved:false};
  };
  canvas.onpointermove=e=>{
    if(!drag)return;
    const dx=e.offsetX-drag.u,dz=e.offsetY-drag.v;
    if(Math.abs(dx)+Math.abs(dz)>4)drag.moved=true;
    if(drag.moved){x=bound(drag.x-dx/(fit*zoom));z=bound(drag.z-dz/(fit*zoom));redraw()}
  };
  canvas.onpointerup=e=>{
    if(!drag)return;
    if(!drag.moved){select.value='';pin(project(e.offsetX,e.offsetY))}
    drag=null;
  };
  canvas.onpointercancel=()=>drag=null;
  addEventListener('resize',resize);
  return {
    open(){
      panel.hidden=false;x=z=0;zoom=1;
      select.value=gps.point?.id||'';
      const missions=game.gameplay?.missions;
      const target=missions?.current?.target||missions?.markers?.[0];
      job.hidden=!target;
      if(target){
        job.textContent='◆  '+(missions.current?.title||target.title||'Mission');
        job.onclick=()=>{select.value='';pin(target);x=z=0;zoom=1};
      }
      resize();
    },
    close(){panel.hidden=true;drag=null},
    pad(i,delta){
      if(i===-1){
        x=bound(x+delta[0]/(fit*zoom));z=bound(z+delta[1]/(fit*zoom));redraw();
      }
      if(i===0){select.value='';pin({x,z})}
      if(i===2)clear.click();
      if(i===3&&!job.hidden)job.click();
      if(i===4||i===5)enlarge(i===4?1/1.42:1.42);
      if(i===10)locate();
      if(i>=12&&landmarks.length){
        const dir=i===12||i===14?-1:1;
        select.selectedIndex=1+(select.selectedIndex-1+dir+landmarks.length)%landmarks.length;
        select.onchange();
      }
    },
    key(code) {
      if(code==='KeyC')locate();
      if(code==='Delete'||code==='Backspace')pin(null);
      if(code==='Equal'||code==='NumpadAdd')enlarge(1.42);
      if(code==='Minus'||code==='NumpadSubtract')enlarge(1/1.42);
      const dx=+(code==='ArrowRight')-+(code==='ArrowLeft');
      const dz=+(code==='ArrowDown')-+(code==='ArrowUp');
      if(dx||dz){x=bound(x+dx*80/(fit*zoom));z=bound(z+dz*80/(fit*zoom));redraw()}
    }
  };
}
