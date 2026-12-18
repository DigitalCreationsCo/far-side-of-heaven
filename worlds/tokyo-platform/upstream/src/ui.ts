import { waterSSR } from './waterline'
import { isMobile } from './device'

const messages={
  ja:{
    controls:{reflectionTitle:'水面反射',planar:'平面反射',ratioAuto:'自動'},
    touch:{crouch:'かがむ',mute:'消音',restart:'最初から',perf:'負荷表示'},
    touchCanvas:'高円寺駅のホーム。左のスティックで移動、画面をドラッグして見回します。',
    canvas:'高円寺駅のホーム。クリックして開始。マウスで視点を回転。TPS と配信ではホイールでズーム。WASD で移動、Shift で走る、C でかがむ、V で FPS、TPS、配信の順に視点を切り替え、N で顔の正面を設定、T で時代を切り替え、R で最初から、M で消音、P で負荷表示、H で操作表示、Esc でマウスを解放。VRM ファイルをドロップしてアバターを変更。2126年は F で水面反射を切り替え。',
    nowTitle:'高円寺　17時24分 ｜ Kōenji, Tokyo',futureTitle:'高円寺　2126年の夏 ｜ Kōenji, Tokyo',
    now:'現代',future:'100年後',station:'高円寺',forward:'100年後へ',back:'現代に戻る',
    webgpu:'WebGPU を起動できません。WebGPU 対応ブラウザとハードウェア アクセラレーションを有効にしてください。',
    hdr:'HDR 描画に対応した GPU が必要です。',
    lost:'描画の準備中に GPU との接続が切れました。ページを再読み込みしてください。',
    compression:'圧縮テクスチャの表示には次の機能が必要です。',
    load:'駅のデータを読み込めませんでした。ページを再読み込みしてください。'
  },
  en:{
    controls:{reflectionTitle:'Water reflections',planar:'Planar',ratioAuto:'Auto'},
    touch:{crouch:'Crouch',mute:'Mute',restart:'Restart',perf:'Stats'},
    touchCanvas:'Kōenji Station platform. Move with the left stick and drag to look around.',
    canvas:'Kōenji Station platform. Click to start. Look around with the mouse. Zoom with the wheel in third-person and stream modes. Use WASD to move, Shift to run, C to crouch, V to cycle through first-person, third-person and stream modes, N to recenter your face, T to switch years, R to restart, M to mute, P to toggle stats, H to show controls, and Esc to release the mouse. Drop a VRM file to change avatars. In 2126, press F to switch water reflections.',
    nowTitle:'Kōenji Station at 17:24 | Tokyo',futureTitle:'Kōenji Station in Summer 2126 | Tokyo',
    now:'Present day',future:'100 years later',station:'Kōenji',forward:'Travel to 2126',back:'Back to 2026',
    webgpu:'WebGPU could not start. Use a WebGPU-capable browser with hardware acceleration enabled.',
    hdr:'This scene requires a GPU that supports HDR rendering.',
    lost:'The graphics context was lost during startup. Reload the page to try again.',
    compression:'Your GPU needs this feature to display compressed textures.',
    load:'Could not load the station. Reload the page to try again.'
  }
}

export class StartupError extends Error {
  constructor(readonly reason:'webgpu'|'hdr'|'compression'|'lost',readonly detail='',cause?:unknown){
    super(reason+' '+detail,{cause})
  }
}

export function stationUI(startInFuture:boolean){
  if(isMobile)document.body.classList.add('mobile')
  const reflections=document.getElementById('reflections')!
  const ssr=document.getElementById('ssr')!
  const planar=document.getElementById('planar')!
  const year=document.getElementById('year')!
  const era=document.getElementById('era')!
  const next=document.getElementById('destination')!
  const mobileCross=document.getElementById('mobileCross')!
  const touchUI=document.getElementById('touchUI')!
  const btnCrouch=document.getElementById('btnCrouch')!
  const btnMute=document.getElementById('btnMute')!
  const btnRestart=document.getElementById('btnRestart')!
  const btnPerf=document.getElementById('btnPerf')!
  const cross=document.querySelector<HTMLButtonElement>('#cross')!
  const returnHint=document.getElementById('returnHint')!
  const loading=document.getElementById('loading')!
  const line=loading.querySelector<HTMLElement>('.line')!
  let text=messages.en
  let age=startInFuture?1:0, future=startInFuture, finish=0
  let crossed=startInFuture
  let failure:StartupError | 'load' | undefined
  let peekTimer=0
  let onPerfToggle:(()=>boolean)|undefined
  const travelKey='koenji.travelUsed'
  let travelUsed=false
  try { travelUsed=localStorage.getItem(travelKey)==='1' } catch { /* Storage may be blocked. */ }

  function setSSR(enabled:boolean){
    waterSSR.value=enabled
    ssr.setAttribute('aria-pressed',String(enabled))
    planar.setAttribute('aria-pressed',String(!enabled))
  }
  ssr.onclick=()=>setSSR(true)
  planar.onclick=()=>setSSR(false)
  setSSR(waterSSR.value)

  function updateTime(){
    reflections.hidden=age===0
    if(age===1)crossed=true
    mobileCross.hidden=!crossed
    year.textContent=String(2026+Math.round(age*100))
    era.textContent=age===1?text.future:age===0?text.now:text.station
    const dest=future?text.back:text.forward
    next.textContent=dest
    mobileCross.textContent=dest
    const title=age>=.5?text.futureTitle:text.nowTitle
    if(document.title!==title)document.title=title
  }

  function localize(){
    text=document.documentElement.lang==='ja'?messages.ja:messages.en
    for(const [id,label] of Object.entries(text.controls))document.getElementById(id)!.textContent=label
    btnCrouch.setAttribute('aria-label',text.touch.crouch)
    btnMute.setAttribute('aria-label',text.touch.mute)
    btnRestart.setAttribute('aria-label',text.touch.restart)
    btnPerf.setAttribute('aria-label',text.touch.perf)
    document.querySelector('canvas')!.setAttribute('aria-label',isMobile?text.touchCanvas:text.canvas)
    updateTime()
    if(failure){
      document.getElementById('status')!.textContent=failure==='load'?text.load:
        [text[failure.reason],failure.detail].filter(Boolean).join(' ')
    }
  }
  localize()
  window.addEventListener('languagechange',localize)

  return {
    ready(){
      cross.disabled=false
      touchUI.setAttribute('aria-hidden',String(!isMobile))
      document.body.classList.add('ready')
    },
    resetCrossing(){
      crossed=false
      mobileCross.hidden=true
    },
    acknowledgeTravel(){
      if(travelUsed)return
      travelUsed=true
      returnHint.classList.remove('show')
      try { localStorage.setItem(travelKey,'1') } catch { /* Remember for this page only. */ }
    },
    bindPerf(handler:()=>boolean){
      onPerfToggle=handler
      btnPerf.onclick=()=>{
        const on=handler()
        btnPerf.setAttribute('aria-pressed',String(on))
      }
    },
    syncPerf(on:boolean){
      btnPerf.setAttribute('aria-pressed',String(on))
    },
    togglePerf(){
      const on=onPerfToggle?.()
      if(typeof on==='boolean')btnPerf.setAttribute('aria-pressed',String(on))
    },
    toggleReflections(){
      if(reflections.hidden)return
      setSSR(!waterSSR.value)
      if(!document.body.classList.contains('help')){
        reflections.classList.add('peek')
        clearTimeout(peekTimer)
        peekTimer=window.setTimeout(()=>reflections.classList.remove('peek'),1600)
      }
    },
    progress(percent:number){
      line.style.setProperty('--progress',String(percent/100))
      line.setAttribute('aria-valuenow',String(Math.round(percent)))
    },
    display(t:number,value:number,target:boolean){
      if(age!==value||future!==target){
        // Only a completed crossing can prompt. Loading directly in 2126 doesn't count.
        returnHint.classList.toggle('show',value===1 && target && !travelUsed)
        finish=t+2.15
        age=value
        future=target
        updateTime()
      }
      document.body.classList.toggle('travel',t<finish)
    },
    fail(error:unknown){
      if(failure instanceof StartupError&&failure.reason==='lost')return
      failure=error instanceof StartupError?error:'load'
      loading.classList.add('failed')
      localize()
    }
  }
}
