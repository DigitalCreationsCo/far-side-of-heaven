const bindings = {
  forward:['KeyW','ArrowUp'],back:['KeyS','ArrowDown'],left:['KeyA','ArrowLeft'],right:['KeyD','ArrowRight'],
  ascend:['Space'],descend:['ControlLeft','ControlRight'],hoverHold:['KeyH'],bankLeft:['KeyA'],bankRight:['KeyD'],
  sprint:['ShiftLeft','ShiftRight'],jump:['Space'],handbrake:['Space'],enter:['KeyF','Enter','PadEnter'],exit:['KeyF','Enter','PadEnter'],
  attack:['Mouse0'],shoot:['Mouse0'],aim:['Mouse2'],reload:['KeyR'],prevWeapon:['KeyQ'],nextWeapon:['KeyE'],
  horn:['KeyH'],siren:['KeyH'],headlights:['KeyL'],camera:['KeyC'],firstPerson:['KeyV'],map:['KeyM'],
  radio:['Tab'],time:['KeyT'],weather:['KeyY'],pause:['Escape','KeyP'],debug:['F3'],photo:['F2'],
  ...Object.fromEntries(Array.from({length:5},(_,i)=>['weapon'+(i+1),['Digit'+(i+1)]]))
};
Object.assign(bindings,{interact:bindings.enter,enterExit:bindings.enter,throttle:bindings.forward,brake:bindings.back,
  moveForward:bindings.forward,moveBackward:bindings.back,moveLeft:bindings.left,moveRight:bindings.right,
  fire:bindings.attack,radioNext:bindings.radio,weaponNext:bindings.nextWeapon,weaponPrev:bindings.prevWeapon});
export function createInput(canvas,game) {
  const down = new Set(), hit = new Set(), up = new Set();
  const mouse = {dx:0,dy:0,wheel:0,left:false,right:false,leftPressed:false,rightPressed:false};
  function press(k){if(!down.has(k)) hit.add(k);down.add(k)}
  function release(k){if(down.delete(k)) up.add(k)}
  window.addEventListener('keydown', e=>{
    const control=e.code==='ControlLeft'||e.code==='ControlRight';
    const pilot=game.state==='playing'&&game.player?.vehicle;
    if(e.ctrlKey&&!control&&!pilot||e.altKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if((e.ctrlKey&&pilot)||['F2','F3','Tab','Space','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault();
    press(e.code)
  });
  window.addEventListener('keyup',e=>release(e.code));
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{mouse.wheel+=e.deltaY},{passive:true});
  const flight={throttle:0,bank:0,lift:0,lookX:0,lookY:0,hoverPressed:false};
  let padHover=false;
  const filtered=x=>Math.abs(x||0)>.18?Math.sign(x)*(Math.abs(x)-.18)/.82:0;
  const input = {
    flight,
    beginFrame(dt){
      const f=flight;
      f.throttle=+input.action('forward')-input.action('back');
      f.bank=+input.action('right')-input.action('left');
      f.lift=+input.action('ascend')-input.action('descend');
      f.lookX=mouse.dx;f.lookY=mouse.dy;f.hoverPressed=hit.has('KeyH');
      if(!game.player?.vehicle||game.state!=='playing'||game.debug.photo){padHover=false;return}
      let pad;
      try{pad=navigator.getGamepads?.().find(p=>p?.connected!==false&&p?.buttons?.length>=12)}catch{}
      if(!pad){padHover=false;return}
      const b=pad.buttons,a=pad.axes;
      const throttle=(b[7]?.value||0)-(b[6]?.value||0),bank=filtered(a[0]),lift=-filtered(a[1]);
      // UI maps the vertical stick to W/S on foot. When flying use that
      // stick for lift and leave forward speed entirely to the triggers.
      if(Math.abs(throttle)>.01||game.ui?.pad&&lift)f.throttle=throttle;
      if(bank)f.bank=bank;
      if(lift)f.lift=lift;
      const hover=!!b[14]?.pressed;
      if(hover)f.hoverPressed=!padHover;
      padHover=hover;
      if(!game.ui){
        mouse.dx+=filtered(a[2])*730*dt;mouse.dy+=filtered(a[3])*660*dt;
        if(b[3]?.pressed)press('PadEnter');else release('PadEnter')
      }
      f.lookX=mouse.dx;f.lookY=mouse.dy
    },
    mouse, isDown:k=>down.has(k), pressed:k=>hit.has(k), released:k=>up.has(k),
    action:name=>bindings[name]?.some(k=>down.has(k))??down.has(name),
    get pointerLocked(){return document.pointerLockElement===canvas},
    async requestPointerLock(){
      if(input.pointerLocked||game.params.bench)return;
      try { await canvas.requestPointerLock() } catch { /* pointer lock requires a fresh gesture */ }
    },
    endFrame(){hit.clear();up.clear();mouse.dx=mouse.dy=mouse.wheel=0;mouse.leftPressed=mouse.rightPressed=false}
  };
  window.addEventListener('mousemove',e=>{
    if(input.pointerLocked||mouse.left||mouse.right||game.params.bench){
      mouse.dx+=e.movementX;mouse.dy+=e.movementY;
    }
  });
  canvas.addEventListener('mousedown',e=>{
    press('Mouse'+e.button);
    if(e.button===0)mouse.left=mouse.leftPressed=true;
    if(e.button===2)mouse.right=mouse.rightPressed=true;
    if(game.state==='playing')input.requestPointerLock()
  });
  window.addEventListener('mouseup',e=>{
    release('Mouse'+e.button);
    if(e.button===0)mouse.left=false;
    if(e.button===2)mouse.right=false
  });
  window.addEventListener('blur',()=>{down.forEach(release);mouse.left=mouse.right=false;input.endFrame()});
  return input;
}
