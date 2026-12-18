import type { Face, Hand, Pose, Tracker } from './tracking.worker'

export type Capture={face?:Face,pose?:Pose,hands?:Hand[],neutral?:Pick<Face,'pitch'|'yaw'|'roll'>}

const messages={
  permission:['カメラの許可を待っています','Waiting for camera permission'],
  loading:['トラッキングを準備中…','Loading tracking…'],
  search:['顔をカメラに向けてください','Look at the camera'],
  tracking:['トラッキング中','Tracking'],
  centered:['正面を設定しました','Centered'],
  denied:['ブラウザでカメラを許可してください','Allow camera access in the browser'],
  camera:['カメラを接続し、他のアプリの使用状況を確認してください','Check the camera connection and close other camera apps'],
  unavailable:['カメラには HTTPS または localhost が必要です','Camera requires HTTPS or localhost'],
  failed:['トラッキングを開始できませんでした','Could not start tracking']
}
type Status=keyof typeof messages

export function webcam(){
  const label=document.getElementById('cameraStatus')!
  const retry=document.getElementById('retryCamera')!
  const center=document.querySelector<HTMLButtonElement>('#centerFace')!
  let feedback=0
  let session:AbortController|undefined
  let capture:Capture={}
  let status:Status='permission'
  function display(){
    label.textContent=messages[status][document.documentElement.lang==='ja'?0:1]
    center.disabled=!capture.face
    label.classList.toggle('tracking',!center.disabled)
  }
  window.addEventListener('languagechange',display)
  function stop(){
    clearTimeout(feedback)
    session?.abort()
    session=undefined
    capture={}
    display()
  }
  function recenter(){
    if(!capture.face)return
    const {pitch,yaw,roll}=capture.face
    capture.neutral={pitch,yaw,roll}
    status='centered'
    display()
    clearTimeout(feedback)
    feedback=window.setTimeout(()=>{
      if(status==='centered'){
        status='tracking'
        display()
      }
    },1200)
  }

  async function start(){
    stop()
    session=new AbortController()
    const {signal}=session
    function show(next:Status){
      if(signal.aborted)return
      status=next
      display()
    }
    function fail(message:Status,error?:unknown){
      if(signal.aborted)return
      if(error)console.warn('Webcam',error)
      show(message)
      stop()
      retry.hidden=false
      document.body.classList.add('help')
    }
    retry.hidden=true
    show('permission')
    if(!navigator.mediaDevices?.getUserMedia)return fail('unavailable')
    const video=document.createElement('video')
    video.muted=true
    try{
      const stream=await navigator.mediaDevices.getUserMedia({
        video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}},audio:false
      })
      const release=()=>{
        stream.getTracks().forEach(track=>track.stop())
        video.srcObject=null
      }
      // The user may have left stream mode during the permission prompt.
      if(signal.aborted)return release()
      signal.addEventListener('abort',release)
      stream.getVideoTracks()[0].addEventListener('ended',()=>fail('camera'),{signal})
      video.srcObject=stream
      show('loading')
      await video.play()
    }catch(error){
      return fail(error instanceof DOMException && error.name==='NotAllowedError'?'denied':'camera')
    }
    if(signal.aborted)return
    function tracker(kind:Tracker,interval:number){
      const worker=new Worker(new URL('./tracking.worker.ts',import.meta.url),{type:'module'})
      let busy=true,last=-Infinity,expiry=0
      signal.addEventListener('abort',()=>{
        worker.terminate()
        clearTimeout(expiry)
      })
      function failed(error:unknown){
        if(signal.aborted)return
        if(kind!=='hands')return fail('failed',error)
        busy=true
        worker.terminate()
        capture.hands=undefined
        console.warn('Hand tracking disabled',error)
      }
      worker.onerror=e=>failed(e.message)
      worker.onmessage=({data})=>{
        if(signal.aborted)return
        if(data.error)return failed(data.error)
        busy=false
        if(data.ready)return
        // Tolerate a missed detection, but never hold a frozen smile or arm.
        if(data.result){
          capture[kind]=data.result
          if(kind==='face' && status!=='tracking' && status!=='centered')show('tracking')
          clearTimeout(expiry)
          expiry=window.setTimeout(()=>{
            capture[kind]=undefined
            if(kind==='face')show('search')
          },kind==='hands'?130:220)
        }else if(kind==='face' && status==='loading')show('search')
      }
      worker.postMessage({kind,base:new URL(import.meta.env.BASE_URL,document.baseURI).href})
      return (time:number)=>{
        if(busy||time-last<interval)return
        const frame=new VideoFrame(video)
        worker.postMessage({time,frame},[frame])
        busy=true
        last=time
      }
    }
    try{
      const face=tracker('face',0),pose=tracker('pose',60),hands=tracker('hands',50)
      function sample(time:number){
        if(signal.aborted)return
        try{
          face(time)
          pose(time)
          hands(time)
          video.requestVideoFrameCallback(sample)
        }catch(error){fail('failed',error)}
      }
      video.requestVideoFrameCallback(sample)
    }catch(error){fail('failed',error)}
  }

  retry.onclick=start
  center.onclick=recenter
  return {start,stop,recenter,get capture(){return capture}}
}
