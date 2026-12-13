import assert from 'node:assert/strict';
import { renderScore } from './index.js';
import { cues } from '../../film/cues.js';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const sr=48000;
console.time('render');
const {left,right}=renderScore(cues,{duration:48,sampleRate:sr});
console.timeEnd('render');
const frames=left.length;
const pcm=new Float32Array(2*frames);
const db=x=>+(20*Math.log10(x)).toFixed(2);
let peak=0,energy=0,monoPower=0,delta=0;
for(let i=0;i<frames;i++){
  const l=left[i],r=right[i];
  pcm[2*i]=l;pcm[2*i+1]=r;
  energy+=l*l+r*r;monoPower+=(l+r)*(l+r)/4;
  peak=Math.max(peak,Math.abs(l),Math.abs(r));
  if(i>0)delta+=(l-left[i-1])**2+(r-right[i-1])**2;
}
let rms=Math.sqrt(energy/pcm.length),mono=Math.sqrt(monoPower/frames);
console.log({frames,peak,rms,rmsDB:db(rms),monoLoss:db(mono/rms),deltaRMS:Math.sqrt(delta/pcm.length),seam:[left[0]-left.at(-1),right[0]-right.at(-1)],sha256:createHash('sha256').update(pcm).digest('hex')});
for(let i=0;i<48;i+=4) {
  let window=[];
  for(let k=0;k<8;k++){
    const start=(2*i+k)*sr;
    const energy=pcm.subarray(start,start+sr).reduce((s,x)=>s+x*x,0);
    window.push(db(Math.sqrt(energy/sr)));
  }
  console.log(String(i).padStart(2,'0'),window.map(x=>x.toFixed(1).padStart(5)).join(' '));
}
assert.equal(frames,sr*48);
assert.equal(right.length,frames);
assert.ok(peak<1 && rms>.10 && rms<.14,'Unexpected stem level');
assert.ok(db(mono/rms)>-1,'Excessive mono cancellation');
for(const channel of [left,right]){
  let sum=0;
  for(let j=-1200;j<1200;j++){
    if(j===0)continue;
    const i=(frames+j)%frames;
    sum+=(channel[i]-channel[i-1])**2;
  }
  assert.ok(Math.abs(channel[0]-channel.at(-1))<5*Math.sqrt(sum/2399),'Check loop boundary');
}
if(process.argv.includes('--verify')){
  const replay=renderScore(cues,{duration:48,sampleRate:sr});
  assert.ok(Buffer.from(left.buffer).equals(Buffer.from(replay.left.buffer)));
  assert.ok(Buffer.from(right.buffer).equals(Buffer.from(replay.right.buffer)));
  console.log('Second render matches bit for bit.');
}
if(process.argv.includes('--pcm'))writeFileSync(new URL('./qa.f32',import.meta.url),pcm);
