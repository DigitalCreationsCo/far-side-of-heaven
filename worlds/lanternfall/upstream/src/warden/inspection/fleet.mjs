import {config,withPage,snap,save} from '../../../tools/capture.mjs';
import {appendFileSync} from 'node:fs';
const cfg=config({quality:'final',samples:process.env.WARDEN_SAMPLES?Number(process.env.WARDEN_SAMPLES):undefined,width:Number(process.env.WARDEN_W||1080)});
await withPage(cfg,async(page,check)=>{
  for(const text of process.argv.slice(2)){
    const t=Number(text);
    const path='src/warden/review/film-'+text+'.png';
    const bytes=await snap(page,cfg,t);
    check();
    await save(bytes,path);
    appendFileSync('TEAM.md','\n- WARDEN | In-shot check '+path+' ('+cfg.w+'x'+cfg.h+')\n');
  }
});
