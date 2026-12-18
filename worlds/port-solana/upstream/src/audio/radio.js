import {gain, filter, pan, ramp, rng} from './dsp.js';
import {say} from './vocal.js';
import {sampler} from './instruments.js';

export const stations = [
  {name:'Apogee',frequency:'01',genre:'Orbital lullaby',dj:'Lumi',host:'AI',bpm:96,root:36,color:'#c3e6ff'},
  {name:'The Weave',frequency:'02',genre:'Choral current',dj:'Confluence',host:'AI',bpm:112,root:34,color:'#ffce94'},
  {name:'Hadal Blue',frequency:'03',genre:'Abyssal pressure',dj:'Pelagic',host:'AI',bpm:137,root:31,color:'#93ead4'},
  {name:'Moss Radio',frequency:'04',genre:'Machine folk',dj:'Luz',host:'Human pirate',bpm:104,root:35,color:'#ffd299'}
];
const changes=[
 [[0,7,-2,3],[-4,5,0,7],[0,3,7,5],[5,3,-2,0]],
 [[0,3,5,8],[3,0,-4,-2],[8,5,3,0],[5,7,3,-2]],
 [[0,-2,0,7],[0,3,5,-2],[-4,0,7,3],[0,5,-2,3]],
 [[3,5,0,0],[0,7,3,-2],[-2,5,3,7],[3,8,5,0]]
];
const voicings={
  '0':[0,3,7,14], '-4':[0,3,7,12], '3':[2,3,7,10], '-2':[-2,2,5,12],
  '5':[0,3,5,8], '7':[-2,2,7,10], '8':[0,3,7,8]
};
const motifs=[
  [2,1,3,1,2,3,0,1,0,2,3,0,2,1,0,0],
  [1,0,1,3,2,0,2,2,1,3,0,2,3,1,0,2],
  [2,2,0,1,3,1,2,1,3,3,1,2,0,1,0,0],
  [2,0,1,3,1,0,1,2,2,1,3,0,2,3,1,0]
];
const has = (list,i) => list.includes(i);
const transposition=[0,2,-2,3,0,5,-1];
const progressionOrder=[2,0,1,3,0,2,1,0,3,1,2,0,3,2,1,3];
const sections=['Intro','Verse','Verse','Build','Drop','Drop','Answer','Answer',
  'Breakdown','Breakdown','Build','Final drop','Final drop','Reprise','Reprise','Outro','Station ID'];
const patterns=[
 [[0,7,12],[0,6,10],[0,5,12],[0,3,8,13]],
 [[0,4,8,12],[0,4,7,12,14],[0,3,8,12],[0,4,8,10,13]],
 [[0,6,9,13],[0,4,7,10,15],[0,3,6,11],[0,5,9,14]],
 [[0,3,8,11],[0,3,6,11,14],[0,5,8,13],[0,3,8,10,12]]
];
const idents=[[12,7,2,3],[0,3,10,7],[0,12,3,2],[3,12,10,0]];
const signs=['grain','choir','tide','string'];
export function barPlan(ch,bar) {
  const song=Math.floor(bar/66),b=bar%66,part=b>>2,variation=(song+ch)%4;
  const tonic=stations[ch].root+transposition[song%transposition.length];
  const section=sections[part];
  if(b>=64)return {song,b,section,tonic,variation,degree:0,pattern:0};
  const progression=(progressionOrder[part]+variation)%4;
  const degree=changes[ch][progression][b%4];
  // Keep the downbeat of each phrase, exchange the pickup and backbeat.
  const pattern=b%4===0?0:b%4===3?1+(part+song)%3:
    b%4===1?(ch===2?1:part%2):part%4;
  return {song,b,section,tonic,variation,degree,pattern};
}
function score(ch, step, t, rack) {
  const station = stations[ch], beat = 60/station.bpm, tick = beat/4;
  const bar=Math.floor(step/16),i=step%16;
  const {b,song,variation,tonic,degree,pattern:groove}=barPlan(ch,bar);
  const random = rng(817339 + step*4787 + ch*6911);
  const chord = voicings[degree], bass = tonic + degree;
  // Pick a new answer to the opening four bars on each eight-bar phrase.
  const phrase=rng(1277 + Math.floor(bar/8)*16777619 + ch*227);
  const response=Math.floor(phrase()*4);
  const highAnswer=phrase()>.58;
  const intro = b<4, breakDown = b>=32 && b<40, tail = b>=60;
  const drop = b>=16 && b<32 || b>=44 && b<60;
  const fill = b%8===7, lift = b===3 || b===15 || b===39 || b===43 || b===59;
  const drums = !intro && !breakDown && !tail && !(lift && i>=12);
  const swing = i%2 ? tick*[.023,.088,.086,.112][ch] : 0;
  const time = t + swing;
  const {hit, music, room, front, rhythm, pump} = rack;
  const texture = intro||breakDown||tail?[1.132,1.29,1.13,1.109][ch]:1;
  const dynamics = drop ? (b>=44?1.073:1.035) : b>=12&&b<16?.94 : drums?.925:1;
  const kit = (id,v,p=0,pitch=1,delay=0) => hit(rhythm,time+delay,id,v*dynamics*(.92+.08*random()),pitch,0,p);
  const note = (id, n, v, beats, p=0, delay=0, bus=music, glide=0) =>
    hit(bus,time+delay,id,v*texture*dynamics,n,beats*beat,p,glide);
  function stack(id,level,beats,strum=0,send=music) {
    chord.forEach((n,j)=>note(id,tonic+24+n,level*(j===3?.72:1),beats,[-.44,.31,-.16,.48][j],j*strum,send));
  }
  // Two bars between records. Keep the station signature intact while
  // passing the final cadence into the next record's key.
  if(b>=64){
    const root=b===64?tonic:station.root+transposition[(song+1)%transposition.length];
    const call=b===64?[0,3,6,9]:[0,2,5,10];
    if(!i){
      note('sub',root,.177,2.4,0,0,front);
      note('keys',root+19,.115,3.8,-.25,0,room);
      note('keys',root+24,.123,3.8,.25,.021,room);
      kit('crash',.105,-.35,.71);
    }
    if(has(call,i)){
      const j=call.indexOf(i),offset=idents[ch][b===64?j:3-j];
      note(signs[ch],root+36+offset,.205,j===3?1.7:.85,j%2?.21:-.21,.007,room);
      note('keys',root+24+offset,.093,.96,.16,.016);
      kit(ch===1?'conga':'rim',.082,.37,.85+j*.12);
    }
    if(b===65&&i===10)kit('lift',.12,0,2.2/(tick*6));
    return;
  }
  if(!i){
    if(b===0)rack.speak(time+.33);
    const pad=['ether','choir','sawglass','ether'][ch];
    if(!drums||ch===0||ch===1||drop&&ch===3)stack(pad,[.137,.101,.091,.097][ch],4.78,.018);
    if(ch===2||breakDown||b%8<2&&ch!==0)stack(ch===1?'sawglass':'keys',.068,3.15,.023,room);
    if(lift)kit('lift',.11,0,2.2/(beat*4));
    if(has([4,16,40,44,52],b))kit('crash',.104,.3,.81);
    if(b%8===0&&ch===0)note('sub',tonic,.088,3.1,0,.05,front);
  }
  if(b===0&&i>=10)note(signs[ch],tonic+31+chord[(i>>1)%4],.058,1.1,.46,.021,room);
  const k=has(patterns[ch][groove],i);
  if(drums&&k){
    kit(ch===2||ch===0?'deep':'kick',[.374,.435,.345,.427][ch],0,ch===0?.93:ch===3?1.085:1);
    pump.gain.setValueAtTime(ch===1?.34:.52,time);
    pump.gain.setTargetAtTime(1,time+.026,ch===1?.12:.072);
  }
  if(drums){
    const accent=has([[8,14],[4,12],[4,12],[3,6,11,14]][ch],i);
    if(accent){
      kit(['rim','snare','snare','conga'][ch],[.225,.26,.306,.36][ch],-.12,[.74,1,.85,.78][ch],.006);
      kit(ch===0?'shaker':'clap',ch===3?.16:.182,.13,1.04,.018);
    }
    if(i%2===0||ch===2&&random()>.35){
      kit((i+2)%4===0&&drop&&ch!==0?'open':'hat',i%4===2?.127:i%2?.055:.079,i%3===0?.38:-.32,.91+.15*random(),.004);
    }
    if(fill&&i>=12&&!lift)kit(ch===2?'snare':'conga',.091+.026*(i-12),.32,.86+.05*(i-12));
    if(b>=40&&b<44&&(i%2===0||b===43))kit('rim',.03+(b-40)*.025+i*.003,-.19,.8+i*.03);
    if(ch===2&&(fill||groove===1)&&i>9){
      kit('hat',.094,-.4,1.17,tick*.333);kit('shaker',.097,.36,1.1,tick*.667);
    }
    if(ch===1||ch===3){
      if(i%2||drop)kit('shaker',i%2?.118:.068,-.44,.91+.27*random());
      if(has(ch===1?[2,5,10,13]:[2,7,10,15],i))kit(ch===3?'clave':'conga',.145,-.27,i%3?.87:1.15,.013);
    }
    if(ch===0&&has([0,6,10,14],i))note('sub',bass+(i===10?12:0),.228,i?1:1.65,0,.009,front);
    if(ch===1&&has([0,3,6,8,11,15],i))note('bass',bass+(i===6?7:0),.232,i%8===0?.9:.59,0,.016,front);
    if(ch===2&&k)note('sub',bass+(i===6?12:0),.28,i?1.02:1.8,0,.01,front,i>=13?-5:0);
    if(ch===3&&has([0,3,6,8,11,14],i))note('bass',bass+(i===6||i===14?7:0),.237,.54,0,.006,front);
  }
  if(lift&&i>=12)return;
  if(ch===0&&(!i||i%3===1||drop&&i%2===0)){
    const p=(i+bar*2)%8;
    note('grain',tonic+24+chord[[2,1,0,3,2,3,1,2][p]],.104,1.64,i%4<2?.33:-.36,0,room);
    if(drop&&p===0)note('sawglass',tonic+31+chord[0],.077,2.75,.36,.058,room);
  }
  if(ch===1){
    if(has([2,5,10,13],i))stack('grain',.069,.66,.013,room);
    if(drop&&i%4===2)note('choir',tonic+36+chord[(i+bar)%4],.18,1.75,.23,.032,room);
  }
  if(ch===2){
    if(has([2,5,10,14],i))note('hollow',tonic+24+chord[(bar+i)%4],.179,.81,-.32,.01,room);
    if(drop&&bar%2&&has([0,7,12],i))stack('tide',.107,.74,.012);
    if(breakDown&&i===8)stack('ether',.085,3.11,.034,room);
  }
  if(ch===3){
    if(has(b%4===2?[1,5,9,13]:[2,5,10,13],i))stack('string',.087,.62,.013,room);
    if(i%4===0)note('hollow',bass+24,.12,.64,i%8?.62:-.6,.015,room);
  }
  const pattern=[[0,5,9,14],[0,3,7,10,12],[0,4,6,11,14],[0,2,5,7,10,13]][ch];
  if((drop||b%8===6||breakDown&&b%2||b>=8&&b<12)&&has(pattern,i)){
    const part=(b%4)*3+pattern.indexOf(i),j=motifs[b%8>=4?response:variation][(part+(b>=44?4:0))%16];
    const n=tonic+36+chord[j]-(j===3||ch===2?12:0);
    const voice=['grain','sawglass','tide','string'][ch];
    const intensity=[.182,.193,.214,.224][ch];
    note(voice,n,intensity,i===0?1.45:.83,.12,.008,room);
    if(ch===1||ch===3)note(voice,n+12.05,intensity*.31,.54,-.5,.023,room);
    if(drop&&b%4===3)note('keys',n-12,.084,1,-.34,.038,room);
  }
  if((b%8===5||b%8===7)&&has([2,8,13],i)&&(drop||breakDown)){
    const which=(response+(i===2?0:i===8?2:1))%4;
    note(['choir','hollow','grain','string'][ch],tonic+(highAnswer?36:24)+chord[which],.117,1.26,-.42,.016,room);
  }
}

export function channel(ctx, destination, ch, hit = sampler(ctx)) {
  const beat = 60/stations[ch].bpm;
  const out = gain(ctx,destination,[1.152,.921,.981,1.044][ch]);
  const bus = filter(ctx,out,'lowpass',14900);
  const pump = gain(ctx,bus);
  const music = gain(ctx,pump), room = gain(ctx,music), front = gain(ctx,bus), rhythm = gain(ctx,bus);
  // Short decorrelated room reflections keep the dry chords out of mono.
  for(const side of [-1,1]){
    const early=ctx.createDelay();
    early.delayTime.value=side<0?.013:.027;
    music.connect(early).connect(filter(ctx,gain(ctx,pan(ctx,bus,side),.27),'highpass',350));
  }
  // Alternating tape echoes, gently losing highs on each repeat.
  const left = ctx.createDelay(), right = ctx.createDelay();
  left.delayTime.value = .75*beat; right.delayTime.value = .5*beat;
  room.connect(gain(ctx,left,.285));
  left.connect(pan(ctx,music,-.61)); right.connect(pan(ctx,music,.61));
  left.connect(filter(ctx,gain(ctx,right,.62),'lowpass',4700));
  right.connect(filter(ctx,gain(ctx,left,.39),'lowpass',3100));
  const rack = {hit, music, room, front, rhythm, pump,speak:t=>say(ctx,front,5+ch,t, .239)};
  return {
    step:beat/4, schedule:(i,time)=>score(ch,i,time,rack),
    identify(i,time){
      const {tonic:root}=barPlan(ch,Math.floor(i/16));
      const motif=idents[ch];
      rack.speak(time+.14);
      for(let j=0;j<4;j++){
        const at=time+[0,.48,.79,1.29][j]*beat;
        hit(room,at,signs[ch],.122,root+36+motif[j],beat*.7,j%2?.24:-.24);
      }
    },
    fade(t) {
      ramp(out.gain,0,t,.038);
      if(!ctx.startRendering)setTimeout(()=>{left.disconnect();right.disconnect();out.disconnect()},320);
    }
  };
}

// All stations share a transport. Inaudible ones advance by arithmetic alone.
export function tuner(ctx,destination,notify) {
  const hit = sampler(ctx);
  let current = 0, audible = false, rack = null, step = 0;
  const epoch = ctx.currentTime - 16*8*15/stations[0].bpm;
  function schedule() {
    if (!rack) return;
    const now = ctx.currentTime;
    step = Math.max(step,Math.ceil((now-epoch)/rack.step));
    while (epoch + step*rack.step < now+.55) {
      rack.schedule(step,epoch+step*rack.step);
      step++;
    }
  }
  const refresh = () => {
    if (rack) rack.fade(ctx.currentTime);
    rack = null;
    if (audible && current>=0) {
      rack = channel(ctx,destination,current,hit);
      step = Math.ceil((ctx.currentTime-epoch)/rack.step);
      rack.identify(step,epoch+step*rack.step);
      schedule();
    }
    if (audible) notify?.(stations[current]||null);
  };
  // Gameplay calls this from the profiled frame loop. Keep a fallback for
  // the sound-check page and frames suspended by the browser.
  let frameTime=-1;
  const timer = setInterval(()=>{if(ctx.currentTime-frameTime>.18)schedule()},95);
  return {
    tick(){frameTime=ctx.currentTime;schedule()},
    stations, get station(){return stations[current]||null},
    get index(){return current},
    tune(index){current=stations[index]?index:-1; refresh()},
    next(){this.tune(current===stations.length-1?-1:current+1)},
    off(){this.tune(-1)},
    listen(on){if(on!==audible){audible=on;refresh()}},
    dispose(){clearInterval(timer);rack?.fade(ctx.currentTime)}
  };
}
