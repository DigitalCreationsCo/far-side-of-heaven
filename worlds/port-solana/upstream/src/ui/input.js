import {keys,keyName} from './options.js';

const ignore=new WeakSet();
const axis=v=>Math.abs(v||0)>.22?v:0;
const labels={0:'A',1:'B',2:'X',3:'Y',4:'LB',5:'RB',6:'LT',7:'RT',8:'View',9:'Menu',10:'LS',11:'RS',12:'↑',13:'↓',14:'←',15:'→'};
const arrows=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
const padPlay={0:'Space',1:'KeyI',2:'KeyG',3:'KeyF',4:'KeyQ',5:'KeyE',8:'KeyM',9:'KeyP',10:'ShiftLeft',11:'KeyC',12:'F2',13:'Tab',14:'KeyH',15:'KeyL'};
function key(code,down,repeat=false) {
  const event=new KeyboardEvent(down?'keydown':'keyup',{code,key:code,bubbles:true,cancelable:true,repeat});
  ignore.add(event);window.dispatchEvent(event);
}
export function installInput(root,g,s,onPad) {
  let pad=false,seen=false,lastTime=0,buttons=0,repeatAt=0;
  const held=new Map(),translated=new Map();
  const mode=value=>{
    if(value===pad)return;
    pad=value;root.classList.toggle('ps-pad',pad);
    root.querySelector('.ps-start').innerHTML=pad?'<kbd>A</kbd> Start':'<i></i>Press any key';
    root.querySelector('.ps-radio kbd').textContent=pad?'↓':keyName(s.bindings.Tab||'Tab');
    root.querySelector('.ph-key').innerHTML=pad?'<kbd>B</kbd> &nbsp; Back':'<kbd>I</kbd> &nbsp; Close &nbsp; · &nbsp; <kbd>Esc</kbd> &nbsp; Back';
    root.querySelector('.ps-mapfoot').querySelector('p').innerHTML=pad?'Left stick to pan · A to pin<br>LB / RB to zoom · X to clear<br>D-pad landmarks · Y for job':'Click to set a waypoint<br>Drag to pan · Scroll to zoom';
    root.querySelector('.ps-back kbd').textContent=pad?'B':'M';
    root.querySelector('.ps-focus kbd').textContent=pad?'LS':'C';
    g.events.emit('ui:device',pad);
  };
  function keyboard(e){
    if(ignore.has(e))return;
    mode(false);
    if(e.type==='keyup'){
      if(!translated.has(e.code))return;
      const result=translated.get(e.code);
      translated.delete(e.code);e.stopImmediatePropagation();e.preventDefault();
      if(result)key(result,false);
      return;
    }
    if(g.state!=='playing'||e.ctrlKey||e.altKey||e.metaKey||g.debug.photo||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
    const logical=keys.find(k=>s.bindings[k]===e.code);
    if(!logical&&!s.bindings[e.code]||logical===e.code)return;
    translated.set(e.code,logical);
    e.preventDefault();e.stopImmediatePropagation();
    if(logical)key(logical,true,e.repeat);
  }
  addEventListener('keydown',keyboard,true);addEventListener('keyup',keyboard,true);
  addEventListener('pointerdown',()=>mode(false),true);
  addEventListener('pointermove',e=>{if(e.movementX||e.movementY)mode(false)},{capture:true,passive:true});
  function release(id){const k=held.get(id);if(k)key(k,false);held.delete(id)}
  function hold(id,code,active){
    if(!active){release(id);return}
    if(!held.has(id)){held.set(id,code);key(code,true)}
  }
  addEventListener('blur',()=>{buttons=0;translated.clear();for(const id of held.keys())release(id)});
  function poll(now){
    if(!root.isConnected)return;
    requestAnimationFrame(poll);
    const elapsed=Math.min(55,now-lastTime);lastTime=now;
    if(!seen||document.hidden)return;
    let controller;
    try{controller=navigator.getGamepads()?.find(p=>p?.connected!==false&&p?.buttons?.length>=12)}catch{seen=false}
    if(!controller){
      for(const id of held.keys())release(id);
      seen=false;buttons=0;mode(false);return;
    }
    const {axes,buttons:btn}=controller;
    let mask=0;
    for(let i=0;i<Math.min(16,btn.length);i++)if(btn[i]?.pressed||btn[i]?.value>.55)mask|=1<<i;
    const x=axis(axes[0]),y=axis(axes[1]),rx=axis(axes[2]),ry=axis(axes[3]);
    const playing=g.state==='playing'&&!g.debug.photo;
    if(!playing&&g.state!=='map'){
      if(Math.abs(y)>.62)mask|=1<<(y<0?12:13);
      if(Math.abs(x)>.62)mask|=1<<(x<0?14:15);
    }
    if((mask&~buttons)||x||y||rx||ry)mode(true);
    const first=mask&~buttons;
    if(first)repeatAt=now+385;
    const repeat=!playing&&now>repeatAt&&mask&0xf000;
    if(repeat)repeatAt=now+115;
    for(let i=0;i<16;i++){
      const bit=1<<i;
      if(!(mask&bit)){release(i);continue}
      if(!(first&bit)&&!(repeat&bit))continue;
      if(g.state==='title'){key('Space',true);key('Space',false);break}
      if(g.debug.photo){
        const code=({0:'KeyG',1:'F2',4:'Minus',5:'Equal',9:'F2'})[i];if(code){key(code,true);key(code,false)}
      }else if(playing){
        const action=!g.player?.vehicle&&i===14?'KeyU':!g.player?.vehicle&&i===15?'KeyX':padPlay[i];
        if(action)hold(i,action,true);
      }else onPad(i,arrows[i-12],labels[i]);
    }
    if(g.state==='map'&&(x||y))onPad(-1,null,[x*elapsed*.63,y*elapsed*.63]);
    const move=g.state==='playing',digital=move&&(!g.player?.vehicle?.flight||!g.input.flight||g.debug.photo);
    hold(16,'KeyW',digital&&(y<-.38||!!g.player?.vehicle&&btn[7]?.value>.28));
    hold(17,'KeyS',digital&&(y>.38||!!g.player?.vehicle&&btn[6]?.value>.28));
    hold(18,'KeyA',digital&&x<-.38);hold(19,'KeyD',digital&&x>.38);
    hold(20,'KeyQ',g.debug.photo&&btn[6]?.value>.28);hold(21,'KeyE',g.debug.photo&&btn[7]?.value>.28);
    if(move&&g.input.mouse){g.input.mouse.dx+=rx*elapsed*.73;g.input.mouse.dy+=ry*elapsed*.66}
    buttons=mask;
  }
  addEventListener('gamepadconnected',()=>{seen=true});
  try{seen=!!navigator.getGamepads?.().some(Boolean)}catch{}
  if(navigator.getGamepads)requestAnimationFrame(poll);
  return {get pad(){return pad}};
}
