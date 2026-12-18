import {buffer,clamp,filter,gain,hz,rng,source,tau} from './dsp.js';

export const groups = {
  'Meridian':['core','accord','vigil','maglev','ceramic','servo','pulse','rail','plasma','lance'],
  'Traffic':['horn','siren','yelp','hi_lo','door_open','door_close','backfire','skid','collision','hull'],
  'Action':['punch','pistol','smg','shotgun','rifle','casing','reload','impact_metal','impact_concrete','glass','explosion','splash'],
  'Footsteps':['footstep','step_grass','step_sand','step_water','step_metal'],
  'Waterfront':['gull','boat','frog','cricket','thunder'],
  'Interface':['ui','start','success','fail','tune']
};
const rad=tau;
export function noiseBank(ctx) {
  const rand=rng(31031);
  const white=buffer(ctx,4.7,()=>rand()*2-1,2,24000);
  let a=0,b=0,last=0;
  const pink=buffer(ctx,5.23,()=>{
    const n=rand()*2-1;
    a+=.018*(n-a);b+=.103*(n-b);last+=.003*(n-last);
    return (a*2+b+n*.17+last*3)*.66;
  },2,24000);
  return {white,pink};
}

// Each recipe describes layers with an independent onset, amplitude contour
// and frequency trajectory. Noise comes from different offsets in the same bank.
export function effects(ctx,noise) {
  const random=rng(257199);
  const fire={pistol:[157,.78,.21],smg:[197,.69,.14],shotgun:[97,1,.44],rifle:[138,.91,.27]};
  return function cue(bus,name,t=ctx.currentTime,pitch=1) {
    const voices=[];
    const between=(a,b)=>a+(b-a)*random();
    function envelope(node,delay,dur,level,attack=.001,sustain=0){
      const start=t+delay,stop=start+dur;
      const vol=gain(ctx,bus,0);
      vol.gain.setValueAtTime(0,start);
      vol.gain.linearRampToValueAtTime(level,start+attack);
      if(sustain)vol.gain.setValueAtTime(level,start+attack+sustain);
      vol.gain.exponentialRampToValueAtTime(.00008,stop);
      node.connect(vol);
      return {start,stop};
    }
    function tone(freq,end,dur,level,delay=0,type='sine',attack=.001,sustain=0){
      const osc=ctx.createOscillator();osc.type=type;
      const {start,stop}=envelope(osc,delay,dur,level,attack,sustain);
      osc.frequency.setValueAtTime(freq*pitch,start);
      osc.frequency.exponentialRampToValueAtTime(end*pitch,start+dur*.67);
      osc.start(start);osc.stop(stop);voices.push(osc);
      return osc;
    }
    function grit(freq,q,dur,level,delay=0,attack=.001,kind='bandpass',color='white'){
      const f=filter(ctx,null,kind,Math.min(14500,freq*pitch),q);
      const {start,stop}=envelope(f,delay,dur,level,attack);
      const s=source(ctx,f,noise[color],pitch,true);
      s.start(start,random()*4);s.stop(stop);voices.push(s);
    }
    function ring(at,n,level){for(const f of [1,1.47,2.16])tone(n*f,n*f,.135,level/f,at)}
    function clink(delay){
      for(let i=0;i<4;i++)ring(delay+[0,.088,.146,.178][i],between(3020,3380),.061/(i+1));
    }
    if(fire[name]){
      const [body,v,len]=fire[name];
      grit(7100,.42,.085,v*1.32);
      grit(2100,.81,len,v);
      tone(body*1.6,body*.38,len*1.38,v*.73,.002,'triangle');
      grit(body*2.5,.88,len*1.54,v*2.25,.007);
      for(let j=0;j<4;j++)grit(between(520,1450),.53,len*1.85,v*(.49-j*.095),.045+j*.058,.009);
      clink(.19+random()*.18);
    } else switch(name) {
      case 'core':
        tone(56.4,32.7,3.86,.364,0,'sine',.154,.11);
        tone(110.5,65.4,2.96,.119,.054,'sine',.11,.104);
        tone(131,98,2.78,.047,.22,'sine',.23);
        grit(166,.86,2.12,.29,.026,.22,'bandpass','pink');
        break;
      case 'accord':case 'ceramic':case 'vigil': {
        const ceramic=name==='ceramic',warn=name==='vigil';
        const tones=ceramic?[587,880,1108,1320]:warn?[392,293.6,196]:[523.25,784,659.25];
        for(const [i,f] of tones.entries()){
          const d=i*(ceramic?.285:warn?.124:.082);
          tone(f*1.006,f,ceramic?4.16:1.65,.097,d,'sine',ceramic?.026:.009);
          tone(f*2.012,f*2,.63,.036,d+.003);
          tone(f*3.92,f*3.9,.38,.017,d);
          if(warn)tone(f*.54,f*.5,.61,.142,d,'triangle',.029);
        }
        break;
      }
      case 'maglev':
        grit(1240,.57,1.83,.63,0,.614);
        grit(310,.93,2.27,1.21,.023,.71,'bandpass','pink');
        tone(218,111,1.75,.124,.064,'sine',.46,.18);
        for(let i=0;i<5;i++){grit(618,1.5,.32,.31,.544+i*.155,.014);grit(2680,1.2,.163,.116,.58+i*.155)}
        break;
      case 'servo':
        tone(436,168,.224,.174,0,'triangle',.045);
        tone(1430,770,.185,.084,.028,'sine',.025);
        grit(1452,.68,.195,.86,.06,.021);
        grit(488,.9,.32,1.6,.111);tone(102,49,.41,.94,.119);
        ring(.135,839,.094);ring(.186,1052,.064);
        break;
      case 'pulse':
        grit(4290,.45,.163,.74);
        tone(1270,133,.168,.36,0,'triangle');tone(307,66,.41,.57,.009);
        tone(1573,612,.493,.095,.018);grit(790,.48,.29,.74,.023);break;
      case 'rail':
        tone(517,1618,.062,.259,0,'triangle',.03);
        grit(4650,.47,.299,1.19,.046);tone(308,47,.562,.78,.045,'triangle');
        for(let i=0;i<4;i++)tone(1998+42*i,366+i*45,.81,.104,.048+.008*i);
        grit(480,.89,.862,.89,.06);break;
      case 'plasma':
        for(let i=0;i<6;i++){
          tone(390+i*61,46+8*i,.45+.073*i,.19,.013*i,'triangle',.019);
          grit(1010+i*333,.95,.35,.332,.013*i);
        }
        tone(118,36,.917,.49,.015);break;
      case 'lance':
        tone(1400,3760,.144,.094,0,'sine',.047);
        tone(1528,231,.31,.298,.07,'triangle');tone(216,38,.802,.76,.076);
        grit(3200,.48,.51,.93,.072);grit(499,.64,.72,1.12,.099);
        for(const r of [1,1.5,2.001])tone(456*r,345*r,1.45,.116/r,.13,'sine',.04);
        break;
      case 'punch':case 'fists':
        grit(510,.64,.24,.6,0,.046);tone(177,53,.22,.66,.052);
        grit(1500,.36,.18,.67,.051);break;
      case 'reload':case 'door_open':case 'door_close': {
        const door=name!=='reload';
        for(const d of [0,.033,door?.16:.33,door?.19:.41]){
          grit(door?890:2320,1.12,.101,.45,d);tone(door?287:597,door?112:350,.088,.18,d,'triangle');
        }
        if(door){tone(112,57,.42,name==='door_close'?.62:.26,.15);grit(431,.7,.29,.88,.156)}
        else ring(.406,1450,.044);
        break;
      }
      case 'glass':
        grit(5210,.61,.32,1);
        for(let n=0;n<19;n++){
          const delay=between(0,.94)**2;
          tone(between(1900,7900),between(2600,5500),between(.04,.21),between(.018,.091),delay);
          grit(between(3210,6900),5,.085,.18,delay);
        }
        break;
      case 'casing':clink(0);break;
      case 'impact_metal':
        grit(3200,.42,.17,.91);ring(.001,1223,.18);tone(580,477,.29,.24);break;
      case 'compressor':
        grit(3600,1.7,.24,.19,0,.024);grit(1990,2,.19,.17,.047,.017);break;
      case 'clutch':
        tone(119,56,.21,.085);grit(395,.5,.13,.268);grit(1580,1.6,.33,.185,.048);break;
      case 'air_release':
        grit(2420,.85,.97,.219,0,.061);grit(1370,1.14,.94,.247,.078,.078);break;
      case 'backfire':
        tone(161,73,.134,.33);
        grit(2160,.6,.13,.47);grit(509,.59,.21,.57,.007);break;
      case 'impact_concrete':case 'collision': {
        const crash=name==='collision';
        tone(crash?167:244,crash?43:83,crash?.45:.19,.68);
        grit(1266,.5,crash?.49:.14,.79);grit(337,.7,.43,1.34,.013);
        if(crash)for(let i=0;i<6;i++)grit(between(600,2700),1.21,.22,.63,between(.02,.19));
        break;
      }
      case 'explosion':case 'thunder': {
        const boom=name==='explosion';
        if(boom){grit(3800,.38,.49,1.25);tone(92,29,1.87,.82,.012,'sine',.016)}
        for(let i=0;i<(boom?5:9);i++){
          const at=i*(boom?.08:.259)*between(.67,1.26);
          const swell=boom?.02:i?.13+random()*.47:.058;
          grit(between(70,151),1,boom?1.56:3.8,(boom?1.21:1.07)/(1+i*.39),at,swell,'bandpass','pink');
          grit(between(220,490),.57,boom?1.1:2.8,(boom?1:.55)/(1+i*.56),at,swell);
        }
        if(!boom){
          grit(159,.9,2.4,1.6,.014,.064,'bandpass','pink');
          grit(614,.53,1.32,.625,.027,.037);
          grit(102,.81,4.37,1.1,.24,.38,'bandpass','pink');
        }
        if(boom)for(let i=0;i<20;i++)grit(between(1230,5120),3.2,.19,.18,between(.17,1.41));
        break;
      }
      case 'step_sand':case 'step_grass':case 'step_metal':case 'footstep':
        tone(118,58,.14,.19);
        grit(288,.8,.19,.75);
        grit(name==='step_grass'?4260:2360,.57,.24,name==='footstep'?.16:.25,.021,.019);
        if(name==='step_metal')ring(.01,668,.081);
        if(name==='step_sand'||name==='step_grass')for(let i=0;i<8;i++)grit(between(1300,3900),2,.04,.18,between(.04,.2));
        break;
      case 'step_water':case 'splash':case 'hull':
        grit(1100,.48,.71,.54,0,.03);grit(370,.57,.56,.76,.016,.033);
        for(let i=0;i<9;i++){
          const f=between(230,1400);
          tone(f,f*1.8,.064,.045,between(0,.38));
        }
        break;
      case 'horn':case 'boat':
        for(const f of name==='horn'?[391,494]:[139,174]){
          tone(f,f,.81,.18,0,'triangle',.028,.43);
          tone(f*2,f*2,.67,.087,.008,'sawtooth',.02,.44);
        }
        break;
      case 'siren':case 'yelp':case 'hi_lo':{
        const osc=tone(641,641,3.8,.19,0,'triangle',.018,3.42);
        const f=osc.frequency;f.cancelScheduledValues(t);
        for(let j=0;j<144;j++){
          const u=j/40;
          f.setValueAtTime(name==='hi_lo'?(u%.82<.41?745:939):868-265*Math.cos(rad*u/(name==='yelp'?.34:2)),t+u);
        }
        break;
      }
      case 'skid':grit(1740,6,1.6,1,0,.26);tone(950,1246,1.25,.088,0,'triangle',.3);break;
      case 'bus_stop':
        // The compressor vents, then the suspension settles onto its stops.
        grit(2470,.7,2.37,.59,0,.124);grit(930,.55,1.86,.53,.15,.17);
        tone(127,65,1.81,.21,.21,'triangle',.18,.34);
        tone(297,172,1.31,.083,.43,'sine',.18);
        grit(196,.74,.46,1.03,1.17);tone(91,52,.49,.35,1.25);
        grit(1460,1.3,.79,.37,1.86,.058);break;
      case 'bottle':
        for(const [i,d] of [0,.224,.37,.46,.531,.597,.67,.739].entries()){
          const vol=.13/(1+i*.41);
          for(const f of [993,1621,3083,4127])tone(f,f*.991,.43,vol*(1260/f),d);
          grit(3730,.75,.092,vol*2,d);
        }
        break;
      case 'shop':
        for(const [i,d] of [0,.15,.343,.631].entries()){
          const f=i%2?956:1327;
          for(const h of [1,2.09,2.81,3.73])tone(f*h,f*h*.998,1.27,.106/h/(1+i*.38),d);
        }
        grit(872,.9,.37,.32,.042);break;
      case 'ship_horn':
        for(const f of [71.3,106.1,142.8,179.6,213.5,288.2,362.4]){
          tone(f*.975,f,4.41,.34*Math.pow(72/f,1.24),between(0,.08),'sine',.42,1.45);
          tone(f*1.002,f*1.005,4.17,.104*72/f,.36,'sine',.52,1.04);
        }
        grit(165,.75,4.2,.64,.18,.49,'bandpass','pink');break;
      case 'container':
        for(const [i,h] of [104,189,279,416,539,938,1457,2580].entries()){
          tone(h,h*.996,between(.61,2.37),.239/(1+i*.26),.006*i);
          tone(h*1.017,h,.75,.097/(1+i*.21),.071+i*.01);
        }
        grit(421,.94,1.45,1.17);grit(1820,1.1,.82,.74,.048);grit(217,.51,.97,.89,.39);break;
      case 'reverse_alert':
        for(let i=0;i<5;i++){
          tone(1018,1021,.49,.157,.86*i,'sine',.03,.269);
          tone(2040,2045,.43,.037,.86*i,'sine',.02,.22);
        }
        break;
      case 'worksite':
        for(let i=0;i<14;i++){
          const time=i*.087+between(0,.018),v=between(.2,.47);
          grit(435,.81,.19,v*1.9,time);grit(2540,.88,.09,v,time);
          tone(255,137,.14,v*.41,time);tone(1320,1305,.25,v*.125,time);
        }
        grit(670,1.9,1.6,.37,.11,.18);break;
      case 'sprinkler':
        for(let i=0;i<13;i++){
          const d=i*.227;
          grit(3200,.74,.29,.19,d,.047);grit(6470,1.7,.37,.24,d,.053);
          tone(1090,614,.042,.058,d);grit(1390,2,.067,.15,d);
        }
        break;
      case 'dog':
        for(let i=0;i<2;i++){
          const a=i*.49;
          for(let j=1;j<7;j++){
            tone(294*j,167*j,.325,.28/(.85+j),a,'sine',.049,.034);
            tone(313*j,173*j,.279,.16/(1+j),a+.019,'sine',.046,.03);
          }
          grit(680,.83,.32,1.04,a,.033);grit(1370,.81,.24,.61,a+.045,.023);
        }
        break;
      case 'indicator':
        tone(977,672,.052,.062);tone(538,393,.061,.087,.008);
        grit(3150,1.7,.04,.17);grit(1280,1.4,.044,.21,.011);break;
      case 'step_wood':case 'step_concrete':case 'step_wet':case 'step_asphalt':
        tone(name==='step_wood'?184:104,58,.154,.198);
        grit(372,.76,.16,.65);grit(1230,1.16,.132,.31,.052,.012);
        if(name==='step_wood'){tone(232,213,.245,.092,.008);tone(389,372,.184,.061,.038)}
        if(name==='step_wet'){grit(3810,.61,.39,.39,.028,.026);grit(771,.72,.27,.45,.045)}
        if(name==='step_asphalt')grit(2730,1.6,.145,.209,.036,.012);
        break;
      case 'gull':
        for(let i=0;i<2;i++){
          const at=i*.48;
          for(let j=1;j<=3;j++)tone((i?989:1110)*j,(i?634:790)*j,.56,.081/j,at,'sine',.051,.097);
          grit(2470,4,.41,.106,at,.055);
        }
        break;
      case 'cricket':
        for(let i=0;i<5;i++)tone(4430,4592,.066,.063,i*.052,'sine',.009);
        break;
      case 'frog':
        for(let i=0;i<11;i++)tone(438-i*7,274,.048,.119,i*.027,'triangle',.008);
        break;
      case 'tune':grit(2280,.55,.17,.22);tone(540,1180,.085,.047);break;
      case 'ui':tone(898,786,.094,.112);tone(1691,1603,.108,.047,.021);break;
      case 'success':case 'start':case 'fail':
        (name==='fail'?[53,50,45]:name==='success'?[62,69,71,78,81]:[57,64,71,76]).forEach((n,i)=>{
          const f=hz(n);
          tone(f,f,1.29,.125,i*.091,'triangle',.014);
          tone(f*1.003,f*1.003,1.55,.087,i*.091,'sine',.033);
        });break;
    }
    return {stop(){for(const s of voices)s.stop(ctx.currentTime+.015)}};
  };
}
