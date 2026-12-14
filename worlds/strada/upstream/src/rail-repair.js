import {heading,roadPoint,RAIL,clamp} from './route.js'

// The worker packets are pristine. Only allocate private buffers for
// sections which have actually received a dent. Deform on the CPU so the
// normal map, paint reflections and shadow pass see the same surface.
export class BarrierMeshes {
  active=new WeakMap()
  apply(history,chunks,anchor){
    if(!history||this.last===history&&this.version===history.revision&&anchor===this.at)return
    this.last=history;this.at=anchor;this.version=history.revision
    for(const [index,group] of chunks){
      const packet=group.userData.rails
      if(!packet)continue
      const prev=this.active.get(group)
      const version=history.revised.get(index)
      if(!prev&&!version||prev?.history===history&&prev.version===version)continue
      const mesh=group.getObjectByName('hard')
      const g=mesh.geometry,{position,normal,enamel}=g.attributes
      const base=prev?.base??position.array
      const n=prev?.normal??normal.array
      if(!version){
        position.array=base
        normal.array=n
        enamel.array.fill(0)
        this.active.delete(group)
      }else{
        if(!prev){
          position.array=base.slice()
          normal.array=n.slice()
        }else position.array.set(base)
        enamel.array.fill(0)
        this.active.set(group,{base,normal:n,history,version})
        for(let i=0;i<packet.length;i+=4){
          const d=packet[i],side=packet[i+1],start=packet[i+2],end=packet[i+3]
          const farStart=group.userData.endNodes?.[i/4]??end
          const v=side===2?1:side
          const a=history.at(d,v),b=history.at(d+2,v)
          if(!a&&!b)continue
          const wood=side===2,spans=wood?16:48
          const deck=roadPoint(d,v*RAIL).y
          const far=roadPoint(d+2,v*RAIL).y
          for(let j=start;j<end;j++){
            // Each ribbon's first two vertices sit on the near end. The
            // remaining vertices are the cap, shoe, screws and reflectors.
            const sheet=j<start+spans
            const last=sheet?((j-start)%4>=2):j>=farStart
            const mark=last?b:a
            if(!mark)continue
            const f=3*j,angle=heading(last?d+2:d)
            const h=base[f+1]-(last?far:deck)
            const flexible=sheet||h>.404&&h<.816
            const flex=flexible?clamp(.675+.462*h,.782,1.076):clamp(h*1.39,0,1.1)
            const roll=flexible?Math.max(0,1-Math.abs(h-.583)*5.28):0
            const shift=mark.bend*(flex-.079*roll)
            position.array[f]+=Math.cos(angle)*v*shift
            position.array[f+1]-=mark.bend*(.216*flex+.091*roll)
            position.array[f+2]+=Math.sin(angle)*v*shift
            if(sheet)enamel.setXYZW(j,...mark.paint,mark.coat)
          }
        }
        g.computeVertexNormals()
      }
      position.needsUpdate=normal.needsUpdate=enamel.needsUpdate=true
    }
  }
}
