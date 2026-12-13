import {film,duration,ratio} from './scene.js'
const by=id=>document.getElementById(id);
const canvas=by('canvas'), stage=by('stage'),watch=by('watch'),label=by('label'),info=by('info')
by('about').onclick=()=>info.showModal()
function full(){
 const fn=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
 fn?.catch(()=>{})
}
by('screen').hidden=!document.fullscreenEnabled
by('screen').onclick=full
async function run(){
 const audio=new Audio(soundURL)
 audio.preload="auto";
 const show=await film(canvas,imageURLs,false)
 let running=false,preview=true,done=false,raf=0
 function draw(){
  show.render(preview?2.425:Math.min(audio.currentTime,duration))
 }
 function tick(){
  if(!running)return;
  draw();raf=requestAnimationFrame(tick)
 }
 function resize(){
  const width=Math.min(2560,Math.max(768,Math.round(stage.clientWidth*devicePixelRatio)))
  show.resize(width,Math.round(width/ratio));draw()
 }
 function update(){
  label.textContent=done?'Replay':preview?(audio.muted?'Watch muted':'Watch with sound'):'Resume'
  stage.classList.toggle('running',running)
  by('panel').inert=running
 }
 function pause(){
  audio.pause();running=false;cancelAnimationFrame(raf);update()
 }
 function play(){
  if(done)audio.currentTime=0
  preview=done=false;running=true;update();cancelAnimationFrame(raf);tick()
  audio.play().catch(error=>{if(error.name!=='AbortError'){
    pause();label.textContent='Tap to resume';console.error(error)}})
 }
 audio.onended=()=>{preview=done=true;pause();draw()}
 function toggle(){if(!watch.disabled)running?pause():play()}
 watch.onclick=canvas.onclick=toggle
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)pause()})
 addEventListener('keydown',e=>{
  if(e.repeat||info.open||watch.disabled||e.ctrlKey||e.altKey||e.metaKey)return
  if(e.code==='Space'){e.preventDefault();toggle()}
  if(e.code==='KeyF')full()
  if(e.code==='KeyM'){audio.muted=!audio.muted;update()}
  if(e.code==='KeyR'){audio.currentTime=0;play()}
 })
 addEventListener('resize',resize)
 resize();watch.disabled=false;update()
}
run().catch(err=>{console.error(err);by('failed').hidden=false;watch.hidden=true;watch.style.display='none'})
