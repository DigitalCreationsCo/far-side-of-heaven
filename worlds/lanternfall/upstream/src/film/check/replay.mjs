// Re-read the canvas after arbitrary seeks. All samples come from Film's
// integrated renderer, through the same GPU gate as the producer.
import {args,config,withPage} from '../../../tools/capture.mjs';
import {writeFileSync} from 'node:fs';
const opt=args(),cfg=config(opt,432);
const times=opt._.length?opt._.map(Number):[0,0,.79,7.92,11,14.44,17.23,23.98,26.2,27.4,29.22,31.5,34.75,38.25,43.9,2879/60,38.25,.79,31.5,23.98,43.9,14.44,34.75,17.23,29.22,27.4,11,7.92,26.2,48];
const result=await withPage(cfg,async(page,check,info)=>{
 const frames=await page.evaluate(async(times)=>{
   const gl=window.lantern.renderer.getContext(), w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   const seen=new Map(),frames=[];
   for(const t of times){
     const k=t===2879/60||t===48?0:t;
     await window.renderFrame(t);
     const pixels=new Uint8Array(w*h*4);
     gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     const ref=seen.get(k), result={t,match:ref?true:null,changed:0,maxDelta:0,rms:0,glError:gl.getError()};
     if(ref){
       let total=0;
       for(let i=0;i<pixels.length;i++){
         const d=Math.abs(ref[i]-pixels[i]);
         if(d){result.changed++;result.maxDelta=Math.max(result.maxDelta,d);total+=d*d;}
       }
       result.rms=Math.sqrt(total/pixels.length);
       result.match=!result.changed;
     }else seen.set(k,pixels);
     frames.push(result);
   }
   return frames;
 },times);
 check();return {info:{...info,width:cfg.width,height:cfg.height,quality:cfg.quality},frames};
});
writeFileSync(new URL('replay.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
const failures=result.frames.filter(f=>f.match===false||f.glError);
console.log({frames:result.frames.length,comparisons:result.frames.filter(f=>f.match!==null).length,failures});
if(failures.length)process.exitCode=1;
