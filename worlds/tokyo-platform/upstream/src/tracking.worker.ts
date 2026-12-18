import { FaceLandmarker, HandLandmarker, PoseLandmarker, type Landmark } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'

const models={face:'face_landmarker',pose:'pose_landmarker_lite',hands:'hand_landmarker'}
export type Tracker=keyof typeof models

// Separate workers keep lip sync independent of pose and hand inference.
async function start(kind:Tracker,base:string){
  const files={wasmLoaderPath,wasmBinaryPath}
  const options={runningMode:'VIDEO' as const,baseOptions:{
    modelAssetPath:base+models[kind]+'.task'
  }}
  if(kind==='face'){
    const task=await FaceLandmarker.createFromOptions(files,{
      ...options,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true
    })
    return (frame:VideoFrame,time:number)=>{
      const result=task.detectForVideo(frame,time)
      const matrix=result.facialTransformationMatrixes[0]?.data
      if(!matrix)return null
      const scores=Object.fromEntries(result.faceBlendshapes[0].categories.map(c=>[c.categoryName,c.score]))
      const p=result.faceLandmarks[0]
      const gap=Math.hypot(p[13].x-p[14].x,p[13].y-p[14].y)
      const width=Math.hypot(p[61].x-p[291].x,p[61].y-p[291].y)
      // Extract YXZ rotation, reflecting yaw and roll for a mirrored preview.
      const pitch=-Math.asin(Math.min(1,Math.max(-1,matrix[9])))
      const yaw=-Math.atan2(matrix[8],matrix[10])
      const roll=-Math.atan2(matrix[1],matrix[5])
      return {pitch,yaw,roll,scores,opening:gap*frame.displayHeight/Math.max(1,width*frame.displayWidth)}
    }
  }
  if(kind==='hands'){
    const task=await HandLandmarker.createFromOptions(files,{...options,numHands:2})
    return (frame:VideoFrame,time:number)=>{
      const {landmarks,worldLandmarks,handedness}=task.detectForVideo(frame,time)
      if(!worldLandmarks.length)return null
      return worldLandmarks.map((points,i)=>({
        points,x:landmarks[i][0].x,y:landmarks[i][0].y,
        left:handedness[i][0].categoryName==='Left',score:handedness[i][0].score
      }))
    }
  }
  const task=await PoseLandmarker.createFromOptions(files,options)
  return (frame:VideoFrame,time:number)=>{
    const result=task.detectForVideo(frame,time)
    // Pose may predict wrists even when they're outside a webcam crop.
    return result.worldLandmarks[0]?.slice(11,17).map((joint,i)=>{
      const {x,y}=result.landmarks[0][11+i]
      const visibility=x<0||x>1||y<0||y>1?0:joint.visibility
      return {...joint,visibility,screen:{x,y}}
    })??null
  }
}

type Detect=Awaited<ReturnType<typeof start>>
export type Face={pitch:number,yaw:number,roll:number,scores:Record<string,number>,opening:number}
export type Pose=(Landmark & {screen:{x:number,y:number}})[]
export type Hand={points:Landmark[],x:number,y:number,left:boolean,score:number}

let detect:Detect
self.onmessage=async({data})=>{
  const frame:VideoFrame|undefined=data.frame
  try{
    if(frame){
      self.postMessage({result:detect(frame,data.time)})
    }else{
      detect=await start(data.kind,data.base)
      self.postMessage({ready:true})
    }
  }catch(error){
    self.postMessage({error:String(error)})
  }finally{
    frame?.close()
  }
}
